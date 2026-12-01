// Test các phép tính tiền:  node tests/calc.test.mjs
// Kịch bản dựng lại đúng các con số đã đối chiếu bằng tay khi test app (11/2026).
import "../calc.js";
const C = globalThis.Calc;

let fail = 0;
function eq(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) { fail++; console.log(`✖ ${name}\n   muốn: ${JSON.stringify(want)}\n   được: ${JSON.stringify(got)}`); }
  else console.log(`✔ ${name}`);
}

// ---- Tài khoản ----
const bank = { id: "bank", kind: "asset", initial_balance: 10000000 };
const card = { id: "card", kind: "credit", initial_balance: -2000000, credit_limit: 20000000 };
const nam = { id: "nam", kind: "receivable", initial_balance: 0 };

// ---- Giao dịch (tháng 11/2026) ----
const txs = [
  { type: "expense", amount: 45000, account_id: "card", category: "Cà phê", occurred_at: "2026-11-30" },
  { type: "expense", amount: 120000, account_id: "bank", category: "Ăn uống", occurred_at: "2026-11-30" },
  { type: "transfer", amount: 1000000, account_id: "bank", to_account_id: "card", occurred_at: "2026-11-30" }, // trả thẻ
  { type: "transfer", amount: 500000, account_id: "bank", to_account_id: "nam", occurred_at: "2026-11-30" },   // trả hộ Nam
  { type: "transfer", amount: 200000, account_id: "nam", to_account_id: "bank", occurred_at: "2026-11-30" },   // Nam trả lại
  { type: "expense", amount: 300000, account_id: "nam", category: "Khác", occurred_at: "2026-11-30" },         // xoá nợ Nam
];
let f = C.computeFlows(txs);
eq("Ngân hàng: 10tr − 120k − 1tr − 500k + 200k = 8.580.000", C.balanceOf(bank, f.flows), 8580000);
eq("Thẻ: −2tr − 45k + 1tr = −1.045.000 (dư nợ)", C.balanceOf(card, f.flows), -1045000);
eq("Sổ nợ Nam: +500k − 200k − 300k (xoá nợ) = 0", C.balanceOf(nam, f.flows), 0);
eq("Tổng thu/chi: chuyển khoản KHÔNG tính; xoá nợ TÍNH là chi",
  C.totals(txs), { income: 0, expense: 465000, net: -465000 });
eq("Tổng tài sản = 8.580.000 − 1.045.000 + 0",
  C.balanceOf(bank, f.flows) + C.balanceOf(card, f.flows) + C.balanceOf(nam, f.flows), 7535000);
eq("Đếm số giao dịch theo tài khoản (để cảnh báo khi xoá)", f.txCount, { card: 2, bank: 4, nam: 3 });

// ---- Sửa "số dư hiện tại" (không tạo giao dịch giả) ----
const newInitBank = C.initialForTarget("asset", 9000000, f.flows.bank);
eq("Đặt số dư ngân hàng = 9tr -> initial mới", C.balanceOf({ ...bank, initial_balance: newInitBank }, f.flows), 9000000);
const newInitCard = C.initialForTarget("credit", 500000, f.flows.card);
eq("Đặt dư nợ thẻ = 500k -> số dư có dấu = −500k", C.balanceOf({ ...card, initial_balance: newInitCard }, f.flows), -500000);

// ---- Thống kê theo tháng ----
const multi = [
  ...txs,
  { type: "income", amount: 15000000, account_id: "bank", category: "Lương", occurred_at: "2026-12-05" },
  { type: "expense", amount: 35000, account_id: "bank", category: "Ăn uống", occurred_at: "2026-12-01" },
];
eq("Tháng 12: thu 15tr, chi 35k, Ăn uống 35k",
  C.monthStats(multi, "2026-12"), { income: 15000000, expense: 35000, net: 14965000, byCat: { "Ăn uống": 35000 } });
eq("Tháng 11: chỉ tính chi, theo danh mục",
  C.monthStats(multi, "2026-11").byCat, { "Cà phê": 45000, "Ăn uống": 120000, "Khác": 300000 });

// ---- Trả góp ----
const plan = { id: "p", total_amount: 12000000, periods: 12, amount_per_period: 1000000, due_day: 30, start_month: "2026-11" };
const d = (x) => `${x.getFullYear()}-${x.getMonth() + 1}-${x.getDate()}`;
eq("Kỳ 1 hạn 30/11/2026", d(C.dueDateOf(plan, 1)), "2026-11-30");
eq("Kỳ 4 rơi vào tháng 2 (28 ngày) -> ngày cuối tháng 28/2/2027", d(C.dueDateOf(plan, 4)), "2027-2-28");
const s0 = C.instStatus(plan, 0, new Date(2026, 11, 1));
eq("Chưa trả kỳ nào, hôm nay 1/12 -> kỳ 1 quá hạn 1 kỳ", [s0.nextK, s0.overdueCount, s0.remaining], [1, 1, 12000000]);
const s1 = C.instStatus(plan, 1, new Date(2026, 11, 1));
eq("Đã trả 1 kỳ -> kỳ tới 2, còn 11tr, không quá hạn", [s1.nextK, s1.overdueCount, s1.remaining, d(s1.nextDue)], [2, 0, 11000000, "2026-12-30"]);
const sDone = C.instStatus(plan, 12, new Date(2027, 11, 1));
eq("Trả đủ 12 kỳ -> xong", [sDone.done, sDone.nextK, sDone.remaining], [true, null, 0]);

// ---- Đếm kỳ trả góp đã trả: chỉ đếm TRANSFER có installment_id (khoản mua là expense, không đếm) ----
f = C.computeFlows([
  { type: "expense", amount: 12000000, account_id: "card", category: "Mua sắm", installment_id: "p", occurred_at: "2026-11-30" },
  { type: "transfer", amount: 1000000, account_id: "bank", to_account_id: "card", installment_id: "p", occurred_at: "2026-11-30" },
]);
eq("Khoản mua trả góp không bị đếm là 1 kỳ", f.instPaid, { p: 1 });

console.log(fail ? `\n${fail} lỗi` : "\nTính toán: tất cả đạt");
process.exitCode = fail ? 1 : 0;

// ---- Trả góp đang trả dở: khai số kỳ đã trả trước khi dùng app ----
{
  const p = { id: "p2", total_amount: 12000000, periods: 12, amount_per_period: 1000000,
    due_day: 30, start_month: "2026-09", paid_before: 3 };
  const today = new Date(2026, 11, 1); // 1/12/2026
  const s = C.instStatus(p, 0, today);  // chưa ghi kỳ nào trong app
  eq("Khai đã trả 3 kỳ -> hiện 3/12, kỳ tới 4, còn 9tr, KHÔNG quá hạn",
    [s.paid, s.nextK, s.remaining, s.overdueCount, d(s.nextDue)], [3, 4, 9000000, 0, "2026-12-30"]);

  const s2 = C.instStatus(p, 1, today); // sau khi bấm Ghi 1 kỳ trong app
  eq("Khai 3 + ghi 1 trong app = 4/12, kỳ tới 5, còn 8tr",
    [s2.paid, s2.nextK, s2.remaining], [4, 5, 8000000]);

  const sDone = C.instStatus({ ...p, paid_before: 12 }, 0, today);
  eq("Khai đã trả đủ 12 kỳ -> xong, không nhắc nữa", [sDone.done, sDone.nextK, sDone.remaining], [true, null, 0]);

  const sCap = C.instStatus({ ...p, paid_before: 11 }, 5, today);
  eq("Không bao giờ hiện quá số kỳ (11 + 5 -> 12/12)", [sCap.paid, sCap.done], [12, true]);

  const sZero = C.instStatus({ ...p, paid_before: 0 }, 0, today);
  eq("Không khai gì -> như cũ: 0/12, trễ 3 kỳ (9,10,11)", [sZero.paid, sZero.overdueCount], [0, 3]);

  const sOld = C.instStatus({ id: "p3", total_amount: 1000000, periods: 2, amount_per_period: 500000,
    due_day: 15, start_month: "2026-11" }, 0, today); // bản ghi cũ KHÔNG có cột paid_before
  eq("Khoản trả góp cũ (chưa có paid_before) vẫn chạy đúng", [sOld.paid, sOld.nextK], [0, 1]);
}
