// Server chạy thử thư mục dist/ VỚI header bảo mật giống Netlify (_headers).
//   npm run build && node scripts/serve.mjs     -> http://localhost:5175
// Chỉ nghe trên 127.0.0.1 (máy này), không mở ra mạng.
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { dirname, resolve, extname, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dist = resolve(root, "dist");
const PORT = Number(process.env.PORT || 5175);
if (!existsSync(dist)) { console.error("✖ Chưa có dist/. Chạy: npm run build"); process.exit(1); }

// Đọc _headers kiểu Netlify: dòng không thụt = đường dẫn, dòng thụt = "Tên: giá trị"
function parseHeaders(text) {
  const rules = [];
  let cur = null;
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith("#")) continue;
    if (!/^\s/.test(line)) { cur = { path: line.trim(), headers: {} }; rules.push(cur); }
    else if (cur) { const i = line.indexOf(":"); cur.headers[line.slice(0, i).trim()] = line.slice(i + 1).trim(); }
  }
  return rules;
}
const rules = existsSync(resolve(dist, "_headers")) ? parseHeaders(readFileSync(resolve(dist, "_headers"), "utf8")) : [];
const match = (pattern, path) => pattern === path || (pattern.endsWith("/*") && path.startsWith(pattern.slice(0, -1)));

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json", ".json": "application/json" };

createServer((req, res) => {
  let path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (path === "/") path = "/index.html";
  const file = normalize(resolve(dist, "." + path));
  for (const r of rules) if (match(r.path, path)) for (const [k, v] of Object.entries(r.headers)) res.setHeader(k, v);
  if (!file.startsWith(dist) || !existsSync(file) || statSync(file).isDirectory() || path === "/_headers") {
    res.statusCode = 404; return res.end("Not found");
  }
  res.setHeader("Content-Type", TYPES[extname(file)] || "application/octet-stream");
  res.end(readFileSync(file));
}).listen(PORT, "127.0.0.1", () => console.log(`✔ Đang chạy dist/ với header bảo mật: http://localhost:${PORT}`));
