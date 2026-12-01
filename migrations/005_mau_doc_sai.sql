-- =====================================================================
--  Migration 005 — Lưu mẫu tin nhắn app đọc sai (để chỉnh bộ đọc parser.js)
--  raw_masked: nội dung ĐÃ CHE số tài khoản / mã GD / số dư (che ngay trên máy trước khi gửi)
--  parsed    : app đọc ra gì     corrected: bạn sửa lại thành gì (nếu có)
--  Chỉ THÊM, không xoá dữ liệu. Chạy lại nhiều lần vẫn an toàn.
--  AI đọc mẫu:  node scripts/run-sql.mjs -e "select raw_masked, parsed, corrected from public.parse_samples order by created_at"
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
