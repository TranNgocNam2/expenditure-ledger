-- =====================================================================
--  Migration 004 — Lưu trữ (ẩn) tài khoản thay vì xoá
--  Xoá tài khoản sẽ xoá luôn các chuyển khoản liên quan -> làm sai số dư
--  tài khoản bên kia. Vì vậy tài khoản đã có giao dịch chỉ được LƯU TRỮ.
--  Chỉ THÊM, không xoá dữ liệu. Chạy lại nhiều lần vẫn an toàn.
-- =====================================================================
alter table public.accounts
  add column if not exists archived boolean not null default false;
