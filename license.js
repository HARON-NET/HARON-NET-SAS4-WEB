const LIC_PUB_SPKI = "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEj0Zt28sYb358Lynxh7NpQkFuleJ7AqVQMyeQfESv2yKk7NpxBqjem/W20f/3Us1Og1P0t1i2+26J6L8i3q/uVA==";
const LIC_VENDOR_WA = "9647750149398";
const LIC_TRIAL_DAYS = 7;
const LIC_DAY_MS = 86400000;
const SYNC_INTERVAL_MS = 30 * 60000;
const OFFLINE_GRACE_MS = 7 * LIC_DAY_MS;
const DEFAULT_LIC_WORKER = "https://flat-flower-e68bsas4-proxy.haronmardin.workers.dev";
const CLOUD_LIC_WORKER = "https://haron-sas4-lic.haronmardin.workers.dev";
const WAYL_PAY_WORKER = "https://haron-wayl-pay.haronmardin.workers.dev";
const GOOGLE_WEB_CLIENT_ID = "309800566841-s1jrak5hk24mt61b110b26s6s01sd6mm.apps.googleusercontent.com";
const CLOUD_PUB_SPKI_V3 = "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEJHjjhRct46Z690D98G9oRILwLZg+AIe788eUeyqymiZW6G3yYOR8C036o53fPT/gA1JZ/Q/H1eItrbt8QcQ7iw==";
const INCLUDED_DEVICES = 5;
const EXTRA_DEVICE_IQD = 10000;

let _lastHaptic = 0;
function haptic(pattern = 22) {
  const now = Date.now();
  if (now - _lastHaptic < 45) return;
  _lastHaptic = now;
  try {
    if (navigator.vibrate) { navigator.vibrate(pattern); return; }
    const lbl = document.getElementById("iosHapticLbl");
    if (lbl) lbl.click();
  } catch (_) {}
}

function isStandaloneApp() {
  return window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
}

function getWebDeviceLabel() {
  const ua = navigator.userAgent || "";
  if (/iPhone/i.test(ua)) return isStandaloneApp() ? "iPhone App (PWA)" : "iPhone Web";
  if (/iPad/i.test(ua)) return "iPad Web";
  if (/Android/i.test(ua)) return isStandaloneApp() ? "Android Web App" : "Android Browser";
  if (/Macintosh|Mac OS/i.test(ua)) return "Mac Browser";
  if (/Windows/i.test(ua)) return "Windows Browser";
  return "Web Browser";
}

async function computeUniqueDeviceCode() {
  let gpu = "";
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl") || c.getContext("experimental-webgl");
    if (gl) {
      const dbg = gl.getExtension("WEBGL_debug_renderer_info");
      if (dbg) gpu = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || "";
    }
  } catch (_) {}
  const sw = Math.max(screen.width || 0, screen.height || 0);
  const sh = Math.min(screen.width || 0, screen.height || 0);
  const dpr = window.devicePixelRatio || 1;
  const cores = navigator.hardwareConcurrency || 0;
  const tz = (Intl.DateTimeFormat().resolvedOptions().timeZone) || "";
  const rnd = new Uint8Array(16);
  crypto.getRandomValues(rnd);
  const rndHex = Array.from(rnd).map(b => b.toString(16).padStart(2, "0")).join("");
  const raw = [gpu, sw + "x" + sh, dpr, cores, tz, rndHex, Date.now()].join("|");
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  const hex = Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("").toUpperCase();
  return hex.slice(0, 4) + "-" + hex.slice(4, 8) + "-" + hex.slice(8, 12);
}

const LicVault = {
  dbName: "HARON_SAS4_VAULT",
  storeName: "kv",
  cacheName: "HARON_SAS4_CACHE_V1",
  _idbOp(mode, fn) {
    return new Promise(resolve => {
      let done = false;
      const finish = v => { if (!done) { done = true; resolve(v); } };
      setTimeout(() => finish(""), 1200);
      try {
        const req = indexedDB.open(this.dbName, 1);
        req.onupgradeneeded = () => {
          if (!req.result.objectStoreNames.contains(this.storeName)) {
            req.result.createObjectStore(this.storeName);
          }
        };
        req.onsuccess = () => {
          try {
            const tx = req.result.transaction(this.storeName, mode);
            fn(tx.objectStore(this.storeName), finish);
          } catch (_) { finish(""); }
        };
        req.onerror = () => finish("");
      } catch (_) { finish(""); }
    });
  },
  _getCookie(k) {
    const m = document.cookie.match(new RegExp("(?:^|; )" + k + "=([^;]*)"));
    return m ? decodeURIComponent(m[1]) : "";
  },
  _setCookie(k, v) {
    try {
      document.cookie = `${k}=${encodeURIComponent(v)}; max-age=315360000; path=/; SameSite=Lax`;
    } catch (_) {}
  },
  async _getCache(k) {
    try {
      const cache = await caches.open(this.cacheName);
      const res = await cache.match("/__vault/" + k);
      return res ? await res.text() : "";
    } catch (_) { return ""; }
  },
  async _setCache(k, v) {
    try {
      const cache = await caches.open(this.cacheName);
      await cache.put("/__vault/" + k, new Response(String(v)));
    } catch (_) {}
  },
  async get(k) {
    let ls = "";
    try { ls = localStorage.getItem(k) || ""; } catch (_) {}
    if (ls) return ls;
    const ck = this._getCookie(k) || "";
    const idb = await this._idbOp("readonly", (st, res) => {
      const r = st.get(k);
      r.onsuccess = () => res(r.result || "");
      r.onerror = () => res("");
    });
    const cs = await this._getCache(k);
    const val = ls || idb || cs || ck || "";
    if (val) await this.set(k, val);
    return val;
  },
  async set(k, v) {
    const str = String(v ?? "");
    try { localStorage.setItem(k, str); } catch (_) {}
    this._setCookie(k, str);
    await this._idbOp("readwrite", (st, res) => {
      const r = st.put(str, k);
      r.onsuccess = () => res(true);
      r.onerror = () => res(false);
    });
    await this._setCache(k, str);
  },
  async remove(k) {
    try { localStorage.removeItem(k); } catch (_) {}
    try { document.cookie = `${k}=; max-age=0; path=/; SameSite=Lax`; } catch (_) {}
    await this._idbOp("readwrite", (st, res) => {
      const r = st.delete(k);
      r.onsuccess = () => res(true);
      r.onerror = () => res(false);
    });
    try {
      const cache = await caches.open(this.cacheName);
      await cache.delete("/__vault/" + k);
    } catch (_) {}
  }
};

const Sas4License = (() => {
  const appTag = "sas4";
  const hwKey = "lic_ios_device_id_v3";
  const clockKey = "lic_clock_state_v3";
  const legacyLicKey = "lic_saved_key_v3";
  const cloudTokKey = "lic_cloud_token_v2";
  const cloudPhoneKey = "lic_cloud_phone_v2";
  const cloudNameKey = "lic_cloud_name_v2";
  const cloudKeyStore = "lic_cloud_key_v2";
  const cloudMetaKey = "lic_cloud_meta_v2";
  const cloudSyncTsKey = "lic_cloud_sync_ts_v2";
  const pendingOrderKey = "lic_wayl_pending_v2";
  const te = new TextEncoder();

  function normalizePhone(raw) {
    let s = "";
    for (const ch of String(raw || "")) {
      const c = ch.charCodeAt(0);
      if (c >= 0x0660 && c <= 0x0669) s += String(c - 0x0660);
      else if (c >= 0x06F0 && c <= 0x06F9) s += String(c - 0x06F0);
      else if (c >= 48 && c <= 57) s += ch;
    }
    if (s.startsWith("00964")) s = "0" + s.slice(5);
    else if (s.startsWith("964") && s.length >= 12) s = "0" + s.slice(3);
    else if (s.startsWith("7") && s.length === 10) s = "0" + s;
    return s;
  }

  function isValidIraqiPhone(raw) {
    const p = normalizePhone(raw);
    if (!/^07[3-9]\d{8}$/.test(p)) return false;
    const dummy = new Set(['07701234567','07801234567','07501234567','07712345678','07812345678','07700000000','07800000000','07500000000']);
    if (dummy.has(p) || /(\d)\1{6,}/.test(p)) return false;
    return true;
  }

  function normalizeEmail(raw) {
    const s = String(raw || "").trim().toLowerCase();
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s) ? s : "";
  }

  function normalizeAccountId(raw) {
    return normalizePhone(raw);
  }

  function normalizeKey(raw) {
    let s = "";
    for (const ch of String(raw || "").trim()) {
      const c = ch.charCodeAt(0);
      let outCh = ch.toUpperCase();
      if (c >= 0x0660 && c <= 0x0669) outCh = String(c - 0x0660);
      else if (c >= 0x06F0 && c <= 0x06F9) outCh = String(c - 0x06F0);
      if ((outCh >= "A" && outCh <= "Z") || (outCh >= "0" && outCh <= "9") || outCh === "-") s += outCh;
    }
    return s;
  }

  function basePriceIqd(months) {
    if (months === 3) return 14000;
    if (months === 6) return 27000;
    if (months === 12) return 50000;
    return 5000;
  }

  function calculatePriceIqd(months, devices) {
    const d = Math.max(1, Math.min(10, Number(devices || 1)));
    return basePriceIqd(Number(months || 1)) + Math.max(0, d - 5) * EXTRA_DEVICE_IQD;
  }

  function bufToHex(buf) {
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
  }

  function bytesToB64Url(bytes) {
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function b64UrlToBytes(input) {
    let b64 = String(input || "").replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4) b64 += "=";
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function hmacHex(secret, data) {
    const key = await crypto.subtle.importKey("raw", te.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const sig = await crypto.subtle.sign("HMAC", key, te.encode(data));
    return bufToHex(sig);
  }

  async function deviceCode() {
    let code = await LicVault.get(hwKey);
    if (!code) {
      code = await computeUniqueDeviceCode();
      await LicVault.set(hwKey, code);
    }
    return code;
  }

  let _lastAllowedFast = false;

  async function clearCloudTokenEverywhere() {
    _lastAllowedFast = false;
    await LicVault.remove(cloudTokKey);
    try {
      localStorage.removeItem("lic_cloud_token");
      localStorage.removeItem("cloud_token");
      localStorage.removeItem("sas4_cloud_token");
    } catch (_) {}
  }

  function lockAppForLicense(reasonMsg = "") {
    _lastAllowedFast = false;
    try {
      if (typeof window !== "undefined") {
        if (typeof window.__haronStopLiveLoop === "function") window.__haronStopLiveLoop();
        document.documentElement.classList.remove("haron-auth-ok", "haron-has-session");
        if (reasonMsg && typeof setLicFeedback === "function") setLicFeedback(reasonMsg, "#FCA5A5");
        if (window.HaronAppGate && typeof window.HaronAppGate.refresh === "function") {
          window.HaronAppGate.refresh();
        } else if (typeof openLicenseModal === "function") {
          openLicenseModal(false);
        }
      }
    } catch (_) {}
  }

  async function monotonicClock(dev, minNowMs = 0) {
    const now = Date.now();
    let start = Infinity, last = 0;
    const raw = await LicVault.get(clockKey);
    if (raw) {
      const parts = raw.trim().split(":");
      if (parts.length === 3) {
        const st = Number(parts[0]), ls = Number(parts[1]);
        const exp = await hmacHex(dev, `${appTag}|${dev}|${st}|${ls}`);
        if (exp === parts[2] && Number.isFinite(st) && Number.isFinite(ls)) {
          start = Math.min(start, st);
          last = Math.max(last, ls);
        }
      }
    }
    if (!Number.isFinite(start)) start = now;
    const floorMs = (Number.isFinite(minNowMs) && minNowMs > 1700000000000) ? minNowMs : 0;
    const eff = Math.max(now, last, floorMs);
    const sig = await hmacHex(dev, `${appTag}|${dev}|${start}|${eff}`);
    await LicVault.set(clockKey, `${start}:${eff}:${sig}`);
    return { start, now: eff };
  }

  async function syncServerClock(dev, resp, httpRes) {
    try {
      let srvMs = Number((resp && (resp.serverNow || resp.serverTime || resp.now)) || 0);
      if (!srvMs && httpRes && httpRes.headers && typeof httpRes.headers.get === "function") {
        const hdrDate = httpRes.headers.get("Date");
        if (hdrDate) {
          const parsedDate = Date.parse(hdrDate);
          if (Number.isFinite(parsedDate)) srvMs = parsedDate;
        }
      }
      if (Number.isFinite(srvMs) && srvMs > 1700000000000) {
        await monotonicClock(dev, srvMs);
      }
    } catch (_) {}
  }

  async function validateTokenNotExpired(parsed, dev, fallbackPhone = "", fallbackName = "") {
    if (!parsed || !parsed.expiry) {
      return { ok: false, code: "BAD_TOKEN", message: "تعذر التحقق من تاريخ انتهاء الاشتراك" };
    }
    const { now } = await monotonicClock(dev);
    const left = daysBetween(now, parsed.expiry);
    if (left < 0) {
      await clearCloudTokenEverywhere();
      const ph = parsed.phone || fallbackPhone || "";
      const nm = parsed.name || fallbackName || "";
      const hint = parsed.isTrial ? "trial_expired" : "paid_expired";
      if (ph) lockDeviceIdentity(ph, nm, hint, parsed.expiry);
      const msg = parsed.isTrial
        ? `انتهت الفترة التجريبية بتاريخ ${parsed.expiry} — فعّل اشتراكك للمتابعة`
        : `انتهى اشتراكك بتاريخ ${parsed.expiry} — جدّد اشتراكك للمتابعة`;
      lockAppForLicense(msg);
      return { ok: false, code: parsed.isTrial ? "TRIAL_EXPIRED" : "EXPIRED", message: msg };
    }
    return { ok: true, daysLeft: left };
  }

  function daysBetween(nowMs, ymd) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || ""));
    if (!m) return -999;
    const exp = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 0, 0, 0, 0);
    const dNow = new Date(nowMs);
    const today = new Date(dNow.getFullYear(), dNow.getMonth(), dNow.getDate(), 0, 0, 0, 0);
    return Math.round((exp.getTime() - today.getTime()) / LIC_DAY_MS);
  }

  let _cloudPubKeyV3 = null;
  async function getCloudPubKeyV3() {
    if (_cloudPubKeyV3) return _cloudPubKeyV3;
    const bin = atob(CLOUD_PUB_SPKI_V3);
    const spki = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) spki[i] = bin.charCodeAt(i);
    _cloudPubKeyV3 = await crypto.subtle.importKey("spki", spki, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    return _cloudPubKeyV3;
  }

  async function verifyCloudToken(rawToken, dev) {
    if (!rawToken) return null;
    try {
      const clean = String(rawToken).trim();
      if (!clean.startsWith("v3.")) return null;
      const parts = clean.split(".");
      if (parts.length !== 3) return null;
      const payloadB64 = parts[1];
      const sigBytes = b64UrlToBytes(parts[2]);
      if (sigBytes.length !== 64) return null;
      const pubKey = await getCloudPubKeyV3();
      const valid = await crypto.subtle.verify(
        { name: "ECDSA", hash: "SHA-256" },
        pubKey,
        sigBytes,
        te.encode(payloadB64)
      );
      if (!valid) return null;
      const o = JSON.parse(new TextDecoder().decode(b64UrlToBytes(payloadB64)));
      if (Number(o.v) !== 3) return null;
      if (o.app !== appTag) return null;
      if (String(o.deviceId || "").toLowerCase() !== String(dev || "").toLowerCase()) return null;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(o.expiry || ""))) return null;
      return o;
    } catch (_) {
      return null;
    }
  }

  function derToP1363(der) {
    let off = 2;
    if (der[off++] !== 0x02) throw new Error("bad der");
    const rLen = der[off++];
    let r = der.slice(off, off + rLen); off += rLen;
    if (der[off++] !== 0x02) throw new Error("bad der");
    const sLen = der[off++];
    let s = der.slice(off, off + sLen);
    if (r.length > 32) r = r.slice(r.length - 32);
    if (s.length > 32) s = s.slice(s.length - 32);
    const out = new Uint8Array(64);
    out.set(r, 32 - r.length);
    out.set(s, 64 - s.length);
    return out;
  }

  async function verifyLegacyV1(raw, dev) {
    try {
      const cleaned = String(raw || "").replace(/\s+/g, "");
      const parts = cleaned.split(".");
      if (parts.length !== 2) return { ok: false, err: "صيغة المفتاح غير صالحة" };
      const payloadBytes = b64UrlToBytes(parts[0]);
      const sigP1363 = derToP1363(b64UrlToBytes(parts[1]));
      const spkiBin = atob(LIC_PUB_SPKI);
      const spki = new Uint8Array(spkiBin.length);
      for (let i = 0; i < spkiBin.length; i++) spki[i] = spkiBin.charCodeAt(i);
      const pubKey = await crypto.subtle.importKey("spki", spki, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
      const valid = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pubKey, sigP1363, payloadBytes);
      if (!valid) return { ok: false, err: "التوقيع غير صالح" };
      const obj = JSON.parse(new TextDecoder().decode(payloadBytes));
      if (Number(obj.v) !== 1) return { ok: false, err: "إصدار مفتاح غير مدعوم" };
      if (String(obj.d || "").toLowerCase() !== String(dev || "").toLowerCase()) {
        return { ok: false, err: "هذا المفتاح مخصص لجهاز آخر" };
      }
      return { ok: true, payload: obj };
    } catch (_) {
      return { ok: false, err: "تعذر التحقق من المفتاح" };
    }
  }

  async function getSavedCloudInfo() {
    const phone = await LicVault.get(cloudPhoneKey);
    const name = await LicVault.get(cloudNameKey);
    const key = await LicVault.get(cloudKeyStore);
    let meta = {};
    try { meta = JSON.parse((await LicVault.get(cloudMetaKey)) || "{}"); } catch (_) {}
    return { phone, name, key, meta };
  }

  async function saveCloudState(token, phone, name, key, activeDevices, maxDevices, extra = {}) {
    if (token) { await LicVault.set(cloudTokKey, token); try { localStorage.setItem("lic_cloud_token", token); } catch (_) {} }
    if (phone) await LicVault.set(cloudPhoneKey, phone);
    if (name) await LicVault.set(cloudNameKey, name);
    if (key !== undefined && key !== null) await LicVault.set(cloudKeyStore, key);
    let prev = {};
    try { prev = JSON.parse((await LicVault.get(cloudMetaKey)) || "{}"); } catch (_) {}
    const email = (extra && extra.email !== undefined) ? extra.email : (prev.email || (normalizeEmail(phone) || ""));
    const picture = (extra && extra.picture !== undefined) ? extra.picture : (prev.picture || "");
    await LicVault.set(cloudMetaKey, JSON.stringify({
      activeDevices: Number(activeDevices || 1),
      maxDevices: Number(maxDevices || 5),
      email,
      picture,
      updatedAt: Date.now()
    }));
    await LicVault.set(cloudSyncTsKey, String(Date.now()));
  }

  async function signOutCloud() {
    await clearCloudTokenEverywhere();
    await LicVault.remove(cloudPhoneKey);
    await LicVault.remove(cloudNameKey);
    await LicVault.remove(cloudKeyStore);
    await LicVault.remove(cloudMetaKey);
    await LicVault.remove(cloudSyncTsKey);
    try { localStorage.removeItem(boundPortalKey); } catch (_) {}
  }

  async function status() {
    const dev = await deviceCode();
    const { start, now } = await monotonicClock(dev);
    const info = await getSavedCloudInfo();

    // 1) التحقق من الاشتراك السحابي أولاً
    const rawCloudTok = await LicVault.get(cloudTokKey);
    if (rawCloudTok) {
      const cp = await verifyCloudToken(rawCloudTok, dev);
      if (cp) {
        const isTrial = !!cp.isTrial;
        const phone = cp.phone || info.phone || "";
        const name = cp.name || info.name || phone || "مستخدم سحابي";
        const exp = cp.expiry;
        const left = daysBetween(now, exp);
        const maxDev = Math.max(5, Number(cp.maxDevices || info.meta.maxDevices || 5));
        const actDev = Number(info.meta.activeDevices || 1);
        const lastSyncTs = Number((await LicVault.get(cloudSyncTsKey)) || 0);
        const offlineExpired = (left >= 0 && lastSyncTs > 0 && (now - lastSyncTs) > OFFLINE_GRACE_MS);
        const allowed = (left >= 0) && !offlineExpired;
        const state = offlineExpired ? "offline_expired" : (allowed ? (isTrial ? "trial" : "licensed") : "expired");
        _lastAllowedFast = allowed;
        if (!allowed && left < 0) {
          try {
            localStorage.removeItem("lic_cloud_token");
            localStorage.removeItem("cloud_token");
            localStorage.removeItem("sas4_cloud_token");
          } catch (_) {}
        }
        const dayHint = left === 0 ? "ينتهي اليوم" : `متبقي ${left} يوم`;
        const summary = offlineExpired
          ? `مطلوب الاتصال بالإنترنت لتجديد التحقق من الاشتراك (${phone})`
          : (allowed
            ? (isTrial
                ? `تجربة سحابية باسم ${name} (${phone}) حتى ${exp} • ${dayHint}`
                : `اشتراك سحابي مفعّل باسم ${name} (${phone}) حتى ${exp} • ${dayHint} • الأجهزة ${actDev}/${maxDev}`)
            : (isTrial
                ? `انتهت التجربة السحابية (${phone}) بتاريخ ${exp}`
                : `انتهى الاشتراك السحابي (${phone}) بتاريخ ${exp}`));
        const email = cp.email || (info.meta && info.meta.email) || normalizeEmail(phone) || "";
        const picture = (info.meta && info.meta.picture) || "";
        return {
          state, allowed, licensed: !isTrial && allowed, cloud: true, isTrial,
          phone, email, picture, authProvider: email ? "google" : "phone",
          name, key: info.key, expiry: exp, daysLeft: Math.max(0, left),
          maxDevices: maxDev, activeDevices: actDev, device: dev, summary
        };
      }
    }

    // 2) التوافق مع المفاتيح القديمة V1
    const legacySaved = await LicVault.get(legacyLicKey);
    if (legacySaved) {
      const res = await verifyLegacyV1(legacySaved, dev);
      if (res.ok) {
        const exp = res.payload.e;
        const left = daysBetween(now, exp);
        const name = res.payload.n || "HARON NET SAS4";
        const allowed = left >= 0;
        _lastAllowedFast = allowed;
        return {
          state: allowed ? "licensed" : "expired",
          allowed, licensed: allowed, cloud: false, isTrial: false,
          phone: info.phone, name, key: "", expiry: exp, daysLeft: Math.max(0, left),
          maxDevices: 1, activeDevices: 1, device: dev,
          summary: allowed
            ? `مفعّل باسم ${name} حتى ${exp} • ${left === 0 ? "ينتهي اليوم" : `متبقي ${left} يوم`}`
            : `انتهى الاشتراك بتاريخ ${exp}`
        };
      }
    }

    // 3) إغلاق التخطّي المحلي: يجب تفعيل تجربة 30 يوم أو تسجيل الدخول بالمفتاح / الكود التجريبي
    _lastAllowedFast = false;
    const lockedId = getLockedIdentity();
    const hintState = lockedId.stateHint || "";
    const isLockedExpired = lockedId.locked && ["paid_expired", "trial_expired", "suspended"].includes(hintState);
    return {
      state: isLockedExpired ? (hintState === "suspended" ? "suspended" : "expired") : "unregistered",
      allowed: false, licensed: false, cloud: false, isTrial: hintState === "trial_expired",
      phone: info.phone || lockedId.phone || "",
      name: info.name || lockedId.name || "",
      key: info.key, expiry: lockedId.expiryHint || "", daysLeft: 0,
      maxDevices: 1, activeDevices: 1, device: dev,
      summary: isLockedExpired
        ? (hintState === "suspended"
            ? "تم إيقاف هذا الاشتراك من قِبل الإدارة — تواصل عبر واتساب للاستفسار"
            : `انتهى اشتراكك${lockedId.expiryHint ? " بتاريخ " + lockedId.expiryHint : ""} — جدّد للمتابعة`)
        : "فعّل تجربتك المجانية (30 يوماً) عبر واتساب أو سجّل الدخول للتطبيق"
    };
  }

  async function executeCloudVerify(endpoint, rawPhone, rawKey, forceReplace = false) {
    const dev = await deviceCode();
    const phone = normalizeAccountId(rawPhone);
    const key = normalizeKey(rawKey);
    const isTrialCodeOnly = endpoint === "/api/activate" && /^TR(?:IAL)?[-_]?[A-Z0-9]{4,}/i.test(String(rawKey || "").trim());
    if (!isTrialCodeOnly && !isValidIraqiPhone(phone)) return { ok: false, code: "BAD_PHONE", message: "أدخل رقم موبايل عراقي حقيقي وصحيح (مثال: 07701234567)" };
    if (endpoint === "/api/activate" && key.length < 4) return { ok: false, code: "BAD_KEY", message: "أدخل مفتاح الاشتراك السحابي" };

    try {
      const r = await fetch(CLOUD_LIC_WORKER + endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone,
          key,
          deviceId: dev,
          deviceName: getWebDeviceLabel(),
          forceReplace: !!forceReplace
        })
      });
      const resp = await r.json().catch(() => ({}));
      await syncServerClock(dev, resp, r);
      if (resp.ok && (resp.tokenV3 || resp.token)) {
        const parsed = await verifyCloudToken((resp.tokenV3 || resp.token), dev);
        if (!parsed) return { ok: false, code: "BAD_TOKEN", message: "تعذر التحقق من توقيع التوكن السحابي" };
        const expCheck = await validateTokenNotExpired(parsed, dev, resp.phone || phone, resp.name || "");
        if (!expCheck.ok) return expCheck;
        const actDev = Number(resp.activeDevices || 1);
        const maxDev = Math.max(5, Number(resp.maxDevices || parsed.maxDevices || 5));
        const holderName = parsed.name || (await LicVault.get(cloudNameKey)) || phone;
        await saveCloudState((resp.tokenV3 || resp.token), resp.phone || phone, holderName, key || parsed.key || resp.key || resp.trialCode || "", actDev, maxDev, {
          email: resp.email || parsed.email || undefined,
          picture: resp.picture || undefined
        });
        _lastAllowedFast = true;
        return {
          ok: true,
          code: "OK",
          message: `تم تفعيل الاشتراك السحابي بنجاح حتى ${parsed.expiry}`,
          activeDevices: actDev,
          maxDevices: maxDev
        };
      }
      const errCode = resp.code || "ERROR";
      if (errCode === "REQUIRE_PHONE_VERIFY" && typeof window !== "undefined" && typeof window.openWebReverifyModal === "function") {
        setTimeout(() => window.openWebReverifyModal(resp.error || ""), 150);
      }
      const errMsg = resp.error || "تعذر تفعيل الاشتراك السحابي";
      if (["SUSPENDED", "EXPIRED", "TRIAL_EXPIRED", "NOT_FOUND", "WRONG_KEY", "DEVICE_LIMIT"].includes(errCode)) {
        await clearCloudTokenEverywhere();
        if (phone && ["SUSPENDED", "EXPIRED", "TRIAL_EXPIRED"].includes(errCode)) {
          const hint = errCode === "SUSPENDED" ? "suspended" : (errCode === "TRIAL_EXPIRED" ? "trial_expired" : "paid_expired");
          lockDeviceIdentity(phone, (await LicVault.get(cloudNameKey)) || "", hint, resp.expiry || resp.expiresAt || "");
        }
        lockAppForLicense(errMsg);
      }
      if (errCode === "DEVICE_LIMIT") {
        const names = Array.isArray(resp.devices) ? resp.devices.map(d => d && d.name).filter(Boolean) : [];
        return {
          ok: false,
          code: errCode,
          message: errMsg,
          deviceLimitReached: true,
          activeDevices: Number(resp.activeDevices || 2),
          maxDevices: Number(resp.maxDevices || 5),
          devicesSummary: names.join(" ، ")
        };
      }
      return { ok: false, code: errCode, message: errMsg };
    } catch (_) {
      return { ok: false, code: "NETWORK_ERROR", message: "تعذر الاتصال بسيرفر الاشتراك السحابي، تأكد من الإنترنت" };
    }
  }

  async function activateCloud(phone, key, forceReplace = false) {
    return executeCloudVerify("/api/activate", phone, key, forceReplace);
  }

  async function loginWithGoogle(idToken, forceReplace = false) {
    const dev = await deviceCode();
    if (!idToken) return { ok: false, code: "NO_TOKEN", message: "تعذر استلام رمز الدخول من Google" };
    const curTok = (await LicVault.get(cloudTokKey)) || "";
    const curInfo = await getSavedCloudInfo();
    const typedPhone = (typeof document !== "undefined" && document.getElementById("licPhoneInput")?.value) || "";
    const typedKey = (typeof document !== "undefined" && document.getElementById("licKeyInput")?.value) || "";
    const linkPhone = normalizePhone(typedPhone || curInfo.phone || "");
    const linkKey = normalizeKey(typedKey || curInfo.key || "");
    try {
      const r = await fetch(CLOUD_LIC_WORKER + "/api/auth/google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idToken,
          deviceId: dev,
          deviceName: getWebDeviceLabel(),
          forceReplace: !!forceReplace,
          currentToken: curTok,
          linkPhone,
          linkKey
        })
      });
      const resp = await r.json().catch(() => ({}));
      await syncServerClock(dev, resp, r);
      if (resp.ok && (resp.tokenV3 || resp.token)) {
        const parsed = await verifyCloudToken((resp.tokenV3 || resp.token), dev);
        if (!parsed) return { ok: false, code: "BAD_TOKEN", message: "تعذر التحقق من توقيع الجلسة السحابية" };
        const expCheck = await validateTokenNotExpired(parsed, dev, resp.phone || "", resp.name || "");
        if (!expCheck.ok) return expCheck;
        if (parsed.isTrial && curTok) {
          const prevParsed = await verifyCloudToken(curTok, dev);
          if (prevParsed && !prevParsed.isTrial && daysBetween(Date.now(), prevParsed.expiry) >= 0) {
            return {
              ok: false,
              code: "ACTIVE_SUB_PROTECTED",
              message: `اشتراكك المدفوع سارٍ حتى ${prevParsed.expiry} — تم منع استبداله بحساب تجريبي.`
            };
          }
        }
        const actDev = Number(resp.activeDevices || 1);
        const maxDev = Math.max(5, Number(resp.maxDevices || parsed.maxDevices || 5));
        const accId = resp.phone || parsed.phone || resp.email || "";
        const holderName = resp.name || parsed.name || resp.email || accId;
        await saveCloudState((resp.tokenV3 || resp.token), accId, holderName, resp.key || parsed.key || "", actDev, maxDev, {
          email: resp.email || parsed.email || "",
          picture: resp.picture || ""
        });
        _lastAllowedFast = true;
        return {
          ok: true,
          code: resp.code || "OK",
          isTrial: !!resp.isTrial,
          isNewUser: !!resp.isNewUser,
          email: resp.email || parsed.email || "",
          name: holderName,
          picture: resp.picture || "",
          message: resp.isTrial
            ? `مرحباً ${holderName} — تم تفعيل التجربة المجانية حتى ${parsed.expiry}`
            : `مرحباً ${holderName} — تم تفعيل اشتراكك السحابي حتى ${parsed.expiry}`
        };
      }
      const errCode = resp.code || "ERROR";
      const errMsg = resp.error || "تعذر تسجيل الدخول بحساب Google";
      if (errCode === "DEVICE_LIMIT") {
        const names = Array.isArray(resp.devices) ? resp.devices.map(d => d && d.name).filter(Boolean) : [];
        return {
          ok: false,
          code: errCode,
          message: errMsg,
          deviceLimitReached: true,
          activeDevices: Number(resp.activeDevices || 2),
          maxDevices: Number(resp.maxDevices || 5),
          devicesSummary: names.join(" ، "),
          email: resp.email || "",
          name: resp.name || "",
          picture: resp.picture || ""
        };
      }
      return {
        ok: false,
        code: errCode,
        message: errMsg,
        email: resp.email || "",
        name: resp.name || "",
        picture: resp.picture || ""
      };
    } catch (_) {
      return { ok: false, code: "NETWORK_ERROR", message: "تعذر الاتصال بالسيرفر، تأكد من اتصال الإنترنت" };
    }
  }

  async function linkGoogleAccount(idToken, rawPhone, rawKey, forceReplace = false) {
    const dev = await deviceCode();
    const phone = normalizePhone(rawPhone);
    const key = normalizeKey(rawKey);
    if (!idToken || phone.length < 10 || key.length < 6) {
      return activateCloud(rawPhone, rawKey, forceReplace);
    }
    try {
      const r = await fetch(CLOUD_LIC_WORKER + "/api/auth/google/link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idToken,
          phone,
          key,
          deviceId: dev,
          deviceName: getWebDeviceLabel(),
          forceReplace: !!forceReplace
        })
      });
      const resp = await r.json().catch(() => ({}));
      await syncServerClock(dev, resp, r);
      if (resp.ok && (resp.tokenV3 || resp.token)) {
        const parsed = await verifyCloudToken((resp.tokenV3 || resp.token), dev);
        if (!parsed) return { ok: false, code: "BAD_TOKEN", message: "تعذر التحقق من توقيع الجلسة" };
        const expCheck = await validateTokenNotExpired(parsed, dev, resp.phone || phone, resp.name || "");
        if (!expCheck.ok) return expCheck;
        const actDev = Number(resp.activeDevices || 1);
        const maxDev = Math.max(5, Number(resp.maxDevices || parsed.maxDevices || 5));
        const holderName = resp.name || parsed.name || phone;
        await saveCloudState((resp.tokenV3 || resp.token), resp.phone || phone, holderName, key || resp.key || "", actDev, maxDev, {
          email: resp.email || parsed.email || "",
          picture: resp.picture || ""
        });
        _lastAllowedFast = true;
        return {
          ok: true,
          code: "OK",
          message: `تم ربط الاشتراك بحساب Google (${resp.email || ""}) وتفعيله حتى ${parsed.expiry}`
        };
      }
      if (resp.code === "INVALID_GOOGLE_TOKEN") {
        return activateCloud(rawPhone, rawKey, forceReplace);
      }
      const errCode = resp.code || "ERROR";
      if (errCode === "DEVICE_LIMIT") {
        const names = Array.isArray(resp.devices) ? resp.devices.map(d => d && d.name).filter(Boolean) : [];
        return {
          ok: false, code: errCode, message: resp.error || "تم بلوغ الحد الأقصى للأجهزة",
          deviceLimitReached: true, activeDevices: Number(resp.activeDevices || 2),
          maxDevices: Number(resp.maxDevices || 5), devicesSummary: names.join(" ، ")
        };
      }
      return { ok: false, code: errCode, message: resp.error || "تعذر ربط الاشتراك" };
    } catch (_) {
      return activateCloud(rawPhone, rawKey, forceReplace);
    }
  }

  const pendingTrialKey = "lic_pending_trial_v2";
  const boundPortalKey = "lic_bound_portal_v2";
  let _portalLockBusy = false;

  function savePendingTrial(info) {
    try { localStorage.setItem(pendingTrialKey, JSON.stringify({ ...info, ts: Date.now() })); } catch (_) {}
  }

  function getPendingTrial() {
    try {
      const raw = localStorage.getItem(pendingTrialKey);
      if (!raw) return null;
      const obj = JSON.parse(raw);
      if (!obj || !obj.code) return null;
      const ttl = obj.mode === "whatsapp" ? 24 * 3600000 : 20 * 60000;
      if (obj.ts && Date.now() - obj.ts > ttl) {
        localStorage.removeItem(pendingTrialKey);
        return null;
      }
      return obj;
    } catch (_) { return null; }
  }

  function clearPendingTrial() {
    try { localStorage.removeItem(pendingTrialKey); } catch (_) {}
  }

  async function startVerifiedTrial(rawName, mode = "telegram", rawPhone = "") {
    const dev = await deviceCode();
    const name = String(rawName || "").trim();
    const phone = normalizePhone(rawPhone);
    if (name.length < 2) return { ok: false, message: "اكتب اسمك أو اسم البرج / الشبكة" };
    if (mode === "whatsapp" && phone && !/^07[3-9]\d{8}$/.test(phone)) {
      return { ok: false, message: "أدخل رقم موبايل عراقي صحيح (مثال: 07701234567)" };
    }
    try {
      const r = await fetch(CLOUD_LIC_WORKER + "/api/trial/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          name,
          phone,
          deviceId: dev,
          hwHash: "",
          deviceName: getWebDeviceLabel()
        })
      });
      const resp = await r.json().catch(() => ({}));
      await syncServerClock(dev, resp, r);
      cacheCommsFromResp(resp);
      if (resp.ok) {
        if (resp.restored && (resp.tokenV3 || resp.token)) {
          const parsed = await verifyCloudToken((resp.tokenV3 || resp.token), dev);
          if (!parsed) return { ok: false, message: "توكن التجربة غير صالح" };
          const expCheck = await validateTokenNotExpired(parsed, dev, resp.phone || phone, resp.name || name);
          if (!expCheck.ok) return expCheck;
          await saveCloudState(
            (resp.tokenV3 || resp.token),
            parsed.phone || resp.phone || phone,
            parsed.name || resp.name || name,
            parsed.key || "",
            Number(resp.activeDevices || 1),
            Math.max(5, Number(resp.maxDevices || 5))
          );
          _lastAllowedFast = true;
          clearPendingTrial();
          return { ok: true, restoredDirect: true, message: `تم استعادة التجربة السحابية حتى ${parsed.expiry}` };
        }
        const info = {
          code: resp.sessionCode || "",
          mode,
          phone: resp.phone || phone,
          name,
          tgUrl: resp.tgUrl || ""
        };
        savePendingTrial(info);
        return {
          ok: true,
          mode,
          status: resp.status || (mode === "whatsapp" ? "pending_whatsapp" : "waiting"),
          sessionCode: info.code,
          tgUrl: info.tgUrl,
          phone: info.phone,
          message: mode === "whatsapp" ? "تم تسجيل طلبك، أرسل رسالة واتساب للتأكيد" : "أرسل كود التأكيد في واتساب للتفعيل الفوري"
        };
      }
      return { ok: false, code: resp.code || "ERROR", message: resp.error || "تعذر بدء التجربة المجانية السحابية" };
    } catch (_) {
      return { ok: false, code: "NETWORK_ERROR", message: "تعذر الاتصال بالسحابة، تأكد من الإنترنت" };
    }
  }

  async function pollVerifiedTrial(sessionCode) {
    const dev = await deviceCode();
    try {
      const r = await fetch(CLOUD_LIC_WORKER + "/api/trial/poll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionCode, deviceId: dev, hwHash: "" })
      });
      const resp = await r.json().catch(() => ({}));
      await syncServerClock(dev, resp, r);
      if (resp.ok && (resp.tokenV3 || resp.token)) {
        const parsed = await verifyCloudToken((resp.tokenV3 || resp.token), dev);
        if (!parsed) return { ok: false, code: "BAD_TOKEN", message: "تعذر التحقق من توقيع السيرفر" };
        const expCheck = await validateTokenNotExpired(parsed, dev, resp.phone || "", resp.name || "");
        if (!expCheck.ok) return expCheck;
        await saveCloudState(
          (resp.tokenV3 || resp.token),
          parsed.phone || resp.phone || "",
          parsed.name || resp.name || "",
          parsed.key || "",
          Number(resp.activeDevices || 1),
          Math.max(5, Number(resp.maxDevices || 5))
        );
        _lastAllowedFast = true;
        clearPendingTrial();
        const label = parsed.isTrial ? `تم تفعيل التجربة المجانية حتى ${parsed.expiry}` : `تم تفعيل الاشتراك بنجاح حتى ${parsed.expiry}`;
        return { ok: true, code: parsed.isTrial ? "TRIAL_ACTIVE" : "ACTIVE", message: label };
      }
      if (resp.status === "rejected" || resp.status === "expired") {
        clearPendingTrial();
      }
      return {
        ok: false,
        status: resp.status || "",
        code: resp.code || "WAITING",
        message: resp.error || "بانتظار إكمال التحقق..."
      };
    } catch (_) {
      return { ok: false, code: "NETWORK_ERROR", message: "تعذر الاتصال بالسحابة" };
    }
  }

  async function reportPortalLogin(portalUrl, username) {
    try {
      const rawTok = await LicVault.get(cloudTokKey);
      if (!rawTok) return { ok: true };
      const dev = await deviceCode();
      const parsed = await verifyCloudToken(rawTok, dev);
      if (!parsed) return { ok: true };
      const phone = normalizeAccountId(parsed.phone || (await LicVault.get(cloudPhoneKey)) || "");
      if (!phone.includes("@") && phone.length < 9) return { ok: true };

      const cleanUser = String(username || "").trim().toLowerCase();
      let host = "";
      try {
        host = new URL(String(portalUrl || "").trim()).host.toLowerCase();
      } catch (_) {
        host = String(portalUrl || "").trim().toLowerCase().replace(/^https?:\/\//, "").split("/")[0];
      }
      if (!host || !cleanUser) return { ok: true };

      const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`portal1:${host}|${cleanUser}`));
      const portalHash = bufToHex(buf).toUpperCase().slice(0, 32);

      const bindVal = `${phone}|${portalHash}`;
      try {
        if (localStorage.getItem(boundPortalKey) === bindVal) return { ok: true };
      } catch (_) {}
      if (_portalLockBusy) return { ok: true };
      _portalLockBusy = true;

      try {
        const r = await fetch(CLOUD_LIC_WORKER + "/api/portal-lock", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone, deviceId: dev, hwHash: "", portalHash })
        });
        const resp = await r.json().catch(() => ({}));
        await syncServerClock(dev, resp, r);
        if (resp.ok) {
          try { localStorage.setItem(boundPortalKey, bindVal); } catch (_) {}
          return { ok: true };
        }
        if (resp.code === "PORTAL_TRIAL_USED" || resp.code === "SUSPENDED" || resp.code === "EXPIRED" || resp.code === "TRIAL_EXPIRED") {
          await clearCloudTokenEverywhere();
          try { localStorage.removeItem(boundPortalKey); } catch (_) {}
          const msg = resp.error || "حساب البوابة هذا استهلك التجربة المجانية مسبقاً. يرجى تفعيل اشتراك للمتابعة.";
          lockAppForLicense(msg);
          return {
            ok: false,
            revoked: true,
            message: msg
          };
        }
        return { ok: true };
      } finally {
        _portalLockBusy = false;
      }
    } catch (_) {
      return { ok: true };
    }
  }

  let _refClaimBusy = false;

  function normalizeReferralCode(raw) {
    const s = String(raw || "").trim().toUpperCase();
    if (!s) return "";
    const m = s.match(/HRN-?[A-Z0-9]{6}/);
    if (m) {
      const clean = m[0].replace(/[^A-Z0-9]/g, "");
      return "HRN-" + clean.slice(3);
    }
    const plain = s.replace(/[^A-Z0-9]/g, "");
    if (/^[A-Z0-9]{6}$/.test(plain)) return "HRN-" + plain;
    return "";
  }

  function savePendingReferralCode(raw) {
    const code = normalizeReferralCode(raw);
    if (!code) return "";
    try {
      if (localStorage.getItem("sas4_ref_claimed") === "1") return "";
      localStorage.setItem("sas4_pending_ref_code", code);
    } catch (_) {}
    return code;
  }

  function getPendingReferralCode() {
    try { return (localStorage.getItem("sas4_pending_ref_code") || "").trim(); } catch (_) { return ""; }
  }

  function isReferralClaimed() {
    try { return localStorage.getItem("sas4_ref_claimed") === "1"; } catch (_) { return false; }
  }

  async function currentAccountIdForRef() {
    try {
      const rawTok = await LicVault.get(cloudTokKey);
      if (rawTok) {
        const dev = await deviceCode();
        const parsed = await verifyCloudToken(rawTok, dev);
        if (parsed && parsed.phone) return normalizeAccountId(parsed.phone);
      }
      const saved = (await LicVault.get(cloudPhoneKey)) || localStorage.getItem("lic_cloud_phone") || "";
      return normalizeAccountId(saved);
    } catch (_) { return ""; }
  }

  async function fetchReferralInfo() {
    try {
      const phone = await currentAccountIdForRef();
      if (!phone || (!phone.includes("@") && phone.length < 9)) {
        return { ok: false, error: "سجّل حسابك أولاً لتفعيل نظام المكافآت" };
      }
      const r = await fetch(CLOUD_LIC_WORKER + "/api/referral/info", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone })
      });
      const resp = await r.json().catch(() => ({}));
      if (resp.ok && resp.referralRewarded) {
        try {
          localStorage.setItem("sas4_ref_claimed", "1");
          localStorage.removeItem("sas4_pending_ref_code");
        } catch (_) {}
      }
      return resp;
    } catch (_) {
      return { ok: false, error: "تعذر الاتصال بالسيرفر — تحقق من الإنترنت" };
    }
  }

  async function bindReferralCode(rawCode) {
    const code = normalizeReferralCode(rawCode);
    if (!code) return { ok: false, error: "أدخل كود دعوة صحيح (مثال: HRN-AB12CD)" };
    const phone = await currentAccountIdForRef();
    if (!phone || (!phone.includes("@") && phone.length < 9)) {
      savePendingReferralCode(code);
      return { ok: true, message: `✓ تم حفظ كود الدعوة (${code}) وسيُفعّل فور تسجيل حسابك` };
    }
    try {
      const r = await fetch(CLOUD_LIC_WORKER + "/api/referral/bind", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, code })
      });
      const resp = await r.json().catch(() => ({}));
      if (resp.ok) {
        try {
          if (resp.alreadyRewarded) {
            localStorage.setItem("sas4_ref_claimed", "1");
            localStorage.removeItem("sas4_pending_ref_code");
          } else {
            localStorage.setItem("sas4_pending_ref_code", code);
          }
        } catch (_) {}
      }
      return resp;
    } catch (_) {
      return { ok: false, error: "تعذر الاتصال بالسيرفر" };
    }
  }

  async function claimReferralIfEligible(portalUrl, username, subscribersCount) {
    try {
      if (isReferralClaimed()) return { ok: true, skipped: true };
      const code = getPendingReferralCode();
      if (!code) return { ok: true, skipped: true };
      const phone = await currentAccountIdForRef();
      if (!phone || (!phone.includes("@") && phone.length < 9)) return { ok: true, skipped: true };

      const cleanUser = String(username || "").trim().toLowerCase();
      let host = "";
      try { host = new URL(String(portalUrl || "").trim()).host.toLowerCase(); }
      catch (_) { host = String(portalUrl || "").trim().toLowerCase().replace(/^https?:\/\//, "").split("/")[0]; }
      if (!host || !cleanUser) return { ok: true, skipped: true };

      const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`portal1:${host}|${cleanUser}`));
      const portalHash = bufToHex(buf).toUpperCase().slice(0, 32);
      if (_refClaimBusy) return { ok: true, skipped: true };
      _refClaimBusy = true;
      try {
        const dev = await deviceCode();
        const r = await fetch(CLOUD_LIC_WORKER + "/api/referral/claim", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            phone, code, portalHash, deviceId: dev, hwHash: "",
            subscribersCount: Number(subscribersCount || 0)
          })
        });
        const resp = await r.json().catch(() => ({}));
        if (resp.ok) {
          try {
            localStorage.setItem("sas4_ref_claimed", "1");
            localStorage.removeItem("sas4_pending_ref_code");
          } catch (_) {}
        } else if (!resp.pending) {
          const dropCodes = ["SELF_REFERRAL", "ACCOUNT_TOO_OLD", "SAME_DEVICE", "DEVICE_ALREADY_REWARDED", "PORTAL_ALREADY_REWARDED", "PORTAL_ALREADY_KNOWN", "CODE_NOT_FOUND", "REFERRER_CAP_REACHED", "REFERRAL_REJECTED"];
          if (dropCodes.includes(resp.code)) {
            try { localStorage.removeItem("sas4_pending_ref_code"); } catch (_) {}
          }
        }
        return resp;
      } finally {
        _refClaimBusy = false;
      }
    } catch (_) {
      return { ok: false };
    }
  }

  async function registerTrial(rawName, rawPhone) {
    return startWhatsappAutoTrial(rawName);
  }

  let _syncBgInFlight = null;

  async function syncInBackground(force = false) {
    if (_syncBgInFlight) return _syncBgInFlight;
    _syncBgInFlight = (async () => {
      try {
        const rawTok = await LicVault.get(cloudTokKey);
        const info = await getSavedCloudInfo();
        const phone = info.phone || (getLockedIdentity().phone || "");
        if (!rawTok && !force) return { ok: false, skipped: true };
        if (!phone) return { ok: false, skipped: true };
        const dev = await deviceCode();
        const parsed = rawTok ? await verifyCloudToken(rawTok, dev) : null;
        const lastTs = Number((await LicVault.get(cloudSyncTsKey)) || 0);
        const { now } = await monotonicClock(dev);
        const nearExpiry = Boolean(parsed && daysBetween(now, parsed.expiry) <= 1);
        const effectiveInterval = nearExpiry ? 5 * 60000 : SYNC_INTERVAL_MS;
        if (!force && lastTs > 0 && (Date.now() - lastTs) < effectiveInterval) {
          return { ok: true, skipped: true };
        }
        const isTrial = !!(parsed && parsed.isTrial);
        const ep = (isTrial && (!info.key || info.key.length < 6)) ? "/api/verify" : "/api/activate";
        return await executeCloudVerify(ep, phone, info.key || "", false);
      } catch (_) {
        return { ok: false, code: "SYNC_ERROR" };
      } finally {
        _syncBgInFlight = null;
      }
    })();
    return _syncBgInFlight;
  }

  async function activate(rawKey, rawPhone = "", forceReplace = false) {
    const trimmed = String(rawKey || "").trim();
    if (trimmed.includes(".") && trimmed.length > 60) {
      const dev = await deviceCode();
      const chk = await verifyLegacyV1(trimmed, dev);
      if (!chk.ok) return { ok: false, message: chk.err };
      const { now } = await monotonicClock(dev);
      if (daysBetween(now, chk.payload.e) < 0) {
        return { ok: false, code: "EXPIRED", message: `انتهى هذا المفتاح بتاريخ ${chk.payload.e}` };
      }
      await LicVault.set(legacyLicKey, trimmed.replace(/\s+/g, ""));
      _lastAllowedFast = true;
      return { ok: true, message: `تم التفعيل حتى ${chk.payload.e}` };
    }
    return activateCloud(rawPhone, trimmed, forceReplace);
  }

  async function createWaylOrder(rawPhone, rawName, months, devices) {
    const phone = normalizePhone(rawPhone);
    if (phone.length < 10) return { ok: false, error: "أدخل رقم موبايل صحيح للدفع" };
    const name = String(rawName || "").trim() || (await LicVault.get(cloudNameKey)) || phone;
    try {
      const r = await fetch(WAYL_PAY_WORKER + "/api/pay/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, name, months: Number(months), devices: Number(devices) })
      });
      const j = await r.json().catch(() => ({}));
      if (j.ok && j.paymentUrl && j.orderId) {
        try { localStorage.setItem(pendingOrderKey, JSON.stringify({ orderId: j.orderId, phone })); } catch (_) {}
        return { ok: true, orderId: j.orderId, paymentUrl: j.paymentUrl, amountIqd: j.amountIqd || calculatePriceIqd(months, devices) };
      }
      return { ok: false, error: j.error || `تعذر إنشاء رابط الدفع (${r.status})` };
    } catch (_) {
      return { ok: false, error: "تعذر الاتصال ببوابة الدفع الإلكتروني" };
    }
  }

  async function checkWaylOrderStatus(orderId, rawPhone) {
    const phone = normalizePhone(rawPhone);
    const qs = `orderId=${encodeURIComponent(orderId)}` + (phone ? `&phone=${encodeURIComponent(phone)}` : "");
    try {
      const r = await fetch(`${WAYL_PAY_WORKER}/api/pay/status?${qs}`);
      const j = await r.json().catch(() => ({}));
      if (j.ok) {
        const st = String(j.status || "PENDING").toUpperCase();
        if (st === "PAID" || j.licenseKey) {
          try { localStorage.removeItem(pendingOrderKey); } catch (_) {}
        }
        return {
          ok: true,
          status: st,
          orderId: j.orderId || orderId,
          phone: j.phone || phone,
          licenseKey: j.licenseKey || "",
          expiry: j.expiry || j.expiresAt || "",
          maxDevices: Math.max(5, Number(j.maxDevices || 5)),
          daysLeft: Number(j.daysLeft || 0)
        };
      }
      return { ok: false, error: j.error || `تعذر فحص حالة الدفع (${r.status})` };
    } catch (_) {
      return { ok: false, error: "تعذر الاتصال بسيرفر فحص الدفع" };
    }
  }

  function getPendingPayOrder() {
    try {
      const raw = localStorage.getItem(pendingOrderKey);
      return raw ? JSON.parse(raw) : null;
    } catch (_) { return null; }
  }


  function cacheCommsFromResp(resp) {
    try {
      if (resp && typeof resp.tgProxyUrl === "string") localStorage.setItem("lic_tg_proxy_url", resp.tgProxyUrl.trim());
      if (resp && typeof resp.waBotPhone === "string") localStorage.setItem("lic_wa_bot_phone", resp.waBotPhone.trim());
    } catch (_) {}
  }
  function cachedTgProxyUrl() {
    try { return (localStorage.getItem("lic_tg_proxy_url") || "").trim(); } catch (_) { return ""; }
  }
  function cachedWaBotPhone() {
    try { return (localStorage.getItem("lic_wa_bot_phone") || "").trim(); } catch (_) { return ""; }
  }

  async function startWhatsappAutoTrial(rawName) {
    const dev = await deviceCode();
    const name = String(rawName || "").trim();
    if (name.length < 2) return { ok: false, message: "اكتب اسمك أو اسم البرج / الشبكة" };
    try {
      const r = await fetch(CLOUD_LIC_WORKER + "/api/trial/start-wa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, deviceId: dev, hwHash: "", deviceName: getWebDeviceLabel() })
      });
      const resp = await r.json().catch(() => ({}));
      await syncServerClock(dev, resp, r);
      cacheCommsFromResp(resp);
      if (resp.ok) {
        if (resp.restored && (resp.tokenV3 || resp.token)) {
          const parsed = await verifyCloudToken((resp.tokenV3 || resp.token), dev);
          if (!parsed) return { ok: false, message: "توكن التجربة غير صالح" };
          const expCheck = await validateTokenNotExpired(parsed, dev, resp.phone || "", resp.name || name);
          if (!expCheck.ok) return expCheck;
          await saveCloudState((resp.tokenV3 || resp.token), parsed.phone || resp.phone || "", parsed.name || resp.name || name, parsed.key || "", Number(resp.activeDevices || 1), Math.max(5, Number(resp.maxDevices || 5)));
          _lastAllowedFast = true;
          clearPendingTrial();
          return { ok: true, restoredDirect: true, message: `تم استعادة التجربة السحابية حتى ${parsed.expiry}` };
        }
        const sessionCode = resp.sessionCode || "";
        savePendingTrial({ code: sessionCode, mode: "whatsapp", name, phone: "" });
        return { ok: true, mode: "whatsapp", sessionCode, waBotPhone: resp.waBotPhone || cachedWaBotPhone() };
      }
      return { ok: false, code: resp.code || "ERROR", message: resp.error || "تعذر بدء التفعيل عبر واتساب" };
    } catch (_) {
      return { ok: false, code: "NETWORK_ERROR", message: "تعذر الاتصال بالسيرفر، تأكد من الإنترنت" };
    }
  }

  async function startPhoneReverify() {
    const dev = await deviceCode();
    const info = await getSavedCloudInfo();
    try {
      const r = await fetch(CLOUD_LIC_WORKER + "/api/reverify/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: info.phone || "", key: info.key || "", deviceId: dev, hwHash: "", deviceName: getWebDeviceLabel() })
      });
      const resp = await r.json().catch(() => ({}));
      cacheCommsFromResp(resp);
      if (resp.ok) {
        return {
          ok: true,
          sessionCode: resp.sessionCode || "",
          tgUrl: resp.tgUrl || "",
          waBotPhone: resp.waBotPhone || cachedWaBotPhone(),
          tgProxyUrl: resp.tgProxyUrl || cachedTgProxyUrl()
        };
      }
      return { ok: false, code: resp.code || "ERROR", message: resp.error || "تعذر بدء توثيق الرقم" };
    } catch (_) {
      return { ok: false, code: "NETWORK_ERROR", message: "تعذر الاتصال بالسيرفر" };
    }
  }


  const idLockKey = "lic_identity_locked_v1";

  function lockDeviceIdentity(phone, name = "", stateHint = "", expiryHint = "") {
    try {
      const cleanPh = normalizePhone(phone || "");
      const prev = getLockedIdentity();
      const obj = {
        locked: true,
        phone: cleanPh || prev.phone || "",
        name: String(name || "").trim() || prev.name || "",
        stateHint: String(stateHint || "").trim() || prev.stateHint || "",
        expiryHint: String(expiryHint || "").trim() || prev.expiryHint || "",
        ts: Date.now()
      };
      if (obj.phone) localStorage.setItem(idLockKey, JSON.stringify(obj));
    } catch (_) {}
  }

  function getLockedIdentity() {
    try {
      const raw = localStorage.getItem(idLockKey);
      if (!raw) return { locked: false, phone: "", name: "", stateHint: "", expiryHint: "" };
      const j = JSON.parse(raw);
      return {
        locked: !!(j && j.locked && j.phone),
        phone: String((j && j.phone) || "").trim(),
        name: String((j && j.name) || "").trim(),
        stateHint: String((j && j.stateHint) || "").trim(),
        expiryHint: String((j && j.expiryHint) || "").trim()
      };
    } catch (_) {
      return { locked: false, phone: "", name: "", stateHint: "", expiryHint: "" };
    }
  }

  function isIdentityLocked() {
    const info = getLockedIdentity();
    return !!(info.locked && info.phone && !info.phone.includes("@"));
  }

  async function probeDeviceIdentity() {
    const dev = await deviceCode();
    try {
      const r = await fetch(CLOUD_LIC_WORKER + "/api/device/identity", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deviceId: dev, hwHash: "" })
      });
      const resp = await r.json().catch(() => ({}));
      await syncServerClock(dev, resp, r);
      if (resp && resp.ok && resp.found) {
        const action = resp.action || "";
        const ph = resp.phone || "";
        const nm = resp.name || "";
        const exp = resp.expiry || "";
        const stHint = resp.status || "";
        if (action === "restore_active" && (resp.tokenV3 || resp.token)) {
          const parsed = await verifyCloudToken((resp.tokenV3 || resp.token), dev);
          if (parsed) {
            const expCheck = await validateTokenNotExpired(parsed, dev, ph, nm);
            if (expCheck.ok) {
              await saveCloudState(
                (resp.tokenV3 || resp.token),
                parsed.phone || ph,
                parsed.name || nm,
                parsed.key || resp.key || resp.trialCode || "",
                Number(resp.activeDevices || 1),
                Math.max(5, Number(resp.maxDevices || 5))
              );
              _lastAllowedFast = true;
              lockDeviceIdentity(parsed.phone || ph, parsed.name || nm, stHint, parsed.expiry || exp);
              clearPendingTrial();
              return { ok: true, found: true, action, restoredDirect: true, phone: parsed.phone || ph, name: parsed.name || nm, expiry: parsed.expiry || exp };
            }
          }
        }
        if (ph) lockDeviceIdentity(ph, nm, stHint, exp);
        return { ok: true, found: true, action, restoredDirect: false, phone: ph, name: nm, expiry: exp, status: stHint };
      }
      return { ok: true, found: false, action: "new_user" };
    } catch (_) {
      return { ok: false, found: false, action: "network_skip" };
    }
  }

  
  // HARON_CLOUD_IDENTITY_BRIDGE_V1
  async function exportCloudIdentity() {
    let token = "", phone = "", name = "", key = "", deviceId = "";
    try {
      const [vt, vp, vn, vk] = await Promise.all([
        LicVault.get(cloudTokKey).catch(() => ""),
        LicVault.get(cloudPhoneKey).catch(() => ""),
        LicVault.get(cloudNameKey).catch(() => ""),
        LicVault.get(cloudKeyStore).catch(() => ""),
      ]);
      token = String(vt || "").trim();
      phone = String(vp || "").trim();
      name = String(vn || "").trim();
      key = String(vk || "").trim();
    } catch (_) {}
    try {
      const ci = await getSavedCloudInfo();
      if (ci) {
        if (!token && (ci.token || ci.cloudToken)) token = String(ci.token || ci.cloudToken).trim();
        if (!phone && ci.phone) phone = String(ci.phone).trim();
        if (!name && ci.name) name = String(ci.name).trim();
        if (!key && (ci.key || ci.licenseKey)) key = String(ci.key || ci.licenseKey).trim();
      }
    } catch (_) {}
    try {
      const st = await status();
      if (st) {
        if (!phone && st.phone) phone = String(st.phone).trim();
        if (!name && st.name) name = String(st.name).trim();
        if (!deviceId && st.device) deviceId = String(st.device).trim();
        if (!phone && st.summary) {
          const pm = String(st.summary).match(/(07\d{9}|\+?9647\d{9})/);
          if (pm) phone = pm[1];
        }
      }
    } catch (_) {}
    try {
      const st2 = await status().catch(() => null);
      if (st2) {
        const realD = st2.deviceCode || st2.devCode || st2.deviceId || st2.device || "";
        if (realD && !String(realD).startsWith("web_")) deviceId = String(realD).trim();
      }
      if (!deviceId && typeof deviceCode === "function") deviceId = String(await deviceCode() || "").trim();
      if (!deviceId && typeof deviceCode === "function") {
        deviceId = String(await deviceCode() || "").trim();
      }
      if (!deviceId) {
        const elDev = document.getElementById("licDevCode");
        const txtDev = elDev ? String(elDev.textContent || "").trim() : "";
        if (txtDev && txtDev !== "-----" && txtDev.length >= 4) deviceId = txtDev;
      }
    } catch (_) {}
    try {
      const ls = window.localStorage;
      if (!token) token = (ls.getItem("lic_cloud_token") || ls.getItem("cloud_token") || "").trim();
      if (!phone) phone = (ls.getItem("lic_cloud_phone") || ls.getItem("cloud_phone") || "").trim();
      if (!name) name = (ls.getItem("lic_cloud_name") || ls.getItem("cloud_name") || "").trim();
      if (!key) key = (ls.getItem("lic_cloud_key") || ls.getItem("cloud_key") || "").trim();
      if (!deviceId) { const _d = (ls.getItem("sas4_device_id") || ls.getItem("lic_device_id") || "").trim(); if (_d && !_d.startsWith("web_")) deviceId = _d; }
      if (phone) ls.setItem("lic_cloud_phone", phone);
      if (name) ls.setItem("lic_cloud_name", name);
      if (deviceId) ls.setItem("lic_device_id", deviceId);
    } catch (_) {}
    return { token, phone, name, key, deviceId };
  }

  return {
    exportCloudIdentity,
    getSavedCloudInfo,
    isAllowedFast: () => _lastAllowedFast,
    status, activate, lockDeviceIdentity, getLockedIdentity, isIdentityLocked, probeDeviceIdentity, startWhatsappAutoTrial, startPhoneReverify, cachedTgProxyUrl, cachedWaBotPhone, activateCloud, loginWithGoogle, linkGoogleAccount, signOutCloud, registerTrial, syncInBackground,
    startVerifiedTrial, pollVerifiedTrial, getPendingTrial, clearPendingTrial, reportPortalLogin, normalizeReferralCode, savePendingReferralCode, getPendingReferralCode, isReferralClaimed, fetchReferralInfo, bindReferralCode, claimReferralIfEligible,
    normalizePhone, normalizeKey, basePriceIqd, calculatePriceIqd,
    createWaylOrder, checkWaylOrderStatus, getPendingPayOrder,
    vendorWhatsApp: LIC_VENDOR_WA
  };
})();


window.Sas4License = Sas4License;
window.haronGetCloudIdentity = async function () {
  try {
    if (Sas4License && typeof Sas4License.exportCloudIdentity === "function") {
      return await Sas4License.exportCloudIdentity();
    }
  } catch (_) {}
  const ls = window.localStorage;
  return {
    token: (ls.getItem("lic_cloud_token") || ls.getItem("cloud_token") || "").trim(),
    phone: (ls.getItem("lic_cloud_phone") || ls.getItem("cloud_phone") || "").trim(),
    name: (ls.getItem("lic_cloud_name") || ls.getItem("cloud_name") || "").trim(),
    key: (ls.getItem("lic_cloud_key") || ls.getItem("cloud_key") || "").trim(),
    deviceId: (ls.getItem("lic_device_id") || ls.getItem("sas4_device_id") || "").trim(),
  };
};
setTimeout(() => { try { window.haronGetCloudIdentity(); } catch (_) {} }, 350);

let currentLicStatus = null, licAllowClose = true;
let paySelMonths = 1, paySelDevices = 1;

async function openSettingsModal() {
  const st = await Sas4License.status();
  currentLicStatus = st;
  const sumEl = document.getElementById("setLicSummary");
  if (sumEl) sumEl.textContent = st.summary;
  try {
    const sum = String(st.summary || "");
    const badgeEl = document.getElementById("setLicBadge");
    const ownerEl = document.getElementById("setLicOwner");
    const daysEl = document.getElementById("setLicDays");
    const untilEl = document.getElementById("setLicUntil");
    const daysM = sum.match(/متبقي\s*(\d+)/);
    const dateM = sum.match(/(\d{4}-\d{2}-\d{2})/);
    const nameM = sum.match(/باسم\s+([^·]+?)(?:\s+حتى|$)/);
    const devM = sum.match(/الأجهزة\s+(\d+\/\d+)/);
    const isOk = Boolean(st && st.allowed);
    const isTrial = Boolean(st && st.isTrial) || /تجريبي|تجربة/.test(sum);
    if (badgeEl) {
      badgeEl.textContent = !isOk ? (st.state === "expired" ? "● اشتراك منتهي" : "● غير مفعّل") : (isTrial ? "● تجربة مجانية" : "● اشتراك فعّال");
      badgeEl.className = "hset-lic-badge " + (!isOk ? "bad" : (isTrial ? "trial" : "ok"));
    }
    if (ownerEl) {
      const own = (nameM ? nameM[1].trim() : "") || (st.name || "HARON NET PRO");
      ownerEl.textContent = devM ? `${own} · ${devM[1]} أجهزة` : own;
    }
    if (daysEl) {
      daysEl.textContent = !isOk
        ? (st.state === "expired" ? "منتهي" : "غير مفعّل")
        : (st.daysLeft === 0 ? "ينتهي اليوم" : (daysM ? `${daysM[1]} يوم متبقي` : `${st.daysLeft || 0} يوم متبقي`));
      daysEl.style.color = isOk ? "var(--m-green)" : "var(--m-red)";
    }
    if (untilEl) {
      untilEl.textContent = dateM ? `حتى ${dateM[1]}` : "";
    }
  } catch (_) {}
  const setL = document.getElementById("setLoginUrl");
  const setP = document.getElementById("setProxyUrl");
  const setU = document.getElementById("setUser");
  const setPw = document.getElementById("setPass");
  if (setL) setL.value = gs("sas4_login_url", "https://reseller.nbtel.iq/api.php?action=login");
  if (setP) setP.value = gs("sas4_proxy", DEFAULT_LIC_WORKER);
  if (setU) setU.value = gs("sas4_user", "");
  if (setPw) setPw.value = gs("sas4_pass", "");
  if (typeof renderSavedPagesUI === "function") renderSavedPagesUI();
  if (window.HaronWebAppLock && typeof window.HaronWebAppLock.mountCard === "function") window.HaronWebAppLock.mountCard();
  const sm = document.getElementById("settingsModal");
  if (sm) sm.style.display = "flex";
  if (window.HaronWebNav && typeof window.HaronWebNav.syncScrollLock === "function") window.HaronWebNav.syncScrollLock();
}

function saveSettingsAndConnect() {
  const lurl = (document.getElementById("setLoginUrl")?.value || "").trim();
  const purl = (document.getElementById("setProxyUrl")?.value || DEFAULT_LIC_WORKER).trim().replace(/\/+$/, "");
  const u = (document.getElementById("setUser")?.value || "").trim();
  const p = document.getElementById("setPass")?.value || "";
  ss("sas4_login_url", lurl); ss("sas4_proxy", purl); ss("sas4_user", u); ss("sas4_pass", p);
  const elL = document.getElementById("loginUrl"), elP = document.getElementById("proxyUrl");
  const elU = document.getElementById("username"), elPw = document.getElementById("password");
  if (elL) elL.value = lurl;
  if (elP) elP.value = purl;
  if (elU) elU.value = u;
  if (elPw) elPw.value = p;
  document.getElementById("settingsModal").style.display = "none";
  if (typeof doLogin === "function") doLogin(false);
}

function clearSavedSettings() {
  ["sas4_user", "sas4_pass", "sas4_token", "ftth_refresh_token"].forEach(k => localStorage.removeItem(k));
  const m = document.getElementById("setMsg");
  if (m) { m.style.display = "block"; m.textContent = "تم مسح بيانات الدخول المحفوظة."; }
}

function setLicFeedback(txt, color = "#94A3B8") {
  const fb = document.getElementById("licFeedback");
  if (fb) {
    fb.style.display = txt ? "block" : "none";
    fb.style.color = color;
    fb.textContent = txt || "";
  }
}

async function openLicenseModal(allowClose = true) {
  licAllowClose = allowClose;
  const st = await Sas4License.status();
  currentLicStatus = st;
  const sum = document.getElementById("licSummary");
  if (sum) sum.textContent = st.summary;
  const devEl = document.getElementById("licDevCode");
  if (devEl) devEl.textContent = st.device;
  const phEl = document.getElementById("licPhoneInput");
  if (phEl && !phEl.value && st.phone && !String(st.phone).includes("@")) phEl.value = st.phone;
  const kEl = document.getElementById("licKeyInput");
  if (kEl && !kEl.value && st.key) kEl.value = st.key;
  const trBtn = document.getElementById("licTrialToggleBtn");
  if (trBtn) trBtn.style.display = (st.cloud && !st.isTrial && st.allowed) ? "none" : "block";
  const limBox = document.getElementById("licDeviceLimitBox");
  if (limBox) limBox.style.display = "none";
  const closeBtn = document.getElementById("licCloseBtn");
  if (closeBtn) closeBtn.style.display = allowClose ? "block" : "none";
  setLicFeedback("");
  updateWaylPriceUI();
  const pend = Sas4License.getPendingPayOrder();
  const chkBtn = document.getElementById("waylCheckBtn");
  if (chkBtn) chkBtn.style.display = pend ? "block" : "none";
  const pendTr = Sas4License.getPendingTrial();
  const tBox = document.getElementById("cloudTrialBox");
  if (!st.allowed || st.isTrial) {
    if (tBox) tBox.style.display = "block";
    if (pendTr) {
      const nmEl = document.getElementById("licTrialName");
      if (nmEl && !nmEl.value && pendTr.name) nmEl.value = pendTr.name;
      showWebTrialWaitState(pendTr);
    } else {
      const wBox = document.getElementById("webTrialWaitBox");
      if (wBox) wBox.style.display = "none";
    }
  } else {
    if (tBox) tBox.style.display = "none";
    const wBox = document.getElementById("webTrialWaitBox");
    if (wBox) wBox.style.display = "none";
  }
  updateGoogleAuthUI(st);
  document.getElementById("licenseModal").style.display = "flex";
  renderGoogleSignInButton();
  if (pendTr && !st.allowed) pollWebTrialNow(true);
}

let _googleGsiInited = false;
let _pendingGoogleIdToken = "";
let _googleRenderTimer = null;

function updateGoogleAuthUI(st) {
  const box = document.getElementById("googleAuthBox"); if (box) box.style.display = "none";
  return;
  const row = document.getElementById("googleUserRow");
  const wrap = document.getElementById("googleSignInWrap");
  const lim = document.getElementById("googleDeviceLimitBox");
  if (lim) lim.style.display = "none";
  const email = (st && st.email) || "";
  if (row && email) {
    row.style.display = "flex";
    const nm = document.getElementById("googleUserName");
    const em = document.getElementById("googleUserEmail");
    const av = document.getElementById("googleUserAvatar");
    if (nm) nm.textContent = st.name || email.split("@")[0];
    if (em) em.textContent = email;
    if (av) {
      if (st.picture) { av.src = st.picture; av.style.display = "block"; }
      else av.style.display = "none";
    }
    if (wrap) wrap.style.display = (st.allowed && st.cloud) ? "none" : "flex";
  } else {
    if (row) row.style.display = "none";
    if (wrap) wrap.style.display = "flex";
  }
}

function renderGoogleSignInButton(attempt = 0) {
  const box = document.getElementById("googleAuthBox"); if (box) box.style.display = "none";
  return;
  const btn = document.getElementById("googleSignInBtn");
  const wrap = document.getElementById("googleSignInWrap");
  if (!btn || (wrap && wrap.style.display === "none")) return;
  if (!(window.google && google.accounts && google.accounts.id)) {
    if (attempt === 0) btn.innerHTML = '<div style="font-size:12px;color:#94A3B8;padding:8px">جارٍ تحميل زر Google...</div>';
    if (attempt < 25) {
      clearTimeout(_googleRenderTimer);
      _googleRenderTimer = setTimeout(() => renderGoogleSignInButton(attempt + 1), 300);
    } else {
      btn.innerHTML = '<div style="font-size:11.5px;color:#FCA5A5;padding:6px">تعذر تحميل خدمات Google — تحقق من الاتصال أو مانع الإعلانات.</div>';
    }
    return;
  }
  try {
    if (!_googleGsiInited) {
      google.accounts.id.initialize({
        client_id: GOOGLE_WEB_CLIENT_ID,
        callback: handleGoogleCredentialResponse,
        auto_select: false,
        cancel_on_tap_outside: true
      });
      _googleGsiInited = true;
    }
    btn.innerHTML = "";
    const w = Math.max(220, Math.min(340, (wrap.clientWidth || 300) - 8));
    google.accounts.id.renderButton(btn, {
      theme: "filled_black",
      size: "large",
      shape: "pill",
      text: "continue_with",
      locale: "ar",
      width: w
    });
  } catch (_) {}
}

async function handleGoogleCredentialResponse(response) {
  const token = response && response.credential ? response.credential : "";
  if (!token) return;
  _pendingGoogleIdToken = token;
  await executeGoogleAuthFlow(token, false);
}

async function retryGoogleSignInReplace() {
  if (!_pendingGoogleIdToken) {
    setLicFeedback("أعد الضغط على زر تسجيل الدخول بـ Google أولاً.", "#FBBF24");
    return;
  }
  await executeGoogleAuthFlow(_pendingGoogleIdToken, true);
}

async function executeGoogleAuthFlow(idToken, forceReplace) {
  const gLim = document.getElementById("googleDeviceLimitBox");
  if (gLim) gLim.style.display = "none";
  setLicFeedback(forceReplace ? "جارٍ نقل الاشتراك لهذا الجهاز..." : "جارٍ التحقق من حساب Google...", "#38BDF8");

  const res = await Sas4License.loginWithGoogle(idToken, forceReplace);
  if (res.ok) {
    haptic(25);
    setLicFeedback(res.message || "تم تسجيل الدخول بنجاح", "#4ADE80");
    const st = await Sas4License.status();
    currentLicStatus = st;
    const sum = document.getElementById("licSummary");
    if (sum) sum.textContent = st.summary;
    const setSum = document.getElementById("setLicSummary");
    if (setSum) setSum.textContent = st.summary;
    updateGoogleAuthUI(st);
    setTimeout(() => {
      document.getElementById("licenseModal").style.display = "none";
    }, 950);
    return;
  }

  if (res.deviceLimitReached && gLim) {
    const txt = document.getElementById("googleDeviceLimitText");
    if (txt) {
      const devs = res.devicesSummary ? `\nالأجهزة المسجّلة: ${res.devicesSummary}` : "";
      txt.textContent = `وصلت للحد الأقصى (${res.activeDevices}/${res.maxDevices} أجهزة).${devs}`;
    }
    gLim.style.display = "block";
    setLicFeedback(res.message || "تم بلوغ الحد الأقصى للأجهزة", "#FBBF24");
    return;
  }

  setLicFeedback(res.message || "تعذر الدخول بحساب Google", "#FCA5A5");
}

async function signOutGoogleAccount() {
  await Sas4License.signOutCloud();
  _pendingGoogleIdToken = "";
  try {
    if (window.google && google.accounts && google.accounts.id) {
      google.accounts.id.disableAutoSelect();
    }
  } catch (_) {}
  const st = await Sas4License.status();
  currentLicStatus = st;
  const sum = document.getElementById("licSummary");
  if (sum) sum.textContent = st.summary;
  const setSum = document.getElementById("setLicSummary");
  if (setSum) setSum.textContent = st.summary;
  updateGoogleAuthUI(st);
  renderGoogleSignInButton();
  setLicFeedback("تم تسجيل الخروج من حساب Google.", "#94A3B8");
}

function copyDevCode() {
  if (!currentLicStatus || !currentLicStatus.device) return;
  haptic(18);
  const code = currentLicStatus.device;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(code).then(() => setLicFeedback("تم نسخ رمز الجهاز: " + code, "#4ADE80")).catch(() => {});
  } else {
    const ta = document.createElement("textarea");
    ta.value = code; document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); setLicFeedback("تم نسخ رمز الجهاز: " + code, "#4ADE80"); } catch (_) {}
    document.body.removeChild(ta);
  }
}

function requestKeyWhatsApp() {
  const ph = Sas4License.normalizePhone(document.getElementById("licPhoneInput")?.value || (currentLicStatus && currentLicStatus.phone) || "") || "غير مدخل";
  const dev = (currentLicStatus && currentLicStatus.device) || "";
  const txt = `أرغب بتفعيل / تجديد الاشتراك السحابي لتطبيق HARON NET SAS4.\nرقم موبايلي: ${ph}\nرمز الجهاز: ${dev}`;
  window.open(`https://wa.me/${LIC_VENDOR_WA}?text=${encodeURIComponent(txt)}`, "_blank");
}

async function submitLicenseKey(forceReplace = false) {
  const phone = (document.getElementById("licPhoneInput")?.value || "").trim();
  const key = (document.getElementById("licKeyInput")?.value || "").trim();
  const limBox = document.getElementById("licDeviceLimitBox");
  if (limBox) limBox.style.display = "none";
  setLicFeedback(forceReplace ? "جارٍ نقل الاشتراك لهذا الجهاز..." : "جارٍ التحقق من الاشتراك على السحابة...", "#38BDF8");

  const res = (_pendingGoogleIdToken && phone && key) ? await Sas4License.linkGoogleAccount(_pendingGoogleIdToken, phone, key, forceReplace) : await Sas4License.activate(key, phone, forceReplace);
  if (res.ok) {
    haptic(25);
    setLicFeedback(res.message || "تم تفعيل الاشتراك السحابي بنجاح", "#4ADE80");
    const st = await Sas4License.status();
    currentLicStatus = st;
    const sum = document.getElementById("licSummary");
    if (sum) sum.textContent = st.summary;
    const setSum = document.getElementById("setLicSummary");
    if (setSum) setSum.textContent = st.summary;
    setTimeout(() => {
      document.getElementById("licenseModal").style.display = "none";
    }, 900);
    return;
  }

  if (res.deviceLimitReached && limBox) {
    const txt = document.getElementById("licDeviceLimitText");
    if (txt) {
      const devs = res.devicesSummary ? `\nالأجهزة المسجّلة: ${res.devicesSummary}` : "";
      txt.textContent = `وصلت للحد الأقصى (${res.activeDevices}/${res.maxDevices} أجهزة).${devs}`;
    }
    limBox.style.display = "block";
    setLicFeedback(res.message || "تم بلوغ الحد الأقصى للأجهزة", "#FBBF24");
  } else {
    setLicFeedback(res.message || "فشل تفعيل الاشتراك", "#FCA5A5");
  }
}

let _webTrialPollBusy = false;
let _webTrialOpenUrl = "";

function toggleCloudTrialBox() {
  const box = document.getElementById("cloudTrialBox");
  if (!box) return;
  box.style.display = box.style.display === "none" ? "block" : "none";
}

function toggleWebWaTrialBox() {
  const wrap = document.getElementById("webWaTrialWrap");
  if (!wrap) return;
  wrap.style.display = wrap.style.display === "none" ? "block" : "none";
}

function buildWebWaTrialUrl(name, phone, code) {
  const msg = `طلب تفعيل تجربة مجانية (30 يوماً) — HARON NET SAS4 (Web)\nالاسم: ${name}\nالرقم: ${phone}\nكود الطلب: ${code}`;
  return `https://wa.me/${LIC_VENDOR_WA}?text=${encodeURIComponent(msg)}`;
}

function showWebTrialWaitState(info) {
  const box = document.getElementById("webTrialWaitBox");
  const ttl = document.getElementById("webTrialWaitTitle");
  const sub = document.getElementById("webTrialWaitSub");
  const reBtn = document.getElementById("webTrialReopenBtn");
  if (!box) return;
  if (info.mode === "whatsapp") {
    _webTrialOpenUrl = buildWebWaTrialUrl(info.name || "", info.phone || "", info.code || "");
    if (ttl) ttl.textContent = "⏳ طلبك بانتظار موافقة الإدارة عبر واتساب";
    if (sub) sub.textContent = "أرسل الرسالة الجاهزة في واتساب من رقمك الحقيقي، وفور موافقة الإدارة اضغط «فحص التفعيل الآن».";
    if (reBtn) reBtn.textContent = "💬 فتح واتساب لإرسال الطلب";
  } else {
    _webTrialOpenUrl = info.tgUrl || "";
    if (ttl) ttl.textContent = "⏳ بانتظار إرسال كود التأكيد في واتساب...";
    if (sub) sub.textContent = "اضغط زر الإرسال في واتساب دون تعديل الكود ثم ارجع لهذه الصفحة وسيُفتح تلقائياً.";
    if (reBtn) reBtn.textContent = "💬 فتح واتساب الآن";
  }
  box.style.display = "block";
}

function reopenWebTrialLink() {
  haptic(20);
  const pend = Sas4License.getPendingTrial();
  const url = _webTrialOpenUrl || (pend ? (pend.mode === "whatsapp" ? buildWebWaTrialUrl(pend.name, pend.phone, pend.code) : pend.tgUrl) : "");
  if (!url) return;
  window.open(url, "_blank");
}

async function applyWebTrialUnlock(msg) {
  haptic(25);
  setLicFeedback(msg || "تم تفعيل التجربة السحابية بنجاح", "#4ADE80");
  const wBox = document.getElementById("webTrialWaitBox");
  if (wBox) wBox.style.display = "none";
  const st = await Sas4License.status();
  currentLicStatus = st;
  const sum = document.getElementById("licSummary");
  if (sum) sum.textContent = st.summary;
  const setSum = document.getElementById("setLicSummary");
  if (setSum) setSum.textContent = st.summary;
  setTimeout(() => {
    const m = document.getElementById("licenseModal");
    if (m) m.style.display = "none";
  }, 900);
}

async function startWebVerifiedTrial(mode = "telegram") {
  haptic(20);
  const nm = (document.getElementById("licTrialName")?.value || "").trim();
  const ph = (document.getElementById("licTrialWaPhone")?.value || document.getElementById("licPhoneInput")?.value || "").trim();
  const btn = document.getElementById(mode === "whatsapp" ? "webWaTrialBtn" : "webTgTrialBtn");
  if (btn) btn.disabled = true;
  setLicFeedback(mode === "whatsapp" ? "جارٍ تسجيل طلب التجربة عبر واتساب..." : "جارٍ تجهيز التفعيل عبر واتساب...", "#38BDF8");

  const res = await Sas4License.startVerifiedTrial(nm, mode, ph);
  if (btn) btn.disabled = false;

  if (res.ok && res.restoredDirect) {
    await applyWebTrialUnlock(res.message);
    return;
  }
  if (res.ok) {
    const info = { code: res.sessionCode, mode, name: nm, phone: res.phone || ph, tgUrl: res.tgUrl || "" };
    showWebTrialWaitState(info);
    setLicFeedback(mode === "whatsapp" ? "افتح واتساب وأرسل الرسالة الجاهزة من رقمك الحقيقي." : "افتح واتساب وأرسل الكود الجاهز دون تعديل من رقمك الحقيقي.", "#38BDF8");
    const opened = _webTrialOpenUrl ? window.open(_webTrialOpenUrl, "_blank") : null;
    if (!opened && _webTrialOpenUrl) {
      setLicFeedback("اضغط على زر الفتح الأزرق أعلاه للانتقال إلى " + "واتساب", "#FBBF24");
    }
  } else {
    setLicFeedback(res.message || "تعذر بدء التجربة المجانية", "#FCA5A5");
  }
}

async function pollWebTrialNow(silentWaiting = false) {
  const pend = Sas4License.getPendingTrial();
  if (!pend || !pend.code || _webTrialPollBusy) return;
  _webTrialPollBusy = true;
  const chkBtn = document.getElementById("webTrialCheckBtn");
  if (chkBtn) chkBtn.disabled = true;
  if (!silentWaiting) setLicFeedback("جارٍ التحقق من التفعيل...", "#38BDF8");

  const res = await Sas4License.pollVerifiedTrial(pend.code);
  _webTrialPollBusy = false;
  if (chkBtn) chkBtn.disabled = false;

  if (res.ok) {
    await applyWebTrialUnlock(res.message);
  } else if (res.code === "WAITING_TG" || res.code === "WAITING_ADMIN") {
    if (!silentWaiting) setLicFeedback(res.message, "#FBBF24");
  } else {
    setLicFeedback(res.message || "تعذر التفعيل", "#FCA5A5");
    if (!Sas4License.getPendingTrial()) {
      const wBox = document.getElementById("webTrialWaitBox");
      if (wBox) wBox.style.display = "none";
    }
  }
}

async function submitCloudTrial() {
  return window.startWebWhatsappAutoTrial ? window.startWebWhatsappAutoTrial() : startWebVerifiedTrial("whatsapp");
}

function toggleWaylPayBox() {
  const box = document.getElementById("waylPayBox");
  if (!box) return;
  box.style.display = box.style.display === "none" ? "block" : "none";
  updateWaylPriceUI();
}

function setWaylMonths(m) {
  paySelMonths = m;
  updateWaylPriceUI();
}

function setWaylDevices(d) {
  paySelDevices = d;
  updateWaylPriceUI();
}

function updateWaylPriceUI() {
  const total = Sas4License.calculatePriceIqd(paySelMonths, paySelDevices);
  const el = document.getElementById("waylPriceSummary");
  if (el) {
    el.textContent = `الإجمالي: ${total.toLocaleString("en-US")} د.ع (${paySelMonths} شهر • ${paySelDevices} جهاز)`;
  }
  document.querySelectorAll("[data-wm]").forEach(b => {
    const on = Number(b.getAttribute("data-wm")) === paySelMonths;
    b.style.borderColor = on ? "#38BDF8" : "#1E293B";
    b.style.color = on ? "#38BDF8" : "#94A3B8";
  });
  document.querySelectorAll("[data-wd]").forEach(b => {
    const on = Number(b.getAttribute("data-wd")) === paySelDevices;
    b.style.borderColor = on ? "#34D399" : "#1E293B";
    b.style.color = on ? "#34D399" : "#94A3B8";
  });
}

async function startWaylPayment() {
  const ph = (document.getElementById("licPhoneInput")?.value || "").trim();
  const nm = (document.getElementById("licTrialName")?.value || "").trim();
  setLicFeedback("جارٍ إنشاء رابط الدفع الإلكتروني...", "#38BDF8");
  const res = await Sas4License.createWaylOrder(ph, nm, paySelMonths, paySelDevices);
  if (res.ok) {
    const chkBtn = document.getElementById("waylCheckBtn");
    if (chkBtn) chkBtn.style.display = "block";
    setLicFeedback("تم إنشاء الطلب — أكمل الدفع ثم اضغط «تحقق من إتمام الدفع»", "#4ADE80");
    window.open(res.paymentUrl, "_blank");
  } else {
    setLicFeedback(res.error || "تعذر إنشاء طلب الدفع", "#FCA5A5");
  }
}

async function checkWaylPaymentNow() {
  const pend = Sas4License.getPendingPayOrder();
  if (!pend || !pend.orderId) {
    setLicFeedback("لا يوجد طلب دفع قيد الانتظار.", "#FBBF24");
    return;
  }
  setLicFeedback("جارٍ التحقق من حالة الدفع...", "#38BDF8");
  const st = await Sas4License.checkWaylOrderStatus(pend.orderId, pend.phone);
  if (!st.ok) {
    setLicFeedback(st.error || "تعذر فحص الدفع", "#FCA5A5");
    return;
  }
  if (st.licenseKey) {
    const phEl = document.getElementById("licPhoneInput");
    const kEl = document.getElementById("licKeyInput");
    if (phEl) phEl.value = st.phone;
    if (kEl) kEl.value = st.licenseKey;
    setLicFeedback("تم تأكيد الدفع! جارٍ تفعيل المفتاح السحابي تلقائياً...", "#4ADE80");
    await submitLicenseKey(false);
  } else {
    setLicFeedback(`حالة الطلب الحالية: ${st.status} — أعد المحاولة بعد إكمال الدفع.`, "#FBBF24");
  }
}

async function enforceLicenseGate() {
  const st = await Sas4License.status();
  currentLicStatus = st;
  if (!st || !st.allowed) {
    if (typeof window.__haronStopLiveLoop === "function") window.__haronStopLiveLoop();
    document.documentElement.classList.remove("haron-auth-ok", "haron-has-session");
    if (window.HaronAppGate && typeof window.HaronAppGate.show === "function") {
      await window.HaronAppGate.show(st);
    } else {
      await openLicenseModal(false);
    }
    return false;
  }
  return true;
}

window.haronIsLicenseAllowed = async function () {
  try {
    if (typeof Sas4License === "undefined" || typeof Sas4License.status !== "function") return false;
    const st = await Sas4License.status();
    currentLicStatus = st;
    return Boolean(st && st.allowed);
  } catch (_) {
    return false;
  }
};

window.haronAssertLicenseForApi = async function () {
  const ok = await window.haronIsLicenseAllowed();
  if (!ok) {
    await enforceLicenseGate();
    return false;
  }
  return true;
};

let _licGateBound = false;
function initLicenseGate() {
  if (_licGateBound) return;
  _licGateBound = true;
  const origDoLogin = window.doLogin;
  if (typeof origDoLogin === "function") {
    window.doLogin = async function(silent = false) {
      if (!(await enforceLicenseGate())) return false;
      return origDoLogin.apply(this, arguments);
    };
  }
  const origRefresh = window.refreshAll;
  if (typeof origRefresh === "function") {
    window.refreshAll = async function() {
      if (!(await enforceLicenseGate())) return;
      return origRefresh.apply(this, arguments);
    };
  }
  const autoPollOnReturn = () => {
    const m = document.getElementById("licenseModal");
    if (!document.hidden && m && m.style.display === "flex" && Sas4License.getPendingTrial()) {
      pollWebTrialNow(true);
    }
  };
  document.addEventListener("visibilitychange", autoPollOnReturn);
  window.addEventListener("focus", autoPollOnReturn);

  (async () => {
    const ok = await enforceLicenseGate();
    if (ok) {
      try {
        const savedPortalUrl = localStorage.getItem("sas4_api_base") || localStorage.getItem("sas4_login_url") || "";
        const savedPortalUser = localStorage.getItem("sas4_user") || "";
        if (savedPortalUrl && savedPortalUser) {
          Sas4License.reportPortalLogin(savedPortalUrl, savedPortalUser).then(r => {
            if (r && r.revoked) {
              setLicFeedback(r.message, "#FCA5A5");
              enforceLicenseGate();
            }
          });
        }
      } catch (_) {}
      Sas4License.syncInBackground(false);
    }
  })();
}

if (document.readyState === "loading") {
  window.addEventListener("DOMContentLoaded", initLicenseGate);
} else {
  initLicenseGate();
}


// ==================== نافذة نظام المكافآت ودعوة الوكلاء على الويب ====================
(function captureUrlReferralParam() {
  try {
    const usp = new URLSearchParams(window.location.search || "");
    const raw = usp.get("ref") || usp.get("code") || "";
    if (raw && typeof Sas4License !== "undefined" && Sas4License.savePendingReferralCode) {
      Sas4License.savePendingReferralCode(raw);
    }
  } catch (_) {}
})();

async function openWebReferralModal() {
  let modal = document.getElementById("webReferralModal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "webReferralModal";
    modal.className = "modal-bg";
    modal.style.zIndex = "85";
    modal.onclick = (e) => { if (e.target === modal) modal.style.display = "none"; };
    modal.innerHTML = `
      <div class="card" style="width:100%;max-width:440px;max-height:90vh;overflow-y:auto">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
          <b style="font-size:16px">🎁 نظام المكافآت ودعوة الوكلاء</b>
          <button type="button" class="btn btn-sm btn-ghost" style="width:auto;padding:6px 12px" onclick="document.getElementById('webReferralModal').style.display='none'">إغلاق</button>
        </div>
        <div id="webReferralBody" class="meta">⏳ جاري تحميل بيانات المكافآت...</div>
      </div>`;
    document.body.appendChild(modal);
  }
  modal.style.display = "flex";
  const body = document.getElementById("webReferralBody");
  body.innerHTML = `<div class="box" style="text-align:center;color:#38BDF8">⏳ جاري تحميل رابط الدعوة وسجل مكافآتك...</div>`;

  if (typeof Sas4License !== "undefined" && Sas4License.syncInBackground) Sas4License.syncInBackground(true);
  const j = await Sas4License.fetchReferralInfo();
  if (!j || !j.ok) {
    body.innerHTML = `<div class="box" style="border-color:#F59E0B66;color:#FBBF24;text-align:center">${String((j && j.error) || "تعذر تحميل بيانات المكافآت").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]))}</div>`;
    return;
  }

  const code = j.referralCode || "—";
  const shareUrl = j.shareUrl || "";
  const refCount = Number(j.referralCount || 0);
  const daysEarned = Number(j.referralDaysEarned || 0);
  const pendCnt = Number(j.pendingCount || 0);
  const expStr = j.expiry || "—";
  const minSubs = Number(j.minSubscribers || 10);
  const waitDays = Number(j.waitDays || 5);
  const hist = Array.isArray(j.history) ? j.history : [];

  const shareTxt = `أنصحك بتجربة تطبيق HARON NET SAS4 لإدارة مشتركي الوطني FTTH وSAS4 وإيرثلنك باحترافية من هاتفك.\n\nحمّل التطبيق من رابط الدعوة الخاص بي:\n${shareUrl}\n\nكود الدعوة: ${code}`;
  const waHref = "https://wa.me/?text=" + encodeURIComponent(shareTxt);

  const histHtml = hist.length
    ? hist.map(h => `
      <div class="box" style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;margin-bottom:6px">
        <div>
          <b style="color:#F8FAFC;font-size:13px">👤 ${String(h.name || "وكيل جديد").replace(/</g, "&lt;")}</b>
          <div style="font-size:11px;color:#94A3B8;margin-top:2px">${String(h.date || "")} · ${Number(h.subscribersCount || 0)} مشترك</div>
        </div>
        <span style="background:#123524;color:#4ADE80;padding:4px 9px;border-radius:8px;font-size:12px;font-weight:800">+${Number(h.days || 30)} يوم</span>
      </div>`).join("")
    : `<div class="box" style="text-align:center;color:#94A3B8;font-size:12.5px">لا توجد مكافآت بعد — شارك رابطك الآن مع أول وكيل لتحصل على 30 يوماً مجاناً!</div>`;

  body.innerHTML = `
    <div class="box" style="border-color:#22C55E66">
      <b style="color:#4ADE80;font-size:14px">شارك التطبيق واربح شهراً مجاناً (+30 يوم) تلقائياً!</b>
      <div style="font-size:12px;color:#94A3B8;margin-top:5px;line-height:1.6">أرسل رابط الدعوة لأي وكيل إنترنت جديد. فور تثبيت التطبيق ودخوله إلى صفحته واستمراره ${waitDays} أيام، يُضاف 30 يوماً مجاناً تلقائياً إلى اشتراكك.</div>
    </div>

    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:10px">
      <div class="box" style="text-align:center;margin:0;padding:10px 6px"><b style="color:#38BDF8;font-size:18px">${refCount}</b><div style="font-size:11px;color:#94A3B8">المدعوون${pendCnt ? ` (+${pendCnt})` : ""}</div></div>
      <div class="box" style="text-align:center;margin:0;padding:10px 6px"><b style="color:#4ADE80;font-size:18px">+${daysEarned}</b><div style="font-size:11px;color:#94A3B8">أيام مجانية</div></div>
      <div class="box" style="text-align:center;margin:0;padding:10px 6px"><b style="color:#FBBF24;font-size:12.5px" dir="ltr">${expStr}</b><div style="font-size:11px;color:#94A3B8">انتهاء الاشتراك</div></div>
    </div>

    <div class="box" style="text-align:center">
      <div style="font-size:12px;color:#94A3B8">كود ورابط الدعوة الخاص بك</div>
      <div style="font-size:21px;font-weight:900;color:#38BDF8;letter-spacing:2px;font-family:monospace;margin:6px 0" dir="ltr">${code}</div>
      <div style="font-size:11px;color:#64748B;word-break:break-all;margin-bottom:10px" dir="ltr">${shareUrl}</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
        <a class="btn btn-sm" style="background:#123524;color:#4ADE80;border:1px solid #22C55E;text-align:center;text-decoration:none;display:flex;align-items:center;justify-content:center" href="${waHref}" target="_blank" rel="noopener">💬 مشاركة واتساب</a>
        <button type="button" class="btn btn-sm btn-ghost" style="border-color:#38BDF8;color:#38BDF8" onclick="navigator.clipboard?.writeText('${shareUrl.replace(/'/g, "")}');this.textContent='✓ تم النسخ'">📋 نسخ الرابط</button>
      </div>
    </div>

    ${!j.referralRewarded ? `
    <div class="box">
      <div style="font-size:12.5px;font-weight:700;margin-bottom:6px">هل دعاك وكيل آخر؟ أدخل كود الدعوة هنا</div>
      <input id="webManualRefInp" type="text" dir="ltr" placeholder="HRN-AB12CD" value="${Sas4License.getPendingReferralCode()}" style="text-align:center;font-family:monospace;font-weight:800;margin-bottom:8px">
      <div id="webManualRefMsg" style="font-size:12px;margin-bottom:6px;display:none"></div>
      <button type="button" class="btn btn-sm" onclick="submitWebManualRef()">✓ تفعيل كود الوكيل الداعي</button>
    </div>` : ""}

    <div style="font-size:11.5px;color:#94A3B8;background:#0B1220;border:1px solid #1E293B;border-radius:10px;padding:9px 11px;margin-bottom:10px;line-height:1.6">
      🛡 شروط الاحتساب التلقائي: وكيل جديد بصفحة حقيقية (${minSubs} مشتركين على الأقل) لم تُسجّل مسبقاً، مع نشاط فعلي لمدة ${waitDays} أيام.
    </div>

    <b style="font-size:13.5px;display:block;margin-bottom:6px">🏆 سجل المكافآت المضافة</b>
    ${histHtml}
  `;
}

async function submitWebManualRef() {
  const inp = document.getElementById("webManualRefInp");
  const msg = document.getElementById("webManualRefMsg");
  if (!inp || !msg) return;
  msg.style.display = "block";
  msg.style.color = "#38BDF8";
  msg.textContent = "⏳ جاري التحقق...";
  const res = await Sas4License.bindReferralCode(inp.value.trim());
  msg.style.color = res.ok ? "#4ADE80" : "#FCA5A5";
  msg.textContent = res.ok ? (res.message || "✓ تم ربط كود الدعوة بنجاح") : (res.error || "تعذر ربط الكود");
  if (res.ok && typeof allSubs !== "undefined" && allSubs.length > 0) {
    const pUrl = (typeof gs === "function" ? (gs("sas4_api_base") || gs("sas4_login_url")) : "") || "";
    const pUser = (typeof gs === "function" ? gs("sas4_user") : "") || "";
    if (pUrl && pUser) Sas4License.claimReferralIfEligible(pUrl, pUser, allSubs.length);
  }
}
window.openWebReferralModal = openWebReferralModal;
window.submitWebManualRef = submitWebManualRef;


// ==================== التفعيل الفوري بواتساب + البروكسي + التوثيق الإلزامي (Web) ====================
(function () {
  let _webTrialUrl = "";
  let _webTrialPollTimer = null;

  function setWaitUi(title, sub, btnLabel, showProxy) {
    const box = document.getElementById("webTrialWaitBox");
    const t = document.getElementById("webTrialWaitTitle");
    const s = document.getElementById("webTrialWaitSub");
    const b = document.getElementById("webTrialReopenBtn");
    const px = document.getElementById("webTgProxyBtn");
    if (box) box.style.display = "block";
    if (t) t.textContent = title;
    if (s) s.textContent = sub;
    if (b) b.textContent = btnLabel;
    if (px) px.style.display = (showProxy && Sas4License.cachedTgProxyUrl()) ? "block" : "none";
  }

  function startAutoPolling(code) {
    clearInterval(_webTrialPollTimer);
    _webTrialPollTimer = setInterval(() => window.pollWebTrialNow(true, code), 3500);
  }

  window.pollWebTrialNow = async function (silent = false, explicitCode = "") {
    const pend = Sas4License.getPendingTrial();
    const code = explicitCode || (pend && pend.code) || "";
    if (!code) return;
    const res = await Sas4License.pollVerifiedTrial(code);
    if (res && res.ok) {
      clearInterval(_webTrialPollTimer);
      if (typeof setLicFeedback === "function") setLicFeedback("✅ " + res.message, "#4ADE80");
      setTimeout(() => location.reload(), 900);
    } else if (!silent && res && res.message) {
      if (typeof setLicFeedback === "function") setLicFeedback(res.message, "#FBBF24");
    }
  };

  window.reopenWebTrialApp = function () {
    if (_webTrialUrl) window.open(_webTrialUrl, "_blank", "noopener");
  };

  window.openWebTgProxy = function () {
    const p = Sas4License.cachedTgProxyUrl();
    if (p) window.open(p, "_blank", "noopener");
  };

  window.startWebWhatsappAutoTrial = async function () {
    const nm = (document.getElementById("licTrialName")?.value || "").trim();
    const btn = document.getElementById("webWaAutoTrialBtn");
    if (btn) { btn.disabled = true; btn.textContent = "⏳ جاري تجهيز التفعيل الفوري..."; }
    const res = await Sas4License.startWhatsappAutoTrial(nm);
    if (btn) { btn.disabled = false; btn.textContent = "💬 تفعيل فوري عبر واتساب (30 يوم مجاناً · بدون VPN)"; }
    if (!res.ok) {
      if (typeof setLicFeedback === "function") setLicFeedback("❌ " + (res.message || "تعذر البدء"), "#FCA5A5");
      return;
    }
    if (res.restoredDirect) {
      if (typeof setLicFeedback === "function") setLicFeedback("✅ " + res.message, "#4ADE80");
      setTimeout(() => location.reload(), 900);
      return;
    }
    const waTarget = (res.waBotPhone || Sas4License.cachedWaBotPhone() || Sas4License.vendorWhatsApp || "9647750149398").replace(/\D/g, "");
    const msg = `TRIAL_${res.sessionCode}`;
    _webTrialUrl = `https://wa.me/${waTarget}?text=${encodeURIComponent(msg)}`;
    setWaitUi("⏳ بانتظار إرسال رسالة التأكيد في واتساب...", "اضغط «إرسال» في محادثة واتساب من رقمك العراقي ثم ارجع للمتصفح وسيُفعّل تلقائياً خلال ثانيتين.", "💬 فتح واتساب لإرسال الكود", false);
    startAutoPolling(res.sessionCode);
    window.open(_webTrialUrl, "_blank", "noopener");
  };

  window.startWebTelegramAutoTrial = async function () {
    const nm = (document.getElementById("licTrialName")?.value || "").trim();
    const btn = document.getElementById("webTgAutoTrialBtn");
    if (btn) { btn.disabled = true; btn.textContent = "⏳ جاري تجهيز رابط تيليغرام..."; }
    const res = await Sas4License.startVerifiedTrial(nm, "telegram", "");
    if (btn) { btn.disabled = false; btn.textContent = "✈️ تفعيل عبر بوت تيليغرام"; }
    if (!res.ok) {
      if (typeof setLicFeedback === "function") setLicFeedback("❌ " + (res.message || "تعذر البدء"), "#FCA5A5");
      return;
    }
    if (res.restoredDirect) {
      if (typeof setLicFeedback === "function") setLicFeedback("✅ " + res.message, "#4ADE80");
      setTimeout(() => location.reload(), 900);
      return;
    }
    _webTrialUrl = res.tgUrl || "";
    setWaitUi("⏳ بانتظار تأكيد رقمك في بوت تيليغرام...", "اضغط «تأكيد رقم هاتفي» داخل البوت ثم ارجع للمتصفح وسيُفعّل تلقائياً.", "✈️ فتح بوت تيليغرام مجدداً", true);
    startAutoPolling(res.sessionCode);
    if (_webTrialUrl) window.open(_webTrialUrl, "_blank", "noopener");
  };

  window.openWebReverifyModal = function (reasonMsg) {
    let m = document.getElementById("webReverifyModal");
    if (!m) {
      m = document.createElement("div");
      m.id = "webReverifyModal";
      m.className = "modal-bg";
      m.style.zIndex = "95";
      document.body.appendChild(m);
    }
    let rvCode = "", rvUrl = "", rvTimer = null;
    m.innerHTML = `<div class="card" style="width:min(94vw,430px);background:#0B0F17;border:1px solid #F59E0B88;border-radius:18px;padding:16px">
      <b style="font-size:16px;color:#FBBF24;display:block;margin-bottom:6px">🔒 توثيق رقم الهاتف مطلوب</b>
      <div style="font-size:12.5px;color:#CBD5E1;line-height:1.6;margin-bottom:12px">${reasonMsg || "يرجى تأكيد رقم هاتفك العراقي الحقيقي للمتابعة مع الحفاظ على كامل أيامك المتبقية ومفتاح اشتراكك."}</div>
      <div id="rvStatusMsg" class="status" style="display:none;margin-bottom:10px"></div>
      <button id="rvWaBtn" type="button" class="btn" style="background:#10B981;color:#042016;margin-bottom:8px">💬 تأكيد رقمي عبر واتساب (بدون VPN)</button>
      <button id="rvTgBtn" type="button" class="btn btn-ghost" style="display:none">تأكيد عبر واتساب</button>
      <button id="rvPollBtn" type="button" class="btn btn-sm btn-amber" style="display:none;width:100%" >🔄 فحص التوثيق الآن</button>
    </div>`;
    m.style.display = "flex";
    const st = m.querySelector("#rvStatusMsg");
    const showSt = (t, c) => { st.style.display = "block"; st.style.color = c; st.textContent = t; };
    const pollRv = async (silent) => {
      if (!rvCode) return;
      const r = await Sas4License.pollVerifiedTrial(rvCode);
      if (r && r.ok) { clearInterval(rvTimer); showSt("✅ تم توثيق رقمك بنجاح!", "#4ADE80"); setTimeout(() => location.reload(), 900); }
      else if (!silent && r && r.message) showSt(r.message, "#FBBF24");
    };
    m.querySelector("#rvPollBtn").onclick = () => pollRv(false);
    m.querySelector("#rvWaBtn").onclick = async () => {
      showSt("⏳ جاري تجهيز كود التوثيق عبر واتساب...", "#10B981");
      const r = await Sas4License.startPhoneReverify();
      if (!r.ok) return showSt("❌ " + r.message, "#FCA5A5");
      rvCode = r.sessionCode;
      const waTarget = (r.waBotPhone || Sas4License.cachedWaBotPhone() || Sas4License.vendorWhatsApp || "9647750149398").replace(/\D/g, "");
      rvUrl = `https://wa.me/${waTarget}?text=${encodeURIComponent("تأكيد رقم الهاتف — HARON NET SAS4\nكود الطلب: VERIFY_" + rvCode)}`;
      m.querySelector("#rvPollBtn").style.display = "block";
      showSt("أرسل الرسالة الجاهزة في واتساب من رقمك العراقي ثم ارجع هنا.", "#4ADE80");
      clearInterval(rvTimer); rvTimer = setInterval(() => pollRv(true), 3500);
      window.open(rvUrl, "_blank", "noopener");
    };
    m.querySelector("#rvTgBtn").onclick = async () => {
      showSt("⏳ جاري تجهيز رابط بوت تيليغرام...", "#38BDF8");
      const r = await Sas4License.startPhoneReverify();
      if (!r.ok) return showSt("❌ " + r.message, "#FCA5A5");
      rvCode = r.sessionCode;
      rvUrl = r.tgUrl;
      m.querySelector("#rvPollBtn").style.display = "block";
      showSt("اضغط «تأكيد رقم هاتفي» داخل بوت تيليغرام ثم ارجع هنا.", "#38BDF8");
      clearInterval(rvTimer); rvTimer = setInterval(() => pollRv(true), 3500);
      if (rvUrl) window.open(rvUrl, "_blank", "noopener");
    };
  };
})();


// ==================== قفل الهوية والتعرف التلقائي الشامل للويب (Smart Identity Lock) ====================
(function () {
  let _webIdentityProbed = false;

  function applyLockedStyle(el, locked) {
    if (!el) return;
    if (locked) {
      el.readOnly = true;
      el.disabled = true;
      el.style.background = "#111827";
      el.style.borderColor = "#1E3A5F";
      el.style.color = "#CBD5E1";
      el.style.opacity = "0.85";
      el.style.cursor = "not-allowed";
    } else {
      el.readOnly = false;
      el.disabled = false;
      el.style.background = "";
      el.style.borderColor = "";
      el.style.color = "";
      el.style.opacity = "";
      el.style.cursor = "";
    }
  }

  window.__haronLockWebPayFields = function () {
    if (typeof Sas4License === "undefined" || !Sas4License.isIdentityLocked) return;
    const locked = Sas4License.isIdentityLocked();
    const idInfo = Sas4License.getLockedIdentity();
    const payPh = document.getElementById("tgPayPhone");
    const payNm = document.getElementById("tgPayName");

    if (payPh) {
      if (locked && idInfo.phone) {
        if (payPh.value !== idInfo.phone) payPh.value = idInfo.phone;
        applyLockedStyle(payPh, true);
        const lbl = payPh.previousElementSibling;
        if (lbl && lbl.tagName === "LABEL") {
          lbl.textContent = "رقم الموبايل المسجّل (ثابت ومقفول 🔒)";
          lbl.style.color = "#38BDF8";
        }
      } else if (!locked && payPh.disabled) {
        applyLockedStyle(payPh, false);
      }
    }

    if (payNm) {
      if (locked && idInfo.name) {
        if (payNm.value !== idInfo.name) payNm.value = idInfo.name;
        applyLockedStyle(payNm, true);
        const lbl = payNm.previousElementSibling;
        if (lbl && lbl.tagName === "LABEL") {
          lbl.textContent = "اسم الوكيل / الشبكة (ثابت ومقفول 🔒)";
          lbl.style.color = "#38BDF8";
        }
      } else if (!locked && payNm.disabled) {
        applyLockedStyle(payNm, false);
      }
    }
  };

  window.__haronSyncWebIdentityUI = async function (allowClose = true) {
    if (typeof Sas4License === "undefined") return;
    const st = await Sas4License.status();

    // تثبيت الهوية تلقائياً بمجرد وجود سجل سحابي برقم موبايل موثّق
    if (st && st.cloud && st.phone && !String(st.phone).includes("@")) {
      const hint = st.allowed
        ? (st.isTrial ? "trial" : "active")
        : (st.isTrial ? "trial_expired" : "paid_expired");
      Sas4License.lockDeviceIdentity(st.phone, st.name || "", hint, st.expiry || "");
    }

    const locked = Sas4License.isIdentityLocked();
    const idInfo = Sas4License.getLockedIdentity();
    const curPhone = (locked && idInfo.phone)
      ? idInfo.phone
      : (st.phone && !String(st.phone).includes("@") ? st.phone : "");
    const curName = (locked && idInfo.name) ? idInfo.name : (st.name || "");
    const hint = idInfo.stateHint || "";
    const expStr = st.expiry || idInfo.expiryHint || "";

    // تحديث العنوان والوصف ديناميكياً وفق الحالات السبع
    const titleEl = document.getElementById("licModalTitle");
    const sumEl = document.getElementById("licSummary");
    if (titleEl) {
      if (st.state === "offline_expired") {
        titleEl.textContent = "مطلوب تجديد التحقق";
      } else if (hint === "suspended" && !st.allowed) {
        titleEl.textContent = "الحساب موقوف مؤقتاً";
      } else if ((st.state === "expired" && st.licensed) || hint === "paid_expired") {
        titleEl.textContent = "انتهى اشتراكك — جدّد للمتابعة";
      } else if ((st.state === "expired" && !st.licensed) || hint === "trial_expired") {
        titleEl.textContent = "انتهت الفترة التجريبية — فعّل اشتراكك";
      } else if (st.state === "trial") {
        titleEl.textContent = "التجربة المجانية مفعّلة";
      } else if (st.state === "licensed") {
        titleEl.textContent = "الاشتراك السحابي مفعّل";
      } else if (locked) {
        titleEl.textContent = "تفعيل وإدارة الاشتراك السحابي";
      } else {
        titleEl.textContent = "مرحباً بك في HARON NET SAS4";
      }
    }

    if (sumEl && !st.cloud && locked) {
      if (hint === "suspended") {
        sumEl.textContent = "تم إيقاف هذا الاشتراك من قِبل الإدارة. تواصل عبر واتساب للاستفسار.";
      } else if (hint === "paid_expired") {
        sumEl.textContent = `انتهت صلاحية اشتراكك${expStr ? " بتاريخ " + expStr : ""}. يمكنك التجديد الفوري بالبطاقة على نفس حسابك أو إدخال مفتاح التجديد.`;
      } else {
        sumEl.textContent = `انتهت تجربتك المجانية (30 يوماً)${expStr ? " بتاريخ " + expStr : ""}. اضغط الدفع بالبطاقة للتفعيل الفوري أو أدخل مفتاح الاشتراك.`;
      }
    }

    // إخفاء خيار التجربة المجانية تماماً للمستخدم المسجّل/التجريبي مسبقاً، وإظهاره فقط للجديد كلياً
    const trBtn = document.getElementById("licTrialToggleBtn");
    const tBox = document.getElementById("cloudTrialBox");
    if (locked || (st && st.allowed)) {
      if (trBtn) trBtn.style.display = "none";
      if (tBox) tBox.style.display = "none";
    } else {
      if (trBtn) trBtn.style.display = "block";
      if (tBox) tBox.style.display = "block";
    }

    // تعبئة وقفل حقل الرقم والاسم في نافذة التفعيل
    const phEl = document.getElementById("licPhoneInput");
    const phLbl = document.getElementById("licPhoneLabel");
    const nmWrap = document.getElementById("licLockedNameWrap");
    const nmEl = document.getElementById("licLockedNameInput");

    if (phEl) {
      if (locked && curPhone) {
        phEl.value = curPhone;
        applyLockedStyle(phEl, true);
        if (phLbl) {
          phLbl.textContent = "رقم الموبايل المسجّل بالاشتراك (ثابت ومقفول 🔒)";
          phLbl.style.color = "#38BDF8";
        }
      } else {
        applyLockedStyle(phEl, false);
        if (phLbl) {
          phLbl.textContent = "رقم الموبايل (مرتبط بالسحابة)";
          phLbl.style.color = "";
        }
      }
    }

    if (nmWrap && nmEl) {
      if (locked && curName) {
        nmEl.value = curName;
        nmWrap.style.display = "block";
      } else {
        nmWrap.style.display = "none";
      }
    }

    window.__haronLockWebPayFields();

    // فحص بصمة الجهاز في السحابة مرة واحدة عند الفتح للمستخدم غير المفعّل (Anti-Reset)
    if (!_webIdentityProbed && !st.allowed && !locked) {
      _webIdentityProbed = true;
      const probe = await Sas4License.probeDeviceIdentity();
      if (probe && probe.found) {
        if (probe.restoredDirect) {
          if (typeof setLicFeedback === "function") setLicFeedback("✅ تم استعادة اشتراكك تلقائياً", "#4ADE80");
          setTimeout(() => location.reload(), 800);
        } else {
          await window.__haronSyncWebIdentityUI(allowClose);
        }
      }
    }
  };

  if (typeof openLicenseModal === "function") {
    const __origOpenLicenseModal = openLicenseModal;
    openLicenseModal = async function (allowClose = true) {
      await __origOpenLicenseModal(allowClose);
      await window.__haronSyncWebIdentityUI(allowClose);
      // HARON_ACTIVE_SUB_ACTIVATE_STEP: للحساب المفعّل، افتح شاشة إدارة المفتاح والتجديد مباشرةً
      try {
        const st = currentLicStatus || (typeof Sas4License !== "undefined" ? await Sas4License.status() : null);
        const alreadyActive = Boolean(allowClose && st && (st.ok || st.allowed || st.state === "active" || st.state === "trial"));
        const lm = document.getElementById("licenseModal");
        const togBtn = document.getElementById("licTrialToggleBtn");
        if (togBtn) togBtn.style.display = "block";
        if (alreadyActive && lm) {
          if (typeof window.setWebOnboardingStep === "function") {
            window.setWebOnboardingStep("activate");
          } else {
            lm.setAttribute("data-step", "activate");
          }
          const ttl = document.getElementById("licModalTitle");
          const sub = document.getElementById("licOnbSub");
          if (ttl) ttl.textContent = "إدارة وتجديد الاشتراك";
          if (sub) sub.textContent = "أدخل مفتاح اشتراك جديد أو جدّد اشتراكك مباشرةً بالبطاقة أو عبر واتساب.";
        }
      } catch (_) {}
    };
  }

  // مراقبة أي إعادة رسم لبطاقة الدفع الفوري لتطبيق القفل فوراً دون تأخير
  if (typeof MutationObserver !== "undefined") {
    const startObs = () => {
      const target = document.getElementById("licenseModal") || document.body;
      if (!target) return;
      const obs = new MutationObserver(() => {
        if (document.getElementById("tgPayPhone") || document.getElementById("tgPayName")) {
          window.__haronLockWebPayFields();
        }
      });
      obs.observe(target, { childList: true, subtree: true });
    };
    if (document.readyState === "loading") {
      window.addEventListener("DOMContentLoaded", startObs);
    } else {
      startObs();
    }
  }
})();

try { if (typeof Sas4License === 'object' && Sas4License) Object.freeze(Sas4License); } catch (_) {}
