window.onerror = function(m) {
  var b = document.getElementById("statusBox");
  if (b) { b.style.color = "#FCA5A5"; b.textContent = "خطأ: " + m; }
};

const SAS4_KEY = "abcdefghijuklmno0123456789012345";
var allSubs = [];
let  currentFilter = "online", sortMode = "default", sortDir = "desc", profilesCache = [], octetSnaps = {}, liveTimer = null;
const gs = (k, d = "") => localStorage.getItem(k) || d;
const ss = (k, v) => localStorage.setItem(k, v);
const uuid = () => crypto.randomUUID ? crypto.randomUUID() : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => (c === "x" ? Math.random() * 16 | 0 : (Math.random() * 16 | 0) & 3 | 8).toString(16));
const trMsg = c => c === "rsp_insufficient_balance" ? "الرصيد أو النقاط غير كافية" : c === "rsp_profile_changed" ? "تم تغيير الباقة بنجاح" : c === "rsp_success" ? "تمت العملية بنجاح" : (c || "فشل تنفيذ العملية");

function fmtBytes(b) {
  b = Number(b || 0);
  if (b <= 0) return "0 MB";
  const gb = b / 1073741824;
  return gb >= 1 ? gb.toFixed(2) + " GB" : (b / 1048576).toFixed(1) + " MB";
}

function fmtUptime(sec) {
  sec = Number(sec || 0);
  if (sec <= 0) return "—";
  const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60);
  return (d ? d + "ي " : "") + (h ? h + "س " : "") + m + "د";
}

function copyText(txt, btn) {
  const s = String(txt || "");
  const done = () => {
    if (btn) { const old = btn.textContent; btn.textContent = "تم النسخ ✓"; setTimeout(() => { btn.textContent = old; }, 1200); }
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(s).then(done).catch(() => {
      const ta = document.createElement("textarea");
      ta.value = s; document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); done(); } catch (_) {}
      document.body.removeChild(ta);
    });
  } else {
    const ta = document.createElement("textarea");
    ta.value = s; document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); done(); } catch (_) {}
    document.body.removeChild(ta);
  }
}

function md5(b) {
  const s = [7,12,17,22,7,12,17,22,7,12,17,22,7,12,17,22,5,9,14,20,5,9,14,20,5,9,14,20,5,9,14,20,4,11,16,23,4,11,16,23,4,11,16,23,4,11,16,23,6,10,15,21,6,10,15,21,6,10,15,21,6,10,15,21];
  const K = new Uint32Array(64);
  for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) >>> 0;
  let l = b.length, p = l + 1; while (p % 64 !== 56) p++;
  const u = new Uint8Array(p + 8); u.set(b); u[l] = 128;
  const d = new DataView(u.buffer); d.setUint32(p, (l * 8) >>> 0, true); d.setUint32(p + 4, Math.floor(l * 8 / 4294967296) >>> 0, true);
  let a = 0x67452301, e = 0xefcdab89, c = 0x98badcfe, g = 0x10325476, M = new Uint32Array(16);
  for (let o = 0; o < u.length; o += 64) {
    for (let j = 0; j < 16; j++) M[j] = d.getUint32(o + j * 4, true);
    let A = a, B = e, C = c, D = g;
    for (let i = 0; i < 64; i++) {
      let F, k;
      if (i < 16) { F = (B & C) | (~B & D); k = i; }
      else if (i < 32) { F = (D & B) | (~D & C); k = (5 * i + 1) % 16; }
      else if (i < 48) { F = B ^ C ^ D; k = (3 * i + 5) % 16; }
      else { F = C ^ (B | ~D); k = (7 * i) % 16; }
      F = (F + A + K[i] + M[k]) >>> 0; A = D; D = C; C = B;
      B = (B + ((F << s[i]) | (F >>> (32 - s[i])))) >>> 0;
    }
    a = (a + A) >>> 0; e = (e + B) >>> 0; c = (c + C) >>> 0; g = (g + D) >>> 0;
  }
  const out = new Uint8Array(16), v = new DataView(out.buffer);
  v.setUint32(0, a, true); v.setUint32(4, e, true); v.setUint32(8, c, true); v.setUint32(12, g, true);
  return out;
}

async function encSas(obj) {
  const te = new TextEncoder(), pass = te.encode(SAS4_KEY), plain = te.encode(JSON.stringify(obj));
  const salt = crypto.getRandomValues(new Uint8Array(8)), ki = new Uint8Array(48);
  let prev = new Uint8Array(0), off = 0;
  while (off < 48) {
    const inp = new Uint8Array(prev.length + pass.length + 8);
    inp.set(prev); inp.set(pass, prev.length); inp.set(salt, prev.length + pass.length);
    prev = md5(inp); const t = Math.min(prev.length, 48 - off); ki.set(prev.subarray(0, t), off); off += t;
  }
  const key = await crypto.subtle.importKey("raw", ki.subarray(0, 32), { name: "AES-CBC" }, false, ["encrypt"]);
  const cip = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-CBC", iv: ki.subarray(32, 48) }, key, plain));
  const pref = te.encode("Salted__"), full = new Uint8Array(16 + cip.length);
  full.set(pref); full.set(salt, 8); full.set(cip, 16);
  let s = ""; for (let i = 0; i < full.length; i++) s += String.fromCharCode(full[i]);
  return btoa(s);
}

function setStatus(m, c) { const b = document.getElementById("statusBox"); if (b) { b.style.color = c || "#94A3B8"; b.textContent = m; } }

async function apiCall(method, target, obj = null, auth = true) {
  if (typeof window.haronAssertLicenseForApi === "function" && !(await window.haronAssertLicenseForApi())) {
    return { ok: false, status: 403, text: "انتهى اشتراك التطبيق — جدّد الاشتراك للمتابعة", json: { ok: false, code: "LICENSE_EXPIRED" } };
  }
  let proxy = (gs("sas4_proxy", "") || "").trim().replace(/\/+$/, "");
  if (!/^https?:\/\//i.test(proxy)) proxy = "https://flat-flower-e68bsas4-proxy.haronmardin.workers.dev";
  const h = { "Accept": "application/json, text/plain, */*", "X-Target-Url": String(target || "").trim() };
  if (auth && gs("sas4_token")) h["Authorization"] = "Bearer " + gs("sas4_token");
  let body;
  if (method === "POST" || method === "PUT") {
    h["Content-Type"] = "application/json; charset=utf-8";
    body = obj ? JSON.stringify({ payload: await encSas(obj) }) : "{}";
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(proxy + "/proxy", { method, headers: h, body, signal: ctrl.signal, cache: "no-store" });
    clearTimeout(timer);
    const text = await res.text();
    let json = null; try { json = JSON.parse(text); } catch (e) {}
    return { ok: res.ok, status: res.status, text, json };
  } catch (e) {
    clearTimeout(timer);
    const msg = e.name === "AbortError" ? "انتهت مهلة الاتصال بالسيرفر (Timeout)" : (e.message || "تعذر الاتصال بالخادم");
    return { ok: false, status: 0, text: msg, json: null };
  }
}

async function doLogin(silent = false) {
  const user = (document.getElementById("username").value || gs("sas4_user")).trim();
  const pass = document.getElementById("password").value || gs("sas4_pass");
  const proxy = (document.getElementById("proxyUrl")?.value || gs("sas4_proxy", "https://flat-flower-e68bsas4-proxy.haronmardin.workers.dev")).trim().replace(/\/+$/, "");
  const lurl = (document.getElementById("loginUrl")?.value || gs("sas4_login_url", "https://reseller.nbtel.iq/api.php?action=login")).trim();
  const btn = document.getElementById("loginBtn");

  ss("sas4_user", user); ss("sas4_pass", pass); ss("sas4_proxy", proxy); ss("sas4_login_url", lurl);

  // وضع إيرثلنك تلقائياً عند إدخال رابط admin.earthlink.iq
  if (typeof isEarthlinkUrl === "function" && isEarthlinkUrl(lurl)) {
    if (btn) btn.disabled = true;
    if (!silent) setStatus("جاري الاتصال ببوابة إيرثلنك...", "#FBBF24");
    try {
      const er = await elLogin(lurl, user, pass, silent);
      if (btn) btn.disabled = false;
      if (er && er.ok) {
        if (!silent) {
          document.getElementById("loginView").style.display = "none";
          document.getElementById("appView").style.display = "block";
          updateElBrandChrome();
          refreshAll();
          startLiveLoop();
        }
        return true;
      }
      if (!silent) setStatus((er && er.msg) || "فشل الدخول لبوابة إيرثلنك", "#FCA5A5");
      return false;
    } catch (e) {
      if (btn) btn.disabled = false;
      if (!silent) setStatus("تعذر الاتصال بإيرثلنك: " + e.message, "#FCA5A5");
      return false;
    }
  }

  // وضع FTTH تلقائياً عند إدخال رابط ftth.iq
  if (typeof isFtthUrl === "function" && isFtthUrl(lurl)) {
    if (btn) btn.disabled = true;
    if (!silent) setStatus("جاري الاتصال ببوابة FTTH...", "#34D399");
    try {
      const fr = await ftthLogin(lurl, user, pass, silent);
      if (btn) btn.disabled = false;
      if (fr.ok) {
        if (!silent) {
          document.getElementById("loginView").style.display = "none";
          document.getElementById("appView").style.display = "block";
          startLiveLoop();
          refreshAll();
        }
        return true;
      }
      if (!silent) setStatus(fr.msg || "فشل الدخول لبوابة FTTH", "#FCA5A5");
      return false;
    } catch (e) {
      if (btn) btn.disabled = false;
      if (!silent) setStatus("تعذر الاتصال بـ FTTH: " + e.message, "#FCA5A5");
      return false;
    }
  }

  // وضع Ram Radius تلقائياً عند إدخال رابط *.ram-r.com
  if (typeof isRamRadiusUrl === "function" && isRamRadiusUrl(lurl)) {
    if (btn) btn.disabled = true;
    if (!silent) setStatus("جاري الاتصال ببوابة Ram Radius...", "#38BDF8");
    try {
      const rr = await ramLogin(lurl, user, pass, silent);
      if (btn) btn.disabled = false;
      if (rr && rr.ok) {
        if (!silent) {
          document.getElementById("loginView").style.display = "none";
          document.getElementById("appView").style.display = "block";
          if (typeof updateRamBrandChrome === "function") updateRamBrandChrome();
          refreshAll();
          startLiveLoop();
        }
        return true;
      }
      if (!silent) setStatus((rr && rr.msg) || "فشل الدخول لبوابة Ram Radius", "#FCA5A5");
      return false;
    } catch (e) {
      if (btn) btn.disabled = false;
      if (!silent) setStatus("تعذر الاتصال بـ Ram Radius: " + e.message, "#FCA5A5");
      return false;
    }
  }

    // وضع SAS4 الشامل (يجرّب جميع المسارات الممكنة لأي صفحة ساس)
  if (!user || !pass) { if (!silent) setStatus("أدخل اسم المستخدم وكلمة المرور.", "#FBBF24"); return false; }
  localStorage.setItem("sas4_portal_type", "sas4"); window.ftthSelectedZone = ""; window._ftthLastError = ""; window._ftthMetricsError = ""; if (typeof updatePortalBrandBadge === "function") updatePortalBrandBadge();
  if (btn) btn.disabled = true;
  if (!silent) setStatus("جاري اكتشاف بوابة SAS4 وتسجيل الدخول...", "#38BDF8");

  const candidates = (typeof resolveSas4LoginCandidates === "function")
    ? resolveSas4LoginCandidates(lurl)
    : [[lurl, "https://s3.nbtel.iq/admin/api/index.php/api"]];

  let lastErr = "فشل الاتصال ببوابة الدخول";
  for (const [epLogin, epBase] of candidates) {
    try {
      const r = await apiCall("POST", epLogin, { username: user, password: pass, language: "ar" }, false);
      const tok = r.json && (r.json.token || r.json.access_token);
      if (tok && (Number(r.json.status) === 200 || r.ok)) {
        if (btn) btn.disabled = false;
        profilesCache = [];
        octetSnaps = {};
        ss("sas4_token", tok);
        const base = (r.json.successful_server && r.json.successful_server.api_url)
          ? r.json.successful_server.api_url.replace(/\/+$/, "")
          : epBase;
        ss("sas4_api_base", base);
        ss("sas4_login_url", epLogin);
        if (typeof upsertSavedPage === "function") upsertSavedPage(epLogin, base, user, pass, "sas4");
        if (typeof Sas4License !== "undefined" && typeof Sas4License.reportPortalLogin === "function") {
          Sas4License.reportPortalLogin(base || epLogin, user).then(pr => {
            if (pr && pr.revoked && typeof openLicenseModal === "function") {
              if (typeof setLicFeedback === "function") setLicFeedback(pr.message, "#FCA5A5");
              openLicenseModal(false);
            }
          });
        }
        if (typeof updatePortalBrandBadge === "function") updatePortalBrandBadge();
        if (!silent) {
          document.getElementById("loginView").style.display = "none";
          document.getElementById("appView").style.display = "block";
          startLiveLoop();
          refreshAll();
        }
        return true;
      }
      if (r.status === 0 || r.status === 404 || r.status === 405 || r.status >= 500 || (r.json && (Number(r.json.status) === 404 || Number(r.json.status) === 405))) {
        lastErr = r.status ? ("خطأ سيرفر (" + r.status + ")") : (r.text || "تعذر الاتصال");
        continue;
      }
      const msg = (r.json && (r.json.message || r.json.error)) || "";
      if (msg) { lastErr = msg; break; }
      if (r.status === 401 || r.status === 403) { lastErr = "اسم المستخدم أو كلمة المرور غير صحيحة"; break; }
      lastErr = r.text.slice(0, 120) || ("HTTP " + r.status);
    } catch (e) {
      lastErr = e.message || lastErr;
    }
  }
  if (btn) btn.disabled = false;
  if (!silent) setStatus("فشل الدخول: " + lastErr, "#FCA5A5");
  return false;
}

let _sasReloginPromise = null;
async function sasReq(m, p, o = null) {
  const u = gs("sas4_api_base", "https://s3.nbtel.iq/admin/api/index.php/api") + "/" + p.replace(/^\/+/, "");
  let r = await apiCall(m, u, o, true);
  if (r.status === 401) {
    if (!_sasReloginPromise) {
      _sasReloginPromise = doLogin(true).finally(() => { _sasReloginPromise = null; });
    }
    const ok = await _sasReloginPromise;
    if (ok) {
      const u2 = gs("sas4_api_base", "https://s3.nbtel.iq/admin/api/index.php/api") + "/" + p.replace(/^\/+/, "");
      r = await apiCall(m, u2, o, true);
    }
  }
  return r;
}

function refreshAll() { loadMetrics(); loadSubs(); if (typeof window.haronPreloadSas4Gateways === "function") window.haronPreloadSas4Gateways(false); }

async function loadMetrics() {
  if (typeof isEarthlinkMode === "function" && isEarthlinkMode()) return elLoadMetrics();
  if (typeof isFtthMode === "function" && isFtthMode()) return ftthLoadMetrics();
  if (typeof isRamRadiusMode === "function" && isRamRadiusMode()) return ramLoadMetrics();
  const ks = ["wd_balance","wd_reward_points","wd_users_count","wd_users_online","wd_users_active_count","wd_users_expired_count","wd_users_expiring_in_3_days"];
  const rs = await Promise.all(ks.map(k => sasReq("GET", "widgetData/internal/" + k)));
  const get = i => (rs[i] && rs[i].ok && rs[i].json && rs[i].json.data !== undefined) ? rs[i].json.data : null;
  if (get(0) !== null) document.getElementById("mBalance").textContent = get(0);
  if (get(1) !== null) document.getElementById("mPoints").textContent = get(1);
  if (get(2) !== null) document.getElementById("mTotal").textContent = get(2);
  const on = Number(get(3) || 0), act = Number(get(4) || 0);
  if (get(3) !== null) document.getElementById("mOnline").textContent = on;
  if (get(4) !== null) document.getElementById("mActive").textContent = act;
  if (get(3) !== null && get(4) !== null) document.getElementById("mOffline").textContent = Math.max(0, act - on);
  if (get(5) !== null) document.getElementById("mExpired").textContent = get(5);
  if (get(6) !== null) document.getElementById("mExpiring").textContent = get(6);
}

function parseOctet64(oct, giga) {
  const o = Number(String(oct == null ? 0 : oct).replace(/,/g, "")) || 0;
  const g = Number(String(giga == null ? 0 : giga).replace(/,/g, "")) || 0;
  return o + (g > 0 ? g * 4294967296 : 0);
}

function computeRates(uid, inB, outB, now) {
  let dn = 0, up = 0, prev = octetSnaps[uid];
  if (prev) {
    const dt = now - prev.t;
    if (dt >= 0.4) {
      const dOut = outB - prev.o, dIn = inB - prev.i;
      if (dOut > 0 || dIn > 0) {
        dn = dOut >= 0 ? (dOut * 8) / (dt * 1e6) : 0;
        up = dIn >= 0 ? (dIn * 8) / (dt * 1e6) : 0;
        octetSnaps[uid] = { i: inB, o: outB, t: now, dn, up };
      } else if (dt < 65) {
        dn = prev.dn; up = prev.up;
      } else {
        octetSnaps[uid] = { i: inB, o: outB, t: now, dn: 0, up: 0 };
      }
    } else { dn = prev.dn; up = prev.up; }
  } else {
    octetSnaps[uid] = { i: inB, o: outB, t: now, dn: 0, up: 0 };
  }
  return { dn, up };
}

async function fetchOnlineMap() {
  if (typeof isEarthlinkMode === "function" && isEarthlinkMode()) return elFetchOnlineMap();
  if (typeof isFtthMode === "function" && isFtthMode()) return ftthFetchOnlineMap();
  if (typeof isRamRadiusMode === "function" && isRamRadiusMode()) return ramFetchOnlineMap();
  const ro = await sasReq("POST", "index/online", { page: 1, count: 500, sortBy: null, direction: "asc", search: "", columns: ["id","username","framedipaddress","callingstationid","acctsessiontime","acctinputoctets","acctoutputoctets","acctinputgigawords","acctoutputgigawords"] });
  const om = {}, now = Date.now() / 1000;
  if (!ro.ok || !ro.json || !Array.isArray(ro.json.data)) return { _failed: true };
  ro.json.data.forEach(x => {
    const id = x.user_details && Number(x.user_details.id);
    if (id > 0) {
      const inB = parseOctet64(x.acctinputoctets, x.acctinputgigawords);
      const outB = parseOctet64(x.acctoutputoctets, x.acctoutputgigawords);
      const rt = computeRates(id, inB, outB, now);
      om[id] = {
        rad: x.radacctid || x.id || 0,
        ip: x.framedipaddress || "",
        mac: x.callingstationid || "",
        nas: (x.nas_details && x.nas_details.shortname) || "",
        uptime: Number(x.acctsessiontime || 0),
        dn: rt.dn,
        up: rt.up,
        inBytes: inB,
        outBytes: outB
      };
    }
  });
  return om;
}

async function loadSubs(silent = false) {
  if (typeof isEarthlinkMode === "function" && isEarthlinkMode()) return elLoadSubs(silent);
  if (typeof isFtthMode === "function" && isFtthMode()) return ftthLoadSubs(silent);
  if (typeof isRamRadiusMode === "function" && isRamRadiusMode()) return ramLoadSubs(silent);
  const el = document.getElementById("subsList");
  if (!silent) { el.__haronLastHtml = ""; el.innerHTML = typeof window.haronSkeletonHtml === 'function' ? window.haronSkeletonHtml(4) : '<div class="card" style="text-align:center;color:var(--m-muted)">جاري جلب المشتركين...</div>'; }
  const [ru, om] = await Promise.all([
    sasReq("POST", "index/user", { page: 1, count: 500, columns: ["idx","username","firstname","lastname","expiration","parent_username","name","loan_balance","traffic","remaining_days"], connection: -1, profile_id: -1, parent_id: -1, sub_users: true, mac: "", direction: "asc", sortBy: "username", search: "" }),
    fetchOnlineMap()
  ]);
  if (!ru.ok || !ru.json || !Array.isArray(ru.json.data)) {
    if (!silent) { el.__haronLastHtml = ""; el.innerHTML = '<div class="card" style="color:#FCA5A5">تعذر جلب المشتركين (' + ru.status + ')</div>'; }
    return;
  }
  allSubs = ru.json.data.map(u => {
    const id = Number(u.id), fn = (u.firstname && u.firstname !== "فارغ") ? u.firstname : "", ln = u.lastname || "", lv = om[id];
    const fullName = (fn + " " + ln).trim() || u.username || "—";
    return {
      id, username: u.username || "", fullName, initial: fullName.trim().charAt(0) || "م",
      profile: (u.profile_details && u.profile_details.name) || u.profile_name || "—",
      expiration: u.expiration || "—", days: Number(u.remaining_days || 0),
      isOnline: Number(u.online_status) === 1 || !!lv, isActive: !!(u.status && u.status.status),
      traffic: (u.daily_traffic_details && u.daily_traffic_details.traffic) || 0,
      loan: Number(u.loan_balance || 0),
      rad: lv ? lv.rad : 0, ip: lv ? lv.ip : "", mac: lv ? lv.mac : "", nas: lv ? lv.nas : "",
      uptime: lv ? lv.uptime : 0, dn: lv ? lv.dn : 0, up: lv ? lv.up : 0, phone: String(u.phone || u.mobile || u.phone_number || "").trim(), address: String(u.address || "").trim(), fat: String(u.fat || "").trim()
    };
  });
  const debtors = allSubs.filter(x => x.loan > 0);
  const debtSum = debtors.reduce((acc, x) => acc + x.loan, 0);
  document.getElementById("mDebtCount").textContent = debtors.length;
  document.getElementById("mDebtTotal").textContent = debtSum.toLocaleString("en-US") + " IQD";
  renderList();
  if (allSubs.length > 0 && typeof Sas4License !== "undefined" && typeof Sas4License.claimReferralIfEligible === "function") {
    Sas4License.claimReferralIfEligible(gs("sas4_api_base") || gs("sas4_login_url"), gs("sas4_user"), allSubs.length);
  }
}

let liveBusy = false;
window.__haronStopLiveLoop = function () {
  if (liveTimer) { clearInterval(liveTimer); liveTimer = null; }
  const pill = document.getElementById("livePill");
  if (pill) { pill.textContent = "● متوقف"; pill.classList.add("off"); }
};
function startLiveLoop() {
  if (liveTimer) clearInterval(liveTimer);
  const pill = document.getElementById("livePill");
  if (pill) { pill.textContent = "● مباشر"; pill.classList.remove("off"); }
  const intervalMs = ((typeof isFtthMode === "function" && isFtthMode()) || (typeof isEarthlinkMode === "function" && isEarthlinkMode()) || (typeof isRamRadiusMode === "function" && isRamRadiusMode())) ? 20000 : 5000;
  liveTimer = setInterval(async () => {
    if (liveBusy || document.hidden) return;
    if (window.HaronMultiPortal && window.HaronMultiPortal.getState().enabled) return;
    if (!gs("sas4_token")) return;
    if (typeof window.haronIsLicenseAllowed === "function" && !(await window.haronIsLicenseAllowed())) {
      window.__haronStopLiveLoop();
      if (typeof enforceLicenseGate === "function") enforceLicenseGate();
      return;
    }
    liveBusy = true;
    try {
      const om = await fetchOnlineMap();
      if (!om || om._failed) return;
      const isF = (typeof isFtthMode === "function" && isFtthMode());
      const hasAny = Object.keys(om).length > 0;
      if (isF && !hasAny && allSubs.some(x => x.isOnline)) return;
      allSubs.forEach(s => {
        const lv = om[s.id];
        if (lv) {
          s.isOnline = true;
          if (lv.rad) s.rad = lv.rad;
          if (lv.ip) s.ip = lv.ip;
          if (lv.mac) s.mac = lv.mac;
          if (lv.nas) s.nas = lv.nas;
          s.uptime = lv.uptime || 0;
          if (lv.traffic !== undefined) s.traffic = lv.traffic;
          s.dn = Number(lv.dn || 0);
          s.up = Number(lv.up || 0);
        } else {
          s.isOnline = false;
          s.dn = 0;
          s.up = 0;
        }
      });
      const _subsPane = document.getElementById("bentoTabSubs");
      const _modalOpen = document.documentElement.classList.contains("haron-modal-open");
      const _scrolling = Date.now() < (window.__haronTouchScrollUntil || 0);
      if (!_modalOpen && !_scrolling && (!_subsPane || _subsPane.classList.contains("is-active"))) renderList();
      if (typeof activeDetailUid !== "undefined" && activeDetailUid) {
        if (typeof window.updateDetailLiveDom === "function") {
          window.updateDetailLiveDom(activeDetailUid);
        }
      }
    } catch (_) {
    } finally {
      liveBusy = false;
    }
  }, intervalMs);
}


function toggleLive() {
  const pill = document.getElementById("livePill");
  if (liveTimer) {
    clearInterval(liveTimer); liveTimer = null;
    pill.textContent = "● متوقف"; pill.classList.add("off");
  } else {
    startLiveLoop();
  }
}

function setFilter(f) {
  currentFilter = (f === "debts" && currentFilter === "debts") ? "all" : f;
  document.querySelectorAll(".stat-card").forEach(c => c.classList.remove("on"));
  const activeEl = document.getElementById("fc-" + currentFilter);
  if (activeEl) activeEl.classList.add("on");
  document.getElementById("debtCard").classList.toggle("on", currentFilter === "debts");
  renderList();
}

const SORT_LABELS = { down: "التنزيل", up: "الرفع", debt: "الديون", days: "المتبقي" };

function setSort(m, el) {
  if (m === "default") {
    sortMode = "default";
    sortDir = "desc";
  } else if (sortMode === m) {
    sortDir = (sortDir === "desc") ? "asc" : "desc";
  } else {
    sortMode = m;
    sortDir = "desc";
  }

  document.querySelectorAll(".sort-pill").forEach(p => {
    p.classList.remove("on");
    const key = (p.getAttribute("onclick") || "").match(/setSort\('([^']+)'/);
    if (key && SORT_LABELS[key[1]]) {
      const arrow = (key[1] === sortMode && sortDir === "asc") ? "↑" : "↓";
      p.textContent = arrow + " " + SORT_LABELS[key[1]];
    }
  });
  el.classList.add("on");
  renderList();
}

function toggleSearch() {
  const sb = document.getElementById("searchBox");
  const show = sb.style.display === "none";
  sb.style.display = show ? "block" : "none";
  if (show) sb.focus(); else { sb.value = ""; renderList(); }
}

function normalizeSearchQuery(raw) {
  if (!raw) return "";
  return String(raw)
    .toLowerCase()
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .trim()
    .replace(/\s+/g, " ");
}

function onSmartSearchInput() {
  const sb = document.getElementById("searchBox");
  const cb = document.getElementById("searchClearBtn");
  if (cb && sb) cb.style.display = sb.value.trim() ? "block" : "none";
  renderList();
}

function clearSmartSearch() {
  const sb = document.getElementById("searchBox");
  const cb = document.getElementById("searchClearBtn");
  if (sb) { sb.value = ""; sb.focus(); }
  if (cb) cb.style.display = "none";
  renderList();
}

function normalizeFatKeyJS(raw) {
  return String(raw || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

const _arCollator = (typeof Intl !== "undefined" && Intl.Collator)
  ? new Intl.Collator("ar", { sensitivity: "base", numeric: true })
  : null;

function renderList() {
  const rawQ = document.getElementById("searchBox")?.value || "";
  const qNorm = normalizeSearchQuery(rawQ);
  const qDigits = qNorm.replace(/\D/g, "");
  const qDigitsNoZero = (qDigits.length >= 9 && qDigits.startsWith("0")) ? qDigits.slice(1) : "";
  const isPhoneLike = qDigits.length >= 4 && /^[0-9\s+\-()]+$/.test(qNorm);

  const isF = (typeof isFtthMode === "function" && isFtthMode());
  const selZone = (window.ftthSelectedZone || "").trim();
  const selFatKey = normalizeFatKeyJS(window.ftthSelectedFat || "");

  // تحديث عدّادات الفلاتر الكبسولية حيّاً
  const fltCounts = {
    all: allSubs.length,
    online: allSubs.filter(s => s.isOnline).length,
    offline: allSubs.filter(s => s.isActive && !s.isOnline).length,
    active: allSubs.filter(s => s.isActive).length,
    expired: allSubs.filter(s => !s.isActive).length,
    expiring: allSubs.filter(s => s.isActive && Number(s.days) <= 3).length,
    debts: allSubs.filter(s => Number(s.loan || 0) > 0).length
  };
  document.querySelectorAll("#bentoTabSubs .bento-fchip[data-flt]").forEach(btn => {
    const k = btn.getAttribute("data-flt");
    const base = btn.getAttribute("data-lbl") || btn.textContent.replace(/\s*\(\d+\)$/, "").trim();
    const c = fltCounts[k];
    if (c !== undefined) btn.textContent = c > 0 ? `${base} (${c})` : base;
  });

  function fieldMatches(rawField) {
    if (rawField == null || rawField === "") return false;
    const fNorm = normalizeSearchQuery(String(rawField));
    if (!fNorm) return false;
    if (fNorm.includes(qNorm)) return true;
    if (isPhoneLike) {
      const fDigits = fNorm.replace(/\D/g, "");
      if (fDigits && (fDigits.includes(qDigits) || (qDigitsNoZero && fDigits.includes(qDigitsNoZero)))) return true;
    }
    return false;
  }

  let list = allSubs.filter(s => {
    if (!qNorm) {
      if (currentFilter === "online" && !s.isOnline) return false;
      if (currentFilter === "offline" && (!s.isActive || s.isOnline)) return false;
      if (currentFilter === "active" && !s.isActive) return false;
      if (currentFilter === "expired" && s.isActive) return false;
      if (currentFilter === "expiring" && (!s.isActive || s.days > 3)) return false;
      if (currentFilter === "debts" && Number(s.loan || 0) <= 0) return false;
      if (isF && selZone && String(s.nas || "").trim() !== selZone) return false;
      if (isF && selFatKey && normalizeFatKeyJS(s.fat || "") !== selFatKey) return false;
      return true;
    }
    return [s.fullName, s.phone, s.username, s.sourceCompanyName, String(s.id || ""), s.rad ? String(s.rad) : "", s.onuSerial, s.profile, s.nas, s.fat, s.fdt, s.pole, s.address, s.ip, s.mac, s.expiration].some(fieldMatches);
  });

  const cmpName = (a, b) => {
    const nameA = String(a.fullName || a.username || "").trim();
    const nameB = String(b.fullName || b.username || "").trim();
    const c = _arCollator ? _arCollator.compare(nameA, nameB) : nameA.localeCompare(nameB, "ar");
    return c !== 0 ? c : (Number(a.id || 0) - Number(b.id || 0));
  };
  const sortMode = document.getElementById("webSubsSortSel")?.value || "alpha";
  list.sort((a, b) => {
    if (sortMode === "expiring") {
      if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
      const d = Number(a.days || 0) - Number(b.days || 0);
      return d !== 0 ? d : cmpName(a, b);
    }
    if (sortMode === "debt") {
      const d = Number(b.loan || 0) - Number(a.loan || 0);
      return d !== 0 ? d : cmpName(a, b);
    }
    if (sortMode === "online") {
      if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
      return cmpName(a, b);
    }
    if (sortMode === "expired") {
      if (a.isActive !== b.isActive) return a.isActive ? 1 : -1;
      const d = Number(a.days || 0) - Number(b.days || 0);
      return d !== 0 ? d : cmpName(a, b);
    }
    return cmpName(a, b);
  });

  // تحديث شريط القيادة العلوي (عدد النتائج + إجمالي الديون)
  const cntEl = document.getElementById("webSubsMatchedCnt");
  if (cntEl) cntEl.textContent = `${list.length} مشترك`;
  const debtEl = document.getElementById("webSubsMatchedDebt");
  if (debtEl) {
    const sumDebt = list.reduce((acc, s) => acc + Math.max(0, Number(s.loan || 0)), 0);
    if (sumDebt > 0) {
      debtEl.textContent = `إجمالي الديون هنا: ${Math.round(sumDebt).toLocaleString("en-US")} IQD`;
      debtEl.style.display = "block";
    } else {
      debtEl.style.display = "none";
    }
  }

  const el = document.getElementById("subsList");
  if (!el) return;
  if (!list.length) {
    el.__haronLastHtml = "";
    el.innerHTML = `<div class="card m3-subs-empty">${qNorm ? "لا توجد نتائج مطابقة لـ «" + String(rawQ).trim().replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c])) + "»" : "لا يوجد مشتركين في هذا التصنيف"}</div>`;
    return;
  }

  const esc = (typeof escHtml === "function") ? escHtml : (v => String(v == null ? "" : v).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;"));
  const fmtExp = (raw) => {
    const m = String(raw || "").match(/(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}-${m[2]}-${m[1]}` : (raw ? String(raw).slice(0, 10) : "—");
  };
  const calcExpDays = (raw) => {
    const t = Date.parse(String(raw || "").replace(" ", "T"));
    if (!Number.isFinite(t)) return 0;
    return Math.max(0, Math.floor((Date.now() - t) / 86400000));
  };

  const __haronNextHtml = list.map(s => {
    const isExpSoon = s.isActive && Number(s.days) <= 5;
    const tone = !s.isActive ? "red" : (isExpSoon ? "amber" : (s.isOnline ? "green" : "red"));
    const stTone = s.isOnline ? "green" : "red";
    const stTxt = s.isOnline ? "● متصل" : (s.isActive ? "● غير متصل" : "● منتهي");
    const expNice = fmtExp(s.expiration);
    const dn = Number(s.dn || 0), up = Number(s.up || 0);

    const phoneClean = (typeof getEffectiveWebPhone === "function") ? getEffectiveWebPhone(s) : String(s.phone || "").trim();
    const phoneDigits = phoneClean.replace(/\D/g, "");
    const waNum = (typeof normalizeWebWaPhone === "function") ? normalizeWebWaPhone(phoneClean) : (phoneDigits.length >= 7 ? phoneDigits : "");

    const isSubF = s.sourcePortalType ? (s.sourcePortalType === "ftth") : isF;
    const sublineText = isSubF
      ? (phoneClean || s.username || "—")
      : (s.username || phoneClean || "—");

    const rawSig = s.signal ?? s.rxPower ?? s.rx_power ?? s.rssi ?? s.signalDbm;
    const sigNum = (rawSig !== undefined && rawSig !== null && rawSig !== "" && Number.isFinite(Number(rawSig))) ? Number(rawSig) : null;
    const sigHtml = sigNum !== null
      ? `<span class="metric-signal" dir="ltr">${sigNum} dBm</span>`
      : "";

    const midLbl = isSubF ? "منفذ FAT" : "السرعة الحية";
    const midValHtml = isSubF
      ? `<b class="m3-st-val teal metric-ltr" data-sub-fat="${s.id}" dir="ltr">${s.fat ? esc(s.fat) : "—"}</b>${sigHtml}`
      : `<b class="m3-st-val sky metric-speed" dir="ltr">↓ ${dn.toFixed(1)} · ↑ ${up.toFixed(1)}</b>${sigHtml}`;

    let daysText = "", daysTone = "green";
    if (!s.isActive) {
      const ed = calcExpDays(s.expiration);
      daysText = ed > 0 ? `منتهي ${ed}ي` : "منتهي";
      daysTone = "red";
    } else {
      daysTone = Number(s.days) <= 5 ? "amber" : "green";
      daysText = `${s.days} يوم`;
    }

    const effDebtVal = (window.HaronDebtEngine && typeof window.HaronDebtEngine.resolveEffectiveDebt === "function")
      ? Number(window.HaronDebtEngine.resolveEffectiveDebt(s.id, Number(s.loan || 0)) || 0)
      : Number(s.loan || 0);
    const waThreshCard = Math.max(1, Math.min(14, parseInt(localStorage.getItem("haron_wa_days_thresh") || "3", 10) || 3));
    const isDebtorCard = effDebtVal > 0.5;
    const isExpSoonCard = s.isActive && Number(s.days || 0) >= 0 && Number(s.days || 0) <= waThreshCard;
    const dynAlertKind = isDebtorCard ? "debt" : "expiring";
    const dynAlertBarHtml = (isDebtorCard || isExpSoonCard)
      ? `<div class="haron-card-alert-bar" onclick="event.stopPropagation()">
          <span class="haron-card-alert-tag ${isDebtorCard ? "amber" : "red"}">${isDebtorCard && isExpSoonCard ? "مديون وقريب الانتهاء" : (isDebtorCard ? "مديون" : "قريب الانتهاء")}</span>
          <button type="button" class="m3-qact app-alert" onclick="window.haronSendSingleAppAlert && window.haronSendSingleAppAlert(${s.id}, '${dynAlertKind}', this)">🔔 تنبيه التطبيق</button>
        </div>`
      : "";
    const debtHtml = effDebtVal > 0.5
      ? `<span class="mgr-pill amber">دين: ${Math.round(effDebtVal).toLocaleString("en-US")}</span>`
      : "";

    const pctBar = s.isActive ? Math.max(6, Math.min(100, Math.round((Number(s.days || 0) / 30) * 100))) : 0;
    const copyVal = String(isSubF ? (phoneClean || s.username || "") : (s.username || "")).replace(/'/g, "\\'");

    const srcPidArg = String(s.sourcePageId || "").replace(/'/g, "\\'");
    return `<div class="sub-card m3-sub-card${!s.isActive ? " is-expired" : ""}" onclick="window.__haronOpenSubSmart ? window.__haronOpenSubSmart(${s.id}, '${srcPidArg}') : openDetails(${s.id})">
      <div class="mgr-sub-top">
        <div class="mgr-sub-id">
          <div class="m3-sub-av-wrap">
            <div class="mgr-avatar ${tone}">${esc(s.initial || "م")}</div>
            <span class="m3-sub-dot ${tone}"></span>
          </div>
          <div class="mgr-sub-txt" style="min-width:0;flex:1">
            <div class="mgr-name">${esc(s.fullName || s.username || "—")}</div>
            <div class="mgr-subline" data-sub-phone="${s.id}" dir="ltr">${esc(sublineText)}</div>
          </div>
        </div>
        <div class="mgr-badges">
          <span class="mgr-pill ${stTone}">${stTxt}</span>
          ${debtHtml}
        </div>
      </div>

      <div class="m3-sub-telemetry subscriber-metrics-grid">
        <div class="metric-cell">
          <span class="metric-label">المتبقي</span>
          <div class="metric-value">
            <b class="m3-st-val metric-days ${daysTone}">${daysText}</b>
          </div>
        </div>
        <div class="metric-cell">
          <span class="metric-label">${midLbl}</span>
          <div class="metric-value">
            ${midValHtml}
          </div>
        </div>
        <div class="metric-cell">
          <span class="metric-label">الباقة</span>
          <div class="metric-value">
            <b class="m3-st-val metric-plan" dir="ltr">${esc(s.profile || "—")}</b>
          </div>
        </div>
      </div>

      <div class="m3-days-track"><div class="m3-days-fill ${daysTone}" style="width:${pctBar}%"></div></div>

      <div class="m3-sub-footer">
        <span class="m3-sub-exp" style="color:${s.isActive ? "var(--m-muted)" : "var(--m-red)"}">ينتهي: <b dir="ltr">${esc(expNice)}</b></span>
        <div class="m3-sub-qacts" onclick="event.stopPropagation()">
          ${waNum ? `<button type="button" class="m3-qact wa" onclick="openWebWhatsAppMenu(${s.id})">واتساب</button><a class="m3-qact call" href="tel:${esc(phoneClean)}">اتصال</a>` : `<button type="button" class="m3-qact renew" onclick="openWebPhoneModal(${s.id})">+ هاتف</button>`}
          <button type="button" class="m3-qact copy" onclick="copyText('${copyVal}', this)">نسخ</button>
          ${!isSubF ? `<button type="button" class="m3-qact renew" onclick="openRenew(${s.id})">تجديد</button>` : ""}
        </div>
      </div>
      ${dynAlertBarHtml}
    </div>`;
  }).join("");
  if ((el.__haronLastHtml !== __haronNextHtml || !el.querySelector(".sub-card"))) {
    el.__haronLastHtml = __haronNextHtml;
    el.innerHTML = __haronNextHtml;
  }
}

window._legacyOpenDetails = async function(uid) {
  if (typeof isFtthMode === "function" && isFtthMode()) return ftthOpenDetails(uid);
  const s = allSubs.find(x => x.id === uid);
  document.getElementById("modalTitle").textContent = s ? s.fullName : uid;
  const b = document.getElementById("modalBody"); b.textContent = "جاري التحميل...";
  document.getElementById("detailModal").style.display = "flex";
  const r = await sasReq("GET", "user/overview/" + uid);
  const d = (r.ok && r.json && r.json.data) ? r.json.data : {};
  const ph = (d.phone || "").replace(/[^0-9+]/g, "");
  const wa = ph ? "https://wa.me/" + ph.replace(/^0/, "964").replace(/^\+/, "") : "";
  b.innerHTML = `
    <div style="display:flex;gap:7px;margin-bottom:10px;flex-wrap:wrap">
      <button type="button" class="btn btn-sm btn-green" onclick="document.getElementById('detailModal').style.display='none';openRenew(${uid})">تجديد / تفعيل</button>
      ${s && s.isOnline && s.rad ? `<button type="button" class="btn btn-sm btn-red" onclick="disconnectSub(${s.rad})">فصل الاتصال</button>` : ''}
      <button type="button" class="btn btn-sm btn-ghost" onclick="copyText('User: ${s ? s.username : ''}\\nPass: ${d.password || ''}', this)">نسخ الحساب</button>
      ${ph ? `<a class="btn btn-sm btn-ghost" style="text-decoration:none" href="tel:${ph}">اتصال</a><a class="btn btn-sm btn-wa" style="text-decoration:none" target="_blank" href="${wa}">واتساب</a>` : ''}
    </div>
    <div class="box">
      اليوزر: <b dir="ltr">${s ? s.username : ''}</b> • كلمة المرور: <b dir="ltr">${d.password || '—'}</b><br>
      الباقة: <b>${s ? s.profile : '—'}</b> • الانتهاء: <span dir="ltr">${s ? s.expiration : '—'}</span><br>
      IP: <span dir="ltr">${(s && s.ip) || '—'}</span> • MAC: <span dir="ltr">${(s && s.mac) || '—'}</span><br>
      السيرفر: <b>${(s && s.nas) || '—'}</b> • مدة الاتصال: <b>${fmtUptime(s && s.uptime)}</b><br>
      استهلاك اليوم: <b>${fmtBytes(s && s.traffic)}</b> • الديون: <b style="color:#FBBF24">${s ? s.loan : 0} IQD</b><br>
      الهاتف: <b dir="ltr">${d.phone || '—'}</b> • العنوان: <b>${d.address || '—'}</b><br>
      آخر اتصال: <span dir="ltr">${d.last_online || '—'}</span>
    </div>`;
}

async function openRenew(uid) {
  const m = document.getElementById("renewModal"), box = document.getElementById("renewContent"), s = allSubs.find(x => x.id === uid);
  document.getElementById("renewTitle").textContent = "تجديد: " + (s ? s.fullName : uid);
  box.innerHTML = "جاري جلب بيانات الباقة..."; m.style.display = "flex";
  const [ra, re, rl, rp] = await Promise.all([
    sasReq("GET", "user/activationData/" + uid),
    sasReq("GET", "user/extensionData/" + uid),
    sasReq("GET", "allowedExtensions/3"),
    profilesCache.length ? Promise.resolve({ ok: true, json: { data: profilesCache } }) : sasReq("GET", "list/profile/0")
  ]);
  if (!ra.ok || !ra.json || !ra.json.data) { box.innerHTML = '<div style="color:#FCA5A5">فشل جلب بيانات التفعيل (' + ra.status + ')</div>'; return; }
  const d = ra.json.data, pr = Number(d.user_price || 0);
  if (rp.ok && rp.json && Array.isArray(rp.json.data)) profilesCache = rp.json.data;
  let extId = 24, extName = "Test", pts = Number(d.reward_points_balance || 0);
  if (re.ok && re.json && re.json.data && re.json.data.reward_points_balance !== undefined) pts = Number(re.json.data.reward_points_balance);
  if (rl.ok && rl.json && Array.isArray(rl.json.data) && rl.json.data.length) { extId = Number(rl.json.data[0].id || 24); extName = rl.json.data[0].name || "Test"; }
  const _xEsc = (v) => String(v ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
  const opts = profilesCache.map(p => `<option value="${_xEsc(p.id)}" ${Number(p.id) === Number(d.profile_id) ? 'selected' : ''}>${_xEsc(p.name)}</option>`).join("");
  box.innerHTML = `<div class="box">المشترك: <b dir="ltr">${_xEsc(d.username || '')}</b><br>الباقة: <b>${_xEsc(d.profile_name || '—')}</b> (${_xEsc(d.profile_duration || '30 day(s)')})<br>الانتهاء: <span dir="ltr">${_xEsc(d.user_expiration || '—')}</span><br>السعر: <b style="color:#38BDF8">${d.unit_price || pr}</b> • رصيدك: <b style="color:#4ADE80">${_xEsc(d.manager_balance || '—')}</b><br>النقاط: <b>${pts}</b></div>
  <label>عدد الوحدات</label><select id="actUnits"><option value="1" selected>1 وحدة (${pr})</option><option value="2">2 وحدة (${pr * 2})</option><option value="3">3 وحدات (${pr * 3})</option></select>
  <button id="bAct" type="button" class="btn btn-green" onclick="doAct(${Number(uid)||0},${Number(pr)||0})">تأكيد التفعيل بالرصيد</button>
  <div class="sep"><label>تغيير الباقة فوراً</label><div style="display:flex;gap:6px"><select id="pSel" style="margin:0">${opts}</select><button id="bProf" type="button" class="btn btn-sm btn-ghost" onclick="doProf(${uid})">تغيير</button></div></div>
  <div class="sep"><button id="bExt" type="button" class="btn btn-amber" onclick="doExt(${uid},${extId})">تمديد بالنقاط (${extName})</button></div>
  <div id="rMsg" class="status" style="display:none"></div>`;
}

function rMsg(t, ok) { const e = document.getElementById("rMsg"); if (e) { e.style.display = "block"; e.style.color = ok ? "#4ADE80" : "#FCA5A5"; e.textContent = t; } }

async function doAct(uid, pr) {
  const u = Number(document.getElementById("actUnits").value || 1);
  if (!confirm("تأكيد تفعيل الاشتراك (" + u + " وحدة)؟")) return;
  const b = document.getElementById("bAct"); b.disabled = true; rMsg("جاري التفعيل...", true);
  const r = await sasReq("POST", "user/activate", { method: "credit", pin: "", user_id: String(uid), money_collected: 1, comments: null, user_price: pr, issue_invoice: 0, transaction_id: uuid(), activation_units: u });
  b.disabled = false;
  if (r.ok && r.json && Number(r.json.status) === 200) { rMsg("تم تفعيل اشتراك المشترك بنجاح", true); refreshAll(); }
  else rMsg(trMsg(r.json && r.json.message), false);
}

async function doExt(uid, eid) {
  if (!confirm("تأكيد التمديد بالنقاط؟")) return;
  const b = document.getElementById("bExt"); b.disabled = true; rMsg("جاري التمديد...", true);
  const r = await sasReq("POST", "user/extend", { user_id: String(uid), profile_id: String(eid), method: "reward_points", transaction_id: uuid() });
  b.disabled = false;
  if (r.ok && r.json && Number(r.json.status) === 200) { rMsg("تم تمديد الاشتراك بنجاح", true); refreshAll(); }
  else rMsg(trMsg(r.json && r.json.message), false);
}

async function doProf(uid) {
  const pid = Number(document.getElementById("pSel").value); if (!pid) return;
  const b = document.getElementById("bProf"); b.disabled = true; rMsg("جاري تغيير الباقة...", true);
  const r = await sasReq("POST", "user/changeProfile", { user_id: String(uid), profile_id: pid, change_type: "immediate" });
  b.disabled = false;
  if (r.ok && r.json && Number(r.json.status) === 200) { rMsg("تم تغيير الباقة فوراً", true); refreshAll(); }
  else rMsg(trMsg(r.json && r.json.message), false);
}

async function openHistory() {
  if (typeof isEarthlinkMode === "function" && isEarthlinkMode()) return elOpenPaymentsModal("");
  if (typeof isFtthMode === "function" && isFtthMode()) return ftthOpenHistory();
  if (typeof isRamRadiusMode === "function" && isRamRadiusMode()) return ramOpenHistory();
  document.getElementById("modalTitle").textContent = "سجل التفعيلات";
  const b = document.getElementById("modalBody"); b.textContent = "جاري التحميل...";
  document.getElementById("detailModal").style.display = "flex";
  const r = await sasReq("POST", "index/activations", { page: 1, count: 30, sortBy: "id", direction: "desc", search: "", columns: ["created_at","username","firstname","lastname","username","name","price","user_price","old_expiration","new_expiration","activation_method","user_activations_count","refunded"] });
  if (r.ok && r.json && Array.isArray(r.json.data) && r.json.data.length) {
    const esc = (typeof escHtml === "function") ? escHtml : (s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c])));
    const byUser = {};
    if (Array.isArray(allSubs)) allSubs.forEach(s => { if (s && s.username) byUser[String(s.username).trim().toLowerCase()] = s; });
    b.innerHTML = r.json.data.map(o => {
      const ud = o.user_details || {};
      const uname = String(ud.username || o.username || "—").trim();
      const fn = [ud.firstname, ud.lastname].filter(x => x && x !== "null" && x !== "فارغ").join(" ").trim()
        || (byUser[uname.toLowerCase()] ? [byUser[uname.toLowerCase()].firstname, byUser[uname.toLowerCase()].lastname].filter(Boolean).join(" ").trim() : "");
      const title = fn || uname;
      const showSub = fn && fn.toLowerCase() !== uname.toLowerCase();
      const mRaw = String(o.activation_method || "").toLowerCase();
      const mAr = mRaw === "credit" ? "خصم رصيد" : (mRaw === "reward_points" ? "نقاط مكافآت" : (o.activation_method || "تفعيل"));
      const pClean = String(o.price || "0").replace(/IQD/ig, "").trim();
      return `<div class="box">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
          <div>
            <b style="color:var(--m-text);font-size:14px">${esc(title)}</b>
            ${showSub ? `<div dir="ltr" style="color:var(--m-muted);font-size:12px;margin-top:2px">@${esc(uname)}</div>` : ""}
          </div>
          <span style="background:#152030;border:1px solid #24364E;color:#38BDF8;border-radius:10px;padding:3px 8px;font-size:11px;font-weight:700;white-space:nowrap">${esc((o.profile_details && o.profile_details.name) || "—")}</span>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px">
          <span class="meta">${esc(mAr)}</span>
          <b dir="ltr" style="color:${mRaw === "credit" ? "#F87171" : "#FBBF24"};font-size:15px">${mRaw === "credit" ? "- " : ""}${esc(pClean)} IQD</b>
        </div>
        <div style="font-size:11px;color:var(--m-muted);margin-top:6px" dir="ltr">${esc(String(o.created_at || ""))} → ${esc(String(o.new_expiration || "—").slice(0, 10))}</div>
      </div>`;
    }).join("");
  } else b.textContent = "لا توجد تفعيلات حديثة.";
}

async function disconnectSub(rad) { if (!confirm("فصل اتصال المشترك؟")) return; await sasReq("GET", "user/disconnect/acctid/" + rad); document.getElementById("detailModal").style.display = "none"; loadSubs(true); }
function logout() {
  if (liveTimer) { clearInterval(liveTimer); liveTimer = null; }
  ["sas4_token", "ftth_refresh_token", "ftth_refresh_user", "ftth_account_id", "el_active_cookies"].forEach(k => localStorage.removeItem(k));
  const _elc = document.getElementById("elDashChrome"); if (_elc) _elc.style.display = "none";
  window.ftthSelectedZone = ""; window._ftthLastError = ""; window._ftthMetricsError = "";
  allSubs = []; profilesCache = []; octetSnaps = {};
  ["mBalance","mPoints","mTotal","mOnline","mActive","mOffline","mExpired","mExpiring"].forEach(id => { const e = document.getElementById(id); if (e) e.textContent = "—"; });
  if (typeof closeFtthSheet === "function") closeFtthSheet(true);
  ["detailModal", "settingsModal"].forEach(id => { const el = document.getElementById(id); if (el) el.style.display = "none"; });
  const dv = document.getElementById("subDetailView"); if (dv) dv.style.display = "none";
  document.getElementById("appView").style.display = "none";
  document.documentElement.classList.remove("haron-has-session");
  document.getElementById("loginView").style.display = "flex";
  window._sas4SessionBooted = false;
}

window.__haronBootAuthedSession = async function () {
  if (window._sas4SessionBooted) return;
  if (!gs("sas4_token")) return;
  if (typeof window.haronIsLicenseAllowed === "function") {
    const ok = await window.haronIsLicenseAllowed();
    if (!ok) {
      document.documentElement.classList.remove("haron-has-session", "haron-auth-ok");
      const av = document.getElementById("appView");
      if (av) av.style.display = "none";
      return;
    }
  }
  window._sas4SessionBooted = true;
  const lv = document.getElementById("loginView");
  const av = document.getElementById("appView");
  if (lv) lv.style.display = "none";
  if (av) av.style.display = "block";
  document.documentElement.classList.remove("haron-has-session");
  startLiveLoop();
  refreshAll();
};

window.addEventListener("DOMContentLoaded", () => {
  if (window._sas4AppBooted) return;
  window._sas4AppBooted = true;
  if (typeof renderSavedPagesUI === "function") renderSavedPagesUI();
  if (typeof updatePortalBrandBadge === "function") updatePortalBrandBadge();
  document.getElementById("username").value = gs("sas4_user");
  document.getElementById("password").value = gs("sas4_pass");
  if (gs("sas4_proxy")) document.getElementById("proxyUrl").value = gs("sas4_proxy");
  if (gs("sas4_login_url")) document.getElementById("loginUrl").value = gs("sas4_login_url");
  if (gs("sas4_token")) {
    window.__haronBootAuthedSession();
  } else {
    document.documentElement.classList.remove("haron-has-session");
  }
});
    
