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
