-- =====================================================================
--  Migration 006 — Số kỳ đã trả TRƯỚC khi dùng app
--  Dùng cho khoản trả góp đang trả dở: bạn khai "đã trả 3 kỳ" thì app
--  đếm tiếp từ kỳ 4. KHÔNG tạo giao dịch, KHÔNG đổi số dư thẻ
--  (dư nợ thẻ bạn nhập lúc tạo tài khoản đã là số thực tế).
--  Tổng số kỳ đã trả = paid_before + số giao dịch transfer có installment_id.
--  Chỉ THÊM, không xoá dữ liệu. Chạy lại nhiều lần vẫn an toàn.
-- =====================================================================
alter table public.installments
  add column if not exists paid_before int not null default 0 check (paid_before >= 0);
