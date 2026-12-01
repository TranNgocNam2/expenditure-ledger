// Test bộ đọc giao dịch:  node tests/parser.test.mjs
// LƯU Ý: các mẫu dưới đây là mẫu GIẢ LẬP theo kiểu thông báo phổ biến,
// chưa phải mẫu thật của bạn. Khi có mẫu thật, thêm vào đây.
import "../parser.js"; // file gắn TxParser vào globalThis (giống trên trình duyệt)
const { parseTransaction, guessCategory } = globalThis.TxParser;

const cases = [
  {
    name: "MB kiểu GD/SD/ND",
    text: "MBBank: TK 0123xxx|GD: -30,000VND 01/12/26 12:30 |SD: 1,234,567VND|ND: COM TAM SUON",
    want: { amount: 30000, type: "expense", date: "2026-12-01", source: "mb", note: "COM TAM SUON" },
  },
  {
    name: "TPBank kiểu PS/SD/ND",
    text: "(TPBank): 01/12/26;08:15 TK: xxxx123 PS:+5,000,000VND SD: 9,876,543VND ND: LUONG THANG 11",
    want: { amount: 5000000, type: "income", date: "2026-12-01", source: "tpbank", note: "LUONG THANG 11" },
  },
  {
    name: "Vietcombank số dư đứng trước",
    text: "Số dư TK VCB 0011xxx -45,000 VND lúc 30-11-2026 19:05:11. Số dư 2,000,000 VND. Ref MBVCB.123.CA PHE HIGHLANDS",
    want: { amount: 45000, type: "expense", date: "2026-11-30", source: "vcb" },
  },
  {
    name: "MoMo thanh toán",
    text: "MoMo: Thanh toán thành công 25.000đ cho Phúc Long Coffee & Tea",
    want: { amount: 25000, type: "expense", source: "momo" },
  },
  {
    name: "MoMo nhận tiền",
    text: "Bạn vừa nhận được 200.000đ từ NGUYEN VAN NAM. Lời nhắn: tra tien dien",
    want: { amount: 200000, type: "income", note: "tra tien dien" },
  },
  {
    name: "ZaloPay",
    text: "ZaloPay: Thanh toán thành công 30.000 VND tại GrabFood",
    want: { amount: 30000, type: "expense", source: "zalopay" },
  },
  {
    name: "ShopeePay ký hiệu ₫ đứng trước",
    text: "ShopeePay: Thanh toán thành công ₫35.000 cho đơn hàng ShopeeFood",
    want: { amount: 35000, type: "expense", source: "shopeepay" },
  },
  {
    name: "Woori có .00",
    text: "Woori Bank: TK ***456 rut tien -20,000.00 VND ngay 01/12/2026. So du 500,000.00 VND",
    want: { amount: 20000, type: "expense", source: "woori", date: "2026-12-01" },
  },
  {
    name: "CIMB",
    text: "CIMB: Giao dich -30,000 VND tai TRA SUA KATINAT ngay 01/12/2026",
    want: { amount: 30000, type: "expense", source: "cimb" },
  },
  {
    name: "Không nhầm số tài khoản thành số tiền",
    text: "TK 1903456789012 thanh toan 50,000 VND",
    want: { amount: 50000, type: "expense" },
  },
];

let fail = 0;
for (const c of cases) {
  const got = parseTransaction(c.text);
  const bad = Object.entries(c.want).filter(([k, v]) =>
    k === "note" ? !String(got.note).toUpperCase().includes(String(v).toUpperCase()) : got[k] !== v);
  if (bad.length) {
    fail++;
    console.log(`✖ ${c.name}\n   muốn: ${JSON.stringify(c.want)}\n   được: ${JSON.stringify(got)}`);
  } else console.log(`✔ ${c.name}`);
}

const cats = ["Cà phê", "Ăn uống", "Xăng xe", "Mua sắm", "Hóa đơn", "Khác"];
const catCases = [["COM TAM SUON", "Ăn uống"], ["Phúc Long Coffee", "Cà phê"], ["Do xang Petrolimex", "Xăng xe"],
  ["Thanh toan tien dien EVN", "Hóa đơn"], ["don hang Shopee", "Mua sắm"], ["chuyen cho ban", null]];
for (const [note, want] of catCases) {
  const got = guessCategory(note, cats);
  if (got !== want) { fail++; console.log(`✖ danh mục "${note}": muốn ${want}, được ${got}`); }
  else console.log(`✔ danh mục "${note}" → ${got}`);
}

console.log(fail ? `\n${fail} lỗi` : "\nTất cả đạt");
process.exitCode = fail ? 1 : 0;

// ---- mẫu nhận diện & quy tắc ----
const { learnKey, matchRule } = globalThis.TxParser;
const keyCases = [
  ["COM TAM SUON", "com tam suon"],
  ["MBVCB.123456.CHUYEN TIEN cho COM TAM CO BA", "com tam co"],
  ["cho Phúc Long Coffee & Tea", "phuc long coffee"],
  ["NGUYEN VAN NAM chuyen tien", "nguyen van nam"],
  ["CK 123456", null],
];
let fail2 = 0;
for (const [note, want] of keyCases) {
  const got = learnKey(note);
  if (got !== want) { fail2++; console.log(`✖ mẫu "${note}": muốn ${want}, được ${got}`); }
  else console.log(`✔ mẫu "${note}" → ${got}`);
}
const rules = [{ pattern: "com tam", kind: "category", category: "Ăn uống" },
  { pattern: "com tam co ba", kind: "person", account_id: "x" }];
const r1 = matchRule("MBVCB.1.CHUYEN TIEN COM TAM CO BA", rules);
const r2 = matchRule("thanh toan COM TAM SUON", rules);
const r3 = matchRule("PHO THIN", rules);
if (r1?.kind !== "person" || r2?.category !== "Ăn uống" || r3 !== null) { fail2++; console.log("✖ matchRule", r1, r2, r3); }
else console.log("✔ quy tắc khớp dài nhất thắng, không khớp thì null");
console.log(fail2 ? `${fail2} lỗi phần quy tắc` : "Phần quy tắc: tất cả đạt");
if (fail2) process.exitCode = 1;

// ---- tên người nhận / người gửi ----
const cp1 = parseTransaction("MoMo: Chuyển tiền thành công -150.000đ đến NGUYEN VAN NAM. Lời nhắn: dong tien dien ho");
const cp2 = parseTransaction("Bạn vừa nhận được 200.000đ từ TRAN THI HOA. Lời nhắn: tra tien");
const cp3 = parseTransaction("ZaloPay: Thanh toán thành công 30.000 VND tại GrabFood");
const okCp = cp1.counterparty === "NGUYEN VAN NAM" && /NGUYEN VAN NAM/.test(cp1.note) && /dong tien dien ho/.test(cp1.note)
  && cp2.counterparty === "TRAN THI HOA" && cp3.counterparty === "";
console.log(okCp ? "✔ tách tên người nhận/gửi" : "✖ tách tên: " + JSON.stringify([cp1, cp2, cp3]));
if (!okCp) process.exitCode = 1;

// ---- che thông tin nhạy cảm khi lưu mẫu ----
const { maskSensitive } = globalThis.TxParser;
const m1 = maskSensitive("MBBank: TK 0123456789|GD: -30,000VND 01/12/26|SD: 1,234,567VND|ND: COM TAM");
const m2 = maskSensitive("Số dư TK VCB 0011223344 -45,000 VND. Số dư 2,000,000 VND. Ref MBVCB.123456789.CA PHE");
const m3 = maskSensitive("Woori: so du kha dung: 500,000.00 VND");
const okMask =
  !m1.includes("0123456789") && m1.includes("789") && !m1.includes("1,234,567") && m1.includes("-30,000VND") && m1.includes("COM TAM") &&
  !m2.includes("0011223344") && !m2.includes("2,000,000") && m2.includes("-45,000 VND") && !m2.includes("123456789") &&
  !m3.includes("500,000");
console.log(okMask ? "✔ che số TK / số dư / mã GD, giữ số tiền giao dịch" : "✖ che thông tin:\n  " + [m1, m2, m3].join("\n  "));
if (!okMask) process.exitCode = 1;
// sau khi che vẫn đọc được số tiền giao dịch
const reparsed = parseTransaction(m1);
const okRe = reparsed.amount === 30000 && reparsed.type === "expense";
console.log(okRe ? "✔ mẫu đã che vẫn đọc đúng số tiền" : "✖ mẫu đã che đọc sai: " + JSON.stringify(reparsed));
if (!okRe) process.exitCode = 1;
