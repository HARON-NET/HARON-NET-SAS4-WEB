// HARON NET PRO WEB — Full Earthlink Portal Engine (admin.earthlink.iq)
const EL_ORIGIN = "https://admin.earthlink.iq";
const EL_PROXY_ENDPOINT = "https://haron-sas4-lic.haronmardin.workers.dev/api/el/proxy";

let elLiveExtra = {
  accountName: "", affiliateId: "", balanceText: "—",
  activeUsers: 0, onlineUsers: 0, offlineUsers: 0,
  recentlyExpired: 0, expiringSoon: 0, expired: 0,
  prepayNeededWeek: 0, didntPay: 0, manuallySuspended: 0, cardsActivatedMonth: 0
};
const elUidByIntId = {};
const elDetailCache = {};
const elExtendTargetByUid = {};
const elPriceByName = {};
let elProfilesCache = [];

function isEarthlinkUrl(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (!s || s.includes("ftth.iq")) return false;
  return s.includes("admin.earthlink.iq") || s.includes("earthlink.iq") || s === "earthlink";
}
function isEarthlinkMode() {
  return (localStorage.getItem("sas4_portal_type") || "sas4") === "earthlink";
}
function elStableId(uid) {
  const clean = String(uid || "").trim();
  const key = clean.toLowerCase();
  let h = 0;
  for (let i = 0; i < key.length; i++) h = ((h << 5) - h + key.charCodeAt(i)) | 0;
  const id = (h & 0x3FFFFFFF) + 100000;
  if (clean) elUidByIntId[id] = clean;
  return id;
}
function elResolveUid(intId, fallback = "") {
  return elUidByIntId[intId] || String(fallback || "").trim();
}
function elCookieKey(user) {
  return "el_ck_" + String(user || gs("sas4_user", "")).trim().toLowerCase();
}
function elGetCookies() {
  return localStorage.getItem("el_active_cookies") || localStorage.getItem(elCookieKey()) || "";
}
function elSaveCookies(ck, user) {
  const c = String(ck || "").trim();
  localStorage.setItem("el_active_cookies", c);
  const k = elCookieKey(user);
  if (k !== "el_ck_") localStorage.setItem(k, c);
}

function elEsc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function elParseHtml(html) {
  return new DOMParser().parseFromString(String(html || ""), "text/html");
}

function elHiddenInputs(doc) {
  const map = {};
  doc.querySelectorAll('input[type="hidden"][name]').forEach((inp) => {
    map[inp.getAttribute("name")] = inp.value || "";
  });
  return map;
}

function elExtractError(doc, rawHtml = "") {
  const sels = [
    '[id*="errorlabel" i]', '[id*="errlbl" i]', '[id*="lblError" i]',
    '[id*="ErrorMsg" i]', '.alert-danger', 'span[style*="color:red" i]', 'span[style*="color: red" i]'
  ];
  for (const s of sels) {
    const els = doc.querySelectorAll(s);
    for (const el of els) {
      if (!el || el.hasAttribute("hidden")) continue;
      const st = el.getAttribute("style") || "";
      if (/visibility\s*:\s*hidden|display\s*:\s*none/i.test(st)) continue;
      const t = (el.textContent || "").trim();
      if (t && t !== "*" && !/success/i.test(t)) return t;
    }
  }
  const m = String(rawHtml || "").match(/radalert\s*\(\s*['"]([^'"]{3,220})['"]/i);
  if (m && !/success/i.test(m[1])) return m[1].trim();
  return "";
}

function elParseExpiry(raw) {
  const clean = String(raw || "").trim();
  if (!clean || clean === "-" || clean === "—") return { iso: "—", days: 0 };
  const m = clean.match(/(\d{1,4})[/-](\d{1,2})[/-](\d{2,4})/);
  if (!m) return { iso: clean, days: 0 };
  let y, mo, d;
  const a = Number(m[1]), b = Number(m[2]), c = Number(m[3]);
  if (m[1].length === 4) { y = a; mo = b; d = c; }
  else {
    y = c < 100 ? 2000 + c : c;
    if (a > 12) { d = a; mo = b; }
    else if (b > 12) { mo = a; d = b; }
    else { d = a; mo = b; }
  }
  const iso = `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const dt = Date.UTC(y, mo - 1, d);
  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((dt - todayUtc) / 86400000);
  return { iso, days };
}

function elParseDurationSec(raw) {
  const s = String(raw || "");
  const hms = s.match(/(\d+):(\d+):(\d+)/);
  if (hms) return Number(hms[1]) * 3600 + Number(hms[2]) * 60 + Number(hms[3]);
  const d = Number((s.match(/(\d+)\s*d/i) || [])[1] || 0);
  const h = Number((s.match(/(\d+)\s*h/i) || [])[1] || 0);
  const m = Number((s.match(/(\d+)\s*m/i) || [])[1] || 0);
  return d * 86400 + h * 3600 + m * 60;
}

async function elProxyCall(urlOrPath, { method = "GET", formFields = null, jsonBody = null, referer = "", cookiesOverride = null } = {}) {
  if (typeof window.haronAssertLicenseForApi === "function" && !(await window.haronAssertLicenseForApi())) {
    throw new Error("انتهى اشتراك التطبيق — جدّد الاشتراك للمتابعة");
  }
  const res = await fetch(EL_PROXY_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      url: urlOrPath,
      method,
      cookies: cookiesOverride !== null ? cookiesOverride : elGetCookies(),
      formFields,
      jsonBody,
      referer
    })
  });
  const data = await res.json().catch(() => ({ ok: false, error: "استجابة غير صالحة من الخادم" }));
  if (!data || !data.ok) throw new Error((data && data.error) || "فشل الاتصال ببوابة إيرثلنك");
  if (data.cookies) elSaveCookies(data.cookies);
  return data;
}

function elIsLoginPage(resp) {
  const u = String((resp && resp.finalUrl) || "").toLowerCase();
  const isMainLogin = /\/login\.aspx/i.test(u) && !u.includes("cardrequestlogin.aspx");
  return isMainLogin || /Login1\$UserName/i.test((resp && resp.body) || "");
}

async function elAuthedCall(urlOrPath, opts = {}, retry = true) {
  const r = await elProxyCall(urlOrPath, opts);
  if ((elIsLoginPage(r) || r.status === 401 || r.status === 403) && retry) {
    const u = (gs("sas4_user", "") || "").trim();
    const p = gs("sas4_pass", "") || "";
    if (u && p) {
      const lg = await elLogin(EL_ORIGIN, u, p, true);
      if (lg.ok) return elProxyCall(urlOrPath, opts);
    }
  }
  return r;
}

// ==================== 1. تسجيل الدخول ====================
async function elLogin(loginUrl, user, pass, silent = false) {
  const cleanUser = String(user || "").trim();
  if (!cleanUser || !pass) {
    return { ok: false, msg: "أدخل اسم الدخول وكلمة المرور لبوابة إيرثلنك" };
  }
  try {
    const r0 = await elProxyCall("/Login.aspx?returnUrl=~/Home.aspx", { cookiesOverride: "" });
    const doc0 = elParseHtml(r0.body);
    const form = elHiddenInputs(doc0);
    form["Login1$UserName"] = cleanUser;
    form["Login1$Password"] = pass;
    form["Login1$RememberMe"] = "on";
    form["Login1$LoginButton"] = "Login";

    const r1 = await elProxyCall(r0.finalUrl, {
      method: "POST",
      formFields: form,
      referer: r0.finalUrl,
      cookiesOverride: r0.cookies || ""
    });
    if (elIsLoginPage(r1)) {
      const err = elExtractError(elParseHtml(r1.body), r1.body);
      return { ok: false, msg: err || "اسم الدخول أو كلمة المرور غير صحيحة" };
    }
    elSaveCookies(r1.cookies, cleanUser);
    localStorage.setItem("sas4_portal_type", "earthlink");
    ss("sas4_token", "el_session_" + Date.now());
    ss("sas4_login_url", EL_ORIGIN);
    ss("sas4_api_base", EL_ORIGIN);
    ss("sas4_user", cleanUser);
    ss("sas4_pass", pass);
    if (typeof upsertSavedPage === "function") upsertSavedPage(EL_ORIGIN, EL_ORIGIN, cleanUser, pass, "earthlink");
    if (typeof Sas4License !== "undefined" && typeof Sas4License.reportPortalLogin === "function") {
      Sas4License.reportPortalLogin(EL_ORIGIN, cleanUser).then(pr => {
        if (pr && pr.revoked && typeof openLicenseModal === "function") {
          if (typeof setLicFeedback === "function") setLicFeedback(pr.message, "#FCA5A5");
          openLicenseModal(false);
        }
      });
    }
    if (typeof updateElBrandChrome === "function") updateElBrandChrome();
    return { ok: true, msg: "تم تسجيل الدخول إلى بوابة إيرثلنك بنجاح" };
  } catch (e) {
    return { ok: false, msg: e.message || "تعذر الاتصال ببوابة إيرثلنك" };
  }
}

// ==================== 2. لوحة المعلومات وشريط إيرثلنك ====================
function updateElBrandChrome() {
  const isEl = isEarthlinkMode();
  const titleEl = document.querySelector(".brand-title");
  if (titleEl && isEl) titleEl.textContent = "HARON NET · EARTHLINK";
  const ftthCh = document.getElementById("ftthDashChrome");
  const elCh = document.getElementById("elDashChrome");
  if (isEl && ftthCh) ftthCh.style.display = "none";
  if (elCh) {
    elCh.style.display = isEl ? "block" : "none";
    if (isEl) renderElDashChrome();
  }
}

function renderElDashChrome() {
  const box = document.getElementById("elDashChrome");
  if (!box || !isEarthlinkMode()) return;
  const ex = elLiveExtra;
  box.innerHTML = `
    <div class="el-hero-card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px">
        <b style="font-size:14px;color:var(--m-text)">بوابة إيرثلنك · ${elEsc(ex.accountName || gs("sas4_user", ""))}</b>
        <span class="mgr-pill green" dir="ltr">${elEsc(ex.balanceText || "—")}</span>
      </div>
      <div style="font-size:11.5px;color:var(--m-muted);font-variant-numeric:tabular-nums">
        قارب للانتهاء: <b>${ex.expiringSoon}</b> · غير مسدد: <b>${ex.didntPay}</b> · موقوف: <b>${ex.manuallySuspended}</b> · كارتات الشهر: <b>${ex.cardsActivatedMonth}</b>
      </div>
    </div>
    <div class="el-pills-row">
      <button type="button" class="el-act-pill" style="color:var(--m-green)" onclick="elOpenCreateUserModal()">＋ مشترك جديد</button>
      <button type="button" class="el-act-pill" style="color:var(--m-sky)" onclick="elOpenCreateTestModal()">مشترك تجريبي</button>
      <button type="button" class="el-act-pill" style="color:var(--m-green)" onclick="elOpenOnlineUsersModal()">المتصلين الآن</button>
      <button type="button" class="el-act-pill" style="color:var(--m-amber)" onclick="elOpenAnnouncementsModal()">الإعلانات</button>
      <button type="button" class="el-act-pill" style="color:var(--m-green)" onclick="elOpenCardPricesModal()">أسعار الكارتات</button>
      <button type="button" class="el-act-pill" style="color:var(--m-sky)" onclick="elOpenTicketsModal()">التذاكر والدعم</button>
      <button type="button" class="el-act-pill" style="color:var(--m-sky)" onclick="elOpenPaymentsModal('')">الدفعات</button>
      <button type="button" class="el-act-pill" style="color:var(--m-sky)" onclick="elOpenPrepaidCardsModal()">فحص الكارتات</button>
      <button type="button" class="el-act-pill" style="color:var(--m-amber)" onclick="elOpenLinkStatusModal()">فحص اللنك</button>
      <button type="button" class="el-act-pill" style="color:var(--m-amber)" onclick="elOpenDepositPassModal()">كلمة مرور الإيداع</button>
      <button type="button" class="el-act-pill" style="color:var(--m-green)" onclick="typeof openWebWhatsAppQueueModal==='function'&&openWebWhatsAppQueueModal('expiring')">تنبيهات واتساب</button>
    </div>`;
}

async function elLoadMetrics() {
  try {
    const r = await elAuthedCall("/Home.aspx");
    if (elIsLoginPage(r)) return;
    const doc = elParseHtml(r.body);
    const getSpan = (suf) => (doc.querySelector(`[id$="${suf}"]`)?.textContent || "").trim();
    const readCount = (part) => {
      for (const a of doc.querySelectorAll("a[href]")) {
        if ((a.getAttribute("href") || "").includes(part)) {
          const n = parseInt(a.textContent.replace(/,/g, "").trim(), 10);
          if (!Number.isNaN(n)) return n;
        }
      }
      return 0;
    };
    const subM = r.body.match(/sub=(\d+)/i);
    elLiveExtra = {
      accountName: getSpan("LoginNameLabel") || gs("sas4_user", ""),
      affiliateId: subM ? subM[1] : "",
      balanceText: getSpan("balanacelabel") || "0 IQD",
      activeUsers: readCount("userst=1&"),
      onlineUsers: readCount("userst=3&"),
      offlineUsers: readCount("userst=4&"),
      recentlyExpired: readCount("userst=6&t=5"),
      expiringSoon: readCount("userst=5&t2=2"),
      expired: readCount("userst=6&t=7"),
      prepayNeededWeek: readCount("PrePaidNeeded.aspx?d=7"),
      didntPay: readCount("userst=8&t3=2"),
      manuallySuspended: readCount("userst=11&"),
      cardsActivatedMonth: readCount("IncentivePrograms.aspx")
    };
    const total = Math.max(elLiveExtra.activeUsers + elLiveExtra.expired + elLiveExtra.manuallySuspended, elLiveExtra.onlineUsers + elLiveExtra.offlineUsers, (window.allSubs || []).length);
    const set = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
    set("mBalance", elLiveExtra.balanceText);
    const ptsWrap = document.getElementById("mPointsWrap");
    if (ptsWrap) ptsWrap.innerHTML = `كارتات الشهر: <b id="mPoints">${Number(elLiveExtra.cardsActivatedMonth || 0)}</b>`;
    set("mTotal", total);
    set("mOnline", elLiveExtra.onlineUsers);
    set("mOffline", elLiveExtra.offlineUsers);
    set("mActive", elLiveExtra.activeUsers);
    set("mExpired", elLiveExtra.expired);
    set("mExpiring", elLiveExtra.expiringSoon);
    updateElBrandChrome();
  } catch (e) {
    console.warn("EL metrics error:", e);
  }
}

// ==================== 3. المتصلين الآن + جدول المشتركين ====================
async function elFetchOnlineDetailed(query = "") {
  let r = await elAuthedCall("/OnlineUsers.aspx");
  if (elIsLoginPage(r)) throw new Error("انتهت جلسة إيرثلنك");
  if (query.trim()) {
    const doc0 = elParseHtml(r.body);
    const form = elHiddenInputs(doc0);
    form["ctl00$ctl00$MainContentPlaceHolder$MainContentPlaceHolder$LookupTextBox"] = query.trim();
    form["ctl00$ctl00$MainContentPlaceHolder$MainContentPlaceHolder$Button1"] = "Search";
    r = await elAuthedCall(r.finalUrl, { method: "POST", formFields: form, referer: r.finalUrl });
  }
  const doc = elParseHtml(r.body);
  const out = [];
  doc.querySelectorAll("tr.rgRow, tr.rgAltRow").forEach((tr) => {
    const cols = Array.from(tr.querySelectorAll("td")).map((td) => td.textContent.trim());
    if (cols.length < 7) return;
    const uid = cols[0];
    if (!uid || /no users found/i.test(uid)) return;
    out.push({
      uid, status: cols[1] || "", onlineTime: cols[2] || "", onlineSince: cols[3] || "",
      mac: cols[4] || "", expiration: cols[5] || "", ip: cols[6] || "",
      loginFrom: cols[7] || "", affiliate: cols[8] || ""
    });
  });
  return out;
}

async function elFetchOnlineMap() {
  const map = {};
  try {
    const list = await elFetchOnlineDetailed();
    list.forEach((it) => {
      const id = elStableId(it.uid);
      map[id] = { ip: it.ip, mac: it.mac, nas: it.loginFrom, uptime: elParseDurationSec(it.onlineTime), dn: 0, up: 0 };
    });
  } catch (_) {}
  return map;
}

async function elLoadSubs(silent = false) {
  const listEl = document.getElementById("subsList");
  if (!silent && listEl && !(window.allSubs && window.allSubs.length)) {
    listEl.innerHTML = typeof window.haronSkeletonHtml === "function" ? window.haronSkeletonHtml(4) : `<div class="card" style="text-align:center;color:var(--m-muted);padding:24px">جاري جلب المشتركين...</div>`;
  }
  try {
    const onMap = await elFetchOnlineMap();
    let r = await elAuthedCall("/UserManagement.aspx?ps=1_200");
    if (elIsLoginPage(r)) {
      if (listEl) listEl.innerHTML = `<div class="card" style="text-align:center;color:var(--m-red);padding:20px">انتهت جلسة إيرثلنك — أعد تسجيل الدخول</div>`;
      return;
    }
    let doc = elParseHtml(r.body);
    let rows = doc.querySelectorAll("tr.rgRow, tr.rgAltRow");
    if (!rows.length) {
      r = await elAuthedCall("/UserManagement.aspx");
      doc = elParseHtml(r.body);
      rows = doc.querySelectorAll("tr.rgRow, tr.rgAltRow");
    }

    const subs = [];
    rows.forEach((tr) => {
      const uidEl = tr.querySelector("a.userIdLink");
      const uid = uidEl ? uidEl.textContent.trim() : "";
      if (!uid) return;
      const id = elStableId(uid);

      const extEl = tr.querySelector('[name*="ExtendBtn"]');
      if (extEl) elExtendTargetByUid[uid.toLowerCase()] = extEl.getAttribute("name");

      const statusTitle = (tr.querySelector('#accountstatusicon')?.getAttribute("title") || "").trim();
      const disp = (tr.querySelector('[id$="_displayname"]')?.textContent || "").trim();
      const fname = (tr.querySelector('[id$="_firstname"]')?.textContent || "").trim();
      const fullName = disp || fname || uid;
      const affiliate = (tr.querySelector(".affiliatelabel")?.textContent || "").trim();
      const expRaw = (tr.querySelector("td.expirationDate")?.textContent || "").trim();
      const { iso, days } = elParseExpiry(expRaw);
      const accName = (tr.querySelector("#AccountNamelabel")?.textContent || "").trim() || "Earthlink";
      const paySt = (tr.querySelector("#paymentstatuslabel")?.textContent || "").trim();

      const sess = onMap[id] || null;
      const isActive = !(/expired|suspend|inactive/i.test(statusTitle) || (iso !== "—" && days < 0));
      const det = elDetailCache[uid.toLowerCase()];
      const loan = (window.HaronDebtEngine && typeof window.HaronDebtEngine.resolveEffectiveDebt === "function")
        ? window.HaronDebtEngine.resolveEffectiveDebt(id, 0) : 0;

      subs.push({
        id,
        username: uid,
        fullName,
        initial: (fullName || uid).trim().charAt(0).toUpperCase() || "E",
        profile: accName,
        expiration: iso,
        days,
        isOnline: !!sess,
        isActive,
        balance: paySt || "—",
        traffic: 0,
        rad: sess ? id : 0,
        ip: (sess && sess.ip) || (det && det.ip) || "",
        mac: (sess && sess.mac) || (det && det.mac) || "",
        nas: (sess && sess.nas) || affiliate,
        uptime: sess ? sess.uptime : 0,
        dn: 0, up: 0,
        loan,
        phone: (det && det.phone && det.phone !== "—") ? det.phone : "",
        address: (det && det.notes) || ""
      });
    });

    window.allSubs = subs;
    if (window.HaronDebtEngine && typeof window.HaronDebtEngine.updateDebtBannerFromSubs === "function") {
      window.HaronDebtEngine.updateDebtBannerFromSubs(subs);
    }
    const set = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
    set("mTotal", subs.length);
    set("mOnline", subs.filter((x) => x.isOnline).length);
    set("mOffline", subs.filter((x) => x.isActive && !x.isOnline).length);
    set("mActive", subs.filter((x) => x.isActive).length);
    set("mExpired", subs.filter((x) => !x.isActive).length);
    set("mExpiring", subs.filter((x) => x.isActive && x.days >= 0 && x.days <= 5).length);
    if (subs.length > 0 && typeof Sas4License !== "undefined" && typeof Sas4License.claimReferralIfEligible === "function") {
      Sas4License.claimReferralIfEligible(EL_ORIGIN, gs("sas4_user"), subs.length);
    }

    if (typeof currentFilter !== "undefined" && currentFilter === "online" && subs.length > 0 && subs.every((x) => !x.isOnline)) {
      if (typeof setFilter === "function") setFilter("all");
      else if (typeof renderList === "function") renderList();
    } else if (typeof renderList === "function") {
      renderList();
    }
    updateElBrandChrome();
  } catch (e) {
    if (listEl) listEl.innerHTML = `<div class="card" style="text-align:center;color:var(--m-red);padding:20px">${elEsc(e.message)}</div>`;
  }
}

// ==================== 4. أدوات مساعدة للنافذة الأصلية ====================
function elOpenSheet(title, sub, bodyHtml) {
  const m = document.getElementById("ftthModal");
  const t = document.getElementById("ftthModalTitle");
  const s = document.getElementById("ftthModalSub");
  const b = document.getElementById("ftthModalBody");
  if (!m || !b) return;
  if (t) t.textContent = title;
  if (s) {
    s.textContent = sub || "";
    s.style.display = sub ? "block" : "none";
  }
  b.innerHTML = bodyHtml;
  m.style.display = "flex";
}

function elToast(msg) {
  let el = document.getElementById("elToastBar");
  if (!el) {
    el = document.createElement("div");
    el.id = "elToastBar";
    el.style.cssText = "position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:var(--m-card);color:var(--m-text);border:1px solid var(--m-sky);padding:10px 18px;border-radius:14px;font-size:13px;font-weight:700;z-index:999;max-width:90vw;text-align:center;transition:opacity .2s;box-shadow:0 8px 24px rgba(0,0,0,.4)";
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.style.opacity = "1";
  clearTimeout(el._t);
  el._t = setTimeout(() => { el.style.opacity = "0"; }, 3000);
}

async function elEnsureProfiles() {
  if (elProfilesCache.length) return elProfilesCache;
  const r = await elAuthedCall("/Users/AddUser.aspx");
  const doc = elParseHtml(r.body);
  const sel = doc.querySelector('select[name*="AccountTypesList"]');
  const list = [];
  if (sel) {
    sel.querySelectorAll("option").forEach((op) => {
      const id = parseInt(op.value, 10);
      if (!Number.isNaN(id) && id > 0) list.push({ id, name: op.textContent.trim() });
    });
  }
  elProfilesCache = list;
  return list;
}

// ==================== 5. تفاصيل المشترك (بستايل HARON NET MANAGER الزجاجي) ====================
async function elFetchUserDetail(uid) {
  const r = await elAuthedCall("/Users/UserEdit.aspx?uid=" + encodeURIComponent(uid));
  if (elIsLoginPage(r)) throw new Error("انتهت جلسة إيرثلنك");
  const doc = elParseHtml(r.body);
  const span = (s) => (doc.querySelector(`[id$="${s}"]`)?.textContent || "").trim();
  const inp = (s) => (doc.querySelector(`input[name*="${s}" i]`)?.value || "").trim();
  const chk = doc.querySelector('input[name*="UserActiveManageCheckBox" i]');
  const det = {
    uid,
    fullName: span("Fullname") || inp("ArabicName") || uid,
    arabicName: inp("ArabicName"),
    phone: span("MobilePhone") || "—",
    mac: inp("MacTextBox") || (span("usermac") === "-" ? "" : span("usermac")),
    ip: span("userip") === "-" ? "" : span("userip"),
    routerIp: inp("RouterIp"),
    notes: inp("UserNotes"),
    affiliate: span("AffiliateLabel"),
    isActive: chk ? chk.checked : true,
    createdAt: span("UserCreationDateLabel") || "—",
    lastModified: span("LastModifiedLabel") || "—",
    expiration: span("ExpirationDateLabel") || "—",
    lastPayment: span("lastpayment") || "—"
  };
  elDetailCache[uid.toLowerCase()] = det;
  return det;
}

let _elDetActiveState = null;

window.__haronRenderElDetail = function () {
  const st = _elDetActiveState;
  const box = document.getElementById("detTabBody");
  if (!st || !box) return;
  const s = (window.allSubs || []).find((x) => Number(x.id) === Number(st.intId)) || st.s;
  const uid = st.uid;
  const det = st.det || null;

  const tone = !s.isActive ? "red" : (Number(s.days) <= 5 ? "amber" : (s.isOnline ? "green" : "red"));
  const stTxt = s.isOnline ? "● متصل الآن" : (s.isActive ? "● غير متصل" : "● منتهي");
  const stCls = s.isOnline ? "green" : "red";
  const daysNum = s.isActive ? Math.max(0, Number(s.days || 0)) : 0;
  const daysPct = s.isActive ? Math.max(6, Math.min(100, Math.round((daysNum / 30) * 100))) : 0;

  const rawPh = (det && det.phone && det.phone !== "—" && det.phone !== "null") ? det.phone : "";
  if (rawPh && !s.phone) s.phone = rawPh;
  const effPh = (typeof window.getEffectiveWebPhone === "function") ? window.getEffectiveWebPhone(s) : (s.phone || rawPh || "");
  const hasPh = String(effPh).replace(/\D/g, "").length >= 7;

  const debtVal = Math.round(
    (window.HaronDebtEngine && typeof window.HaronDebtEngine.resolveEffectiveDebt === "function")
      ? window.HaronDebtEngine.resolveEffectiveDebt(st.intId, Number(s.loan || 0))
      : Number(s.loan || 0)
  );
  const ipVal = (det && det.ip && det.ip !== "—") ? det.ip : (s.ip || "");
  const macVal = (det && det.mac && det.mac !== "—") ? det.mac : (s.mac || "");
  if (ipVal) s.ip = ipVal;
  if (macVal) s.mac = macVal;

  const linkedSec = (typeof getSubscriberSector === "function") ? getSubscriberSector(uid) : "";
  const fmtSpd = (v) => (typeof fmtSpeedVal === "function") ? fmtSpeedVal(v) : (Number(v || 0).toFixed(2) + " Mbps");
  const fmtUp = (v) => (typeof fmtSessionHMS === "function") ? fmtSessionHMS(v) : "—";
  const fmtTrf = (v) => (typeof fmtBytes === "function") ? fmtBytes(v) : "0 B";
  const detIsActive = det ? !!det.isActive : !!s.isActive;

  box.innerHTML = `
    <!-- 1. بطاقة البطل الكاملة (إيرثلنك 1:1) -->
    <div class="card m3-det-hero">
      <div class="m3-det-hero-top">
        <div style="display:flex;align-items:center;gap:11px;min-width:0">
          <div class="m3-sub-av-wrap">
            <div class="mgr-avatar ${tone}" style="width:48px;height:48px;font-size:18px">${elEsc((s.fullName || uid).charAt(0).toUpperCase())}</div>
            <span class="m3-sub-dot ${tone}"></span>
          </div>
          <div style="min-width:0">
            <div style="font-size:17px;font-weight:800;color:var(--m-text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${elEsc(s.fullName || uid)}</div>
            <div style="font-size:12px;color:var(--m-muted);margin-top:2px;cursor:pointer" dir="ltr" onclick="copyField('${elEsc(uid)}', this)">${elEsc(uid)}</div>
          </div>
        </div>
        <span class="mgr-pill ${stCls}">${stTxt}</span>
      </div>

      <div class="m3-det-cycle">
        <div class="m3-det-cycle-row">
          <div>
            <b class="m3-st-val ${tone}" style="font-size:28px;display:inline">${daysNum}</b>
            <span style="font-size:12px;color:var(--m-muted);font-weight:700;margin-right:4px">${s.isActive ? "يوم متبقي" : "منتهي"}</span>
          </div>
          <div style="text-align:left">
            <div style="font-size:10.5px;color:var(--m-muted)">تاريخ الانتهاء</div>
            <b style="font-size:12.5px;color:var(--m-text)" dir="ltr">${elEsc(String(s.expiration || "—").slice(0, 16))}</b>
          </div>
        </div>
        <div class="m3-days-track" style="height:6px;margin:8px 0 0"><div class="m3-days-fill ${tone}" style="width:${daysPct}%"></div></div>
      </div>

      <div class="m3-det-comm">
        <div style="min-width:0;flex:1">
          <div style="font-size:10px;color:var(--m-muted);font-weight:700">هاتف المشترك</div>
          <div style="font-size:13.5px;font-weight:800;color:${hasPh ? "var(--m-text)" : "var(--m-muted)"}" dir="ltr">${hasPh ? elEsc(effPh) : "لا يوجد رقم هاتف مسجّل"}</div>
        </div>
        <div style="display:flex;gap:5px;flex-shrink:0">
          ${hasPh ? `<button type="button" class="m3-tonal-pill wa" onclick="openWebWhatsAppMenu(${st.intId})">واتساب</button>
          <a class="m3-tonal-pill call" href="tel:${elEsc(effPh)}">اتصال</a>
          <button type="button" class="m3-tonal-pill neutral" onclick="openWebPhoneModal(${st.intId})">تعديل</button>`
          : `<button type="button" class="m3-tonal-pill primary" onclick="openWebPhoneModal(${st.intId})">+ إضافة رقم هاتف</button>`}
        </div>
      </div>

      <button type="button" class="hdet-cta-main" onclick="elOpenRefillModal(${st.intId})">تفعيل / تجديد الاشتراك</button>
      <div class="hdet-sub-row">
        <button type="button" class="hdet-sub-btn blue" onclick="elOpenChangeAccountModal('${elEsc(uid)}')">تغيير الباقة</button>
        <button type="button" class="hdet-sub-btn amber" onclick="elDoExtend(${st.intId})">تمديد مؤقت (Test)</button>
      </div>
    </div>

    <!-- 2. شبكة Bento 2×2 تونالية تفاعلية -->
    <div class="m3-det-kpi-grid">
      <div class="m3-det-kpi blue">
        <span>الاستهلاك اليومي</span>
        <b id="detLiveTraffic" dir="ltr">${fmtTrf(s.traffic)}</b>
        <small style="font-size:10.5px;opacity:.7;margin-top:2px;display:block">إيرثلنك</small>
      </div>
      <div class="m3-det-kpi plum" style="cursor:pointer" onclick="elOpenChangeAccountModal('${elEsc(uid)}')">
        <span>الباقة الحالية</span>
        <b dir="ltr">${elEsc(s.profile || "—")}</b>
        <small style="font-size:10.5px;opacity:.75;margin-top:2px;display:block">اضغط للتغيير ‹</small>
      </div>
      <div class="m3-det-kpi slate" style="cursor:pointer" onclick="elOpenPaymentsModal('${elEsc(uid)}')">
        <span>آخر دفعة</span>
        <b dir="ltr" style="font-size:13px">${elEsc((det && det.lastPayment) || "—")}</b>
        <small style="font-size:10.5px;opacity:.75;margin-top:2px;display:block">سجل الفواتير ‹</small>
      </div>
      <div class="m3-det-kpi ${debtVal > 0 ? "amber" : "teal"}" style="cursor:pointer" onclick="window.__haronDebtModal && window.__haronDebtModal(${st.intId})">
        <span>الدين المسجل</span>
        <b dir="ltr">${debtVal.toLocaleString("en-US")} IQD</b>
        <small style="font-size:10.5px;opacity:.85;margin-top:2px;display:block">إضافة / تسديد ‹</small>
      </div>
    </div>

    <!-- 3. الشبكة والجلسة الحية -->
    <div class="card m3-det-card">
      <div class="hdet-sec-head">
        <div class="m3-det-sec-title">الشبكة والجلسة الحية</div>
        <span class="mgr-pill ${stCls}" style="font-size:11px;padding:3px 10px">${s.isOnline ? "● متصل" : "● غير متصل"}</span>
      </div>
      <div class="m3-det-ip-box" onclick="copyField('${elEsc(ipVal)}', this)">
        <span>عنوان الآيبي (IP · اضغط للنسخ)</span>
        <b id="detLiveIpVal" dir="ltr">${elEsc(ipVal || "—")}</b>
      </div>
      <div class="m3-det-speed-row">
        <div class="m3-det-spd dl"><span>⬇ التحميل الآن</span><b id="detLiveDn" dir="ltr">${fmtSpd(s.dn)}</b></div>
        <div class="m3-det-spd ul"><span>⬆ الرفع الآن</span><b id="detLiveUp" dir="ltr">${fmtSpd(s.up)}</b></div>
      </div>
      <div class="hdet-mini-grid2">
        <div class="hdet-mini-tile"><span>مدة الجلسة</span><b id="detLiveUptime" dir="ltr">${fmtUp(s.uptime)}</b></div>
        <div class="hdet-mini-tile"><span>Router IP</span><b dir="ltr" style="cursor:pointer" onclick="copyField('${elEsc((det && det.routerIp) || "")}', this)">${elEsc((det && det.routerIp) || "—")}</b></div>
      </div>
      <div class="kv-row" style="border:none;padding-bottom:0"><span>Caller-ID / MAC</span><b id="detLiveMacVal" dir="ltr" style="cursor:pointer" onclick="copyField('${elEsc(macVal)}', this)">${elEsc(macVal || "—")}</b></div>
    </div>

    <!-- 4. بيانات الحساب وإجراءات إيرثلنك -->
    <div class="card m3-det-card">
      <div class="hdet-sec-head">
        <div class="m3-det-sec-title">بيانات الحساب · إيرثلنك</div>
        ${st.loading ? `<span style="font-size:11px;color:#38BDF8;font-weight:700">↻ جاري التحديث...</span>` : ""}
      </div>
      ${st.error ? `<div style="font-size:12px;color:var(--m-red);margin-bottom:8px">${elEsc(st.error)}</div>` : ""}

      <div class="hdet-inline-tile" style="display:flex;align-items:center;gap:8px;margin-bottom:10px;cursor:pointer" onclick="openWebSectorPickerModal && openWebSectorPickerModal(${st.intId})">
        <div style="flex:1;min-width:0">
          <div style="font-size:11px;font-weight:700;color:var(--m-muted);margin-bottom:2px">السكتر / AP المتصل</div>
          <div style="font-size:14px;font-weight:800;color:${linkedSec ? "var(--m-text)" : "var(--m-muted)"};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${linkedSec ? elEsc(linkedSec) : "غير محدد · اضغط لاختيار السكتر"}</div>
        </div>
        <span class="m3-tonal-pill ${linkedSec ? "call" : "primary"}" style="flex-shrink:0">${linkedSec ? "تغيير" : "اختيار"}</span>
      </div>

      <div class="kv-row"><span>تاريخ الإنشاء</span><b dir="ltr">${elEsc((det && det.createdAt) || "—")}</b></div>
      <div class="kv-row"><span>آخر دفعة</span><b dir="ltr">${elEsc((det && det.lastPayment) || "—")}</b></div>
      <div class="kv-row" style="border:none;padding-bottom:6px"><span>الملاحظات</span><b>${elEsc((det && det.notes) || "—")}</b></div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px">
        <button type="button" class="btn btn-sm btn-ghost" onclick="elOpenEditUserModal('${elEsc(uid)}')">✏️ تعديل البيانات</button>
        <button type="button" class="btn btn-sm btn-ghost" style="color:var(--m-amber)" onclick="elOpenChangeUserPassModal('${elEsc(uid)}')">🔑 كلمة المرور</button>
        <button type="button" class="btn btn-sm btn-ghost" style="color:var(--m-sky)" onclick="elDoLockMac('${elEsc(uid)}')">🔒 قفل الماك</button>
        <button type="button" class="btn btn-sm btn-ghost" style="color:var(--m-amber)" onclick="elDoResetMac('${elEsc(uid)}')">↺ تصفير الماك</button>
        <button type="button" class="btn btn-sm btn-ghost" style="color:var(--m-green)" onclick="elOpenPaymentsModal('${elEsc(uid)}')">🧾 فواتير المشترك</button>
        <button type="button" class="btn btn-sm btn-ghost" style="color:${detIsActive ? "var(--m-red)" : "var(--m-green)"}" onclick="elDoToggleActive('${elEsc(uid)}', ${!detIsActive})">${detIsActive ? "⏸ إيقاف الحساب" : "✅ تفعيل الحساب"}</button>
      </div>
    </div>
  `;
};

async function elOpenDetails(intId) {
  const s = (window.allSubs || []).find((x) => Number(x.id) === Number(intId)) || { id: intId, username: elResolveUid(intId), fullName: elResolveUid(intId), profile: "Earthlink", expiration: "—", days: 0, isOnline: false, isActive: true };
  const uid = elResolveUid(intId, s.username);
  const cachedDet = elDetailCache[uid.toLowerCase()] || null;

  _elDetActiveState = { intId, uid, s, det: cachedDet, loading: true, error: "" };

  if (typeof window.__haronOpenDetailShell === "function") {
    window.__haronOpenDetailShell({
      uid: intId,
      title: s.fullName || uid,
      subtitle: `${uid} · إيرثلنك`,
      infoLabel: "بيانات المشترك",
      devLabel: "جهاز المشترك",
      tabHandler: "switchDetailTab"
    });
  }
  window.__haronRenderElDetail();

  try {
    const det = await elFetchUserDetail(uid);
    if (_elDetActiveState && _elDetActiveState.intId === intId) {
      _elDetActiveState.det = det;
      _elDetActiveState.loading = false;
      _elDetActiveState.error = "";
      if (typeof activeDetailTab === "undefined" || activeDetailTab === "info") {
        window.__haronRenderElDetail();
      }
    }
  } catch (e) {
    if (_elDetActiveState && _elDetActiveState.intId === intId) {
      _elDetActiveState.loading = false;
      _elDetActiveState.error = e.message || "تعذر جلب تفاصيل المشترك";
      if (typeof activeDetailTab === "undefined" || activeDetailTab === "info") {
        window.__haronRenderElDetail();
      }
    }
  }
}

// ==================== 6. التجديد (بالرصيد أو بالكارت) ====================
async function elOpenRefillModal(intId) {
  const s = (window.allSubs || []).find((x) => x.id === intId);
  const uid = elResolveUid(intId, s && s.username);
  elOpenSheet(`💳 تجديد اشتراك (${(s && s.fullName) || uid})`, `الرصيد الحالي: ${elLiveExtra.balanceText}`, `
    <div class="det-tabs" style="margin-bottom:12px">
      <button id="elTabDep" type="button" class="det-tab on" onclick="elSwitchRefillMode('dep')">⚡ بالرصيد (Deposit)</button>
      <button id="elTabCard" type="button" class="det-tab" onclick="elSwitchRefillMode('card')">🎟️ بكارت تعبئة</button>
    </div>
    <div id="elRefDepPane">
      <label>الباقة المطلوبة</label>
      <select id="elRefPkg"><option value="">⏳ جاري تحميل الباقات...</option></select>
      <label>كلمة مرور الإيداع (Deposit Password)</label>
      <input id="elRefDepPass" type="password" dir="ltr" placeholder="••••••••">
    </div>
    <div id="elRefCardPane" style="display:none">
      <label>رقم الكارت (Card Identifier)</label>
      <input id="elRefSerial" type="text" dir="ltr" placeholder="123456789012">
      <label>كلمة سر الكارت (Card Password)</label>
      <input id="elRefPin" type="text" dir="ltr" placeholder="••••••••">
    </div>
    <label>حالة دفع المشترك</label>
    <select id="elRefPayMode" onchange="const w=document.getElementById('elRefDebtWrap');if(w)w.style.display=this.value==='userwillpayradio'?'block':'none';if(this.value==='userwillpayradio'&&window.HaronSmartAmount)window.HaronSmartAmount.sync('elRefDebtAmt')">
      <option value="userpaidradio">مدفوع ✓</option>
      <option value="userwillpayradio">آجل / دين</option>
      <option value="nopayment">بدون تسجيل</option>
    </select>
    <div id="elRefDebtWrap" style="display:none;margin-top:6px">
      ${window.HaronSmartAmount ? window.HaronSmartAmount.renderHtml("elRefDebtAmt", ["25", "35", "45", "50", "60", "75"], 35000, "اختر مبلغ الدين بالآلاف أو اكتبه (تظهر الأصفار تلقائياً):") : '<label>مبلغ الدين (بالآلاف)</label><input id="elRefDebtAmt" type="text" inputmode="decimal" dir="ltr" value="35" placeholder="35">'}
    </div>
    <label>ملاحظة (اختياري)</label>
    <input id="elRefNotes" type="text" placeholder="ملاحظة الدفع">
    <div id="elRefMsg" class="status" style="display:none;margin-bottom:8px"></div>
    <button id="elRefBtn" type="button" class="btn btn-green" onclick="elSubmitRefill('${elEsc(uid)}')">✅ تأكيد وتجديد الاشتراك الآن</button>
  `);
  window._elRefMode = "dep";
  if (window.__haronPendingSubReq && window.__haronPendingSubReq.portal === "earthlink") {
    const pm = document.getElementById("elRefPayMode");
    const dw = document.getElementById("elRefDebtWrap");
    const wantUnpaid = !window.__haronPendingSubReq.initialPaid;
    if (pm) pm.value = wantUnpaid ? "userwillpayradio" : "userpaidradio";
    if (dw) dw.style.display = wantUnpaid ? "block" : "none";
  }
  try {
    const pkgs = await elEnsureProfiles();
    const sel = document.getElementById("elRefPkg");
    if (sel) {
      sel.innerHTML = pkgs.map((p) => `<option value="${elEsc(p.id)}" ${s && p.name.toLowerCase() === (s.profile || "").toLowerCase() ? "selected" : ""}>${elEsc(p.name)}</option>`).join("");
    }
  } catch (_) {}
}

window.elSwitchRefillMode = function (m) {
  window._elRefMode = m;
  document.getElementById("elTabDep")?.classList.toggle("on", m === "dep");
  document.getElementById("elTabCard")?.classList.toggle("on", m === "card");
  const d = document.getElementById("elRefDepPane"), c = document.getElementById("elRefCardPane");
  if (d) d.style.display = m === "dep" ? "block" : "none";
  if (c) c.style.display = m === "card" ? "block" : "none";
};

async function elSubmitRefill(uid) {
  const btn = document.getElementById("elRefBtn"), msg = document.getElementById("elRefMsg");
  const showMsg = (t, ok) => { if (msg) { msg.style.display = "block"; msg.style.color = ok ? "var(--m-green)" : "var(--m-red)"; msg.textContent = t; } };
  const payMode = document.getElementById("elRefPayMode")?.value || "userpaidradio";
  const notes = document.getElementById("elRefNotes")?.value || "";
  if (btn) { btn.disabled = true; btn.textContent = "⏳ جاري تنفيذ التجديد..."; }
  try {
    let r = await elAuthedCall("/users/RefillUser.aspx?uid=" + encodeURIComponent(uid));
    if (r.body.includes("CreateCustomerForm$skipBtn")) {
      const fSkip = elHiddenInputs(elParseHtml(r.body));
      fSkip["__EVENTTARGET"] = "CreateCustomerForm$skipBtn";
      fSkip["__EVENTARGUMENT"] = "";
      r = await elAuthedCall(r.finalUrl, { method: "POST", formFields: fSkip, referer: r.finalUrl });
    }
    if (window._elRefMode === "dep") {
      const pid = document.getElementById("elRefPkg")?.value || "";
      const depPass = (document.getElementById("elRefDepPass")?.value || "").trim();
      if (!pid || !depPass) throw new Error("اختر الباقة وأدخل كلمة مرور الإيداع");
      const fMode = elHiddenInputs(elParseHtml(r.body));
      fMode["refillgroup"] = "depositradio";
      fMode["__EVENTTARGET"] = "depositradio";
      fMode["__EVENTARGUMENT"] = "";
      r = await elAuthedCall(r.finalUrl, { method: "POST", formFields: fMode, referer: r.finalUrl });

      const form = elHiddenInputs(elParseHtml(r.body));
      form["refillgroup"] = "depositradio";
      form["AccountTypesDrop$AccountTypesList"] = pid;
      form["onlinepassword"] = depPass;
      form["payment"] = payMode;
      form["willpayinbox"] = "1";
      form["notesbox"] = notes;
      form["NextButton"] = " Next > ";
      r = await elAuthedCall(r.finalUrl, { method: "POST", formFields: form, referer: r.finalUrl });
    } else {
      const serial = (document.getElementById("elRefSerial")?.value || "").trim();
      const pin = (document.getElementById("elRefPin")?.value || "").trim();
      if (!serial || !pin) throw new Error("أدخل رقم الكارت وكلمة سر الكارت");
      const form = elHiddenInputs(elParseHtml(r.body));
      form["refillgroup"] = "userprepayradio";
      form["PrePayCardIdentifier"] = serial;
      form["PrePayCardPassword"] = pin;
      form["payment"] = payMode;
      form["willpayinbox"] = "1";
      form["notesbox"] = notes;
      form["NextButton"] = " Next > ";
      r = await elAuthedCall(r.finalUrl, { method: "POST", formFields: form, referer: r.finalUrl });
    }
    const doc2 = elParseHtml(r.body);
    const err2 = elExtractError(doc2, r.body);
    if (err2) throw new Error(err2);
    const finBtn = doc2.querySelector('input[type="submit"][name*="Finish" i], input[type="submit"][name*="Confirm" i], input[type="submit"][name*="Refill" i]');
    if (finBtn) {
      const f3 = elHiddenInputs(doc2);
      f3[finBtn.getAttribute("name")] = finBtn.value || "Confirm";
      r = await elAuthedCall(r.finalUrl, { method: "POST", formFields: f3, referer: r.finalUrl });
      const err3 = elExtractError(elParseHtml(r.body), r.body);
      if (err3) throw new Error(err3);
    }
    const _isPaid = payMode !== "userwillpayradio";
    const _pkgSel = document.getElementById("elRefPkg");
    const _pkgName = (_pkgSel && _pkgSel.selectedOptions && _pkgSel.selectedOptions[0] ? _pkgSel.selectedOptions[0].textContent : "").trim();
    const _subObj = (window.allSubs || []).find((x) => String(x.username || "").toLowerCase() === String(uid).toLowerCase());
    let _debtLbl = "";
    if (!_isPaid) {
      const _amt = (window.HaronSmartAmount ? window.HaronSmartAmount.parseIqd(document.getElementById("elRefDebtAmt")?.value || "0") : (parseFloat(String(document.getElementById("elRefDebtAmt")?.value || "0").replace(/,/g, "")) || 0));
      if (_amt > 0) {
        _debtLbl = Math.round(_amt).toLocaleString("en-US") + " IQD";
        const _dFn = window.HaronDebtEngine && (window.HaronDebtEngine.adjustUserDebt || window.HaronDebtEngine.adjustDebt);
        if (_subObj && typeof _dFn === "function") {
          try { await _dFn(_subObj.id, _amt, `تجديد إيرثلنك غير واصل (${_pkgName || "Earthlink"})`); } catch (_) {}
        }
      }
    }
    if (window.__haronPendingSubReq && window.__haronPendingSubReq.portal === "earthlink" && typeof window.__wSubCompleteExternalRenewal === "function") {
      const _reqCtx = window.__haronPendingSubReq;
      window.__haronPendingSubReq = null;
      try {
        await window.__wSubCompleteExternalRenewal(
          _reqCtx.reqId,
          _reqCtx.username,
          _pkgName || (_subObj && _subObj.profile) || "Earthlink",
          _isPaid,
          _debtLbl
        );
      } catch (_) {}
    }
    showMsg(`تم تجديد اشتراك (${uid}) بنجاح ✓`, true);
    elToast(`تم تجديد (${uid}) بنجاح ✓`);
    if (typeof window.openWebActivationExportModal === "function") {
      const _amtDebt = !_isPaid ? ((window.HaronSmartAmount ? window.HaronSmartAmount.parseIqd(document.getElementById("elRefDebtAmt")?.value || "0") : (parseFloat(String(document.getElementById("elRefDebtAmt")?.value || "0").replace(/,/g, "")) || 0))) : 0;
      const _totD = (_subObj && window.HaronDebtEngine && typeof window.HaronDebtEngine.resolveEffectiveDebt === "function")
        ? window.HaronDebtEngine.resolveEffectiveDebt(_subObj.id, Number(_subObj.loan || 0))
        : (Number((_subObj && _subObj.loan) || 0) + _amtDebt);
      window.openWebActivationExportModal({
        subscriberName: (_subObj && _subObj.fullName) || uid,
        username: uid,
        phone: (_subObj && typeof window.getEffectiveWebPhone === "function") ? window.getEffectiveWebPhone(_subObj) : ((_subObj && _subObj.phone) || ""),
        portalName: "إيرثلنك",
        planName: _pkgName || (_subObj && _subObj.profile) || "Earthlink",
        amount: _amtDebt,
        isPaid: _isPaid,
        addedDebt: _amtDebt,
        totalDebt: _totD,
        expiryDate: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
        note: notes || ""
      });
    }
    elLoadMetrics(); elLoadSubs(true);
  } catch (e) {
    showMsg(e.message || "فشل التجديد", false);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "✅ تأكيد وتجديد الاشتراك الآن"; }
  }
}

// ==================== 7. تغيير الباقة + التمديد + تعديل المشترك + الماك + كلمة المرور ====================
async function elOpenChangeAccountModal(uid) {
  elOpenSheet(`🔄 تغيير باقة (${uid})`, "", `<div class="box">⏳ جاري فحص الباقات المتاحة...</div>`);
  try {
    const r = await elAuthedCall("/Users/ChangeAccount.aspx?uid=" + encodeURIComponent(uid));
    const doc = elParseHtml(r.body);
    const err = elExtractError(doc, r.body);
    const sel = doc.querySelector("select[name]");
    const subBtn = doc.querySelector('input[type="submit"][name]');
    const opts = sel ? Array.from(sel.querySelectorAll("option")).filter((o) => o.value).map((o) => ({ v: o.value, l: o.textContent.trim() })) : [];
    if (!opts.length) {
      elOpenSheet(`🔄 تغيير باقة (${uid})`, "", `<div class="box" style="color:var(--m-amber)">${elEsc(err || "تغيير الباقة غير متاح حالياً لهذا المشترك.")}</div>`);
      return;
    }
    window._elChangeCtx = { html: r.body, url: r.finalUrl, selName: sel.getAttribute("name"), subName: subBtn ? subBtn.getAttribute("name") : "" };
    elOpenSheet(`🔄 تغيير باقة (${uid})`, "", opts.map((o) => `
      <button type="button" class="btn btn-ghost" style="margin-bottom:8px;text-align:right" onclick="elDoChangeAccount('${elEsc(o.v)}')">📦 ${elEsc(o.l)}</button>
    `).join(""));
  } catch (e) {
    elOpenSheet(`🔄 تغيير باقة (${uid})`, "", `<div class="box" style="color:var(--m-red)">${elEsc(e.message)}</div>`);
  }
}
async function elDoChangeAccount(val) {
  const ctx = window._elChangeCtx;
  if (!ctx) return;
  try {
    const form = elHiddenInputs(elParseHtml(ctx.html));
    form[ctx.selName] = val;
    if (ctx.subName) form[ctx.subName] = "Save";
    const r = await elAuthedCall(ctx.url, { method: "POST", formFields: form, referer: ctx.url });
    const err = elExtractError(elParseHtml(r.body), r.body);
    if (err) throw new Error(err);
    elToast("تم تغيير الباقة بنجاح ✓");
    if (typeof closeFtthSheet === "function") closeFtthSheet();
    elLoadSubs(true);
  } catch (e) { elToast(e.message); }
}

async function elDoExtend(intId) {
  const uid = elResolveUid(intId);
  if (!confirm(`تمديد اشتراك (${uid}) بتيست واحد؟`)) return;
  try {
    const r0 = await elAuthedCall("/UserManagement.aspx");
    const doc0 = elParseHtml(r0.body);
    let target = elExtendTargetByUid[uid.toLowerCase()];
    if (!target) {
      for (const tr of doc0.querySelectorAll("tr.rgRow, tr.rgAltRow")) {
        const u = tr.querySelector("a.userIdLink")?.textContent.trim() || "";
        if (u.toLowerCase() === uid.toLowerCase()) {
          target = tr.querySelector('[name*="ExtendBtn"]')?.getAttribute("name");
          break;
        }
      }
    }
    if (!target) throw new Error("خيار التمديد (Extend) غير متاح حالياً لهذا المشترك");
    const form = elHiddenInputs(doc0);
    form["__EVENTTARGET"] = target;
    form["__EVENTARGUMENT"] = "";
    const r1 = await elAuthedCall(r0.finalUrl, { method: "POST", formFields: form, referer: r0.finalUrl });
    const err = elExtractError(elParseHtml(r1.body), r1.body);
    if (err) throw new Error(err);
    elToast(`تم تمديد (${uid}) بنجاح ✓`);
    elLoadSubs(true);
  } catch (e) { elToast(e.message || "فشل التمديد"); }
}

async function elSaveUserEdit(uid, updates, postTarget = "") {
  const r0 = await elAuthedCall("/Users/UserEdit.aspx?uid=" + encodeURIComponent(uid));
  const doc0 = elParseHtml(r0.body);
  const pfx = "ctl00$ctl00$MainContentPlaceHolder$MainContentPlaceHolder$";
  const form = elHiddenInputs(doc0);
  doc0.querySelectorAll("input[name], textarea[name], select[name]").forEach((el) => {
    if (el.disabled) return;
    const nm = el.getAttribute("name");
    if (!nm || Object.prototype.hasOwnProperty.call(form, nm)) return;
    const tag = el.tagName.toLowerCase();
    const tp = (el.getAttribute("type") || "text").toLowerCase();
    if (tag === "input" && ["submit", "button", "image", "reset", "file", "password", "hidden"].includes(tp)) return;
    if (tag === "input" && (tp === "checkbox" || tp === "radio")) {
      if (el.checked) form[nm] = el.value || "on";
      return;
    }
    form[nm] = el.value || "";
  });
  const findEl = (n) => doc0.querySelector(`input[name*="${n}" i], textarea[name*="${n}" i]`);
  const fieldKey = (n) => findEl(n)?.getAttribute("name") || (pfx + n);
  const readVal = (n) => findEl(n)?.value || "";
  const userEl = findEl("UserNameTextBox");
  if (userEl && !userEl.disabled && userEl.value) {
    form[fieldKey("UserNameTextBox")] = userEl.value;
  } else {
    delete form[fieldKey("UserNameTextBox")];
    delete form[pfx + "UserNameTextBox"];
  }
  const curChk = doc0.querySelector('input[name*="UserActiveManageCheckBox" i]');
  form[fieldKey("ArabicName")] = updates.arabicName !== undefined ? updates.arabicName : readVal("ArabicName");
  form[fieldKey("MacTextBox")] = updates.mac !== undefined ? updates.mac : readVal("MacTextBox");
  form[fieldKey("UserNotes")] = updates.notes !== undefined ? updates.notes : readVal("UserNotes");
  form[fieldKey("RouterIp")] = updates.routerIp !== undefined ? updates.routerIp : readVal("RouterIp");
  const activeKey = curChk?.getAttribute("name") || (pfx + "UserActiveManageCheckBox");
  const isAct = updates.enabled !== undefined ? !!updates.enabled : (curChk ? curChk.checked : true);
  if (isAct) form[activeKey] = "on";
  else delete form[activeKey];
  if (postTarget) {
    form["__EVENTTARGET"] = postTarget;
    form["__EVENTARGUMENT"] = "";
  } else {
    form[pfx + "UpdateButton2"] = "Update";
  }
  const r1 = await elAuthedCall(r0.finalUrl, { method: "POST", formFields: form, referer: r0.finalUrl });
  const err = elExtractError(elParseHtml(r1.body), r1.body);
  if (err) throw new Error(err);
  delete elDetailCache[uid.toLowerCase()];
}

async function elDoLockMac(uid) {
  try {
    await elSaveUserEdit(uid, {}, "ctl00$ctl00$MainContentPlaceHolder$MainContentPlaceHolder$LockMac");
    elToast("تم قفل الماك بنجاح ✓");
    elOpenDetails(elStableId(uid));
  } catch (e) { elToast(e.message); }
}
async function elDoResetMac(uid) {
  try {
    await elSaveUserEdit(uid, { mac: "" });
    elToast("تم تصفير الماك بنجاح ✓");
    elOpenDetails(elStableId(uid));
  } catch (e) { elToast(e.message); }
}
async function elDoToggleActive(uid, enable) {
  try {
    await elSaveUserEdit(uid, { enabled: enable });
    elToast(enable ? "تم تفعيل الحساب ✓" : "تم إيقاف الحساب ✓");
    elLoadSubs(true);
    elOpenDetails(elStableId(uid));
  } catch (e) { elToast(e.message); }
}

function elOpenEditUserModal(uid) {
  const det = elDetailCache[uid.toLowerCase()] || {};
  elOpenSheet(`✏️ تعديل المشترك (${uid})`, "", `
    <label>الاسم المعروض</label><input id="elEdName" value="${elEsc(det.arabicName || det.fullName || "")}">
    <label>عنوان MAC (فارغ للتصفير)</label><input id="elEdMac" dir="ltr" value="${elEsc(det.mac || "")}">
    <label>Router / Nano IP</label><input id="elEdRouter" dir="ltr" value="${elEsc(det.routerIp || "")}">
    <label>الملاحظات</label><input id="elEdNotes" value="${elEsc(det.notes || "")}">
    <label style="display:flex;align-items:center;gap:8px;margin:8px 0 12px">
      <input id="elEdActive" type="checkbox" style="width:18px;height:18px;margin:0" ${det.isActive !== false ? "checked" : ""}> الحساب مفعّل (Active)
    </label>
    <button type="button" class="btn btn-green" onclick="elSubmitEditUser('${elEsc(uid)}')">💾 حفظ التعديلات</button>
  `);
}
async function elSubmitEditUser(uid) {
  try {
    await elSaveUserEdit(uid, {
      arabicName: document.getElementById("elEdName")?.value || "",
      mac: document.getElementById("elEdMac")?.value || "",
      routerIp: document.getElementById("elEdRouter")?.value || "",
      notes: document.getElementById("elEdNotes")?.value || "",
      enabled: !!document.getElementById("elEdActive")?.checked
    });
    elToast("تم حفظ التعديلات بنجاح ✓");
    elLoadSubs(true);
    elOpenDetails(elStableId(uid));
  } catch (e) { elToast(e.message); }
}

function elOpenChangeUserPassModal(uid) {
  elOpenSheet(`🔑 كلمة مرور المشترك (${uid})`, "", `
    <label>كلمة المرور الجديدة</label>
    <input id="elNewUPass" type="text" dir="ltr" placeholder="أدخل كلمة المرور الجديدة">
    <button type="button" class="btn btn-green" onclick="elSubmitUserPass('${elEsc(uid)}')">حفظ كلمة المرور</button>
  `);
}
async function elSubmitUserPass(uid) {
  const np = (document.getElementById("elNewUPass")?.value || "").trim();
  if (!np) return elToast("أدخل كلمة المرور الجديدة");
  try {
    const r = await elAuthedCall("/WebAPIs/api/BillingAPI/ChangeUserPassword", {
      method: "POST",
      jsonBody: JSON.stringify({ NewPassword: np, PasswordType: "0", UserId: uid }),
      referer: `${EL_ORIGIN}/Users/UserEdit.aspx?uid=${encodeURIComponent(uid)}`
    });
    const j = JSON.parse(r.body || "{}");
    if (j.Error && j.Error.Message) throw new Error(j.Error.Message);
    elToast("تم تغيير كلمة مرور المشترك بنجاح ✓");
    elOpenDetails(elStableId(uid));
  } catch (e) { elToast(e.message || "فشل تغيير كلمة المرور"); }
}

// ==================== 8. إنشاء مشترك جديد وتجريبي ====================
async function elCompleteCreateFlow(resp, phone, username, password, fullName, notes) {
  let cur = resp;
  let doc = elParseHtml(cur.body);
  let err = elExtractError(doc, cur.body);
  if (err) throw new Error(err);

  if (/CreateCustomer/i.test(cur.finalUrl) || cur.body.includes("CheckPhone")) {
    const fPhone = elHiddenInputs(doc);
    const pInp = doc.querySelector('input[name*="CheckPhone" i]');
    const nBtn = doc.querySelector('input[name*="NextButton" i]');
    fPhone[pInp ? pInp.getAttribute("name") : "ctl00$ctl00$MainContentPlaceHolder$MainContentPlaceHolder$CheckPhone"] = phone.trim();
    fPhone[nBtn ? nBtn.getAttribute("name") : "ctl00$ctl00$MainContentPlaceHolder$MainContentPlaceHolder$NextButton"] = " Next > ";
    cur = await elAuthedCall(cur.finalUrl, { method: "POST", formFields: fPhone, referer: cur.finalUrl });
    doc = elParseHtml(cur.body);
    err = elExtractError(doc, cur.body);
    if (err) throw new Error(err);
  }

  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  const f1 = parts[0] || username, f2 = parts[1] || "", f3 = parts.length > 2 ? parts.slice(2).join(" ") : (parts[1] || f1);

  for (let step = 0; step < 3; step++) {
    if (/UserEdit|UserManagement/i.test(cur.finalUrl) || /created successfully|تم انشاء|تم إنشاء/i.test(cur.body)) {
      return `تم إنشاء المشترك (${username}) بنجاح ✓`;
    }
    const form = elHiddenInputs(doc);
    let subName = "", subVal = "Next";
    doc.querySelectorAll("input[name]").forEach((inp) => {
      const nm = inp.getAttribute("name");
      const tp = (inp.getAttribute("type") || "text").toLowerCase();
      const low = nm.toLowerCase();
      if (tp === "submit" || (tp === "button" && /next|create|finish|save|submit/.test(low))) {
        if (!/cancel|back|reset/.test(low)) { subName = nm; subVal = inp.value || "Next"; }
        return;
      }
      if (tp === "hidden" || tp === "checkbox" || tp === "radio") return;
      if (low.includes("userid") || low.includes("username")) form[nm] = username.trim();
      else if (tp === "password" || low.includes("password")) form[nm] = password;
      else if (low.includes("arabic") || low.includes("display")) form[nm] = fullName.trim() || f1;
      else if (low.includes("firstname")) form[nm] = f1;
      else if (low.includes("middlename") || low.includes("secondname")) form[nm] = f2;
      else if (low.includes("lastname") || low.includes("thirdname")) form[nm] = f3;
      else if (low.includes("phone") || low.includes("mobile")) form[nm] = inp.value || phone.trim();
      else if (low.includes("note")) form[nm] = notes.trim();
      else if (inp.value) form[nm] = inp.value;
    });
    if (!subName) break;
    form[subName] = subVal;
    cur = await elAuthedCall(cur.finalUrl, { method: "POST", formFields: form, referer: cur.finalUrl });
    doc = elParseHtml(cur.body);
    err = elExtractError(doc, cur.body);
    if (err) throw new Error(err);
  }
  if (/UserEdit|UserManagement/i.test(cur.finalUrl) || /success/i.test(cur.body)) {
    return `تم إنشاء المشترك (${username}) بنجاح ✓`;
  }
  throw new Error(elExtractError(doc, cur.body) || "تعذر إكمال إنشاء المشترك — تحقق من الرصيد والبيانات");
}

async function elOpenCreateTestModal() {
  elOpenSheet("🧪 إنشاء مشترك تجريبي", "جاري فحص رصيد التيست...", `
    <div id="elTestCreditNote" class="box" style="color:var(--m-sky)">⏳ جاري التحميل...</div>
    <label>نوع الاشتراك</label><select id="elTestPkg"></select>
    <label>رقم هاتف الزبون</label><input id="elTestPhone" type="tel" dir="ltr" placeholder="07xxxxxxxxx">
    <label>الاسم الكامل</label><input id="elTestName" placeholder="اسم المشترك">
    <label>اسم المستخدم</label><input id="elTestUser" dir="ltr" placeholder="user@net">
    <label>كلمة المرور</label><input id="elTestPass" dir="ltr" placeholder="123456">
    <label>ملاحظات (اختياري)</label><input id="elTestNotes">
    <button id="elTestBtn" type="button" class="btn" onclick="elSubmitCreateTest()">🧪 إنشاء المشترك التجريبي</button>
  `);
  try {
    const r = await elAuthedCall("/Users/AddUser.aspx");
    const doc = elParseHtml(r.body);
    const m = (doc.body.textContent || "").match(/You have[^\n]{0,60}free test user\(s\)/i);
    const note = document.getElementById("elTestCreditNote");
    if (note) note.textContent = m ? m[0].trim() : "اختر الباقة وأدخل رقم هاتف الزبون";
    const pkgs = await elEnsureProfiles();
    const sel = document.getElementById("elTestPkg");
    if (sel) sel.innerHTML = pkgs.map((p) => `<option value="${elEsc(p.id)}">${elEsc(p.name)}</option>`).join("");
  } catch (e) { elToast(e.message); }
}

async function elSubmitCreateTest() {
  const btn = document.getElementById("elTestBtn");
  const pid = document.getElementById("elTestPkg")?.value || "";
  const phone = document.getElementById("elTestPhone")?.value || "";
  const name = document.getElementById("elTestName")?.value || "";
  const user = document.getElementById("elTestUser")?.value || "";
  const pass = document.getElementById("elTestPass")?.value || "";
  const notes = document.getElementById("elTestNotes")?.value || "";
  if (phone.trim().length < 10 || !user.trim() || !pass) return elToast("أكمل رقم الهاتف واسم المستخدم وكلمة المرور");
  if (btn) { btn.disabled = true; btn.textContent = "⏳ جاري الإنشاء..."; }
  try {
    const r0 = await elAuthedCall("/Users/AddUser.aspx");
    const f0 = elHiddenInputs(elParseHtml(r0.body));
    f0["ctl00$ctl00$MainContentPlaceHolder$MainContentPlaceHolder$AccountTypesDrop$AccountTypesList"] = pid;
    f0["ctl00$ctl00$MainContentPlaceHolder$MainContentPlaceHolder$NextButton"] = " Next > ";
    const r1 = await elAuthedCall(r0.finalUrl, { method: "POST", formFields: f0, referer: r0.finalUrl });
    const okMsg = await elCompleteCreateFlow(r1, phone, user, pass, name, notes);
    elToast(okMsg);
    if (typeof closeFtthSheet === "function") closeFtthSheet();
    elLoadMetrics(); elLoadSubs(true);
  } catch (e) { elToast(e.message); }
  finally { if (btn) { btn.disabled = false; btn.textContent = "🧪 إنشاء المشترك التجريبي"; } }
}

async function elOpenCreateUserModal() {
  elOpenSheet("➕ إنشاء مشترك جديد (إيرثلنك)", `الرصيد: ${elLiveExtra.balanceText}`, `
    <div class="det-tabs" style="margin-bottom:10px">
      <button id="elNewTabDep" type="button" class="det-tab on" onclick="elSwitchNewMode('dep')">⚡ من الرصيد</button>
      <button id="elNewTabCard" type="button" class="det-tab" onclick="elSwitchNewMode('card')">🎟️ بكارت تعبئة</button>
    </div>
    <div id="elNewDepPane">
      <label>الباقة</label><select id="elNewPkg"></select>
      <label>كلمة مرور الإيداع</label><input id="elNewDepPass" type="password" dir="ltr">
    </div>
    <div id="elNewCardPane" style="display:none">
      <label>رقم الكارت</label><input id="elNewSerial" dir="ltr">
      <label>كلمة سر الكارت</label><input id="elNewPin" dir="ltr">
    </div>
    <label>رقم هاتف الزبون</label><input id="elNewPhone" type="tel" dir="ltr" placeholder="07xxxxxxxxx">
    <label>الاسم الكامل</label><input id="elNewName" placeholder="اسم المشترك">
    <label>اسم المستخدم</label><input id="elNewUser" dir="ltr">
    <label>كلمة المرور</label><input id="elNewPass" dir="ltr">
    <label>ملاحظات</label><input id="elNewNotes">
    <button id="elNewBtn" type="button" class="btn btn-green" onclick="elSubmitCreateUser()">✅ إنشاء المشترك الجديد</button>
  `);
  window._elNewMode = "dep";
  try {
    const pkgs = await elEnsureProfiles();
    const sel = document.getElementById("elNewPkg");
    if (sel) sel.innerHTML = pkgs.map((p) => `<option value="${elEsc(p.id)}">${elEsc(p.name)}</option>`).join("");
  } catch (_) {}
}
window.elSwitchNewMode = function (m) {
  window._elNewMode = m;
  document.getElementById("elNewTabDep")?.classList.toggle("on", m === "dep");
  document.getElementById("elNewTabCard")?.classList.toggle("on", m === "card");
  document.getElementById("elNewDepPane").style.display = m === "dep" ? "block" : "none";
  document.getElementById("elNewCardPane").style.display = m === "card" ? "block" : "none";
};
async function elSubmitCreateUser() {
  const btn = document.getElementById("elNewBtn");
  const phone = document.getElementById("elNewPhone")?.value || "";
  const name = document.getElementById("elNewName")?.value || "";
  const user = document.getElementById("elNewUser")?.value || "";
  const pass = document.getElementById("elNewPass")?.value || "";
  const notes = document.getElementById("elNewNotes")?.value || "";
  if (phone.trim().length < 10 || !user.trim() || !pass) return elToast("أكمل رقم الهاتف واسم المستخدم وكلمة المرور");
  if (btn) { btn.disabled = true; btn.textContent = "⏳ جاري الإنشاء..."; }
  try {
    let r = await elAuthedCall("/Users/PrepayForm.aspx");
    const pfx = "ctl00$ctl00$MainContentPlaceHolder$MainContentPlaceHolder$";
    if (window._elNewMode === "dep") {
      const dp = (document.getElementById("elNewDepPass")?.value || "").trim();
      const pid = document.getElementById("elNewPkg")?.value || "";
      if (!dp) throw new Error("أدخل كلمة مرور الإيداع");
      const fDep = elHiddenInputs(elParseHtml(r.body));
      fDep[pfx + "refillgroup"] = "depositradio";
      fDep["__EVENTTARGET"] = pfx + "depositradio";
      fDep["__EVENTARGUMENT"] = "";
      r = await elAuthedCall(r.finalUrl, { method: "POST", formFields: fDep, referer: r.finalUrl });
      const fN = elHiddenInputs(elParseHtml(r.body));
      fN[pfx + "refillgroup"] = "depositradio";
      fN[pfx + "AccountTypesDrop$AccountTypesList"] = pid;
      fN[pfx + "onlinepassword"] = dp;
      fN[pfx + "NextButton"] = " Next > ";
      r = await elAuthedCall(r.finalUrl, { method: "POST", formFields: fN, referer: r.finalUrl });
    } else {
      const sr = (document.getElementById("elNewSerial")?.value || "").trim();
      const pn = (document.getElementById("elNewPin")?.value || "").trim();
      if (!sr || !pn) throw new Error("أدخل رقم الكارت والرمز السري");
      const fC = elHiddenInputs(elParseHtml(r.body));
      fC[pfx + "refillgroup"] = "userprepayradio";
      fC[pfx + "PrePayCardIdentifier"] = sr;
      fC[pfx + "PrePayCardPassword"] = pn;
      fC[pfx + "NextButton"] = " Next > ";
      r = await elAuthedCall(r.finalUrl, { method: "POST", formFields: fC, referer: r.finalUrl });
    }
    const okMsg = await elCompleteCreateFlow(r, phone, user, pass, name, notes);
    elToast(okMsg);
    if (typeof closeFtthSheet === "function") closeFtthSheet();
    elLoadMetrics(); elLoadSubs(true);
  } catch (e) { elToast(e.message); }
  finally { if (btn) { btn.disabled = false; btn.textContent = "✅ إنشاء المشترك الجديد"; } }
}

// ==================== 9. أدوات البوابة (المتصلين / الإعلانات / الأسعار / التذاكر / الدفعات / الكارتات / اللنك / الإيداع) ====================
async function elOpenOnlineUsersModal() {
  elOpenSheet("🟢 المتصلين الآن (Online Users)", "", `
    <div style="display:flex;gap:8px;margin-bottom:10px">
      <input id="elOnQ" dir="ltr" placeholder="بحث باسم المستخدم..." style="margin:0;flex:1">
      <button type="button" class="btn btn-sm" onclick="elRefreshOnlineModal()">🔍 بحث</button>
    </div>
    <div id="elOnList" class="box">⏳ جاري الجلب...</div>
  `);
  elRefreshOnlineModal();
}
async function elRefreshOnlineModal() {
  const box = document.getElementById("elOnList");
  const q = document.getElementById("elOnQ")?.value || "";
  if (box) box.innerHTML = "⏳ جاري التحديث...";
  try {
    const list = await elFetchOnlineDetailed(q);
    if (!box) return;
    box.innerHTML = list.length ? list.map((u) => `
      <div class="box" style="margin-bottom:8px">
        <b style="color:var(--m-green)">🟢 ${elEsc(u.uid)} · ${elEsc(u.status)}</b>
        <div style="font-size:12px;color:var(--m-muted);margin-top:4px" dir="ltr">
          IP: ${elEsc(u.ip || "—")} · MAC: ${elEsc(u.mac || "—")}<br>
          المدة: ${elEsc(u.onlineTime || "—")} · الانتهاء: ${elEsc(u.expiration || "—")}
        </div>
      </div>`).join("") : `<div style="text-align:center;color:var(--m-muted);padding:14px">لا يوجد مشتركين متصلين حالياً</div>`;
  } catch (e) { if (box) box.innerHTML = `<div style="color:var(--m-red)">${elEsc(e.message)}</div>`; }
}

async function elOpenAnnouncementsModal() {
  elOpenSheet("📢 إعلانات وتنويهات إيرثلنك", "", `<div class="box">⏳ جاري جلب الإعلانات...</div>`);
  try {
    const [r1, r2] = await Promise.all([
      elAuthedCall("/WebAPIs/api/BillingAPI/GetPinnedAnnouncements"),
      elAuthedCall("/WebAPIs/api/BillingAPI/GetNonPinnedAnnouncements")
    ]);
    const parse = (raw, pin) => {
      try {
        return (JSON.parse(raw).ItemsList || []).map((o) => ({
          title: o.AnnouncementTtitle || o.AnnouncementTitle || "إعلان إيرثلنك",
          body: elParseHtml(o.AnnouncementBody || "").body.textContent.trim(),
          date: o.PublishDate || "",
          pin: !!o.AnnouncementPinnedFlag || pin,
          link: (o.AnnouncementLink && o.AnnouncementLink !== "null") ? o.AnnouncementLink : "",
          linkTitle: (o.AnnouncementLinkTitle && o.AnnouncementLinkTitle !== "null") ? o.AnnouncementLinkTitle : "فتح الرابط"
        }));
      } catch (_) { return []; }
    };
    const items = [...parse(r1.body, true), ...parse(r2.body, false)];
    elOpenSheet("📢 إعلانات وتنويهات إيرثلنك", `${items.length} إعلان`, items.length ? items.map((a) => `
      <div class="box" style="border-color:${a.pin ? "var(--m-sky)" : "var(--m-border)"}">
        <b style="color:${a.pin ? "var(--m-sky)" : "var(--m-text)"}">${a.pin ? "📌 " : "📰 "}${elEsc(a.title)}</b>
        ${a.date ? `<div style="font-size:11px;color:var(--m-muted);margin:2px 0 6px">${elEsc(a.date)}</div>` : ""}
        <div style="font-size:12.5px;white-space:pre-line">${elEsc(a.body)}</div>
        ${a.link ? `<a href="${elEsc(a.link)}" target="_blank" style="display:inline-block;margin-top:8px;color:var(--m-green);font-weight:700">${elEsc(a.linkTitle)} ↗</a>` : ""}
      </div>`).join("") : `<div class="box">لا توجد إعلانات حالياً</div>`);
  } catch (e) { elOpenSheet("📢 الإعلانات", "", `<div class="box" style="color:var(--m-red)">${elEsc(e.message)}</div>`); }
}

async function elOpenCardPricesModal() {
  elOpenSheet("💰 أسعار كارتات إيرثلنك", "", `<div class="box">⏳ جاري جلب الأسعار...</div>`);
  try {
    const r = await elAuthedCall("/PrepayCard/CardsPrices.aspx");
    const doc = elParseHtml(r.body);
    const items = [];
    doc.querySelectorAll("tr.rgRow, tr.rgAltRow").forEach((tr) => {
      const cols = Array.from(tr.querySelectorAll("td")).map((td) => td.textContent.trim()).filter(Boolean);
      if (cols.length >= 2) {
        const pr = cols.slice().reverse().find((x) => /iqd|\d/i.test(x)) || cols[1];
        items.push({ name: cols[0], price: pr });
        elPriceByName[cols[0].toLowerCase()] = pr;
      }
    });
    elOpenSheet("💰 أسعار كارتات إيرثلنك", "", items.length ? items.map((it) => `
      <div class="box" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
        <b>${elEsc(it.name)}</b>
        <span class="mgr-pill green" dir="ltr">${elEsc(it.price)}</span>
      </div>`).join("") : `<div class="box">لم يتم العثور على أسعار</div>`);
  } catch (e) { elOpenSheet("💰 الأسعار", "", `<div class="box" style="color:var(--m-red)">${elEsc(e.message)}</div>`); }
}

async function elOpenTicketsModal() {
  elOpenSheet("🎫 الدعم الفني والتذاكر", "", `
    <div class="box">
      <div class="ftth-sec-hd">➕ فتح تذكرة دعم جديدة</div>
      <label>القسم</label><select id="elTktCat"><option>⏳ جاري تحميل الأقسام...</option></select>
      <label>عنوان التذكرة</label><input id="elTktTitle" maxlength="50" placeholder="عنوان مختصر">
      <label>تفاصيل المشكلة</label><textarea id="elTktDesc" rows="3" maxlength="1000" placeholder="اكتب التفاصيل..."></textarea>
      <button id="elTktBtn" type="button" class="btn btn-green" onclick="elSubmitTicket()">📤 إرسال التذكرة</button>
    </div>
    <div class="ftth-sec-hd" style="margin-top:8px">التذاكر المسجلة</div>
    <div id="elTktList" class="box">⏳ جاري تحميل التذاكر...</div>
  `);
  try {
    const [rc, rt] = await Promise.all([
      elAuthedCall("/WebAPIs/api/TicketAPI/GetTicketCategories"),
      elAuthedCall("/Support/Tickets.aspx")
    ]);
    const leaves = [];
    const walk = (nodes, path) => {
      (nodes || []).forEach((o) => {
        const fp = path ? `${path} › ${o.Name}` : o.Name;
        if (o.SubCategories && o.SubCategories.length) walk(o.SubCategories, fp);
        else if (o.CanOpenTicket && o.Name) leaves.push({ id: o.Id, depId: o.DepartmentId || 1, depName: o.DepartmentName || "Support", label: fp });
      });
    };
    try { walk(JSON.parse(rc.body).Value || [], ""); } catch (_) {}
    window._elTktCats = leaves;
    const sel = document.getElementById("elTktCat");
    if (sel) sel.innerHTML = leaves.map((c, i) => `<option value="${i}">${elEsc(c.label)}</option>`).join("");

    const docT = elParseHtml(rt.body);
    const tks = [];
    docT.querySelectorAll("tr.rgRow, tr.rgAltRow").forEach((tr) => {
      const txt = tr.textContent.replace(/\s+/g, " ").trim();
      if (!txt || /no records/i.test(txt)) return;
      tks.push(txt);
    });
    const listBox = document.getElementById("elTktList");
    if (listBox) listBox.innerHTML = tks.length ? tks.map((t) => `<div class="box" style="margin-bottom:7px;font-size:12px">🎫 ${elEsc(t.slice(0, 260))}</div>`).join("") : `<div style="text-align:center;color:var(--m-muted)">لا توجد تذاكر مسجلة حالياً</div>`;
  } catch (e) { elToast(e.message); }
}

async function elSubmitTicket() {
  const cat = (window._elTktCats || [])[Number(document.getElementById("elTktCat")?.value || 0)];
  const title = (document.getElementById("elTktTitle")?.value || "").trim();
  const desc = (document.getElementById("elTktDesc")?.value || "").trim();
  if (!cat || !title || !desc) return elToast("أكمل القسم والعنوان والتفاصيل");
  const btn = document.getElementById("elTktBtn");
  if (btn) { btn.disabled = true; btn.textContent = "⏳ جاري الإرسال..."; }
  try {
    const r0 = await elAuthedCall("/Support/Tickets.aspx");
    const pfx = "ctl00$ctl00$MainContentPlaceHolder$MainContentPlaceHolder$";
    const form = elHiddenInputs(elParseHtml(r0.body));
    form[pfx + "SelectedDepartmentName"] = cat.depName;
    form[pfx + "SelectedDepartmentId"] = String(cat.depId);
    form[pfx + "SelectedCategoryId"] = String(cat.id);
    form[pfx + "tickettitle"] = title;
    form[pfx + "newtktbox"] = desc;
    form["__EVENTTARGET"] = pfx + "sendbtn";
    form["__EVENTARGUMENT"] = "";
    const r1 = await elAuthedCall(r0.finalUrl, { method: "POST", formFields: form, referer: r0.finalUrl });
    const err = elExtractError(elParseHtml(r1.body), r1.body);
    if (err) throw new Error(err);
    elToast(`تم إرسال التذكرة إلى (${cat.depName}) ✓`);
    elOpenTicketsModal();
  } catch (e) { elToast(e.message); }
  finally { if (btn) { btn.disabled = false; btn.textContent = "📤 إرسال التذكرة"; } }
}

async function elOpenPaymentsModal(filterUid = "") {
  elOpenSheet(filterUid ? `🧾 فواتير ${filterUid}` : "💳 سجل الدفعات والفواتير", "", `
    <div style="display:flex;gap:8px;margin-bottom:10px">
      <input id="elPayUid" dir="ltr" value="${elEsc(filterUid)}" placeholder="تصفية باسم المشترك..." style="margin:0;flex:1">
      <button type="button" class="btn btn-sm" onclick="elRefreshPayments()">🔍 بحث</button>
    </div>
    <div id="elPayList" class="box">⏳ جاري جلب الدفعات...</div>
  `);
  elRefreshPayments();
}
async function elRefreshPayments() {
  const box = document.getElementById("elPayList");
  const uid = (document.getElementById("elPayUid")?.value || "").trim();
  if (box) box.innerHTML = "⏳ جاري البحث...";
  try {
    const p = uid ? `/Reports/Payments.aspx?UserId=${encodeURIComponent(uid)}&status=Any` : "/Reports/Payments.aspx";
    const r0 = await elAuthedCall(p);
    const pfx = "ctl00$ctl00$MainContentPlaceHolder$MainContentPlaceHolder$";
    const form = elHiddenInputs(elParseHtml(r0.body));
    form[pfx + "useridbox"] = uid;
    form[pfx + "DateSelectorControl$range"] = "Allr";
    form[pfx + "PaymentDate$range"] = "Allr";
    form[pfx + "SearchButton"] = "Search";
    const r1 = await elAuthedCall(r0.finalUrl, { method: "POST", formFields: form, referer: r0.finalUrl });
    const doc = elParseHtml(r1.body);
    const items = [];
    doc.querySelectorAll("tr.rgRow, tr.rgAltRow").forEach((tr) => {
      const cols = Array.from(tr.querySelectorAll("td")).map((td) => td.textContent.trim()).filter(Boolean);
      if (cols.length && !/no records/i.test(cols[0])) items.push(cols.join(" · "));
    });
    if (box) box.innerHTML = items.length ? items.map((x) => `<div class="box" style="margin-bottom:7px;font-size:12px">${elEsc(x)}</div>`).join("") : `<div style="text-align:center;color:var(--m-muted);padding:14px">لا توجد دفعات أو فواتير مسجلة حالياً</div>`;
  } catch (e) { if (box) box.innerHTML = `<div style="color:var(--m-red)">${elEsc(e.message)}</div>`; }
}

async function elOpenPrepaidCardsModal() {
  elOpenSheet("🔍 فحص كارتات التعبئة", "", `
    <input id="elCardSer" dir="ltr" placeholder="رقم الكارت / السيريال (اختياري)">
    <input id="elCardUsr" dir="ltr" placeholder="اسم المشترك المستخدم للكارت (اختياري)">
    <button type="button" class="btn btn-sm" style="width:100%;margin-bottom:10px" onclick="elRefreshCards()">🔍 بحث في الكارتات</button>
    <div id="elCardsList" class="box">⏳ جاري البحث...</div>
  `);
  elRefreshCards();
}
async function elRefreshCards() {
  const box = document.getElementById("elCardsList");
  const ser = (document.getElementById("elCardSer")?.value || "").trim();
  const usr = (document.getElementById("elCardUsr")?.value || "").trim();
  if (box) box.innerHTML = "⏳ جاري البحث...";
  try {
    const r0 = await elAuthedCall("/PrepayCard/PrepaidSearch.aspx");
    const pfx = "ctl00$ctl00$MainContentPlaceHolder$MainContentPlaceHolder$";
    const form = elHiddenInputs(elParseHtml(r0.body));
    form[pfx + "UserIdBox"] = usr;
    form[pfx + "SerialNumberTextBox"] = ser;
    form[pfx + "DateSelectorControl$range"] = "Allr";
    form[pfx + "SearchButton"] = "Search";
    const r1 = await elAuthedCall(r0.finalUrl, { method: "POST", formFields: form, referer: r0.finalUrl });
    const doc = elParseHtml(r1.body);
    const items = [];
    doc.querySelectorAll("tr.rgRow, tr.rgAltRow").forEach((tr) => {
      const cols = Array.from(tr.querySelectorAll("td")).map((td) => td.textContent.trim()).filter(Boolean);
      if (cols.length && !/no records/i.test(cols[0])) items.push(cols.join(" · "));
    });
    if (box) box.innerHTML = items.length ? items.map((x) => `<div class="box" style="margin-bottom:7px;font-size:12px">🎟️ ${elEsc(x)}</div>`).join("") : `<div style="text-align:center;color:var(--m-muted);padding:14px">لا توجد كارتات مطابقة للبحث</div>`;
  } catch (e) { if (box) box.innerHTML = `<div style="color:var(--m-red)">${elEsc(e.message)}</div>`; }
}

async function elOpenLinkStatusModal() {
  elOpenSheet("📡 فحص حالة اللنك (Link Status)", "", `<div class="box">⏳ جاري الفحص...</div>`);
  try {
    const r = await elAuthedCall("/Reports/LinkStats.aspx");
    const doc = elParseHtml(r.body);
    const rows = [];
    doc.querySelectorAll("tr").forEach((tr) => {
      const cols = Array.from(tr.querySelectorAll("th,td")).map((c) => c.textContent.trim()).filter(Boolean);
      if (cols.length === 2 && cols[0].length < 48 && cols[1].length < 100 && !/command item/i.test(cols[0])) {
        rows.push(cols);
      }
    });
    const html = rows.length
      ? rows.slice(0, 25).map(([k, v]) => `<div class="ftth-kv"><span>${elEsc(k)}</span><b>${elEsc(v)}</b></div>`).join("")
      : `<div style="color:var(--m-muted)">لا توجد أجهزة فايبر/لنك مرتبطة بحسابك حالياً في LinkStats</div>`;
    elOpenSheet("📡 فحص حالة اللنك (Link Status)", "", `<div class="box">${html}</div>`);
  } catch (e) { elOpenSheet("📡 فحص اللنك", "", `<div class="box" style="color:var(--m-red)">${elEsc(e.message)}</div>`); }
}

function elOpenDepositPassModal() {
  elOpenSheet("🔑 تغيير كلمة مرور الإيداع", "", `
    <label>كلمة مرور الإيداع الحالية</label><input id="elDepOld" type="password" dir="ltr">
    <label>كلمة مرور الإيداع الجديدة</label><input id="elDepNew" type="password" dir="ltr">
    <button type="button" class="btn btn-green" onclick="elSubmitDepositPass()">حفظ كلمة مرور الإيداع</button>
  `);
}
async function elSubmitDepositPass() {
  const o = (document.getElementById("elDepOld")?.value || "").trim();
  const n = (document.getElementById("elDepNew")?.value || "").trim();
  if (!o || !n) return elToast("أكمل الحقلين أولاً");
  try {
    if (!elLiveExtra.affiliateId) await elLoadMetrics();
    if (!elLiveExtra.affiliateId) throw new Error("تعذر قراءة معرّف الوكيل (AffiliateId)");
    const r = await elAuthedCall("/WebAPIs/api/BillingAPI/ChangeDepositPassword", {
      method: "POST",
      jsonBody: JSON.stringify({ OldPassword: o, NewPassword: n, AffiliateId: elLiveExtra.affiliateId }),
      referer: `${EL_ORIGIN}/ResellerInfo/Account.aspx`
    });
    const j = JSON.parse(r.body || "{}");
    if (j.IsSuccessful || j.Value) {
      elToast("تم تغيير كلمة مرور الإيداع بنجاح ✓");
      if (typeof closeFtthSheet === "function") closeFtthSheet();
    } else {
      throw new Error((j.Error && j.Error.Message) || "فشل تغيير كلمة مرور الإيداع");
    }
  } catch (e) { elToast(e.message); }
}

window.addEventListener("DOMContentLoaded", () => {
  if (isEarthlinkMode()) setTimeout(updateElBrandChrome, 120);
});

// HARON_EL_AUTH_INJECT: إرفاق توكن الاشتراك v3 تلقائياً مع طلبات بروكسي إيرثلنك
(function () {
  if (typeof window === "undefined" || window.__haronElAuthPatched || typeof window.fetch !== "function") return;
  window.__haronElAuthPatched = true;
  const _origFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    try {
      const urlStr = typeof input === "string" ? input : (input && input.url ? input.url : "");
      if (urlStr.includes("/api/el/proxy")) {
        const tok = (localStorage.getItem("lic_cloud_token") || localStorage.getItem("cloud_token") || "").trim();
        if (tok) {
          init = Object.assign({}, init || {});
          const hdrs = new Headers(init.headers || {});
          if (!hdrs.has("Authorization")) hdrs.set("Authorization", "Bearer " + tok);
          init.headers = hdrs;
        }
      }
    } catch (_) {}
    return _origFetch(input, init);
  };
})();
