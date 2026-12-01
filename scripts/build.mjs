// Gom ĐÚNG các file cần đưa lên mạng vào thư mục dist/
//   node scripts/build.mjs   (hoặc: npm run build)
// Chỉ copy theo danh sách cho phép -> .env, .test-user.txt, scripts, migrations... KHÔNG bao giờ lọt ra ngoài.
import { cpSync, existsSync, mkdirSync, rmSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dist = resolve(root, "dist");
const FILES = [
  "index.html", "styles.css", "app.js", "parser.js", "calc.js", "config.js", "sw.js",
  "manifest.webmanifest", "icon.svg", "icon-192.png", "icon-512.png", "_headers",
];

// config.js: ưu tiên biến môi trường (Netlify build từ GitHub), không có thì dùng file config.js
const envUrl = process.env.SUPABASE_URL, envKey = process.env.SUPABASE_ANON_KEY;
let cfg;
if (envUrl && envKey) {
  cfg = `window.APP_CONFIG = {\n  SUPABASE_URL: ${JSON.stringify(envUrl)},\n  SUPABASE_ANON_KEY: ${JSON.stringify(envKey)},\n};\n`;
  console.log("• config.js tạo từ biến môi trường SUPABASE_URL / SUPABASE_ANON_KEY");
} else if (existsSync(resolve(root, "config.js"))) {
  cfg = readFileSync(resolve(root, "config.js"), "utf8");
} else {
  console.error("✖ Thiếu config.js và chưa đặt biến môi trường SUPABASE_URL + SUPABASE_ANON_KEY.");
  console.error("  Máy cá nhân: copy config.example.js thành config.js rồi điền.");
  console.error("  Netlify: Site configuration → Environment variables → thêm 2 biến trên.");
  process.exit(1);
}
const missing = FILES.filter((f) => f !== "config.js" && !existsSync(resolve(root, f)));
if (missing.length) { console.error("✖ Thiếu file: " + missing.join(", ")); process.exit(1); }
if (/YOUR_/.test(cfg)) { console.error("✖ config.js vẫn còn giá trị mẫu YOUR_..."); process.exit(1); }
if (/service_role|sb_secret_/i.test(cfg)) { console.error("✖ config.js có vẻ chứa KEY BÍ MẬT. Chỉ dùng publishable/anon key."); process.exit(1); }

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist);
for (const f of FILES) {
  if (f === "config.js") writeFileSync(resolve(dist, f), cfg);
  else cpSync(resolve(root, f), resolve(dist, f));
}

// Tự gắn mã phiên bản theo NỘI DUNG file (?v=...) -> điện thoại luôn tải bản mới, không cần sửa tay
const versioned = ["styles.css", "config.js", "calc.js", "parser.js", "app.js"];
let html = readFileSync(resolve(dist, "index.html"), "utf8");
for (const f of versioned) {
  const body = readFileSync(resolve(dist, f));
  const v = createHash("sha256").update(body).digest("hex").slice(0, 8);
  const re = new RegExp(`(["'])${f.replace(".", "\\.")}(?:\\?v=[^"']*)?\\1`, "g");
  if (!re.test(html)) { console.error(`✖ index.html không tham chiếu ${f}`); process.exit(1); }
  html = html.replace(re, `$1${f}?v=${v}$1`);
}
writeFileSync(resolve(dist, "index.html"), html);
console.log("• Đã gắn mã phiên bản tự động cho: " + versioned.join(", "));
console.log(`✔ Đã tạo dist/ với ${FILES.length} file:\n  ` + FILES.join("\n  "));
console.log("→ Kéo thả THƯ MỤC dist (không phải thư mục project) lên https://app.netlify.com/drop");
