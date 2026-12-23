// HARON NET WEB — Smart Dual VPN Bridge Router v4 (Local Android/PC + Central HTTPS Tunnel for iPhone)
(function () {
  if (window.__haronVpnBridgeInstalled) return;
  window.__haronVpnBridgeInstalled = true;

  const DEFAULT_LOCAL_BRIDGE = "http://127.0.0.1:8788";
  const DEFAULT_CENTRAL_BRIDGE = ""; // يُعبّأ تلقائياً عبر ~/set-central-bridge.py برابط Cloudflare Tunnel
  const PRIVATE_IP_RE = /(?:https?:\/\/|https?%3A%2F%2F)(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|127\.)/i;
  const SAS_CLOUD_PROXY = "flat-flower-e68bsas4-proxy.haronmardin.workers.dev";
  const EL_CLOUD_PROXY = "/api/el/proxy";

  const origFetch = window.fetch.bind(window);
  let activeInfo = { base: "", mode: "", checkedAt: 0 };
  let probePromise = null;
  let authCache = { hdrs: null, at: 0 };

  function isIOSDevice() {
    const ua = navigator.userAgent || "";
    return /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  }

  function cleanBaseUrl(raw) {
    return String(raw || "").trim()
      .replace(/\/api\/el\/proxy\/?$/i, "")
      .replace(/\/sas-proxy\/?$/i, "")
      .replace(/\/proxy\/?$/i, "")
      .replace(/\/+$/, "");
  }

  function getCentralBase() {
    const custom = cleanBaseUrl(localStorage.getItem("haron_vpn_bridge_url") || localStorage.getItem("haron_el_proxy_url") || "");
    if (custom && !/^https?:\/\/(127\.0\.0\.1|localhost)/i.test(custom)) return custom;
    return cleanBaseUrl(DEFAULT_CENTRAL_BRIDGE);
  }

  function getLocalBase() {
    const custom = cleanBaseUrl(localStorage.getItem("haron_vpn_bridge_url") || "");
    if (custom && /^https?:\/\/(127\.0\.0\.1|localhost)/i.test(custom)) return custom;
    return DEFAULT_LOCAL_BRIDGE;
  }

  async function probeUrl(base, timeoutMs) {
    if (!base) return false;
    try {
      const ctl = new AbortController();
      const tm = setTimeout(() => ctl.abort(), timeoutMs);
      const r = await origFetch(base + "/health", { method: "GET", signal: ctl.signal, cache: "no-store" });
      clearTimeout(tm);
      return Boolean(r && r.ok);
    } catch {
      return false;
    }
  }

  async function resolveBridge(force = false) {
    const now = Date.now();
    if (!force && activeInfo.base && (now - activeInfo.checkedAt) < 15000) return activeInfo;
    if (!force && !activeInfo.base && (now - activeInfo.checkedAt) < 3500) return activeInfo;
    if (!force && probePromise) return probePromise;

    probePromise = (async () => {
      const ios = isIOSDevice();
      const localBase = getLocalBase();
      const centralBase = getCentralBase();

      // 1) على أندرويد/كمبيوتر: جرّب الجسر المحلي (تطبيق HARON NET أو Termux) أولاً
      if (!ios && await probeUrl(localBase, 950)) {
        activeInfo = { base: localBase, mode: "local", checkedAt: Date.now() };
        hideVpnBanner();
        return activeInfo;
      }

      // 2) على آيفون (مباشرةً) أو كخيار تلقائي عند غياب المحلي: استخدم الجسر المركزي HTTPS
      if (centralBase && await probeUrl(centralBase, 3000)) {
        activeInfo = { base: centralBase, mode: "central", checkedAt: Date.now() };
        hideVpnBanner();
        return activeInfo;
      }

      activeInfo = { base: "", mode: "", checkedAt: Date.now() };
      return activeInfo;
    })().finally(() => { probePromise = null; });

    return probePromise;
  }

  async function getAgentAuthHeaders() {
    const now = Date.now();
    if (authCache.hdrs && (now - authCache.at) < 45000) return authCache.hdrs;
    let phone = "", device = "", key = "";
    try {
      if (typeof Sas4License !== "undefined" && typeof Sas4License.status === "function") {
        const st = await Sas4License.status();
        if (st) {
          phone = String(st.phone || "").trim();
          device = String(st.device || "").trim();
          key = String(st.key || "").trim();
        }
      }
    } catch (_) {}
    if (!phone && window.currentLicStatus) {
      phone = String(window.currentLicStatus.phone || "").trim();
      device = device || String(window.currentLicStatus.device || "").trim();
      key = key || String(window.currentLicStatus.key || "").trim();
    }
    const out = {};
    if (phone) out["X-Bridge-Phone"] = phone;
    if (device) out["X-Bridge-Device"] = device;
    if (key) out["X-Bridge-Key"] = key;
    const savedSec = String(localStorage.getItem("haron_bridge_secret") || "").trim();
    if (savedSec) out["X-Bridge-Secret"] = savedSec;
    authCache = { hdrs: out, at: now };
    return out;
  }

  function extractHeadersMap(h) {
    const out = {};
    if (!h) return out;
    if (typeof Headers !== "undefined" && h instanceof Headers) {
      h.forEach((v, k) => { out[k.toLowerCase()] = v; });
    } else if (Array.isArray(h)) {
      h.forEach(([k, v]) => { out[String(k).toLowerCase()] = v; });
    } else if (typeof h === "object") {
      Object.entries(h).forEach(([k, v]) => { out[String(k).toLowerCase()] = v; });
    }
    return out;
  }

  function cloneInitWithHeaders(init, extraHdrs) {
    const next = Object.assign({}, init || {});
    const merged = {};
    if (next.headers) {
      if (typeof Headers !== "undefined" && next.headers instanceof Headers) {
        next.headers.forEach((v, k) => { merged[k] = v; });
      } else if (Array.isArray(next.headers)) {
        next.headers.forEach(([k, v]) => { merged[k] = v; });
      } else if (typeof next.headers === "object") {
        Object.assign(merged, next.headers);
      }
    }
    Object.assign(merged, extraHdrs || {});
    next.headers = merged;
    return next;
  }

  function hideVpnBanner() {
    const el = document.getElementById("haronVpnBridgeBanner");
    if (el) el.style.display = "none";
  }

  const directCache = Object.create(null);

  function extractDirectTarget(urlStr, targetHdr) {
    if (targetHdr && PRIVATE_IP_RE.test(targetHdr)) return targetHdr;
    try {
      const u = new URL(urlStr, typeof location !== "undefined" ? location.href : "https://localhost/");
      const qUrl = u.searchParams.get("url");
      if (qUrl && PRIVATE_IP_RE.test(qUrl)) return qUrl;
    } catch (_) {}
    return PRIVATE_IP_RE.test(urlStr) ? urlStr : "";
  }

  function buildDirectInit(init) {
    const next = Object.assign({}, init || {});
    const clean = {};
    if (next.headers) {
      const entries = (typeof Headers !== "undefined" && next.headers instanceof Headers)
        ? Array.from(next.headers.entries())
        : Array.isArray(next.headers) ? next.headers : Object.entries(next.headers);
      entries.forEach(([k, v]) => {
        const kl = String(k).toLowerCase();
        if (kl === "x-target-url" || kl === "x-proxy-target" || kl.startsWith("x-bridge-")) return;
        clean[k] = v;
      });
    }
    next.headers = clean;
    if (!next.mode) next.mode = "cors";
    return next;
  }

  async function fetchWithTimeout(url, init, timeoutMs) {
    const ctl = new AbortController();
    const tm = setTimeout(() => ctl.abort(), timeoutMs);
    const reqInit = Object.assign({}, init, { signal: ctl.signal });
    try {
      return await origFetch(url, reqInit);
    } finally {
      clearTimeout(tm);
    }
  }

  async function tryDirectPrivateFetch(directUrl, init) {
    if (!directUrl) return null;
    let originKey = directUrl;
    try { originKey = new URL(directUrl).origin; } catch (_) {}
    const now = Date.now();
    const cached = directCache[originKey];
    const directInit = buildDirectInit(init);
    const pageIsHttps = typeof location !== "undefined" && location.protocol === "https:";
    const targetIsHttp = /^http:\/\//i.test(directUrl);
    const httpsAlt = targetIsHttp ? directUrl.replace(/^http:\/\//i, "https://") : "";

    if (cached && (now - cached.at) < (cached.mode === "none" ? 12000 : 60000)) {
      if (cached.mode === "none") return null;
      const chosen = cached.mode === "https" && httpsAlt ? httpsAlt : directUrl;
      try {
        const resp = await fetchWithTimeout(chosen, directInit, 5000);
        if (resp) { hideVpnBanner(); return resp; }
      } catch (_) {
        delete directCache[originKey];
      }
    }

    // 1) محاولة الاتصال المباشر بالرابط الأصلي داخل الشبكة المحلية بصمت تام
    try {
      const resp = await fetchWithTimeout(directUrl, directInit, 3800);
      if (resp) {
        directCache[originKey] = { mode: targetIsHttp ? "http" : "https", at: Date.now() };
        hideVpnBanner();
        return resp;
      }
    } catch (_) {}

    // 2) إذا كانت الصفحة HTTPS والهدف HTTP، جرّب HTTPS المباشر على السيرفر الداخلي بصمت
    if (pageIsHttps && httpsAlt) {
      try {
        const resp2 = await fetchWithTimeout(httpsAlt, directInit, 2600);
        if (resp2) {
          directCache[originKey] = { mode: "https", at: Date.now() };
          hideVpnBanner();
          return resp2;
        }
      } catch (_) {}
    }

    directCache[originKey] = { mode: "none", at: Date.now() };
    return null;
  }

  function showVpnBanner(portalHint, isLanHttpsBlock = false) {
    if (typeof document === "undefined" || !document.body) return;
    let el = document.getElementById("haronVpnBridgeBanner");
    if (!el) {
      el = document.createElement("div");
      el.id = "haronVpnBridgeBanner";
      el.style.cssText = "position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:10150;width:min(94vw,520px);background:#172033;color:#F8FAFC;border:1px solid rgba(245,158,11,.6);border-radius:16px;padding:11px 13px;box-shadow:0 12px 32px rgba(0,0,0,.55);font-size:12px;line-height:1.65;direction:rtl;";
      document.body.appendChild(el);
    }
    const titleTxt = isLanHttpsBlock
      ? `⚠️ قيد متصفح HTTPS للشبكة الداخلية (${portalHint})`
      : `⚠️ بوابة داخلية / VPN (${portalHint})`;
    const hintMsg = isLanHttpsBlock
      ? "أنت على صفحة HTTPS بينما بوابة الشبكة الداخلية تعمل بـ HTTP، لذا يمنع متصفح الآيفون الاتصال المباشر أمنياً (Mixed Content). افتح البوابة عبر التطبيق المثبّت أو أضف رابط جسر الشبكة المحلي."
      : (isIOSDevice()
          ? "تعذر الاتصال المباشر بالسيرفر الداخلي كما أن الجسر المركزي غير مفعّل. تأكد من اتصالك بنفس الشبكة أو أضف رابط الجسر."
          : "تعذر الاتصال المباشر بهذه البوابة. تأكد من اتصالك بالشبكة الداخلية أو شغّل تطبيق HARON NET / الجسر.");
    let directOpenBtn = "";
    if (isLanHttpsBlock && /^https?:\/\//i.test(String(portalHint || ""))) {
      const originOnly = String(portalHint).replace(/(\/admin\/api\/.*|\/api\/.*)$/i, "/admin");
      directOpenBtn = `<a href="${originOnly}" target="_blank" rel="noopener" class="btn btn-sm btn-ghost" style="width:auto;padding:5px 11px;text-decoration:none">🌐 فتح مباشر</a>`;
    }
    el.style.display = "block";
    el.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
        <b style="color:#FBBF24;font-size:13px">${titleTxt}</b>
        <button type="button" onclick="document.getElementById('haronVpnBridgeBanner').style.display='none'" style="border:none;background:transparent;color:#94A3B8;font-size:16px;cursor:pointer">✕</button>
      </div>
      <div style="color:#CBD5E1">${hintMsg}</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">
        <button type="button" class="btn btn-sm btn-green" style="width:auto;padding:5px 11px" onclick="window.HaronVpnBridge.retry()">↻ إعادة المحاولة</button>
        ${directOpenBtn}
        <button type="button" class="btn btn-sm btn-ghost" style="width:auto;padding:5px 11px" onclick="window.HaronVpnBridge.configure()">⚙️ رابط الجسر</button>
      </div>`;
  }

  async function forwardThroughBridge(bridge, pathAndQuery, init) {
    if (bridge.mode === "central") {
      const authHdrs = await getAgentAuthHeaders();
      return origFetch(bridge.base + pathAndQuery, cloneInitWithHeaders(init, authHdrs));
    }
    return origFetch(bridge.base + pathAndQuery, init);
  }

  // === HARON_SUPERCELL_PUBLIC_SAS4_START ===
  const SC_OLD_RE = /https?:\/\/192\.168\.10\.100(?::\d+)?/ig;
  const SC_OLD_ENC_RE = /https?%3A%2F%2F192\.168\.10\.100(?:%3A\d+)?/ig;
  const SC_PUBLIC = "https://itpc.scn-wifi.com";
  function cleanPublicSas4Url(u) {
    let s = String(u || "").replace(SC_OLD_RE, SC_PUBLIC);
    s = s.replace(/\/#\/[^/?#]+(?=\/|$)/g, "");
    return s;
  }
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      const v = localStorage.getItem(k);
      if (v && v.includes("192.168.10.100")) {
        localStorage.setItem(k, v.replace(SC_OLD_RE, SC_PUBLIC).replace(/192\.168\.10\.100/g, "itpc.scn-wifi.com"));
      }
    }
  } catch (_) {}
  // === HARON_SUPERCELL_PUBLIC_SAS4_END ===

  window.fetch = async function (input, init) {
    let urlStr = typeof input === "string" ? input : (input && input.url ? input.url : "");
    const localBase = getLocalBase();
    const centralBase = getCentralBase();
    if (!urlStr || urlStr.startsWith(localBase) || (centralBase && urlStr.startsWith(centralBase))) {
      return origFetch(input, init);
    }

    // 1) إيرثلنك
    if (urlStr.includes(EL_CLOUD_PROXY)) {
      const b = await resolveBridge();
      if (b.base) return forwardThroughBridge(b, "/api/el/proxy", init);
      showVpnBanner("إيرثلنك");
      return origFetch(input, init);
    }

    // 2) أي بوابة SAS4 على IP داخلي (هالة سات، سوبرسيل، إلخ)
    const hdrs = extractHeadersMap(init && init.headers);
    let targetHdr = String(hdrs["x-target-url"] || hdrs["x-proxy-target"] || "").trim();
    if (typeof input === "string" && (input.includes("192.168.10.100") || /\/#\//.test(input))) {
      input = input
        .replace(SC_OLD_RE, SC_PUBLIC)
        .replace(SC_OLD_ENC_RE, encodeURIComponent(SC_PUBLIC))
        .replace(/\/#\/[^/?#]+(?=\/|$)/g, "");
      urlStr = input;
    }
    if (targetHdr && (targetHdr.includes("192.168.10.100") || /\/#\//.test(targetHdr))) {
      const fixedTarget = cleanPublicSas4Url(targetHdr);
      targetHdr = fixedTarget;
      const nextInit = Object.assign({}, init || {});
      const cleanedHdrs = {};
      if (nextInit.headers) {
        if (typeof Headers !== "undefined" && nextInit.headers instanceof Headers) {
          nextInit.headers.forEach((v, k) => { cleanedHdrs[k] = v; });
        } else if (Array.isArray(nextInit.headers)) {
          nextInit.headers.forEach(([k, v]) => { cleanedHdrs[k] = v; });
        } else if (typeof nextInit.headers === "object") {
          Object.assign(cleanedHdrs, nextInit.headers);
        }
      }
      Object.keys(cleanedHdrs).forEach((k) => {
        if (k.toLowerCase() === "x-target-url" || k.toLowerCase() === "x-proxy-target") {
          cleanedHdrs[k] = fixedTarget;
        }
      });
      nextInit.headers = cleanedHdrs;
      init = nextInit;
    }
    const isSasProxy = urlStr.includes(SAS_CLOUD_PROXY) || /\/proxy(?:\?|$)/i.test(urlStr);
    const hasPrivateTarget = PRIVATE_IP_RE.test(targetHdr) || PRIVATE_IP_RE.test(urlStr);

    if (hasPrivateTarget && (isSasProxy || PRIVATE_IP_RE.test(urlStr))) {
      const directTarget = extractDirectTarget(urlStr, targetHdr);

      // 1) اتصال مباشر بالشبكة الداخلية أولاً بصمت تام (بدون أي رسالة VPN وبدون Cloudflare)
      if (directTarget) {
        const directResp = await tryDirectPrivateFetch(directTarget, init);
        if (directResp) return directResp;
      }

      // 2) إن فشل الاتصال المباشر (أو حظره متصفح HTTPS)، جرّب الجسر المحلي أو المركزي بصمت
      const b = await resolveBridge();
      if (b.base) {
        const subPath = isSasProxy ? "/proxy" : ("/proxy?url=" + encodeURIComponent(urlStr));
        return forwardThroughBridge(b, subPath, init);
      }

      // 3) إرجاع رد سريع بدون انتظار مهلة Cloudflare وعرض تنبيه دقيق للسبب الحقيقي
      const isLanHttpsBlock = (typeof location !== "undefined" && location.protocol === "https:" && /^http:\/\//i.test(directTarget || ""));
      showVpnBanner(directTarget || targetHdr || "سيرفر داخلي", isLanHttpsBlock);
      return new Response(
        JSON.stringify({
          status: 503,
          message: isLanHttpsBlock
            ? "منع متصفح HTTPS الاتصال المباشر بـ HTTP الداخلي (" + (directTarget || "") + ")"
            : "تعذر الوصول المباشر إلى السيرفر الداخلي (" + (directTarget || "") + ")"
        }),
        { status: 503, headers: { "Content-Type": "application/json; charset=utf-8" } }
      );
    }

    // 3) تحويل تلقائي لأي بوابة أخرى تفشل على Cloudflare (502-530 أو انقطاع)
    if (isSasProxy && targetHdr) {
      try {
        const cloudResp = await origFetch(input, init);
        if (cloudResp && cloudResp.status >= 502 && cloudResp.status <= 530) {
          const b = await resolveBridge();
          if (b.base) return forwardThroughBridge(b, "/proxy", init);
          showVpnBanner(targetHdr);
        }
        return cloudResp;
      } catch (err) {
        const b = await resolveBridge();
        if (b.base) return forwardThroughBridge(b, "/proxy", init);
        throw err;
      }
    }

    return origFetch(input, init);
  };

  window.HaronVpnBridge = {
    isIOS: isIOSDevice,
    getCentralBase,
    getLocalBase,
    check: () => resolveBridge(true),
    retry: async () => {
      authCache = { hdrs: null, at: 0 };
      Object.keys(directCache).forEach((k) => { delete directCache[k]; });
      const b = await resolveBridge(true);
      if (b.base && typeof window.refreshAll === "function") window.refreshAll();
      else if (b.base && typeof window.doLogin === "function") window.doLogin(false);
    },
    configure: () => {
      const cur = localStorage.getItem("haron_vpn_bridge_url") || DEFAULT_CENTRAL_BRIDGE || "";
      const v = prompt("أدخل رابط جسر الـ VPN المركزي (HTTPS) أو اتركه فارغاً للوضع التلقائي:", cur);
      if (v === null) return;
      const clean = cleanBaseUrl(v);
      if (clean) localStorage.setItem("haron_vpn_bridge_url", clean);
      else localStorage.removeItem("haron_vpn_bridge_url");
      activeInfo = { base: "", mode: "", checkedAt: 0 };
      window.HaronVpnBridge.retry();
    }
  };
})();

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
