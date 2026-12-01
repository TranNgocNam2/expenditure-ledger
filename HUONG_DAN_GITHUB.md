# Hướng dẫn đưa Sổ Thu Chi lên GitHub → Netlify → cài app trên Android

**Lộ trình:** A. đóng gói → B. cài công cụ → C. tạo kho GitHub → D. đẩy code → F. Netlify tự deploy → I. cấu hình Supabase → **H. cài app lên điện thoại Android** → J. bật sao lưu tự động hằng tuần.
(E: cập nhật code về sau · G: chạy thử trên máy ngoài.)

---

## Trạng thái hiện tại (cập nhật 01/12/2026)

| Hạng mục | Trạng thái |
|---|---|
| Code app (web, không backend) | ✅ Xong, đã test trên máy tính |
| Database Supabase (bảng + bảo mật RLS) | ✅ Đã tạo đủ 6 bảng: tài khoản, giao dịch, danh mục, ngân sách, trả góp, quy tắc |
| Dữ liệu test | ✅ **Đã xoá sạch** — database đang trống, chưa có user nào |
| Xác nhận email khi đăng ký | 🔵 Đang **bật** (đăng ký xong phải bấm link trong email) |
| Đưa lên GitHub | ⬜ Chưa làm — làm theo Phần A → D |
| Đưa lên Netlify | ⬜ Chưa làm — làm theo Phần F |
| Cấu hình Site URL Supabase | ⬜ Chưa làm — làm theo Phần I (sau khi có link Netlify) |
| Cài app lên điện thoại Android | ⬜ Chưa làm, **chưa thử trên máy thật** — làm theo Phần H |
| Bộ đọc tin nhắn ngân hàng | 🟡 Dựa trên mẫu giả lập — cần mẫu thật để chỉnh (dùng nút **⚑ Lưu mẫu** trong app) |
| Nút **Tải bản sao lưu (JSON)** trong app | ✅ Xong, đã test (cuối tab Báo cáo) |
| Sao lưu **tự động hằng tuần** | 🟡 Tài khoản DB chỉ đọc `backup_reader` **đã tạo**; chuỗi kết nối nằm trong file `.backup-db-url.txt` trên máy công ty. ⬜ Chưa thêm secret vào GitHub — làm theo Phần J |
| Header bảo mật Netlify (`_headers`) | ✅ Đã test cục bộ (kể cả đọc ảnh OCR) — Netlify tự áp dụng khi deploy |
| Tự gắn mã phiên bản khi build | ✅ `npm run build` tự làm, không cần sửa `?v=` bằng tay |
| Test tự động | ✅ `npm test`: bộ đọc tin nhắn + phần tính số dư / thu chi / trả góp |
| Ô **"Đã trả bao nhiêu kỳ rồi?"** cho trả góp đang trả dở | ✅ Xong (01/12/2026), đã test |
| Dữ liệu thật của bạn trên Supabase | ⚠️ **Đang có** — 8 tài khoản, 2 khoản trả góp. Đừng chạy `reset.sql` / `setup_all.sql` nữa (sẽ xoá sạch) |

---

## Thông tin của bạn (dùng khi làm các bước)

| Thông tin | Giá trị / Lấy ở đâu |
|---|---|
| Supabase Project URL | `https://vruaqdbpruiudnlzvzlg.supabase.co` |
| Supabase publishable key | Supabase → *Project Settings → API Keys* → **Publishable key** (`sb_publishable_...`). Cũng có trong file `config.js` của bạn |
| Mật khẩu database | ❌ App **không cần**. Chỉ dùng trong `.env` nếu chạy SQL từ máy. **Không** đưa lên GitHub / Netlify |
| Kho GitHub | Đặt tên `so-thu-chi`, chọn **Private** |
| Netlify — Build command | `npm run build` |
| Netlify — Publish directory | `dist` |
| Netlify — Environment variables | `SUPABASE_URL` = Project URL ở trên · `SUPABASE_ANON_KEY` = publishable key |
| Các ngân hàng / ví bạn dùng | TPBank, Vietcombank, MB Bank, Woori Bank, CIMB, MoMo, ZaloPay, ShopeePay |

---

## Checklist nhanh (đánh dấu khi xong)

**Trên máy hiện tại**
- [ ] A1. Chạy `scripts\pack.ps1` → có file `so-thu-chi-source.zip`
- [ ] A2. Chép file zip sang máy ngoài

**Trên máy ngoài**
- [ ] B1. Cài Git → `git --version` ra số phiên bản
- [ ] B2. Cài Node.js LTS → `node --version` ra v20 trở lên
- [ ] B3. Có tài khoản GitHub (nên bật 2FA)
- [ ] B4. `git config --global user.name ...` và `user.email ...`
- [ ] C. Tạo kho **Private** `so-thu-chi` trên GitHub, **không** tick README
- [ ] D1–D3. Giải nén zip → mở terminal trong thư mục → `git init` → `git branch -M main`
- [ ] D4. `git add .` → `git status` → **không thấy** `.env`, `config.js`, `node_modules`, `dist`
- [ ] D5. `git commit -m "..."`
- [ ] D6. `git remote add origin ...` → `git push -u origin main` → GitHub hiện đủ file

**Netlify + Supabase**
- [ ] F1–F3. Netlify → Import từ GitHub → build `npm run build`, publish `dist`
- [ ] F4. Thêm 2 biến môi trường `SUPABASE_URL`, `SUPABASE_ANON_KEY`
- [ ] F5. Deploy xong → mở link thấy trang đăng nhập
- [ ] F6. Đổi tên site cho dễ nhớ
- [ ] I1. Supabase → **Site URL** = link Netlify
- [ ] I2. Supabase → **Redirect URLs** thêm link Netlify

**Điện thoại Android**
- [ ] H1. Mở link bằng **Chrome** (không mở trong Zalo/Facebook)
- [ ] H2. Đăng ký tài khoản thật → bấm link xác nhận email → đăng nhập → thêm các tài khoản + số dư
- [ ] H3. ⋮ → **Cài đặt ứng dụng** → chọn **Cài đặt** (không chọn *Tạo lối tắt*)
- [ ] H4. Mở app từ icon 1 lần → thử **Chia sẻ** 1 giao dịch từ app ngân hàng sang **Thu Chi**
- [ ] App đọc sai tin nào → bấm **⚑ App đọc sai? Lưu mẫu** (app tự che số TK + số dư)

**Sao lưu tự động (Phần J)**
- [ ] J1. Mở file `.backup-db-url.txt` trên máy công ty → copy 1 dòng bên trong
- [ ] J2. GitHub → kho → *Settings → Secrets and variables → Actions* → secret `BACKUP_DATABASE_URL`
- [ ] J3. Tab **Actions** → *Sao lưu hằng tuần* → **Run workflow** → xanh ✅ → tải thử bản sao lưu
- [ ] J4. Xoá file `.backup-db-url.txt` khỏi máy công ty

Làm lần lượt từ trên xuống. Mỗi bước có **cách kiểm tra** — đúng rồi mới sang bước sau.

> ⚠️ **Quy tắc vàng:** KHÔNG BAO GIỜ đưa các file sau lên GitHub:
> - `.env` — chứa **mật khẩu database** Supabase
> - `.test-user.txt` — mật khẩu tài khoản test
> - `node_modules/`, `dist/` — file sinh ra tự động
>
> File `.gitignore` đã chặn sẵn các file này. Bước 4.4 sẽ kiểm tra lại cho chắc.

---

## Phần A — Trên máy hiện tại: đóng gói mã nguồn

### A1. Tạo file zip an toàn
Mở **PowerShell** trong thư mục project (`Desktop\New folder (2)`), chạy:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\pack.ps1
```

✅ Kiểm tra: thấy dòng `OK - Da tao ...so-thu-chi-source.zip (... file, khong co .env)`.
Script tự kiểm tra và **huỷ zip nếu lỡ có file bí mật**.

### A2. Mang file zip sang máy ngoài
Chép `so-thu-chi-source.zip` sang máy ngoài (USB, email cho chính mình, Google Drive cá nhân…).
Chỉ cần đúng **1 file zip** này.

---

## Phần B — Trên máy ngoài: cài công cụ (làm 1 lần)

### B1. Cài Git
- **Windows:** tải ở https://git-scm.com/download/win → cài, cứ bấm **Next** với lựa chọn mặc định.
- **macOS:** mở Terminal, gõ `git --version` → máy tự hỏi cài *Command Line Tools* → bấm **Install**.

✅ Kiểm tra: mở PowerShell (Windows) hoặc Terminal (macOS), gõ:
```powershell
git --version
```
Thấy dạng `git version 2.xx` là được. Nếu báo *"git is not recognized"* → đóng hẳn PowerShell, mở lại.

### B2. Cài Node.js (để build và chạy thử, khuyên cài)
Tải bản **LTS** ở https://nodejs.org → cài mặc định.
✅ Kiểm tra: `node --version` ra `v20` trở lên.

### B3. Tạo tài khoản GitHub
Vào https://github.com → **Sign up** (nếu chưa có). Nên bật **2FA** (xác thực 2 bước) trong *Settings → Password and authentication*.

### B4. Khai báo tên cho Git (1 lần mỗi máy)
```powershell
git config --global user.name "Ten Cua Ban"
```
```powershell
git config --global user.email "email-dung-cho-github@vi-du.com"
```
> Mẹo riêng tư: dùng email dạng `...@users.noreply.github.com` (xem ở GitHub *Settings → Emails*)
> để email thật không lộ trong lịch sử commit.

---

## Phần C — Tạo kho (repository) trên GitHub

1. Vào https://github.com/new
2. **Repository name:** `so-thu-chi` (tuỳ bạn)
3. Chọn **Private** ← quan trọng, chỉ mình bạn xem được
4. **KHÔNG** tick *Add a README*, **KHÔNG** chọn *.gitignore*, **KHÔNG** chọn *license*
   (để kho trống hoàn toàn, tránh lỗi khi đẩy lần đầu)
5. Bấm **Create repository**
6. Copy địa chỉ kho dạng `https://github.com/TEN-BAN/so-thu-chi.git` (nút copy cạnh ô HTTPS)

---

## Phần D — Đẩy code lên GitHub

### D1. Giải nén
Giải nén `so-thu-chi-source.zip` vào một thư mục mới, ví dụ `Documents\so-thu-chi`.

### D2. Mở terminal trong thư mục đó
- **Windows:** mở thư mục trong File Explorer → bấm vào thanh địa chỉ → gõ `powershell` → Enter.
- **macOS:** Terminal → gõ `cd ` (có dấu cách) rồi kéo thả thư mục vào cửa sổ → Enter.

### D3. Khởi tạo Git
```powershell
git init
```
```powershell
git branch -M main
```

### D4. Thêm file và KIỂM TRA trước khi commit
```powershell
git add .
```
```powershell
git status
```
✅ Kiểm tra danh sách *"Changes to be committed"*:
- **PHẢI có:** `index.html`, `app.js`, `parser.js`, `calc.js`, `styles.css`, `_headers`, `schema.sql`, `scripts/...`, `.github/workflows/backup.yml`, `.env.example`, `config.example.js`, `.gitignore`…
- **TUYỆT ĐỐI KHÔNG có:** `.env`, `config.js`, `.test-user.txt`, `.backup-db-url.txt`, `backups/`, `node_modules`, `dist`, `*.zip`

> Nếu lỡ thấy file không được phép → gỡ ra trước khi commit:
> ```powershell
> git rm --cached ten-file
> ```

### D5. Commit (lưu một mốc)
```powershell
git commit -m "Sổ Thu Chi: phiên bản đầu"
```

### D6. Nối với kho GitHub và đẩy lên
Thay địa chỉ bằng địa chỉ bạn copy ở Phần C:
```powershell
git remote add origin https://github.com/TEN-BAN/so-thu-chi.git
```
```powershell
git push -u origin main
```

**Đăng nhập lần đầu:**
- **Windows:** hiện cửa sổ *Git Credential Manager* → chọn **Sign in with your browser** → trình duyệt mở GitHub → **Authorize** → quay lại terminal, tự đẩy tiếp.
- **macOS / nếu bị hỏi username + password:** GitHub **không nhận mật khẩu tài khoản**. Tạo token:
  GitHub → *Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token*
  → *Repository access*: chọn kho `so-thu-chi` → *Permissions → Contents*: **Read and write** → Generate.
  Khi terminal hỏi *Password*, **dán token** (không phải mật khẩu).

✅ Kiểm tra: tải lại trang kho trên GitHub → thấy đủ file, **không thấy `.env`, `config.js`**.

---

## Phần E — Cập nhật code về sau

Mỗi lần sửa xong:
```powershell
git add .
```
```powershell
git status
```
(liếc lại như bước D4)
```powershell
git commit -m "Mô tả ngắn thay đổi"
```
```powershell
git push
```

---

## Phần F — (Khuyên làm) Netlify tự deploy mỗi lần push

Thay cho việc kéo thả `dist` bằng tay: mỗi lần `git push`, Netlify tự build và cập nhật app.

1. Vào https://app.netlify.com → **Add new site → Import an existing project → GitHub**.
2. Cho phép Netlify truy cập GitHub → chọn **chỉ kho `so-thu-chi`**.
3. Cấu hình build:
   - **Build command:** `npm run build`
   - **Publish directory:** `dist`
4. **Environment variables** (bấm *Add environment variables*) — vì `config.js` không có trên GitHub:
   | Key | Value |
   |---|---|
   | `SUPABASE_URL` | `https://vruaqdbpruiudnlzvzlg.supabase.co` |
   | `SUPABASE_ANON_KEY` | publishable key `sb_publishable_...` (Supabase → Project Settings → API) |
   > Chỉ dùng **publishable / anon key**. Không bao giờ dán *secret / service_role key* hay mật khẩu database vào đây.
5. Bấm **Deploy**. ✅ Kiểm tra: tab *Deploys* báo **Published**, mở link → thấy trang đăng nhập (không báo "Chưa cấu hình Supabase").
6. Đổi tên miền dễ nhớ: *Site configuration → Change site name*.
7. Cấu hình Supabase theo **Phần I** (Site URL + Redirect URLs).
   Nếu bỏ qua, link xác nhận trong email đăng ký sẽ trỏ về `localhost` và báo lỗi.
8. Cài lên điện thoại: làm tiếp **Phần H**.

Từ giờ: sửa code → `git push` → 1–2 phút sau điện thoại có bản mới.
(Nhớ tăng số `?v=` trong `index.html` khi sửa `app.js` / `styles.css`, xem README "Cập nhật app".)

---

## Phần I — Cấu hình Supabase (làm sau khi có link Netlify)

Áp dụng cho cả 2 cách đưa lên Netlify (nối GitHub ở Phần F, hoặc kéo thả `dist`).

### I1. Site URL
1. Vào https://supabase.com/dashboard → chọn project `vruaqdbpruiudnlzvzlg`.
2. Menu trái **Authentication** → **URL Configuration**.
3. Ô **Site URL**: xoá giá trị cũ (thường là `http://localhost:3000`), dán link Netlify, ví dụ `https://so-thu-chi-cua-ban.netlify.app`.
4. Bấm **Save**.

### I2. Redirect URLs
Cùng trang trên, mục **Redirect URLs** → **Add URL** → thêm:
- `https://so-thu-chi-cua-ban.netlify.app/**`
- `http://localhost:5173/**` (để vẫn chạy thử được trên máy tính)

Bấm **Save**.

✅ Kiểm tra: đăng ký thử → link trong email mở ra trang Netlify của bạn, không phải `localhost`.

### I3. Xác nhận email (tuỳ chọn)
- Hiện đang **bật**: đăng ký phải bấm link trong email. An toàn hơn — người lạ có link app cũng khó tạo tài khoản rác.
- Muốn tắt cho nhanh: **Authentication → Sign In / Providers → Email** → tắt **Confirm email** → **Save**.
  Sau khi bạn đã tạo xong tài khoản của mình, nên **bật lại**.

### I4. Lưu ý gói miễn phí
- Project Supabase miễn phí sẽ **tạm dừng nếu 7 ngày không có hoạt động**. Dùng app hằng ngày thì không sao.
- Nếu bị dừng: vào dashboard → project → **Restore / Resume project** (dữ liệu vẫn còn).

---

## Phần H — Cài web app lên màn hình chính Android

Cần có link Netlify (Phần F, hoặc kéo thả `dist` như README mục 6b). Dùng **Chrome** trên điện thoại.

### H1. Mở đúng trình duyệt
- Mở link `https://ten-ban.netlify.app` bằng **Chrome**.
- ⚠️ Nếu bấm link từ **Zalo / Messenger / Facebook**, nó mở trong trình duyệt riêng của app đó → **không cài được**.
  Bấm **⋮ → Mở bằng Chrome** (hoặc copy link dán vào Chrome).
- Chrome nên được cập nhật bản mới (CH Play → Chrome → Cập nhật).

### H2. Tạo tài khoản thật (lần đầu)
1. Trên trang đăng nhập bấm **Chưa có tài khoản? Đăng ký** → nhập email thật + mật khẩu (≥ 6 ký tự).
2. Supabase đang **bật xác nhận email** → mở hộp thư, bấm link xác nhận
   (cần đã đặt *Site URL* ở Phần F bước 7). Kiểm tra cả mục Spam/Quảng cáo.
3. Quay lại app → **Đăng nhập**. App tự mở màn **Tạo tài khoản đầu tiên** → thêm các tài khoản:
   TPBank, Vietcombank, MB, Woori, CIMB, MoMo, ZaloPay, ShopeePay (loại *Tiền / Ví*),
   thẻ tín dụng / ShopeePay trả sau (loại *Thẻ / Trả sau*) — nhập **số dư / dư nợ hiện tại** của từng cái.
   > Mẹo: đặt tên tài khoản có chữ của ngân hàng (VD "MB Bank", "Vietcombank") để app tự nhận đúng tài khoản khi bạn chia sẻ giao dịch.

### H3. Cài lên màn hình chính
1. Trong Chrome, đợi vài giây — thường sẽ hiện thanh **"Cài đặt Thu Chi"** ở dưới → bấm **Cài đặt**.
2. Không thấy thanh đó: bấm **⋮** (góc trên bên phải) → **Cài đặt ứng dụng**
   (máy khác có thể ghi **Thêm vào màn hình chính**).
3. Nếu hiện hộp chọn **"Cài đặt"** hoặc **"Tạo lối tắt"** → chọn **Cài đặt**.
   ⚠️ *Lối tắt* chỉ là dấu trang: **không hiện trong menu Chia sẻ**.
4. Đợi vài giây, icon **Thu Chi** (chữ ₫ nền xanh) xuất hiện ở màn hình chính và ngăn kéo ứng dụng.

✅ Kiểm tra: mở app từ icon → chạy **toàn màn hình, không có thanh địa chỉ** của Chrome.
Trong *Cài đặt điện thoại → Ứng dụng* cũng thấy **Thu Chi** như một app bình thường.

### H4. Ghi giao dịch bằng Chia sẻ
1. Mở app **Thu Chi** từ icon **một lần** sau khi cài (để Android đăng ký app vào menu Chia sẻ).
2. Vào app ngân hàng / ví → mở một giao dịch → **Chia sẻ** (biên lai / ảnh) →
   tìm **Thu Chi** trong danh sách (có thể phải bấm **Thêm** / **Xem thêm** để thấy; nhấn giữ để ghim lên đầu).
3. App mở form đã điền sẵn số tiền, ngày, nội dung → chọn danh mục nếu cần → **Lưu**.
4. Thông báo trên thanh trạng thái: chụp màn hình → bấm **Chia sẻ** ở ảnh chụp → **Thu Chi**.
5. SMS: nhấn giữ tin → **Sao chép** → mở app → nút **📋** → dán → **Đọc**.

Lần đầu đọc ảnh, app tải bộ đọc chữ tiếng Việt (vài MB) → nên bật Wi-Fi.

### H5. Không thấy Thu Chi trong menu Chia sẻ?
| Nguyên nhân | Cách xử lý |
|---|---|
| Đã chọn *Tạo lối tắt* thay vì *Cài đặt* | Xoá lối tắt → làm lại H3, chọn **Cài đặt** |
| Cài từ trình duyệt Zalo/Facebook/Samsung Internet | Gỡ → cài lại bằng **Chrome** (H1) |
| Chưa mở app sau khi cài | Mở app từ icon một lần, rồi thử chia sẻ lại |
| Chrome cũ | Cập nhật Chrome, khởi động lại điện thoại |
| App ngân hàng chỉ cho chia sẻ vào vài app cố định | Dùng cách chụp màn hình → chia sẻ ảnh, hoặc sao chép chữ → 📋 |

### H6. Cập nhật và gỡ app
- **Cập nhật:** mỗi lần bạn `git push` (Phần E), Netlify deploy bản mới → **đóng hẳn app rồi mở lại** là có bản mới.
  Icon / tên app có thể mất đến 1 ngày mới đổi theo.
- **Gỡ:** nhấn giữ icon → **Gỡ cài đặt**. Dữ liệu vẫn nằm trên Supabase, cài lại và đăng nhập là thấy đủ.
- **Dùng thêm trên máy tính:** mở link Netlify bằng Chrome/Edge trên máy tính → biểu tượng **cài đặt** ở cuối thanh địa chỉ → cùng tài khoản, dữ liệu đồng bộ.

---

## Phần J — Bật sao lưu tự động hằng tuần (GitHub Actions)

GitHub tự chạy `scripts/backup.mjs` lúc **3 giờ sáng thứ Hai** (giờ Việt Nam), xuất toàn bộ dữ liệu ra file JSON
và giữ **90 ngày** (~13 bản gần nhất). Miễn phí với kho Private. Dùng tài khoản database **chỉ đọc**
`backup_reader` — dù lộ cũng không sửa/xoá được dữ liệu (đã test: thử ghi và xoá đều bị từ chối).

> Cần làm xong Phần D (code đã lên GitHub) trước.

### J1. Lấy chuỗi kết nối chỉ đọc
- **Trên máy công ty:** mở `Desktop\New folder (2)\.backup-db-url.txt` bằng Notepad → copy **toàn bộ 1 dòng**
  (dạng `postgresql://backup_reader.vruaqdbpruiudnlzvzlg:...@aws-0-ap-northeast-2.pooler.supabase.com:5432/postgres`).
- File này **không** có trong zip và bị `.gitignore` chặn — đừng gửi nó cho ai, đừng dán vào chat.
- Mất file / muốn đổi mật khẩu: trên máy có `.env` (quyền admin) chạy `node scripts/setup-backup-role.mjs`
  → tạo mật khẩu mới + file mới → làm lại J2.

### J2. Thêm secret vào GitHub
1. Mở kho `so-thu-chi` trên GitHub → **Settings** (tab trên cùng của kho).
2. Menu trái **Secrets and variables → Actions** → **New repository secret**.
3. **Name:** `BACKUP_DATABASE_URL` (gõ đúng chữ hoa) · **Secret:** dán dòng đã copy → **Add secret**.

### J3. Chạy thử ngay
1. Tab **Actions** của kho → bên trái chọn **Sao lưu hằng tuần** → **Run workflow** → **Run workflow**.
2. Đợi ~1 phút → dấu ✅ xanh. Bấm vào lần chạy → kéo xuống **Artifacts** → tải `sao-luu-1` (file zip chứa JSON).
3. ✅ Kiểm tra: mở file JSON thấy các mục `accounts`, `transactions`… có dữ liệu của bạn.
- Nếu ❌ đỏ: bấm vào lần chạy → bước **Sao lưu database** xem lỗi. Hay gặp: tên secret gõ sai, hoặc dán thiếu ký tự.

### J4. Dọn dẹp
Xoá file `.backup-db-url.txt` trên máy công ty (đã nằm an toàn trong GitHub secret).

### Lưu ý
- Lỗi khi chạy tự động → GitHub **gửi email** cho bạn.
- GitHub có thể **tự tắt lịch chạy** nếu kho lâu ngày không có thay đổi nào. Thỉnh thoảng vào tab **Actions** xem;
  nếu thấy thông báo bị tắt → bấm **Enable workflow**.
- Ngoài bản tự động, trong app có nút **⬇ Tải bản sao lưu (JSON)** (cuối tab **Báo cáo**) để tải về điện thoại bất cứ lúc nào.
- Khôi phục từ file JSON: hiện **chưa có** chức năng tự động — khi cần, đưa file JSON + `AGENTS.md` cho AI để viết script khôi phục.

---

## Phần G — Chạy app trên máy ngoài (tuỳ chọn)

```powershell
copy config.example.js config.js
```
(macOS: `cp config.example.js config.js`) → mở `config.js`, điền URL + publishable key.
```powershell
npx serve -l 5173 .
```
Mở http://localhost:5173

Muốn chạy SQL từ máy ngoài: `copy .env.example .env` → điền `DATABASE_URL` → `npm install` → `node scripts/run-sql.mjs ...`

---

## Sự cố thường gặp

| Lỗi | Cách xử lý |
|---|---|
| `warning: ... LF will be replaced by CRLF` | Vô hại, bỏ qua được (file `.gitattributes` đã xử lý) |
| `git is not recognized` / `command not found` | Chưa cài Git hoặc chưa mở lại terminal sau khi cài (B1) |
| `remote origin already exists` | `git remote set-url origin https://github.com/TEN-BAN/so-thu-chi.git` |
| `! [rejected] ... (fetch first)` | Kho trên GitHub không trống (lỡ tạo README). Chạy `git pull --rebase origin main` rồi `git push` |
| `Authentication failed` / `Support for password authentication was removed` | Dùng đăng nhập trình duyệt hoặc **token** (D6), không dùng mật khẩu |
| `Permission denied (publickey)` | Bạn đang dùng địa chỉ `git@github.com:...`. Đổi sang HTTPS: `git remote set-url origin https://github.com/...` |
| Netlify báo `Thiếu config.js và chưa đặt biến môi trường` | Chưa thêm 2 biến ở Phần F bước 4 → thêm rồi *Deploys → Trigger deploy* |
| App trên Netlify báo "Chưa cấu hình Supabase" | Biến môi trường sai tên / thiếu → kiểm tra đúng `SUPABASE_URL`, `SUPABASE_ANON_KEY` |

### 🚨 Lỡ đẩy `.env` (mật khẩu database) lên GitHub
Xoá file thôi **chưa đủ** — mật khẩu vẫn nằm trong lịch sử. Làm ngay:
1. Supabase → *Project Settings → Database → **Reset database password*** (đổi mật khẩu mới).
2. Cập nhật `.env` trên các máy bằng mật khẩu mới.
3. Gỡ file khỏi git: `git rm --cached .env` → `git commit -m "Gỡ .env"` → `git push`.
Mật khẩu cũ đã bị đổi nên lịch sử cũ không còn nguy hiểm.

---

## Không muốn dùng dòng lệnh?
Cài **GitHub Desktop** (https://desktop.github.com): *File → Add local repository* → chọn thư mục →
*Publish repository* (tick **Keep this code private**). Trước khi bấm *Commit*, liếc danh sách file
bên trái giống kiểm tra ở bước D4.
