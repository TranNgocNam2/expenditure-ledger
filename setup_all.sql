-- setup_all.sql = reset.sql + schema.sql (dán 1 lần, Run 1 lần)
-- CẢNH BÁO: phần đầu XOÁ SẠCH schema public, không hoàn tác được.

-- =====================================================================
--  RESET DATABASE  —  XOÁ SẠCH SCHEMA public
-- ---------------------------------------------------------------------
--  ⚠️  KHÔNG THỂ HOÀN TÁC.
--  File này XOÁ TOÀN BỘ bảng, view, hàm, sequence... trong schema `public`
--  của project Supabase hiện tại (mọi dữ liệu trong đó sẽ mất).
--
--  ✅ GIỮ NGUYÊN: tài khoản đăng nhập (schema `auth`), Storage,
--     và các extension nằm ở schema `extensions` (mặc định của Supabase).
--
--  Cách chạy: Supabase Dashboard -> SQL Editor -> New query ->
--             dán toàn bộ file này -> Run.
--  Sau khi chạy xong, chạy tiếp file `schema.sql` để tạo lại bảng cho app.
-- =====================================================================

-- Xoá sạch và tạo lại schema public
drop schema if exists public cascade;
create schema public;

-- Khôi phục quyền mặc định của Supabase cho schema public
grant usage  on schema public to postgres, anon, authenticated, service_role;
grant all    on schema public to postgres, anon, authenticated, service_role;

alter default privileges in schema public grant all on tables    to postgres, anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to postgres, anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to postgres, anon, authenticated, service_role;

-- =====================================================================
--  Xong phần dọn dẹp. BƯỚC TIẾP THEO: chạy file schema.sql
-- =====================================================================


-- =====================================================================
--  App Quản lý Thu Chi — Supabase schema (nhiều tài khoản + chuyển khoản)
--  Chạy trong: Supabase Dashboard -> SQL Editor -> New query -> Run
--  Thứ tự: chạy reset.sql TRƯỚC (nếu muốn dọn DB cũ), rồi mới chạy file này.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Tài khoản / ví
--    kind = 'asset'  : tiền của bạn (ngân hàng, tiền mặt, ví điện tử, ví sinh lời)
--    kind = 'credit' : nợ (thẻ tín dụng, ShopeePay trả sau...)
--    Số dư lưu dạng có dấu: tài khoản credit có số dư âm = dư nợ.
-- ---------------------------------------------------------------------
create table if not exists public.accounts (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name            text not null,
  icon            text,
  kind            text not null default 'asset' constraint accounts_kind_check
                  check (kind in ('asset', 'credit', 'receivable')),  -- receivable = sổ nợ 1 người
  credit_limit    numeric(14, 2) check (credit_limit is null or credit_limit > 0),
  initial_balance numeric(14, 2) not null default 0,
  sort            int not null default 0,
  archived        boolean not null default false,  -- lưu trữ (ẩn) thay vì xoá
  created_at      timestamptz not null default now()
);

create index if not exists accounts_user_idx on public.accounts (user_id, sort);

-- ---------------------------------------------------------------------
-- 1b. Kế hoạch trả góp trên thẻ tín dụng / ví trả sau
-- ---------------------------------------------------------------------
create table if not exists public.installments (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name                text not null,
  account_id          uuid not null references public.accounts (id) on delete cascade,
  pay_from_account_id uuid references public.accounts (id) on delete set null,
  total_amount        numeric(14, 2) not null check (total_amount > 0),
  periods             int not null check (periods between 1 and 120),
  amount_per_period   numeric(14, 2) not null check (amount_per_period > 0),
  due_day             int not null check (due_day between 1 and 31),
  start_month         text not null check (start_month ~ '^\d{4}-\d{2}$'),
  paid_before         int not null default 0 check (paid_before >= 0),  -- số kỳ đã trả TRƯỚC khi dùng app
  note                text,
  created_at          timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 2. Giao dịch
--    type = 'income'   : tiền vào  account_id  (cần category)
--    type = 'expense'  : tiền ra   account_id  (cần category)
--    type = 'transfer' : chuyển nội bộ account_id -> to_account_id
--                        KHÔNG tính vào tổng thu/chi, chỉ đổi số dư.
-- ---------------------------------------------------------------------
create table if not exists public.transactions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type          text not null check (type in ('income', 'expense', 'transfer')),
  amount        numeric(14, 2) not null check (amount > 0),
  account_id    uuid not null references public.accounts (id) on delete cascade,
  to_account_id uuid references public.accounts (id) on delete cascade,
  category      text,
  note          text,
  occurred_at   date not null default current_date,
  created_at    timestamptz not null default now(),
  installment_id uuid references public.installments (id) on delete set null,

  constraint tx_shape check (
    (type in ('income', 'expense') and to_account_id is null and category is not null)
    or
    (type = 'transfer' and to_account_id is not null and to_account_id <> account_id)
  )
);

create index if not exists transactions_user_date_idx
  on public.transactions (user_id, occurred_at desc);
create index if not exists transactions_installment_idx
  on public.transactions (installment_id) where installment_id is not null;

-- ---------------------------------------------------------------------
-- 3. Danh mục thu/chi (tự quản lý trong app)
-- ---------------------------------------------------------------------
create table if not exists public.categories (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type       text not null check (type in ('income', 'expense')),
  name       text not null,
  icon       text,
  sort       int not null default 0,
  created_at timestamptz not null default now(),
  unique (user_id, type, name)
);

-- ---------------------------------------------------------------------
-- 4. Ngân sách chi tiêu — áp dụng cho MỌI tháng
--    category = ''          : ngân sách tổng chi mỗi tháng
--    category = 'Ăn uống'   : ngân sách riêng cho danh mục chi đó
-- ---------------------------------------------------------------------
create table if not exists public.budgets (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category   text not null default '',
  amount     numeric(14, 2) not null check (amount > 0),
  created_at timestamptz not null default now(),
  unique (user_id, category)
);

-- ---------------------------------------------------------------------
-- 5. Row Level Security — mỗi user chỉ thấy/sửa dữ liệu của mình
-- ---------------------------------------------------------------------
alter table public.accounts     enable row level security;
alter table public.transactions enable row level security;
alter table public.categories   enable row level security;
alter table public.budgets      enable row level security;
alter table public.installments enable row level security;

do $$
declare t text;
begin
  foreach t in array array['accounts', 'transactions', 'categories', 'budgets', 'installments'] loop
    execute format('drop policy if exists "own rows - select" on public.%I', t);
    execute format('drop policy if exists "own rows - insert" on public.%I', t);
    execute format('drop policy if exists "own rows - update" on public.%I', t);
    execute format('drop policy if exists "own rows - delete" on public.%I', t);

    execute format('create policy "own rows - select" on public.%I for select using (auth.uid() = user_id)', t);
    execute format('create policy "own rows - insert" on public.%I for insert with check (auth.uid() = user_id)', t);
    execute format('create policy "own rows - update" on public.%I for update using (auth.uid() = user_id) with check (auth.uid() = user_id)', t);
    execute format('create policy "own rows - delete" on public.%I for delete using (auth.uid() = user_id)', t);
  end loop;
end $$;

-- Quyền truy cập bảng cho user đã đăng nhập (RLS vẫn lọc theo user_id)
grant select, insert, update, delete
  on public.accounts, public.transactions, public.categories, public.budgets, public.installments
  to authenticated;

-- =====================================================================
--  Xong. Tiếp theo: Authentication -> tắt "Confirm email" (xem README).
-- =====================================================================

-- =====================================================================
--  Quy tắc tự nhận diện (giống migrations/003)
-- =====================================================================
create table if not exists public.rules (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  pattern     text not null check (length(pattern) >= 2),
  kind        text not null check (kind in ('category', 'person')),
  category    text,
  account_id  uuid references public.accounts (id) on delete cascade,
  learned     boolean not null default false,   -- true = app tự học, false = bạn đặt tay
  created_at  timestamptz not null default now(),
  unique (user_id, pattern),
  constraint rules_shape check (
    (kind = 'category' and category is not null) or
    (kind = 'person' and account_id is not null)
  )
);

alter table public.rules enable row level security;
drop policy if exists "own rows - select" on public.rules;
drop policy if exists "own rows - insert" on public.rules;
drop policy if exists "own rows - update" on public.rules;
drop policy if exists "own rows - delete" on public.rules;
create policy "own rows - select" on public.rules for select using (auth.uid() = user_id);
create policy "own rows - insert" on public.rules for insert with check (auth.uid() = user_id);
create policy "own rows - update" on public.rules for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own rows - delete" on public.rules for delete using (auth.uid() = user_id);
grant select, insert, update, delete on public.rules to authenticated;

-- =====================================================================
--  Mẫu tin nhắn app đọc sai (giống migrations/005) — đã che số TK / số dư
-- =====================================================================
create table if not exists public.parse_samples (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  raw_masked  text not null check (length(raw_masked) between 3 and 2000),
  parsed      jsonb,
  corrected   jsonb,
  created_at  timestamptz not null default now()
);

alter table public.parse_samples enable row level security;
drop policy if exists "own rows - select" on public.parse_samples;
drop policy if exists "own rows - insert" on public.parse_samples;
drop policy if exists "own rows - update" on public.parse_samples;
drop policy if exists "own rows - delete" on public.parse_samples;
create policy "own rows - select" on public.parse_samples for select using (auth.uid() = user_id);
create policy "own rows - insert" on public.parse_samples for insert with check (auth.uid() = user_id);
create policy "own rows - update" on public.parse_samples for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own rows - delete" on public.parse_samples for delete using (auth.uid() = user_id);
grant select, insert, update, delete on public.parse_samples to authenticated;

-- Tài khoản chỉ đọc cho sao lưu tự động: tạo bằng  node scripts/setup-backup-role.mjs  (không để mật khẩu trong file SQL)
