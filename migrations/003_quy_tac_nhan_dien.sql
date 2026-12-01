-- =====================================================================
--  Migration 003 — Quy tắc tự nhận diện giao dịch (người nhận cố định)
--  Chỉ THÊM, không xoá dữ liệu. Chạy lại nhiều lần vẫn an toàn.
--
--  pattern : cụm chữ (không dấu, chữ thường) xuất hiện trong nội dung giao dịch
--  kind    : 'category' -> gán danh mục   |  'person' -> chuyển thành trả hộ / nhận lại với người trong sổ nợ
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
