# Sổ Thu Chi

App quản lý thu chi cá nhân, chạy hoàn toàn ở trình duyệt (không cần server riêng).
Dữ liệu lưu trên **Supabase** (Postgres + Auth), đồng bộ giữa điện thoại và máy tính.

- Frontend: HTML/CSS/JS thuần, **không cần build**
- Backend: không có — Supabase lo database, xác thực và API
- Bảo mật: Row Level Security (mỗi tài khoản chỉ thấy dữ liệu của mình)
- Tính năng: nhiều tài khoản (ngân hàng, tiền mặt, ví sinh lời, **thẻ tín dụng**, **trả sau**),
  thu / chi / **chuyển khoản nội bộ**, danh mục tự quản lý, **ngân sách** tổng + theo danh mục, **biểu đồ**

## Cách ghi cho đúng

| Tình huống | Ghi là |
|---|---|
| Trả tiền bằng tài khoản ngân hàng / ví | **Chi**, chọn tài khoản đó |
| Quẹt thẻ tín dụng / mua ShopeePay trả sau | **Chi**, chọn tài khoản thẻ (dư nợ tăng) |
| Thanh toán sao kê thẻ / trả nợ trả sau | **Chuyển khoản**: ngân hàng → thẻ (không tính là chi lần nữa) |
| Chuyển tiền giữa các tài khoản của bạn | **Chuyển khoản** (không tính thu/chi) |
| Lãi ví sinh lời | **Thu**, danh mục "Lãi sinh lời" |
| Số dư thực tế lệch với app | Bấm vào thẻ tài khoản → sửa **Số dư hiện tại** |
| Trả thẻ / ví trả sau (toàn bộ hoặc một phần) | Nút **Thanh toán** trên thẻ → sửa số tiền nếu trả một phần |
| Đóng hoá đơn / mua đồ **hộ** người khác | **Sổ nợ** → chọn người → **Trả hộ** (không tính là chi) |
| Người đó trả lại tiền | **Sổ nợ** → chọn người → **Nhận tiền lại** (không tính là thu) |
| Người thân không trả lại (biếu luôn) | **Sổ nợ** → chọn người → **Xoá nợ** → chọn danh mục (tính là chi) |
| Mua trả góp qua thẻ | **Trả góp** (dưới cùng) → thêm khoản: tổng tiền tính chi lúc mua; mỗi tháng app nhắc **Đến hạn**, bấm **Ghi** |
| Khoản trả góp **đang trả dở** (mua trước khi dùng app) | Thêm như trên, điền ô **"Đã trả bao nhiêu kỳ rồi?"**. App đếm tiếp từ kỳ sau, không tạo giao dịch và không đổi dư nợ thẻ |

Ngân sách đặt một lần và áp dụng cho mọi tháng.

---

## 1. Tạo project Supabase (một lần)

1. Vào https://supabase.com → đăng ký / đăng nhập → **New project**.
   Đặt tên, chọn region gần (Singapore), đặt **database password** (lưu lại, không cần cho app).
2. Đợi project khởi tạo xong (~1–2 phút).

## 2. Tạo bảng + bảo mật

1. Trong project: menu trái → **SQL Editor** → **New query**.
2. (Nếu project có bảng cũ không dùng) chạy [`reset.sql`](reset.sql) trước — **xoá sạch schema `public`, không hoàn tác được**.
3. Mở file [`schema.sql`](schema.sql), copy toàn bộ, dán vào, nhấn **Run**.
   → Tạo các bảng `accounts`, `transactions`, `categories`, `budgets` và bật RLS.

## 3. Bật đăng nhập bằng email

1. Menu trái → **Authentication** → **Sign In / Providers** → đảm bảo **Email** đang bật.
2. Vì chỉ mình bạn dùng, nên **tắt xác nhận email** cho đỡ phiền:
   **Authentication → Sign In / Providers → Email →** tắt **Confirm email** → **Save**.
   (Nếu để bật, sau khi đăng ký bạn phải mở email bấm xác nhận rồi mới đăng nhập được.)

## 4. Lấy khóa kết nối và điền vào app

1. Menu trái → **Project Settings** → **API**.
2. Copy 2 giá trị:
   - **Project URL**
   - **Project API keys → `anon` `public`**
3. Trong thư mục này, copy `config.example.js` thành **`config.js`** rồi điền 2 giá trị trên:

   ```js
   window.APP_CONFIG = {
     SUPABASE_URL: "https://xxxx.supabase.co",
     SUPABASE_ANON_KEY: "eyJhbGci....(anon key)",
   };
   ```

   > `config.js` đã nằm trong `.gitignore` nên không bị đưa lên git.
   > `anon key` được thiết kế để dùng ở trình duyệt — an toàn khi đã bật RLS (bước 2).

## 5. Chạy app trên máy

App là web tĩnh, cần một static server. Chọn **một** cách:

```powershell
# Cách A — Node (đã cài sẵn)
npx serve -l 5173 .
```

```powershell
# Cách B — Python
python -m http.server 5173
```

Mở trình duyệt: **http://localhost:5173**
→ Đăng ký tài khoản (email + mật khẩu ≥ 6 ký tự) → bắt đầu nhập thu chi.

## 6. Dùng trên điện thoại

**Cùng mạng Wi-Fi với máy đang chạy server:**

1. Lấy IP LAN của máy chạy server:
   ```powershell
   ipconfig   # tìm dòng IPv4, ví dụ 192.168.1.50
   ```
2. Trên điện thoại mở: `http://192.168.1.50:5173`
   (Nếu không vào được, mở cổng 5173 trong Windows Firewall cho mạng Private.)
3. Đăng nhập cùng tài khoản → dữ liệu đồng bộ ngay.
4. **Thêm vào màn hình chính:** Safari/Chrome → menu Chia sẻ → *Thêm vào MH chính* → có icon như app thật.

> Lưu ý: cách này cần máy tính **đang bật và chạy server**. Muốn dùng mọi lúc mà không cần giữ máy,
> xem mục tiếp theo.

## 6b. Đưa lên Netlify + dùng trên điện thoại Android (khuyên dùng)

**Bước 1 — Build** (gom đúng file cần đưa lên, KHÔNG kèm `.env`):

```powershell
npm run build
```

**Bước 2 — Đưa lên Netlify**
1. Vào https://app.netlify.com/drop, đăng nhập / tạo tài khoản Netlify.
2. Kéo thả **thư mục `dist`** (⚠️ KHÔNG kéo cả thư mục project — trong đó có `.env` chứa mật khẩu database).
3. Có link dạng `https://ten-ngau-nhien.netlify.app`. Đổi tên dễ nhớ: *Site configuration → Change site name*.
4. Lần sau cập nhật: chạy lại `npm run build`, vào site trên Netlify → tab **Deploys** → kéo thả `dist` mới.

**Bước 3 — Supabase** (để link trong email đăng ký trỏ đúng):
*Authentication → URL Configuration → Site URL* = link Netlify ở trên.

**Bước 4 — Cài lên điện thoại (Chrome Android)**
1. Mở link Netlify bằng **Chrome** → đăng nhập.
2. Menu **⋮ → Cài đặt ứng dụng** (hoặc *Thêm vào màn hình chính → Cài đặt*). Chọn **Cài đặt**, không chọn *Tạo lối tắt*.
   Icon **Thu Chi** xuất hiện như app thật. Hướng dẫn chi tiết + xử lý sự cố: [HUONG_DAN_GITHUB.md](HUONG_DAN_GITHUB.md) **Phần H**.
3. Mở app từ icon một lần.

**Bước 5 — Ghi giao dịch bằng Chia sẻ**
- Trong app ngân hàng / ví: mở giao dịch → **Chia sẻ** biên lai (ảnh) → chọn **Thu Chi** → form tự điền → chọn danh mục → **Lưu**.
- Thông báo trên thanh trạng thái: chụp màn hình → **Chia sẻ** ảnh → **Thu Chi**.
- SMS / chữ: copy → mở app → nút **📋** → dán → **Đọc**.
- Lần đầu đọc ảnh, app tải bộ đọc chữ tiếng Việt (vài MB) — nên dùng Wi-Fi.
- Không thấy **Thu Chi** trong danh sách chia sẻ? App phải được **cài** (bước 4), không phải chỉ lưu dấu trang. Mở app một lần rồi thử lại.

**Tự nhận diện:** mỗi lần lưu giao dịch nhập từ tin nhắn, app nhớ *người nhận / nội dung → danh mục hoặc người trong sổ nợ*. Xem / sửa / thêm tay ở **Danh mục → ⚡ Quy tắc tự nhận diện**.

## 7. (Tùy chọn) Đưa lên mạng để dùng mọi lúc — miễn phí

Vì dữ liệu đã nằm trên Supabase, chỉ cần host phần web tĩnh ở đâu đó luôn online:

- **Netlify Drop** (nhanh nhất): https://app.netlify.com/drop — kéo-thả cả thư mục này vào là có link.
- **Vercel / Cloudflare Pages**: nối với GitHub repo, mỗi lần push tự deploy.

Nhớ tạo `config.js` ở bản deploy (hoặc commit nếu repo của bạn là private và bạn chấp nhận).

---

## Chạy SQL từ máy tính (tùy chọn)

Thay vì dán SQL vào dashboard, có thể chạy từ máy:

1. Điền `DATABASE_URL` trong file `.env` (chuỗi **Session pooler**, xem hướng dẫn trong file).
2. `npm install` (một lần), rồi:

```powershell
node scripts/run-sql.mjs schema.sql
```

Script tự mã hoá ký tự đặc biệt trong mật khẩu và không in mật khẩu ra màn hình.

**Database đã cài bản cũ?** Chạy các file trong thư mục `migrations/` theo thứ tự
(chỉ thêm cấu trúc, không xoá dữ liệu):

```powershell
node scripts/run-sql.mjs migrations/002_so_no_tra_gop.sql
```

## Cập nhật app

Sau khi sửa `app.js` / `styles.css`, tăng số `?v=` trong `index.html` để điện thoại tải bản mới
thay vì dùng bản cũ trong bộ nhớ đệm.

## Cấu trúc thư mục

| File | Vai trò |
|------|---------|
| `index.html` | Khung giao diện |
| `styles.css` | Giao diện (mobile-first, có dark mode) |
| `app.js` | Logic: auth, thu/chi, ngân sách, biểu đồ |
| `config.example.js` | Mẫu cấu hình Supabase (copy thành `config.js`) |
| `schema.sql` | Tạo bảng + RLS trên Supabase |
| `AGENTS.md` | Tài liệu bàn giao cho trợ lý AI (kiến trúc, dữ liệu, quy ước, việc tiếp theo). `CLAUDE.md` trỏ sang file này |
| `parser.js` | Đọc giao dịch từ tin nhắn / ảnh, quy tắc tự nhận diện |
| `sw.js`, `manifest.webmanifest`, `icon*.png/svg` | Cài lên màn hình chính, nhận Chia sẻ từ Android |
| `scripts/build.mjs` | Gom file lên `dist/` để đưa lên Netlify |
| `migrations/` | Cập nhật database đã cài (chỉ thêm, không xoá) |
| `tests/` | Test bộ đọc giao dịch (`npm test`) |

## Khắc phục sự cố

- **Màn hình báo "Chưa cấu hình Supabase"** → chưa tạo `config.js` hoặc còn để `YOUR_...`.
- **Đăng ký xong không vào được** → bật lại rồi tắt **Confirm email** (bước 3), hoặc mở email xác nhận.
- **Lưu/đọc báo lỗi RLS** → chạy lại `schema.sql`, đảm bảo đã **Run** thành công.
- **Điện thoại không mở được IP LAN** → kiểm tra cùng Wi-Fi và Windows Firewall cổng 5173.
