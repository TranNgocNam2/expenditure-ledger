// Tạo (hoặc đổi mật khẩu) tài khoản database CHỈ ĐỌC "backup_reader" cho việc sao lưu tự động.
//   node scripts/setup-backup-role.mjs        (cần .env với DATABASE_URL quyền admin — chuỗi Session pooler)
// Kết quả: file .backup-db-url.txt (gitignored) chứa chuỗi kết nối chỉ-đọc
//          -> copy vào GitHub: Settings -> Secrets and variables -> Actions -> BACKUP_DATABASE_URL
// Mật khẩu sinh ngẫu nhiên, gửi lên DB dạng đã băm SCRAM-SHA-256 (không lộ trong log), không in ra màn hình.
// Chạy lại bất cứ lúc nào để ĐỔI mật khẩu (nhớ cập nhật lại secret trên GitHub).
import { randomBytes, pbkdf2Sync, createHmac, createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { makeClient, getDatabaseUrl, fail, root } from "./lib/db.mjs";
import { BACKUP_TABLES } from "./backup.mjs";

const adminUrl = getDatabaseUrl();
const u = new URL(adminUrl);
const ref = decodeURIComponent(u.username).split(".")[1];
if (!ref || !u.hostname.includes("pooler.supabase.com")) {
  fail("Cần chuỗi Session pooler (user dạng postgres.<project_ref>, host ...pooler.supabase.com).");
}

// Mật khẩu chỉ gồm chữ + số (32 ký tự) -> không cần mã hoá trong URL
const password = randomBytes(48).toString("base64").replace(/[^A-Za-z0-9]/g, "").slice(0, 32);

// Băm SCRAM-SHA-256 giống Postgres để không gửi mật khẩu dạng chữ thường
function scramVerifier(pw) {
  const salt = randomBytes(16);
  const iter = 4096;
  const salted = pbkdf2Sync(pw, salt, iter, 32, "sha256");
  const clientKey = createHmac("sha256", salted).update("Client Key").digest();
  const storedKey = createHash("sha256").update(clientKey).digest();
  const serverKey = createHmac("sha256", salted).update("Server Key").digest();
  return `SCRAM-SHA-256$${iter}:${salt.toString("base64")}$${storedKey.toString("base64")}:${serverKey.toString("base64")}`;
}
const verifier = scramVerifier(password);

const policies = BACKUP_TABLES.map((t) => `
  drop policy if exists "backup read" on public.${t};
  create policy "backup read" on public.${t} for select to backup_reader using (true);`).join("");

const sql = `
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'backup_reader') then
    create role backup_reader login nobypassrls nocreatedb nocreaterole noinherit;
  end if;
end $$;
alter role backup_reader with login password '${verifier}';
grant usage on schema public to backup_reader;
grant select on ${BACKUP_TABLES.map((t) => "public." + t).join(", ")} to backup_reader;
${policies}
`;

const client = makeClient(adminUrl);
try {
  await client.connect();
  await client.query(sql);
} catch (err) {
  console.error("✖ Lỗi: " + (err.message || err));
  process.exit(1);
} finally {
  await client.end().catch(() => {});
}

const readerUrl = `postgresql://backup_reader.${ref}:${password}@${u.hostname}:${u.port || 5432}${u.pathname || "/postgres"}`;
writeFileSync(resolve(root, ".backup-db-url.txt"), readerUrl + "\n");
console.log("✔ Đã tạo / cập nhật tài khoản chỉ đọc 'backup_reader' (đọc được " + BACKUP_TABLES.length + " bảng, không ghi/xoá được).");
console.log("✔ Chuỗi kết nối đã ghi vào file .backup-db-url.txt (KHÔNG in ra đây).");
console.log("→ Mở file đó, copy toàn bộ, dán vào GitHub secret tên BACKUP_DATABASE_URL. Xong thì xoá file.");
