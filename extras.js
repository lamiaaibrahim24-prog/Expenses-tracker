(function () {
  "use strict";
  var KEY = "expenses_salary_app_v3", XKEY = "expenses_extras_v1";
  function $(i) { return document.getElementById(i); }
  function rd(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } }
  function wr(k, v) { localStorage.setItem(k, JSON.stringify(v)); }
  function today() { var n = new Date(); return n.getFullYear() + "-" + String(n.getMonth() + 1).padStart(2, "0") + "-" + String(n.getDate()).padStart(2, "0"); }
  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function money(n) { return (Number(n) || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function adate(d) { var p = String(d).split("-"); if (p.length === 3) { var x = new Date(+p[0], +p[1] - 1, +p[2]); if (!isNaN(x)) return x.toLocaleDateString("ar-EG", { year: "numeric", month: "2-digit", day: "2-digit" }); } return String(d); }
  function uid() { return Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7); }
  function hash(s) { var h = 2166136261; s = String(s || "").trim(); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); }
  function sum(a) { return a.reduce(function (t, x) { return t + (Number(x.amount) || 0); }, 0); }
  function mainState() { var s = rd(KEY, {}); s.transactions = s.transactions || []; s.seenSmsHashes = s.seenSmsHashes || []; s.backups = s.backups || []; return s; }
  function ex() { var x = rd(XKEY, {}); x.limit = x.limit || 0; x.payments = x.payments || []; return x; }
  function mk(o) { return { id: uid(), type: o.type || "expense", amount: Math.round(o.amount * 100) / 100, category: o.category || "أخرى", paymentMethod: o.paymentMethod || "كاش", cardType: o.cardType || "", bankName: o.bankName || "", note: (o.note || "").trim(), source: o.source || "تسجيل ذاتي", txDate: o.txDate, date: adate(o.txDate) }; }
  function isCash(t) { return t.type === "expense" && t.paymentMethod === "كاش"; }
  function isCredit(t) { return t.type === "expense" && t.paymentMethod === "فيزا" && t.cardType === "كريديت"; }
  function toast(m, err) { var e = $("toast"); if (!e) return; e.textContent = m; e.className = "toast show " + (err ? "err" : "ok"); setTimeout(function () { e.className = "toast"; }, 4500); }
  function done(m) { try { sessionStorage.setItem("xmsg", m); } catch (e) {} location.reload(); }

  function parse(t) {
    var n = String(t).replace(/[٠-٩]/g, function (d) { return d.charCodeAt(0) - 1632; }).replace(/[۰-۹]/g, function (d) { return d.charCodeAt(0) - 1776; });
    var m = n.match(/(?:(?:^|[^A-Za-z])(?:EGP|LE)(?![A-Za-z])|ج\.?\s?م|جنيه)\s*(\d[\d,]*(?:\.\d{1,2})?)|(\d[\d,]*(?:\.\d{1,2})?)\s*(?:EGP|LE|ج\.?\s?م|جنيه)(?![A-Za-z])/i);
    var a = m ? parseFloat((m[1] || m[2]).replace(/,/g, "")) : 0;
    if (!(a > 0)) { var all = n.match(/\d[\d,]*(?:\.\d{1,2})?/g) || []; for (var i = 0; i < all.length; i++) { var c = parseFloat(all[i].replace(/,/g, "")); if (c > 0) { a = c; break; } } }
    if (!(a > 0)) return null;
    var l = n.toLowerCase();
    var insta = /instapay|إنستاباي|انستاباي|انستا باي/.test(l);
    var inc = /إيداع|ايداع|راتب|مرتب|وارد|تم إضافة|استلام|deposit|credited|salary|refund|received/.test(l);
    var card = "", bank = "";
    if (!insta) { if (/ميزة|meeza/.test(l)) card = "ميزة"; else if (/كريديت|credit/.test(l)) card = "كريديت"; else if (/خصم مباشر|debit/.test(l)) card = "خصم مباشر"; }
    if (/بنك مصر|banque misr/.test(l)) bank = "بنك مصر"; else if (/\bcib\b|التجاري الدولي/.test(l)) bank = "CIB"; else if (/الأهلي|الاهلي|nbe/.test(l)) bank = "البنك الأهلي";
    var cat = inc ? "راتب" : (insta ? "تحويل إنستاباي" : "بنك / بطاقة");
    if (!inc) {
      if (/uber|careem|بنزين|مواصلات|أوبر|كريم/.test(l)) cat = "مواصلات";
      else if (/restaurant|cafe|food|مطعم|كافيه|سوبر|ماركت|كارفور|أكل/.test(l)) cat = "أكل وشرب";
      else if (/bill|electric|water|internet|vodafone|orange|etisalat|فاتورة|كهرباء|مياه/.test(l)) cat = "فواتير وخدمات";
      else if (/pharmacy|hospital|clinic|صيدلية|مستشفى|دواء/.test(l)) cat = "صحة";
    }
    return { type: inc ? "income" : "expense", amount: a, category: cat, paymentMethod: insta ? "إنستاباي" : "فيزا", cardType: card, bankName: bank, source: "ملف الاختصار" };
  }

  function doImport(text) {
    var s = mainState(), add = 0, skip = 0, bad = 0;
    String(text).split("###").forEach(function (ch) {
      ch = ch.trim(); if (!ch) return;
      var m = ch.match(/^(\d{4}-\d{2}-\d{2})\s*\|([\s\S]*)$/), d = m ? m[1] : today(), msg = m ? m[2].trim() : ch, h = hash(ch);
      if (s.seenSmsHashes.indexOf(h) > -1) { skip++; return; }
      var p = parse(msg); if (!p) { bad++; return; }
      p.txDate = d; p.note = msg.replace(/\s+/g, " ").slice(0, 95);
      s.transactions.unshift(mk(p)); s.seenSmsHashes.push(h); add++;
    });
    var info = "تمت إضافة " + add + " عملية" + (skip ? "، وتم تخطي " + skip + " مسجلة من قبل" : "") + (bad ? "، و" + bad + " بدون مبلغ" : "") + ".";
    if (!add) { toast(info, true); return; }
    wr(KEY, s); done(info);
  }

  function build() {
    var anchor = $("txList") && $("txList").closest("section");
    if (!anchor) return;
    var t = today();
    anchor.insertAdjacentHTML("beforebegin",
      '<section class="card"><h2>💳 متابعة الكريديت</h2>' +
      '<div class="summary" style="grid-template-columns:repeat(2,1fr)">' +
      '<div class="stat"><div class="label">مشتريات الكريديت</div><div class="value val-expense" id="xCrBuy">0.00</div></div>' +
      '<div class="stat"><div class="label">المسدّد</div><div class="value val-income" id="xCrPaid">0.00</div></div>' +
      '<div class="stat"><div class="label">المستحق للبنك</div><div class="value" id="xCrOwed">0.00</div></div>' +
      '<div class="stat"><div class="label">المتاح من الحد</div><div class="value" id="xCrAvail">—</div></div></div>' +
      '<label for="xLimit">حد الكارت (اختياري)</label><div class="row-actions" style="margin-top:0"><input type="number" step="0.01" min="0" id="xLimit" style="flex:1" /><button type="button" class="btn-secondary" id="xLimitBtn">حفظ الحد</button></div>' +
      '<div class="grid-3" style="margin-top:12px"><div><label for="xCrAmt">مبلغ الشراء</label><input type="number" step="0.01" min="0.01" id="xCrAmt" /></div>' +
      '<div><label for="xCrDate">التاريخ</label><input type="date" id="xCrDate" value="' + t + '" /></div>' +
      '<div><label for="xCrNote">ملاحظة</label><input type="text" id="xCrNote" /></div></div>' +
      '<div class="row-actions"><button type="button" class="btn-expense" id="xCrAdd">إضافة شراء بالكريديت</button></div>' +
      '<div class="grid-2" style="margin-top:12px"><div><label for="xPayAmt">مبلغ السداد للبنك</label><input type="number" step="0.01" min="0.01" id="xPayAmt" /></div>' +
      '<div><label for="xPayDate">تاريخ السداد</label><input type="date" id="xPayDate" value="' + t + '" /></div></div>' +
      '<div class="row-actions"><button type="button" class="btn-income" id="xPayAdd">تسجيل سداد</button></div>' +
      '<div class="hint">السداد لا يُحسب مصروفاً مرة ثانية، لأن الشراء اتحسب وقت الدفع.</div>' +
      '<div class="list" id="xCrList" style="margin-top:12px"></div></section>' +

      '<section class="card"><h2>💵 متابعة الكاش</h2>' +
      '<div class="stat" style="margin-bottom:12px"><div class="label">إجمالي مصروف الكاش</div><div class="value val-expense" id="xCashTotal">0.00</div></div>' +
      '<div class="grid-3"><div><label for="xCashAmt">المبلغ</label><input type="number" step="0.01" min="0.01" id="xCashAmt" /></div>' +
      '<div><label for="xCashDate">التاريخ</label><input type="date" id="xCashDate" value="' + t + '" /></div>' +
      '<div><label for="xCashNote">ملاحظة</label><input type="text" id="xCashNote" /></div></div>' +
      '<div class="row-actions"><button type="button" class="btn-expense" id="xCashAdd">إضافة مصروف كاش</button></div>' +
      '<div class="list" id="xCashList" style="margin-top:12px"></div></section>' +

      '<section class="card"><h2>📥 استيراد عمليات الاختصار</h2>' +
      '<div class="hint" style="margin:0 0 10px">اختار ملف النص اللي الاختصار بيسجل فيه رسائل البنك. العمليات الجديدة بس هتتضاف، واللي سجلتيها بإيدك مش هتتمسح.</div>' +
      '<div class="row-actions" style="margin-top:0"><button type="button" class="btn-accent" id="xImpBtn">استيراد من ملف</button>' +
      '<input type="file" id="xImpFile" accept=".txt,text/plain" class="hidden-field" /></div></section>');

    $("xLimitBtn").onclick = function () { var x = ex(); x.limit = Math.max(0, parseFloat($("xLimit").value) || 0); wr(XKEY, x); render(); toast("تم حفظ حد الكارت."); };
    $("xCrAdd").onclick = function () {
      var a = parseFloat($("xCrAmt").value); if (!(a > 0)) { toast("اكتبي مبلغ صحيح.", true); return; }
      var s = mainState(); s.transactions.unshift(mk({ amount: a, category: "كريديت", paymentMethod: "فيزا", cardType: "كريديت", note: $("xCrNote").value || "شراء بالكريديت", txDate: $("xCrDate").value || today() }));
      wr(KEY, s); done("تمت إضافة شراء الكريديت.");
    };
    $("xPayAdd").onclick = function () {
      var a = parseFloat($("xPayAmt").value); if (!(a > 0)) { toast("اكتبي مبلغ السداد.", true); return; }
      var x = ex(); x.payments.unshift({ id: uid(), amount: Math.round(a * 100) / 100, txDate: $("xPayDate").value || today() });
      wr(XKEY, x); done("تم تسجيل السداد.");
    };
    $("xCashAdd").onclick = function () {
      var a = parseFloat($("xCashAmt").value); if (!(a > 0)) { toast("اكتبي مبلغ صحيح.", true); return; }
      var s = mainState(); s.transactions.unshift(mk({ amount: a, category: "كاش", paymentMethod: "كاش", note: $("xCashNote").value || "مصروف كاش", txDate: $("xCashDate").value || today() }));
      wr(KEY, s); done("تمت إضافة مصروف الكاش.");
    };
    $("xImpBtn").onclick = function () { $("xImpFile").click(); };
    $("xImpFile").onchange = function (e) {
      var f = e.target.files && e.target.files[0]; if (!f) return;
      var r = new FileReader(); r.onload = function () { doImport(r.result); }; r.readAsText(f, "utf-8"); e.target.value = "";
    };
    function del(e) {
      var b = e.target.closest("[data-xdel]"); if (!b) return;
      var p = b.getAttribute("data-xdel").split(":"), id = p[1];
      if (p[0] === "pay") { var x = ex(); x.payments = x.payments.filter(function (q) { return q.id !== id; }); wr(XKEY, x); }
      else { var s = mainState(); s.transactions = s.transactions.filter(function (q) { return q.id !== id; }); wr(KEY, s); }
      done("تم الحذف.");
    }
    $("xCrList").onclick = del; $("xCashList").onclick = del;
  }

  function row(kind, id, title, meta, amt, cls, sign) {
    return '<div class="item"><div><div class="item-title">' + esc(title) + '</div><div class="item-meta">' + esc(meta) + '</div></div>' +
      '<div class="item-right"><span class="' + cls + '">' + sign + money(amt) + '</span><button type="button" class="btn-danger-soft" data-xdel="' + kind + ':' + esc(id) + '">حذف</button></div></div>';
  }

  function render() {
    if (!$("xCrList")) return;
    var s = mainState(), x = ex();
    var cash = s.transactions.filter(isCash), cr = s.transactions.filter(isCredit);
    var buy = sum(cr), paid = sum(x.payments), owed = buy - paid;
    $("xCashTotal").textContent = money(sum(cash));
    $("xCrBuy").textContent = money(buy);
    $("xCrPaid").textContent = money(paid);
    $("xCrOwed").textContent = money(owed);
    $("xCrAvail").textContent = x.limit > 0 ? money(x.limit - owed) : "—";
    if (document.activeElement !== $("xLimit")) $("xLimit").value = x.limit || "";

    var items = cr.map(function (t) { return { k: "buy", t: t, d: t.txDate || "" }; })
      .concat(x.payments.map(function (p) { return { k: "pay", t: p, d: p.txDate || "" }; }))
      .sort(function (a, b) { return a.d < b.d ? 1 : a.d > b.d ? -1 : 0; });
    $("xCrList").innerHTML = items.length ? items.map(function (i) {
      return i.k === "buy"
        ? row("buy", i.t.id, i.t.note || "شراء بالكريديت", i.t.date || adate(i.t.txDate) + " • " + i.t.source, i.t.amount, "amount-expense", "-")
        : row("pay", i.t.id, "سداد للبنك", adate(i.t.txDate), i.t.amount, "amount-income", "+");
    }).join("") : '<div class="empty">لا توجد عمليات كريديت بعد.</div>';

    $("xCashList").innerHTML = cash.length ? cash.map(function (t) {
      return row("cash", t.id, t.note || "مصروف كاش", (t.date || adate(t.txDate)) + " • " + t.source, t.amount, "amount-expense", "-");
    }).join("") : '<div class="empty">لا توجد مصروفات كاش بعد.</div>';
  }

  build();
  render();
  var c = $("txCount");
  if (c && window.MutationObserver) new MutationObserver(render).observe(c, { childList: true, characterData: true, subtree: true });
  try { var m = sessionStorage.getItem("xmsg"); if (m) { sessionStorage.removeItem("xmsg"); toast(m); } } catch (e) {}
})();
