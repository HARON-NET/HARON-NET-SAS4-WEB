// HARON NET PRO WEB — Full Ram Radius Portal Engine (*.ram-r.com / al-khafaji.ram-r.com)
// Verified against live al-khafaji.ram-r.com API responses (v2)
(function () {
  const RAM_DEFAULT_ORIGIN = "https://al-khafaji.ram-r.com";
  let ramProfilePrices = {};
  let ramProfileNames = {};
  let ramProfileDurations = {};
  let ramCurrency = "IQD";
  let ramBalanceText = "—";
  let ramDefaultNasId = 0;
  let ramActiveSessionsForbidden = false;
  let ramReloginPromise = null;

  function isRamRadiusUrl(raw) {
    const s = String(raw || "").trim().toLowerCase();
    if (!s) return false;
    return s.includes("ram-r.com") || s.includes("ramradius") || s === "ram_radius";
  }

  function isRamRadiusMode() {
    return (localStorage.getItem("sas4_portal_type") || "sas4") === "ram_radius";
  }

  function normalizeRamOrigin(raw) {
    let s = String(raw || "").trim();
    if (!s || s.toLowerCase() === "ram_radius") return RAM_DEFAULT_ORIGIN;
    if (!/^https?:\/\//i.test(s)) s = "https://" + s;
    try {
      const u = new URL(s);
      const scheme = u.protocol === "http:" ? "http:" : "https:";
      const port = (u.port && u.port !== "80" && u.port !== "443") ? (":" + u.port) : "";
      return `${scheme}//${u.hostname}${port}`;
    } catch (_) {
      return RAM_DEFAULT_ORIGIN;
    }
  }

  function ramApiBase(raw) {
    return normalizeRamOrigin(raw || localStorage.getItem("sas4_login_url") || RAM_DEFAULT_ORIGIN) + "/admin/api";
  }

  function optClean(obj, keys) {
    if (!obj || typeof obj !== "object") return "";
    for (const k of keys) {
      const v = obj[k];
      if (v !== undefined && v !== null && typeof v !== "object") {
        const s = String(v).trim();
        if (s && s.toLowerCase() !== "null") return s;
      }
    }
    return "";
  }

  function optNum(obj, keys) {
    if (!obj || typeof obj !== "object") return null;
    for (const k of keys) {
      const raw = optClean(obj, [k]).replace(/,/g, "");
      if (raw) {
        const m = raw.match(/-?\d+(?:\.\d+)?/);
        if (m) {
          const n = Number(m[0]);
          if (Number.isFinite(n)) return n;
        }
      }
    }
    return null;
  }

  function fmtMoney(v, curr) {
    const n = Number(v || 0);
    const c = curr || ramCurrency || "IQD";
    const s = Math.abs(n - Math.trunc(n)) < 0.005
      ? Math.trunc(n).toLocaleString("en-US")
      : n.toLocaleString("en-US", { maximumFractionDigits: 2 });
    return c ? `${s} ${c}` : s;
  }

  function fmtDurationUnit(amt, unit) {
    const a = Number(amt || 0);
    if (a <= 0) return "30 يوم";
    const u = Number(unit);
    if (u === 0) return a === 1 ? "30 يوم (شهر)" : `${a} شهر`;
    if (u === 1) return `${a} يوم`;
    if (u === 2) return `${a} ساعة`;
    if (u === 3) return `${a} دقيقة`;
    return `${a} يوم`;
  }

  function extractBalance(obj) {
    if (!obj || typeof obj !== "object") return null;
    const rb = optNum(obj, ["reseller_balance"]);
    const ab = optNum(obj, ["admin_balance"]);
    const gb = optNum(obj, ["balance", "credit", "wallet", "amount"]);
    if (rb !== null && rb !== 0) return rb;
    if (ab !== null && ab !== 0) return ab;
    if (gb !== null && gb !== 0) return gb;
    return rb ?? ab ?? gb;
  }

  function extractErr(json, fallback) {
    if (!json || typeof json !== "object") return fallback;
    const msg = optClean(json, ["message", "error", "msg"]);
    if (json.errors && typeof json.errors === "object") {
      const parts = [];
      if (msg && msg !== "true") parts.push(msg);
      Object.values(json.errors).forEach((val) => {
        if (Array.isArray(val) && val.length) parts.push(String(val[0]));
        else if (val) parts.push(String(val));
      });
      if (parts.length) return parts.join(" — ");
    }
    return (msg && msg !== "true") ? msg : fallback;
  }

  function extractList(json) {
    if (!json) return { arr: [], lastPage: 1 };
    if (Array.isArray(json)) return { arr: json, lastPage: 1 };
    const d = json.data;
    if (Array.isArray(d)) return { arr: d, lastPage: 1 };
    if (d && typeof d === "object") {
      const arr = Array.isArray(d.data) ? d.data : (Array.isArray(d.items) ? d.items : (Array.isArray(d.users) ? d.users : []));
      return { arr, lastPage: Math.max(1, Number(d.last_page || 1)) };
    }
    if (Array.isArray(json.users)) return { arr: json.users, lastPage: 1 };
    return { arr: [], lastPage: 1 };
  }

  function calcRemainingDays(expRaw) {
    const s = String(expRaw || "").trim();
    if (!s || s === "—" || s.toLowerCase() === "null") return 0;
    const clean = s.replace(" ", "T").split(".")[0].replace(/Z$/i, "");
    const dt = new Date(clean);
    if (Number.isNaN(dt.getTime())) return 0;
    return Math.ceil((dt.getTime() - Date.now()) / 86400000);
  }

  async function ramReq(method, ep, body = null, allowRetry = true) {
    if (typeof window.haronAssertLicenseForApi === "function" && !(await window.haronAssertLicenseForApi())) {
      return { ok: false, status: 403, json: null, text: "", error: "انتهى اشتراك التطبيق — جدّد الاشتراك للمتابعة" };
    }
    const base = ramApiBase();
    const url = `${base}/${String(ep || "").replace(/^\/+/, "")}`;
    const tok = (localStorage.getItem("sas4_token") || "").trim();
    const headers = {
      "Accept": "application/json",
      "X-App-Locale": "ar"
    };
    if (tok) headers["Authorization"] = "Bearer " + tok;
    const init = { method: String(method || "GET").toUpperCase(), headers };
    if (body !== null && init.method !== "GET") {
      headers["Content-Type"] = "application/json";
      init.body = typeof body === "string" ? body : JSON.stringify(body);
    }

    try {
      const r = await fetch(url, init);
      const txt = await r.text();
      let json = null;
      try { json = txt ? JSON.parse(txt) : null; } catch (_) {}

      if (r.status === 401 && allowRetry) {
        const u = (localStorage.getItem("sas4_user") || "").trim();
        const p = localStorage.getItem("sas4_pass") || "";
        const lu = localStorage.getItem("sas4_login_url") || RAM_DEFAULT_ORIGIN;
        if (u && p) {
          if (!ramReloginPromise) {
            ramReloginPromise = ramLogin(lu, u, p, true).finally(() => { ramReloginPromise = null; });
          }
          const relog = await ramReloginPromise;
          if (relog && relog.ok) return ramReq(method, ep, body, false);
        }
      }

      let ok = r.ok;
      if (ok && json && ((Object.prototype.hasOwnProperty.call(json, "success") && json.success === false) || json.error === true)) {
        ok = false;
      }
      return {
        ok,
        status: r.status,
        json,
        text: txt,
        error: ok ? "" : extractErr(json, `خطأ من خادم Ram Radius (${r.status})`)
      };
    } catch (e) {
      return { ok: false, status: 0, json: null, text: "", error: e.message || "تعذر الاتصال بـ Ram Radius" };
    }
  }

  async function ramFetchAuthUser() {
    const r = await ramReq("POST", "auth/user", {});
    if (!r.ok || !r.json) return null;
    const data = (r.json.data && typeof r.json.data === "object") ? r.json.data : r.json;
    const u = (data.user && typeof data.user === "object") ? data.user : data;
    const cur = optClean(u, ["currency", "default_currency"]) || optClean(data, ["currency", "default_currency"]);
    if (cur) ramCurrency = cur;
    const bal = extractBalance(u);
    if (bal !== null) ramBalanceText = fmtMoney(bal, ramCurrency);
    return u;
  }

  async function ramLogin(lurl, user, pass, silent = false) {
    const origin = normalizeRamOrigin(lurl);
    const cleanUser = String(user || "").trim();
    if (!cleanUser || !pass) {
      return { ok: false, msg: "أدخل اسم المستخدم وكلمة المرور" };
    }
    try {
      const r = await fetch(`${origin}/admin/api/login`, {
        method: "POST",
        headers: {
          "Accept": "application/json",
          "Content-Type": "application/json",
          "X-App-Locale": "ar"
        },
        body: JSON.stringify({ username: cleanUser, password: pass })
      });
      const txt = await r.text();
      let j = null;
      try { j = txt ? JSON.parse(txt) : null; } catch (_) {}
      if (!r.ok || (j && j.success === false)) {
        return { ok: false, msg: extractErr(j, `فشل تسجيل الدخول إلى Ram Radius (${r.status})`) };
      }
      const d = (j && j.data && typeof j.data === "object") ? j.data : j;
      const tok = optClean(d, ["token", "access_token"]);
      if (!tok) return { ok: false, msg: "لم يُرجع خادم Ram Radius رمز دخول (Token)" };

      ramActiveSessionsForbidden = false;
      localStorage.setItem("sas4_portal_type", "ram_radius");
      localStorage.setItem("sas4_login_url", origin);
      localStorage.setItem("sas4_api_base", origin + "/admin/api");
      localStorage.setItem("sas4_user", cleanUser);
      localStorage.setItem("sas4_pass", pass);
      localStorage.setItem("sas4_token", tok);

      if (origin.includes("al-khafaji.ram-r.com") && !localStorage.getItem("web_company_name")) {
        localStorage.setItem("web_company_name", "الخفاجي (Ram Radius)");
      }
      if (typeof upsertSavedPage === "function") {
        upsertSavedPage(origin, origin + "/admin/api", cleanUser, pass, "ram_radius");
      }
      await ramFetchAuthUser().catch(() => null);
      if (typeof updateRamBrandChrome === "function") updateRamBrandChrome();
      return { ok: true, token: tok };
    } catch (e) {
      return { ok: false, msg: "تعذر الاتصال بـ Ram Radius: " + (e.message || "خطأ شبكة") };
    }
  }

  function updateRamBrandChrome() {
    if (!isRamRadiusMode()) return;
    const titleEl = document.querySelector("#appView .brand-title");
    if (titleEl) titleEl.textContent = "HARON NET · RAM RADIUS";
    if (window.HaronPortalIsolation && typeof window.HaronPortalIsolation.syncChrome === "function") {
      window.HaronPortalIsolation.syncChrome("ram_radius");
    }
  }

  async function ramLoadMetrics() {
    const [uInfo, r] = await Promise.all([
      ramFetchAuthUser().catch(() => null),
      ramReq("GET", "dashboard")
    ]);
    const root = (r.ok && r.json && r.json.data) ? r.json.data : (r.json || {});
    const stats = root.stats || root.counts || root.users || root;

    const curr = optClean(root, ["currency", "default_currency"]);
    if (curr) ramCurrency = curr;
    const balNum = extractBalance(root) ?? extractBalance(uInfo);
    if (balNum !== null) ramBalanceText = fmtMoney(balNum, ramCurrency);

    const setT = (id, val) => { const el = document.getElementById(id); if (el && val !== null && val !== undefined) el.textContent = String(val); };
    setT("mBalance", ramBalanceText);
    setT("mPoints", optNum(uInfo, ["points", "reward_points"]) ?? 0);

    const tot = optNum(stats, ["users_count", "total_users", "all_users", "total"]);
    const onP = optNum(stats, ["users_online_pppoe"]) || 0;
    const onH = optNum(stats, ["users_online_hs"]) || 0;
    const onl = optNum(stats, ["online_users", "online_count", "active_sessions", "online"]) ?? (onP + onH);
    const offAct = optNum(stats, ["users_active_offline"]);
    const act = optNum(stats, ["users_enabled", "active_users", "active_count", "active"]) ?? (offAct !== null ? (onl + offAct) : null);
    const exp = optNum(stats, ["users_expired", "expired_users", "expired_count", "expired"]);
    const ex3 = optNum(stats, ["expiring_soon", "expiring_in_3_days", "soon_expired", "users_expired_today", "expiring_today"]);

    if (tot !== null) setT("mTotal", tot);
    if (act !== null) setT("mActive", act);
    if (onl !== null) setT("mOnline", onl);
    if (offAct !== null) setT("mOffline", offAct);
    else if (act !== null && onl !== null) setT("mOffline", Math.max(0, act - onl));
    if (exp !== null) setT("mExpired", exp);
    if (ex3 !== null) setT("mExpiring", ex3);
  }

  async function ramFetchOnlineMap() {
    const om = {};
    if (!ramActiveSessionsForbidden) {
      const r = await ramReq("GET", "active-sessions?page=1&perPage=500");
      if (r.status === 403) {
        ramActiveSessionsForbidden = true;
      } else if (r.ok && r.json) {
        const { arr } = extractList(r.json);
        const now = Date.now() / 1000;
        arr.forEach((o) => {
          const uid = Number(optNum(o, ["user_id"]) ?? optNum(o.user, ["id"]) ?? 0);
          if (uid <= 0) return;
          const inB = Number(optNum(o, ["acctinputoctets", "upload_bytes", "tx_bytes"]) || 0);
          const outB = Number(optNum(o, ["acctoutputoctets", "download_bytes", "rx_bytes"]) || 0);
          let dn = optNum(o, ["down_mbps", "rx_mbps"]) || 0;
          let up = optNum(o, ["up_mbps", "tx_mbps"]) || 0;
          if (dn === 0 && up === 0 && typeof computeRates === "function") {
            const rt = computeRates(uid, inB, outB, now);
            dn = rt.dn; up = rt.up;
          }
          om[uid] = {
            rad: uid,
            ip: optClean(o, ["framedipaddress", "ip_address", "ip"]),
            mac: optClean(o, ["callingstationid", "mac_address", "mac"]),
            nas: optClean(o, ["nas_name", "server_name", "nasipaddress"]) || optClean(o.nas, ["server_name", "name"]),
            uptime: Number(optNum(o, ["acctsessiontime", "uptime", "session_time"]) || 0),
            dn, up, inBytes: inB, outBytes: outB
          };
        });
        return om;
      }
    }

    // لحسابات الوكلاء: استخراج الجلسات النشطة من users مباشرةً
    const ru = await ramReq("GET", "users?page=1&perPage=200");
    if (ru.ok && ru.json) {
      const { arr } = extractList(ru.json);
      arr.forEach((o) => {
        const uid = Number(optNum(o, ["id"]) || 0);
        const onCnt = Number(optNum(o, ["online_sessions_count"]) || 0);
        const los = o.last_online_session || null;
        if (uid <= 0 || (onCnt <= 0 && !los)) return;
        om[uid] = {
          rad: uid,
          ip: optClean(los, ["framedipaddress"]) || optClean(o.last_session, ["framedipaddress"]),
          mac: "",
          nas: optClean(o, ["online_nas"]) || optClean(los && los.nas_info, ["server_name"]),
          uptime: 0, dn: 0, up: 0,
          inBytes: 0, outBytes: Number(optNum(o, ["usage_trafic"]) || 0)
        };
      });
    }
    return om;
  }

  function mapRamUser(o, om) {
    const id = Number(optNum(o, ["id", "user_id"]) || 0);
    const username = optClean(o, ["username", "user_name", "name"]);
    const fn = optClean(o, ["firstname", "first_name"]);
    const ln = optClean(o, ["lastname", "last_name"]);
    const fullName = [fn, ln].filter(Boolean).join(" ") || optClean(o, ["fullname", "full_name", "name"]) || username;
    const pObj = o.profile || o.last_profile || o.package || null;
    const profileId = Number(optNum(o, ["profile_id", "user_profile_id", "last_profile_id", "package_id"]) ?? optNum(pObj, ["id"]) ?? 0);
    const profile = optClean(o, ["user_profile_name", "profile_name", "package_name"])
      || optClean(pObj, ["name", "title"])
      || ramProfileNames[profileId]
      || (profileId > 0 ? `Profile #${profileId}` : "—");

    if (profileId > 0) {
      if (profile && profile !== "—") ramProfileNames[profileId] = profile;
      const pPrice = optNum(pObj, ["price"]);
      if (pPrice !== null) ramProfilePrices[profileId] = pPrice;
      const eAmt = optNum(pObj, ["expiration_amount"]);
      const eUnit = optNum(pObj, ["expiration_unit"]);
      if (eAmt && eAmt > 0) ramProfileDurations[profileId] = fmtDurationUnit(eAmt, eUnit ?? 1);
    }

    const expiration = optClean(o, ["formated_expire_date", "expire_date", "expiration", "expired_at", "expires_at"]) || "—";
    const remainingDays = optNum(o, ["remaining_days", "days_left"]) ?? calcRemainingDays(expiration);
    const lv = (om && om[id]) ? om[id] : null;
    const los = o.last_online_session || null;
    const ls = o.last_session || null;
    const onCnt = Number(optNum(o, ["online_sessions_count"]) || 0);
    const onRaw = optClean(o, ["online_status", "is_online", "online", "connected"]).toLowerCase();
    const isOnline = Boolean(lv) || onCnt > 0 || Boolean(los) || ["1", "true", "online", "yes", "connected"].includes(onRaw);

    const isExpFlag = Number(optNum(o, ["is_expired"]) || 0) === 1 || Number(optNum(o, ["is_end_qouta", "is_quta_end"]) || 0) === 1;
    const enRaw = optClean(o, ["enabled", "is_active", "active"]).toLowerCase();
    const disRaw = optClean(o, ["disabled", "is_disabled"]).toLowerCase();
    const stStr = optClean(o, ["status", "account_status"]).toLowerCase();
    const isDisabled = ["0", "false", "no"].includes(enRaw) || ["1", "true", "yes"].includes(disRaw) || ["disabled", "suspended", "blocked", "4"].includes(stStr);
    const isExpired = isExpFlag || ["expired", "0", "3"].includes(stStr);
    const isActive = !isDisabled && !isExpired && (remainingDays >= 0 || expiration === "—");

    const loanBalance = Number(optNum(o, ["total_debts", "loan_balance", "debt", "debts", "unpaid_amount"]) || 0);
    const balNum = optNum(o, ["balance", "credit"]);
    const dailyTraffic = Number(optNum(o, ["usage_daily_trafic", "daily_traffic"]) || 0) || Number(optNum(o, ["usage_trafic", "traffic", "total_traffic", "used_quota"]) || 0);
    const phone = optClean(o, ["phone", "mobile", "phone_number", "whatsapp"]);
    const address = optClean(o, ["address", "city", "notes", "location"]);
    const initial = (fullName || username || "م").trim().charAt(0).toUpperCase();

    return {
      id,
      username,
      fullName,
      profile,
      profileId,
      expiration,
      remainingDays,
      isOnline,
      isActive,
      balance: balNum !== null ? fmtMoney(balNum, ramCurrency) : "0",
      loanBalance,
      dailyTraffic,
      rad: id,
      ip: (lv && lv.ip) || optClean(los, ["framedipaddress"]) || optClean(ls, ["framedipaddress"]) || optClean(o, ["framedipaddress", "static_ip", "last_ip_address", "ip_address", "ip"]),
      mac: (lv && lv.mac) || optClean(o, ["mac", "mac_address", "callingstationid", "mac_auth"]),
      nas: (lv && lv.nas) || optClean(o, ["online_nas", "nas_name", "server_name"]) || optClean(los && los.nas_info, ["server_name", "name"]),
      uptime: (lv && lv.uptime) || 0,
      dn: (lv && lv.dn) || 0,
      up: (lv && lv.up) || 0,
      phone,
      address,
      initial,
      sourcePortalType: "ram_radius"
    };
  }

  async function ramFetchUsersPage(page, perPage) {
    // users/filter يعيد كل المشتركين (الفعالين والمنتهين)
    let r = await ramReq("GET", `users/filter?page=${page}&perPage=${perPage}`);
    if (!r.ok) {
      r = await ramReq("GET", `users?page=${page}&perPage=${perPage}`);
    }
    return r;
  }

  async function ramLoadSubs(silent = false) {
    const el = document.getElementById("subsList");
    if (!silent && el) {
      el.__haronLastHtml = "";
      el.innerHTML = typeof window.haronSkeletonHtml === "function"
        ? window.haronSkeletonHtml(4)
        : '<div class="card" style="text-align:center;color:var(--m-muted)">جاري جلب مشتركي Ram Radius...</div>';
    }
    const rFirst = await ramFetchUsersPage(1, 200);
    if (!rFirst.ok || !rFirst.json) {
      if (!silent && el) {
        el.__haronLastHtml = "";
        el.innerHTML = `<div class="card" style="color:#FCA5A5">تعذر جلب مشتركي Ram Radius (${rFirst.error || rFirst.status})</div>`;
      }
      return;
    }

    const firstParsed = extractList(rFirst.json);
    const out = [];
    const seen = new Set();
    const pushArr = (arr) => {
      arr.forEach((o) => {
        const sub = mapRamUser(o, null);
        if (!sub.id || !seen.has(sub.id)) {
          if (sub.id) seen.add(sub.id);
          out.push(sub);
        }
      });
    };
    pushArr(firstParsed.arr);

    const maxPages = Math.min(firstParsed.lastPage || 1, 15);
    for (let pg = 2; pg <= maxPages; pg++) {
      const rp = await ramFetchUsersPage(pg, 200);
      if (!rp.ok || !rp.json) break;
      const parsed = extractList(rp.json);
      if (!parsed.arr.length) break;
      pushArr(parsed.arr);
    }

    window.allSubs = out;

    const ex3Cnt = out.filter((s) => s.isActive && s.remainingDays >= 0 && s.remainingDays <= 3).length;
    const mEx = document.getElementById("mExpiring");
    if (mEx) mEx.textContent = String(ex3Cnt);

    if (typeof renderList === "function") renderList();
    if (typeof updateDashboardCards === "function") try { updateDashboardCards(); } catch (_) {}
  }

  async function ramOpenHistory() {
    document.getElementById("modalTitle").textContent = "سجل فواتير وتفعيلات Ram Radius";
    const b = document.getElementById("modalBody");
    b.textContent = "جاري التحميل...";
    document.getElementById("detailModal").style.display = "flex";
    const r = await ramReq("GET", "invoices?page=1&perPage=40");
    const { arr } = extractList(r.ok ? r.json : null);
    const esc = (typeof escHtml === "function") ? escHtml : (s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c])));
    if (!arr.length) {
      b.innerHTML = '<div class="card" style="text-align:center;color:var(--m-muted)">لا توجد فواتير أو تفعيلات حديثة</div>';
      return;
    }
    b.innerHTML = arr.map((o) => {
      const u = optClean(o.user, ["username"]) || optClean(o, ["username"]) || "—";
      const fn = optClean(o.user, ["firstname", "name"]) || optClean(o, ["fullname", "firstname"]) || u;
      const pr = optClean(o.profile, ["name"]) || optClean(o, ["profile_name"]) || "—";
      const amt = optNum(o, ["amount", "price", "total"]) ?? 0;
      const curr = optClean(o, ["currency"]) || ramCurrency;
      const paid = Number(optNum(o, ["paid"]) ?? 1);
      const badge = paid === 0
        ? '<span style="color:#F59E0B;font-size:11px;font-weight:700">غير واصل</span>'
        : '<span style="color:var(--m-green);font-size:11px;font-weight:700">واصل</span>';
      const dt = optClean(o, ["created_at", "paid_on", "due_date"]);
      const exp = optClean(o, ["next_due_date", "new_expire_date", "expire_date"]);
      return `<div class="card" style="margin-bottom:8px;padding:11px 13px">
        <div style="display:flex;justify-content:space-between;gap:8px;align-items:center">
          <b>${esc(fn)} <small dir="ltr" style="color:var(--m-muted)">(${esc(u)})</small></b>
          <span style="color:var(--m-green);font-weight:800" dir="ltr">${esc(fmtMoney(amt, curr))}</span>
        </div>
        <div style="display:flex;justify-content:space-between;gap:8px;font-size:12px;color:var(--m-muted);margin-top:4px">
          <span>${esc(pr)}${exp ? " · حتى " + esc(exp) : ""}</span>
          ${badge}
        </div>
        ${dt ? `<div style="font-size:11px;color:var(--m-muted);margin-top:3px" dir="ltr">${esc(dt)}</div>` : ""}
      </div>`;
    }).join("");
  }

  async function ramSasCompatReq(method, ep, body) {
    const m = String(method || "GET").toUpperCase();
    const path = String(ep || "").replace(/^\/+/, "");
    const okWrap = (data, msg) => ({ ok: true, status: 200, json: { status: 200, message: msg || "ok", data } });
    const errWrap = (r, fb) => ({ ok: false, status: r.status || 400, json: { status: r.status || 400, message: r.error || fb } });

    // 1) overview + user-traffic (لجلب radius_password والـ MAC والـ IP الحقيقي)
    let mId = path.match(/^user\/overview\/(\d+)/);
    if (mId) {
      const uid = Number(mId[1]);
      const [r, tr] = await Promise.all([
        ramReq("GET", "user/show/" + uid),
        ramReq("GET", "user-traffic/" + uid)
      ]);
      let sessStart = "";
      if (tr.ok && tr.json && tr.json.data && Array.isArray(tr.json.data.sessions) && tr.json.data.sessions.length) {
        const s0 = tr.json.data.sessions[0];
        sessStart = optClean(s0, ["start_time"]);
        const hit = (window.allSubs || []).find((x) => Number(x.id) === uid);
        if (hit) {
          const mc = optClean(s0, ["mac_address"]);
          const ip = optClean(s0, ["ip_address"]);
          const ns = optClean(s0, ["nas_name"]);
          const up = Number(optNum(s0, ["session_time"]) || 0);
          if (mc) hit.mac = mc;
          if (ip) hit.ip = ip;
          if (ns) hit.nas = ns;
          if (up > 0) hit.uptime = up;
          hit.isOnline = true;
        }
      }
      if (!r.ok) return errWrap(r, "تعذر جلب تفاصيل المشترك");
      const d = (r.json && r.json.data) || r.json || {};
      const rawP = optClean(d, ["password"]);
      const cleanPass = optClean(d, ["radius_password", "clear_password", "pass"])
        || ((rawP.startsWith("$2y$") || rawP.startsWith("$2a$") || rawP.length >= 50) ? "—" : (rawP || "—"));
      return okWrap({
        password: cleanPass,
        created_at: optClean(d, ["created_at", "created"]) || "—",
        created_by: optClean(d.owner, ["username", "name"]) || optClean(d.created_by_admin, ["username", "name"]) || optClean(d, ["created_by"]) || "—",
        phone: optClean(d, ["phone", "mobile", "phone_number"]) || "—",
        address: optClean(d, ["address", "city", "notes", "location"]) || "—",
        last_online: sessStart || optClean(d.last_session, ["acctupdatetime"]) || optClean(d, ["last_online", "last_seen", "updated_at"]) || "—"
      });
    }

    // 2) activationData
    mId = path.match(/^user\/activationData\/(\d+)/);
    if (mId) {
      const uid = Number(mId[1]);
      const cached = (window.allSubs || []).find((x) => Number(x.id) === uid) || {};
      const [rShow, uInfo] = await Promise.all([ramReq("GET", "user/show/" + uid), ramFetchAuthUser().catch(() => null)]);
      const d = (rShow.ok && rShow.json && rShow.json.data) ? rShow.json.data : {};
      const pObj = d.profile || d.last_profile || null;
      const pid = Number(optNum(d, ["profile_id"]) ?? optNum(pObj, ["id"]) ?? cached.profileId ?? 0);
      const pname = optClean(pObj, ["name"]) || optClean(d, ["profile_name"]) || cached.profile || `Profile #${pid}`;
      const exp = optClean(d, ["formated_expire_date", "expire_date", "expiration"]) || cached.expiration || "—";
      const rPr = await ramReq("POST", "user/renew-price/" + uid, { profile_id: pid, renew_type: 0, balance_type: 0, count: 1 });
      let price = optNum(pObj, ["price"]) ?? ramProfilePrices[pid] ?? 0;
      let duration = ramProfileDurations[pid] || fmtDurationUnit(optNum(pObj, ["expiration_amount"]) || 30, optNum(pObj, ["expiration_unit"]) ?? 1);
      if (rPr.ok && rPr.json && rPr.json.data) {
        const pd = rPr.json.data;
        const pn = optNum(pd, ["price", "total_price", "amount"]);
        if (pn !== null) price = pn;
        const days = optNum(pd, ["total_days", "days"]);
        if (days && days > 0) duration = `${days} يوم`;
        else {
          const ne = optClean(pd, ["new_expire_date"]);
          if (ne) duration = `حتى ${ne}`;
        }
        const c = optClean(pd, ["currency"]);
        if (c) ramCurrency = c;
      }
      const mgrBal = extractBalance(uInfo);
      return okWrap({
        username: optClean(d, ["username"]) || cached.username || "",
        profile_name: pname,
        profile_id: pid,
        manager_balance: mgrBal !== null ? fmtMoney(mgrBal, ramCurrency) : ramBalanceText,
        user_expiration: exp,
        unit_price: fmtMoney(price, ramCurrency),
        user_price: price,
        profile_duration: duration,
        reward_points_balance: 0,
        reward_points: 0
      });
    }

    // 3) extensionData & allowedExtensions
    mId = path.match(/^user\/extensionData\/(\d+)/);
    if (mId) {
      const uid = Number(mId[1]);
      const cached = (window.allSubs || []).find((x) => Number(x.id) === uid) || {};
      return okWrap({
        username: cached.username || "",
        profile_name: cached.profile || "",
        expiration: cached.expiration || "—",
        balance: ramBalanceText,
        reward_points_balance: 0
      });
    }
    if (path.startsWith("allowedExtensions/")) {
      return okWrap([{ id: 1, name: "تمديد مؤقت (Ram Radius)" }]);
    }

    // 4) profiles list
    if (path.startsWith("list/profile")) {
      const r1 = await ramReq("GET", "profiles?page=1&perPage=1000");
      const out = [];
      const absorb = (arr) => {
        arr.forEach((p) => {
          const pid = Number(optNum(p, ["id"]) || 0);
          const name = optClean(p, ["name", "title"]);
          if (pid > 0 && name) {
            out.push({ id: pid, name });
            ramProfileNames[pid] = name;
            const pr = optNum(p, ["price", "unit_price", "reseller_price"]);
            if (pr !== null) ramProfilePrices[pid] = pr;
            const ea = optNum(p, ["expiration_amount"]);
            const eu = optNum(p, ["expiration_unit"]);
            if (ea && ea > 0) ramProfileDurations[pid] = fmtDurationUnit(ea, eu ?? 1);
          }
        });
      };
      if (r1.ok && r1.json) absorb(extractList(r1.json).arr);
      if (!out.length) {
        const r2 = await ramReq("GET", "users/filter-data");
        if (r2.ok && r2.json && r2.json.data) {
          if (Array.isArray(r2.json.data.profiles)) absorb(r2.json.data.profiles);
          if (Array.isArray(r2.json.data.nas) && r2.json.data.nas.length) {
            ramDefaultNasId = Number(r2.json.data.nas[0].id || 0);
          }
        }
      }
      return okWrap(out);
    }

    // 5) activate / renew
    if (path === "user/activate" && m === "POST") {
      const uid = Number((body && body.user_id) || 0);
      const cached = (window.allSubs || []).find((x) => Number(x.id) === uid) || {};
      const units = Math.max(1, Number((body && body.activation_units) || 1));
      const payload = {
        renew_type: 0,
        balance_type: 0,
        count: units,
        units,
        price: Number((body && body.user_price) || 0),
        paid: 1
      };
      if (cached.profileId > 0) payload.profile_id = cached.profileId;
      const r = await ramReq("POST", "user/renew/" + uid, payload);
      return r.ok ? okWrap(r.json && r.json.data, "تم تفعيل اشتراك المشترك بنجاح") : errWrap(r, "فشل التفعيل");
    }

    // 6) extend
    if (path === "user/extend" && m === "POST") {
      const uid = Number((body && body.user_id) || 0);
      const r = await ramReq("POST", "user/extend/" + uid, { days: 1, notes: "" });
      return r.ok ? okWrap(r.json && r.json.data, "تم تمديد الاشتراك بنجاح") : errWrap(r, "فشل التمديد");
    }

    // 7) changeProfile
    if (path === "user/changeProfile" && m === "POST") {
      const uid = Number((body && body.user_id) || 0);
      const pid = Number((body && body.profile_id) || 0);
      let r = await ramReq("POST", "user/renew/" + uid, { profile_id: pid, renew_type: 4, balance_type: 0 });
      if (!r.ok) r = await ramReq("PUT", "users/" + uid, { profile_id: pid });
      return r.ok ? okWrap(r.json && r.json.data, "تم تغيير الباقة بنجاح") : errWrap(r, "فشل تغيير الباقة");
    }

    // 8) disconnect / kick
    mId = path.match(/^user\/disconnect\/acctid\/(\d+)/);
    if (mId) {
      const r = await ramReq("POST", "user/kick/" + mId[1], {});
      return r.ok ? okWrap({}, "تم فصل اتصال المشترك بنجاح") : errWrap(r, "فشل فصل الاتصال");
    }

    // 9) resetMac
    mId = path.match(/^user\/resetMac\/(\d+)/);
    if (mId) {
      const uid = mId[1];
      const rl = await ramReq("GET", "user/show-macs/" + uid);
      let delAny = false;
      if (rl.ok && rl.json) {
        const { arr } = extractList(rl.json);
        for (const item of arr) {
          const mid = optClean(item, ["id", "mac_id"]);
          if (mid) {
            const rd = await ramReq("DELETE", "user/delete-mac/" + mid);
            if (rd.ok) delAny = true;
          }
        }
      }
      if (delAny) return okWrap({}, "تم تصفير MAC للمشترك بنجاح");
      const ru = await ramReq("PUT", "users/" + uid, { mac_auth: "" });
      return ru.ok ? okWrap({}, "تم مسح عنوان MAC بنجاح") : errWrap(ru, "تعذر تصفير MAC");
    }

    // 10) CRUD user (GET / PUT / DELETE / POST)
    mId = path.match(/^user\/(\d+)$/);
    if (mId) {
      const uid = mId[1];
      if (m === "GET") {
        const r = await ramReq("GET", "user/show/" + uid);
        return r.ok ? okWrap((r.json && r.json.data) || r.json || {}) : errWrap(r, "تعذر جلب المستخدم");
      }
      if (m === "PUT") {
        const p = Object.assign({}, body || {});
        if (typeof p.password === "string" && (p.password.startsWith("$2y$") || p.password.startsWith("$2a$") || p.password.length >= 50)) {
          delete p.password;
          delete p.confirm_password;
          delete p.password_confirmation;
        } else if (p.password) {
          p.radius_password = p.password;
          p.password_confirmation = p.password;
        }
        delete p.owner; delete p.profile; delete p.last_profile;
        const r = await ramReq("PUT", "users/" + uid, p);
        return r.ok ? okWrap(r.json && r.json.data, "تم التحديث بنجاح") : errWrap(r, "فشل التحديث");
      }
      if (m === "DELETE") {
        const r = await ramReq("DELETE", "users/" + uid);
        return r.ok ? okWrap({}, "تم حذف المشترك بنجاح") : errWrap(r, "فشل الحذف");
      }
    }
    if (path === "user" && m === "POST") {
      if (ramDefaultNasId <= 0) {
        const nd = await ramReq("GET", "users/data");
        if (nd.ok && nd.json && nd.json.data && Array.isArray(nd.json.data.nas) && nd.json.data.nas.length) {
          ramDefaultNasId = Number(nd.json.data.nas[0].id || 0);
        }
      }
      const p = Object.assign({}, body || {});
      if (p.password) {
        p.radius_password = p.password;
        if (!p.password_confirmation) p.password_confirmation = p.password;
      }
      if (ramDefaultNasId > 0 && !p.nas_id) p.nas_id = ramDefaultNasId;
      const r = await ramReq("POST", "users", p);
      return r.ok ? okWrap(r.json && r.json.data, "تم إنشاء المشترك بنجاح") : errWrap(r, "فشل إنشاء المشترك");
    }

    return { ok: false, status: 404, json: null, error: "المسار غير مدعوم في وضع Ram Radius" };
  }

  if (typeof window.sasReq === "function" && !window.sasReq.__ramWrapped) {
    const _origSasReq = window.sasReq;
    const wrapped = async function (method, ep, body) {
      if (isRamRadiusMode()) return ramSasCompatReq(method, ep, body);
      return _origSasReq.apply(this, arguments);
    };
    wrapped.__ramWrapped = true;
    window.sasReq = wrapped;
  }

  window.RAM_DEFAULT_ORIGIN = RAM_DEFAULT_ORIGIN;
  window.isRamRadiusUrl = isRamRadiusUrl;
  window.isRamRadiusMode = isRamRadiusMode;
  window.normalizeRamOrigin = normalizeRamOrigin;
  window.ramReq = ramReq;
  window.ramLogin = ramLogin;
  window.ramLoadMetrics = ramLoadMetrics;
  window.ramFetchOnlineMap = ramFetchOnlineMap;
  window.ramLoadSubs = ramLoadSubs;
  window.ramOpenHistory = ramOpenHistory;
  window.updateRamBrandChrome = updateRamBrandChrome;

  if (isRamRadiusMode()) setTimeout(updateRamBrandChrome, 140);
})();
