-- =====================================================================
--  Migration 002 — Sổ nợ theo người + Trả góp thẻ
--  Chỉ THÊM cấu trúc, không xoá dữ liệu. Chạy lại nhiều lần vẫn an toàn.
-- =====================================================================

-- 1. Loại tài khoản mới: 'receivable' = sổ nợ với một người
--    số dư dương = người đó đang nợ bạn; âm = bạn đang nợ họ
alter table public.accounts drop constraint if exists accounts_kind_check;
alter table public.accounts add constraint accounts_kind_check
  check (kind in ('asset', 'credit', 'receivable'));

-- 2. Kế hoạch trả góp trên thẻ tín dụng / ví trả sau
create table if not exists public.installments (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name                text not null,
  account_id          uuid not null references public.accounts (id) on delete cascade,  -- thẻ
  pay_from_account_id uuid references public.accounts (id) on delete set null,          -- thường trả từ TK nào
  total_amount        numeric(14, 2) not null check (total_amount > 0),
  periods             int not null check (periods between 1 and 120),
  amount_per_period   numeric(14, 2) not null check (amount_per_period > 0),
  due_day             int not null check (due_day between 1 and 31),
  start_month         text not null check (start_month ~ '^\d{4}-\d{2}$'),
  note                text,
  created_at          timestamptz not null default now()
);

-- 3. Gắn giao dịch với kế hoạch trả góp (khoản mua + các kỳ thanh toán)
alter table public.transactions
  add column if not exists installment_id uuid references public.installments (id) on delete set null;
create index if not exists transactions_installment_idx
  on public.transactions (installment_id) where installment_id is not null;

-- 4. RLS cho bảng mới
alter table public.installments enable row level security;
drop policy if exists "own rows - select" on public.installments;
drop policy if exists "own rows - insert" on public.installments;
drop policy if exists "own rows - update" on public.installments;
drop policy if exists "own rows - delete" on public.installments;
create policy "own rows - select" on public.installments for select using (auth.uid() = user_id);
create policy "own rows - insert" on public.installments for insert with check (auth.uid() = user_id);
create policy "own rows - update" on public.installments for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own rows - delete" on public.installments for delete using (auth.uid() = user_id);
grant select, insert, update, delete on public.installments to authenticated;
