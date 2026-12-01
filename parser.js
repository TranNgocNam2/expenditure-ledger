/* =====================================================================
   Bộ đọc giao dịch từ thông báo / SMS / chữ OCR của ngân hàng & ví VN
   Không phụ thuộc gì — chạy được cả trên trình duyệt và Node (để test).

   parseTransaction(text) -> {
     amount, type ('expense' | 'income' | null), note, date ('YYYY-MM-DD' | null),
     source ('vcb' | 'tpbank' | 'mb' | 'woori' | 'momo' | 'zalopay' | 'shopeepay' | null)
   }
   ===================================================================== */
(function (root) {
  "use strict";

  // bỏ dấu tiếng Việt, chữ thường — để so khớp từ khoá
  function plain(s) {
    return String(s || "")
      .normalize("NFD").replace(/[̀-ͯ]/g, "")
      .replace(/đ/g, "d").replace(/Đ/g, "D")
      .toLowerCase();
  }

  const SOURCES = [
    ["vcb", /vietcombank|\bvcb\b|vcb digibank/],
    ["tpbank", /tpbank|tp bank/],
    ["mb", /mbbank|mb bank|\bmb\b/],
    ["woori", /woori/],
    ["cimb", /\bcimb\b|octo/],
    ["momo", /\bmomo\b/],
    ["zalopay", /zalopay|zalo pay/],
    ["shopeepay", /shopeepay|shopee pay|spaylater/],
  ];

  // Cách viết tên nguồn có thể xuất hiện trong tên tài khoản của bạn
  const SOURCE_ALIASES = {
    vcb: ["vietcombank", "vcb"],
    tpbank: ["tpbank", "tp bank", "tp"],
    mb: ["mbbank", "mb bank", "mb"],
    woori: ["woori"],
    cimb: ["cimb", "octo"],
    momo: ["momo"],
    zalopay: ["zalopay", "zalo"],
    shopeepay: ["shopeepay", "shopee"],
  };

  const CURRENCY = "(?:vnd|vnđ|đ|₫|dong)";
  // số tiền: 30,000 | 30.000 | 1.500.000 | 30000 | 30,000.00
  const NUM = "(\\d{1,3}(?:[.,]\\d{3})+(?:[.,]\\d{1,2})?|\\d{4,}(?:[.,]\\d{1,2})?)";

  function toNumber(s) {
    // phần thập phân 1–2 chữ số ở cuối (VD 30,000.00) -> bỏ; tiền VND không có số lẻ
    const t = String(s).trim().replace(/[.,]\d{1,2}$/, "");
    const n = Number(t.replace(/[.,\s]/g, ""));
    return Number.isFinite(n) ? n : 0;
  }

  // Xoá cụm số dư để không nhầm thành số tiền giao dịch
  function stripBalance(text) {
    return text.replace(
      new RegExp("(?:\\bsd\\b|so du|số dư|balance|so du kha dung|số dư khả dụng)\\s*(?:tk|tai khoan|tài khoản)?\\s*[:=]?\\s*[+-]?\\s*₫?\\s*" + NUM + "\\s*" + CURRENCY + "?", "gi"),
      " ");
  }

  function findAmount(text) {
    const t = stripBalance(text);
    const candidates = [];
    const re = new RegExp("([+-])?\\s*(₫)?\\s*" + NUM + "\\s*(" + CURRENCY + ")?", "gi");
    let m;
    while ((m = re.exec(t))) {
      const before = plain(t.slice(Math.max(0, m.index - 22), m.index));
      const sign = m[1] || null;
      const hasCur = !!(m[2] || m[4]);
      const labeled = /(ps|gd|so tien|amount|giao dich|thanh toan|chuyen|nhan|tien)\s*[:=]?\s*$/.test(before);
      // bỏ qua: số tài khoản (thường dài, không có tiền tệ), năm, giờ
      const value = toNumber(m[3]);
      if (!value) continue;
      if (!hasCur && !sign && !labeled) continue;
      if (/(tk|stk|tai khoan|account|so gd|ma gd|ref|ft)\s*[:#]?\s*$/.test(before) && !hasCur) continue;
      candidates.push({ value, sign, score: (sign ? 4 : 0) + (labeled ? 3 : 0) + (hasCur ? 2 : 0) });
    }
    if (!candidates.length) return null;
    candidates.sort((a, b) => b.score - a.score);
    return candidates[0];
  }

  const EXPENSE_WORDS = /(thanh toan|chuyen tien|chuyen khoan den|da chuyen|rut tien|bi tru|ghi no|debit|payment|paid|mua hang|tru tien)/;
  const INCOME_WORDS = /(nhan tien|da nhan|nhan duoc|duoc cong|ghi co|credit|received|hoan tien|refund|nap tien vao|tien vao|cong tien)/;

  function findType(text, sign) {
    if (sign === "-") return "expense";
    if (sign === "+") return "income";
    const p = plain(text);
    const inc = INCOME_WORDS.test(p);
    const exp = EXPENSE_WORDS.test(p);
    if (inc && !exp) return "income";
    if (exp && !inc) return "expense";
    return null;
  }

  function findNote(text) {
    const m = text.match(/(?:\bND\b|nội dung|noi dung|lời nhắn|loi nhan|nd ck|description|memo)\s*[:\-]?\s*([^|\n]+)/i);
    let note = m ? m[1] : "";
    if (!note) {
      // MoMo / ZaloPay / ShopeePay: "... cho <người nhận>" hoặc "... từ <người gửi>"
      const m2 = text.match(/\b(?:cho|tới|toi|đến|den|từ|tu|tại|tai)\s+([A-ZÀ-Ỹa-zà-ỹ0-9][^|\n.,]{2,60})/);
      note = m2 ? m2[0] : "";
    }
    // cắt phần thừa phía sau nội dung
    note = note.replace(/\s*(?:\bSD\b|số dư|so du|so gd|mã gd|ma gd|ref)\b.*$/i, "");
    return note.replace(/\s+/g, " ").trim().slice(0, 140);
  }

  // Tên người nhận / người gửi viết HOA sau "đến / tới / cho / từ" (VD: "đến NGUYEN VAN NAM")
  function findCounterparty(text) {
    const m = text.match(/(?:đến|den|tới|toi|cho|từ|tu|to|from)\s+([A-ZÀ-Ỹ][A-ZÀ-Ỹ]*(?:\s+[A-ZÀ-Ỹ][A-ZÀ-Ỹ]*){1,5})\b/);
    return m ? m[1].trim() : "";
  }

  function findDate(text) {
    const m = text.match(/\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})\b/);
    if (!m) return null;
    let [, d, mo, y] = m.map(Number);
    if (y < 100) y += 2000;
    if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 2000 || y > 2100) return null;
    return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  }

  function findSource(text) {
    const p = plain(text);
    for (const [key, re] of SOURCES) if (re.test(p)) return key;
    return null;
  }

  function parseTransaction(text) {
    const raw = String(text || "").replace(/ /g, " ").trim();
    const amt = findAmount(raw);
    const counterparty = findCounterparty(raw);
    let note = findNote(raw);
    if (counterparty && !plain(note).includes(plain(counterparty))) {
      note = note ? `${counterparty} · ${note}` : counterparty;
    }
    return {
      amount: amt ? amt.value : null,
      type: findType(raw, amt && amt.sign),
      note: note.slice(0, 140),
      counterparty,
      date: findDate(raw),
      source: findSource(raw),
    };
  }

  // Đoán danh mục theo từ khoá trong nội dung
  const CATEGORY_HINTS = [
    ["Cà phê", /(cafe|ca phe|coffee|highlands|starbucks|phuc long|katinat|cong caphe|tra sua|milk tea|trung nguyen)/],
    ["Ăn uống", /(\bcom\b|\bpho\b|\bbun\b|banh mi|an trua|an sang|an toi|\ban\b|nha hang|quan an|lau|nuong|grabfood|shopeefood|baemin|kfc|lotteria|jollibee|pizza|do an)/],
    ["Xăng xe", /(xang|petrolimex|pvoil|gui xe|parking|\bgrab\b|xanh sm|\bbe\b|gojek|taxi|vetc|epass|thu phi)/],
    ["Mua sắm", /(shopee|lazada|tiki|tiktok shop|winmart|bach hoa|circle k|gs25|7-eleven|ministop|co\.?op|lotte mart|aeon|uniqlo)/],
    ["Hóa đơn", /(tien dien|tien nuoc|\bevn\b|internet|viettel|vnpt|\bfpt\b|mobifone|vinaphone|cuoc|hoa don)/],
    ["Giải trí", /(netflix|spotify|youtube|cgv|lotte cinema|galaxy|game|steam)/],
    ["Sức khỏe", /(nha thuoc|pharmacity|long chau|benh vien|phong kham|thuoc)/],
  ];
  function guessCategory(note, available) {
    const p = plain(note);
    for (const [name, re] of CATEGORY_HINTS) {
      if (re.test(p) && available.includes(name)) return name;
    }
    return null;
  }

  // Rút "mẫu nhận diện" từ nội dung: bỏ mã tham chiếu, số, từ đệm -> tối đa 3 từ đầu
  const FILLER = new Set(["chuyen", "tien", "khoan", "ck", "thanh", "toan", "cong", "nd", "cho", "den", "toi",
    "tu", "tai", "qua", "giao", "dich", "gd", "ib", "mb", "vcb", "ft", "ref", "app", "the", "momo", "zalopay",
    "shopeepay", "nap", "rut", "da", "va", "voi", "bang", "trace", "ma"]);
  function learnKey(note) {
    const words = plain(note)
      .replace(/\S*\d\S*/g, " ")            // mã tham chiếu kiểu MBVCB.123456.xxx
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w && !/\d/.test(w) && !FILLER.has(w) && w.length > 1);
    const key = words.slice(0, 3).join(" ");
    return key.length >= 3 ? key : null;
  }
  // Quy tắc khớp dài nhất thắng
  function matchRule(note, rules) {
    const p = " " + plain(note).replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ") + " ";
    let best = null;
    for (const r of rules) {
      const pat = plain(r.pattern).trim();
      if (pat && p.includes(pat) && (!best || pat.length > plain(best.pattern).length)) best = r;
    }
    return best;
  }

  // Che thông tin nhạy cảm trước khi lưu mẫu:
  //  - số dư (SD / Số dư / Balance) -> ***
  //  - dãy số dài >= 6 chữ số (số TK, mã GD, SĐT) -> giữ 3 số cuối
  //  Số tiền giao dịch (có dấu phân cách) được GIỮ để còn chỉnh bộ đọc.
  function maskSensitive(text) {
    let t = String(text || "");
    t = t.replace(
      new RegExp("((?:\\bsd\\b|so du|số dư|balance)\\s*(?:tk|tài khoản|tai khoan)?\\s*(?:khả dụng|kha dung)?\\s*[:=]?\\s*)[+-]?\\s*₫?\\s*" + NUM + "(\\s*" + CURRENCY + ")?", "gi"),
      "$1***$3");
    t = t.replace(/\d{6,}/g, (m) => "x".repeat(Math.min(m.length - 3, 8)) + m.slice(-3));
    return t;
  }

  const api = { parseTransaction, guessCategory, plain, learnKey, matchRule, maskSensitive, SOURCE_ALIASES };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.TxParser = api;
})(typeof window !== "undefined" ? window : globalThis);
