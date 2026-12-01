/* =====================================================================
   Sổ Thu Chi — logic ứng dụng (frontend thuần, không backend)
   Supabase (Auth + Postgres + RLS) · Chart.js
   ===================================================================== */
(function () {
  "use strict";

  /* ---------- Dữ liệu mặc định ---------- */
  const DEFAULT_CATS = {
    expense: [
      ["Cà phê", "☕"], ["Ăn uống", "🍜"], ["Xăng xe", "⛽"], ["Mua sắm", "🛍️"],
      ["Hóa đơn", "🧾"], ["Nhà ở", "🏠"], ["Giải trí", "🎮"], ["Sức khỏe", "💊"],
      ["Phí & lãi thẻ", "💳"], ["Gia đình", "👪"], ["Khác", "📦"],
    ],
    income: [
      ["Lương", "💰"], ["Thưởng", "🎁"], ["Lãi sinh lời", "📈"],
      ["Hoàn tiền", "💸"], ["Khác", "➕"],
    ],
  };
  const ACC_ICONS = {
    asset: ["🏦", "💵", "📱", "🐷", "💰", "🏧"],
    credit: ["💳", "🛒", "🧾", "🏦"],
    receivable: ["👤", "👩", "👨", "👵", "👴", "🧑", "🧒"],
  };
  const CAT_ICONS = [
    "☕", "🍜", "🍔", "🧋", "⛽", "🚗", "🛵", "🛍️", "👕", "🧾", "🏠", "💡",
    "🎮", "🎬", "💊", "📚", "✈️", "🎁", "🐶", "👶", "💳", "📈", "💰", "💸", "📦", "➕",
  ];
  const MONTHS = ["Tháng 1","Tháng 2","Tháng 3","Tháng 4","Tháng 5","Tháng 6",
    "Tháng 7","Tháng 8","Tháng 9","Tháng 10","Tháng 11","Tháng 12"];
  const WEEKDAYS = ["CN", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"];
  const CHART_COLORS = ["#0f766e", "#2563eb", "#e11d48", "#d97706", "#7c3aed",
    "#059669", "#db2777", "#0891b2", "#65a30d", "#9333ea", "#ea580c"];

  /* ---------- Tiện ích ---------- */
  const $ = (id) => document.getElementById(id);
  const vnd = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 });
  const fmt = (n) => vnd.format(Math.round(n || 0));
  const groupDigits = (d) => (d ? new Intl.NumberFormat("vi-VN").format(Number(d)) : "");
  const onlyDigits = (s) => (s || "").replace(/\D/g, "");
  const readAmount = (el) => Number(onlyDigits(el.value) || 0);
  const setAmount = (el, n) => (el.value = n ? groupDigits(String(Math.round(Math.abs(n)))) : "");
  const pad2 = (n) => String(n).padStart(2, "0");
  const todayISO = () => {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  };
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* bỏ qua */ } },
  };

  let toastTimer;
  function toast(msg) {
    const t = $("toast");
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.hidden = true), 2400);
  }
  function showMsg(el, msg, ok) {
    el.textContent = msg || "";
    el.classList.toggle("ok", !!ok);
    el.hidden = !msg;
  }
  function viError(err) {
    const m = (err && err.message) || "Đã có lỗi xảy ra";
    if (/Invalid login/i.test(m)) return "Sai email hoặc mật khẩu.";
    if (/already registered/i.test(m)) return "Email này đã được đăng ký.";
    if (/Password should be/i.test(m)) return "Mật khẩu tối thiểu 6 ký tự.";
    if (/Email not confirmed/i.test(m)) return "Email chưa được xác nhận.";
    if (/duplicate key|unique/i.test(m)) return "Đã tồn tại, hãy dùng tên khác.";
    if (/Failed to fetch|NetworkError/i.test(m)) return "Mất kết nối mạng.";
    return m;
  }

  // Nút xóa cần bấm 2 lần để xác nhận
  function confirmTap(btn, armedText, action) {
    if (btn.dataset.armed) {
      disarm(btn);
      action();
      return;
    }
    btn.dataset.label = btn.textContent;
    btn.dataset.armed = "1";
    btn.textContent = armedText;
    clearTimeout(btn._t);
    btn._t = setTimeout(() => disarm(btn), 4000);
  }
  function disarm(btn) {
    if (!btn.dataset.armed) return;
    delete btn.dataset.armed;
    btn.textContent = btn.dataset.label;
    clearTimeout(btn._t);
  }

  // Lấy hết dữ liệu (Supabase trả tối đa 1000 dòng mỗi lần)
  async function fetchAll(build) {
    const size = 1000;
    let from = 0, out = [];
    for (;;) {
      const { data, error } = await build().range(from, from + size - 1);
      if (error) throw error;
      out = out.concat(data || []);
      if (!data || data.length < size) return out;
      from += size;
    }
  }

  /* ---------- Trạng thái ---------- */
  let db = null;
  let shownUid = null;
  let current = new Date();
  let accounts = [], categories = [], budgets = [], txs = [], allTxs = [], installments = [], rules = [];
  let pendingImport = null; // thông tin giao dịch đang nhập từ tin nhắn (để tự học khi lưu)
  let flows = {};        // account_id -> tổng biến động (có dấu) mọi thời gian
  let txCount = {};      // account_id -> số giao dịch liên quan
  let instPaid = {};     // installment_id -> số kỳ đã trả
  let charts = { category: null, daily: null, trend: null };
  let activeTab = "list";
  let authMode = "login";

  const accById = (id) => accounts.find((a) => a.id === id);
  const balanceOf = (a) => Calc.balanceOf(a, flows);
  const catsOf = (type) => categories.filter((c) => c.type === type);
  const catIcon = (type, name) => {
    const c = categories.find((x) => x.type === type && x.name === name);
    return (c && c.icon) || (type === "income" ? "➕" : "📦");
  };
  const accLabel = (a) => (a ? `${a.icon || ""} ${a.name}`.trim() : "(đã xóa)");
  const isPerson = (a) => a && a.kind === "receivable";
  const moneyAccounts = () => accounts.filter((a) => !isPerson(a));   // tiền + thẻ
  const people = () => accounts.filter(isPerson);
  const assetAccounts = () => accounts.filter((a) => a.kind === "asset");
  const creditAccounts = () => accounts.filter((a) => a.kind === "credit");
  const instById = (id) => installments.find((p) => p.id === id);

  /* ===================================================================
     KHỞI TẠO + ĐĂNG NHẬP
     =================================================================== */
  function init() {
    const cfg = window.APP_CONFIG;
    const ok = cfg && cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY &&
      !/YOUR_/.test(cfg.SUPABASE_URL + cfg.SUPABASE_ANON_KEY);

    $("auth-view").hidden = false;
    if (!window.supabase) return showMsg($("auth-msg"), "Không tải được thư viện Supabase (kiểm tra mạng).");
    if (!ok) {
      showMsg($("auth-msg"), "Chưa cấu hình Supabase. Hãy tạo file config.js từ config.example.js.");
      $("auth-form").querySelectorAll("input,button").forEach((e) => (e.disabled = true));
      return;
    }

    db = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
    // service worker: chỉ dùng để nhận nội dung "Chia sẻ" từ Android (cần HTTPS hoặc localhost)
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(() => {});
    bindAuth();
    bindApp();

    db.auth.onAuthStateChange((_event, session) => {
      const uid = (session && session.user && session.user.id) || null;
      if (uid === shownUid) return; // bỏ qua làm mới token
      shownUid = uid;
      // không gọi Supabase trực tiếp trong callback (tránh treo) -> đẩy sang tick sau
      setTimeout(() => {
        if (uid) {
          $("auth-view").hidden = true;
          $("app-view").hidden = false;
          $("user-email").textContent = session.user.email || "";
          current = new Date();
          refresh(true).then(handleSharedIfAny);
        } else {
          $("app-view").hidden = true;
          $("auth-view").hidden = false;
          closeAllSheets();
        }
      }, 0);
    });
  }

  function bindAuth() {
    $("auth-toggle").addEventListener("click", () => {
      authMode = authMode === "login" ? "signup" : "login";
      const login = authMode === "login";
      $("auth-submit").textContent = login ? "Đăng nhập" : "Đăng ký";
      $("auth-toggle").textContent = login ? "Chưa có tài khoản? Đăng ký" : "Đã có tài khoản? Đăng nhập";
      $("auth-password").autocomplete = login ? "current-password" : "new-password";
      showMsg($("auth-msg"), "");
    });

    $("auth-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = $("auth-email").value.trim();
      const password = $("auth-password").value;
      const btn = $("auth-submit");
      btn.disabled = true;
      showMsg($("auth-msg"), "");
      try {
        if (authMode === "signup") {
          const { data, error } = await db.auth.signUp({ email, password });
          if (error) throw error;
          if (!data.session) {
            showMsg($("auth-msg"),
              "Đã tạo tài khoản nhưng Supabase đang bật xác nhận email. Hãy mở email để xác nhận, hoặc tắt \"Confirm email\" rồi đăng nhập.", true);
          }
        } else {
          const { error } = await db.auth.signInWithPassword({ email, password });
          if (error) throw error;
        }
      } catch (err) {
        showMsg($("auth-msg"), viError(err));
      } finally {
        btn.disabled = false;
      }
    });

    $("signout-btn").addEventListener("click", () => db.auth.signOut());
  }

  /* ===================================================================
     TẢI DỮ LIỆU
     =================================================================== */
  function monthRange() {
    const y = current.getFullYear(), m = current.getMonth();
    const last = new Date(y, m + 1, 0).getDate();
    return [`${y}-${pad2(m + 1)}-01`, `${y}-${pad2(m + 1)}-${pad2(last)}`];
  }

  async function seedCategoriesIfEmpty() {
    if (categories.length) return;
    const rows = [];
    for (const type of ["expense", "income"]) {
      DEFAULT_CATS[type].forEach(([name, icon], i) => rows.push({ type, name, icon, sort: i }));
    }
    const { error } = await db.from("categories")
      .upsert(rows, { onConflict: "user_id,type,name", ignoreDuplicates: true });
    if (error) throw error;
    categories = await fetchAll(() => db.from("categories").select("*").order("sort").order("created_at"));
  }

  async function refresh(first) {
    $("month-title").textContent = `${MONTHS[current.getMonth()]}/${current.getFullYear()}`;
    const [from, to] = monthRange();
    try {
      const results = await Promise.all([
        fetchAll(() => db.from("accounts").select("*").order("sort").order("created_at")),
        fetchAll(() => db.from("categories").select("*").order("sort").order("created_at")),
        fetchAll(() => db.from("budgets").select("*").order("created_at")),
        fetchAll(() => db.from("transactions").select("*")
          .gte("occurred_at", from).lte("occurred_at", to)
          .order("occurred_at", { ascending: false }).order("created_at", { ascending: false })),
        fetchAll(() => db.from("transactions")
          .select("id,type,amount,account_id,to_account_id,installment_id,occurred_at,category").order("id")),
        fetchAll(() => db.from("installments").select("*").order("created_at")),
        fetchAll(() => db.from("rules").select("*").order("pattern")),
      ]);
      [accounts, categories, budgets, txs, allTxs, installments, rules] = results;
      await seedCategoriesIfEmpty();
    } catch (err) {
      toast("Lỗi tải dữ liệu: " + viError(err));
      return;
    }

    computeFlows();
    renderWallets();
    renderDue();
    renderDebts();
    renderSummary();
    renderList();
    renderBudgetTab();
    if (activeTab === "charts") renderCharts();

    if (first && accounts.length === 0) openAccForm(null, true);
  }

  function computeFlows() {
    ({ flows, txCount, instPaid } = Calc.computeFlows(allTxs)); // xem calc.js
  }

  /* ===================================================================
     HIỂN THỊ
     =================================================================== */
  function renderWallets() {
    const strip = $("acc-strip");
    strip.innerHTML = "";
    let net = 0;
    for (const a of accounts) {
      const bal = balanceOf(a);
      net += bal; // tổng tài sản gồm cả tiền người khác đang nợ bạn
      if (isPerson(a)) continue; // người trong sổ nợ hiện ở khu "Sổ nợ"

      const card = document.createElement("div");
      card.className = "acc-card" + (a.kind === "credit" ? " is-credit" : "");
      const main = document.createElement("button");
      main.type = "button";
      main.className = "acc-main";
      if (a.kind === "credit") {
        const debt = Math.max(0, -bal);
        const sub = a.credit_limit ? `Còn hạn mức ${fmt(Number(a.credit_limit) - debt)}` : "Dư nợ";
        main.innerHTML =
          `<span class="acc-name">${esc(accLabel(a))}</span>` +
          `<strong class="acc-bal debt">${debt > 0 ? "-" : ""}${fmt(debt)}</strong>` +
          `<span class="acc-sub">${esc(sub)}</span>`;
      } else {
        main.innerHTML =
          `<span class="acc-name">${esc(accLabel(a))}</span>` +
          `<strong class="acc-bal${bal < 0 ? " debt" : ""}">${fmt(bal)}</strong>`;
      }
      main.addEventListener("click", () => openAccForm(a));
      card.appendChild(main);

      if (a.kind === "credit") {
        const pay = document.createElement("button");
        pay.type = "button";
        pay.className = "acc-pay";
        pay.textContent = "Thanh toán";
        pay.addEventListener("click", () => payCard(a));
        card.appendChild(pay);
      }
      strip.appendChild(card);
    }
    const add = document.createElement("button");
    add.type = "button";
    add.className = "acc-card acc-add";
    add.textContent = "+ Thêm";
    add.addEventListener("click", () => openAccForm(null));
    strip.appendChild(add);

    $("total-assets").textContent = fmt(net);
    $("total-assets").classList.toggle("debt", net < 0);
  }

  /* ---------- Sổ nợ ---------- */
  function debtText(bal, name) {
    if (bal > 0) return { text: `Nợ bạn ${fmt(bal)}`, cls: "pos" };
    if (bal < 0) return { text: `Bạn nợ ${name ? name + " " : ""}${fmt(-bal)}`, cls: "neg" };
    return { text: "Hết nợ", cls: "zero" };
  }

  function renderDebts() {
    const list = $("debt-list");
    list.innerHTML = "";
    const ps = people();
    $("debt-empty").hidden = ps.length > 0;
    // người còn nợ lên trước
    ps.sort((a, b) => Math.abs(balanceOf(b)) - Math.abs(balanceOf(a)));
    for (const p of ps) {
      const bal = balanceOf(p);
      const d = debtText(bal);
      const row = document.createElement("button");
      row.type = "button";
      row.className = "debt-row";
      row.innerHTML =
        `<span class="debt-ic">${esc(p.icon || "👤")}</span>` +
        `<span class="debt-name">${esc(p.name)}</span>` +
        `<span class="debt-amt ${d.cls}">${esc(d.text)}</span>`;
      row.addEventListener("click", () => openPerson(p));
      list.appendChild(row);
    }
  }

  /* ---------- Trả góp: tính kỳ đến hạn ---------- */
  const instStatus = (plan) => Calc.instStatus(plan, instPaid[plan.id], new Date()); // xem calc.js
  const fmtDate = (d) => `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;

  function renderDue() {
    const list = $("due-list");
    list.innerHTML = "";
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const soon = new Date(today); soon.setDate(soon.getDate() + 5); // nhắc trước 5 ngày
    let count = 0;
    for (const plan of installments) {
      const s = instStatus(plan);
      if (s.done || s.nextDue > soon) continue;
      count++;
      const card = accById(plan.account_id);
      const overdue = s.nextDue < today;
      const item = document.createElement("div");
      item.className = "due-item" + (overdue ? " overdue" : "");
      const when = overdue
        ? `Quá hạn từ ${fmtDate(s.nextDue)}` + (s.overdueCount > 1 ? ` · trễ ${s.overdueCount} kỳ` : "")
        : `Hạn ${fmtDate(s.nextDue)}`;
      item.innerHTML =
        `<div class="due-body"><div class="due-title">${esc(plan.name)} · kỳ ${s.nextK}/${plan.periods}</div>` +
        `<div class="due-sub">${esc(when)} · ${fmt(plan.amount_per_period)} · ${esc(accLabel(card))}</div></div>`;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn btn-primary";
      btn.textContent = "Ghi";
      btn.addEventListener("click", () => payInstallment(plan));
      item.appendChild(btn);
      list.appendChild(item);
    }
    $("due-box").hidden = count === 0;
  }

  const monthTotals = () => Calc.totals(txs);
  const spentIn = (cat) => txs
    .filter((t) => t.type === "expense" && (cat === "" || t.category === cat))
    .reduce((s, t) => s + Number(t.amount), 0);

  function renderSummary() {
    const { income, expense, net } = monthTotals();
    $("sum-income").textContent = fmt(income);
    $("sum-expense").textContent = fmt(expense);
    const nb = $("sum-balance");
    nb.textContent = (net > 0 ? "+" : net < 0 ? "-" : "") + fmt(Math.abs(net));
    nb.className = net >= 0 ? "pos" : "neg";

    // thanh ngân sách tổng
    const total = budgets.find((b) => b.category === "");
    const wrap = $("budget-bar-wrap"), bar = $("budget-bar"), text = $("budget-text");
    if (!total) {
      text.textContent = "Chưa đặt ngân sách tổng";
      text.style.color = "";
      $("budget-edit").textContent = "Đặt ngân sách";
      wrap.hidden = true;
      return;
    }
    const limit = Number(total.amount);
    const pct = (expense / limit) * 100;
    const left = limit - expense;
    text.textContent = left >= 0
      ? `Ngân sách: còn ${fmt(left)} / ${fmt(limit)}`
      : `Vượt ngân sách ${fmt(-left)}`;
    text.style.color = pct > 100 ? "var(--expense)" : pct > 80 ? "var(--warn)" : "";
    $("budget-edit").textContent = "Sửa";
    wrap.hidden = false;
    bar.style.width = Math.min(pct, 100) + "%";
    bar.classList.toggle("over", pct > 100);
    bar.classList.toggle("warn", pct > 80 && pct <= 100);
  }

  function renderList() {
    const list = $("tx-list");
    list.innerHTML = "";
    $("empty-list").hidden = txs.length > 0;

    const groups = new Map();
    for (const t of txs) {
      if (!groups.has(t.occurred_at)) groups.set(t.occurred_at, []);
      groups.get(t.occurred_at).push(t);
    }
    for (const [day, items] of groups) {
      const d = new Date(day + "T00:00:00");
      let net = 0;
      items.forEach((t) => {
        if (t.type === "income") net += +t.amount;
        else if (t.type === "expense") net -= +t.amount;
      });

      const g = document.createElement("div");
      g.className = "day-group";
      g.innerHTML =
        `<div class="day-head"><span>${WEEKDAYS[d.getDay()]}, ${d.getDate()}/${d.getMonth() + 1}</span>` +
        `<span class="day-sum">${net > 0 ? "+" : net < 0 ? "-" : ""}${fmt(Math.abs(net))}</span></div>`;
      const box = document.createElement("div");
      box.className = "day-items";

      for (const t of items) {
        const row = document.createElement("div");
        row.className = "tx-item";
        const acc = accById(t.account_id);
        let icon, title, sub, amt;
        if (t.type === "transfer") {
          const to = accById(t.to_account_id);
          const plan = t.installment_id && instById(t.installment_id);
          icon = "🔁";
          title = "Chuyển khoản";
          if (plan) { icon = "📅"; title = `Trả góp: ${plan.name}`; }
          else if (isPerson(to)) { icon = "💸"; title = `Trả hộ ${to.name}`; }
          else if (isPerson(acc)) { icon = "💰"; title = `${acc.name} trả lại`; }
          else if (to && to.kind === "credit") { icon = "💳"; title = `Thanh toán ${to.name}`; }
          sub = `${accLabel(acc)} → ${accLabel(to)}`;
          amt = fmt(t.amount);
        } else if (isPerson(acc) && t.type === "expense") {
          icon = "🎁";
          title = `Xoá nợ ${acc.name}`;
          sub = t.category;
          amt = "-" + fmt(t.amount);
        } else {
          icon = catIcon(t.type, t.category);
          title = t.category;
          sub = accLabel(acc);
          amt = (t.type === "income" ? "+" : "-") + fmt(t.amount);
        }
        if (t.note) sub += " · " + t.note;
        row.innerHTML =
          `<div class="tx-ic ${t.type}">${esc(icon)}</div>` +
          `<div class="tx-body"><div class="tx-cat">${esc(title)}</div><div class="tx-note">${esc(sub)}</div></div>` +
          `<div class="tx-amt ${t.type}">${amt}</div>`;
        row.addEventListener("click", () => openTxSheet(t));
        box.appendChild(row);
      }
      g.appendChild(box);
      list.appendChild(g);
    }
  }

  function renderBudgetTab() {
    const list = $("budget-list");
    list.innerHTML = "";
    $("budget-empty").hidden = budgets.length > 0;

    const ordered = [...budgets].sort((a, b) =>
      a.category === "" ? -1 : b.category === "" ? 1 : a.category.localeCompare(b.category, "vi"));
    let overCount = 0;

    for (const b of ordered) {
      const spent = spentIn(b.category);
      const limit = Number(b.amount);
      const pct = (spent / limit) * 100;
      if (pct > 100) overCount++;
      const label = b.category === "" ? "📊 Tổng chi tiêu" : `${catIcon("expense", b.category)} ${b.category}`;
      const left = limit - spent;

      const item = document.createElement("button");
      item.type = "button";
      item.className = "budget-item";
      item.innerHTML =
        `<div class="budget-item-head"><span class="budget-item-name">${esc(label)}</span>` +
        `<span class="budget-item-num">${fmt(spent)} / ${fmt(limit)}</span></div>` +
        `<div class="budget-bar-wrap"><div class="budget-bar${pct > 100 ? " over" : pct > 80 ? " warn" : ""}" style="width:${Math.min(pct, 100)}%"></div></div>` +
        `<div class="budget-item-foot ${pct > 100 ? "neg" : pct > 80 ? "warn" : ""}">` +
        (left >= 0 ? `Còn ${fmt(left)}` : `Vượt ${fmt(-left)}`) + `</div>`;
      item.addEventListener("click", () => openBudgetSheet(b));
      list.appendChild(item);
    }
    $("tab-budget-btn").classList.toggle("has-alert", overCount > 0);
    $("tab-budget-btn").title = overCount ? `${overCount} mục vượt ngân sách` : "";
  }

  function cssVar(name) {
    return getComputedStyle(document.body).getPropertyValue(name).trim();
  }

  /* ---------- BÁO CÁO THÁNG ---------- */
  const mKey = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
  const addMonths = (d, n) => new Date(d.getFullYear(), d.getMonth() + n, 1);
  const monthStats = (key) => Calc.monthStats(allTxs, key);
  function deltaHtml(cur, prev, upIsBad) {
    if (!prev && !cur) return `<span class="rep-delta flat">—</span>`;
    if (!prev) return `<span class="rep-delta flat">mới</span>`;
    const pct = Math.round(((cur - prev) / Math.abs(prev)) * 100);
    if (pct === 0) return `<span class="rep-delta flat">= tháng trước</span>`;
    const up = pct > 0;
    const cls = up === upIsBad ? "bad" : "good";
    return `<span class="rep-delta ${cls}">${up ? "▲" : "▼"} ${Math.abs(pct)}%</span>`;
  }

  function renderReport() {
    const key = mKey(current), prevKey = mKey(addMonths(current, -1));
    const cur = monthStats(key), prev = monthStats(prevKey);
    const prevName = MONTHS[addMonths(current, -1).getMonth()].toLowerCase();
    $("rep-compare-title").textContent = `So với ${prevName}`;

    // 1. So sánh
    const stat = (label, v, p, upIsBad, signed) =>
      `<div class="rep-stat"><span class="rep-stat-label">${label}</span>` +
      `<span class="rep-stat-value">${signed && v > 0 ? "+" : ""}${signed && v < 0 ? "-" : ""}${fmt(Math.abs(v))}</span>` +
      `${deltaHtml(v, p, upIsBad)}</div>`;
    let html = stat("Thu", cur.income, prev.income, false) + stat("Chi", cur.expense, prev.expense, true) +
      stat("Chênh lệch", cur.net, prev.net, false, true);
    $("rep-compare").innerHTML = html;
    if (cur.income > 0) {
      const rate = Math.round((cur.net / cur.income) * 100);
      $("rep-compare").insertAdjacentHTML("afterend", "");
      $("rep-compare").innerHTML += `<p class="rep-note" style="grid-column:1/-1">Tỷ lệ tiết kiệm: <strong>${rate}%</strong> thu nhập</p>`;
    }

    // 2. Nhịp chi tiêu
    const today = new Date();
    const daysIn = new Date(current.getFullYear(), current.getMonth() + 1, 0).getDate();
    const isThisMonth = key === mKey(today);
    const isFuture = current > today && !isThisMonth;
    const elapsed = isThisMonth ? today.getDate() : daysIn;
    const total = budgets.find((b) => b.category === "");
    const lines = [];
    if (isFuture) {
      lines.push(["Tháng chưa tới", ""]);
    } else {
      const perDay = cur.expense / Math.max(1, elapsed);
      lines.push(["Trung bình mỗi ngày", fmt(perDay)]);
      if (isThisMonth) {
        const forecast = perDay * daysIn;
        lines.push(["Dự báo cả tháng", fmt(forecast)]);
        if (total) {
          const limit = Number(total.amount);
          const left = limit - cur.expense;
          const daysLeft = daysIn - today.getDate() + 1;
          lines.push(forecast > limit
            ? ["Theo nhịp này", `<strong class="bad">vượt ngân sách ~${fmt(forecast - limit)}</strong>`]
            : ["Theo nhịp này", `<strong class="good">còn dư ~${fmt(limit - forecast)}</strong>`]);
          lines.push(["Mỗi ngày còn được tiêu", left > 0
            ? `<strong class="good">${fmt(left / daysLeft)}</strong> (${daysLeft} ngày)`
            : `<strong class="bad">đã hết ngân sách</strong>`]);
        }
      } else if (total) {
        const over = cur.expense - Number(total.amount);
        lines.push(["So với ngân sách", over > 0 ? `<strong class="bad">vượt ${fmt(over)}</strong>` : `<strong class="good">dư ${fmt(-over)}</strong>`]);
      }
    }
    $("rep-pace").innerHTML = lines.map(([a, b]) =>
      `<div class="rep-line"><span>${a}</span>${b.startsWith("<strong") || b.includes("<strong") ? b : `<strong>${b}</strong>`}</div>`).join("");

    // 3. Danh mục so với tháng trước
    const cats = new Set([...Object.keys(cur.byCat), ...Object.keys(prev.byCat)]);
    const rows = [...cats].map((c) => ({ c, v: cur.byCat[c] || 0, p: prev.byCat[c] || 0 }))
      .sort((a, b) => b.v - a.v || b.p - a.p).slice(0, 10);
    $("rep-cats").innerHTML = rows.length ? rows.map((r) => {
      const share = cur.expense ? (r.v / cur.expense) * 100 : 0;
      const diff = r.v - r.p;
      return `<div><div class="rep-item-head"><span class="rep-item-name">${esc(catIcon("expense", r.c))} ${esc(r.c)}</span>` +
        `<span class="rep-item-amt">${fmt(r.v)}</span></div>` +
        `<div class="rep-bar"><div style="width:${share}%"></div></div>` +
        `<div class="rep-item-sub"><span>${Math.round(share)}% tổng chi</span>` +
        `<span>${r.p ? `${diff >= 0 ? "+" : "-"}${fmt(Math.abs(diff))} ` : ""}${deltaHtml(r.v, r.p, true)}</span></div></div>`;
    }).join("") : `<p class="rep-empty">Chưa có khoản chi nào trong 2 tháng này.</p>`;

    // 4. Chi theo nguồn tiền
    const byAcc = {};
    for (const t of txs) if (t.type === "expense") byAcc[t.account_id] = (byAcc[t.account_id] || 0) + Number(t.amount);
    const accRows = Object.entries(byAcc).map(([id, v]) => ({ a: accById(id), v })).sort((x, y) => y.v - x.v);
    const creditSum = accRows.filter((r) => r.a && r.a.kind === "credit").reduce((s, r) => s + r.v, 0);
    $("rep-sources").innerHTML = accRows.length
      ? `<p class="rep-note" style="margin:0 2px">Chi qua thẻ tín dụng / trả sau: <strong>${Math.round((creditSum / cur.expense) * 100) || 0}%</strong> (${fmt(creditSum)})</p>` +
        accRows.map((r) => {
          const share = cur.expense ? (r.v / cur.expense) * 100 : 0;
          const label = r.a ? (isPerson(r.a) ? `🎁 Xoá nợ ${r.a.name}` : accLabel(r.a)) : "(đã xoá)";
          return `<div><div class="rep-item-head"><span class="rep-item-name">${esc(label)}</span><span class="rep-item-amt">${fmt(r.v)}</span></div>` +
            `<div class="rep-bar"><div class="${r.a && r.a.kind === "credit" ? "credit" : ""}" style="width:${share}%"></div></div></div>`;
        }).join("")
      : `<p class="rep-empty">Chưa có khoản chi nào.</p>`;

    // 5. Khoản chi lớn nhất
    const top = txs.filter((t) => t.type === "expense").sort((a, b) => b.amount - a.amount).slice(0, 5);
    $("rep-top").innerHTML = top.length ? top.map((t) => {
      const d = new Date(t.occurred_at + "T00:00:00");
      return `<div><div class="rep-item-head"><span class="rep-item-name">${esc(catIcon("expense", t.category))} ${esc(t.note || t.category)}</span>` +
        `<span class="rep-item-amt">${fmt(t.amount)}</span></div>` +
        `<div class="rep-item-sub"><span>${d.getDate()}/${d.getMonth() + 1} · ${esc(t.category)}</span><span>${esc(accLabel(accById(t.account_id)))}</span></div></div>`;
    }).join("") : `<p class="rep-empty">Chưa có khoản chi nào.</p>`;

    // 6. Xu hướng 6 tháng
    const months = Array.from({ length: 6 }, (_, i) => addMonths(current, i - 5));
    const st = months.map((m) => monthStats(mKey(m)));
    if (charts.trend) { charts.trend.destroy(); charts.trend = null; }
    const muted = cssVar("--muted") || "#64748b";
    charts.trend = new Chart($("chart-trend"), {
      data: {
        labels: months.map((m) => `T${m.getMonth() + 1}`),
        datasets: [
          { type: "bar", label: "Thu", data: st.map((s) => s.income), backgroundColor: cssVar("--income") || "#15a34a", borderRadius: 4 },
          { type: "bar", label: "Chi", data: st.map((s) => s.expense), backgroundColor: cssVar("--expense") || "#e11d48", borderRadius: 4 },
          { type: "line", label: "Chênh lệch", data: st.map((s) => s.net), borderColor: cssVar("--accent") || "#0f766e",
            backgroundColor: cssVar("--accent") || "#0f766e", tension: .3, pointRadius: 3 },
        ],
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: {
          legend: { labels: { color: muted, boxWidth: 12 } },
          tooltip: { callbacks: { label: (c) => ` ${c.dataset.label}: ${fmt(c.parsed.y)}` } },
        },
        scales: {
          x: { ticks: { color: muted }, grid: { display: false } },
          y: { ticks: { color: muted, callback: (v) => (Math.abs(v) >= 1e6 ? v / 1e6 + "tr" : Math.abs(v) >= 1e3 ? v / 1e3 + "k" : v) },
            grid: { color: cssVar("--border") || "#e4e8ee" } },
        },
      },
    });
  }

  function renderCharts() {
    renderReport();
    const muted = cssVar("--muted") || "#64748b";
    const grid = cssVar("--border") || "#e4e8ee";

    // Chi theo danh mục
    const byCat = {};
    txs.filter((t) => t.type === "expense").forEach((t) => {
      byCat[t.category] = (byCat[t.category] || 0) + Number(t.amount);
    });
    const labels = Object.keys(byCat).sort((a, b) => byCat[b] - byCat[a]);
    const catEmpty = labels.length === 0;
    $("chart-category-empty").hidden = !catEmpty;
    $("chart-category").style.display = catEmpty ? "none" : "";
    if (charts.category) { charts.category.destroy(); charts.category = null; }
    if (!catEmpty) {
      charts.category = new Chart($("chart-category"), {
        type: "doughnut",
        data: {
          labels: labels.map((c) => `${catIcon("expense", c)} ${c}`),
          datasets: [{
            data: labels.map((c) => byCat[c]),
            backgroundColor: labels.map((_, i) => CHART_COLORS[i % CHART_COLORS.length]),
            borderWidth: 0,
          }],
        },
        options: {
          responsive: true, maintainAspectRatio: false, cutout: "62%",
          plugins: {
            legend: { position: "bottom", labels: { color: muted, boxWidth: 12, padding: 12 } },
            tooltip: { callbacks: { label: (c) => ` ${c.label}: ${fmt(c.parsed)}` } },
          },
        },
      });
    }

    // Thu & chi theo ngày (không tính chuyển khoản)
    const y = current.getFullYear(), m = current.getMonth();
    const days = new Date(y, m + 1, 0).getDate();
    const inc = new Array(days).fill(0), exp = new Array(days).fill(0);
    let any = false;
    txs.forEach((t) => {
      const i = Number(t.occurred_at.slice(8, 10)) - 1;
      if (t.type === "income") { inc[i] += Number(t.amount); any = true; }
      else if (t.type === "expense") { exp[i] += Number(t.amount); any = true; }
    });
    $("chart-daily-empty").hidden = any;
    $("chart-daily").style.display = any ? "" : "none";
    if (charts.daily) { charts.daily.destroy(); charts.daily = null; }
    if (any) {
      charts.daily = new Chart($("chart-daily"), {
        type: "bar",
        data: {
          labels: Array.from({ length: days }, (_, i) => i + 1),
          datasets: [
            { label: "Thu", data: inc, backgroundColor: cssVar("--income") || "#15a34a", borderRadius: 3 },
            { label: "Chi", data: exp, backgroundColor: cssVar("--expense") || "#e11d48", borderRadius: 3 },
          ],
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          plugins: {
            legend: { labels: { color: muted, boxWidth: 12 } },
            tooltip: { callbacks: { label: (c) => ` ${c.dataset.label}: ${fmt(c.parsed.y)}` } },
          },
          scales: {
            x: { ticks: { color: muted, maxRotation: 0, autoSkip: true }, grid: { display: false } },
            y: {
              ticks: { color: muted, callback: (v) => (v >= 1e6 ? v / 1e6 + "tr" : v >= 1e3 ? v / 1e3 + "k" : v) },
              grid: { color: grid },
            },
          },
        },
      });
    }
  }

  /* ===================================================================
     CHIP CHỌN (tài khoản, danh mục, biểu tượng)
     =================================================================== */
  function renderChips(box, items, selected, onSelect) {
    box.innerHTML = "";
    for (const it of items) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "cat-chip" + (it.id === selected ? " is-active" : "");
      b.textContent = it.label;
      b.addEventListener("click", () => {
        onSelect(it.id);
        box.querySelectorAll(".cat-chip").forEach((x) => x.classList.remove("is-active"));
        b.classList.add("is-active");
      });
      box.appendChild(b);
    }
  }
  const accItems = (list = accounts) => list.map((a) => ({ id: a.id, label: accLabel(a) }));

  /* ===================================================================
     SHEET: GIAO DỊCH
     =================================================================== */
  const tx = { type: "expense", account: null, from: null, to: null, cat: null };

  function renderTxForm() {
    const isTransfer = tx.type === "transfer";
    document.querySelectorAll("#tx-sheet .type-btn").forEach((b) =>
      b.classList.toggle("is-active", b.dataset.type === tx.type));
    $("block-account").hidden = isTransfer;
    $("block-category").hidden = isTransfer;
    $("block-transfer").hidden = !isTransfer;
    $("account-label").textContent = tx.type === "income" ? "Vào tài khoản" : "Từ tài khoản";

    if (isTransfer) {
      renderChips($("tx-from"), accItems(), tx.from, (id) => (tx.from = id));
      renderChips($("tx-to"), accItems(), tx.to, (id) => (tx.to = id));
    } else {
      const list = moneyAccounts();
      const cur = accById(tx.account);
      if (isPerson(cur)) list.push(cur); // giao dịch "xoá nợ" cũ
      renderChips($("tx-accounts"), accItems(list), tx.account, (id) => (tx.account = id));
      const cats = catsOf(tx.type);
      if (!cats.some((c) => c.name === tx.cat)) tx.cat = cats.length ? cats[0].name : null;
      renderChips($("tx-cats"), cats.map((c) => ({ id: c.name, label: `${c.icon || ""} ${c.name}`.trim() })),
        tx.cat, (id) => (tx.cat = id));
    }
  }

  function defaultAccount() {
    const last = accById(store.get("lastAccount"));
    if (last && !isPerson(last)) return last.id;
    const m = moneyAccounts();
    return m.length ? m[0].id : null;
  }
  // tài khoản tiền thường dùng để trả (ưu tiên lần dùng gần nhất nếu là tài khoản tiền)
  function defaultAsset() {
    const last = accById(store.get("lastAccount"));
    if (last && last.kind === "asset") return last.id;
    const a = assetAccounts();
    return a.length ? a[0].id : defaultAccount();
  }

  // t: giao dịch có sẵn để sửa; p: điền sẵn cho giao dịch mới
  //    p = { type, from, to, account, amount, note, installment_id, context }
  function openTxSheet(t, p) {
    if (!moneyAccounts().length) {
      toast("Hãy tạo tài khoản trước");
      return openAccForm(null, true);
    }
    p = p || {};
    const def = defaultAccount();
    $("tx-id").value = t ? t.id : "";
    $("tx-installment").value = t ? t.installment_id || "" : p.installment_id || "";
    tx.type = t ? t.type : p.type || "expense";
    tx.account = t && t.type !== "transfer" ? t.account_id : p.account || def;
    tx.from = t && t.type === "transfer" ? t.account_id : p.from || def;
    tx.to = t && t.type === "transfer"
      ? t.to_account_id
      : p.to || (moneyAccounts().find((a) => a.id !== tx.from) || {}).id || null;
    tx.cat = t ? t.category : p.cat || null;
    pendingImport = t ? null : p.importInfo || null;
    $("tx-report").hidden = !pendingImport;
    $("tx-report").disabled = false;
    setAmount($("tx-amount"), t ? t.amount : p.amount || 0);
    $("tx-date").value = t ? t.occurred_at : p.date || todayISO();
    $("tx-note").value = t ? t.note || "" : p.note || "";
    const plan = instById($("tx-installment").value);
    const ctx = p.context || (plan ? `Trả góp: ${plan.name}` : "");
    $("tx-context").textContent = ctx;
    $("tx-context").hidden = !ctx;
    $("tx-delete").hidden = !t;
    disarm($("tx-delete"));
    showMsg($("tx-msg"), "");
    renderTxForm();
    showSheet("tx");
    if (!t) setTimeout(() => $("tx-amount").focus(), 250);
  }

  async function saveTx(e) {
    e.preventDefault();
    const amount = readAmount($("tx-amount"));
    const date = $("tx-date").value;
    if (!amount) return showMsg($("tx-msg"), "Nhập số tiền.");
    if (!date) return showMsg($("tx-msg"), "Chọn ngày.");

    let row;
    if (tx.type === "transfer") {
      if (!tx.from || !tx.to) return showMsg($("tx-msg"), "Chọn tài khoản nguồn và đích.");
      if (tx.from === tx.to) return showMsg($("tx-msg"), "Tài khoản nguồn và đích phải khác nhau.");
      row = { type: "transfer", amount, account_id: tx.from, to_account_id: tx.to, category: null };
      store.set("lastAccount", tx.from);
    } else {
      if (!tx.account) return showMsg($("tx-msg"), "Chọn tài khoản.");
      if (!tx.cat) return showMsg($("tx-msg"), "Chọn danh mục (thêm trong mục Danh mục).");
      row = { type: tx.type, amount, account_id: tx.account, to_account_id: null, category: tx.cat };
      store.set("lastAccount", tx.account);
    }
    row.note = $("tx-note").value.trim() || null;
    row.occurred_at = date;
    row.installment_id = $("tx-installment").value || null;

    const id = $("tx-id").value;
    $("tx-save").disabled = true;
    try {
      const res = id
        ? await db.from("transactions").update(row).eq("id", id)
        : await db.from("transactions").insert(row);
      if (res.error) throw res.error;
      hideSheet("tx");
      toast(id ? "Đã cập nhật" : "Đã lưu");
      if (!id && pendingImport) await learnFromImport(row, pendingImport);
      pendingImport = null;
      const d = new Date(date + "T00:00:00");
      if (d.getMonth() !== current.getMonth() || d.getFullYear() !== current.getFullYear()) {
        current = new Date(d.getFullYear(), d.getMonth(), 1);
      }
      refresh();
    } catch (err) {
      showMsg($("tx-msg"), "Lỗi lưu: " + viError(err));
    } finally {
      $("tx-save").disabled = false;
    }
  }

  async function deleteTx() {
    const id = $("tx-id").value;
    if (!id) return;
    try {
      const { error } = await db.from("transactions").delete().eq("id", id);
      if (error) throw error;
      hideSheet("tx");
      toast("Đã xóa");
      refresh();
    } catch (err) {
      showMsg($("tx-msg"), "Lỗi xóa: " + viError(err));
    }
  }

  /* ===================================================================
     SHEET: TÀI KHOẢN
     =================================================================== */
  const acc = { kind: "asset", icon: "🏦", onboarding: false };

  function openAccSheet() {
    $("acc-list-view").hidden = false;
    $("acc-form").hidden = true;
    renderAccList();
    showSheet("acc");
  }

  function renderAccList() {
    const list = $("acc-list");
    list.innerHTML = "";
    if (!accounts.length) {
      list.innerHTML = `<p class="empty">Chưa có tài khoản nào.</p>`;
      return;
    }
    for (const a of accounts) {
      const bal = balanceOf(a);
      const row = document.createElement("button");
      row.type = "button";
      row.className = "list-row";
      const right = a.kind === "credit"
        ? `<span class="neg">Nợ ${fmt(Math.max(0, -bal))}</span>`
        : `<span>${fmt(bal)}</span>`;
      const tag = a.kind === "credit" ? ' <small class="tag">tín dụng</small>'
        : isPerson(a) ? ' <small class="tag">sổ nợ</small>' : "";
      const rightHtml = isPerson(a)
        ? `<span class="${debtText(bal).cls === "neg" ? "neg" : ""}">${esc(debtText(bal).text)}</span>`
        : right;
      row.innerHTML = `<span>${esc(accLabel(a))}${tag}</span>${rightHtml}`;
      row.addEventListener("click", () => openAccForm(a));
      list.appendChild(row);
    }
  }

  function renderAccKind() {
    const credit = acc.kind === "credit";
    const person = acc.kind === "receivable";
    document.querySelectorAll("#acc-kind-toggle .type-btn").forEach((b) =>
      b.classList.toggle("is-active", b.dataset.kind === acc.kind));
    $("acc-balance-label").textContent = credit ? "Dư nợ hiện tại" : person ? "Người này đang nợ bạn" : "Số dư hiện tại";
    $("acc-balance-hint").textContent = credit
      ? "Số tiền bạn đang nợ trên thẻ / ví trả sau (0 nếu chưa nợ)."
      : person
        ? "Để 0 nếu chưa ai nợ ai. Sau này dùng nút Trả hộ / Nhận tiền lại."
        : "Số tiền đang có trong tài khoản này.";
    $("acc-name").placeholder = person ? "VD: Mẹ, Nam, chị Hoa" : "VD: Vietcombank, Tiền mặt, Momo";
    $("acc-limit-block").hidden = !credit;
    const icons = ACC_ICONS[acc.kind];
    if (!icons.includes(acc.icon)) acc.icon = icons[0];
    renderChips($("acc-icons"), icons.map((i) => ({ id: i, label: i })), acc.icon, (id) => (acc.icon = id));
  }

  function openAccForm(a, onboarding, kind) {
    acc.onboarding = !!onboarding;
    acc.kind = a ? a.kind : kind || "asset";
    acc.icon = a ? a.icon : ACC_ICONS[acc.kind][0];
    $("acc-id").value = a ? a.id : "";
    $("acc-name").value = a ? a.name : "";
    $("acc-form-title").textContent = a
      ? (isPerson(a) ? "Sửa người trong sổ nợ" : "Sửa tài khoản")
      : onboarding ? "Tạo tài khoản đầu tiên" : acc.kind === "receivable" ? "Thêm người vào sổ nợ" : "Thêm tài khoản";
    const bal = a ? balanceOf(a) : 0;
    setAmount($("acc-balance"), a ? (a.kind === "credit" ? Math.max(0, -bal) : Math.max(0, bal)) : 0);
    acc.balText = $("acc-balance").value; // để biết người dùng có sửa ô số dư không
    setAmount($("acc-limit"), a && a.credit_limit ? a.credit_limit : 0);
    $("acc-delete").hidden = !a;
    disarm($("acc-delete"));
    $("acc-back").textContent = onboarding ? "Để sau" : "Quay lại";
    showMsg($("acc-msg"), onboarding
      ? "Thêm các tài khoản bạn dùng: ngân hàng, tiền mặt, ví sinh lời, thẻ tín dụng, ShopeePay trả sau..."
      : "", true);
    renderAccKind();
    $("acc-list-view").hidden = true;
    $("acc-form").hidden = false;
    showSheet("acc");
  }

  async function saveAcc(e) {
    e.preventDefault();
    const name = $("acc-name").value.trim();
    if (!name) return showMsg($("acc-msg"), "Nhập tên tài khoản.");
    const id = $("acc-id").value;
    const entered = readAmount($("acc-balance"));
    const target = acc.kind === "credit" ? -entered : entered; // số dư có dấu mong muốn
    const existing = id && accById(id);
    const balanceUntouched = existing && $("acc-balance").value === acc.balText && existing.kind === acc.kind;
    const initial = balanceUntouched
      ? Number(existing.initial_balance)               // chỉ sửa tên/biểu tượng: giữ nguyên số dư
      : target - (id ? flows[id] || 0 : 0);
    const limit = readAmount($("acc-limit"));
    const row = {
      name, icon: acc.icon, kind: acc.kind,
      initial_balance: initial,
      credit_limit: acc.kind === "credit" && limit ? limit : null,
    };
    $("acc-save").disabled = true;
    try {
      const res = id
        ? await db.from("accounts").update(row).eq("id", id)
        : await db.from("accounts").insert({ ...row, sort: accounts.length });
      if (res.error) throw res.error;
      toast(id ? "Đã cập nhật tài khoản" : "Đã thêm tài khoản");
      await refresh();
      if (acc.onboarding) {
        // tiếp tục thêm tài khoản khác
        openAccForm(null, true);
        showMsg($("acc-msg"), `Đã thêm "${name}". Thêm tài khoản khác, hoặc bấm "Để sau".`, true);
      } else if (acc.kind === "receivable") {
        hideSheet("acc");
      } else {
        openAccSheet();
      }
    } catch (err) {
      showMsg($("acc-msg"), "Lỗi lưu: " + viError(err));
    } finally {
      $("acc-save").disabled = false;
    }
  }

  async function deleteAcc() {
    const id = $("acc-id").value;
    if (!id) return;
    try {
      const { error } = await db.from("accounts").delete().eq("id", id);
      if (error) throw error;
      if (store.get("lastAccount") === id) store.set("lastAccount", "");
      const wasPerson = acc.kind === "receivable";
      toast(wasPerson ? "Đã xóa khỏi sổ nợ" : "Đã xóa tài khoản");
      await refresh();
      if (wasPerson) hideSheet("acc"); else openAccSheet();
    } catch (err) {
      showMsg($("acc-msg"), "Lỗi xóa: " + viError(err));
    }
  }

  /* ===================================================================
     SHEET: DANH MỤC
     =================================================================== */
  const cat = { type: "expense", icon: CAT_ICONS[0], oldName: null };

  function openCatSheet() {
    $("cat-list-view").hidden = false;
    $("cat-form").hidden = true;
    renderCatList();
    showSheet("cat");
  }

  function renderCatList() {
    document.querySelectorAll("#cat-type-toggle .type-btn").forEach((b) =>
      b.classList.toggle("is-active", b.dataset.type === cat.type));
    const list = $("cat-list");
    list.innerHTML = "";
    const items = catsOf(cat.type);
    if (!items.length) list.innerHTML = `<p class="empty">Chưa có danh mục.</p>`;
    for (const c of items) {
      const row = document.createElement("button");
      row.type = "button";
      row.className = "list-row";
      row.innerHTML = `<span>${esc(`${c.icon || ""} ${c.name}`.trim())}</span><span class="muted">Sửa</span>`;
      row.addEventListener("click", () => openCatForm(c));
      list.appendChild(row);
    }
  }

  function openCatForm(c) {
    cat.oldName = c ? c.name : null;
    cat.icon = c && c.icon ? c.icon : CAT_ICONS[0];
    $("cat-id").value = c ? c.id : "";
    $("cat-name").value = c ? c.name : "";
    $("cat-form-title").textContent = c ? "Sửa danh mục" : `Thêm danh mục ${cat.type === "income" ? "thu" : "chi"}`;
    $("cat-delete").hidden = !c;
    disarm($("cat-delete"));
    showMsg($("cat-msg"), "");
    const icons = CAT_ICONS.includes(cat.icon) ? CAT_ICONS : [cat.icon, ...CAT_ICONS];
    renderChips($("cat-icons"), icons.map((i) => ({ id: i, label: i })), cat.icon, (id) => (cat.icon = id));
    $("cat-list-view").hidden = true;
    $("cat-form").hidden = false;
  }

  async function saveCat(e) {
    e.preventDefault();
    const name = $("cat-name").value.trim();
    if (!name) return showMsg($("cat-msg"), "Nhập tên danh mục.");
    const id = $("cat-id").value;
    $("cat-save").disabled = true;
    try {
      if (id) {
        const { error } = await db.from("categories").update({ name, icon: cat.icon }).eq("id", id);
        if (error) throw error;
        // đổi tên -> cập nhật giao dịch & ngân sách đang dùng tên cũ
        if (cat.oldName && cat.oldName !== name) {
          const r1 = await db.from("transactions").update({ category: name })
            .eq("type", cat.type).eq("category", cat.oldName);
          if (r1.error) throw r1.error;
          if (cat.type === "expense") {
            const r2 = await db.from("budgets").update({ category: name }).eq("category", cat.oldName);
            if (r2.error) throw r2.error;
          }
        }
      } else {
        const { error } = await db.from("categories")
          .insert({ type: cat.type, name, icon: cat.icon, sort: catsOf(cat.type).length });
        if (error) throw error;
      }
      toast("Đã lưu danh mục");
      await refresh();
      openCatSheet();
    } catch (err) {
      showMsg($("cat-msg"), "Lỗi lưu: " + viError(err));
    } finally {
      $("cat-save").disabled = false;
    }
  }

  async function deleteCat() {
    const id = $("cat-id").value;
    if (!id) return;
    try {
      const { error } = await db.from("categories").delete().eq("id", id);
      if (error) throw error;
      if (cat.type === "expense" && cat.oldName) {
        await db.from("budgets").delete().eq("category", cat.oldName);
      }
      toast("Đã xóa danh mục");
      await refresh();
      openCatSheet();
    } catch (err) {
      showMsg($("cat-msg"), "Lỗi xóa: " + viError(err));
    }
  }

  /* ===================================================================
     SHEET: NGÂN SÁCH
     =================================================================== */
  const bud = { category: "", editingId: null };

  function openBudgetSheet(b) {
    bud.editingId = b ? b.id : null;
    bud.category = b ? b.category : budgets.some((x) => x.category === "") ? (catsOf("expense")[0] || {}).name || "" : "";
    const items = [{ id: "", label: "📊 Tổng chi tiêu" },
      ...catsOf("expense").map((c) => ({ id: c.name, label: `${c.icon || ""} ${c.name}`.trim() }))];
    renderChips($("budget-cats"), items, bud.category, (id) => {
      bud.category = id;
      const existing = budgets.find((x) => x.category === id);
      if (!bud.editingId && existing) setAmount($("budget-amount"), existing.amount);
    });
    setAmount($("budget-amount"), b ? b.amount : 0);
    $("budget-clear").hidden = !b;
    disarm($("budget-clear"));
    showMsg($("budget-msg"), "");
    showSheet("budget");
    setTimeout(() => $("budget-amount").focus(), 250);
  }

  async function saveBudget(e) {
    e.preventDefault();
    const amount = readAmount($("budget-amount"));
    if (!amount) return showMsg($("budget-msg"), "Nhập số tiền ngân sách.");
    try {
      let res;
      if (bud.editingId) {
        const clash = budgets.find((x) => x.category === bud.category && x.id !== bud.editingId);
        if (clash) return showMsg($("budget-msg"), "Mục này đã có ngân sách, hãy sửa mục đó.");
        res = await db.from("budgets").update({ category: bud.category, amount }).eq("id", bud.editingId);
      } else {
        res = await db.from("budgets").upsert({ category: bud.category, amount }, { onConflict: "user_id,category" });
      }
      if (res.error) throw res.error;
      hideSheet("budget");
      toast("Đã lưu ngân sách");
      refresh();
    } catch (err) {
      showMsg($("budget-msg"), "Lỗi: " + viError(err));
    }
  }

  async function clearBudget() {
    if (!bud.editingId) return hideSheet("budget");
    try {
      const { error } = await db.from("budgets").delete().eq("id", bud.editingId);
      if (error) throw error;
      hideSheet("budget");
      toast("Đã xóa ngân sách");
      refresh();
    } catch (err) {
      showMsg($("budget-msg"), "Lỗi: " + viError(err));
    }
  }

  /* ===================================================================
     NHẬP TỪ TIN NHẮN / ẢNH / CHIA SẺ
     =================================================================== */
  const P = window.TxParser;
  const SOURCE_NAME = {
    vcb: "Vietcombank", tpbank: "TPBank", mb: "MB Bank", woori: "Woori Bank", cimb: "CIMB",
    momo: "MoMo", zalopay: "ZaloPay", shopeepay: "ShopeePay",
  };

  // Đoán tài khoản theo nguồn: ưu tiên lựa chọn đã nhớ, rồi theo tên tài khoản
  function guessAccount(source, rawText) {
    if (!source) return defaultAccount();
    const remembered = accById(store.get("src:" + source));
    if (remembered && !isPerson(remembered)) return remembered.id;
    const aliases = P.SOURCE_ALIASES[source] || [];
    const hits = moneyAccounts().filter((a) => {
      const n = " " + P.plain(a.name).replace(/[^a-z0-9]/g, " ") + " ";
      return aliases.some((al) => n.includes(" " + al + " ") || n.replace(/\s/g, "").includes(al.replace(/\s/g, "")));
    });
    if (!hits.length) return defaultAccount();
    const wantsCredit = /tra sau|paylater|spaylater|the tin dung|credit/.test(P.plain(rawText));
    return (hits.find((a) => (a.kind === "credit") === wantsCredit) || hits[0]).id;
  }

  function buildPreset(text) {
    const r = P.parseTransaction(text);
    if (!r.amount) return null;
    const type = r.type || "expense";
    const account = guessAccount(r.source, text);
    const rule = P.matchRule(text, rules); // so với toàn bộ nội dung (tên người có thể nằm ngoài lời nhắn)
    const srcName = SOURCE_NAME[r.source] || "tin nhắn";
    const base = {
      amount: r.amount, date: r.date || todayISO(), note: r.note || null,
      // tự học: ưu tiên tên người nhận/gửi, không có thì dùng nội dung
      importInfo: { key: P.learnKey(r.counterparty || r.note || ""), source: r.source, raw: text, parsed: r },
    };
    let ctx = `Đọc từ ${srcName}: ${type === "income" ? "tiền vào" : "tiền ra"} ${fmt(r.amount)}`;
    if (!r.type) ctx += " (không rõ vào/ra, đang để là chi)";

    // Người cố định trong sổ nợ -> trả hộ / nhận lại
    if (rule && rule.kind === "person" && accById(rule.account_id)) {
      const p = accById(rule.account_id);
      return { ...base, type: "transfer",
        from: type === "expense" ? account : p.id, to: type === "expense" ? p.id : account,
        context: `${ctx} · nhận diện: ${type === "expense" ? "Trả hộ" : "Nhận lại từ"} ${p.name}` };
    }
    // Danh mục: quy tắc -> từ khoá
    const names = catsOf(type).map((c) => c.name);
    let cat = null, how = "";
    if (rule && rule.kind === "category" && names.includes(rule.category)) { cat = rule.category; how = "theo quy tắc"; }
    else { cat = P.guessCategory(r.note || text, names); how = cat ? "đoán theo nội dung" : ""; }
    if (cat) ctx += ` · ${cat} (${how})`;
    return { ...base, type, account, cat, context: ctx + ". Kiểm tra lại rồi bấm Lưu." };
  }

  function openImport(text) {
    $("import-text").value = text || "";
    showMsg($("import-msg"), "");
    showSheet("import");
    if (!text) setTimeout(() => $("import-text").focus(), 250);
  }

  function readImport(text) {
    const t = (text ?? $("import-text").value).trim();
    if (!t) return showMsg($("import-msg"), "Dán nội dung giao dịch vào ô trên.");
    if (!moneyAccounts().length) { hideSheet("import"); toast("Hãy tạo tài khoản trước"); return openAccForm(null, true); }
    const preset = buildPreset(t);
    if (!preset) {
      $("import-text").value = t;
      showSheet("import");
      $("import-report").hidden = false;
      $("import-report").disabled = false;
      return showMsg($("import-msg"), "Không tìm thấy số tiền trong nội dung này. Bạn có thể sửa lại chữ rồi bấm Đọc, hoặc nhập tay bằng nút +.");
    }
    $("import-report").hidden = true;
    hideSheet("import");
    openTxSheet(null, preset);
  }

  // Tự học sau khi lưu giao dịch nhập từ tin nhắn
  async function learnFromImport(row, info) {
    try {
      // nhớ nguồn -> tài khoản tiền đã dùng
      const moneySide = [row.account_id, row.to_account_id].map(accById).find((a) => a && !isPerson(a));
      if (info.source && moneySide) store.set("src:" + info.source, moneySide.id);

      if (!info.key) return;
      const existing = rules.find((r) => P.plain(r.pattern) === info.key);
      if (existing && !existing.learned) return; // không ghi đè quy tắc bạn đặt tay
      const personSide = [row.account_id, row.to_account_id].map(accById).find(isPerson);
      let rule;
      if (row.type === "transfer" && personSide) rule = { kind: "person", account_id: personSide.id, category: null };
      else if (row.type !== "transfer" && row.category) rule = { kind: "category", category: row.category, account_id: null };
      else return;
      const same = existing && existing.kind === rule.kind &&
        existing.category === rule.category && existing.account_id === rule.account_id;
      if (same) return;
      const { error } = await db.from("rules").upsert(
        { pattern: info.key, learned: true, ...rule }, { onConflict: "user_id,pattern" });
      if (error) throw error;
      toast(`Đã nhớ: “${info.key}” → ${rule.kind === "person" ? personSide.name : rule.category}`);
    } catch (err) {
      console.warn("Không lưu được quy tắc:", err);
    }
  }

  /* ---------- Sao lưu JSON (tải về máy) ---------- */
  const BACKUP_TABLES = ["accounts", "transactions", "categories", "budgets", "installments", "rules", "parse_samples"];
  async function downloadBackup(btn) {
    btn.disabled = true;
    const label = btn.textContent;
    btn.textContent = "Đang chuẩn bị…";
    try {
      const tables = {};
      for (const t of BACKUP_TABLES) {
        tables[t] = await fetchAll(() => db.from(t).select("*").order("created_at").order("id"));
      }
      const { data } = await db.auth.getUser();
      const payload = {
        app: "so-thu-chi", format: 1, exported_at: new Date().toISOString(),
        user_email: data && data.user ? data.user.email : null, tables,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `so-thu-chi-sao-luu-${todayISO()}.json`;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      const n = Object.values(tables).reduce((s, rows) => s + rows.length, 0);
      toast(`Đã tải bản sao lưu (${n} dòng dữ liệu)`);
    } catch (err) {
      toast("Lỗi sao lưu: " + viError(err));
    } finally {
      btn.disabled = false;
      btn.textContent = label;
    }
  }

  /* ---------- Lưu mẫu đọc sai (đã che số TK / số dư) để chỉnh parser.js ---------- */
  async function saveSample(raw, parsed, corrected, btn) {
    btn.disabled = true;
    try {
      const masked = P.maskSensitive(raw).slice(0, 2000);
      const { error } = await db.from("parse_samples").insert({
        raw_masked: masked, parsed: parsed || null, corrected: corrected || null,
      });
      if (error) throw error;
      toast("Đã lưu mẫu (đã che số tài khoản, số dư)");
    } catch (err) {
      btn.disabled = false;
      toast("Không lưu được mẫu: " + viError(err));
    }
  }

  /* ---------- OCR ảnh (chạy trên máy, không gửi ảnh đi đâu) ---------- */
  let ocrWorker = null;
  function loadScript(src) {
    return new Promise((ok, bad) => {
      const s = document.createElement("script");
      s.src = src; s.onload = ok; s.onerror = () => bad(new Error("Không tải được thư viện đọc ảnh"));
      document.head.appendChild(s);
    });
  }
  async function ocrImage(file) {
    const msg = $("import-msg");
    showMsg(msg, "Đang tải bộ đọc chữ (lần đầu hơi lâu)…", true);
    if (!window.Tesseract) await loadScript("https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js");
    if (!ocrWorker) {
      ocrWorker = await Tesseract.createWorker("vie", 1, {
        logger: (m) => {
          if (m.status === "recognizing text") showMsg(msg, `Đang đọc chữ trong ảnh… ${Math.round(m.progress * 100)}%`, true);
        },
      });
    }
    showMsg(msg, "Đang đọc chữ trong ảnh…", true);
    const { data } = await ocrWorker.recognize(file);
    return (data && data.text) || "";
  }
  async function importImage(file) {
    if (!file) return;
    showSheet("import");
    try {
      const text = await ocrImage(file);
      $("import-text").value = text.trim();
      if (!text.trim()) return showMsg($("import-msg"), "Không đọc được chữ trong ảnh. Thử ảnh rõ hơn hoặc dán chữ.");
      showMsg($("import-msg"), "");
      readImport(text);
    } catch (err) {
      showMsg($("import-msg"), "Lỗi đọc ảnh: " + viError(err));
    }
  }

  /* ---------- Nội dung "Chia sẻ" từ Android (qua sw.js) ---------- */
  async function handleSharedIfAny() {
    if (!/[?&]share=1/.test(location.search) || !("caches" in window)) return;
    history.replaceState(null, "", location.pathname); // tránh xử lý lại khi tải lại trang
    try {
      const cache = await caches.open("share");
      const [tRes, iRes] = await Promise.all([cache.match("shared-text"), cache.match("shared-image")]);
      const text = tRes ? (await tRes.text()).trim() : "";
      const image = iRes ? await iRes.blob() : null;
      await Promise.all([cache.delete("shared-text"), cache.delete("shared-image")]);
      if (image && image.size) {
        if (text) $("import-text").value = text;
        return importImage(image);
      }
      if (text) return readImport(text);
    } catch (err) {
      toast("Không đọc được nội dung chia sẻ: " + viError(err));
    }
  }

  /* ===================================================================
     SHEET: QUY TẮC TỰ NHẬN DIỆN
     =================================================================== */
  const rule = { kind: "category", cat: null, person: null };

  function openRulesSheet() {
    hideSheet("cat");
    $("rules-list-view").hidden = false;
    $("rules-form").hidden = true;
    renderRulesList();
    showSheet("rules");
  }

  function renderRulesList() {
    const list = $("rules-list");
    list.innerHTML = "";
    if (!rules.length) { list.innerHTML = `<p class="empty">Chưa có quy tắc nào.</p>`; return; }
    for (const r of rules) {
      const target = r.kind === "person"
        ? `👤 ${(accById(r.account_id) || {}).name || "(đã xoá)"}`
        : `${catIcon("expense", r.category)} ${r.category}`;
      const row = document.createElement("button");
      row.type = "button";
      row.className = "list-row";
      row.innerHTML =
        `<span><span class="rule-pattern">${esc(r.pattern)}</span>${r.learned ? '<small class="small-tag">tự học</small>' : ""}</span>` +
        `<span class="rule-target">→ ${esc(target)}</span>`;
      row.addEventListener("click", () => openRuleForm(r));
      list.appendChild(row);
    }
  }

  function renderRuleKind() {
    document.querySelectorAll("#rule-kind-toggle .type-btn").forEach((b) =>
      b.classList.toggle("is-active", b.dataset.kind === rule.kind));
    $("rule-cat-block").hidden = rule.kind !== "category";
    $("rule-person-block").hidden = rule.kind !== "person";
    const cats = [...catsOf("expense"), ...catsOf("income").filter((c) => !catsOf("expense").some((e) => e.name === c.name))];
    if (!cats.some((c) => c.name === rule.cat)) rule.cat = (cats[0] || {}).name || null;
    renderChips($("rule-cats"), cats.map((c) => ({ id: c.name, label: `${c.icon || ""} ${c.name}`.trim() })),
      rule.cat, (id) => (rule.cat = id));
    const ps = people();
    if (!ps.some((p) => p.id === rule.person)) rule.person = (ps[0] || {}).id || null;
    renderChips($("rule-people"), accItems(ps), rule.person, (id) => (rule.person = id));
    if (rule.kind === "person" && !ps.length) showMsg($("rule-msg"), "Chưa có ai trong sổ nợ. Thêm người ở khu Sổ nợ trước.");
  }

  function openRuleForm(r) {
    $("rule-id").value = r ? r.id : "";
    $("rule-form-title").textContent = r ? "Sửa quy tắc" : "Thêm quy tắc";
    $("rule-pattern").value = r ? r.pattern : "";
    rule.kind = r ? r.kind : "category";
    rule.cat = r ? r.category : null;
    rule.person = r ? r.account_id : null;
    $("rule-delete").hidden = !r;
    disarm($("rule-delete"));
    showMsg($("rule-msg"), "");
    renderRuleKind();
    $("rules-list-view").hidden = true;
    $("rules-form").hidden = false;
  }

  async function saveRule(e) {
    e.preventDefault();
    const pattern = P.plain($("rule-pattern").value).replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
    if (pattern.length < 2) return showMsg($("rule-msg"), "Nhập cụm chữ nhận diện (ít nhất 2 ký tự).");
    if (rule.kind === "category" && !rule.cat) return showMsg($("rule-msg"), "Chọn danh mục.");
    if (rule.kind === "person" && !rule.person) return showMsg($("rule-msg"), "Chọn người.");
    const row = { pattern, kind: rule.kind, learned: false,
      category: rule.kind === "category" ? rule.cat : null,
      account_id: rule.kind === "person" ? rule.person : null };
    const id = $("rule-id").value;
    $("rule-save").disabled = true;
    try {
      const res = id
        ? await db.from("rules").update(row).eq("id", id)
        : await db.from("rules").upsert(row, { onConflict: "user_id,pattern" });
      if (res.error) throw res.error;
      toast("Đã lưu quy tắc");
      await refresh();
      openRulesSheet();
    } catch (err) {
      showMsg($("rule-msg"), "Lỗi lưu: " + viError(err));
    } finally {
      $("rule-save").disabled = false;
    }
  }

  async function deleteRule() {
    const id = $("rule-id").value;
    if (!id) return;
    try {
      const { error } = await db.from("rules").delete().eq("id", id);
      if (error) throw error;
      toast("Đã xoá quy tắc");
      await refresh();
      openRulesSheet();
    } catch (err) {
      showMsg($("rule-msg"), "Lỗi xoá: " + viError(err));
    }
  }

  /* ===================================================================
     THANH TOÁN THẺ / VÍ TRẢ SAU
     =================================================================== */
  function payCard(card) {
    const debt = Math.max(0, -balanceOf(card));
    openTxSheet(null, {
      type: "transfer", from: defaultAsset(), to: card.id, amount: debt,
      context: debt
        ? `Thanh toán ${card.name} · dư nợ ${fmt(debt)} (sửa số tiền nếu trả một phần)`
        : `${card.name} hiện không có dư nợ`,
    });
  }

  function payInstallment(plan) {
    const s = instStatus(plan);
    openTxSheet(null, {
      type: "transfer",
      from: accById(plan.pay_from_account_id) ? plan.pay_from_account_id : defaultAsset(),
      to: plan.account_id,
      amount: plan.amount_per_period,
      installment_id: plan.id,
      note: `${plan.name} kỳ ${s.nextK}/${plan.periods}`,
      context: `Trả góp ${plan.name} · kỳ ${s.nextK}/${plan.periods} · hạn ${fmtDate(s.nextDue)}`,
    });
  }

  /* ===================================================================
     SHEET: MỘT NGƯỜI TRONG SỔ NỢ
     =================================================================== */
  let person = null;
  let forgiveCat = null;

  function openPerson(p) {
    person = p;
    const bal = balanceOf(p);
    const d = debtText(bal, p.name);
    $("person-avatar").textContent = p.icon || "👤";
    $("person-name").textContent = p.name;
    $("person-status").textContent = d.text;
    $("person-status").className = "person-status " + d.cls;
    $("person-forgive-block").hidden = bal <= 0;
    $("person-forgive-form").hidden = true;
    $("person-forgive").hidden = false;
    showMsg($("person-msg"), "");
    showSheet("person");
  }

  function showForgive() {
    const cats = catsOf("expense");
    forgiveCat = (cats.find((c) => c.name === "Gia đình") || cats[0] || {}).name || null;
    renderChips($("person-forgive-cats"),
      cats.map((c) => ({ id: c.name, label: `${c.icon || ""} ${c.name}`.trim() })),
      forgiveCat, (id) => (forgiveCat = id));
    $("person-forgive-hint").textContent =
      `${fmt(balanceOf(person))} ${person.name} đang nợ sẽ được tính là khoản chi của bạn, nợ về 0.`;
    $("person-forgive").hidden = true;
    $("person-forgive-form").hidden = false;
  }

  async function forgiveDebt() {
    const bal = balanceOf(person);
    if (bal <= 0) return;
    if (!forgiveCat) return showMsg($("person-msg"), "Chọn danh mục.");
    $("person-forgive-ok").disabled = true;
    try {
      const { error } = await db.from("transactions").insert({
        type: "expense", amount: bal, account_id: person.id, to_account_id: null,
        category: forgiveCat, note: `Xoá nợ ${person.name}`, occurred_at: todayISO(),
      });
      if (error) throw error;
      hideSheet("person");
      toast(`Đã xoá nợ ${person.name}`);
      refresh();
    } catch (err) {
      showMsg($("person-msg"), "Lỗi: " + viError(err));
    } finally {
      $("person-forgive-ok").disabled = false;
    }
  }

  /* ===================================================================
     SHEET: TRẢ GÓP
     =================================================================== */
  const inst = { card: null, from: null, cat: null };

  function openInstSheet() {
    $("inst-list-view").hidden = false;
    $("inst-form").hidden = true;
    renderInstList();
    showSheet("inst");
  }

  function renderInstList() {
    const list = $("inst-list");
    list.innerHTML = "";
    if (!installments.length) {
      list.innerHTML = `<p class="empty">Chưa có khoản trả góp nào.</p>`;
      return;
    }
    const sorted = [...installments].sort((a, b) => instStatus(a).done - instStatus(b).done);
    for (const plan of sorted) {
      const s = instStatus(plan);
      const pct = (s.paid / plan.periods) * 100;
      const item = document.createElement("button");
      item.type = "button";
      item.className = "inst-item";
      const sub = s.done
        ? "Đã trả xong ✓"
        : `Kỳ tới ${s.nextK}/${plan.periods} · hạn ${fmtDate(s.nextDue)} · còn ${fmt(s.remaining)}`;
      item.innerHTML =
        `<div class="inst-item-head"><span>${esc(plan.name)}</span><span>${fmt(plan.amount_per_period)}/kỳ</span></div>` +
        `<div class="inst-item-sub">${esc(accLabel(accById(plan.account_id)))} · đã trả ${s.paid}/${plan.periods} kỳ</div>` +
        `<div class="budget-bar-wrap"><div class="budget-bar" style="width:${pct}%"></div></div>` +
        `<div class="inst-item-sub">${esc(sub)}</div>`;
      item.addEventListener("click", () => openInstForm(plan));
      list.appendChild(item);
    }
  }

  function renderInstChips() {
    renderChips($("inst-card"), accItems(creditAccounts()), inst.card, (id) => (inst.card = id));
    renderChips($("inst-from"), accItems(assetAccounts()), inst.from, (id) => (inst.from = id));
    const cats = catsOf("expense");
    if (!cats.some((c) => c.name === inst.cat)) inst.cat = (cats.find((c) => c.name === "Mua sắm") || cats[0] || {}).name || null;
    renderChips($("inst-cat"), cats.map((c) => ({ id: c.name, label: `${c.icon || ""} ${c.name}`.trim() })),
      inst.cat, (id) => (inst.cat = id));
  }

  function autoPerPeriod() {
    const total = readAmount($("inst-total"));
    const n = Number($("inst-periods").value);
    if (total && n > 0 && !$("inst-per").dataset.manual) setAmount($("inst-per"), Math.round(total / n));
  }

  function openInstForm(plan) {
    if (!plan && !creditAccounts().length) {
      toast("Cần có ít nhất một thẻ tín dụng / ví trả sau");
      return openAccForm(null, false, "credit");
    }
    $("inst-id").value = plan ? plan.id : "";
    $("inst-form-title").textContent = plan ? "Sửa trả góp" : "Thêm trả góp";
    $("inst-name").value = plan ? plan.name : "";
    inst.card = plan ? plan.account_id : (creditAccounts()[0] || {}).id || null;
    inst.from = plan ? plan.pay_from_account_id : defaultAsset();
    inst.cat = null;
    setAmount($("inst-total"), plan ? plan.total_amount : 0);
    $("inst-periods").value = plan ? plan.periods : "";
    $("inst-day").value = plan ? plan.due_day : "";
    setAmount($("inst-per"), plan ? plan.amount_per_period : 0);
    delete $("inst-per").dataset.manual;
    const now = new Date();
    const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    $("inst-start").value = plan ? plan.start_month : `${next.getFullYear()}-${pad2(next.getMonth() + 1)}`;
    $("inst-paid-before").value = plan && plan.paid_before ? plan.paid_before : "";
    $("inst-buy-date").value = todayISO();
    $("inst-record-purchase").checked = true;
    delete $("inst-record-purchase").dataset.manual;
    $("inst-purchase-fields").hidden = false;
    $("inst-purchase-block").hidden = !!plan; // chỉ khi tạo mới
    $("inst-delete").hidden = !plan;
    disarm($("inst-delete"));
    showMsg($("inst-msg"), "");
    renderInstChips();
    $("inst-list-view").hidden = true;
    $("inst-form").hidden = false;
    showSheet("inst");
  }

  async function saveInst(e) {
    e.preventDefault();
    const name = $("inst-name").value.trim();
    const total = readAmount($("inst-total"));
    const periods = Number($("inst-periods").value);
    const day = Number($("inst-day").value);
    const per = readAmount($("inst-per"));
    const start = $("inst-start").value;
    const paidBefore = Number($("inst-paid-before").value) || 0;
    const msg = $("inst-msg");
    if (!name) return showMsg(msg, "Nhập tên khoản trả góp.");
    if (!inst.card) return showMsg(msg, "Chọn thẻ / ví trả sau.");
    if (!total) return showMsg(msg, "Nhập tổng tiền.");
    if (!(periods >= 1 && periods <= 120)) return showMsg(msg, "Số kỳ từ 1 đến 120.");
    if (!(day >= 1 && day <= 31)) return showMsg(msg, "Ngày đến hạn từ 1 đến 31.");
    if (!per) return showMsg(msg, "Nhập số tiền mỗi kỳ.");
    if (!start) return showMsg(msg, "Chọn tháng của kỳ đầu tiên.");
    if (paidBefore < 0 || paidBefore > periods)
      return showMsg(msg, `Số kỳ đã trả phải từ 0 đến ${periods}.`);

    const id = $("inst-id").value;
    const row = {
      name, account_id: inst.card, pay_from_account_id: inst.from || null,
      total_amount: total, periods, amount_per_period: per, due_day: day, start_month: start,
      paid_before: paidBefore,
    };
    const recordPurchase = !id && $("inst-record-purchase").checked;
    if (recordPurchase && !inst.cat) return showMsg(msg, "Chọn danh mục cho khoản mua.");

    $("inst-save").disabled = true;
    try {
      if (id) {
        const { error } = await db.from("installments").update(row).eq("id", id);
        if (error) throw error;
      } else {
        const { data, error } = await db.from("installments").insert(row).select("id").single();
        if (error) throw error;
        if (recordPurchase) {
          const r2 = await db.from("transactions").insert({
            type: "expense", amount: total, account_id: inst.card, to_account_id: null,
            category: inst.cat, note: `Mua trả góp: ${name}`,
            occurred_at: $("inst-buy-date").value || todayISO(), installment_id: data.id,
          });
          if (r2.error) throw r2.error;
        }
      }
      toast(id ? "Đã cập nhật trả góp" : "Đã thêm trả góp");
      await refresh();
      openInstSheet();
    } catch (err) {
      showMsg(msg, "Lỗi lưu: " + viError(err));
    } finally {
      $("inst-save").disabled = false;
    }
  }

  async function deleteInst() {
    const id = $("inst-id").value;
    if (!id) return;
    try {
      // giao dịch đã ghi vẫn giữ nguyên (chỉ bỏ liên kết với kế hoạch)
      const { error } = await db.from("installments").delete().eq("id", id);
      if (error) throw error;
      toast("Đã xóa kế hoạch trả góp");
      await refresh();
      openInstSheet();
    } catch (err) {
      showMsg($("inst-msg"), "Lỗi xóa: " + viError(err));
    }
  }

  /* ===================================================================
     SHEET: hiện / ẩn
     =================================================================== */
  const SHEETS = ["tx", "budget", "acc", "cat", "person", "inst", "import", "rules"];
  function showSheet(w) {
    $(`${w}-backdrop`).hidden = false;
    $(`${w}-sheet`).hidden = false;
  }
  function hideSheet(w) {
    $(`${w}-backdrop`).hidden = true;
    $(`${w}-sheet`).hidden = true;
  }
  function closeAllSheets() { SHEETS.forEach(hideSheet); }

  /* ===================================================================
     GẮN SỰ KIỆN
     =================================================================== */
  function bindApp() {
    const goMonth = (delta) => {
      current = delta === 0 ? new Date() : new Date(current.getFullYear(), current.getMonth() + delta, 1);
      refresh();
    };
    $("prev-month").addEventListener("click", () => goMonth(-1));
    $("next-month").addEventListener("click", () => goMonth(1));
    $("today-btn").addEventListener("click", () => goMonth(0));

    document.querySelectorAll(".tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        activeTab = tab.dataset.tab;
        document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("is-active", t === tab));
        $("tab-list").hidden = activeTab !== "list";
        $("tab-charts").hidden = activeTab !== "charts";
        $("tab-budget").hidden = activeTab !== "budget";
        if (activeTab === "charts") renderCharts();
      });
    });

    // định dạng số tiền khi gõ
    ["tx-amount", "budget-amount", "acc-balance", "acc-limit", "inst-total", "inst-per"].forEach((id) => {
      const el = $(id);
      el.addEventListener("input", () => (el.value = groupDigits(onlyDigits(el.value))));
    });

    // giao dịch
    $("fab").addEventListener("click", () => openTxSheet(null));
    $("tx-cancel").addEventListener("click", () => hideSheet("tx"));
    $("tx-backdrop").addEventListener("click", () => hideSheet("tx"));
    $("tx-form").addEventListener("submit", saveTx);
    $("tx-delete").addEventListener("click", (e) =>
      confirmTap(e.currentTarget, "Bấm lần nữa để xóa", deleteTx));
    document.querySelectorAll("#tx-sheet .type-btn").forEach((b) =>
      b.addEventListener("click", () => { tx.type = b.dataset.type; renderTxForm(); }));

    // ngân sách
    $("budget-edit").addEventListener("click", () =>
      openBudgetSheet(budgets.find((b) => b.category === "") || null));
    $("budget-add").addEventListener("click", () => openBudgetSheet(null));
    $("budget-cancel").addEventListener("click", () => hideSheet("budget"));
    $("budget-backdrop").addEventListener("click", () => hideSheet("budget"));
    $("budget-form").addEventListener("submit", saveBudget);
    $("budget-clear").addEventListener("click", (e) =>
      confirmTap(e.currentTarget, "Bấm lần nữa để xóa", clearBudget));

    // tài khoản
    $("acc-manage").addEventListener("click", openAccSheet);
    $("acc-close").addEventListener("click", () => hideSheet("acc"));
    $("acc-backdrop").addEventListener("click", () => hideSheet("acc"));
    $("acc-new").addEventListener("click", () => openAccForm(null));
    $("acc-back").addEventListener("click", () =>
      (acc.onboarding || acc.kind === "receivable" ? hideSheet("acc") : openAccSheet()));
    $("acc-form").addEventListener("submit", saveAcc);
    $("acc-delete").addEventListener("click", (e) => {
      const n = txCount[$("acc-id").value] || 0;
      confirmTap(e.currentTarget, n ? `Xóa cả ${n} giao dịch? Bấm lần nữa` : "Bấm lần nữa để xóa", deleteAcc);
    });
    document.querySelectorAll("#acc-kind-toggle .type-btn").forEach((b) =>
      b.addEventListener("click", () => {
        if (acc.kind !== b.dataset.kind) acc.icon = ACC_ICONS[b.dataset.kind][0]; // 💳 cho thẻ, 🏦 cho tiền
        acc.kind = b.dataset.kind;
        renderAccKind();
      }));

    // danh mục
    $("cat-manage").addEventListener("click", openCatSheet);
    $("cat-close").addEventListener("click", () => hideSheet("cat"));
    $("cat-backdrop").addEventListener("click", () => hideSheet("cat"));
    $("cat-new").addEventListener("click", () => openCatForm(null));
    $("cat-back").addEventListener("click", openCatSheet);
    $("cat-form").addEventListener("submit", saveCat);
    $("cat-delete").addEventListener("click", (e) =>
      confirmTap(e.currentTarget, "Bấm lần nữa để xóa", deleteCat));
    document.querySelectorAll("#cat-type-toggle .type-btn").forEach((b) =>
      b.addEventListener("click", () => { cat.type = b.dataset.type; renderCatList(); }));

    // sổ nợ
    $("debt-new").addEventListener("click", () => openAccForm(null, false, "receivable"));
    $("person-close").addEventListener("click", () => hideSheet("person"));
    $("person-backdrop").addEventListener("click", () => hideSheet("person"));
    $("person-lend").addEventListener("click", () => {
      const p = person;
      hideSheet("person");
      openTxSheet(null, { type: "transfer", from: defaultAsset(), to: p.id,
        context: `Trả hộ / mua hộ ${p.name}: tiền rời tài khoản của bạn, ${p.name} nợ bạn thêm. Không tính là chi.` });
    });
    $("person-repaid").addEventListener("click", () => {
      const p = person;
      const owed = Math.max(0, balanceOf(p));
      hideSheet("person");
      openTxSheet(null, { type: "transfer", from: p.id, to: defaultAsset(), amount: owed,
        context: `${p.name} trả lại tiền` + (owed ? ` · đang nợ ${fmt(owed)} (sửa nếu trả một phần)` : "") + ". Không tính là thu nhập." });
    });
    $("person-forgive").addEventListener("click", showForgive);
    $("person-forgive-ok").addEventListener("click", forgiveDebt);
    $("person-edit").addEventListener("click", () => { const p = person; hideSheet("person"); openAccForm(p); });

    // trả góp
    $("inst-manage").addEventListener("click", openInstSheet);
    $("inst-close").addEventListener("click", () => hideSheet("inst"));
    $("inst-backdrop").addEventListener("click", () => hideSheet("inst"));
    $("inst-new").addEventListener("click", () => openInstForm(null));
    $("inst-back").addEventListener("click", openInstSheet);
    $("inst-form").addEventListener("submit", saveInst);
    $("inst-delete").addEventListener("click", (e) =>
      confirmTap(e.currentTarget, "Bấm lần nữa để xóa", deleteInst));
    $("inst-total").addEventListener("input", autoPerPeriod);
    $("inst-periods").addEventListener("input", autoPerPeriod);
    $("inst-per").addEventListener("input", () => ($("inst-per").dataset.manual = "1"));
    $("inst-record-purchase").addEventListener("change", (e) => {
      e.target.dataset.manual = "1"; // người dùng tự chọn -> đừng tự đổi nữa
      $("inst-purchase-fields").hidden = !e.target.checked;
    });
    // Khai "đã trả N kỳ" nghĩa là mua từ trước -> mặc định KHÔNG tính khoản mua vào chi tiêu tháng này
    $("inst-paid-before").addEventListener("input", () => {
      const box = $("inst-record-purchase");
      if ($("inst-id").value || box.dataset.manual) return;
      if ((Number($("inst-paid-before").value) || 0) > 0 && box.checked) {
        box.checked = false;
        $("inst-purchase-fields").hidden = true;
        showMsg($("inst-msg"), "Khoản này mua từ trước nên app không tính vào chi tiêu tháng này. Muốn tính thì tick lại ô dưới.", true);
      }
    });

    // nhập từ tin nhắn / ảnh
    $("import-fab").addEventListener("click", () => openImport(""));
    $("import-close").addEventListener("click", () => hideSheet("import"));
    $("import-backdrop").addEventListener("click", () => hideSheet("import"));
    $("import-read").addEventListener("click", () => readImport());
    $("import-image").addEventListener("click", () => $("import-file").click());
    $("import-file").addEventListener("change", (e) => {
      const f = e.target.files && e.target.files[0];
      e.target.value = "";
      importImage(f);
    });

    // sao lưu
    $("backup-download").addEventListener("click", (e) => downloadBackup(e.currentTarget));

    // lưu mẫu đọc sai
    $("tx-report").addEventListener("click", (e) => {
      if (!pendingImport) return;
      const corrected = { type: tx.type, amount: readAmount($("tx-amount")), date: $("tx-date").value,
        category: tx.type === "transfer" ? null : tx.cat, note: $("tx-note").value.trim() || null };
      const { parsed } = pendingImport;
      saveSample(pendingImport.raw, parsed && { amount: parsed.amount, type: parsed.type, date: parsed.date,
        source: parsed.source, note: parsed.note, counterparty: parsed.counterparty }, corrected, e.currentTarget);
    });
    $("import-report").addEventListener("click", (e) =>
      saveSample($("import-text").value, null, null, e.currentTarget));

    // quy tắc tự nhận diện
    $("rules-open").addEventListener("click", openRulesSheet);
    $("rules-close").addEventListener("click", () => hideSheet("rules"));
    $("rules-backdrop").addEventListener("click", () => hideSheet("rules"));
    $("rules-new").addEventListener("click", () => openRuleForm(null));
    $("rule-back").addEventListener("click", openRulesSheet);
    $("rules-form").addEventListener("submit", saveRule);
    $("rule-delete").addEventListener("click", (e) =>
      confirmTap(e.currentTarget, "Bấm lần nữa để xóa", deleteRule));
    document.querySelectorAll("#rule-kind-toggle .type-btn").forEach((b) =>
      b.addEventListener("click", () => { rule.kind = b.dataset.kind; showMsg($("rule-msg"), ""); renderRuleKind(); }));

    // phím Esc đóng sheet
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeAllSheets(); });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
