// HARON NET SAS4 WEB — Multi-Portal SAS4 + Full FTTH Suite + Saved Pages
const FTTH_ORIGIN = "https://admin.ftth.iq";
const FTTH_CLIENT_APP = "53d57a7f-3f89-4e9d-873b-3d071bc6dd9f";
const FTTH_USER_ROLE = "0";
const FTTH_CFG = {"macLockOp": 0, "macUnlockOp": 1, "payWallet": "Wallet", "payCard": "Tabadul", "changeImmediate": 0, "changeNext": 1};

const ftthTrafficSnaps = {};
const ftthSubIdMap = {};
const ftthZoneMap = {};
const ftthZoneIdMap = {};
const ftthIsTrialMap = {};
let ftthLastExtra = {
  partnerName: "", partnerId: "", balance: 0, commission: 0,
  totalCredit: 0, remainingCredit: 0, currency: "IQD",
  monthlyRevenue: 0, openTasks: 0, completedTasks: 0, dueToday: 0,
  openRequests: 0, unreadNotif: 0, zones: []
};
window.ftthSelectedZone = "";
let _ftthDetState = null;
let _ftthOnbState = null;
let _ftthPurState = null;
let _ftthTaskConnState = null;

function escHtml(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function fmtIqdNum(v, cur = "IQD") {
  const n = Number(v || 0);
  return n.toLocaleString("en-US", { maximumFractionDigits: 0 }) + (cur ? " " + cur : "");
}
function ftthSafeUptime(sec) {
  if (typeof fmtUptime === "function") return fmtUptime(sec);
  const s = Math.max(0, Math.floor(Number(sec || 0)));
  if (!s) return "—";
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return (d ? d + "ي " : "") + (h ? h + "س " : "") + m + "د";
}
function ftthSafeBytes(b) {
  if (typeof fmtBytes === "function") return fmtBytes(b);
  const n = Number(b || 0);
  if (n < 1024) return n + " B";
  if (n < 1048576) return (n / 1024).toFixed(1) + " KB";
  if (n < 1073741824) return (n / 1048576).toFixed(1) + " MB";
  return (n / 1073741824).toFixed(2) + " GB";
}
function ftthSafeCopy(txt, btn) {
  if (typeof copyText === "function") return copyText(txt, btn);
  if (!txt) return;
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).catch(() => {});
  if (btn) { const old = btn.textContent; btn.textContent = "✓ تم النسخ"; setTimeout(() => { btn.textContent = old; }, 1100); }
}
function getPortalType() { return localStorage.getItem("sas4_portal_type") || "sas4"; }
function isFtthMode() { return getPortalType() === "ftth"; }
function isFtthUrl(raw) {
  const s = String(raw || "").trim().toLowerCase();
  return s.includes("ftth.iq") || s === "ftth";
}
function normalizeFtthBase(raw) {
  let s = String(raw || "").trim();
  if (!s || s.toLowerCase() === "ftth" || !isFtthUrl(s)) return FTTH_ORIGIN + "/api";
  if (!/^https?:\/\//i.test(s)) s = "https://" + s;
  try { return "https://" + new URL(s).host + "/api"; }
  catch (_) { return FTTH_ORIGIN + "/api"; }
}
function ftthMonthRangeGmt() {
  const now = new Date();
  const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0));
  const to = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59));
  return [from.toISOString(), to.toISOString()];
}

function resolveSas4LoginCandidates(rawInput) {
  let raw = String(rawInput || "").trim() || gs("sas4_login_url", "https://reseller.nbtel.iq/api.php?action=login");
  let s = "";
  for (const ch of raw) {
    const code = ch.charCodeAt(0);
    if (/\s/.test(ch) || ch === "\u200E" || ch === "\u200F") continue;
    if (ch === "\\") { s += "/"; continue; }
    if (code >= 0x0660 && code <= 0x0669) { s += String(code - 0x0660); continue; }
    if (code >= 0x06F0 && code <= 0x06F9) { s += String(code - 0x06F0); continue; }
    s += ch;
  }
  if (!s) return [];
  let explicitScheme = null;
  const lead = s.match(/^(?:https?:?\/+)+/i);
  if (lead) {
    const found = lead[0].match(/https?/gi);
    explicitScheme = found ? found[found.length - 1].toLowerCase() : "https";
    s = s.slice(lead[0].length);
  }
  const noFrag = s.split("#")[0];
  const qIdx = noFrag.indexOf("?");
  const hostAndPath = qIdx >= 0 ? noFrag.slice(0, qIdx) : noFrag;
  const queryPart = qIdx >= 0 ? noFrag.slice(qIdx) : "";
  const slashIdx = hostAndPath.indexOf("/");
  const authority = (slashIdx >= 0 ? hostAndPath.slice(0, slashIdx) : hostAndPath).replace(/^\/+|\/+$/g, "");
  if (!authority) return [];
  const rawPath = slashIdx >= 0 ? hostAndPath.slice(slashIdx) : "";
  const cleanPath = rawPath.replace(/\/+/g, "/").replace(/\/+$/, "");
  const lowerPath = cleanPath.toLowerCase();
  const schemes = explicitScheme === "http" ? ["http", "https"] : ["https", "http"];
  const seen = new Set(), out = [];
  const add = (ep, base) => { if (!seen.has(ep)) { seen.add(ep); out.push([ep, base.replace(/\/+$/, "")]); } };
  const rootReserved = new Set(["admin", "login", "dashboard", "users", "user", "index.html", "index.php", "auth", "ucp"]);
  for (const sch of schemes) {
    const origin = sch + "://" + authority;
    if (queryPart || (lowerPath.endsWith(".php") && !lowerPath.endsWith("index.php"))) {
      add(origin + cleanPath + queryPart, origin + "/admin/api/index.php/api");
      add(origin + "/admin/api/index.php/api/login", origin + "/admin/api/index.php/api");
      add(origin + "/api/index.php/api/login", origin + "/api/index.php/api");
      add(origin + "/admin/api/login", origin + "/admin/api");
    } else if (lowerPath.endsWith("/login") && (lowerPath.includes("/api/") || lowerPath.includes("index.php"))) {
      add(origin + cleanPath, origin + cleanPath.slice(0, -6));
    } else if (lowerPath.endsWith("/index.php/api")) {
      add(origin + cleanPath + "/login", origin + cleanPath);
    } else if (lowerPath.endsWith("/admin/api")) {
      add(origin + cleanPath + "/index.php/api/login", origin + cleanPath + "/index.php/api");
      add(origin + cleanPath + "/login", origin + cleanPath);
    } else if (lowerPath.endsWith("/api")) {
      add(origin + cleanPath + "/login", origin + cleanPath);
      add(origin + "/admin/api/index.php/api/login", origin + "/admin/api/index.php/api");
    } else {
      const segs = cleanPath.split("/").filter(Boolean);
      if (segs.length && !rootReserved.has(segs[0].toLowerCase())) {
        const sub = "/" + segs[0];
        add(origin + sub + "/admin/api/index.php/api/login", origin + sub + "/admin/api/index.php/api");
      }
      if (authority.toLowerCase().includes("reseller")) {
        add(origin + "/api.php?action=login", origin + "/admin/api/index.php/api");
      }
      add(origin + "/admin/api/index.php/api/login", origin + "/admin/api/index.php/api");
      add(origin + "/api/index.php/api/login", origin + "/api/index.php/api");
      add(origin + "/admin/api/login", origin + "/admin/api");
      add(origin + "/api/login", origin + "/api");
      add(origin + "/api.php?action=login", origin + "/admin/api/index.php/api");
    }
  }
  return out;
}

function extractHostLabel(url) {
  try { return new URL(/^https?:\/\//i.test(url) ? url : "https://" + url).host; }
  catch (_) { return String(url || "").replace(/^https?:\/\//i, "").split("/")[0] || "صفحة"; }
}
function getSavedPages() {
  try {
    const arr = JSON.parse(localStorage.getItem("sas4_saved_pages") || "[]");
    return Array.isArray(arr) ? arr : [];
  } catch (_) { return []; }
}
function upsertSavedPage(loginUrl, apiBase, username, password, portalType) {
  const cleanUrl = String(loginUrl || "").trim();
  const cleanUser = String(username || "").trim();
  if (!cleanUrl || !cleanUser) return;
  const host = extractHostLabel(cleanUrl);
  const id = (host + "|" + cleanUser).toLowerCase();
  const list = getSavedPages().filter(x => x.id !== id);
  list.unshift({
    id, label: (portalType === "ftth" ? "FTTH • " : portalType === "earthlink" ? "EL • " : portalType === "ram_radius" ? "RAM • " : "") + host,
    loginUrl: cleanUrl, apiBase: apiBase || "",
    username: cleanUser, password: password || "",
    portalType: portalType || (isFtthUrl(cleanUrl) ? "ftth" : (typeof isEarthlinkUrl === "function" && isEarthlinkUrl(cleanUrl) ? "earthlink" : (typeof isRamRadiusUrl === "function" && isRamRadiusUrl(cleanUrl) ? "ram_radius" : "sas4"))),
    ts: Date.now()
  });
  localStorage.setItem("sas4_saved_pages", JSON.stringify(list.slice(0, 15)));
  renderSavedPagesUI();
}
function removeSavedPage(id, ev) {
  if (ev) ev.stopPropagation();
  localStorage.setItem("sas4_saved_pages", JSON.stringify(getSavedPages().filter(x => x.id !== id)));
  renderSavedPagesUI();
}
async function switchToSavedPage(id) {
  const item = getSavedPages().find(x => x.id === id);
  if (!item) return;
  const targetType = item.portalType || (isFtthUrl(item.loginUrl) ? "ftth" : (typeof isEarthlinkUrl === "function" && isEarthlinkUrl(item.loginUrl)) ? "earthlink" : "sas4");
  localStorage.setItem("sas4_portal_type", targetType);
  if (window.HaronPortalIsolation) {
    window.HaronPortalIsolation.reset(targetType);
    window.HaronPortalIsolation.sync(targetType);
  }
  const uEl = document.getElementById("username");
  const pEl = document.getElementById("password");
  const lEl = document.getElementById("loginUrl");
  if (uEl) uEl.value = item.username;
  if (pEl) pEl.value = item.password;
  if (lEl) lEl.value = item.loginUrl;
  ss("sas4_user", item.username); ss("sas4_pass", item.password); ss("sas4_login_url", item.loginUrl);
  const sm = document.getElementById("settingsModal");
  if (sm) sm.style.display = "none";
  const ok = await doLogin(false);
  if (ok && window.HaronPortalIsolation) window.HaronPortalIsolation.sync();
  if (ok) {
    document.getElementById("loginView").style.display = "none";
    document.getElementById("appView").style.display = "block";
  }
}
function renderSavedPagesUI() {
  const list = getSavedPages();
  const containers = [document.getElementById("savedPagesLoginBox"), document.getElementById("savedPagesSettingsBox")].filter(Boolean);
  containers.forEach(box => {
    if (!list.length) { box.innerHTML = ""; return; }
    box.innerHTML = `<div style="font-size:12px;color:var(--m-muted);margin:8px 0 6px">الصفحات المحفوظة (تبديل سريع):</div>` +
      `<div style="display:flex;flex-wrap:wrap;gap:6px">` +
      list.map(p => {
        const isF = p.portalType === "ftth";
        const isE = p.portalType === "earthlink";
        const bCol = isF ? "#34D399" : "#38BDF8";
        return `<div onclick="switchToSavedPage('${p.id.replace(/'/g, "\\'")}')" style="display:inline-flex;align-items:center;gap:6px;background:var(--m-card);border:1px solid ${bCol}55;border-radius:10px;padding:6px 10px;font-size:12px;cursor:pointer">
          <span style="color:${bCol};font-weight:700">${isF ? "FTTH" : (isE ? "EARTHLINK" : "SAS4")}</span>
          <span style="color:var(--m-text-sub)" dir="ltr">${escHtml(p.username)}</span>
          <span style="color:var(--m-muted);font-size:11px" dir="ltr">${escHtml(extractHostLabel(p.loginUrl))}</span>
          <span onclick="removeSavedPage('${p.id.replace(/'/g, "\\'")}', event)" style="color:#F87171;padding:0 3px;font-weight:800">×</span>
        </div>`;
      }).join("") + `</div>`;
  });
}
function selectPortalPreset(kind) {
  const lEl = document.getElementById("loginUrl");
  const tkBox = document.getElementById("ftthTokenWrap");
  if (!lEl) return;
  if (kind === "ftth") {
    lEl.value = FTTH_ORIGIN;
    if (tkBox) tkBox.style.display = "block";
    setStatus("وضع FTTH: أدخل بيانات بوابة admin.ftth.iq (أو الصق التوكن عند تفعيل 2FA)", "#34D399");
  } else if (kind === "earthlink") {
    lEl.value = "https://admin.earthlink.iq";
    if (tkBox) tkBox.style.display = "none";
    setStatus("وضع إيرثلنك: أدخل اسم الدخول وكلمة المرور لبوابة admin.earthlink.iq", "#FBBF24");
  } else {
    if (isFtthUrl(lEl.value) || (typeof isEarthlinkUrl === "function" && isEarthlinkUrl(lEl.value))) {
      lEl.value = "https://reseller.nbtel.iq/api.php?action=login";
    }
    if (tkBox) tkBox.style.display = "none";
    setStatus("وضع SAS4: أدخل أي رابط بوابة SAS4 (دومين أو IP)", "#38BDF8");
  }
}

function decodeJwtPayload(jwt) {
  try {
    const parts = String(jwt || "").replace(/^Bearer\s+/i, "").trim().split(".");
    if (parts.length < 2) return null;
    const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const pad = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    const bin = atob(pad);
    const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch (_) { return null; }
}
function extractFtthAccountId(jwt) {
  const p = decodeJwtPayload(jwt) || {};
  const exactKeys = ["AccountId", "accountId", "account_id", "PartnerId", "partnerId", "partner_id", "contractor_id", "contractorId"];
  for (const k of exactKeys) {
    const v = p[k];
    if (v !== undefined && v !== null && String(v).trim() && String(v).trim() !== "null") {
      return String(v).trim();
    }
  }
  for (const [k, v] of Object.entries(p)) {
    if (/^(account|partner|contractor)[_-]?id$/i.test(k) && v !== undefined && v !== null && String(v).trim() && String(v).trim() !== "null") {
      return String(v).trim();
    }
  }
  return "";
}
function resolveFtthAccountId(rawTok) {
  const jwt = rawTok || gs("sas4_token", "");
  const fromJwt = extractFtthAccountId(jwt);
  if (fromJwt) {
    localStorage.setItem("ftth_account_id", fromJwt);
    return fromJwt;
  }
  const p = decodeJwtPayload(jwt) || {};
  const saved = (localStorage.getItem("ftth_account_id") || "").trim();
  if (saved && saved === String(p.sub || "").trim()) {
    localStorage.removeItem("ftth_account_id");
    return "";
  }
  return saved || window._ftthDiscoveredPartnerId || "";
}

function isFtthJwtExpiring(jwt, bufferSec = 120) {
  const p = decodeJwtPayload(jwt);
  if (!p || !p.exp) return false;
  return (Date.now() / 1000) >= (Number(p.exp) - bufferSec);
}
function normalizeIsoDate(iso) {
  if (!iso || iso === "null") return "—";
  return String(iso).replace("T", " ").replace(/\.\d+Z?$/, "").replace(/Z$/, "").slice(0, 19);
}
function computeDaysLeftFromIso(iso) {
  if (!iso || iso === "—") return 0;
  const t = Date.parse(String(iso).replace(" ", "T"));
  if (!Number.isFinite(t)) return 0;
  return Math.max(0, Math.ceil((t - Date.now()) / 86400000));
}
function ftthExtractErr(res, fallback = "فشلت العملية") {
  if (!res) return fallback;
  const j = res.json;
  if (j) {
    if (j.error_description) return j.error_description;
    if (j.message) return j.message;
    if (j.title) return j.title;
    if (j.detail) return j.detail;
    if (Array.isArray(j.errors) && j.errors.length) {
      const e0 = j.errors[0];
      return typeof e0 === "string" ? e0 : (e0.message || e0.errorMessage || JSON.stringify(e0));
    }
    if (j.errors && typeof j.errors === "object") {
      const vals = Object.values(j.errors).flat();
      if (vals.length) return String(vals[0]);
    }
    if (j.error && typeof j.error === "string") return j.error;
  }
  return (res.text && res.text.trim().slice(0, 180)) || `${fallback} (HTTP ${res.status || 0})`;
}

let _ftthAuthPromise = null;
window._ftthLastError = "";

async function ftthProxyFetch(method, targetUrl, headersExtra = {}, body = null) {
  let proxy = (gs("sas4_proxy", "") || "").trim().replace(/\/+$/, "");
  if (!/^https?:\/\//i.test(proxy)) proxy = "https://flat-flower-e68bsas4-proxy.haronmardin.workers.dev";
  const h = Object.assign({
    "Accept": "application/json, text/plain, */*",
    "X-Target-Url": targetUrl,
    "X-Client-App": FTTH_CLIENT_APP,
    "X-User-Role": FTTH_USER_ROLE
  }, headersExtra);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  const opts = { method, headers: h, signal: ctrl.signal, cache: "no-store" };
  if (method !== "GET" && method !== "HEAD" && body !== null && body !== undefined) {
    opts.body = body;
  }
  try {
    const res = await fetch(proxy + "/proxy", opts);
    clearTimeout(timer);
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch (_) {}
    return { ok: res.ok, status: res.status, text, json };
  } catch (e) {
    clearTimeout(timer);
    return { ok: false, status: 0, text: e.name === "AbortError" ? "انتهت مهلة الاتصال بالسيرفر (Timeout)" : (e.message || "خطأ في الاتصال"), json: null };
  }
}

async function ftthRefreshAccessToken() {
  const rt = localStorage.getItem("ftth_refresh_token") || "";
  if (!rt) return false;
  const base = normalizeFtthBase(gs("sas4_login_url", FTTH_ORIGIN));
  const attempts = [
    [base + "/auth/Contractor/token", ""],
    [base + "/auth/Contractor/token", "earthlink-portals"],
    ["https://sso.ftth.iq/auth/realms/Partners/protocol/openid-connect/token", "earthlink-portals"]
  ];
  for (const [ep, cid] of attempts) {
    const form = new URLSearchParams({
      grant_type: "refresh_token", scope: "openid profile", refresh_token: rt, client_id: cid
    }).toString();
    const r = await ftthProxyFetch("POST", ep, { "Content-Type": "application/x-www-form-urlencoded" }, form);
    if (r.ok && r.json && r.json.access_token) {
      const at = r.json.access_token.trim();
      const nrt = (r.json.refresh_token || rt).trim();
      ss("sas4_token", at);
      localStorage.setItem("ftth_refresh_token", nrt);
      const accId = extractFtthAccountId(at);
      if (accId) localStorage.setItem("ftth_account_id", accId);
      window._ftthLastError = "";
      return true;
    }
  }
  return false;
}

async function ftthReloginWithSavedCreds() {
  const u = (gs("sas4_user", "") || "").trim();
  const p = gs("sas4_pass", "") || "";
  if (!u || !p) return false;
  const base = normalizeFtthBase(gs("sas4_login_url", FTTH_ORIGIN));
  const attempts = [
    [base + "/auth/Contractor/token", ""],
    [base + "/auth/Contractor/token", "earthlink-portals"],
    ["https://sso.ftth.iq/auth/realms/Partners/protocol/openid-connect/token", "earthlink-portals"]
  ];
  for (const [ep, cid] of attempts) {
    const form = new URLSearchParams({
      grant_type: "password", scope: "openid profile", username: u, password: p, client_id: cid
    }).toString();
    const r = await ftthProxyFetch("POST", ep, { "Content-Type": "application/x-www-form-urlencoded" }, form);
    if (r.ok && r.json && r.json.access_token && !r.json.second_factor_required) {
      const at = r.json.access_token.trim();
      const rt = (r.json.refresh_token || "").trim();
      ss("sas4_token", at);
      if (rt) localStorage.setItem("ftth_refresh_token", rt); localStorage.setItem("ftth_refresh_user", user);
      const accId = extractFtthAccountId(at);
      if (accId) localStorage.setItem("ftth_account_id", accId);
      window._ftthLastError = "";
      return true;
    }
  }
  return false;
}

async function ftthEnsureToken(forceRefresh = false) {
  let tok = gs("sas4_token", "");
  if (!forceRefresh && tok && !isFtthJwtExpiring(tok, 90)) return tok;
  if (!_ftthAuthPromise) {
    _ftthAuthPromise = (async () => {
      if (await ftthRefreshAccessToken()) return gs("sas4_token", "");
      if (await ftthReloginWithSavedCreds()) return gs("sas4_token", "");
      window._ftthLastError = "انتهت جلسة FTTH وتعذر تجديدها تلقائياً — أعد تسجيل الدخول";
      return "";
    })().finally(() => { _ftthAuthPromise = null; });
  }
  return await _ftthAuthPromise;
}

async function ftthApiReq(method, path, bodyObj = null, isFormData = false, retryAuth = true) {
  if (typeof window.haronAssertLicenseForApi === "function" && !(await window.haronAssertLicenseForApi())) {
    return { ok: false, status: 403, json: null, text: "انتهى اشتراك التطبيق — جدّد الاشتراك للمتابعة" };
  }
  const tok = await ftthEnsureToken(false);
  if (!tok) return { ok: false, status: 401, json: null, text: window._ftthLastError || "انتهت جلسة FTTH — أعد تسجيل الدخول" };
  const base = normalizeFtthBase(gs("sas4_login_url", FTTH_ORIGIN));
  const fullUrl = /^https?:\/\//i.test(path) ? path : (base + "/" + path.replace(/^\/+/, ""));
  const headers = { "Authorization": "Bearer " + tok };
  let body = null;
  if (isFormData) {
    body = bodyObj;
  } else if (bodyObj !== null && bodyObj !== undefined) {
    headers["Content-Type"] = "application/json; charset=utf-8";
    body = typeof bodyObj === "string" ? bodyObj : JSON.stringify(bodyObj);
  }
  const r = await ftthProxyFetch(method, fullUrl, headers, body);
  if (r.status === 401 && retryAuth) {
    const newTok = await ftthEnsureToken(true);
    if (newTok) return ftthApiReq(method, path, bodyObj, isFormData, false);
  }
  if (r.ok && Array.isArray(r.json)) r.json = { items: r.json };
  return r;
}
function ftthApiGet(path) { return ftthApiReq("GET", path, null, false); }
function ftthApiPostJson(path, obj) { return ftthApiReq("POST", path, obj || {}, false); }
function ftthApiPostEmpty(path) { return ftthApiReq("POST", path, "", false); }
function ftthApiPutJson(path, obj) { return ftthApiReq("PUT", path, obj || {}, false); }

async function ftthCompressImage(file) {
  return new Promise(resolve => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const maxDim = 1280;
      let w = img.width, h = img.height;
      if (w > maxDim || h > maxDim) {
        const sc = Math.min(maxDim / w, maxDim / h);
        w = Math.round(w * sc); h = Math.round(h * sc);
      }
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      c.getContext("2d").drawImage(img, 0, 0, w, h);
      c.toBlob(b => resolve(b || file), "image/jpeg", 0.78);
    };
    img.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
    img.src = url;
  });
}
async function ftthUploadFile(blob, fileName) {
  const fd = new FormData();
  fd.append("file", blob, fileName || "upload.jpg");
  const r = await ftthApiReq("POST", "files", fd, true);
  const id = (r.json && (r.json.id || (r.json.model && r.json.model.id))) || "";
  if (r.ok && id) return { ok: true, id: String(id).trim() };
  return { ok: false, error: ftthExtractErr(r, "فشل رفع الملف") };
}

async function ftthLogin(lurl, user, pass, silent = false) {
  const cleanUrl = (lurl || FTTH_ORIGIN).trim();
  const base = normalizeFtthBase(cleanUrl);
  const manualTok = (document.getElementById("ftthManualToken")?.value || "").trim().replace(/^Bearer\s+/i, "");

  if (manualTok && manualTok.split(".").length >= 2) {
    const accId = extractFtthAccountId(manualTok);
    localStorage.setItem("sas4_portal_type", "ftth");
    ss("sas4_token", manualTok); ss("sas4_api_base", base);
    if (accId) localStorage.setItem("ftth_account_id", accId);
    upsertSavedPage(cleanUrl, base, user || "FTTH", pass, "ftth");
    updatePortalBrandBadge();
    return { ok: true, msg: "تم تفعيل جلسة FTTH بالتوكن بنجاح" };
  }
  if (localStorage.getItem("ftth_refresh_token") && localStorage.getItem("ftth_refresh_user") === user) {
    if (await ftthRefreshAccessToken()) {
      localStorage.setItem("sas4_portal_type", "ftth");
      ss("sas4_api_base", base);
      upsertSavedPage(cleanUrl, base, user, pass, "ftth");
      updatePortalBrandBadge();
      return { ok: true, msg: "تم استعادة جلسة FTTH" };
    }
  }
  if (!user || !pass) return { ok: false, msg: "أدخل اسم المستخدم وكلمة المرور لـ FTTH (أو الصق التوكن)." };

  const attempts = [
    [base + "/auth/Contractor/token", ""],
    [base + "/auth/Contractor/token", "earthlink-portals"],
    ["https://sso.ftth.iq/auth/realms/Partners/protocol/openid-connect/token", "earthlink-portals"]
  ];
  let lastErr = "تعذر تسجيل الدخول لبوابة FTTH";
  for (const [ep, cid] of attempts) {
    const form = new URLSearchParams({
      grant_type: "password", scope: "openid profile", username: user, password: pass, client_id: cid
    }).toString();
    try {
      const r = await ftthProxyFetch("POST", ep, { "Content-Type": "application/x-www-form-urlencoded" }, form);
      if (r.ok && r.json && r.json.access_token) {
        if (r.json.second_factor_required) {
          return { ok: false, msg: "الحساب يتطلب تحقق ثنائي (2FA) — الصق Access Token من متصفح admin.ftth.iq بالأسفل." };
        }
        const at = r.json.access_token.trim();
        const rt = (r.json.refresh_token || "").trim();
        const accId = extractFtthAccountId(at);
        localStorage.setItem("sas4_portal_type", "ftth");
        ss("sas4_token", at);
        localStorage.setItem("ftth_refresh_token", rt); localStorage.setItem("ftth_refresh_user", user);
        if (accId) localStorage.setItem("ftth_account_id", accId);
        ss("sas4_api_base", base);
        upsertSavedPage(cleanUrl, base, user, pass, "ftth");
        if (typeof Sas4License !== "undefined" && typeof Sas4License.reportPortalLogin === "function") {
          Sas4License.reportPortalLogin(cleanUrl || base, user).then(pr => {
            if (pr && pr.revoked && typeof openLicenseModal === "function") {
              if (typeof setLicFeedback === "function") setLicFeedback(pr.message, "#FCA5A5");
              openLicenseModal(false);
            }
          });
        }
        updatePortalBrandBadge();
        return { ok: true, msg: "تم تسجيل الدخول إلى FTTH بنجاح" };
      } else if (r.json) {
        const d = r.json.error_description || r.json.message || r.json.error || "";
        if (d) lastErr = d;
      }
    } catch (e) { lastErr = e.message || lastErr; }
  }
  return { ok: false, msg: lastErr };
}

function updatePortalBrandBadge() {
  const isF = isFtthMode();
  const bt = document.querySelector(".brand-title");
  if (bt) bt.textContent = isF ? "HARON NET • FTTH" : "HARON NET • SAS4";
  const chrome = document.getElementById("ftthDashChrome");
  const debt = document.getElementById("debtCard");
  const ptsUnit = document.getElementById("mPointsUnit");
  const debtPill = document.getElementById("sortDebtPill");
  if (chrome) chrome.style.display = isF ? "block" : "none";
  if (debt) debt.style.display = "flex";
  if (ptsUnit) ptsUnit.style.display = isF ? "none" : "inline";
  if (debtPill) debtPill.style.display = isF ? "none" : "";
}

function renderFtthChrome() {
  const box = document.getElementById("ftthDashChrome");
  const zMount = document.getElementById("ftthZonesMount");
  const debtEl = document.getElementById("debtCard");
  if (debtEl) debtEl.style.display = "flex";
  if (!box) return;
  if (!isFtthMode()) {
    box.style.display = "none";
    if (zMount) zMount.innerHTML = "";
    return;
  }
  box.style.display = "block";
  const ex = ftthLastExtra || {};
  const badge = (n, col) => n > 0 ? `<span class="ftth-badge" style="background:${col}">${n}</span>` : "";

  const _ftthAnyErr = window._ftthLastError || window._ftthMetricsError;
  const errHtml = _ftthAnyErr
    ? `<div style="background:var(--m-red-bg);border:1px solid #EF444466;border-radius:12px;padding:10px;margin-bottom:8px;font-size:12px;color:#FCA5A5">
        <div style="font-weight:800;margin-bottom:6px">⚠ ${escHtml(_ftthAnyErr)}</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
          <button type="button" class="btn btn-sm btn-amber" onclick="window._ftthLastError='';window._ftthMetricsError='';refreshAll()">↻ إعادة المحاولة</button>
          <button type="button" class="btn btn-sm btn-ghost" onclick="logout();location.reload()">تسجيل الخروج</button>
        </div>
      </div>`
    : "";

  const openT = Number(ex.openTasks || 0);
  const doneT = Number(ex.completedTasks || 0);
  const openR = Number(ex.openRequests || 0);
  const comm = Math.round(Number(ex.commission || 0)).toLocaleString("en-US");
  const rev = Math.round(Number(ex.monthRevenue || 0)).toLocaleString("en-US");
  const pName = ex.partnerName || "بوابة وكيل FTTH";

  box.innerHTML = errHtml + `
    <div class="ftth-info-strip" style="text-align:right;padding:10px 12px">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px">
        <span style="font-size:13px;font-weight:800;color:var(--m-text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">🌐 ${escHtml(pName)}</span>
        <span style="flex:0 0 auto;font-size:11.5px;font-weight:800;background:var(--m-green-bg);color:#34D399;border:1px solid #10B98155;padding:3px 9px;border-radius:99px" dir="ltr">إيراد الشهر: ${rev} IQD</span>
      </div>
      <div style="font-size:11.5px;color:var(--m-muted);text-align:center">المهام المفتوحة: <b style="color:var(--m-text-sub)">${openT}</b> (مكتملة ${doneT}) · الطلبات: <b style="color:var(--m-text-sub)">${openR}</b> · العمولة: <b style="color:var(--m-text-sub)" dir="ltr">${comm} IQD</b></div>
    </div>
    <div class="ftth-pills-row">
      <button type="button" class="ftth-act-pill" onclick="openFtthOnboardingModal()"><span>＋</span><span>إضافة مشترك</span></button>
      <button type="button" class="ftth-act-pill" onclick="openFtthTasksModal()"><span>🔧</span><span>مهام التوصيل</span>${badge(openT, "#0284C7")}</button>
      <button type="button" class="ftth-act-pill" onclick="openFtthTicketsModal()"><span>🎫</span><span>التذاكر</span></button>
      <button type="button" class="ftth-act-pill" onclick="openFtthRequestsModal()"><span>📋</span><span>الطلبات</span>${badge(openR, "#9333EA")}</button>
      <button type="button" class="ftth-act-pill" onclick="openFtthWalletModal()"><span>💳</span><span>المحفظة</span></button>
      <button type="button" class="ftth-act-pill" onclick="openFtthNotifModal()"><span>🔔</span><span>الإشعارات</span>${badge(ex.unreadNotif, "#E11D48")}</button>
      <button type="button" class="ftth-act-pill" onclick="if(typeof openFtthBundlesModal==='function')openFtthBundlesModal();else if(typeof openFtthOnboardingModal==='function')openFtthOnboardingModal()"><span>⚡</span><span>باقات FTTH</span></button>
      <button type="button" class="ftth-act-pill" onclick="if(window.openFtthTeamModal)openFtthTeamModal()"><span>👥</span><span>فريقي</span></button>
    </div>
  `;

  if (zMount) {
    const zCounts = new Map();
    if (Array.isArray(ex.zones)) ex.zones.forEach(z => { if (z?.name) zCounts.set(z.name, 0); });
    if (Array.isArray(allSubs)) {
      allSubs.forEach(s => {
        const zn = String(s.nas || "").trim();
        if (zn) zCounts.set(zn, (zCounts.get(zn) || 0) + 1);
      });
    }
    const sortedZones = Array.from(zCounts.entries()).sort((a, b) => (b[1] - a[1]) || a[0].localeCompare(b[0]));
    if (sortedZones.length) {
      const totalCnt = Array.isArray(allSubs) ? allSubs.length : 0;
      zMount.innerHTML = `<div class="ftth-zones-row" style="margin:6px 0 4px">
        <button type="button" class="ftth-zchip ${!window.ftthSelectedZone ? 'on' : ''}" onclick="setFtthZoneFilter('')">كل المناطق (${totalCnt})</button>
        ${sortedZones.map(([zName, cnt]) => {
          const active = window.ftthSelectedZone === zName ? "on" : "";
          return `<button type="button" class="ftth-zchip ${active}" onclick="setFtthZoneFilter('${escHtml(zName)}')">${escHtml(zName)} (${cnt})</button>`;
        }).join("")}
      </div>`;
    } else {
      zMount.innerHTML = "";
    }
  }
}

function setFtthZoneFilter(zName) {
  window.ftthSelectedZone = zName || "";
  window.ftthSelectedFat = "";
  renderFtthChrome();
  if (typeof renderList === "function") renderList();
  if (typeof window.ftthEnsureOfficialFats === "function") window.ftthEnsureOfficialFats(window.ftthSelectedZone);
  if (typeof window.__haronRefreshFatBar === "function") window.__haronRefreshFatBar();
  if (typeof window.ftthStartMetaIndexer === "function") window.ftthStartMetaIndexer();
}

window._ftthMetricsError = "";
window._ftthDiscoveredPartnerId = "";

function ftthSyncMetricsFromSubs(list) {
  if (!Array.isArray(list) || !list.length) return;
  const elTot = document.getElementById("mTotal");
  const curTot = elTot ? elTot.textContent.trim() : "";
  if (curTot && curTot !== "—" && curTot !== "-" && curTot !== "0") return;
  let online = 0, active = 0, expired = 0, expiring = 0;
  list.forEach(s => {
    if (s.isOnline) online++;
    if (s.isActive) {
      active++;
      if (Number(s.days || 0) <= 3) expiring++;
    } else if (s.profile !== "بدون اشتراك") {
      expired++;
    }
  });
  const setTxt = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = String(v); };
  setTxt("mTotal", list.length);
  setTxt("mOnline", online);
  setTxt("mActive", active);
  setTxt("mOffline", Math.max(0, active - online));
  setTxt("mExpired", expired);
  setTxt("mExpiring", expiring);
}

async function ftthSafeGet(path) {
  try {
    let r = await ftthApiGet(path);
    if (!r.ok && (r.status === 0 || r.status >= 500)) {
      await new Promise(res => setTimeout(res, 600));
      r = await ftthApiGet(path);
    }
    return r;
  } catch (e) {
    return { ok: false, status: 0, text: e.message || "خطأ محلي", json: null };
  }
}

async function ftthLoadMetrics() {
  try {
    updatePortalBrandBadge();
    window._ftthMetricsError = "";
    const tok = await ftthEnsureToken(false);
    if (!tok) {
      window._ftthMetricsError = window._ftthLastError || "انتهت جلسة FTTH — أعد تسجيل الدخول";
      renderFtthChrome();
      return;
    }

    const accId = (typeof resolveFtthAccountId === "function" ? resolveFtthAccountId(tok) : "")
      || window._ftthDiscoveredPartnerId || "";

    const [rDash, rWal, rCust] = await Promise.all([
      ftthSafeGet("partners/dashboard/summary?hierarchyLevel=1"),
      accId ? ftthSafeGet("partners/" + encodeURIComponent(accId) + "/wallets/balance") : Promise.resolve({ ok: false, status: 0 }),
      ftthSafeGet("customers?pageSize=1&pageNumber=1")
    ]);

    if (rDash.ok || rCust.ok) {
      const dRoot = (rDash.ok && rDash.json && (rDash.json.model || rDash.json)) || {};
      const subsObj = dRoot.subscriptions || {};
      const custObj = dRoot.customers || {};
      const realTotal = (rCust.ok && rCust.json && rCust.json.totalCount) ? Number(rCust.json.totalCount) : 0;
      const total = Math.max(Number(subsObj.totalCount || custObj.totalCount || 0), realTotal);
      const active = Number(subsObj.totalActive || custObj.totalActive || 0);
      const online = Number(subsObj.totalOnline || 0);
      const expired = Number(subsObj.totalExpired || custObj.totalInactive || 0);
      const expiring = Number(subsObj.totalExpiring || custObj.totalExpiring || 0);

      const setTxt = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = String(v); };
      setTxt("mTotal", total);
      setTxt("mOnline", online);
      setTxt("mActive", active);
      setTxt("mOffline", Math.max(0, active - online));
      setTxt("mExpired", expired);
      setTxt("mExpiring", expiring);
    } else {
      const fail = rDash.status ? rDash : rCust;
      window._ftthMetricsError = `تعذر جلب إحصائيات اللوحة (HTTP ${fail.status || 0}): ${ftthExtractErr(fail, "أعد المحاولة")}`;
      if (Array.isArray(allSubs) && allSubs.length) ftthSyncMetricsFromSubs(allSubs);
    }

    if (rWal.ok && rWal.json) {
      const wm = rWal.json.model || rWal.json || {};
      const bal = Number(wm.balance || 0);
      const comm = Number(wm.commission || 0);
      const cur = wm.currency || "IQD";
      ftthLastExtra.partnerId = accId;
      ftthLastExtra.balance = bal;
      ftthLastExtra.commission = comm;
      ftthLastExtra.totalCredit = Number(wm.totalCredit || 0);
      ftthLastExtra.remainingCredit = Number(wm.remainingCredit || 0);
      ftthLastExtra.currency = cur;
      const bEl = document.getElementById("mBalance");
      const pEl = document.getElementById("mPoints");
      if (bEl) bEl.textContent = fmtIqdNum(bal, cur);
      if (pEl) pEl.textContent = "0";
    } else if (!accId) {
      const bEl = document.getElementById("mBalance");
      if (bEl && bEl.textContent.trim() === "—") bEl.textContent = "—";
    }

    renderFtthChrome();

    // المرحلة 2: البيانات الإضافية (اسم الوكيل، الإيرادات، المهام، الطلبات، الإشعارات، المناطق)
    const [fromGmt, toGmt] = ftthMonthRangeGmt();
    Promise.all([
      accId ? ftthSafeGet("partners/" + encodeURIComponent(accId)) : Promise.resolve({ ok: false }),
      ftthSafeGet(`transactions/revenue/statistics?createdAt.from=${encodeURIComponent(fromGmt)}&createdAt.to=${encodeURIComponent(toGmt)}`),
      ftthSafeGet("tasks/summary?hierarchyLevel=1"),
      ftthSafeGet("requests/summary?hierarchyLevel=1"),
      ftthSafeGet("notifications?onlyUnreadNotifications=true&pageSize=1&pageNumber=1"),
      ftthSafeGet("locations/zones")
    ]).then(([rPart, rRev, rTasks, rReqs, rNotif, rZones]) => {
      const tm = (rTasks.ok && rTasks.json && rTasks.json.model) ? rTasks.json.model : {};
      let openReqs = 0;
      if (rReqs.ok && rReqs.json && Array.isArray(rReqs.json.items)) {
        rReqs.json.items.forEach(x => { openReqs += Number(x.totalOpen || 0); });
      }
      const zones = [];
      if (rZones.ok && rZones.json && Array.isArray(rZones.json.items)) {
        rZones.json.items.forEach(x => {
          const s = x && x.self;
          if (s && s.id) zones.push({ id: String(s.id).trim(), name: String(s.displayValue || s.id).trim() });
        });
      }
      if (rPart.ok && rPart.json && rPart.json.model && rPart.json.model.name) ftthLastExtra.partnerName = rPart.json.model.name;
      if (rRev.ok && rRev.json && rRev.json.model && rRev.json.model.totalRevenue) ftthLastExtra.monthlyRevenue = Number(rRev.json.model.totalRevenue.value || 0);
      ftthLastExtra.openTasks = Number(tm.totalOpen || 0);
      ftthLastExtra.completedTasks = Number(tm.totalCompleted || 0);
      ftthLastExtra.dueToday = Number(tm.totalDueToday || 0);
      ftthLastExtra.openRequests = openReqs;
      ftthLastExtra.unreadNotif = Number((rNotif.ok && rNotif.json && rNotif.json.totalCount) || 0);
      if (zones.length) ftthLastExtra.zones = zones;
      renderFtthChrome();
    }).catch(() => {});
  } catch (e) {
    window._ftthMetricsError = "خطأ في ftthLoadMetrics: " + (e && e.message ? e.message : String(e));
    renderFtthChrome();
  }
}

function ftthExtractItems(j) {
  if (!j) return null;
  if (Array.isArray(j.items)) return j.items;
  if (j.model && Array.isArray(j.model.items)) return j.model.items;
  if (Array.isArray(j.data)) return j.data;
  return null;
}

async function ftthFetchPaginated(pathBuilder, maxPages = 20) {
  const out = [];
  let pageSize = 50, first = null, firstItems = null;
  for (const ps of [50, 25, 10]) {
    const r = await ftthApiGet(pathBuilder(ps, 1));
    if (r.status === 401) break;
    const arr = r.ok ? ftthExtractItems(r.json) : null;
    if (arr) { pageSize = ps; first = r.json; firstItems = arr; break; }
  }
  if (!first || !firstItems) return out;
  const total = Number(first.totalCount || 0);
  out.push(...firstItems);
  if (firstItems.length < pageSize) return out;
  if (total > 0) {
    if (out.length >= total) return out;
    const totalPages = Math.min(maxPages, Math.ceil(total / pageSize));
    const CONC = 4;
    for (let pg = 2; pg <= totalPages; pg += CONC) {
      const batch = [];
      for (let k = pg; k < pg + CONC && k <= totalPages; k++) {
        batch.push(ftthApiGet(pathBuilder(pageSize, k)));
      }
      const resList = await Promise.all(batch);
      let stop = false;
      for (const r of resList) {
        const items = r.ok ? ftthExtractItems(r.json) : null;
        if (!items || !items.length) { stop = true; break; }
        out.push(...items);
        if (items.length < pageSize) { stop = true; break; }
      }
      if (stop || out.length >= total) break;
    }
    return out;
  }
  let page = 2;
  while (page <= maxPages) {
    const r = await ftthApiGet(pathBuilder(pageSize, page));
    const items = r.ok ? ftthExtractItems(r.json) : null;
    if (!items || !items.length) break;
    out.push(...items);
    if (items.length < pageSize) break;
    page++;
  }
  return out;
}

let _ftthOnlineBusy = false;
let _ftthLastOnlineMap = {};
async function ftthFetchOnlineMap() {
  if (_ftthOnlineBusy) return { _failed: true };
  const _tk = await ftthEnsureToken(false);
  if (!_tk) return { _failed: true };
  _ftthOnlineBusy = true;
  try {
    const items = await ftthFetchPaginated(
      (ps, pg) => `sessions?pageSize=${ps}&pageNumber=${pg}&sortCriteria.property=username&sortCriteria.direction=asc&status=0&hierarchyLevel=1`,
      12
    );
    const om = {};
    const nowSec = Date.now() / 1000;
    items.forEach(o => {
      const custId = Number((o.customer && o.customer.id) || (o.subscription && o.subscription.id) || 0);
      if (!custId) return;
      const dnB = Number(o.totalDownloadedBytes || 0);
      const upB = Number(o.totalUploadedBytes || 0);
      let dn = 0, up = 0;
      const prev = ftthTrafficSnaps[custId];
      if (prev) {
        const dt = nowSec - prev.t;
        if (dt >= 0.8 && dt <= 60) {
          const dDn = Math.max(0, dnB - prev.dnB);
          const dUp = Math.max(0, upB - prev.upB);
          dn = dDn > 0 ? (dDn * 8) / (dt * 1e6) : prev.dn * 0.5;
          up = dUp > 0 ? (dUp * 8) / (dt * 1e6) : prev.up * 0.5;
        }
      }
      ftthTrafficSnaps[custId] = { dnB, upB, t: nowSec, dn, up };
      om[custId] = {
        rad: Number((o.subscription && o.subscription.id) || 0),
        ip: o.ipAddress || "",
        mac: o.macAddress || "",
        nas: (o.zone && o.zone.displayValue) || "",
        uptime: Number(o.sessionTimeInSeconds || 0),
        dnBytes: dnB, upBytes: upB, traffic: dnB + upB,
        startedAt: normalizeIsoDate(o.startedAt),
        dn, up
      };
    });
    _ftthLastOnlineMap = om;
    return om;
  } finally {
    _ftthOnlineBusy = false;
  }
}

async function ftthLoadSubs(silent = false) {
  const el = document.getElementById("subsList");
  if (!silent) el.innerHTML = '<div class="card" style="text-align:center;color:var(--m-muted)">جاري جلب مشتركي FTTH...</div>';
  const tok = await ftthEnsureToken(false);
  if (!tok) { renderFtthChrome(); renderList(); return; }

  // المرحلة 1: جلب الاشتراكات الفعالة والمنتهية والجلسات وعرض القائمة فوراً
  const [actItems, expItems, om] = await Promise.all([
    ftthFetchPaginated((ps, pg) => `subscriptions?pageSize=${ps}&pageNumber=${pg}&sortCriteria.property=expires&sortCriteria.direction=asc&status=Active&hierarchyLevel=1`, 20),
    ftthFetchPaginated((ps, pg) => `subscriptions?pageSize=${ps}&pageNumber=${pg}&sortCriteria.property=expires&sortCriteria.direction=asc&status=Expired&hierarchyLevel=1`, 20),
    ftthFetchOnlineMap()
  ]);

  let combined = [...actItems, ...expItems];
  if (!combined.length) {
    combined = await ftthFetchPaginated((ps, pg) => `subscriptions?pageSize=${ps}&pageNumber=${pg}&sortCriteria.property=expires&sortCriteria.direction=asc&hierarchyLevel=1`, 20);
  }
  const seen = new Set(), seenCust = new Set(), out = [];
  combined.forEach(o => {
    const custObj = o.customer || {};
    const selfObj = o.self || {};
    const custId = Number(custObj.id || selfObj.id || 0);
    const subId = String(selfObj.id || "");
    const uniq = subId || String(custId);
    if (!custId || seen.has(uniq)) return;
    seen.add(uniq); seenCust.add(custId);
    if (subId) ftthSubIdMap[custId] = subId;
    if (!window._ftthDiscoveredPartnerId && o.partner && o.partner.id) window._ftthDiscoveredPartnerId = String(o.partner.id).trim();

    const devObj = o.deviceDetails || {};
    const username = String(o.username || devObj.username || custId).trim();
    const fullName = String(custObj.displayValue || username).trim();
    const zone = (o.zone && o.zone.displayValue) || "";
    const zoneId = (o.zone && o.zone.id) || "";
    if (zone) ftthZoneMap[custId] = zone;
    if (zoneId) ftthZoneIdMap[custId] = String(zoneId);

    const services = Array.isArray(o.services) ? o.services : [];
    const planName = (services[0] && (services[0].displayValue || services[0].id)) || (o.bundle && o.bundle.displayValue) || "FTTH";
    ftthIsTrialMap[custId] = subId.toUpperCase().startsWith("T") || planName.includes("تجريبي") || String(o.type || "").toLowerCase().includes("trial");
    const isActive = String(o.status || "").toLowerCase() === "active";
    const expStr = normalizeIsoDate(o.expires);
    const lv = om[custId];
    const isOnline = !!(o.hasActiveSession || o.isOnline || o.activeSession || lv);

    const _pickF = (obj, keys) => {
      if (!obj || typeof obj !== "object") return "";
      for (const k of keys) {
        const v = obj[k];
        if (!v) continue;
        if (typeof v === "string" && v.trim()) return v.trim();
        if (typeof v === "object") {
          const nv = v.displayValue || v.name || v.value || v.number || v.phoneNumber || v.code || "";
          if (String(nv).trim()) return String(nv).trim();
        }
      }
      return "";
    };
    const subPhone = _pickF(o, ["mobile","phoneNumber","phone","primaryPhone","contactNumber","mobileNumber"])
      || _pickF(custObj, ["mobile","phoneNumber","phone","primaryPhone","contactNumber"]);
    const subFat = _pickF(devObj, ["fat","fatInfo","fatName","fatCode"])
      || _pickF(o, ["fat","fatInfo","fatName","fatCode"])
      || _pickF(o.networkDetails, ["fat","fatInfo","fatName"])
      || _pickF(o.address, ["fat","fatInfo","fatName"]);
    const subFdt = _pickF(devObj, ["fdt","fdtInfo","fdtName"]) || _pickF(o, ["fdt","fdtInfo","fdtName"]);
    const subPole = _pickF(devObj, ["pole","poleName"]) || _pickF(o, ["pole","poleName"]);
    const subAddr = _pickF(o, ["address","addressText","location"]) || _pickF(custObj, ["address"]);
    const subOnu = _pickF(devObj, ["serialNumber","onuSerial","serial"]) || _pickF(o, ["onuSerial"]);
    out.push({
      id: custId, username, fullName, initial: fullName.charAt(0) || "ف",
      phone: subPhone, fat: subFat, fdt: subFdt, pole: subPole, address: subAddr, onuSerial: subOnu,
      profile: planName, expiration: expStr,
      days: isActive ? computeDaysLeftFromIso(o.expires) : 0,
      isOnline, isActive,
      traffic: lv ? lv.traffic : 0, loan: 0,
      rad: lv ? lv.rad : Number(subId || 0),
      ip: (lv && lv.ip) || o.ipAddress || "",
      mac: (lv && lv.mac) || o.macAddress || "",
      nas: (lv && lv.nas) || zone,
      uptime: lv ? lv.uptime : 0,
      dn: lv ? lv.dn : 0, up: lv ? lv.up : 0,
      ftthSubId: subId, ftthZoneId: String(zoneId || "")
    });
  });

  if (out.length > 0) window._ftthLastError = "";
  allSubs = out;
  window.ftthHydrateCachedMeta();
  ftthSyncMetricsFromSubs(out);
  setTimeout(() => { if(window.ftthEnsureOfficialFats) window.ftthEnsureOfficialFats(''); if(window.ftthStartMetaIndexer) window.ftthStartMetaIndexer(); }, 250);
  renderFtthChrome();
  renderList();

  // المرحلة 2: إلحاق العملاء الجدد (بدون اشتراك فعّال) في الخلفية بدون تأخير العرض
  ftthFetchPaginated((ps, pg) => `customers?pageSize=${ps}&pageNumber=${pg}&sortCriteria.property=CreatedAt&sortCriteria.direction=desc`, 10)
    .then(allCust => {
      let added = 0;
      allCust.forEach(c => {
        const cid = Number(c && c.self && c.self.id || 0);
        if (!cid) return;
        const _pkC = (obj, keys) => {
          if (!obj || typeof obj !== "object") return "";
          for (const k of keys) {
            const v = obj[k];
            if (!v) continue;
            if (typeof v === "string" && v.trim()) return v.trim();
            if (typeof v === "object") {
              const nv = v.displayValue || v.name || v.value || v.number || v.phoneNumber || "";
              if (String(nv).trim()) return String(nv).trim();
            }
          }
          return "";
        };
        const cPhone = (typeof ftthExtractPhoneDeep === "function" ? ftthExtractPhoneDeep(c) : "") || _pkC(c, ["mobile","phoneNumber","phone","primaryPhone","contactNumber","mobileNumber"]);
        const cFat = (typeof ftthExtractFatDeep === "function" ? ftthExtractFatDeep(c) : "") || _pkC(c.deviceDetails, ["fat","fatInfo","fatName","fatCode"]) || _pkC(c, ["fat","fatInfo","fatName","fatCode"]);
        const cAddr = _pkC(c, ["address","addressText","location"]);
        if (seenCust.has(cid)) {
          const ex = allSubs.find(x => Number(x.id) === cid);
          if (ex) {
            if (!ex.phone && cPhone) { ex.phone = cPhone; added++; }
            if (!ex.fat && cFat) { ex.fat = cFat; added++; }
            if (!ex.address && cAddr) { ex.address = cAddr; }
          }
          return;
        }
        seenCust.add(cid);
        const fullName = String((c.self && c.self.displayValue) || c.fullName || cid).trim();
        const zone = (c.zone && c.zone.displayValue) || "";
        if (zone) ftthZoneMap[cid] = zone;
        allSubs.push({
          id: cid, username: String(cid), fullName, initial: fullName.charAt(0) || "م",
          phone: cPhone, fat: cFat, address: cAddr,
          profile: "بدون اشتراك", expiration: "—", days: 0,
          isOnline: false, isActive: false, traffic: 0, loan: 0,
          rad: 0, ip: "", mac: "", nas: zone, uptime: 0, dn: 0, up: 0,
          ftthSubId: "", ftthZoneId: String((c.zone && c.zone.id) || "")
        });
        added++;
      });
      if (added > 0) { if (window.ftthHydrateCachedMeta) window.ftthHydrateCachedMeta(); renderFtthChrome(); renderList(); if (window.__haronRefreshFatBar) window.__haronRefreshFatBar(); } if (window.ftthStartMetaIndexer) window.ftthStartMetaIndexer();
      if (allSubs.length > 0 && typeof Sas4License !== "undefined" && typeof Sas4License.claimReferralIfEligible === "function") {
        Sas4License.claimReferralIfEligible(gs("sas4_api_base") || FTTH_ORIGIN, gs("sas4_user"), allSubs.length);
      }
    }).catch(() => {});
}
function openFtthSheet(title, subtitle, bodyHtml) {
  const m = document.getElementById("ftthModal");
  if (!m) return;
  if (m.style.display !== "flex") {
    try { history.pushState({ ftthModal: true }, ""); } catch (_) {}
  }
  document.getElementById("ftthModalTitle").textContent = title || "FTTH";
  const subEl = document.getElementById("ftthModalSub");
  if (subEl) { subEl.textContent = subtitle || ""; subEl.style.display = subtitle ? "block" : "none"; }
  document.getElementById("ftthModalBody").innerHTML = bodyHtml || '<div class="meta" style="text-align:center;padding:24px">جاري التحميل...</div>';
  m.style.display = "flex";
}
function closeFtthSheet(fromPop = false) {
  const m = document.getElementById("ftthModal");
  if (!m || m.style.display === "none") return;
  m.style.display = "none";
  if (!fromPop && history.state && history.state.ftthModal) {
    try { history.back(); } catch (_) {}
  }
}
if (!window._ftthPopBound) {
  window._ftthPopBound = true;
  window.addEventListener("popstate", () => {
    const m = document.getElementById("ftthModal");
    if (m && m.style.display === "flex") closeFtthSheet(true);
  });
}

const _ftthDetCache = {};
const FTTH_DET_CACHE_TTL = 90000;

function _ftthEmptyDetData() {
  return { cust: {}, subs: [], mainSub: {}, wallet: {}, tasks: [], sched: [], audit: {}, tickets: [], allowedActions: [] };
}

function _setFtthDetSyncMsg(txt) {
  const bar = document.getElementById("ftthDetSyncBar");
  if (!bar) return;
  if (!txt) { bar.style.display = "none"; bar.textContent = ""; }
  else { bar.style.display = "block"; bar.textContent = txt; }
}

window.__haronRenderFtthDetail = function () {
  if (!_ftthDetState) return;
  if (_ftthDetState.tab === "device") renderFtthDeviceTab();
  else renderFtthInfoTab();
};

async function ftthOpenDetails(uid) {
  const s = allSubs.find(x => Number(x.id) === Number(uid)) || { id: uid, fullName: String(uid), username: String(uid) };
  const cached = _ftthDetCache[uid];
  const hasCache = !!(cached && cached.data);
  const isFresh = hasCache && (Date.now() - cached.ts < FTTH_DET_CACHE_TTL);

  _ftthDetState = {
    uid, s,
    subId: (cached && cached.subId) || ftthSubIdMap[uid] || s.ftthSubId || "",
    tab: "info",
    loaded: hasCache,
    data: hasCache ? Object.assign(_ftthEmptyDetData(), cached.data) : _ftthEmptyDetData(),
    dev: null, sig: null
  };

  const zoneTitle = ftthZoneMap[uid] || s.nas || "FTTH";
  const hostBox = (typeof window.__haronOpenDetailShell === "function")
    ? window.__haronOpenDetailShell({
        uid,
        title: s.fullName || s.username,
        subtitle: `@${s.username} · ${zoneTitle}`,
        infoLabel: "بيانات المشترك",
        devLabel: "جهاز ONT والإشارة",
        tabHandler: "switchFtthDetTab"
      })
    : null;

  if (hostBox) {
    hostBox.innerHTML = `
      <div id="ftthDetSyncBar" style="display:none;font-size:11.5px;color:#38BDF8;text-align:center;padding:6px 10px;margin-bottom:10px;background:rgba(14,165,233,0.1);border:1px solid rgba(56,189,248,0.28);border-radius:12px;font-weight:700"></div>
      <div id="ftthDetBody"></div>
    `;
  } else {
    openFtthSheet(s.fullName, `@${s.username} • ${zoneTitle}`, `
      <div class="det-tabs" style="margin-bottom:10px">
        <button id="ftthTabInfo" type="button" class="det-tab on" onclick="switchFtthDetTab('info')">المعلومات والاشتراك</button>
        <button id="ftthTabDev" type="button" class="det-tab" onclick="switchFtthDetTab('device')">جهاز ONT والإشارة</button>
      </div>
      <div id="ftthDetSyncBar" style="display:none;font-size:11.5px;color:#38BDF8;text-align:center;padding:4px 8px;margin-bottom:8px;background:#0B1E2E;border:1px solid var(--m-border);border-radius:8px"></div>
      <div id="ftthDetBody"></div>
    `);
  }

  renderFtthInfoTab();
  if (!isFresh) {
    _setFtthDetSyncMsg(hasCache ? "↻ جاري تحديث البيانات بالخلفية..." : "⏳ جاري جلب بيانات المشترك...");
    await loadFtthFullDetailData();
  }
}

function switchFtthDetTab(tab) {
  if (!_ftthDetState) return;
  _ftthDetState.tab = tab;
  if (typeof activeDetailTab !== "undefined") activeDetailTab = tab;
  document.getElementById("tabBtnInfo")?.classList.toggle("on", tab === "info");
  document.getElementById("tabBtnDev")?.classList.toggle("on", tab === "device");
  document.getElementById("ftthTabInfo")?.classList.toggle("on", tab === "info");
  document.getElementById("ftthTabDev")?.classList.toggle("on", tab === "device");
  if (tab === "info") renderFtthInfoTab();
  else renderFtthDeviceTab();
}

async function loadFtthFullDetailData() {
  const st = _ftthDetState;
  if (!st) return;
  const uid = st.uid;

  const [rCust, rSubs, rWal] = await Promise.all([
    ftthApiGet("customers/" + uid),
    ftthApiGet("customers/subscriptions?customerId=" + uid),
    ftthApiGet("customers/" + uid + "/wallets/balance")
  ]);
  if (_ftthDetState !== st) return;

  const subsArr = (rSubs.ok && rSubs.json && Array.isArray(rSubs.json.items)) ? rSubs.json.items : (st.data.subs || []);
  const mainSub = subsArr[0] || st.data.mainSub || {};
  const subId = st.subId || (mainSub.self && mainSub.self.id) || "";
  if (subId) { st.subId = String(subId); ftthSubIdMap[uid] = String(subId); }

  const custObj = (rCust.ok && rCust.json && rCust.json.model) || st.data.cust || {};
  const pc = custObj.primaryContact || {};
  const apiPhone = String(pc.mobile || custObj.primaryPhone || custObj.phone || "").trim();
  if (apiPhone && st.s && !st.s.phone) st.s.phone = apiPhone;

  st.data = Object.assign(_ftthEmptyDetData(), st.data, {
    cust: custObj,
    subs: subsArr,
    mainSub,
    wallet: (rWal.ok && rWal.json && rWal.json.model) || st.data.wallet || {}
  });
  st.loaded = true;
  _ftthDetCache[uid] = { ts: Date.now(), subId: st.subId, data: st.data };

  _setFtthDetSyncMsg("");
  if (st.tab === "info") renderFtthInfoTab();
  else renderFtthDeviceTab();

  Promise.all([
    ftthApiGet("customers/" + uid + "/tasks"),
    ftthApiGet("customers/" + uid + "/subscriptions/scheduled-changes"),
    ftthApiGet("audit-logs/summary?customerId=" + uid),
    ftthApiGet(`support/tickets?pageSize=10&pageNumber=1&sortCriteria.property=createdAt&sortCriteria.direction=desc&customerId=${uid}`),
    st.subId ? ftthApiGet(`subscriptions/allowed-actions?subscriptionIds=${encodeURIComponent(st.subId)}&customerId=${uid}`) : Promise.resolve({ ok: false })
  ]).then(([rTasks, rSched, rAudit, rTick, rAA]) => {
    let allowedActions = st.data.allowedActions || [];
    if (rAA.ok && rAA.json) {
      const m = rAA.json.model || rAA.json;
      if (Array.isArray(m.allowedActions)) allowedActions = m.allowedActions;
      else if (Array.isArray(rAA.json.items)) allowedActions = rAA.json.items;
    }
    st.data = Object.assign({}, st.data, {
      tasks: (rTasks.ok && rTasks.json && Array.isArray(rTasks.json.items)) ? rTasks.json.items : (st.data.tasks || []),
      sched: (rSched.ok && rSched.json && Array.isArray(rSched.json.items)) ? rSched.json.items : (st.data.sched || []),
      audit: (rAudit.ok && rAudit.json && rAudit.json.model) || st.data.audit || {},
      tickets: (rTick.ok && rTick.json && Array.isArray(rTick.json.items)) ? rTick.json.items : (st.data.tickets || []),
      allowedActions
    });
    _ftthDetCache[uid] = { ts: Date.now(), subId: st.subId, data: st.data };
    if (_ftthDetState === st && st.tab === "info") {
      const ae = document.activeElement;
      const body = document.getElementById("ftthDetBody");
      const editing = body && ae && body.contains(ae) && /^(INPUT|TEXTAREA|SELECT)$/i.test(ae.tagName);
      if (!editing) renderFtthInfoTab();
    }
  }).catch(() => {});
}

function renderFtthInfoTab() {
  const st = _ftthDetState;
  const box = document.getElementById("ftthDetBody");
  if (!st || !box) return;
  const { subId, data } = st;
  const s = (window.allSubs || []).find(x => Number(x.id) === Number(st.uid)) || st.s;
  const c = data.cust || {}, ms = data.mainSub || {}, w = data.wallet || {};
  const pc = c.primaryContact || {};
  const mobile = pc.mobile || c.primaryPhone || c.phone || "";
  if (mobile && !s.phone) s.phone = String(mobile).trim();
  const secPh = pc.secondaryPhone || "";
  const email = pc.email || "";

  const effPh = (typeof window.getEffectiveWebPhone === "function") ? window.getEffectiveWebPhone(s) : String(mobile || s.phone || "").trim();
  const hasPh = String(effPh).replace(/\D/g, "").length >= 7;

  const subStatus = ms.status || (s.isActive ? "Active" : "Expired");
  const isSuspended = String(subStatus).toLowerCase().includes("suspend");
  const zone = ftthZoneMap[st.uid] || (ms.zone && ms.zone.displayValue) || s.nas || "—";
  const addr = (c.address && (c.address.displayValue || c.address.address)) || c.addressText || "—";
  const tone = !s.isActive ? "red" : (Number(s.days) <= 5 ? "amber" : (s.isOnline ? "green" : "red"));
  const stTxt = s.isOnline ? "● متصل الآن" : (isSuspended ? "● معلّق" : (s.isActive ? "● غير متصل" : "● منتهي"));
  const stCls = s.isOnline ? "green" : (isSuspended ? "amber" : "red");
  const daysNum = s.isActive ? Math.max(0, Number(s.days || 0)) : 0;
  const daysPct = s.isActive ? Math.max(6, Math.min(100, Math.round((daysNum / 30) * 100))) : 0;

  const debtVal = Math.round(
    (window.HaronDebtEngine && typeof window.HaronDebtEngine.resolveEffectiveDebt === "function")
      ? window.HaronDebtEngine.resolveEffectiveDebt(st.uid, Number(s.loan || 0))
      : Number(s.loan || 0)
  );

  const schedHtml = data.sched.length
    ? data.sched.map(x => `<div class="ftth-mini-item"><b>${escHtml((x.plan && x.plan.displayValue) || x.type || "تغيير مجدول")}</b><small dir="ltr">${normalizeIsoDate(x.effectiveDate || x.createdAt)}</small></div>`).join("")
    : `<div class="meta">لا توجد تغييرات مجدولة</div>`;

  const tasksHtml = data.tasks.length
    ? data.tasks.map(t => `<div class="ftth-mini-item"><b>${escHtml((t.self && t.self.displayValue) || t.type || "مهمة")}</b><small>${escHtml((t.status && t.status.displayValue) || t.status || "—")} • ${normalizeIsoDate(t.createdAt)}</small></div>`).join("")
    : `<div class="meta">لا توجد مهام</div>`;

  const tickHtml = data.tickets.length
    ? data.tickets.map(t => `<div class="ftth-mini-item"><b>${escHtml((t.self && t.self.displayValue) || t.summary || "تذكرة")}</b><small>${escHtml(t.status || "—")} • ${normalizeIsoDate(t.createdAt)}</small></div>`).join("")
    : `<div class="meta">لا توجد تذاكر دعم</div>`;

  box.innerHTML = `
    <!-- 1. بطاقة البطل الكاملة (FTTH 1:1) -->
    <div class="card m3-det-hero">
      <div class="m3-det-hero-top">
        <div style="display:flex;align-items:center;gap:11px;min-width:0">
          <div class="m3-sub-av-wrap">
            <div class="mgr-avatar ${tone}" style="width:48px;height:48px;font-size:18px">${escHtml((s.fullName || s.username || "م").charAt(0))}</div>
            <span class="m3-sub-dot ${tone}"></span>
          </div>
          <div style="min-width:0">
            <div style="font-size:17px;font-weight:800;color:var(--m-text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escHtml(s.fullName || s.username)}</div>
            <div style="font-size:12px;color:var(--m-muted);margin-top:2px;cursor:pointer" dir="ltr" onclick="ftthSafeCopy('${escHtml(s.username)}', this)">${escHtml(s.username)}</div>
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
            <b style="font-size:12.5px;color:var(--m-text)" dir="ltr">${escHtml(String(s.expiration || "—").slice(0, 16))}</b>
          </div>
        </div>
        <div class="m3-days-track" style="height:6px;margin:8px 0 0"><div class="m3-days-fill ${tone}" style="width:${daysPct}%"></div></div>
      </div>

      <div class="m3-det-comm">
        <div style="min-width:0;flex:1">
          <div style="font-size:10px;color:var(--m-muted);font-weight:700">هاتف المشترك</div>
          <div style="font-size:13.5px;font-weight:800;color:${hasPh ? "var(--m-text)" : "var(--m-muted)"}" dir="ltr">${hasPh ? escHtml(effPh) : "لا يوجد رقم هاتف مسجّل"}</div>
        </div>
        <div style="display:flex;gap:5px;flex-shrink:0">
          ${hasPh ? `<button type="button" class="m3-tonal-pill wa" onclick="openWebWhatsAppMenu(${st.uid})">واتساب</button>
          <a class="m3-tonal-pill call" href="tel:${escHtml(effPh)}">اتصال</a>
          <button type="button" class="m3-tonal-pill neutral" onclick="openWebPhoneModal(${st.uid})">تعديل</button>`
          : `<button type="button" class="m3-tonal-pill primary" onclick="openWebPhoneModal(${st.uid})">+ إضافة رقم هاتف</button>`}
        </div>
      </div>

      <button type="button" class="hdet-cta-main" onclick="openFtthPurchaseModal(${st.uid})">تفعيل / تجديد الاشتراك</button>
      <div class="hdet-sub-row" style="${subId ? "" : "grid-template-columns:1fr"}">
        <button type="button" class="hdet-sub-btn blue" onclick="openFtthPurchaseModal(${st.uid})">تغيير الباقة</button>
        ${subId ? `<button type="button" class="hdet-sub-btn amber" onclick="ftthSubQuickAction('${escHtml(subId)}','${isSuspended ? "unsuspend" : "suspend"}')">${isSuspended ? "إلغاء التعليق" : "تعليق الاشتراك"}</button>` : ""}
      </div>
      <div id="ftthSubActionMsg" class="status" style="display:none;margin-top:8px"></div>
    </div>

    <!-- 2. شبكة Bento 2×2 تونالية تفاعلية -->
    <div class="m3-det-kpi-grid">
      <div class="m3-det-kpi blue">
        <span>المنطقة (Zone)</span>
        <b dir="ltr">${escHtml(zone)}</b>
        <small style="font-size:10.5px;opacity:.75;margin-top:2px;display:block" dir="ltr">${escHtml(s.fat || "FTTH")}</small>
      </div>
      <div class="m3-det-kpi plum" style="cursor:pointer" onclick="openFtthPurchaseModal(${st.uid})">
        <span>الباقة الحالية</span>
        <b dir="ltr">${escHtml(s.profile || "—")}</b>
        <small style="font-size:10.5px;opacity:.75;margin-top:2px;display:block">اضغط للتغيير ‹</small>
      </div>
      <div class="m3-det-kpi slate">
        <span>محفظة المشترك</span>
        <b dir="ltr">${fmtIqdNum(w.balance || 0, w.currency || "IQD")}</b>
      </div>
      <div class="m3-det-kpi ${debtVal > 0 ? "amber" : "teal"}" style="cursor:pointer" onclick="window.__haronDebtModal && window.__haronDebtModal(${st.uid})">
        <span>الدين المسجل</span>
        <b dir="ltr">${debtVal.toLocaleString("en-US")} IQD</b>
        <small style="font-size:10.5px;opacity:.85;margin-top:2px;display:block">إضافة / تسديد ‹</small>
      </div>
    </div>

    <!-- 3. الشبكة والجلسة الحية -->
    <div class="card m3-det-card">
      <div class="hdet-sec-head">
        <div class="m3-det-sec-title">الشبكة والجلسة الحية</div>
        <span class="mgr-pill ${stCls}" style="font-size:11px;padding:3px 10px">${s.isOnline ? "● متصل" : escHtml(subStatus)}</span>
      </div>
      <div class="m3-det-ip-box" onclick="ftthSafeCopy('${escHtml(s.ip || "")}', this)">
        <span>عنوان الآيبي (IP · اضغط للنسخ)</span>
        <b dir="ltr">${escHtml(s.ip || "—")}</b>
      </div>
      <div class="hdet-mini-grid2">
        <div class="hdet-mini-tile"><span>مدة الاتصال</span><b dir="ltr">${ftthSafeUptime(s.uptime)}</b></div>
        <div class="hdet-mini-tile"><span>الاستهلاك</span><b dir="ltr">${ftthSafeBytes(s.traffic)}</b></div>
      </div>
      <div class="kv-row"><span>معرف الاشتراك</span><b dir="ltr" style="cursor:pointer" onclick="ftthSafeCopy('${escHtml(subId || "")}', this)">${escHtml(subId || "—")}</b></div>
      <div class="kv-row" style="border:none;padding-bottom:0"><span>Caller-ID / MAC</span><b dir="ltr" style="cursor:pointer" onclick="ftthSafeCopy('${escHtml(s.mac || "")}', this)">${escHtml(s.mac || "—")}</b></div>
      ${subId ? `<button type="button" class="m3-det-danger-btn" onclick="ftthSubQuickAction('${escHtml(subId)}','disconnect')">فصل اتصال المشترك (DISCONNECT)</button>` : ""}
    </div>

    <!-- 4. بيانات الحساب والاتصال -->
    <div class="card m3-det-card">
      <div class="m3-det-sec-title">بيانات الحساب والاتصال</div>
      <div class="kv-row"><span>الاسم الكامل</span><b>${escHtml(s.fullName || "—")}</b></div>
      <div class="kv-row"><span>اسم المستخدم</span><b dir="ltr" style="cursor:pointer" onclick="ftthSafeCopy('${escHtml(s.username)}', this)">${escHtml(s.username)}</b></div>
      <div class="kv-row"><span>رقم الموبايل</span><b dir="ltr">${escHtml(mobile || effPh || "—")}</b></div>
      ${secPh ? `<div class="kv-row"><span>هاتف ثانوي</span><b dir="ltr">${escHtml(secPh)}</b></div>` : ""}
      ${email ? `<div class="kv-row"><span>البريد الإلكتروني</span><b dir="ltr">${escHtml(email)}</b></div>` : ""}
      <div class="kv-row" style="border:none;padding-bottom:0"><span>العنوان</span><b>${escHtml(addr)}</b></div>
    </div>

    <!-- 5. السجلات والتذاكر (قابلة للطي للحفاظ على نظافة الصفحة) -->
    <div class="card m3-det-card">
      <div class="m3-det-sec-title">السجلات والمهام والدعم</div>
      <details style="margin-bottom:8px;background:var(--m-surface,rgba(15,23,42,.45));border:1px solid var(--m-border);border-radius:14px;padding:9px 11px">
        <summary style="font-size:13px;font-weight:800;color:var(--m-text);cursor:pointer">🕒 التغييرات المجدولة (${data.sched.length})</summary>
        <div style="margin-top:8px">${schedHtml}</div>
      </details>
      <details style="margin-bottom:8px;background:var(--m-surface,rgba(15,23,42,.45));border:1px solid var(--m-border);border-radius:14px;padding:9px 11px">
        <summary style="font-size:13px;font-weight:800;color:var(--m-text);cursor:pointer">🔧 مهام المشترك (${data.tasks.length})</summary>
        <div style="margin-top:8px">${tasksHtml}</div>
      </details>
      <details style="background:var(--m-surface,rgba(15,23,42,.45));border:1px solid var(--m-border);border-radius:14px;padding:9px 11px">
        <summary style="font-size:13px;font-weight:800;color:var(--m-text);cursor:pointer">🎫 تذاكر الدعم (${data.tickets.length})</summary>
        <div style="margin-top:8px">${tickHtml}</div>
      </details>
    </div>
  `;
}

async function ftthSubQuickAction(subId, action) {
  const labels = { disconnect: "فصل اتصال المشترك", suspend: "تعليق الاشتراك", unsuspend: "إلغاء تعليق الاشتراك" };
  if (!confirm(`تأكيد ${labels[action] || action}؟`)) return;
  const msg = document.getElementById("ftthSubActionMsg");
  if (msg) { msg.style.display = "block"; msg.style.color = "#38BDF8"; msg.textContent = "جاري التنفيذ..."; }
  const r = await ftthApiPostEmpty(`subscriptions/${encodeURIComponent(subId)}/${action}`);
  if (r.ok) {
    if (msg) { msg.style.color = "#4ADE80"; msg.textContent = "✓ تم تنفيذ العملية بنجاح"; }
    loadSubs(true);
    loadFtthFullDetailData();
  } else {
    if (msg) { msg.style.color = "#FCA5A5"; msg.textContent = ftthExtractErr(r, "فشلت العملية"); }
  }
}

function ftthSplitBytes(bytes) {
  const n = Math.max(0, Number(bytes || 0));
  if (n >= 1073741824) return [(n / 1073741824).toFixed(2), "GB"];
  if (n >= 1048576) return [(n / 1048576).toFixed(1), "MB"];
  if (n >= 1024) return [(n / 1024).toFixed(0), "KB"];
  return [String(Math.round(n)), "B"];
}

function ftthFmtDur(sec) {
  const s = Math.max(0, Math.floor(Number(sec || 0)));
  if (!s) return "—";
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const parts = [];
  if (d) parts.push(d + "ي");
  if (h) parts.push(h + "س");
  parts.push(m + "د");
  return parts.join(" ");
}

async function ftthFetchSubscriberLiveSession(customerId, username, forceRefresh = false) {
  const rSub = await ftthApiGet("customers/subscriptions?customerId=" + encodeURIComponent(customerId));
  const subItem = (rSub.ok && rSub.json && Array.isArray(rSub.json.items) && rSub.json.items[0]) || null;
  const activeSess = subItem && subItem.activeSession ? subItem.activeSession : null;
  const isOnline = !!((subItem && subItem.hasActiveSession) || activeSess);
  const devUser = String(
    (subItem && subItem.deviceDetails && subItem.deviceDetails.username) ||
    (subItem && subItem.username) ||
    username || ""
  ).trim();

  if (!isOnline) {
    return {
      isOnline: false, uptimeSec: 0, downloadedBytes: 0, uploadedBytes: 0,
      ipAddress: (subItem && subItem.ipAddress) || "",
      macAddress: (subItem && subItem.macAddress) || "",
      startedAt: "—", username: devUser
    };
  }

  let cached = (_ftthLastOnlineMap && _ftthLastOnlineMap[customerId]) || null;
  if (forceRefresh || !cached || (!cached.dnBytes && !cached.upBytes)) {
    const om = await ftthFetchOnlineMap();
    cached = (om && om[customerId]) || cached;
  }

  const uptimeSec = Number((activeSess && activeSess.sessionTimeInSeconds) || (cached && cached.uptime) || 0);
  const ipAddress = (activeSess && activeSess.ipAddress) || (cached && cached.ip) || (subItem && subItem.ipAddress) || "";
  const macAddress = (activeSess && activeSess.macAddress) || (cached && cached.mac) || (subItem && subItem.macAddress) || "";
  const startedRaw = (activeSess && activeSess.startedAt) ? normalizeIsoDate(activeSess.startedAt) : ((cached && cached.startedAt) || "—");

  return {
    isOnline: true,
    uptimeSec,
    downloadedBytes: Number((cached && cached.dnBytes) || 0),
    uploadedBytes: Number((cached && cached.upBytes) || 0),
    ipAddress,
    macAddress,
    startedAt: startedRaw || "—",
    username: devUser
  };
}

async function renderFtthDeviceTab(forceReload = false) {
  const st = _ftthDetState;
  const box = document.getElementById("ftthDetBody");
  if (!st || !box) return;
  if (!st.subId) {
    box.innerHTML = `<div class="box" style="color:#FBBF24;text-align:center">لا يوجد اشتراك مرتبط بجهاز ONT لهذا المشترك حالياً.</div>`;
    return;
  }

  window._ftthVendorsCache = window._ftthVendorsCache || null;
  window._ftthFdtCache = window._ftthFdtCache || {};
  window._ftthFatCache = window._ftthFatCache || {};

  if (!st.dev || forceReload) {
    box.innerHTML = `<div class="box" style="text-align:center;color:var(--m-muted);padding:24px">⏳ جاري تحميل بيانات جهاز الـ ONT وإشارة الفايبر...</div>`;
    const effUser0 = String(st.s.username || "").trim();
    const [rDev, rSig0, sess, rVend] = await Promise.all([
      ftthApiGet(`subscriptions/${encodeURIComponent(st.subId)}/device`),
      effUser0 ? ftthApiGet(`subscriptions/device/ont?username=${encodeURIComponent(effUser0)}`) : Promise.resolve({ ok: false }),
      ftthFetchSubscriberLiveSession(st.uid, effUser0, !!forceReload),
      window._ftthVendorsCache ? Promise.resolve({ ok: true, _cached: true }) : ftthApiGet("network-elements/ont-vendors")
    ]);
    if (_ftthDetState !== st) return;

    const tech = (rDev.ok && rDev.json && rDev.json.model) ? rDev.json.model : null;
    st.dev = tech || {};
    st.devOk = !!tech;
    st.devErr = tech ? "" : ftthExtractErr(rDev, "تعذر جلب بيانات جهاز الـ ONU");
    st.sess = sess;
    if (!window._ftthVendorsCache && rVend.ok && rVend.json && rVend.json.model && Array.isArray(rVend.json.model.ontVendors)) {
      window._ftthVendorsCache = rVend.json.model.ontVendors;
    }
    st.vendors = window._ftthVendorsCache || [];

    let rSig = rSig0;
    const techUser = String((tech && (tech.username || tech.deviceUsername)) || sess.username || "").trim();
    if ((!rSig.ok || !rSig.json || !rSig.json.model) && techUser && techUser !== effUser0) {
      rSig = await ftthApiGet(`subscriptions/device/ont?username=${encodeURIComponent(techUser)}`);
      if (_ftthDetState !== st) return;
    }
    st.sig = (rSig.ok && rSig.json && rSig.json.model)
      ? rSig.json.model
      : { _err: ftthExtractErr(rSig, "تعذر القراءة") };

    // استخدام الكاش الفوري لـ FDTs/FATs وجلب غير المخزّن بالخلفية بدون تأخير عرض الإشارة
    const zId = st.s.ftthZoneId || ftthZoneIdMap[st.uid] || (ftthLastExtra.zones[0] && ftthLastExtra.zones[0].id) || "";
    st.effZoneId = zId;
    const curFdtId = (st.dev.fdt && st.dev.fdt.id) || "";
    if (zId && !st.dev.isNetworkElementsEditingLocked) {
      st.fdts = window._ftthFdtCache[zId] || [];
      st.fats = (curFdtId && window._ftthFatCache[curFdtId]) || [];
      const needFdt = !window._ftthFdtCache[zId];
      const needFat = !!(curFdtId && !window._ftthFatCache[curFdtId]);
      if (needFdt || needFat) {
        Promise.all([
          needFdt ? ftthApiGet(`network-elements/fdts?zoneId=${encodeURIComponent(zId)}`) : Promise.resolve(null),
          needFat ? ftthApiGet(`network-elements/fats?fdtId=${encodeURIComponent(curFdtId)}`) : Promise.resolve(null)
        ]).then(([rFdt, rFat]) => {
          let changed = false;
          if (rFdt && rFdt.ok && rFdt.json) {
            window._ftthFdtCache[zId] = ((rFdt.json.model && rFdt.json.model.fdts) || rFdt.json.items) || [];
            st.fdts = window._ftthFdtCache[zId];
            changed = true;
          }
          if (rFat && rFat.ok && rFat.json) {
            window._ftthFatCache[curFdtId] = ((rFat.json.model && rFat.json.model.fats) || rFat.json.items) || [];
            st.fats = window._ftthFatCache[curFdtId];
            changed = true;
          }
          if (changed && _ftthDetState === st && st.tab === "device") {
            const ae = document.activeElement;
            const b = document.getElementById("ftthDetBody");
            const editing = b && ae && b.contains(ae) && /^(INPUT|TEXTAREA|SELECT)$/i.test(ae.tagName);
            if (!editing) renderFtthDeviceTab(false);
          }
        }).catch(() => {});
      }
    } else {
      st.fdts = st.fdts || [];
      st.fats = st.fats || [];
    }
  }

  const t = st.dev || {};
  const sig = st.sig || {};
  const sess = st.sess || { isOnline: st.s.isOnline, uptimeSec: st.s.uptime, downloadedBytes: 0, uploadedBytes: 0, ipAddress: st.s.ip, macAddress: st.s.mac, startedAt: "—" };

  // تحليل إشارة الفايبر (Optical ONT)
  const rawSt = (sig.status && sig.status.displayValue) || (typeof sig.status === "string" ? sig.status : "");
  const isUp = /up|online|active|connected/i.test(rawSt);
  const hasRx = sig.rxPower !== undefined && sig.rxPower !== null && !isNaN(Number(sig.rxPower));
  const rxVal = hasRx ? Number(sig.rxPower) : null;
  let sigCol = "#94A3B8", sigTint = "#111827", sigQual = sig._err || "تعذر القراءة";
  let sigBadgeTxt = rawSt ? (isUp ? `● متصل (${rawSt})` : `● غير متصل (${rawSt})`) : "● غير متاح";
  let sigBadgeCol = rawSt ? (isUp ? "#4ADE80" : "#F87171") : "#94A3B8";
  if (rxVal !== null) {
    if (rxVal >= -24) { sigCol = "#4ADE80"; sigTint = "#052E1E"; sigQual = "إشارة فايبر ممتازة"; }
    else if (rxVal >= -27) { sigCol = "#FBBF24"; sigTint = "#2D1F07"; sigQual = "إشارة مقبولة — تحتاج مراقبة"; }
    else { sigCol = "#F87171"; sigTint = "#350A0A"; sigQual = "إشارة ضعيفة جداً — تحقق من الكيبل"; }
  }

  const [dnNum, dnUnit] = ftthSplitBytes(sess.downloadedBytes);
  const [upNum, upUnit] = ftthSplitBytes(sess.uploadedBytes);
  const [totNum, totUnit] = ftthSplitBytes((sess.downloadedBytes || 0) + (sess.uploadedBytes || 0));

  const devUser = t.username || t.deviceUsername || sess.username || st.s.username || "—";
  const vendName = (t.ontVendor && t.ontVendor.displayValue) || "—";
  const vendId = (t.ontVendor && t.ontVendor.id) || "";
  const ontSerial = t.ontSerial || "";
  const effIp = sess.ipAddress || t.ipAddress || st.s.ip || "—";
  const effMac = sess.macAddress || t.macAddress || st.s.mac || "—";
  const effZone = (t.zone && t.zone.displayValue) || ftthZoneMap[st.uid] || st.s.nas || "—";
  const fdtName = (t.fdt && t.fdt.displayValue) || "—";
  const fdtId = (t.fdt && t.fdt.id) || "";
  const fatName = (t.fat && t.fat.displayValue) || "—";
  const fatId = (t.fat && t.fat.id) || "";
  const lockedMac = t.lockedMac || (t.macLock && t.macLock.mac) || "";
  const macLockedNow = !!lockedMac;

  const vendOpts = (st.vendors || []).map(v => {
    const id = v.id || (v.self && v.self.id) || "";
    const nm = v.displayValue || (v.self && v.self.displayValue) || id;
    return `<option value="${escHtml(id)}" ${id === vendId ? "selected" : ""}>${escHtml(nm)}</option>`;
  }).join("");
  const fdtOpts = (st.fdts || []).map(x => {
    const id = x.id || (x.self && x.self.id) || "";
    const nm = x.displayValue || (x.self && x.self.displayValue) || id;
    return `<option value="${escHtml(id)}" ${id === fdtId ? "selected" : ""}>${escHtml(nm)}</option>`;
  }).join("");
  const fatOpts = (st.fats || []).map(x => {
    const id = x.id || (x.self && x.self.id) || "";
    const nm = x.displayValue || (x.self && x.self.displayValue) || id;
    return `<option value="${escHtml(id)}" ${id === fatId ? "selected" : ""}>${escHtml(nm)}</option>`;
  }).join("");

  const copyAttr = val => (val && val !== "—") ? `onclick="ftthSafeCopy('${escHtml(val)}', this)" style="cursor:pointer"` : "";

  box.innerHTML = `
    <!-- 1. بطاقة إشارة الفايبر الحية (Optical ONT) -->
    <div class="bento-sig-hero" style="background:linear-gradient(160deg,${sigTint},#0B1220 75%);border-color:${sigCol}66">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px">
        <span style="font-size:12.5px;font-weight:800;color:var(--m-text-sub)">إشارة الفايبر الحية (Optical ONT)</span>
        <span class="bento-badge" style="color:${sigBadgeCol};border-color:${sigBadgeCol}55;background:${sigBadgeCol}18" dir="ltr">${escHtml(sigBadgeTxt)}</span>
      </div>
      <div style="text-align:center;padding:6px 0 12px">
        <div style="font-size:32px;font-weight:900;color:${sigCol};letter-spacing:-0.5px" dir="ltr">${rxVal !== null ? rxVal.toFixed(2) + ' <span style="font-size:15px;font-weight:700">dBm</span>' : "—"}</div>
        <div style="font-size:12px;color:${sigCol};margin-top:3px;font-weight:700">${escHtml(sigQual)}</div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
        <button type="button" class="btn btn-sm btn-ghost" style="border-color:#38BDF855;color:#38BDF8" onclick="ftthRefreshSignalAndSession()">↻ تحديث الإشارة</button>
        <button type="button" class="btn btn-sm btn-red" onclick="ftthDisconnectFromDeviceTab()">⏻ قطع الجلسة</button>
      </div>
    </div>

    <div id="ftthDevOpMsg" class="status" style="display:none;margin-bottom:10px"></div>

    <!-- 2. بطاقات الجلسة والاستهلاك (Bento Grid) -->
    <div class="bento-grid-2">
      <div class="bento-card">
        <div class="bento-lbl">حالة الجلسة</div>
        <div class="bento-val" style="color:${sess.isOnline ? "#4ADE80" : "#F87171"};font-size:15px">${sess.isOnline ? "● متصل الآن" : "● غير متصل"}</div>
        <div style="font-size:10.5px;color:var(--m-muted);margin-top:3px" dir="ltr">${sess.isOnline && sess.startedAt !== "—" ? "بدأت: " + escHtml(sess.startedAt) : "لا توجد جلسة نشطة"}</div>
      </div>
      <div class="bento-card">
        <div class="bento-lbl">مدة الاتصال</div>
        <div class="bento-val" style="font-size:18px;color:var(--m-text)">${sess.isOnline ? ftthFmtDur(sess.uptimeSec) : "—"}</div>
      </div>
    </div>

    <div class="bento-grid-2">
      <div class="bento-card">
        <div class="bento-lbl">↓ التنزيل</div>
        <div class="bento-val" style="color:#38BDF8" dir="ltr">${dnNum} <span class="bento-unit">${dnUnit}</span></div>
      </div>
      <div class="bento-card">
        <div class="bento-lbl">↑ الرفع</div>
        <div class="bento-val" style="color:#A78BFA" dir="ltr">${upNum} <span class="bento-unit">${upUnit}</span></div>
      </div>
    </div>

    <div class="bento-card" style="margin-bottom:10px;display:flex;justify-content:space-between;align-items:center">
      <div class="bento-lbl" style="margin:0">إجمالي استهلاك الجلسة</div>
      <div class="bento-val" style="color:#FBBF24;font-size:18px" dir="ltr">${totNum} <span class="bento-unit">${totUnit}</span></div>
    </div>

    <!-- 3. بيانات جهاز الـ ONU والشبكة -->
    <div class="box">
      <div class="bento-form-hd">
        <span>بيانات جهاز الـ ONU والشبكة</span>
        ${!st.devOk ? `<button type="button" class="btn btn-sm btn-ghost" style="width:auto;padding:4px 8px" onclick="renderFtthDeviceTab(true)">↻ إعادة المحاولة</button>` : ""}
      </div>
      ${!st.devOk ? `<div style="font-size:12px;color:#FCA5A5;margin-bottom:8px">${escHtml(st.devErr)}</div>` : ""}

      <div class="bento-grid-2">
        <div class="bento-card" ${copyAttr(devUser)}>
          <div class="bento-lbl">اسم مستخدم الجهاز</div>
          <div class="bento-val" style="color:#38BDF8;font-size:13px" dir="ltr">${escHtml(devUser)}</div>
        </div>
        <div class="bento-card">
          <div class="bento-lbl">مزوّد الجهاز</div>
          <div class="bento-val" style="color:var(--m-text);font-size:13px" dir="ltr">${escHtml(vendName)}</div>
        </div>
      </div>

      <div class="bento-card" style="margin-bottom:8px" ${copyAttr(ontSerial)}>
        <div class="bento-lbl">سيريال ONT / ONU (اضغط للنسخ)</div>
        <div class="bento-val" style="color:#38BDF8;font-size:14px;font-family:monospace" dir="ltr">${escHtml(ontSerial || "—")}</div>
      </div>

      <div class="bento-grid-2">
        <div class="bento-card" ${copyAttr(effIp)}>
          <div class="bento-lbl">عنوان IP الحالي</div>
          <div class="bento-val" style="color:#38BDF8;font-size:13px" dir="ltr">${escHtml(effIp)}</div>
        </div>
        <div class="bento-card" ${copyAttr(effMac)}>
          <div class="bento-lbl">عنوان MAC النشط</div>
          <div class="bento-val" style="color:#38BDF8;font-size:12px" dir="ltr">${escHtml(effMac)}</div>
        </div>
      </div>

      <div class="bento-tri">
        <div class="bento-tri-col"><span>المنطقة</span><b>${escHtml(effZone)}</b></div>
        <div class="bento-tri-div"></div>
        <div class="bento-tri-col"><span>الكابينة</span><b dir="ltr">${escHtml(fdtName)}</b></div>
        <div class="bento-tri-div"></div>
        <div class="bento-tri-col"><span>البوكس</span><b dir="ltr">${escHtml(fatName)}</b></div>
      </div>
    </div>

    <!-- 4. قفل عنوان MAC -->
    <div class="box">
      <div class="bento-form-hd">
        <span>قفل عنوان MAC</span>
        <span id="ftthMacBadge" class="bento-badge" style="color:${macLockedNow ? "#FBBF24" : "#4ADE80"};border-color:${macLockedNow ? "#FBBF2455" : "#4ADE8055"};background:${macLockedNow ? "#FBBF2418" : "#4ADE8018"}" dir="ltr">${macLockedNow ? "مقفل · " + escHtml(lockedMac) : "مفتوح · يقبل أي راوتر"}</span>
      </div>
      <input id="ftthMacInp" type="text" dir="ltr" value="${escHtml(lockedMac || (effMac !== "—" ? effMac : ""))}" placeholder="e0:97:96:3c:4a:0d">
      ${effMac !== "—" ? `<button type="button" class="btn btn-sm btn-ghost" style="margin-bottom:8px;font-size:11.5px;color:#38BDF8" onclick="document.getElementById('ftthMacInp').value='${escHtml(effMac)}'">استخدام MAC النشط (${escHtml(effMac)})</button>` : ""}
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
        <button type="button" class="btn btn-sm btn-green" onclick="ftthDoMacLock(true)">🔒 قفل على الـ MAC</button>
        <button type="button" class="btn btn-sm btn-amber" onclick="ftthDoMacLock(false)">🔓 فك القفل</button>
      </div>
    </div>

    <!-- 5. كلمة مرور الجهاز -->
    <div class="box">
      <div class="bento-form-hd"><span>كلمة مرور الجهاز</span></div>
      <div style="display:flex;gap:6px;margin-bottom:8px">
        <input id="ftthDevPassInp" type="password" dir="ltr" style="margin:0" placeholder="أدخل كلمة المرور الجديدة">
        <button type="button" class="btn btn-sm btn-ghost" style="width:auto;padding:0 12px" onclick="const el=document.getElementById('ftthDevPassInp');el.type=el.type==='password'?'text':'password'">👁</button>
      </div>
      <button type="button" class="btn btn-sm" onclick="ftthDoUpdateDevPass()">حفظ كلمة مرور الجهاز</button>
    </div>

    <!-- 6. تعديل سيريال ONT وعناصر الشبكة -->
    <div class="box">
      <div class="bento-form-hd"><span>تعديل سيريال ONT وعناصر الشبكة</span></div>
      <label>رمز ONT التسلسلي (Serial)</label>
      <input id="ftthSerialInp" type="text" dir="ltr" value="${escHtml(ontSerial)}" placeholder="HWTC3C4A0C31">
      <button type="button" class="btn btn-sm btn-amber" style="margin-bottom:12px" onclick="ftthDoUpdateSerial()">حفظ رمز ONT التسلسلي</button>

      ${t.isNetworkElementsEditingLocked
        ? `<div style="font-size:12px;color:#FBBF24;background:#2D1F07;border:1px solid #F59E0B55;border-radius:10px;padding:9px">🔒 تعديل عناصر الشبكة (Vendor / FDT / FAT) مقفل لهذا الاشتراك.</div>`
        : `
          <div style="border-top:1px solid var(--m-border);padding-top:10px">
            <label>مزوّد ONT (Vendor)</label>
            <select id="ftthEditVend"><option value="">— اختر المزوّد —</option>${vendOpts}</select>
            <label>الكابينة (FDT)</label>
            <select id="ftthEditFdt" onchange="ftthLoadFatsForEdit(this.value)">
              <option value="">— اختر الكابينة (${(st.fdts || []).length}) —</option>${fdtOpts}
            </select>
            <label>البوكس (FAT) — بحث سريع</label>
            <input id="ftthEditFatSearch" type="search" placeholder="ابحث عن رقم FAT (مثال: 23)" oninput="ftthFilterEditFats(this.value)">
            <select id="ftthEditFat">
              <option value="">— اختر البوكس (${(st.fats || []).length}) —</option>${fatOpts}
            </select>
            <button type="button" class="btn btn-sm" onclick="ftthDoUpdateNetElems()">حفظ عناصر الشبكة (Vendor / FDT / FAT)</button>
          </div>
        `}
    </div>
  `;
}

function setFtthDevMsg(txt, ok = true) {
  const el = document.getElementById("ftthDevOpMsg");
  if (!el) return;
  el.style.display = "block";
  el.style.color = ok ? "#4ADE80" : "#FCA5A5";
  el.textContent = txt;
}

async function ftthRefreshSignalAndSession() {
  setFtthDevMsg("↻ جاري تحديث إشارة الفايبر والجلسة الحية...", true);
  await renderFtthDeviceTab(true);
  setFtthDevMsg("✓ تم تحديث إشارة الفايبر وبيانات الجلسة", true);
}

async function ftthDisconnectFromDeviceTab() {
  const st = _ftthDetState;
  if (!st || !st.subId) return;
  if (!confirm("تأكيد قطع جلسة الإنترنت النشطة للمشترك؟")) return;
  setFtthDevMsg("⏳ جاري قطع الجلسة...", true);
  const r = await ftthApiPostEmpty(`subscriptions/${encodeURIComponent(st.subId)}/disconnect`);
  if (r.ok) {
    setFtthDevMsg("✓ تم قطع جلسة المشترك بنجاح", true);
    renderFtthDeviceTab(true);
    loadSubs(true);
  } else {
    const raw = ftthExtractErr(r, "فشل قطع الجلسة");
    const nice = /no active internet session/i.test(raw) ? "لا توجد جلسة إنترنت نشطة حالياً لقطعها" : raw;
    setFtthDevMsg(nice, false);
  }
}

async function ftthDoMacLock(lock) {
  const subId = _ftthDetState && _ftthDetState.subId;
  const mac = (document.getElementById("ftthMacInp")?.value || "").trim();
  if (lock && !mac) { setFtthDevMsg("أدخل عنوان MAC أولاً", false); return; }
  setFtthDevMsg(lock ? "جاري قفل MAC..." : "جاري فك قفل MAC...", true);
  const body = { macLock: { mac: lock ? mac : "", macOperationType: lock ? FTTH_CFG.macLockOp : FTTH_CFG.macUnlockOp } };
  const r = await ftthApiPutJson(`subscriptions/${encodeURIComponent(subId)}/device`, body);
  if (r.ok) {
    setFtthDevMsg(lock ? `✓ تم قفل الـ MAC على (${mac})` : "✓ تم فك قفل الـ MAC بنجاح", true);
    renderFtthDeviceTab(true);
  } else {
    setFtthDevMsg(ftthExtractErr(r, "فشل تعديل قفل MAC"), false);
  }
}

async function ftthDoUpdateDevPass() {
  const subId = _ftthDetState && _ftthDetState.subId;
  const pw = (document.getElementById("ftthDevPassInp")?.value || "").trim();
  if (!pw) { setFtthDevMsg("أدخل كلمة المرور الجديدة", false); return; }
  if (!confirm("تأكيد تغيير كلمة مرور الجهاز؟")) return;
  setFtthDevMsg("جاري حفظ كلمة المرور...", true);
  const r = await ftthApiPutJson(`subscriptions/${encodeURIComponent(subId)}/device`, { devicePassword: pw });
  if (r.ok) setFtthDevMsg("✓ تم حفظ كلمة مرور الجهاز بنجاح", true);
  else setFtthDevMsg(ftthExtractErr(r, "فشل تحديث كلمة المرور"), false);
}

async function ftthDoUpdateSerial() {
  const st = _ftthDetState;
  const subId = st && st.subId;
  const oldSer = (st && st.dev && st.dev.ontSerial) || "—";
  const ser = (document.getElementById("ftthSerialInp")?.value || "").trim().toUpperCase();
  if (!ser) { setFtthDevMsg("أدخل سيريال ONT صحيح", false); return; }
  if (!confirm(`تغيير السيريال من (${oldSer}) إلى (${ser})؟`)) return;
  setFtthDevMsg("جاري حفظ السيريال...", true);
  const r = await ftthApiPutJson(`subscriptions/${encodeURIComponent(subId)}/device`, { ontSerial: ser });
  if (r.ok) { setFtthDevMsg("✓ تم حفظ سيريال ONT بنجاح", true); renderFtthDeviceTab(true); }
  else setFtthDevMsg(ftthExtractErr(r, "فشل تحديث السيريال"), false);
}

async function ftthLoadFatsForEdit(fdtId) {
  const sel = document.getElementById("ftthEditFat");
  if (!sel) return;
  if (!fdtId) { _ftthDetState.fats = []; sel.innerHTML = `<option value="">— اختر FDT أولاً —</option>`; return; }
  sel.innerHTML = `<option value="">⏳ جاري جلب FATs...</option>`;
  const r = await ftthApiGet(`network-elements/fats?fdtId=${encodeURIComponent(fdtId)}`);
  _ftthDetState.fats = (r.ok && r.json && ((r.json.model && r.json.model.fats) || r.json.items)) || [];
  ftthFilterEditFats(document.getElementById("ftthEditFatSearch")?.value || "");
}

function ftthFilterEditFats(q) {
  const sel = document.getElementById("ftthEditFat");
  if (!sel || !_ftthDetState) return;
  const ql = String(q || "").trim().toLowerCase();
  const list = (_ftthDetState.fats || []).filter(x => {
    const nm = String(x.displayValue || (x.self && x.self.displayValue) || x.id || "").toLowerCase();
    return !ql || nm.includes(ql);
  });
  sel.innerHTML = list.length
    ? `<option value="">— اختر FAT (${list.length}) —</option>` + list.map(x => {
        const id = x.id || (x.self && x.self.id) || "";
        const nm = x.displayValue || (x.self && x.self.displayValue) || id;
        return `<option value="${escHtml(id)}">${escHtml(nm)}</option>`;
      }).join("")
    : `<option value="">لا توجد نتائج مطابقة</option>`;
}

async function ftthDoUpdateNetElems() {
  const st = _ftthDetState;
  const subId = st && st.subId;
  const t = (st && st.dev) || {};
  const body = {};
  const v = document.getElementById("ftthEditVend")?.value;
  const fdt = document.getElementById("ftthEditFdt")?.value;
  const fat = document.getElementById("ftthEditFat")?.value;
  if (v && v !== ((t.ontVendor && t.ontVendor.id) || "")) body.ontVendor = v;
  if (fdt && fdt !== ((t.fdt && t.fdt.id) || "")) body.fdt = fdt;
  if (fat && fat !== ((t.fat && t.fat.id) || "")) body.fat = fat;
  if (!Object.keys(body).length) { setFtthDevMsg("غيّر عنصراً واحداً على الأقل (Vendor / FDT / FAT) قبل الحفظ", false); return; }
  setFtthDevMsg("جاري حفظ عناصر الشبكة...", true);
  const r = await ftthApiPutJson(`subscriptions/${encodeURIComponent(subId)}/device`, body);
  if (r.ok) { setFtthDevMsg("✓ تم حفظ عناصر الشبكة بنجاح", true); renderFtthDeviceTab(true); }
  else setFtthDevMsg(ftthExtractErr(r, "فشل حفظ عناصر الشبكة"), false);
}

function ftthNormalizePlanCode(rawPlan) {
  const u = String(rawPlan || "").trim().toUpperCase();
  if (u.includes("PRO MAX") || u.includes("PROMAX") || u.includes("500")) return "PRO MAX";
  if (u.includes("TURBO") || u.includes("250") || u.includes("65")) return "TURBO";
  if (u.includes("PLUS") || u.includes("125") || u.includes("45")) return "PLUS";
  return "BASIC";
}

function ftthOptCleanStr(obj, key) {
  if (!obj || typeof obj !== "object") return "";
  const v = obj[key];
  if (v == null) return "";
  const s = String(v).trim();
  return (s && s.toLowerCase() !== "null" && s !== "—") ? s : "";
}

async function ftthFetchPartnerWalletBalanceLive() {
  const candidateIds = new Set();
  if (typeof resolveFtthAccountId === "function") {
    const aid = String(resolveFtthAccountId() || "").trim();
    if (aid) candidateIds.add(aid);
  }
  try {
    const tok = (typeof ftthEnsureToken === "function" ? await ftthEnsureToken(false) : "") || (typeof gs === "function" ? gs("sas4_token") : "");
    const pj = (tok && typeof decodeJwtPayload === "function") ? decodeJwtPayload(tok) : null;
    if (pj && typeof pj === "object") {
      const claimKeys = [
        "sub",
        "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier",
        "nameid", "partnerId", "PartnerId", "partner_id",
        "contractorId", "userId", "UserId", "user_id", "uid", "id"
      ];
      claimKeys.forEach(k => {
        const v = ftthOptCleanStr(pj, k);
        if (v) candidateIds.add(v);
      });
    }
  } catch (_) {}

  function extractBal(node, depth = 0) {
    if (!node || depth > 5) return null;
    if (Array.isArray(node)) {
      for (let i = 0; i < Math.min(node.length, 6); i++) {
        const item = node[i];
        if (item && typeof item === "object") {
          const wt = (ftthOptCleanStr(item, "walletType") + " " + ftthOptCleanStr(item, "type")).toLowerCase();
          if (wt.includes("commission")) continue;
        }
        const hit = extractBal(item, depth + 1);
        if (hit) return hit;
      }
      return null;
    }
    if (typeof node === "object") {
      const cur = ftthOptCleanStr(node, "currency") || "IQD";
      const directKeys = ["mainWalletBalance", "availableBalance", "walletBalance", "balance", "value", "amount", "totalBalance"];
      for (const k of directKeys) {
        if (!(k in node) || node[k] == null) continue;
        const v = node[k];
        if (typeof v === "number" && isFinite(v)) return { balance: v, currency: cur };
        if (typeof v === "string") {
          const num = Number(v.trim().replace(/,/g, ""));
          if (v.trim() && isFinite(num)) return { balance: num, currency: cur };
        }
        if (typeof v === "object") {
          const hit = extractBal(v, depth + 1);
          if (hit) return hit;
        }
      }
      const prefObjs = ["model", "mainWallet", "partnerWallet", "wallet", "data", "wallets", "items"];
      for (const pk of prefObjs) {
        if (node[pk] != null) {
          const hit = extractBal(node[pk], depth + 1);
          if (hit) return hit;
        }
      }
      for (const k of Object.keys(node)) {
        const kl = k.toLowerCase();
        if (kl.includes("commission") || kl.includes("limit") || kl.includes("credit")) continue;
        const v = node[k];
        if (v && typeof v === "object") {
          const hit = extractBal(v, depth + 1);
          if (hit) return hit;
        }
      }
    }
    return null;
  }

  const endpoints = [];
  candidateIds.forEach(uid => endpoints.push("partners/" + encodeURIComponent(uid) + "/wallets/balance"));
  endpoints.push("partners/wallets/balance", "wallets/balance");

  for (const ep of endpoints) {
    const r = await ftthApiGet(ep);
    if (!r.ok || !r.json) continue;
    const parsed = extractBal(r.json);
    if (parsed) {
      ftthLastExtra.balance = parsed.balance;
      ftthLastExtra.currency = parsed.currency || "IQD";
      if (r.json.model && typeof r.json.model === "object") {
        if (r.json.model.commission != null) ftthLastExtra.commission = Number(r.json.model.commission || 0);
        if (r.json.model.remainingCredit != null) ftthLastExtra.remainingCredit = Number(r.json.model.remainingCredit || 0);
      }
      return parsed;
    }
  }
  return null;
}

async function openFtthPurchaseModal(uid, opts = {}) {
  const s = allSubs.find(x => x.id === uid) || { id: uid, fullName: String(uid), username: String(uid), phone: "" };
  const subIdHint = String(opts.subscriptionId || ftthSubIdMap[uid] || s.ftthSubId || "").trim();
  const zoneHint = String(opts.zoneId || s.ftthZoneId || ftthZoneIdMap[uid] || (ftthLastExtra.zones[0] && ftthLastExtra.zones[0].id) || "").trim();
  const isChangeMode = !!opts.isChangeMode;

  openFtthSheet(
    isChangeMode ? "🔄 تغيير / تجديد باقة FTTH" : "🛒 شراء وتفعيل اشتراك FTTH",
    `${s.fullName || ("مشترك #" + uid)} • @${s.username || uid}`,
    `<div class="box" style="text-align:center;color:var(--m-muted)">⏳ جاري جلب بيانات الاشتراك والباقات والأسعار ورصيد المحفظة...</div>`
  );

  // المرحلة 1: جلب الاشتراك الفعلي للمشترك + رصيد محفظة الوكيل بالتوازي (مطابق للتطبيق)
  const [rBrief, walletInfo] = await Promise.all([
    uid ? ftthApiGet(`customers/subscriptions?customerId=${encodeURIComponent(uid)}`) : Promise.resolve({ ok: false }),
    ftthFetchPartnerWalletBalanceLive()
  ]);

  const briefItem = (rBrief && rBrief.ok && rBrief.json && Array.isArray(rBrief.json.items)) ? rBrief.json.items[0] : null;
  const effSubId = String((briefItem && briefItem.self && briefItem.self.id) || subIdHint || "").trim();
  const effZone = String((briefItem && briefItem.zone && (briefItem.zone.id || briefItem.zone.displayValue)) || zoneHint || "").trim();
  const effZoneLabel = String((briefItem && briefItem.zone && (briefItem.zone.displayValue || briefItem.zone.id)) || s.nas || effZone || "").trim();
  const effName = String((briefItem && briefItem.customer && briefItem.customer.displayValue) || s.fullName || ("مشترك #" + uid)).trim();
  const briefPlanRaw = String((briefItem && Array.isArray(briefItem.services) && briefItem.services[0] && briefItem.services[0].displayValue) || s.profile || "BASIC").trim();
  const effIsTrial = (briefItem && typeof briefItem.isTrial === "boolean") ? briefItem.isTrial : (!!ftthIsTrialMap[uid] || effSubId.toUpperCase().startsWith("T"));
  const isActiveSub = briefItem ? String(briefItem.status || "").toLowerCase() === "active" : !!s.isActive;
  const currentPlanCode = ftthNormalizePlanCode(briefPlanRaw);

  if (effSubId) ftthSubIdMap[uid] = effSubId;
  if (effZone) ftthZoneIdMap[uid] = effZone;

  const subHdr = document.getElementById("ftthModalSub");
  if (subHdr) {
    subHdr.style.display = "block";
    subHdr.textContent = [effName, effZoneLabel, effSubId].filter(Boolean).join(" · ");
  }

  // المرحلة 2: جلب الباقات المسعّرة بنفس حقول التطبيق (planName, basePlanId, bundleId, speed, commitmentPeriods)
  const path = effSubId ? `plans/bundles?includePrices=true&subscriptionId=${encodeURIComponent(effSubId)}` : "plans/bundles?includePrices=true";
  const rPlans = await ftthApiGet(path);
  const plans = [];
  if (rPlans.ok && rPlans.json && Array.isArray(rPlans.json.items)) {
    rPlans.json.items.forEach(b => {
      const parentBundleId = String((b.self && b.self.id) || b.id || "FTTH_BASIC").trim() || "FTTH_BASIC";
      const rawPeriods = Array.isArray(b.commitmentPeriods) ? b.commitmentPeriods.map(n => Number(n)).filter(n => Number.isFinite(n) && n > 0) : [];
      const periods = rawPeriods.length ? rawPeriods : [1, 2, 3, 4, 6, 12];
      const subs = Array.isArray(b.applicableSubscriptions) ? b.applicableSubscriptions : [];
      subs.forEach(p => {
        const planName = String(p.planName || p.basePlanId || p.displayValue || p.name || "BASIC").trim();
        const planValue = String(p.planName || p.basePlanId || ftthNormalizePlanCode(planName)).trim();
        const bundleId = String(p.bundleId || parentBundleId || "FTTH_BASIC").trim() || "FTTH_BASIC";
        const speed = String(p.speed || "").trim();
        const title = String(p.title || "").trim();
        const price = Number((p.price && p.price.value) || p.priceValue || 0);
        const currency = String((p.price && p.price.currency) || "IQD").trim() || "IQD";
        plans.push({ bundleId, planName, planValue, speed, title, price, currency, commitmentPeriods: periods });
      });
    });
  }

  if (!effSubId || !plans.length) {
    document.getElementById("ftthModalBody").innerHTML = `<div class="box" style="border-color:#EF444466;color:#FCA5A5;text-align:center">تعذر العثور على اشتراك أو باقات متاحة لهذا المشترك (${escHtml(effSubId || "—")}).</div>`;
    return;
  }

  const prePlan = String(opts.preselectPlan || "").trim();
  let selIdx = prePlan ? plans.findIndex(p => p.planName.toLowerCase() === prePlan.toLowerCase()) : -1;
  if (selIdx < 0) selIdx = plans.findIndex(p => p.planName.toLowerCase() === currentPlanCode.toLowerCase());
  if (selIdx < 0) selIdx = 0;

  _ftthPurState = {
    uid, s, subId: effSubId, zoneId: effZone, customerName: effName,
    isTrial: effIsTrial, isActiveSub, isChangeMode, currentPlanCode,
    op: effIsTrial ? "PurchaseFromTrial" : (isChangeMode ? "Change" : (isActiveSub ? "Extend" : "Renew")),
    months: plans[selIdx].commitmentPeriods.includes(1) ? 1 : (plans[selIdx].commitmentPeriods[0] || 1),
    changeType: FTTH_CFG.changeImmediate,
    payMethod: FTTH_CFG.payCard,
    isPaid: (window.__haronPendingSubReq && window.__haronPendingSubReq.portal === "ftth") ? !!window.__haronPendingSubReq.initialPaid : true,
    plans, selIdx, lastCalc: null,
    walletBalance: walletInfo ? walletInfo.balance : null,
    walletCurrency: (walletInfo && walletInfo.currency) || ftthLastExtra.currency || "IQD",
    lastPaymentUrl: "", lastOrderNumber: "", lastRequestId: ""
  };

  renderFtthPurchaseUI();
  ftthRecalcPrice();
}

function ftthUpdateWalletBanner() {
  const st = _ftthPurState;
  const el = document.getElementById("ftthWalletBannerBox");
  if (!st || !el) return;
  if (st.payMethod !== FTTH_CFG.payWallet) {
    el.style.display = "none";
    return;
  }
  el.style.display = "block";
  const bal = st.walletBalance;
  const plan = st.plans[st.selIdx];
  const need = Number((st.lastCalc && st.lastCalc.tot) || (plan ? plan.price * st.months : 0));
  if (bal == null) {
    el.style.cssText = "display:block;margin-top:8px;background:var(--m-card);border:1px solid #334155;color:#38BDF8;border-radius:10px;padding:8px 10px;font-size:12px;font-weight:700";
    el.textContent = "💼 محفظة الوكيل محدّدة (سيتم التحقق من الرصيد على السيرفر)";
  } else if (need > 0 && bal + 0.01 < need) {
    el.style.cssText = "display:block;margin-top:8px;background:#2A0E14;border:1px solid #EF4444;color:#FCA5A5;border-radius:10px;padding:8px 10px;font-size:12px;font-weight:700";
    el.textContent = `⚠ رصيد محفظة الوكيل غير كافٍ: ${fmtIqdNum(bal, st.walletCurrency)} (المطلوب: ${fmtIqdNum(need, st.walletCurrency)})`;
  } else {
    el.style.cssText = "display:block;margin-top:8px;background:#0B251B;border:1px solid #22C55E;color:#4ADE80;border-radius:10px;padding:8px 10px;font-size:12px;font-weight:700";
    el.textContent = `✓ رصيد محفظة الوكيل المتاح: ${fmtIqdNum(bal, st.walletCurrency)}`;
  }
}

function renderFtthPurchaseUI() {
  const st = _ftthPurState;
  const body = document.getElementById("ftthModalBody");
  if (!st || !body) return;
  const curPlan = st.plans[st.selIdx] || st.plans[0];
  const periods = (curPlan && Array.isArray(curPlan.commitmentPeriods) && curPlan.commitmentPeriods.length) ? curPlan.commitmentPeriods : [1, 2, 3, 4, 6, 12];
  if (!periods.includes(st.months)) st.months = periods[0] || 1;

  const isActualChange = !st.isTrial && (st.isChangeMode || st.op === "Change" || (curPlan && curPlan.planName.toUpperCase() !== st.currentPlanCode.toUpperCase()));
  const isWallet = st.payMethod === FTTH_CFG.payWallet;
  const estTot = Number((st.lastCalc && st.lastCalc.tot) || (curPlan ? curPlan.price * st.months : 0));
  const cur = (st.lastCalc && st.lastCalc.cur) || (curPlan && curPlan.currency) || "IQD";

  const planCards = st.plans.map((p, i) => {
    const act = i === st.selIdx;
    const isCurrent = p.planName.toUpperCase() === st.currentPlanCode.toUpperCase();
    return `
      <div onclick="ftthSelectPlan(${i})" class="ftth-plan-card ${act ? "on" : ""}" style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:11px 12px;border-radius:12px;cursor:pointer;background:${act ? "#0D2636" : "#0B1220"};border:1.5px solid ${act ? "#38BDF8" : "#1E293B"}">
        <div>
          <div style="font-size:14px;font-weight:800;color:${act ? "#38BDF8" : "#F8FAFC"}">${act ? "● " : ""}${escHtml(p.planName)}${isCurrent ? ' <span style="font-size:10.5px;color:#4ADE80;font-weight:700">(الحالية)</span>' : ""}</div>
          ${(p.speed || (p.title && p.title !== p.planName)) ? `<div style="font-size:11.5px;color:var(--m-muted);margin-top:2px" dir="ltr">${escHtml([p.speed, (p.title && p.title !== p.planName ? p.title : "")].filter(Boolean).join(" · "))}</div>` : ""}
        </div>
        <div style="color:${act ? "#38BDF8" : "#E2E8F0"};font-weight:900;font-size:13.5px;white-space:nowrap" dir="ltr">${p.price ? fmtIqdNum(p.price, p.currency) : "سعر مباشر"}</div>
      </div>`;
  }).join("");

  body.innerHTML = `
    <div class="box">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
        <div class="ftth-sec-hd" style="margin:0">اختر الباقة</div>
        <button type="button" class="btn btn-sm btn-ghost" style="width:auto;padding:4px 10px" onclick="ftthRecalcPrice()">↻ تحديث السعر</button>
      </div>
      <div style="display:grid;gap:7px">${planCards}</div>
      ${(!st.isTrial && st.isActiveSub) ? `
        <div class="ftth-sec-hd" style="margin-top:11px">توقيت التفعيل / التغيير</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
          <button type="button" class="btn btn-sm btn-ghost" style="${st.changeType === FTTH_CFG.changeImmediate ? "border-color:#38BDF8;color:#38BDF8;background:#0D2636" : ""}" onclick="ftthSetChangeType(true)">⚡ فوري الآن</button>
          <button type="button" class="btn btn-sm btn-ghost" style="${st.changeType === FTTH_CFG.changeNext ? "border-color:#38BDF8;color:#38BDF8;background:#0D2636" : ""}" onclick="ftthSetChangeType(false)">📅 عند انتهاء الاشتراك</button>
        </div>` : ""}
    </div>

    <div class="box">
      <div class="ftth-sec-hd">المدة (عدد الأشهر)</div>
      <div style="display:grid;grid-template-columns:repeat(${Math.min(periods.length, 4)},1fr);gap:6px">
        ${periods.map(m => `<button type="button" class="btn btn-sm btn-ghost" style="${st.months === m ? "border-color:#38BDF8;color:#38BDF8;background:#0D2636" : ""}" onclick="ftthSetPurMonths(${m})">${m} شهر</button>`).join("")}
      </div>

      <div class="ftth-sec-hd" style="margin-top:12px">طريقة الدفع</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
        <div onclick="ftthSetPayMethod('${FTTH_CFG.payCard}')" style="cursor:pointer;background:${!isWallet ? "#0C1E33" : "#0B1220"};border:1.5px solid ${!isWallet ? "#38BDF8" : "#1E293B"};border-radius:12px;padding:10px;text-align:center">
          <div style="font-size:13px;font-weight:800;color:${!isWallet ? "#38BDF8" : "#E2E8F0"}">🏦 بوابة تبادل</div>
          <div style="font-size:11px;color:var(--m-muted);margin-top:3px">بطاقة بنكية (Tabadul)</div>
        </div>
        <div onclick="ftthSetPayMethod('${FTTH_CFG.payWallet}')" style="cursor:pointer;background:${isWallet ? "#0B251B" : "#0B1220"};border:1.5px solid ${isWallet ? "#22C55E" : "#1E293B"};border-radius:12px;padding:10px;text-align:center">
          <div style="font-size:13px;font-weight:800;color:${isWallet ? "#4ADE80" : "#E2E8F0"}">💼 محفظة الوكيل</div>
          <div style="font-size:11.5px;font-weight:800;color:${isWallet ? "#4ADE80" : "#94A3B8"};margin-top:3px" dir="ltr">${st.walletBalance != null ? fmtIqdNum(st.walletBalance, st.walletCurrency) : "خصم من الرصيد"}</div>
        </div>
      </div>
      <div id="ftthWalletBannerBox" style="display:none"></div>

      <div class="ftth-sec-hd" style="margin-top:12px">حالة الاستلام من المشترك</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
        <button type="button" class="btn btn-sm btn-ghost" style="${st.isPaid ? "border-color:#22C55E;color:#4ADE80;background:#0B251B" : ""}" onclick="ftthSetPaidState(true)">✓ واصل (مدفوع)</button>
        <button type="button" class="btn btn-sm btn-ghost" style="${!st.isPaid ? "border-color:#F59E0B;color:#FBBF24;background:#2A1C0B" : ""}" onclick="ftthSetPaidState(false)">💳 دين (غير مدفوع)</button>
      </div>
    </div>

    <div id="ftthPriceBox" class="box" style="border-color:#38BDF855;text-align:center">
      ${st.lastCalc ? `
        <div style="font-size:21px;font-weight:900;color:#4ADE80" dir="ltr">${fmtIqdNum(st.lastCalc.tot, st.lastCalc.cur)}</div>
        <div style="font-size:12px;color:var(--m-muted);margin-top:4px">سعر الشهر: <b dir="ltr">${fmtIqdNum(st.lastCalc.single, st.lastCalc.cur)}</b> × ${st.months} شهر</div>
        ${st.lastCalc.disc > 0 ? `<div style="font-size:12px;color:#FBBF24;margin-top:3px">🎁 خصم عرض المشترك: <b dir="ltr">-${fmtIqdNum(st.lastCalc.disc, st.lastCalc.cur)}</b></div>` : ""}
        ${st.lastCalc.offerTxt ? `<div style="font-size:11.5px;color:#38BDF8;margin-top:3px">${escHtml(st.lastCalc.offerTxt)}</div>` : ""}
      ` : `<span style="color:var(--m-muted)">⏳ جاري حساب السعر والعروض من سيرفر FTTH...</span>`}
    </div>

    <div id="ftthPurMsg" class="status" style="display:none;margin-bottom:10px"></div>
    <div id="ftthTabadulActionBox" style="display:none;margin-bottom:10px"></div>
    <button id="ftthPurSubmitBtn" type="button" class="btn btn-green" onclick="ftthSubmitPurchase()">
      ${isWallet
        ? `💼 تفعيل عبر محفظة الوكيل${estTot > 0 ? " · " + fmtIqdNum(estTot, cur) : ""}`
        : `🏦 ${isActualChange ? "تغيير وتفعيل" : "تفعيل"} عبر بوابة تبادل${estTot > 0 ? " · " + fmtIqdNum(estTot, cur) : ""}`}
    </button>
  `;
  ftthUpdateWalletBanner();
}

function ftthSelectPlan(i) { _ftthPurState.selIdx = i; _ftthPurState.lastCalc = null; renderFtthPurchaseUI(); ftthRecalcPrice(); }
function ftthSetPurMonths(m) { _ftthPurState.months = m; _ftthPurState.lastCalc = null; renderFtthPurchaseUI(); ftthRecalcPrice(); }
function ftthSetPurOp(op) { _ftthPurState.op = op; _ftthPurState.lastCalc = null; renderFtthPurchaseUI(); ftthRecalcPrice(); }
function ftthSetChangeType(imm) { _ftthPurState.changeType = imm ? FTTH_CFG.changeImmediate : FTTH_CFG.changeNext; _ftthPurState.lastCalc = null; renderFtthPurchaseUI(); ftthRecalcPrice(); }
function ftthSetPayMethod(pm) { _ftthPurState.payMethod = pm; renderFtthPurchaseUI(); }
function ftthSetPaidState(paid) { _ftthPurState.isPaid = !!paid; renderFtthPurchaseUI(); }

async function ftthRecalcPrice() {
  const st = _ftthPurState;
  const pBox = document.getElementById("ftthPriceBox");
  if (!st || !pBox || !st.plans.length) return;
  const plan = st.plans[st.selIdx];
  pBox.innerHTML = `<span style="color:var(--m-muted)">⏳ جاري حساب السعر والعروض من سيرفر FTTH...</span>`;

  const isActualChange = !st.isTrial && (st.isChangeMode || st.op === "Change" || plan.planName.toUpperCase() !== st.currentPlanCode.toUpperCase());
  const candidates = [];
  if (st.isTrial || String(st.subId).toUpperCase().startsWith("T")) {
    candidates.push(["PurchaseFromTrial", false]);
  } else if (isActualChange) {
    candidates.push(["Change", false], ["Change", true], ["Extend", true], ["Renew", false]);
  } else {
    candidates.push(["Extend", true], ["Renew", false], ["Change", false]);
  }

  const seenC = new Set();
  const svcJson = JSON.stringify({ value: plan.planValue, type: "Base" });
  let lastR = null;

  for (const [opType, withChangeType] of candidates) {
    const key = `${opType}|${withChangeType ? 1 : 0}`;
    if (seenC.has(key)) continue;
    seenC.add(key);
    let qs = `subscriptions/calculate-price?bundleId=${encodeURIComponent(plan.bundleId)}`
      + `&commitmentPeriodValue=${st.months}`
      + `&planOperationType=${encodeURIComponent(opType)}`
      + `&subscriptionId=${encodeURIComponent(st.subId)}`
      + `&services=${encodeURIComponent(svcJson)}`
      + `&salesType=0`;
    if (withChangeType) qs += `&changeType=${encodeURIComponent(st.changeType)}`;
    const r = await ftthApiGet(qs);
    lastR = r;
    if (r.ok && r.json && r.json.model) {
      const m = r.json.model;
      const tot = Number((m.totalPrice && m.totalPrice.value) || plan.price * st.months || 0);
      const single = Number((m.singleMonthPrice && m.singleMonthPrice.value) || plan.price || tot);
      const disc = Number((m.totalOffersDiscount && m.totalOffersDiscount.value) || 0);
      const cur = (m.totalPrice && m.totalPrice.currency) || plan.currency || "IQD";
      let offerTxt = "";
      if (Array.isArray(m.offers) && m.offers.length) {
        const o = m.offers[0] || {};
        offerTxt = [o.displayValue, o.description].filter(Boolean).join(" · ");
      }
      st.lastCalc = { tot, single, disc, cur, offerTxt };
      pBox.innerHTML = `
        <div style="font-size:21px;font-weight:900;color:#4ADE80" dir="ltr">${fmtIqdNum(tot, cur)}</div>
        <div style="font-size:12px;color:var(--m-muted);margin-top:4px">سعر الشهر: <b dir="ltr">${fmtIqdNum(single, cur)}</b> × ${st.months} شهر</div>
        ${disc > 0 ? `<div style="font-size:12px;color:#FBBF24;margin-top:3px">🎁 خصم عرض المشترك: <b dir="ltr">-${fmtIqdNum(disc, cur)}</b></div>` : ""}
        ${offerTxt ? `<div style="font-size:11.5px;color:#38BDF8;margin-top:3px">${escHtml(offerTxt)}</div>` : ""}
      `;
      const btn = document.getElementById("ftthPurSubmitBtn");
      if (btn) {
        const isW = st.payMethod === FTTH_CFG.payWallet;
        btn.textContent = isW
          ? `💼 تفعيل عبر محفظة الوكيل · ${fmtIqdNum(tot, cur)}`
          : `🏦 ${isActualChange ? "تغيير وتفعيل" : "تفعيل"} عبر بوابة تبادل · ${fmtIqdNum(tot, cur)}`;
      }
      ftthUpdateWalletBanner();
      return;
    }
  }

  const est = (plan.price || 0) * st.months;
  st.lastCalc = { tot: est, single: plan.price || 0, disc: 0, cur: plan.currency || "IQD", offerTxt: "" };
  pBox.innerHTML = `<div style="font-size:12px;color:#FBBF24">سعر تقديري (${escHtml(ftthExtractErr(lastR || {}, "تعذر حساب العرض"))}): <b dir="ltr">${fmtIqdNum(est, plan.currency || "IQD")}</b></div>`;
  ftthUpdateWalletBanner();
}

function ftthFormatWaPhone(raw) {
  let d = String(raw || "").replace(/\D/g, "");
  if (d.startsWith("00964")) d = d.slice(2);
  else if (d.startsWith("07") && d.length === 11) d = "964" + d.slice(1);
  else if (d.startsWith("7") && d.length === 10) d = "964" + d;
  return d;
}

async function ftthFinalizePurchaseUi(orderNum = "", requestId = "") {
  const st = _ftthPurState;
  if (!st) return;
  const plan = st.plans[st.selIdx] || {};
  const simPrice = Math.round((st.lastCalc && st.lastCalc.tot) || ((plan.price || 0) * st.months) || 0);
  const cur = (st.lastCalc && st.lastCalc.cur) || plan.currency || "IQD";

  if (st.isPaid && requestId) {
    try { await ftthApiPostJson(`requests/${encodeURIComponent(requestId)}/mark-as-paid`, {}); } catch (_) {}
  }

  // تسجيل الدين محلياً عند اختيار "غير مدفوع" إن كان محرك الديون متاحاً
  let debtNote = "";
  if (!st.isPaid && simPrice > 0) {
    try {
      const _debtFn = window.HaronDebtEngine && (window.HaronDebtEngine.adjustUserDebt || window.HaronDebtEngine.adjustDebt);
      if (typeof _debtFn === "function") {
        await _debtFn(st.uid, simPrice, `تجديد FTTH غير مدفوع (${plan.planName} · ${st.months} شهر)`);
        debtNote = `وتم تسجيل ${fmtIqdNum(simPrice, cur)} في بطاقة الديون`;
      } else {
        debtNote = `الحالة: دين غير مدفوع (${fmtIqdNum(simPrice, cur)})`;
      }
    } catch (_) {
      debtNote = `الحالة: دين غير مدفوع (${fmtIqdNum(simPrice, cur)})`;
    }
  }

  if (window.__haronPendingSubReq && window.__haronPendingSubReq.portal === "ftth" && typeof window.__wSubCompleteExternalRenewal === "function") {
    const _reqCtx = window.__haronPendingSubReq;
    window.__haronPendingSubReq = null;
    try {
      await window.__wSubCompleteExternalRenewal(
        _reqCtx.reqId,
        _reqCtx.username,
        `${plan.planName || "FTTH"} · ${st.months} شهر`,
        !!st.isPaid,
        fmtIqdNum(simPrice, cur)
      );
    } catch (_) {}
  }

  const expDt = new Date();
  expDt.setDate(expDt.getDate() + (st.months * 30));
  const estExp = expDt.toISOString().slice(0, 10);
  const waText = [
    "✓ *وصل تفعيل / تجديد اشتراك الإنترنت (FTTH)*",
    `المشترك: ${st.customerName}`,
    `الباقة: ${plan.planName || "—"}${plan.speed ? " (" + plan.speed + ")" : ""}`,
    `المدة: ${st.months} شهر`,
    `المبلغ: ${fmtIqdNum(simPrice, cur)}`,
    `الحالة: ${st.isPaid ? "واصل (مدفوع) ✓" : "غير مدفوع (دين)"}`,
    `تاريخ الانتهاء المتوقع: ${estExp}`,
    orderNum ? `رقم العملية: #${orderNum}` : ""
  ].filter(Boolean).join("\n");
  const waPhone = ftthFormatWaPhone((st.s && st.s.phone) || "");
  const waHref = (waPhone ? `https://wa.me/${waPhone}?text=` : "https://wa.me/?text=") + encodeURIComponent(waText);

  const tabBox = document.getElementById("ftthTabadulActionBox");
  const msg = document.getElementById("ftthPurMsg");
  if (msg) {
    msg.style.display = "block";
    msg.style.color = "#4ADE80";
    msg.textContent = `✓ تم تفعيل اشتراك ${st.customerName} بنجاح${orderNum ? " · رقم العملية #" + orderNum : ""}${debtNote ? " — " + debtNote : ""}`;
  }
  if (tabBox) {
    tabBox.style.display = "block";
    tabBox.innerHTML = `
      <div class="box" style="border-color:#22C55E88;text-align:center">
        <div style="font-size:13.5px;font-weight:800;color:#4ADE80;margin-bottom:6px">✓ اكتمل التفعيل بنجاح</div>
        <div style="font-size:12px;color:var(--m-text-sub);margin-bottom:10px">${escHtml(plan.planName || "")} · ${st.months} شهر · <b dir="ltr">${fmtIqdNum(simPrice, cur)}</b> · ${st.isPaid ? "واصل ✓" : "دين"}</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
          <a class="btn btn-sm" style="background:#123524;color:#4ADE80;border:1px solid #22C55E;text-decoration:none;display:flex;align-items:center;justify-content:center" href="${waHref}" target="_blank" rel="noopener">💬 وصل واتساب</a>
          <button type="button" class="btn btn-sm btn-ghost" onclick="closeFtthSheet();refreshAll()">إغلاق وتحديث</button>
        </div>
      </div>`;
  }
  if (typeof refreshAll === "function") refreshAll();
}

async function ftthSubmitPurchase() {
  const st = _ftthPurState;
  if (!st || !st.plans.length) return;
  const plan = st.plans[st.selIdx];
  const simPrice = Math.round((st.lastCalc && st.lastCalc.tot) || (plan.price * st.months) || 0);
  const cur = (st.lastCalc && st.lastCalc.cur) || plan.currency || "IQD";
  const isWallet = st.payMethod === FTTH_CFG.payWallet;
  const methodLbl = isWallet ? "محفظة الوكيل" : "بوابة تبادل";

  if (isWallet && st.walletBalance != null && simPrice > 0 && st.walletBalance + 0.01 < simPrice) {
    if (!confirm(`تنبيه: رصيد محفظة الوكيل (${fmtIqdNum(st.walletBalance, st.walletCurrency)}) أقل من المطلوب (${fmtIqdNum(simPrice, cur)}). هل تريد المتابعة على أي حال؟`)) return;
  } else {
    if (!confirm(`تأكيد تفعيل باقة (${plan.planName}) لمدة ${st.months} شهر بمبلغ ${fmtIqdNum(simPrice, cur)} عبر ${methodLbl}؟`)) return;
  }

  const btn = document.getElementById("ftthPurSubmitBtn");
  const msg = document.getElementById("ftthPurMsg");
  const tabBox = document.getElementById("ftthTabadulActionBox");
  if (btn) btn.disabled = true;
  if (tabBox) { tabBox.style.display = "none"; tabBox.innerHTML = ""; }
  if (msg) { msg.style.display = "block"; msg.style.color = "#38BDF8"; msg.textContent = `⏳ جاري تنفيذ التفعيل عبر ${methodLbl}...`; }

  const payDetails = { paymentMethod: st.payMethod };
  if (st.payMethod === FTTH_CFG.payCard) {
    payDetails.statusPageBaseUrl = "https://admin.ftth.iq/page/tabadul-payment-status";
  } else if (st.payMethod === FTTH_CFG.payWallet) {
    payDetails.walletSource = "Partner";
  }

  const services = [{ value: plan.planValue, type: "Base" }];
  let r;
  if (st.isTrial || String(st.subId).toUpperCase().startsWith("T")) {
    r = await ftthApiPostJson("subscriptions/purchase", {
      zoneId: st.zoneId,
      bundleId: plan.bundleId,
      services,
      commitmentPeriod: st.months,
      trialSubscriptionId: st.subId,
      simulatedPrice: simPrice,
      salesType: 0,
      paymentDetails: payDetails
    });
  } else {
    // مطابق للتطبيق: جميع عمليات التجديد / التمديد / تغيير الباقة تستخدم POST subscriptions/{id}/change
    const body = {
      bundleId: plan.bundleId,
      simulatedPrice: simPrice,
      commitmentPeriodValue: st.months,
      services,
      salesType: 0,
      changeType: st.isActiveSub ? st.changeType : 0,
      paymentDetails: payDetails
    };
    r = await ftthApiPostJson(`subscriptions/${encodeURIComponent(st.subId)}/change`, body);
  }

  if (btn) btn.disabled = false;
  if (r.ok) {
    const mObj = (r.json && r.json.model) || r.json || {};
    const payUrl = ftthOptCleanStr(mObj, "paymentUrl") || ftthOptCleanStr(r.json, "paymentUrl");
    const orderNum = ftthOptCleanStr(mObj, "orderNumber") || ftthOptCleanStr(r.json, "orderNumber") || ftthOptCleanStr(mObj, "orderId");
    const reqId = ftthOptCleanStr(mObj, "requestId") || ftthOptCleanStr(r.json, "requestId");
    st.lastPaymentUrl = payUrl;
    st.lastOrderNumber = orderNum;
    st.lastRequestId = reqId;

    if (payUrl && /^https?:\/\//i.test(payUrl)) {
      if (msg) {
        msg.style.color = "#38BDF8";
        msg.textContent = `✓ تم إنشاء طلب الدفع عبر تبادل${orderNum ? " (#" + orderNum + ")" : ""} — أكمل الدفع بالبطاقة ثم اضغط «أتممت الدفع».`;
      }
      const w = window.open(payUrl, "_blank");
      if (tabBox) {
        tabBox.style.display = "block";
        tabBox.innerHTML = `
          <div class="box" style="border-color:#38BDF888;text-align:center">
            <div style="font-size:12.5px;color:var(--m-text);margin-bottom:8px">${w ? "تم فتح صفحة بوابة تبادل في نافذة جديدة" : "اضغط الزر أدناه لفتح صفحة الدفع بالبطاقة عبر تبادل"}</div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
              <a class="btn btn-sm" style="background:#0284C7;color:#fff;text-decoration:none;display:flex;align-items:center;justify-content:center" href="${escHtml(payUrl)}" target="_blank" rel="noopener">💳 فتح بوابة تبادل</a>
              <button type="button" class="btn btn-sm btn-green" onclick="ftthFinalizePurchaseUi('${escHtml(orderNum)}','${escHtml(reqId)}')">✓ أتممت الدفع</button>
            </div>
          </div>`;
      }
    } else {
      await ftthFinalizePurchaseUi(orderNum, reqId);
      if (typeof window.openWebActivationExportModal === "function") {
        const _fSub = (window.allSubs || []).find(x => String(x.id) === String(st.customerId || st.subId) || String(x.username || "") === String(st.username || "")) || {};
        const _expD = new Date(Date.now() + (Number(st.months || 1) * 30) * 86400000).toISOString().slice(0, 10);
        window.openWebActivationExportModal({
          subscriberName: _fSub.fullName || st.customerName || st.subId || "مشترك FTTH",
          username: _fSub.username || st.username || String(st.subId || ""),
          phone: (typeof window.getEffectiveWebPhone === "function") ? window.getEffectiveWebPhone(_fSub) : (_fSub.phone || ""),
          portalName: "الوطني FTTH",
          planName: `${plan.planName} (${st.months} شهر)`,
          amount: simPrice,
          isPaid: true,
          addedDebt: 0,
          totalDebt: Number(_fSub.loan || 0),
          expiryDate: _expD,
          note: orderNum ? `رقم الطلب: ${orderNum}` : ""
        });
      }
    }
  } else {
    if (msg) { msg.style.color = "#FCA5A5"; msg.textContent = ftthExtractErr(r, "فشل تنفيذ التفعيل"); }
  }
}

async function openFtthOnboardingModal() {
  _ftthOnbState = {
    step: 1, files: {}, zones: ftthLastExtra.zones || [],
    installOpts: [], plans: [], contractHtml: "",
    selPlan: "", selInstId: "", selInstName: "",
    sigCanvas: null, sigHasInk: false,
    form: {
      firstName: "", secondName: "", thirdName: "", fourthName: "", familyName: "",
      motherFirstName: "", motherSecondName: "", motherThirdName: "", motherFourthName: "",
      mobile: "", secondaryPhone: "", email: "",
      isNationalId: true, idNumber: "", idPlaceOfIssue: "", idIssuedAt: "2022-01-01",
      familyNumber: "", bookNumber: "", pageNumber: "", birthday: "1995-01-01",
      resCardNumber: "", resPlaceOfIssue: "", resIssuedAt: "2022-01-01",
      zoneId: (ftthLastExtra.zones[0] && ftthLastExtra.zones[0].id) || "",
      gps: "", address: "", neighbourhoodNumber: "", streetNumber: "", houseNumber: "", appartmentNumber: ""
    }
  };
  openFtthSheet("تسجيل مشترك FTTH جديد", "الخطوة 1 من 3 • البيانات والوثائق", `<div class="box" style="text-align:center;color:var(--m-muted)">جاري تجهيز المعالج وجلب المناطق والباقات...</div>`);
  const [rZones, rInst, rPlans, rContract] = await Promise.all([
    _ftthOnbState.zones.length ? Promise.resolve({ ok: false }) : ftthApiGet("locations/zones"),
    ftthApiGet("requests/customer-onboarding/installation-options"),
    ftthApiGet("plans/bundles?includePrices=true"),
    ftthApiGet("contracts")
  ]);
  if (rZones.ok && rZones.json && Array.isArray(rZones.json.items)) {
    _ftthOnbState.zones = rZones.json.items.map(x => ({ id: x.self.id, name: x.self.displayValue || x.self.id }));
    if (!_ftthOnbState.form.zoneId && _ftthOnbState.zones[0]) _ftthOnbState.form.zoneId = _ftthOnbState.zones[0].id;
  }
  if (rInst.ok && rInst.json && Array.isArray(rInst.json.items)) {
    _ftthOnbState.installOpts = rInst.json.items.map(x => ({ id: (x.self && x.self.id) || x.id, name: (x.self && x.self.displayValue) || x.displayValue || "قياسي" }));
    if (_ftthOnbState.installOpts[0]) { _ftthOnbState.selInstId = _ftthOnbState.installOpts[0].id; _ftthOnbState.selInstName = _ftthOnbState.installOpts[0].name; }
  }
  if (rPlans.ok && rPlans.json && Array.isArray(rPlans.json.items)) {
    rPlans.json.items.forEach(b => {
      (b.applicableSubscriptions || []).forEach(p => {
        _ftthOnbState.plans.push({ name: p.planName || p.basePlanId || p.displayValue || p.name || p.id || 'BASIC', price: (p.price && p.price.value) || 0 });
      });
    });
    if (_ftthOnbState.plans[0]) _ftthOnbState.selPlan = _ftthOnbState.plans[0].name;
  }
  if (rContract.ok && rContract.json) {
    _ftthOnbState.contractHtml = (rContract.json.model && (rContract.json.model.content || rContract.json.model.html)) || rContract.json.content || "";
  }
  renderFtthOnbStep();
}

function saveOnbInputsFromDom() {
  const f = _ftthOnbState && _ftthOnbState.form;
  if (!f) return;
  document.querySelectorAll("[data-onb]").forEach(el => {
    const k = el.getAttribute("data-onb");
    if (k === "isNationalId") f[k] = el.value === "1";
    else f[k] = el.value;
  });
}

function renderFtthOnbStep() {
  const st = _ftthOnbState, body = document.getElementById("ftthModalBody");
  if (!st || !body) return;
  const f = st.form;
  document.getElementById("ftthModalSub").textContent =
    st.step === 1 ? "الخطوة 1 من 3 • البيانات الشخصية والوثائق" :
    st.step === 2 ? "الخطوة 2 من 3 • الموقع الجغرافي والباقة" :
    "الخطوة 3 من 3 • العقد والتوقيع وإرسال الطلب";

  const inp = (k, lbl, ph = "", type = "text", ltr = false) =>
    `<label>${lbl}</label><input data-onb="${k}" type="${type}" ${ltr ? 'dir="ltr"' : ""} value="${escHtml(f[k] || "")}" placeholder="${ph}">`;
  const docRow = (slot, lbl) => {
    const done = !!st.files[slot];
    return `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;background:var(--m-card);border:1px solid ${done ? "#10B981" : "#1E293B"};border-radius:10px;padding:8px 10px;margin-bottom:7px">
      <div style="font-size:12px;color:${done ? "#4ADE80" : "#CBD5E1"}">${done ? "✓ " : ""}${lbl}</div>
      <label style="margin:0;background:var(--m-field);color:#38BDF8;padding:6px 10px;border-radius:8px;font-size:11px;font-weight:700;cursor:pointer;white-space:nowrap">
        ${done ? "تغيير الصورة" : "📷 اختيار صورة"}
        <input type="file" accept="image/*" style="display:none" onchange="ftthOnbUploadDoc('${slot}', this)">
      </label>
    </div>`;
  };

  if (st.step === 1) {
    body.innerHTML = `
      <div id="ftthOnbMsg" class="status" style="display:none;margin-bottom:10px"></div>
      <div class="box">
        <div class="ftth-sec-hd">👤 اسم المشترك واسم الأم</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
          <div>${inp("firstName", "الاسم الأول *")}</div>
          <div>${inp("secondName", "اسم الأب *")}</div>
          <div>${inp("thirdName", "اسم الجد *")}</div>
          <div>${inp("fourthName", "الاسم الرابع")}</div>
        </div>
        ${inp("familyName", "اللقب *")}
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
          <div>${inp("motherFirstName", "اسم الأم *")}</div>
          <div>${inp("motherSecondName", "أب الأم *")}</div>
          <div>${inp("motherThirdName", "جد الأم")}</div>
          <div>${inp("motherFourthName", "الاسم الرابع للأم")}</div>
        </div>
      </div>
      <div class="box">
        <div class="ftth-sec-hd">📱 الاتصال</div>
        ${inp("mobile", "رقم الموبايل * (سيصل عليه OTP)", "077xxxxxxxx", "tel", true)}
        ${inp("secondaryPhone", "رقم هاتف ثانوي (اختياري)", "078xxxxxxxx", "tel", true)}
        ${inp("email", "البريد الإلكتروني (اختياري)", "name@mail.com", "email", true)}
      </div>
      <div class="box">
        <div class="ftth-sec-hd">🪪 الهوية / البطاقة الموحدة</div>
        <label>نوع الوثيقة</label>
        <select data-onb="isNationalId">
          <option value="1" ${f.isNationalId ? "selected" : ""}>البطاقة الوطنية الموحدة</option>
          <option value="0" ${!f.isNationalId ? "selected" : ""}>هوية الأحوال المدنية</option>
        </select>
        ${inp("idNumber", "رقم البطاقة / الهوية *", "", "text", true)}
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
          <div>${inp("idPlaceOfIssue", "جهة الإصدار *")}</div>
          <div>${inp("idIssuedAt", "تاريخ الإصدار *", "", "date", true)}</div>
          <div>${inp("birthday", "تاريخ الميلاد *", "", "date", true)}</div>
          <div>${inp("familyNumber", "الرقم العائلي", "", "text", true)}</div>
          <div>${inp("bookNumber", "رقم السجل", "", "text", true)}</div>
          <div>${inp("pageNumber", "رقم الصحيفة", "", "text", true)}</div>
        </div>
        ${docRow("frontnatId", "الوجه الأمامي للبطاقة الموحدة *")}
        ${docRow("backnatId", "الوجه الخلفي للبطاقة الموحدة *")}
      </div>
      <div class="box">
        <div class="ftth-sec-hd">🏠 بطاقة السكن</div>
        ${inp("resCardNumber", "رقم بطاقة السكن *", "", "text", true)}
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
          <div>${inp("resPlaceOfIssue", "جهة الإصدار *")}</div>
          <div>${inp("resIssuedAt", "تاريخ الإصدار *", "", "date", true)}</div>
        </div>
        ${docRow("frontResId", "الوجه الأمامي لبطاقة السكن *")}
        ${docRow("backResId", "الوجه الخلفي لبطاقة السكن *")}
      </div>
      <button type="button" class="btn" onclick="ftthOnbNext(2)">التالي: الموقع والباقة ›</button>
    `;
  } else if (st.step === 2) {
    body.innerHTML = `
      <div id="ftthOnbMsg" class="status" style="display:none;margin-bottom:10px"></div>
      <div class="box">
        <div class="ftth-sec-hd">📍 الموقع الجغرافي والعنوان</div>
        <label>المنطقة (Zone) *</label>
        <select data-onb="zoneId">
          ${st.zones.map(z => `<option value="${escHtml(z.id)}" ${z.id === f.zoneId ? "selected" : ""}>${escHtml(z.name)}</option>`).join("")}
        </select>
        <label>إحداثيات GPS * (lat, lng)</label>
        <div style="display:flex;gap:6px;margin-bottom:8px">
          <input id="ftthOnbGpsInp" data-onb="gps" type="text" dir="ltr" style="margin:0" value="${escHtml(f.gps)}" placeholder="36.3489, 43.1577">
          <button type="button" class="btn btn-sm btn-green" style="width:auto;white-space:nowrap" onclick="ftthOnbGetGps()">📍 موقعي</button>
        </div>
        ${inp("address", "العنوان التفصيلي *")}
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
          <div>${inp("neighbourhoodNumber", "المحلة", "", "text", true)}</div>
          <div>${inp("streetNumber", "الزقاق", "", "text", true)}</div>
          <div>${inp("houseNumber", "الدار", "", "text", true)}</div>
          <div>${inp("appartmentNumber", "الشقة", "", "text", true)}</div>
        </div>
      </div>
      <div class="box">
        <div class="ftth-sec-hd">📦 خيار التنصيب والباقة</div>
        <label>خيار التنصيب</label>
        <select onchange="ftthOnbPickInst(this)">
          ${st.installOpts.map(o => `<option value="${escHtml(o.id)}" ${o.id === st.selInstId ? "selected" : ""}>${escHtml(o.name)}</option>`).join("")}
        </select>
        <label>الباقة المطلوبة *</label>
        <select onchange="_ftthOnbState.selPlan = this.value">
          ${st.plans.map(p => `<option value="${escHtml(p.name)}" ${p.name === st.selPlan ? "selected" : ""}>${escHtml(p.name)}${p.price ? " — " + fmtIqdNum(p.price) : ""}</option>`).join("")}
        </select>
      </div>
      <div style="display:grid;grid-template-columns:1fr 2fr;gap:8px">
        <button type="button" class="btn btn-ghost" onclick="ftthOnbNext(1)">‹ السابق</button>
        <button type="button" class="btn" onclick="ftthOnbNext(3)">التالي: العقد والتوقيع ›</button>
      </div>
    `;
  } else {
    const cleanContract = (st.contractHtml || "شروط وأحكام عقد المشروع الوطني للإنترنت FTTH.").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    body.innerHTML = `
      <div id="ftthOnbMsg" class="status" style="display:none;margin-bottom:10px"></div>
      <div class="box">
        <div class="ftth-sec-hd">📜 عقد الاشتراك</div>
        <div style="max-height:130px;overflow-y:auto;font-size:12px;color:var(--m-text-sub);line-height:1.6;background:var(--m-card);padding:10px;border-radius:10px">${escHtml(cleanContract)}</div>
      </div>
      <div class="box">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
          <span class="ftth-sec-hd" style="margin:0">✍ توقيع المشترك *</span>
          <button type="button" class="btn btn-sm btn-ghost" style="width:auto" onclick="ftthClearSig()">مسح التوقيع</button>
        </div>
        <canvas id="ftthSigCanvas" width="360" height="150" style="width:100%;height:150px;background:#FFFFFF;border-radius:10px;touch-action:none;cursor:crosshair"></canvas>
      </div>
      <div style="display:grid;grid-template-columns:1fr 2fr;gap:8px">
        <button type="button" class="btn btn-ghost" onclick="ftthOnbNext(2)">‹ السابق</button>
        <button id="ftthOnbSubBtn" type="button" class="btn btn-green" onclick="ftthSubmitOnboarding()">إرسال الطلب وتوليد OTP</button>
      </div>
    `;
    initFtthSigPad();
  }
}

function setOnbMsg(txt, ok = false) {
  const el = document.getElementById("ftthOnbMsg");
  if (!el) return;
  el.style.display = "block";
  el.style.color = ok ? "#4ADE80" : "#FCA5A5";
  el.textContent = txt;
}
function ftthOnbPickInst(sel) {
  _ftthOnbState.selInstId = sel.value;
  _ftthOnbState.selInstName = sel.options[sel.selectedIndex]?.text || "";
}
async function ftthOnbUploadDoc(slot, input) {
  const file = input.files && input.files[0];
  if (!file) return;
  saveOnbInputsFromDom();
  setOnbMsg("جاري ضغط ورفع الصورة إلى سيرفر FTTH...", true);
  const comp = await ftthCompressImage(file);
  const r = await ftthUploadFile(comp, slot + ".jpg");
  if (r.ok) {
    _ftthOnbState.files[slot] = r.id;
    renderFtthOnbStep();
    setOnbMsg("✓ تم رفع الصورة بنجاح", true);
  } else {
    setOnbMsg(r.error || "فشل رفع الصورة", false);
  }
}
function ftthOnbGetGps() {
  if (!navigator.geolocation) { setOnbMsg("المتصفح لا يدعم GPS", false); return; }
  setOnbMsg("جاري تحديد موقعك الحالي...", true);
  navigator.geolocation.getCurrentPosition(
    pos => {
      const val = `${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)}`;
      _ftthOnbState.form.gps = val;
      const inp = document.getElementById("ftthOnbGpsInp");
      if (inp) inp.value = val;
      setOnbMsg("✓ تم تحديد الموقع: " + val, true);
    },
    err => setOnbMsg("تعذر قراءة GPS: " + err.message, false),
    { enableHighAccuracy: true, timeout: 10000 }
  );
}
function ftthOnbNext(targetStep) {
  saveOnbInputsFromDom();
  const st = _ftthOnbState, f = st.form;
  if (targetStep === 2 && st.step === 1) {
    if (!f.firstName.trim() || !f.secondName.trim() || !f.mobile.trim()) { setOnbMsg("أكمل الاسم الأول واسم الأب ورقم الموبايل أولاً"); return; }
    if (!st.files.frontnatId || !st.files.backnatId || !st.files.frontResId || !st.files.backResId) {
      setOnbMsg("يرجى رفع صور البطاقة الموحدة وبطاقة السكن (أمام وخلف) أولاً"); return;
    }
  }
  if (targetStep === 3 && st.step === 2) {
    if (!f.gps.includes(",")) { setOnbMsg("حدد إحداثيات GPS أولاً (اضغط زر موقعي)"); return; }
  }
  st.step = targetStep;
  renderFtthOnbStep();
}
function initFtthSigPad() {
  const c = document.getElementById("ftthSigCanvas");
  if (!c) return;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#FFFFFF"; ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = "#0F172A"; ctx.lineWidth = 3; ctx.lineCap = "round";
  let drawing = false;
  const posOf = e => {
    const rect = c.getBoundingClientRect();
    const t = (e.touches && e.touches[0]) || e;
    return { x: (t.clientX - rect.left) * (c.width / rect.width), y: (t.clientY - rect.top) * (c.height / rect.height) };
  };
  const start = e => { e.preventDefault(); drawing = true; const p = posOf(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); _ftthOnbState.sigHasInk = true; };
  const move = e => { if (!drawing) return; e.preventDefault(); const p = posOf(e); ctx.lineTo(p.x, p.y); ctx.stroke(); };
  const end = () => { drawing = false; };
  c.onpointerdown = start; c.onpointermove = move; c.onpointerup = end; c.onpointerleave = end;
  _ftthOnbState.sigCanvas = c; _ftthOnbState.sigHasInk = false;
}
function ftthClearSig() {
  const c = _ftthOnbState && _ftthOnbState.sigCanvas;
  if (!c) return;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#FFFFFF"; ctx.fillRect(0, 0, c.width, c.height);
  _ftthOnbState.sigHasInk = false;
}
async function ftthSubmitOnboarding() {
  const st = _ftthOnbState, f = st.form;
  if (!st.sigHasInk) { setOnbMsg("يرجى رسم توقيع المشترك أولاً"); return; }
  const btn = document.getElementById("ftthOnbSubBtn");
  if (btn) btn.disabled = true;
  setOnbMsg("جاري رفع التوقيع وإرسال طلب المشترك الجديد...", true);

  const sigBlob = await new Promise(res => st.sigCanvas.toBlob(res, "image/png"));
  const upSig = await ftthUploadFile(sigBlob, "signature.png");
  if (!upSig.ok) { if (btn) btn.disabled = false; setOnbMsg(upSig.error, false); return; }

  const eng = v => ({ englishName: String(v || "").trim() || "بلا" });
  const toIso = d => d ? (d.includes("T") ? d : d + "T00:00:00.000Z") : new Date().toISOString();
  const cardNum = /^\d+$/.test(f.resCardNumber.trim()) ? Number(f.resCardNumber.trim()) : f.resCardNumber.trim();
  const contactItem = { email: f.email.trim() || null, mobile: f.mobile.trim() };
  if (f.secondaryPhone.trim()) contactItem.secondaryPhone = f.secondaryPhone.trim();

  const body = {
    requestContactInfo: {
      firstName: eng(f.firstName), secondName: eng(f.secondName), thirdName: eng(f.thirdName),
      fourthName: eng(f.fourthName), familyName: eng(f.familyName),
      motherFirstName: eng(f.motherFirstName), motherSecondName: eng(f.motherSecondName),
      motherThirdName: eng(f.motherThirdName), motherFourthName: eng(f.motherFourthName),
      contactInfo: [contactItem],
      nationalId: {
        officialDocument: { frontFileId: st.files.frontnatId, backFileId: st.files.backnatId },
        idNumber: f.idNumber.trim(), placeOfIssue: f.idPlaceOfIssue.trim(),
        issuedAt: toIso(f.idIssuedAt), idType: { id: f.isNationalId ? "0" : "1" },
        familyNumber: f.familyNumber.trim(), bookNumber: f.bookNumber.trim(),
        pageNumber: f.pageNumber.trim(), birthday: f.birthday.trim()
      },
      residenceId: {
        cardNumber: cardNum, placeOfIssue: f.resPlaceOfIssue.trim(),
        officialDocument: { frontFileId: st.files.frontResId, backFileId: st.files.backResId },
        issuedAt: toIso(f.resIssuedAt)
      }
    },
    subscription: { id: null, planName: st.selPlan, username: null, password: null },
    requestAccountSiteInfo: {
      gpsCoordinates: f.gps.trim(), address: f.address.trim(),
      appartmentNumber: f.appartmentNumber.trim(), houseNumber: f.houseNumber.trim(),
      neighbourhoodNumber: f.neighbourhoodNumber.trim(), streetNumber: f.streetNumber.trim(),
      zoneId: f.zoneId.trim()
    },
    installationOption: { id: st.selInstId, displayValue: st.selInstName },
    signatureFileId: upSig.id
  };

  const r = await ftthApiPostJson("requests/customer-onboarding", body);
  if (btn) btn.disabled = false;
  if (r.ok) {
    const reqId = (r.json && (r.json.id || (r.json.model && r.json.model.id))) || "";
    renderFtthOtpStep(f.mobile.trim(), reqId);
  } else {
    setOnbMsg(ftthExtractErr(r, "فشل إرسال طلب المشترك الجديد"), false);
  }
}

function renderFtthOtpStep(phone, requestId) {
  document.getElementById("ftthModalSub").textContent = "تأكيد رمز التحقق (OTP)";
  document.getElementById("ftthModalBody").innerHTML = `
    <div class="box" style="border-color:#10B98166">
      <div style="color:#4ADE80;font-weight:800;margin-bottom:6px">✓ تم إنشاء الطلب بنجاح!</div>
      <div class="meta">أدخل رمز التحقق (OTP) المرسل إلى الرقم <b dir="ltr">${escHtml(phone)}</b>:</div>
      <input id="ftthOtpCode" type="tel" dir="ltr" placeholder="123456" style="margin-top:8px;text-align:center;font-size:18px;letter-spacing:4px">
      <div id="ftthOtpMsg" class="status" style="display:none;margin-bottom:8px"></div>
      <button type="button" class="btn btn-green" onclick="ftthVerifyOtp('${escHtml(phone)}')">تأكيد رمز OTP</button>
      <button type="button" class="btn btn-ghost" style="margin-top:8px" onclick="openFtthTasksModal()">الانتقال إلى مهام الربط</button>
    </div>
  `;
}
async function ftthVerifyOtp(phone) {
  const otp = (document.getElementById("ftthOtpCode")?.value || "").trim();
  const msg = document.getElementById("ftthOtpMsg");
  if (!otp) return;
  if (msg) { msg.style.display = "block"; msg.style.color = "#38BDF8"; msg.textContent = "جاري التحقق من الرمز..."; }
  const r = await ftthApiPostJson("requests/otp-validation", { phoneNumber: phone, otp, requestType: 0 });
  if (r.ok) {
    if (msg) { msg.style.color = "#4ADE80"; msg.textContent = "✓ تم تأكيد OTP بنجاح! يمكنك الآن إكمال مهمة الربط."; }
    refreshAll();
  } else {
    if (msg) { msg.style.color = "#FCA5A5"; msg.textContent = ftthExtractErr(r, "رمز OTP غير صحيح"); }
  }
}

async function openFtthTasksModal() {
  openFtthSheet("مهام الربط والتنصيب (FTTH)", "اضغط على أي مهمة لإكمال الربط أو عرض التفاصيل", `<div class="box" style="text-align:center;color:var(--m-muted)">جاري جلب المهام...</div>`);
  const [r0, r1, r2] = await Promise.all([
    ftthApiGet("tasks?pageSize=30&pageNumber=1&sortCriteria.property=createdAt&sortCriteria.direction=desc&hierarchyLevel=0"),
    ftthApiGet("tasks?pageSize=30&pageNumber=1&sortCriteria.property=createdAt&sortCriteria.direction=desc&status=0&hierarchyLevel=1"),
    ftthApiGet("tasks?pageSize=30&pageNumber=1&sortCriteria.property=createdAt&sortCriteria.direction=desc&status=1&hierarchyLevel=1")
  ]);
  const seen = new Set(), tasks = [];
  [r0, r1, r2].forEach(r => {
    if (r.ok && r.json && Array.isArray(r.json.items)) {
      r.json.items.forEach(o => {
        const id = (o.self && o.self.id) || o.id || "";
        if (!id || seen.has(id)) return;
        seen.add(id); tasks.push(o);
      });
    }
  });
  const body = document.getElementById("ftthModalBody");
  if (!tasks.length) { body.innerHTML = `<div class="box" style="text-align:center;color:var(--m-muted)">لا توجد مهام حالياً.</div>`; return; }
  body.innerHTML = tasks.map(t => {
    const id = (t.self && t.self.id) || t.id;
    const title = (t.self && t.self.displayValue) || (t.type && t.type.displayValue) || "مهمة ربط";
    const cust = (t.customer && t.customer.displayValue) || "—";
    const stName = (t.status && t.status.displayValue) || t.status || "—";
    const zone = (t.zone && t.zone.displayValue) || "—";
    const zid = (t.zone && t.zone.id) || "";
    const isDone = String(stName).toLowerCase().includes("complet") || String(stName).includes("مكتمل");
    return `<div class="box" style="cursor:pointer;border-color:${isDone ? "#10B98155" : "#38BDF855"}" onclick="openFtthTaskConnectForm('${escHtml(id)}','${escHtml(zid)}','${escHtml(title)}','${escHtml(cust)}',${isDone})">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <b style="color:var(--m-text)">${escHtml(cust)}</b>
        <span class="st-badge ${isDone ? "st-on" : "st-act"}">${escHtml(stName)}</span>
      </div>
      <div class="meta" style="margin-top:4px">${escHtml(title)} • ${escHtml(zone)}</div>
      <div style="font-size:11px;color:var(--m-muted);margin-top:3px" dir="ltr">${normalizeIsoDate(t.createdAt)}</div>
    </div>`;
  }).join("");
}

async function openFtthTaskConnectForm(taskId, zoneId, title, custName, isDone) {
  openFtthSheet(custName || "مهمة ربط", title, `<div class="box" style="text-align:center;color:var(--m-muted)">جاري جلب تفاصيل المهمة وعناصر الشبكة...</div>`);
  const [rDet, rConn, rVend, rFdts] = await Promise.all([
    ftthApiGet("tasks/" + encodeURIComponent(taskId)),
    isDone ? ftthApiGet("tasks/customer-connections/" + encodeURIComponent(taskId)) : Promise.resolve({ ok: false }),
    isDone ? Promise.resolve({ ok: false }) : ftthApiGet("network-elements/ont-vendors"),
    (!isDone && zoneId) ? ftthApiGet("network-elements/fdts?zoneId=" + encodeURIComponent(zoneId)) : Promise.resolve({ ok: false })
  ]);
  const body = document.getElementById("ftthModalBody");
  if (isDone && rConn.ok && rConn.json && rConn.json.model) {
    const m = rConn.json.model;
    body.innerHTML = `<div class="box">
      <div class="ftth-sec-hd">✓ تفاصيل الربط المكتمل</div>
      <div class="ftth-kv"><span>يوزر الجهاز</span><b dir="ltr">${escHtml(m.deviceUsername || "—")}</b></div>
      <div class="ftth-kv"><span>سيريال ONT</span><b dir="ltr">${escHtml(m.deviceSerial || m.ontSerial || "—")}</b></div>
      <div class="ftth-kv"><span>مزوّد ONT</span><b dir="ltr">${escHtml((m.ontVendor && m.ontVendor.displayValue) || "—")}</b></div>
      <div class="ftth-kv"><span>FDT / FAT</span><b dir="ltr">${escHtml((m.fdt && m.fdt.displayValue) || "—")} • ${escHtml((m.fat && m.fat.displayValue) || "—")}</b></div>
    </div><button type="button" class="btn btn-ghost" onclick="openFtthTasksModal()">‹ رجوع للمهام</button>`;
    return;
  }

  const vendors = (rVend.ok && rVend.json && rVend.json.model && rVend.json.model.ontVendors) || [];
  const detM = (rDet.ok && rDet.json && rDet.json.model) || {};
  const effZoneId = zoneId || (detM.zone && detM.zone.id) || (ftthLastExtra.zones[0] && ftthLastExtra.zones[0].id) || "";
  let fdts = (rFdts.ok && rFdts.json && ((rFdts.json.model && rFdts.json.model.fdts) || rFdts.json.items)) || [];
  if (!fdts.length && effZoneId) {
    const rF2 = await ftthApiGet("network-elements/fdts?zoneId=" + encodeURIComponent(effZoneId));
    fdts = (rF2.ok && rF2.json && ((rF2.json.model && rF2.json.model.fdts) || rF2.json.items)) || [];
  }
  _ftthTaskConnState = { taskId, fats: [] };

  body.innerHTML = `
    <div id="ftthTaskMsg" class="status" style="display:none;margin-bottom:10px"></div>
    <div class="box">
      <label>اسم مستخدم الجهاز (Device Username) *</label>
      <div style="display:flex;gap:6px;margin-bottom:8px">
        <input id="tcUser" type="text" dir="ltr" style="margin:0" placeholder="username">
        <button type="button" class="btn btn-sm btn-ghost" style="width:auto" onclick="ftthValidateTaskField('user')">فحص</button>
      </div>
      <label>كلمة مرور الجهاز (Device Password) *</label>
      <div style="display:flex;gap:6px;margin-bottom:8px">
        <input id="tcPass" type="text" dir="ltr" style="margin:0" placeholder="password">
        <button type="button" class="btn btn-sm btn-ghost" style="width:auto" onclick="ftthValidateTaskField('pass')">فحص</button>
      </div>
      <label>سيريال ONT *</label>
      <input id="tcSerial" type="text" dir="ltr" placeholder="HWTC...">
      <label>مزوّد ONT *</label>
      <select id="tcVend">${vendors.map(v => `<option value="${escHtml(v.id || (v.self && v.self.id))}">${escHtml(v.displayValue || (v.self && v.self.displayValue) || v.id)}</option>`).join("")}</select>
      <label>الكابينة (FDT) *</label>
      <select id="tcFdt" onchange="ftthLoadTaskFats(this.value)">
        <option value="">— اختر FDT (${fdts.length}) —</option>
        ${fdts.map(x => `<option value="${escHtml(x.id || (x.self && x.self.id))}">${escHtml(x.displayValue || (x.self && x.self.displayValue) || x.id)}</option>`).join("")}
      </select>
      <label>بحث واختيار FAT *</label>
      <input id="tcFatSearch" type="search" placeholder="ابحث عن رقم FAT..." oninput="ftthFilterTaskFats(this.value)">
      <select id="tcFat"><option value="">— اختر FDT أولاً —</option></select>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
        <div><label>رقم نقطة التجهيز</label><input id="tcSupply" type="text" dir="ltr" value="0"></div>
        <div><label>كود التنصيب (إن وُجد)</label><input id="tcCode" type="text" dir="ltr" value=""></div>
      </div>
    </div>
    <button id="tcSubmitBtn" type="button" class="btn btn-green" onclick="ftthSubmitTaskConnect()">إكمال الربط وتفعيل الجهاز</button>
    <button type="button" class="btn btn-ghost" style="margin-top:8px" onclick="openFtthTasksModal()">‹ رجوع للمهام</button>
  `;
}

async function ftthValidateTaskField(kind) {
  const msg = document.getElementById("ftthTaskMsg");
  const val = (document.getElementById(kind === "user" ? "tcUser" : "tcPass")?.value || "").trim();
  if (!val) return;
  const ep = kind === "user" ? `subscriptions/validate-username?username=${encodeURIComponent(val)}` : `subscriptions/validate-password?password=${encodeURIComponent(val)}`;
  const r = await ftthApiGet(ep);
  if (msg) {
    msg.style.display = "block";
    msg.style.color = r.ok ? "#4ADE80" : "#FCA5A5";
    msg.textContent = r.ok ? "✓ القيمة مقبولة وصحيحة" : ftthExtractErr(r, "قيمة غير مقبولة");
  }
}
async function ftthLoadTaskFats(fdtId) {
  const sel = document.getElementById("tcFat");
  if (!sel || !fdtId) return;
  sel.innerHTML = `<option value="">جاري جلب FATs...</option>`;
  const r = await ftthApiGet("network-elements/fats?fdtId=" + encodeURIComponent(fdtId));
  _ftthTaskConnState.fats = (r.ok && r.json && ((r.json.model && r.json.model.fats) || r.json.items)) || [];
  ftthFilterTaskFats("");
}
function ftthFilterTaskFats(q) {
  const sel = document.getElementById("tcFat");
  if (!sel || !_ftthTaskConnState) return;
  const ql = String(q || "").trim().toLowerCase();
  const list = _ftthTaskConnState.fats.filter(x => !ql || String(x.displayValue || x.id || "").toLowerCase().includes(ql));
  sel.innerHTML = list.length
    ? list.map(x => `<option value="${escHtml(x.id || (x.self && x.self.id))}">${escHtml(x.displayValue || (x.self && x.self.displayValue) || x.id)}</option>`).join("")
    : `<option value="">لا توجد نتائج</option>`;
}
async function ftthSubmitTaskConnect() {
  const st = _ftthTaskConnState;
  const msg = document.getElementById("ftthTaskMsg");
  const body = {
    taskId: st.taskId,
    deviceUsername: (document.getElementById("tcUser")?.value || "").trim(),
    devicePassword: document.getElementById("tcPass")?.value || "",
    pointSupplyNumber: (document.getElementById("tcSupply")?.value || "0").trim() || "0",
    deviceSerial: (document.getElementById("tcSerial")?.value || "").trim().toUpperCase(),
    fat: document.getElementById("tcFat")?.value || "",
    fdt: document.getElementById("tcFdt")?.value || "",
    ontVendor: document.getElementById("tcVend")?.value || "",
    installationCode: (document.getElementById("tcCode")?.value || "").trim()
  };
  if (!body.deviceUsername || !body.devicePassword || !body.deviceSerial || !body.fdt || !body.fat) {
    if (msg) { msg.style.display = "block"; msg.style.color = "#FCA5A5"; msg.textContent = "أكمل جميع الحقول المطلوبة (اليوزر، كلمة المرور، السيريال، FDT، FAT)"; }
    return;
  }
  const btn = document.getElementById("tcSubmitBtn");
  if (btn) btn.disabled = true;
  if (msg) { msg.style.display = "block"; msg.style.color = "#38BDF8"; msg.textContent = "جاري إرسال بيانات الربط..."; }
  const r = await ftthApiPostJson("tasks/customer-connections", body);
  if (btn) btn.disabled = false;
  if (r.ok) {
    if (msg) { msg.style.color = "#4ADE80"; msg.textContent = "✓ تم إكمال مهمة الربط وتفعيل الجهاز بنجاح!"; }
    refreshAll();
  } else {
    if (msg) { msg.style.color = "#FCA5A5"; msg.textContent = ftthExtractErr(r, "فشل إكمال الربط"); }
  }
}

async function openFtthTicketsModal() {
  openFtthSheet("تذاكر الدعم الفني (FTTH)", "", `<div class="box" style="text-align:center;color:var(--m-muted)">جاري جلب التذاكر...</div>`);
  const r = await ftthApiGet("support/tickets?pageSize=40&pageNumber=1&sortCriteria.property=createdAt&sortCriteria.direction=desc&hierarchyLevel=0");
  const items = (r.ok && r.json && Array.isArray(r.json.items)) ? r.json.items : [];
  const body = document.getElementById("ftthModalBody");
  if (!items.length) { body.innerHTML = `<div class="box" style="text-align:center;color:var(--m-muted)">لا توجد تذاكر دعم حالياً.</div>`; return; }
  body.innerHTML = items.map(o => `<div class="box">
    <div style="display:flex;justify-content:space-between;align-items:center">
      <b>${escHtml((o.self && o.self.displayValue) || "تذكرة دعم")}</b>
      <span class="st-badge st-act">${escHtml(o.status || "—")}</span>
    </div>
    <div class="meta" style="margin-top:4px">${escHtml((o.customer && o.customer.displayValue) || "—")} • ${escHtml((o.zone && o.zone.displayValue) || "—")}</div>
    ${o.summary ? `<div style="font-size:12px;color:var(--m-text-sub);margin-top:4px">${escHtml(o.summary)}</div>` : ""}
    <div style="font-size:11px;color:var(--m-muted);margin-top:4px" dir="ltr">${escHtml(o.displayId || "")} • ${normalizeIsoDate(o.createdAt)}</div>
  </div>`).join("");
}

async function openFtthRequestsModal() {
  openFtthSheet("الطلبات وملخص المهام (FTTH)", "", `<div class="box" style="text-align:center;color:var(--m-muted)">جاري جلب الطلبات...</div>`);
  const [rTasks, rReqs] = await Promise.all([
    ftthApiGet("tasks/summary?hierarchyLevel=1"),
    ftthApiGet("requests?pageSize=40&pageNumber=1&sortCriteria.property=CreatedAt&sortCriteria.direction=desc")
  ]);
  const tm = (rTasks.ok && rTasks.json && rTasks.json.model) || {};
  const items = (rReqs.ok && rReqs.json && Array.isArray(rReqs.json.items)) ? rReqs.json.items : [];
  const body = document.getElementById("ftthModalBody");
  const sumHtml = `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:10px">
    <div class="box" style="text-align:center;margin:0"><b style="color:#38BDF8;font-size:18px">${tm.totalOpen || 0}</b><div class="meta">مفتوحة</div></div>
    <div class="box" style="text-align:center;margin:0"><b style="color:#FBBF24;font-size:18px">${tm.totalDueToday || 0}</b><div class="meta">مستحقة اليوم</div></div>
    <div class="box" style="text-align:center;margin:0"><b style="color:#4ADE80;font-size:18px">${tm.totalCompleted || 0}</b><div class="meta">مكتملة</div></div>
  </div>`;
  const listHtml = items.length ? items.map(o => `<div class="box">
    <div style="display:flex;justify-content:space-between;align-items:center">
      <b>${escHtml((o.type && o.type.displayValue) || (o.self && o.self.displayValue) || "طلب")}</b>
      <span class="st-badge st-act">${escHtml((o.status && o.status.displayValue) || "—")}</span>
    </div>
    <div class="meta" style="margin-top:4px">${escHtml((o.customer && o.customer.displayValue) || (o.partner && o.partner.displayValue) || "—")} • ${escHtml((o.zone && o.zone.displayValue) || "—")}</div>
    <div style="font-size:11px;color:var(--m-muted);margin-top:3px" dir="ltr">${normalizeIsoDate(o.createdAt)}</div>
  </div>`).join("") : `<div class="box" style="text-align:center;color:var(--m-muted)">لا توجد طلبات حديثة.</div>`;
  body.innerHTML = sumHtml + listHtml;
}

async function openFtthWalletModal() {
  openFtthSheet("محفظة الوكيل والحركات المالية", "جاري التحديث من بوابة FTTH...", `<div class="box" style="text-align:center;color:var(--m-muted)">جاري جلب رصيد المحفظة والحركات المالية...</div>`);
  const tok = await ftthEnsureToken(false);
  const accId = resolveFtthAccountId();
  const txPath = accId
    ? `transactions?pageSize=40&pageNumber=1&sortCriteria.property=occuredAt&sortCriteria.direction=desc&walletType=Main&hierarchyLevel=1&walletOwnerType=Partner&partnerId=${encodeURIComponent(accId)}`
    : `transactions?pageSize=40&pageNumber=1&sortCriteria.property=occuredAt&sortCriteria.direction=desc&walletType=Main&hierarchyLevel=1&walletOwnerType=Partner`;

  let [rWal, rTx] = await Promise.all([
    accId ? ftthApiGet("partners/" + encodeURIComponent(accId) + "/wallets/balance") : Promise.resolve({ ok: false }),
    ftthApiGet(txPath)
  ]);

  if (!rTx.ok && accId) {
    rTx = await ftthApiGet("transactions?pageSize=40&pageNumber=1&sortCriteria.property=occuredAt&sortCriteria.direction=desc&walletType=Main&hierarchyLevel=1&walletOwnerType=Partner");
  }
  if (rWal.ok && rWal.json && rWal.json.model) {
    const wm = rWal.json.model;
    ftthLastExtra.balance = Number(wm.balance || 0);
    ftthLastExtra.commission = Number(wm.commission || 0);
    ftthLastExtra.totalCredit = Number(wm.totalCredit || 0);
    ftthLastExtra.remainingCredit = Number(wm.remainingCredit || 0);
    ftthLastExtra.currency = wm.currency || "IQD";
  }

  const items = (rTx.ok && rTx.json && Array.isArray(rTx.json.items)) ? rTx.json.items : [];
  const ex = ftthLastExtra;
  document.getElementById("ftthModalSub").textContent = `${items.length} حركة مالية مسجّلة`;

  const hero = `<div class="box" style="border-color:#10B98155">
    <div class="ftth-kv"><span>رصيد المحفظة</span><b style="color:#4ADE80" dir="ltr">${fmtIqdNum(ex.balance, ex.currency)}</b></div>
    <div class="ftth-kv"><span>العمولة</span><b style="color:#38BDF8" dir="ltr">${fmtIqdNum(ex.commission, ex.currency)}</b></div>
    <div class="ftth-kv"><span>الائتمان المتبقي</span><b style="color:#FBBF24" dir="ltr">${fmtIqdNum(ex.remainingCredit, ex.currency)}</b></div>
    <div class="ftth-kv"><span>إيرادات الشهر</span><b style="color:var(--m-text)" dir="ltr">${fmtIqdNum(ex.monthlyRevenue, ex.currency)}</b></div>
  </div>`;

  const errNote = !rTx.ok
    ? `<div class="box" style="border-color:#EF444466;color:#FCA5A5;font-size:12px">تعذر جلب الحركات (HTTP ${rTx.status}): ${escHtml(ftthExtractErr(rTx, "خطأ من السيرفر"))}</div>`
    : "";

  const listHtml = items.length ? items.map(o => {
    const amt = Number((o.transactionAmount && o.transactionAmount.value) || 0);
    const rem = Number((o.remainingBalance && o.remainingBalance.value) || 0);
    const sub = o.subscription || {};
    const custName = (o.customer && o.customer.displayValue) || o.deviceUsername || o.type || "حركة مالية";
    const subDates = (sub.startsAt || sub.endsAt) ? ` • ${normalizeIsoDate(sub.startsAt)} ← ${normalizeIsoDate(sub.endsAt)}` : "";
    return `<div class="box">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
        <b style="color:var(--m-text)">${escHtml(custName)}</b>
        <b dir="ltr" style="color:${amt >= 0 ? "#4ADE80" : "#F87171"}">${fmtIqdNum(amt)}</b>
      </div>
      <div class="meta" style="margin-top:4px">${escHtml(sub.displayValue || o.type || "—")} • ${escHtml(o.paymentMode || "Card")} • المتبقي: <b dir="ltr" style="color:var(--m-text-sub)">${fmtIqdNum(rem)}</b></div>
      <div style="font-size:11px;color:var(--m-muted);margin-top:3px" dir="ltr">${normalizeIsoDate(o.occuredAt)}${escHtml(subDates)}</div>
    </div>`;
  }).join("") : (errNote || `<div class="box" style="text-align:center;color:var(--m-muted)">لا توجد حركات مالية مسجّلة في المحفظة الرئيسية.</div>`);

  const actionsCard = `<div class="box" style="border-color:#38BDF855">
    <div class="ftth-sec-hd">إجراءات المحفظة السريعة</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
      <div>
        <label style="font-size:11.5px">تعبئة المحفظة بكارت</label>
        <input id="ftthTopUpPinInp" type="text" dir="ltr" placeholder="رقم الكارت (PIN)" style="margin-bottom:6px">
        <button type="button" class="btn btn-sm btn-green" onclick="ftthTopUpPartnerWalletNow()">💳 تعبئة الكارت</button>
      </div>
      <div>
        <label style="font-size:11.5px">تحويل العمولة للمحفظة</label>
        <input id="ftthCommAmtInp" type="number" dir="ltr" placeholder="المبلغ" value="${ex.commission > 0 ? Math.floor(ex.commission) : ""}" style="margin-bottom:6px">
        <button type="button" class="btn btn-sm" style="background:#0284C7;color:#fff" onclick="ftthTransferCommissionNow()">⇄ تحويل العمولة</button>
      </div>
    </div>
    <div id="ftthWalletActMsg" style="display:none;font-size:12px;margin-top:8px;text-align:center"></div>
  </div>`;

  document.getElementById("ftthModalBody").innerHTML = hero + actionsCard + (items.length ? listHtml : (errNote + (errNote ? "" : listHtml)));
}

async function ftthTopUpPartnerWalletNow() {
  const inp = document.getElementById("ftthTopUpPinInp");
  const msg = document.getElementById("ftthWalletActMsg");
  const pin = String(inp && inp.value || "").trim();
  const accId = resolveFtthAccountId();
  if (pin.length < 4) { if (msg) { msg.style.display = "block"; msg.style.color = "#FBBF24"; msg.textContent = "أدخل رقم الكارت بشكل صحيح"; } return; }
  if (!accId) { if (msg) { msg.style.display = "block"; msg.style.color = "#FCA5A5"; msg.textContent = "تعذر تحديد معرّف الوكيل"; } return; }
  if (msg) { msg.style.display = "block"; msg.style.color = "#38BDF8"; msg.textContent = "⏳ جاري تعبئة المحفظة..."; }
  const r = await ftthApiPostJson("partners/" + encodeURIComponent(accId) + "/wallets/top-up", { cardPin: pin, partnerId: accId });
  if (r.ok) {
    if (msg) { msg.style.color = "#4ADE80"; msg.textContent = "✓ تمت تعبئة المحفظة بنجاح!"; }
    setTimeout(() => { openFtthWalletModal(); refreshAll(); }, 700);
  } else {
    if (msg) { msg.style.color = "#FCA5A5"; msg.textContent = ftthExtractErr(r, "فشل تعبئة الكارت"); }
  }
}

async function ftthTransferCommissionNow() {
  const inp = document.getElementById("ftthCommAmtInp");
  const msg = document.getElementById("ftthWalletActMsg");
  const amt = Number(inp && inp.value || 0);
  const accId = resolveFtthAccountId();
  if (!(amt > 0)) { if (msg) { msg.style.display = "block"; msg.style.color = "#FBBF24"; msg.textContent = "أدخل مبلغاً صحيحاً أكبر من صفر"; } return; }
  if (!accId) { if (msg) { msg.style.display = "block"; msg.style.color = "#FCA5A5"; msg.textContent = "تعذر تحديد معرّف الوكيل"; } return; }
  if (msg) { msg.style.display = "block"; msg.style.color = "#38BDF8"; msg.textContent = "⏳ جاري تحويل العمولة..."; }
  const r = await ftthApiPostJson("partners/" + encodeURIComponent(accId) + "/wallets/transfer-commission", { amount: amt });
  if (r.ok) {
    if (msg) { msg.style.color = "#4ADE80"; msg.textContent = "✓ تم تحويل العمولة إلى المحفظة بنجاح!"; }
    setTimeout(() => { openFtthWalletModal(); refreshAll(); }, 700);
  } else {
    if (msg) { msg.style.color = "#FCA5A5"; msg.textContent = ftthExtractErr(r, "فشل تحويل العمولة"); }
  }
}

async function ftthOpenHistory() {
  openFtthSheet("سجل تفعيلات وإيرادات FTTH", "خلال الشهر الحالي", `<div class="box" style="text-align:center;color:var(--m-muted)">جاري جلب السجل...</div>`);
  const [fromGmt, toGmt] = ftthMonthRangeGmt();
  const r = await ftthApiGet(`transactions/revenue?pageSize=50&pageNumber=1&sortCriteria.property=occuredAt&sortCriteria.direction=desc&createdAt.from=${encodeURIComponent(fromGmt)}&createdAt.to=${encodeURIComponent(toGmt)}`);
  const items = (r.ok && r.json && Array.isArray(r.json.items)) ? r.json.items : [];
  const body = document.getElementById("ftthModalBody");
  if (!items.length) { body.innerHTML = `<div class="box" style="text-align:center;color:var(--m-muted)">لا توجد تفعيلات حديثة هذا الشهر.</div>`; return; }
  body.innerHTML = items.map(o => {
    const amt = Number((o.transactionAmount && o.transactionAmount.value) || 0);
    const sub = o.subscription || {};
    const custName = String((o.customer && o.customer.displayValue) || "").trim();
    const devUser = String(o.deviceUsername || (o.customer && o.customer.id) || "").trim();
    const title = custName || devUser || "—";
    const showSub = custName && devUser && custName.toLowerCase() !== devUser.toLowerCase();
    const pmRaw = String(o.paymentMode || o.type || "").trim().toLowerCase();
    const pmAr = pmRaw === "card" ? "بطاقة" : (pmRaw === "cash" ? "نقدي" : (pmRaw === "wallet" ? "محفظة" : (o.paymentMode || o.type || "")));
    return `<div class="box">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
        <div>
          <b style="color:var(--m-text);font-size:14px">${escHtml(title)}</b>
          ${showSub ? `<div dir="ltr" style="color:var(--m-muted);font-size:12px;margin-top:2px">${escHtml(devUser)}</div>` : ""}
        </div>
        <b dir="ltr" style="color:#4ADE80;white-space:nowrap">${fmtIqdNum(amt)}</b>
      </div>
      <div class="meta" style="margin-top:6px">${escHtml(sub.displayValue || "—")} • ${escHtml(pmAr)}</div>
      <div style="font-size:11px;color:var(--m-muted);margin-top:4px" dir="ltr">${normalizeIsoDate(o.occuredAt)} → ${normalizeIsoDate(sub.endsAt)}</div>
    </div>`;
  }).join("");
}

async function openFtthNotifModal() {
  openFtthSheet("الإشعارات وإعلانات FTTH", "", `<div class="box" style="text-align:center;color:var(--m-muted)">جاري التحميل...</div>`);
  const [rNotif, rLat, rAnn] = await Promise.all([
    ftthApiGet("notifications?onlyUnreadNotifications=false&pageSize=25&pageNumber=1"),
    ftthApiGet("announcements/latest"),
    ftthApiGet("announcements?isPinned=false&pageSize=15&pageNumber=1")
  ]);
  const notifs = (rNotif.ok && rNotif.json && Array.isArray(rNotif.json.items)) ? rNotif.json.items : [];
  const seenA = new Set(), anns = [];
  [rLat, rAnn].forEach(r => {
    if (r.ok && r.json && Array.isArray(r.json.items)) {
      r.json.items.forEach(o => {
        const id = String(o.id || Math.random());
        if (!seenA.has(id)) { seenA.add(id); anns.push(o); }
      });
    }
  });
  const nHtml = notifs.length ? notifs.map(o => `<div class="box" style="border-color:${o.isRead ? "#1E293B" : "#38BDF866"}">
    <b>${escHtml((o.self && o.self.displayValue) || "إشعار")}</b>
    <div class="meta" style="margin-top:4px">${escHtml((o.description || "").replace(/<[^>]+>/g, " "))}</div>
    <div style="font-size:11px;color:var(--m-muted);margin-top:3px" dir="ltr">${normalizeIsoDate(o.createdAt)}</div>
  </div>`).join("") : `<div class="meta">لا توجد إشعارات.</div>`;

  const aHtml = anns.length ? anns.map(o => `<div class="box" style="border-color:#F59E0B55">
    <b style="color:#FBBF24">📢 ${escHtml(o.title || "إعلان")}</b>
    <div class="meta" style="margin-top:4px">${escHtml((o.body || "").replace(/<[^>]+>/g, " "))}</div>
    <div style="font-size:11px;color:var(--m-muted);margin-top:3px" dir="ltr">${normalizeIsoDate(o.publishedAt)}</div>
  </div>`).join("") : `<div class="meta">لا توجد إعلانات.</div>`;

  document.getElementById("ftthModalBody").innerHTML = `
    <div class="ftth-sec-hd">🔔 الإشعارات (${notifs.length})</div>${nHtml}
    <div class="ftth-sec-hd" style="margin-top:14px">📢 الإعلانات (${anns.length})</div>${aHtml}
  `;
}


window._ftthOfficialFatsByZone = window._ftthOfficialFatsByZone || {};
window._ftthZoneFatsLoading = window._ftthZoneFatsLoading || {};
window._ftthMetaIndexGen = 0;

window.ftthEnsureOfficialFats = async function (zoneName) {
  if (typeof ftthApiGet !== "function" || !isFtthMode()) return;
  const zonesMap = new Map();

  // 1) جمع الزونات من ftthLastExtra.zones ومن المشتركين
  if (typeof ftthLastExtra !== "undefined" && Array.isArray(ftthLastExtra?.zones)) {
    for (const z of ftthLastExtra.zones) {
      const zn = String(z?.name || z?.displayValue || "").trim();
      const zid = String(z?.id || "").trim();
      if (zn && zid && !zonesMap.has(zn)) zonesMap.set(zn, zid);
    }
  }
  if (Array.isArray(allSubs)) {
    for (const s of allSubs) {
      const zn = String(s.nas || "").trim();
      const zid = String(s.ftthZoneId || "").trim();
      if (zn && zid && !zonesMap.has(zn)) zonesMap.set(zn, zid);
    }
  }
  // 2) مسار احتياطي مباشر من locations/zones
  if (!zonesMap.size || (zoneName && !zonesMap.has(zoneName))) {
    const rz = await ftthApiGet("locations/zones?pageSize=200&pageNumber=1").catch(() => null);
    const zarr = (rz?.ok && (rz.json?.items || rz.json?.model?.items || rz.json?.data)) || [];
    if (Array.isArray(zarr)) {
      zarr.forEach(z => {
        const id = String(z?.self?.id || z?.id || "").trim();
        const nm = String(z?.self?.displayValue || z?.displayValue || z?.name || "").trim();
        if (nm && id && !zonesMap.has(nm)) zonesMap.set(nm, id);
      });
    }
  }

  const targets = zoneName
    ? (zonesMap.has(zoneName) ? [[zoneName, zonesMap.get(zoneName)]] : [])
    : Array.from(zonesMap.entries());

  let anyNew = false;
  await Promise.all(targets.map(async ([zName, zId]) => {
    const zKey = zName.toLowerCase();
    if (window._ftthOfficialFatsByZone[zKey] || window._ftthZoneFatsLoading[zKey]) return;
    window._ftthZoneFatsLoading[zKey] = true;
    try {
      const collected = [];
      const seenF = new Set();
      const pushFat = (item) => {
        const nm = String(item?.displayValue || item?.self?.displayValue || item?.name || item?.code || item?.id || "").trim();
        if (!nm || nm === "—") return;
        const k = nm.toUpperCase().replace(/[^A-Z0-9]/g, "");
        if (k && !seenF.has(k)) { seenF.add(k); collected.push(nm); }
      };

      // أولاً: جلب FDTs التابعة للزون ثم FATs لكل FDT (نفس FtthOnboardingClient.fetchAllFatsForZone)
      const rFdts = await ftthApiGet(`network-elements/fdts?zoneId=${encodeURIComponent(zId)}`).catch(() => null);
      const fdts = (rFdts?.ok && (rFdts.json?.model?.fdts || rFdts.json?.items || rFdts.json?.data)) || [];
      if (Array.isArray(fdts) && fdts.length) {
        await Promise.all(fdts.slice(0, 16).map(async (fdt) => {
          const fid = String(fdt?.id || fdt?.self?.id || "").trim();
          if (!fid) return;
          const rf = await ftthApiGet(`network-elements/fats?fdtId=${encodeURIComponent(fid)}`).catch(() => null);
          const flist = (rf?.ok && (rf.json?.model?.fats || rf.json?.items || rf.json?.data)) || [];
          if (Array.isArray(flist)) flist.forEach(pushFat);
        }));
      }
      // ثانياً: مسار احتياطي مباشر بالـ zoneId
      if (!collected.length) {
        const rDirect = await ftthApiGet(`network-elements/fats?zoneId=${encodeURIComponent(zId)}`).catch(() => null);
        const arrDirect = (rDirect?.ok && (rDirect.json?.model?.fats || rDirect.json?.items || rDirect.json?.data)) || [];
        if (Array.isArray(arrDirect)) arrDirect.forEach(pushFat);
      }

      window._ftthOfficialFatsByZone[zKey] = collected;
      if (collected.length) anyNew = true;
    } catch {}
    finally {
      delete window._ftthZoneFatsLoading[zKey];
      if (typeof window.__haronRefreshFatBar === "function") window.__haronRefreshFatBar();
    }
  }));

  if (anyNew && typeof window.__haronRefreshFatBar === "function") {
    window.__haronRefreshFatBar();
  }
};

function ftthMetaStoreKey() {
  const u = (document.getElementById("username")?.value || localStorage.getItem("sas4_user") || "").trim().toLowerCase();
  return u ? ("haron_ftth_meta_ftth_" + u) : "";
}
function ftthLoadMetaMap() {
  const k = ftthMetaStoreKey();
  if (!k) return {};
  try { return JSON.parse(localStorage.getItem(k) || "{}") || {}; } catch { return {}; }
}
function ftthSaveMetaMap(map) {
  const k = ftthMetaStoreKey();
  if (!k) return;
  try { localStorage.setItem(k, JSON.stringify(map)); } catch {}
}
function ftthExtractPhoneDeep(root) {
  if (!root || typeof root !== "object") return "";
  const keysPriority = [
    "mobile", "primaryPhone", "phoneNumber", "phone",
    "mobileNumber", "contactNumber", "contactPhone",
    "secondaryPhone", "altPhone", "whatsapp", "telephone"
  ];
  function cleanPhone(raw) {
    if (raw == null) return "";
    const s = String(raw).trim();
    if (!s || s.toLowerCase() === "null" || s === "—" || s === "0") return "";
    const digits = s.replace(/\D/g, "");
    return digits.length >= 7 ? s : "";
  }
  function checkObj(o) {
    if (!o || typeof o !== "object" || Array.isArray(o)) return "";
    for (const k of keysPriority) {
      const v = o[k];
      if (v == null) continue;
      if (typeof v === "object" && !Array.isArray(v)) {
        const nested = cleanPhone(v.value ?? v.number ?? v.phoneNumber ?? v.displayValue ?? v.mobile);
        if (nested) return nested;
      } else if (typeof v !== "object") {
        const c = cleanPhone(v);
        if (c) return c;
      }
    }
    return "";
  }
  function scanDeep(node, depth) {
    if (node == null || depth > 4) return "";
    if (Array.isArray(node)) {
      const lim = Math.min(node.length, 12);
      for (let i = 0; i < lim; i++) {
        const r = scanDeep(node[i], depth + 1);
        if (r) return r;
      }
      return "";
    }
    if (typeof node === "object") {
      const direct = checkObj(node);
      if (direct) return direct;
      for (const [k, v] of Object.entries(node)) {
        if (v == null) continue;
        const kl = k.toLowerCase();
        if (typeof v === "string" && (kl.includes("phone") || kl.includes("mobile") || kl.includes("contact") || kl.includes("tel") || kl.includes("whatsapp"))) {
          const c = cleanPhone(v);
          if (c) return c;
        } else if (typeof v === "object") {
          const r = scanDeep(v, depth + 1);
          if (r) return r;
        }
      }
    }
    return "";
  }
  const m = root.model || root.data;
  if (m && typeof m === "object") {
    const p1 = scanDeep(m, 0);
    if (p1) return p1;
  }
  return scanDeep(root, 0);
}

function ftthExtractFatDeep(root) {
  if (!root || typeof root !== "object") return "";
  const fatKeys = ["fat", "fatInfo", "fatName", "fatCode"];
  function scan(node, depth) {
    if (!node || typeof node !== "object" || depth > 3) return "";
    for (const k of fatKeys) {
      const v = node[k];
      if (!v) continue;
      const s = typeof v === "string" ? v.trim() : String(v.displayValue || v.name || v.code || "").trim();
      if (s && s !== "—" && s.toLowerCase() !== "null") return s;
    }
    for (const subK of ["model", "data", "deviceDetails", "device", "networkElement", "networkElements", "address"]) {
      if (node[subK] && typeof node[subK] === "object") {
        const r = scan(node[subK], depth + 1);
        if (r) return r;
      }
    }
    return "";
  }
  return scan(root, 0);
}

window.ftthHydrateCachedMeta = function () {
  if (!isFtthMode() || !Array.isArray(allSubs) || !allSubs.length) return;
  const map = ftthLoadMetaMap();
  for (const s of allSubs) {
    const e = map[String(s.id)];
    if (!e) continue;
    if (!s.phone && e.p) s.phone = e.p;
    if (!s.fat && e.f) s.fat = e.f;
  }
};

window._ftthIndexingActive = false;
window._ftthIndexingPortal = "";

window.ftthStartMetaIndexer = async function () {
  if (!isFtthMode() || !Array.isArray(allSubs) || !allSubs.length) return;
  window.ftthHydrateCachedMeta();
  const portalKey = ftthMetaStoreKey();
  if (window._ftthIndexingActive && window._ftthIndexingPortal === portalKey) return;

  const myGen = ++window._ftthMetaIndexGen;
  window._ftthIndexingActive = true;
  window._ftthIndexingPortal = portalKey;

  const map = ftthLoadMetaMap();
  const coll = (typeof Intl !== "undefined" && Intl.Collator) ? new Intl.Collator("ar", { sensitivity: "base", numeric: true }) : null;

  const updateCardDom = (s) => {
    const pEl = document.querySelector(`[data-sub-phone="${s.id}"]`);
    if (pEl && s.phone) { pEl.style.color = "#34D399"; pEl.style.fontWeight = "700"; pEl.textContent = "📞 " + s.phone; }
    const fEl = document.querySelector(`[data-sub-fat="${s.id}"]`);
    if (fEl && s.fat) {
      const m = String(s.fat).trim().match(/^(FAT)\s*[-_:]?\s*(.+)$/i);
      fEl.innerHTML = m
        ? `<span style="font-size:13.5px;font-weight:800;color:#38BDF8" dir="ltr">FAT</span><span style="font-size:15px;font-weight:900;color:#38BDF8" dir="ltr">${escHtml(m[2])}</span>`
        : `<span style="font-size:13.5px;font-weight:800;color:#38BDF8" dir="ltr">${escHtml(s.fat)}</span>`;
    }
  };

  try {
    const missing = allSubs.filter(s => !s.fat || !s.phone);
    if (!missing.length) {
      if (typeof window.__haronRefreshFatBar === "function") window.__haronRefreshFatBar();
      return;
    }

    const selZone = (window.ftthSelectedZone || "").trim();
    const filt = typeof currentFilter !== "undefined" ? currentFilter : "online";
    const isVisibleNow = (s) => {
      if (selZone && String(s.nas || "").trim() !== selZone) return false;
      if (filt === "online") return !!s.isOnline;
      if (filt === "offline") return !!(s.isActive && !s.isOnline);
      if (filt === "active") return !!s.isActive;
      if (filt === "expired") return !s.isActive;
      if (filt === "expiring") return !!(s.isActive && s.days <= 3);
      return true;
    };
    missing.sort((a, b) => {
      const va = isVisibleNow(a) ? 0 : 1;
      const vb = isVisibleNow(b) ? 0 : 1;
      if (va !== vb) return va - vb;
      const na = String(a.fullName || a.username || "").trim();
      const nb = String(b.fullName || b.username || "").trim();
      return coll ? coll.compare(na, nb) : na.localeCompare(nb, "ar");
    });

    let idx = 0, doneCount = 0;
    async function worker() {
      while (idx < missing.length && myGen === window._ftthMetaIndexGen) {
        const s = missing[idx++];
        const sid = String(s.id);
        const entry = map[sid] || {};
        let changed = false;

        const fetchPhoneAndFallbackFat = async () => {
          if (s.phone) return;
          const rc = await ftthApiGet(`customers/${encodeURIComponent(sid)}`).catch(() => null);
          if (rc && rc.ok && rc.json) {
            const ph = ftthExtractPhoneDeep(rc.json);
            if (ph) { s.phone = ph; entry.p = ph; changed = true; }
            if (!s.fat) {
              const cf = ftthExtractFatDeep(rc.json);
              if (cf) { s.fat = cf; entry.f = cf; changed = true; }
            }
          }
        };

        const fetchFatTask = async () => {
          if (s.fat) return;
          let subId = String(s.ftthSubId || (typeof ftthSubIdMap !== "undefined" && ftthSubIdMap[s.id]) || s.rad || "").trim();
          if (!subId) {
            const rs = await ftthApiGet(`customers/subscriptions?customerId=${encodeURIComponent(sid)}`).catch(() => null);
            const it = rs?.ok && (rs.json?.items?.[0] || rs.json?.model?.items?.[0]);
            if (it?.self?.id) { subId = String(it.self.id); s.ftthSubId = subId; }
            if (it && !s.fat) {
              const sf = ftthExtractFatDeep(it);
              if (sf) { s.fat = sf; entry.f = sf; changed = true; return; }
            }
          }
          if (subId) {
            const rd = await ftthApiGet(`subscriptions/${encodeURIComponent(subId)}/device`).catch(() => null);
            if (rd && rd.ok && rd.json) {
              const fn = ftthExtractFatDeep(rd.json);
              if (fn) { s.fat = fn; entry.f = fn; changed = true; }
            }
          }
        };

        await Promise.all([fetchPhoneAndFallbackFat(), fetchFatTask()]);
        if (changed) {
          map[sid] = entry;
          updateCardDom(s);
        }
        doneCount++;
        if (doneCount % 8 === 0 || doneCount === missing.length) {
          ftthSaveMetaMap(map);
          if (typeof window.__haronRefreshFatBar === "function") window.__haronRefreshFatBar();
        }
      }
    }

    await Promise.all(Array.from({ length: 8 }, () => worker()));
    ftthSaveMetaMap(map);
    if (window.HaronAtomicCache?.saveNow) window.HaronAtomicCache.saveNow();
  } finally {
    if (myGen === window._ftthMetaIndexGen) {
      window._ftthIndexingActive = false;
      if (typeof window.__haronRefreshFatBar === "function") window.__haronRefreshFatBar();
    }
  }
};


window.openPagesSwitcherModal = function () {
  let m = document.getElementById("haronPagesModal");
  if (!m) {
    m = document.createElement("div");
    m.id = "haronPagesModal";
    m.className = "modal-bg";
    m.style.zIndex = "95";
    m.onclick = (e) => { if (e.target === m) m.style.display = "none"; };
    document.body.appendChild(m);
  }
  const pages = (typeof getSavedPages === "function") ? getSavedPages() : JSON.parse(localStorage.getItem("sas4_saved_pages") || "[]");
  const curUser = (localStorage.getItem("sas4_user") || "").toLowerCase();
  m.innerHTML = `<div class="card" style="width:min(95vw,440px);max-height:82vh;overflow-y:auto;padding:15px;background:var(--m-card);border:1px solid var(--m-border);border-radius:20px">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
      <b style="font-size:16px;color:var(--m-text)">📑 الصفحات المحفوظة</b>
      <button type="button" class="btn btn-sm btn-ghost" onclick="document.getElementById('haronPagesModal').style.display='none'">✕</button>
    </div>
    <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px">
      ${pages.length ? pages.map(pg => {
        const isCur = String(pg.username || "").toLowerCase() === curUser;
        const badge = pg.portalType === "ftth" ? `<span style="font-size:10.5px;background:var(--m-green-bg);color:#34D399;padding:2px 7px;border-radius:7px">FTTH</span>` : `<span style="font-size:10.5px;background:#0C2D48;color:#38BDF8;padding:2px 7px;border-radius:7px">SAS4</span>`;
        return `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;background:var(--m-card);border:1px solid ${isCur ? "#38BDF8" : "#1E293B"};border-radius:14px">
          <div style="flex:1;cursor:pointer" onclick="document.getElementById('haronPagesModal').style.display='none';if(typeof switchToSavedPage==='function')switchToSavedPage('${escHtml(pg.id)}')">
            <div style="display:flex;align-items:center;gap:6px"><b style="color:var(--m-text);font-size:14px">${escHtml(pg.label || pg.username)}</b>${badge}</div>
            <div dir="ltr" style="font-size:11.5px;color:var(--m-muted);margin-top:2px">${escHtml(pg.username)}</div>
          </div>
          <button type="button" class="btn btn-sm btn-ghost" style="width:auto;color:#F87171;border-color:#EF444444" onclick="if(typeof deleteSavedPage==='function')deleteSavedPage('${escHtml(pg.id)}');openPagesSwitcherModal()">🗑️</button>
        </div>`;
      }).join("") : `<div style="text-align:center;color:var(--m-muted);padding:14px">لا توجد صفحات محفوظة بعد</div>`}
    </div>
    <button type="button" class="btn" style="background:#38BDF8;color:var(--m-on-btn);font-weight:800" onclick="document.getElementById('haronPagesModal').style.display='none';if(typeof logout==='function')logout()">＋ إضافة / دخول صفحة جديدة</button>
  </div>`;
  m.style.display = "flex";
};
