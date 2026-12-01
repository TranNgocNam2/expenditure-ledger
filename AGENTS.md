# AGENTS.md — Bàn giao dự án cho AI

> File này dành cho trợ lý AI (Claude, Codex, Cursor, Copilot…). Đọc hết file này TRƯỚC khi sửa code.
> Người dùng là người Việt — **luôn trả lời bằng tiếng Việt**, giải thích ngắn gọn, dễ hiểu (không chuyên lập trình sâu).
> Cập nhật lần cuối: 01/12/2026.

## 1. Dự án là gì
**Sổ Thu Chi** — app quản lý thu chi **cá nhân, 1 người dùng, nhiều thiết bị** (chủ yếu Android). Tiền **VND**, giao diện **tiếng Việt**.
- Frontend: **HTML/CSS/JS thuần, KHÔNG build step, KHÔNG framework** (không React/Vite). Chạy bằng static server.
- Backend: **KHÔNG có server riêng** (người dùng đã chọn). Dùng **Supabase** (Auth + Postgres + RLS), gọi thẳng từ trình duyệt bằng `supabase-js`.
- Hosting dự kiến: **Netlify** (deploy thư mục `dist/`), cài lên Android dạng **PWA** + nhận **Chia sẻ** (Web Share Target).
- Thư viện CDN (jsDelivr, ghim phiên bản): `@supabase/supabase-js@2.45.4`, `chart.js@4.4.4`, `tesseract.js@5.1.1` (OCR, tải lười khi cần).
- Nếu người dùng muốn thêm backend: họ đã nói **dùng Golang**. Hiện không có.

## 2. Cấu trúc file
| File | Vai trò |
|---|---|
| `index.html` | Toàn bộ khung giao diện + các "sheet" (bottom sheet) dạng `<section id="xxx-sheet">` + `<div id="xxx-backdrop">` |
| `app.js` | Toàn bộ logic (~1900 dòng, 1 IIFE). Chia mục bằng comment khối: TẢI DỮ LIỆU, HIỂN THỊ, SHEET: GIAO DỊCH / TÀI KHOẢN / DANH MỤC / NGÂN SÁCH, NHẬP TỪ TIN NHẮN, QUY TẮC, THANH TOÁN THẺ, SỔ NỢ, TRẢ GÓP, GẮN SỰ KIỆN |
| `parser.js` | Đọc giao dịch từ chữ (SMS/thông báo/OCR) + `maskSensitive` (che số TK/số dư). Thuần → gắn `TxParser` vào `window`/`globalThis` |
| `calc.js` | Phép tính tiền **thuần** (số dư, tổng thu chi, thống kê tháng, kỳ trả góp) → `window.Calc`. app.js gọi lại các hàm này. **Sửa logic tiền thì sửa ở đây + test** |
| `_headers` | Header bảo mật Netlify (CSP, chống nhúng iframe…). Thêm thư viện/dịch vụ ngoài mới → **phải thêm host vào CSP** |
| `styles.css` | Giao diện mobile-first, token màu ở `:root`, có dark mode |
| `sw.js` | Service worker — **CHỈ** nhận POST "Chia sẻ" (`/share-target`) → lưu Cache `share` → chuyển về `index.html?share=1`. **Không cache trang** (cố ý) |
| `manifest.webmanifest` | PWA + `share_target` (text + ảnh) |
| `config.js` | URL + publishable key Supabase. **gitignored**. Mẫu: `config.example.js` |
| `schema.sql` | Schema đầy đủ cho cài mới. `reset.sql` = xoá sạch schema public. `setup_all.sql` = reset + schema (sinh ra bằng cách nối 2 file) |
| `migrations/00x_*.sql` | Thay đổi cho DB đã cài. **Chỉ thêm, không xoá dữ liệu**, chạy lại được (idempotent) |
| `scripts/run-sql.mjs` | Chạy SQL bằng `DATABASE_URL` trong `.env` (thư viện `pg`). Tự mã hoá ký tự đặc biệt trong mật khẩu, không in mật khẩu |
| `scripts/build.mjs` | Copy **danh sách file cho phép** vào `dist/` (thêm file mới cho web → thêm vào `FILES`). `config.js` lấy từ biến môi trường `SUPABASE_URL`/`SUPABASE_ANON_KEY` nếu có (Netlify), không thì từ file. **Tự gắn `?v=<hash nội dung>`** cho css/js trong `dist/index.html`. Chặn nếu config chứa key bí mật |
| `scripts/serve.mjs` | Chạy `dist/` trên http://localhost:5175 **với đúng header của `_headers`** → dùng để kiểm tra CSP trước khi deploy |
| `scripts/lib/db.mjs` | Kết nối DB dùng chung: `DATABASE_URL` từ biến môi trường hoặc `.env`, tự mã hoá ký tự đặc biệt trong mật khẩu |
| `scripts/backup.mjs` | Xuất mọi bảng ra `backups/sao-luu-YYYY-MM-DD.json` (ngày giờ VN). Danh sách bảng: `BACKUP_TABLES` |
| `scripts/setup-backup-role.mjs` | Tạo/đổi mật khẩu role **chỉ đọc** `backup_reader` (grant select + policy RLS "backup read"), mật khẩu gửi dạng băm SCRAM, ghi chuỗi kết nối vào `.backup-db-url.txt` (gitignored, không in ra) |
| `.github/workflows/backup.yml` | GitHub Actions sao lưu **3h sáng thứ Hai giờ VN**, secret `BACKUP_DATABASE_URL`, artifact giữ 90 ngày |
| `scripts/pack.ps1` | Đóng gói zip mã nguồn an toàn (danh sách cho phép, tự huỷ nếu lọt `.env` / `.backup-db-url.txt` / `backups/`) |
| `tests/parser.test.mjs` | Test bộ đọc giao dịch + che thông tin (mẫu GIẢ LẬP) |
| `tests/calc.test.mjs` | Test số dư, chuyển khoản/trả hộ/xoá nợ, sửa số dư, thống kê tháng, trả góp (số liệu đã đối chiếu tay) |
| `README.md` | Hướng dẫn cài & dùng cho người. `HUONG_DAN_GITHUB.md` = GitHub → Netlify → cài Android, có checklist + trạng thái |

## 3. Lệnh thường dùng
```bash
npm test                                   # test parser + calc — mọi dòng phải ✔
npm run build                              # tạo dist/ để deploy (tự gắn ?v=)
node scripts/serve.mjs                     # chạy dist/ có header bảo mật -> http://localhost:5175
node scripts/backup.mjs                    # sao lưu JSON vào backups/ (cần .env hoặc DATABASE_URL)
node scripts/setup-backup-role.mjs         # tạo / đổi mật khẩu role chỉ đọc cho sao lưu tự động
node --check app.js                        # kiểm tra cú pháp sau khi sửa
python -m http.server 5173 --bind 127.0.0.1   # chạy thử → http://localhost:5173
node scripts/run-sql.mjs migrations/00x_ten.sql   # chạy migration (cần .env)
node scripts/run-sql.mjs -e "select ..."          # chạy 1 câu SQL
powershell -ExecutionPolicy Bypass -File scripts\pack.ps1   # đóng gói zip
```

## 4. Mô hình dữ liệu (Supabase, schema `public`, tất cả có RLS `auth.uid() = user_id`)
- **accounts**: `name, icon, kind ('asset'|'credit'|'receivable'), credit_limit, initial_balance, sort, archived`
  - `archived` (migration 004) **đã có cột nhưng app CHƯA dùng** — người dùng hoãn tính năng "Lưu trữ tài khoản". Lỗi đã biết: xoá tài khoản sẽ cascade xoá cả chuyển khoản sang tài khoản khác → lệch số dư tài khoản kia.
  - `asset` = ngân hàng/tiền mặt/ví/ví sinh lời · `credit` = thẻ tín dụng/ví trả sau · `receivable` = **sổ nợ 1 người** (Nam, Mẹ…)
  - **Số dư có dấu**: `balance = initial_balance + Σbiến động`. Credit âm = dư nợ. Receivable dương = người đó nợ mình, âm = mình nợ họ.
  - Sửa "số dư hiện tại" trong form → tính lại `initial_balance = target − flows` (KHÔNG tạo giao dịch giả). Chỉ tính lại khi người dùng thật sự sửa ô số dư (`acc.balText`).
- **transactions**: `type ('income'|'expense'|'transfer'), amount (>0), account_id, to_account_id, category, note, occurred_at (date), installment_id`
  - Ràng buộc `tx_shape`: income/expense cần `category`, không có `to_account_id`; transfer cần `to_account_id ≠ account_id`.
  - **Transfer KHÔNG tính vào thu/chi** — dùng cho: chuyển giữa tài khoản mình, **trả thẻ**, **trả hộ** (tiền → người), **nhận lại** (người → tiền), **kỳ trả góp**.
  - Expense trên tài khoản `receivable` = **xoá nợ** (biếu luôn) → tính là chi.
- **categories**: `type, name, icon, sort`, unique `(user_id,type,name)`. Lần đầu đăng nhập app tự seed `DEFAULT_CATS`. Giao dịch lưu **tên** danh mục (text, không FK) → đổi tên danh mục thì app cập nhật luôn transactions + budgets.
- **budgets**: `category ('' = tổng chi), amount`, unique `(user_id,category)`. **Áp dụng mọi tháng** (không theo tháng).
- **installments** (trả góp trên thẻ): `name, account_id (thẻ), pay_from_account_id, total_amount, periods, amount_per_period, due_day, start_month 'YYYY-MM', paid_before`.
  - **`paid_before`** (migration 006) = số kỳ đã trả **trước khi dùng app** (khoản đang trả dở). Tổng kỳ đã trả = `paid_before + số transfer có installment_id`, **cap ở `periods`** (xem `Calc.instStatus`). Cố ý KHÔNG tạo giao dịch giả → không đụng số dư, vì dư nợ thẻ người dùng nhập lúc tạo tài khoản đã là số thực tế. Khai `paid_before > 0` lúc tạo mới → app tự bỏ tick "ghi khoản mua" (mua từ trước), người dùng tick lại được. Kiểm tra: `0 <= paid_before <= periods`.
  - Người dùng chọn **"tính hết chi tiêu lúc mua"**: khoản mua = 1 expense trên thẻ (gắn `installment_id`). Mỗi kỳ = **transfer** ngân hàng → thẻ (gắn `installment_id`). Số kỳ đã trả = đếm transfer có `installment_id`.
  - Nhắc "Đến hạn" khi kỳ kế tiếp ≤ hôm nay + 5 ngày. Người dùng **bấm 1 chạm để ghi** (không tự ghi).
- **rules** (tự nhận diện): `pattern (chữ thường không dấu), kind ('category'|'person'), category, account_id, learned`, unique `(user_id,pattern)`.
  - `learned=true` = app tự học khi lưu giao dịch nhập từ tin nhắn. **Không bao giờ ghi đè rule `learned=false`** (người dùng đặt tay). Khớp theo chuỗi con, **pattern dài nhất thắng**, so với **toàn bộ** nội dung tin.
- **parse_samples** (migration 005): `raw_masked, parsed (jsonb), corrected (jsonb)` — mẫu tin app đọc sai, người dùng bấm **⚑ Lưu mẫu**. Nội dung **đã che trên máy** bằng `maskSensitive` trước khi gửi.
  - **Cách AI chỉnh parser:** `node scripts/run-sql.mjs -e "select raw_masked, parsed, corrected from public.parse_samples order by created_at"` → thêm từng mẫu vào `tests/parser.test.mjs` (kết quả mong đợi = `corrected`) → sửa `parser.js` cho đến khi `npm test` đạt.
- **Role `backup_reader`**: chỉ SELECT trên các bảng trong `BACKUP_TABLES`, có policy RLS riêng `"backup read"` (`using (true)`). Thêm bảng mới → thêm vào `BACKUP_TABLES` (scripts/backup.mjs) rồi chạy lại `setup-backup-role.mjs` (sẽ đổi mật khẩu → cập nhật GitHub secret).

## 5. Luồng chính trong app.js
- Khởi động: `init()` → `onAuthStateChange` → `refresh(true)` → `handleSharedIfAny()`.
- `refresh()` tải song song: accounts, categories, budgets, txs (tháng đang xem), allTxs (mọi thời gian, cột tối thiểu — dùng tính số dư, báo cáo, trả góp), installments, rules → `computeFlows()` → các hàm `render*()`.
- Sheet: `showSheet(name)` / `hideSheet(name)` dựa vào cặp id `name-sheet` + `name-backdrop`. Thêm sheet mới thì thêm tên vào `SHEETS`.
- Form giao dịch: `openTxSheet(t, preset)` — `t` = sửa giao dịch có sẵn, `preset` = điền sẵn cho giao dịch mới (`type, from, to, account, amount, date, cat, note, installment_id, importInfo, context`).
- Nhập từ tin nhắn: `buildPreset(text)` = `TxParser.parseTransaction` → `guessAccount(source)` → `matchRule` (person → transfer trả hộ/nhận lại; category) → `guessCategory` → `openTxSheet`. Sau khi lưu: `learnFromImport()` (tự học rule + nhớ nguồn→tài khoản trong localStorage `src:<source>`).
- Nguồn được nhận diện: `vcb, tpbank, mb, woori, cimb, momo, zalopay, shopeepay` (xem `SOURCES`, `SOURCE_ALIASES` trong parser.js).

## 6. Quy ước & bẫy đã gặp (QUAN TRỌNG)
1. **Bảo mật:** KHÔNG commit/in ra `.env` (mật khẩu DB), `.test-user.txt`, key bí mật (`service_role`/`sb_secret_`). Frontend chỉ dùng **publishable key**. Không đọc `.env` vào hội thoại — để script đọc. Mọi bảng mới phải **bật RLS + 4 policy own-rows + grant cho `authenticated`**.
2. **Cache trình duyệt:** `npm run build` **tự gắn `?v=`** theo nội dung file vào `dist/` → bản deploy luôn mới. Chỉ khi chạy thử thẳng thư mục gốc (localhost:5173) mới cần tăng `?v=` trong `index.html` bằng tay. Thêm file JS/CSS mới → thêm vào `versioned` trong build.mjs.
3. CSS có `[hidden]{display:none!important}` — vì các class có `display:flex` đè thuộc tính `hidden`. Ẩn/hiện bằng `el.hidden`.
4. Supabase trả **tối đa 1000 dòng/lần** → luôn dùng `fetchAll()` (phân trang `.range`).
5. Không gọi Supabase trực tiếp trong callback `onAuthStateChange` (có thể treo) → đã bọc `setTimeout(...,0)`.
6. Tiền: VND số nguyên, hiển thị `Intl.NumberFormat("vi-VN")`. Ô nhập tiền chỉ giữ chữ số (`onlyDigits`), tự chèn dấu chấm.
7. Xoá dữ liệu: nút xoá phải **bấm 2 lần** (`confirmTap`). Xoá tài khoản → **cascade xoá giao dịch** của nó (app báo số giao dịch trước).
8. Đổi DB: viết **migration mới** `migrations/00N_ten.sql` (chỉ thêm, idempotent) + cập nhật `schema.sql` + tạo lại `setup_all.sql`. Kiểm tra `schema.sql` bằng cách chạy trong schema tạm rồi `rollback`.
9. Kết nối DB từ máy: dùng chuỗi **Session pooler** (`aws-0-ap-northeast-2.pooler.supabase.com`, user `postgres.<project_ref>`). Chuỗi Direct (`db.<ref>.supabase.co`) chỉ IPv6 → không phân giải được trên máy công ty.
10. Trình duyệt tích hợp trong app Claude **không hỗ trợ service worker** → phần Chia sẻ chỉ test được nửa phía app (giả lập Cache `share` rồi mở `?share=1`). Phải thử thật trên Chrome Android.
11. Máy công ty: **không mở server ra mạng LAN** (bị chặn — chính sách IT). Chỉ `--bind 127.0.0.1`.
12. Trước khi làm tính năng mới: **hỏi người dùng để làm rõ** (họ yêu cầu "cần gì hãy hỏi trước"). Khi người dùng chọn một danh sách việc → **chỉ làm đúng các việc đó** ("làm theo tin nhắn").
13. **Bảng mới** = migration + `schema.sql` + RLS 4 policy + grant `authenticated` + thêm vào `BACKUP_TABLES` + chạy lại `setup-backup-role.mjs` + thêm vào nút sao lưu trong app (`BACKUP_TABLES` trong app.js).
14. **Thêm dịch vụ / CDN ngoài** → thêm host vào CSP trong `_headers`, kiểm tra bằng `scripts/serve.mjs` (CSP sai làm app hỏng im lặng; OCR Tesseract đã được cho phép: jsDelivr + tessdata.projectnaptha.com, `wasm-unsafe-eval`, `worker-src blob:`).
15. **⚠️ DATABASE ĐANG CÓ DỮ LIỆU THẬT CỦA NGƯỜI DÙNG** (tài khoản Gmail của họ, đã nhập tài khoản ngân hàng + trả góp thật). Test cần đăng nhập: tạo user tạm bằng SQL (email `...@example.com`, đã xác nhận, không gửi email thật); test xong xoá **đúng user tạm đó theo email**:
    `delete from auth.users where email = 'ten-user-tam@example.com'`
    **TUYỆT ĐỐI KHÔNG**: `delete from auth.users` không điều kiện, `truncate`, hay chạy `reset.sql` / `setup_all.sql` trên database này. Trước mỗi lệnh xoá, chạy `select email from auth.users` để nhìn rõ đang xoá ai.

## 7. Quyết định của người dùng (đừng đổi nếu không được yêu cầu)
- Không backend; 1 tài khoản đăng nhập dùng nhiều thiết bị; xác nhận email đang **bật**.
- Chuyển khoản nội bộ không có ô phí. Không chia tiền nhóm. Trả hộ = trả hộ toàn bộ.
- Trả góp: tính hết chi tiêu lúc mua; nhắc + bấm 1 chạm. "Khoản cố định hàng tháng" chỉ áp dụng cho **trả góp** (không làm tiền nhà/Netflix định kỳ).
- Tự động nhận giao dịch: **không dùng SePay/Casso** (phí + không bắt được tiền ra ở đa số ngân hàng), **không dùng MacroDroid** (người dùng thấy phiền), **không dùng app forwarder bên thứ ba** (đọc cả OTP). Chọn: **Chia sẻ thủ công + dán + OCR**. Có thể nâng cấp sau: app Android riêng đọc thông báo (NotificationListener, chỉ app ngân hàng được chọn, bỏ tin OTP).

## 8. Trạng thái & việc tiếp theo
- ✅ Xong, đã test trên máy tính: tài khoản/thẻ/sổ nợ, thu-chi-chuyển khoản, sửa số dư, danh mục, ngân sách (tổng + theo danh mục), trả góp + nhắc, báo cáo tháng (so sánh, dự báo, xu hướng 6 tháng, % chi qua thẻ, top chi), nhập từ tin nhắn/ảnh/chia sẻ, quy tắc tự nhận diện.
- ⚠️ Database có đủ 7 bảng và **ĐANG CHỨA DỮ LIỆU THẬT** của người dùng (1 tài khoản Gmail, 8 tài khoản/ví, 2 khoản trả góp — tính đến 01/12/2026). Dữ liệu test đã dọn sạch. Đọc kỹ quy ước 15 trước khi chạy bất kỳ lệnh xoá nào.
- ✅ (01/12/2026) **Số kỳ đã trả trước khi dùng app** cho trả góp (`paid_before`, migration 006) — đã test với dữ liệu thật: khai 3 kỳ → hiện `đã trả 3/12`, kỳ tới 4, còn 9tr, không báo quá hạn, dư nợ thẻ không đổi, không tạo giao dịch.
- ✅ Cải thiện đã làm (12/2026): tách `calc.js` + test; build tự gắn `?v=`; `_headers` bảo mật (đã test cả OCR); nút **Lưu mẫu đọc sai**; nút **Tải bản sao lưu JSON**; sao lưu tự động hằng tuần (role chỉ đọc đã tạo & đã test đọc được / không ghi / không xoá được).
- ⬜ Chưa: đẩy GitHub, deploy Netlify, đặt Site URL, cài & thử trên Android thật, thêm secret `BACKUP_DATABASE_URL` (HUONG_DAN_GITHUB.md Phần J).
- 🟡 Parser dựa trên **mẫu giả lập** → khi có mẫu thật trong `parse_samples`, chỉnh theo cách ở mục 4.
- ⏸ Người dùng **hoãn** (không làm khi chưa được yêu cầu): (1) tắt đăng ký tài khoản mới trên Supabase sau khi tạo tài khoản thật; (2) giao diện "Lưu trữ tài khoản" thay cho xoá (cột `archived` đã có sẵn). Chưa có chức năng **khôi phục** từ file JSON.
- 💡 Tính năng đã đề xuất, người dùng hẹn "để sau": nhắc hạn thanh toán thẻ (ngày sao kê/hạn trả), **cảnh báo giao dịch trùng** (quan trọng khi dùng Chia sẻ), tìm kiếm & lọc, dán nhiều tin cùng lúc, đối soát số dư nhanh, xuất Excel/CSV, khoá vân tay/PIN, ảnh hoá đơn, quỹ tiết kiệm, "hôm nay còn được tiêu" ở màn chính, nhãn/sự kiện, ưu đãi hoàn tiền theo thẻ, ẩn số tiền, lịch sử từng người trong sổ nợ, lịch chi tiêu.

## 9. Cách kiểm tra sau khi sửa
1. `node --check app.js` và `npm test`.
2. Chạy server localhost, mở app, thử đúng luồng vừa sửa. Đối chiếu số dư/tổng thu chi **bằng tay** (cộng trừ từng giao dịch).
3. Sửa DB → chạy migration, kiểm tra RLS bật (`select relrowsecurity from pg_class where oid='public.ten_bang'::regclass`).
4. `npm run build` → kiểm tra `dist/` không có `.env`; nếu đụng CSS/JS/CDN → `node scripts/serve.mjs` kiểm tra không bị CSP chặn.
5. Báo lại người dùng bằng tiếng Việt: đã làm gì, đã kiểm tra gì, **cái gì chưa kiểm tra được**.
