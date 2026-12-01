// Sao lưu toàn bộ dữ liệu app ra file JSON: backups/sao-luu-YYYY-MM-DD.json
//   node scripts/backup.mjs
// Dùng DATABASE_URL (biến môi trường — GitHub Actions dùng tài khoản chỉ đọc backup_reader — hoặc file .env).
// Chạy tự động hằng tuần bằng .github/workflows/backup.yml
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Bảng cần sao lưu. Thêm bảng mới vào app -> thêm tên vào đây + chạy lại setup-backup-role.mjs
export const BACKUP_TABLES = ["accounts", "transactions", "categories", "budgets", "installments", "rules", "parse_samples"];

async function main() {
  const { makeClient, root } = await import("./lib/db.mjs");
  const client = makeClient();
  const tables = {};
  const warnings = [];
  try {
    await client.connect();
    for (const t of BACKUP_TABLES) {
      try {
        tables[t] = (await client.query(`select * from public.${t} order by created_at, id`)).rows;
      } catch (err) {
        warnings.push(`bảng ${t}: ${err.message}`);
      }
    }
    // cảnh báo nếu database có bảng mới chưa được đưa vào danh sách sao lưu
    const { rows } = await client.query(
      "select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE'");
    const extra = rows.map((r) => r.table_name).filter((n) => !BACKUP_TABLES.includes(n));
    if (extra.length) warnings.push("có bảng chưa được sao lưu: " + extra.join(", ") + " (thêm vào BACKUP_TABLES)");
  } catch (err) {
    console.error("✖ Lỗi kết nối: " + (err.message || err));
    process.exit(1);
  } finally {
    await client.end().catch(() => {});
  }

  const now = new Date();
  const day = new Date(now.getTime() + 7 * 3600e3).toISOString().slice(0, 10); // ngày theo giờ Việt Nam (UTC+7)
  const dir = resolve(root, "backups");
  mkdirSync(dir, { recursive: true });
  const file = resolve(dir, `sao-luu-${day}.json`);
  writeFileSync(file, JSON.stringify({
    app: "so-thu-chi", format: 1, exported_at: now.toISOString(),
    source: process.env.GITHUB_ACTIONS ? "github-actions" : "may-tinh", tables,
  }, null, 2));

  for (const t of BACKUP_TABLES) console.log(`  ${t.padEnd(14)} ${tables[t] ? tables[t].length + " dòng" : "LỖI"}`);
  console.log(`✔ Đã lưu ${file}`);
  if (warnings.length) {
    console.error("⚠ " + warnings.join("\n⚠ "));
    if (Object.keys(tables).length < BACKUP_TABLES.length) process.exitCode = 1; // thiếu bảng -> báo lỗi để GitHub gửi email
  }
}

// Chỉ chạy khi gọi trực tiếp (setup-backup-role.mjs import file này để lấy BACKUP_TABLES)
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
