/* =====================================================================
   Các phép tính tiền "thuần" (không đụng giao diện, không gọi mạng)
   -> dùng chung cho app.js và test (tests/calc.test.mjs).
   Gắn vào window.Calc (trình duyệt) hoặc globalThis.Calc (Node).
   ===================================================================== */
(function (root) {
  "use strict";

  // Biến động mọi thời gian theo tài khoản (có dấu), số giao dịch, số kỳ trả góp đã trả
  //   income   : +amount vào account_id
  //   expense  : -amount khỏi account_id
  //   transfer : -amount khỏi account_id, +amount vào to_account_id (không tính thu/chi)
  function computeFlows(allTxs) {
    const flows = {}, txCount = {}, instPaid = {};
    const add = (id, v) => {
      if (!id) return;
      flows[id] = (flows[id] || 0) + v;
      txCount[id] = (txCount[id] || 0) + 1;
    };
    for (const t of allTxs || []) {
      const amt = Number(t.amount) || 0;
      if (t.installment_id && t.type === "transfer") {
        instPaid[t.installment_id] = (instPaid[t.installment_id] || 0) + 1;
      }
      if (t.type === "income") add(t.account_id, amt);
      else if (t.type === "expense") add(t.account_id, -amt);
      else if (t.type === "transfer") { add(t.account_id, -amt); add(t.to_account_id, amt); }
    }
    return { flows, txCount, instPaid };
  }

  // Số dư có dấu: tài khoản tín dụng âm = đang nợ; sổ nợ dương = người đó nợ mình
  const balanceOf = (account, flows) => Number(account.initial_balance || 0) + ((flows || {})[account.id] || 0);

  // initial_balance cần lưu để số dư hiện tại = số người dùng nhập (không tạo giao dịch giả)
  function initialForTarget(kind, entered, flowOfAccount) {
    const target = kind === "credit" ? -Math.abs(entered) : entered;
    return target - (flowOfAccount || 0);
  }

  // Tổng thu / chi của một danh sách giao dịch (chuyển khoản không tính)
  function totals(txs) {
    let income = 0, expense = 0;
    for (const t of txs || []) {
      if (t.type === "income") income += Number(t.amount);
      else if (t.type === "expense") expense += Number(t.amount);
    }
    return { income, expense, net: income - expense };
  }

  // Thu / chi / theo danh mục của 1 tháng 'YYYY-MM'
  function monthStats(allTxs, key) {
    const inMonth = (allTxs || []).filter((t) => t.occurred_at && t.occurred_at.slice(0, 7) === key);
    const byCat = {};
    for (const t of inMonth) if (t.type === "expense") byCat[t.category] = (byCat[t.category] || 0) + Number(t.amount);
    return { ...totals(inMonth), byCat };
  }

  // Trả góp: ngày đến hạn kỳ thứ k (1-based). Tháng ngắn hơn due_day -> ngày cuối tháng.
  function dueDateOf(plan, k) {
    const [y, m] = plan.start_month.split("-").map(Number);
    const first = new Date(y, m - 1 + (k - 1), 1);
    const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    return new Date(first.getFullYear(), first.getMonth(), Math.min(plan.due_day, days));
  }

  // paidInApp = số giao dịch transfer có installment_id (đếm trong computeFlows)
  // plan.paid_before = số kỳ đã trả TRƯỚC khi dùng app (người dùng tự khai)
  function instStatus(plan, paidInApp, today) {
    const paid = Math.min((Number(plan.paid_before) || 0) + (paidInApp || 0), plan.periods);
    const done = paid >= plan.periods;
    const nextK = done ? null : paid + 1;
    const nextDue = nextK ? dueDateOf(plan, nextK) : null;
    const t0 = new Date(today || Date.now()); t0.setHours(0, 0, 0, 0);
    let overdueCount = 0;
    if (!done) for (let k = nextK; k <= plan.periods && dueDateOf(plan, k) < t0; k++) overdueCount++;
    const remaining = Math.max(0, Number(plan.total_amount) - paid * Number(plan.amount_per_period));
    return { paid, done, nextK, nextDue, overdueCount, remaining };
  }

  const api = { computeFlows, balanceOf, initialForTarget, totals, monthStats, dueDateOf, instStatus };
  root.Calc = api;
})(typeof window !== "undefined" ? window : globalThis);
