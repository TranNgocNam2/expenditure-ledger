// Kết nối database dùng chung cho các script.
// Lấy chuỗi kết nối từ biến môi trường DATABASE_URL (GitHub Actions), không có thì đọc file .env.
// KHÔNG BAO GIỜ in mật khẩu ra màn hình.
import { readFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

export const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

export function fail(msg) {
  console.error("✖ " + msg);
  process.exit(1);
}

function readEnvFile() {
  const p = resolve(root, ".env");
  if (!existsSync(p)) return "";
  const line = readFileSync(p, "utf8").split(/\r?\n/).find((l) => /^\s*DATABASE_URL\s*=/.test(l));
  return line ? line.slice(line.indexOf("=") + 1).trim().replace(/^["']|["']$/g, "") : "";
}

// Mật khẩu có ký tự đặc biệt (@ ! # ...) chưa mã hoá sẽ làm hỏng URL.
// Tách: scheme://user:password@host... — password là phần giữa ":" đầu tiên và "@" CUỐI CÙNG.
export function normalizeUrl(raw, { quiet = false } = {}) {
  const m = raw.match(/^(postgres(?:ql)?:\/\/)([^:\/@]+):(.*)@([^@]+)$/);
  if (!m) fail("Không đọc được chuỗi kết nối (thiếu user:mật_khẩu@host).");
  const [, scheme, user, pass, rest] = m;
  let plain = pass;
  try { plain = decodeURIComponent(pass); } catch { /* chưa mã hoá */ }
  const host = rest.split(/[:\/]/)[0];
  if (!quiet) console.log(`→ Kết nối tới ${host} với user ${user}`);
  return `${scheme}${user}:${encodeURIComponent(plain)}@${rest}`;
}

export function getDatabaseUrl(opts) {
  const value = (process.env.DATABASE_URL || readEnvFile()).trim();
  if (!value) fail("Chưa có DATABASE_URL (biến môi trường hoặc file .env).");
  if (/\[YOUR-PASSWORD\]/i.test(value)) fail("Bạn chưa thay [YOUR-PASSWORD] bằng mật khẩu database.");
  if (!/^postgres(ql)?:\/\//.test(value)) fail("DATABASE_URL phải bắt đầu bằng postgresql://");
  return normalizeUrl(value, opts);
}

export function makeClient(url) {
  return new pg.Client({
    connectionString: url || getDatabaseUrl(),
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 15000,
  });
}
