// Chạy SQL trên database Supabase, đọc DATABASE_URL từ biến môi trường hoặc file .env
//
//   node scripts/run-sql.mjs setup_all.sql          # chạy một file
//   node scripts/run-sql.mjs -e "select now()"      # chạy một câu lệnh
//
// Không in chuỗi kết nối hay mật khẩu ra màn hình.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { makeClient, fail } from "./lib/db.mjs";

const args = process.argv.slice(2);
let sql;
if (args[0] === "-e") sql = args.slice(1).join(" ");
else if (args[0]) sql = readFileSync(resolve(process.cwd(), args[0]), "utf8");
else fail("Cách dùng: node scripts/run-sql.mjs <file.sql>  hoặc  -e \"<câu SQL>\"");

const client = makeClient();
try {
  await client.connect();
  const res = await client.query(sql);
  const last = Array.isArray(res) ? res[res.length - 1] : res;
  if (last && last.rows && last.rows.length) console.table(last.rows);
  console.log("✔ Chạy xong" + (last && last.command ? ` (${last.command})` : ""));
} catch (err) {
  // chỉ in thông điệp lỗi, không in cấu hình kết nối
  console.error("✖ Lỗi SQL/kết nối: " + (err.message || err));
  if (err.position) console.error("  vị trí ký tự: " + err.position);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
