// HARON NET WEB — Unified Local VPN Bridge Router v3 (Any VPN Portal + Auto-Fallback)
(function () {
  if (window.__haronVpnBridgeInstalled) return;
  window.__haronVpnBridgeInstalled = true;

  const DEFAULT_BRIDGE = "http://127.0.0.1:8788";
  const PRIVATE_IP_RE = /(?:https?:\/\/|https?%3A%2F%2F)(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|127\.)/i;
  const SAS_CLOUD_PROXY = "flat-flower-e68bsas4-proxy.haronmardin.workers.dev";
  const EL_CLOUD_PROXY = "/api/el/proxy";

  const origFetch = window.fetch.bind(window);
  let aliveAt = 0;
  let isAlive = false;
  let probePromise = null;

  function getBridgeBase() {
    const custom = String(localStorage.getItem("haron_vpn_bridge_url") || localStorage.getItem("haron_el_proxy_url") || "").trim();
    if (!custom) return DEFAULT_BRIDGE;
    return custom
      .replace(/\/api\/el\/proxy\/?$/i, "")
      .replace(/\/sas-proxy\/?$/i, "")
      .replace(/\/proxy\/?$/i, "")
      .replace(/\/+$/, "");
  }

  async function ensureBridgeAlive(force = false) {
    const base = getBridgeBase();
    const now = Date.now();
    if (!force && isAlive && (now - aliveAt) < 15000) return base;
    if (!force && !isAlive && (now - aliveAt) < 3500) return "";
    if (!force && probePromise) return probePromise;

    probePromise = (async () => {
      try {
        const ctl = new AbortController();
        const tm = setTimeout(() => ctl.abort(), 1600);
        const r = await origFetch(base + "/health", { method: "GET", signal: ctl.signal, cache: "no-store" });
        clearTimeout(tm);
        aliveAt = Date.now();
        isAlive = !!(r && r.ok);
        if (isAlive) hideVpnBanner();
        return isAlive ? base : "";
      } catch {
        aliveAt = Date.now();
        isAlive = false;
        return "";
      } finally {
        probePromise = null;
      }
    })();
    return probePromise;
  }

  function hideVpnBanner() {
    const el = document.getElementById("haronVpnBridgeBanner");
    if (el) el.style.display = "none";
  }

  function showVpnBanner(portalHint) {
    if (typeof document === "undefined" || !document.body) return;
    let el = document.getElementById("haronVpnBridgeBanner");
    if (!el) {
      el = document.createElement("div");
      el.id = "haronVpnBridgeBanner";
      el.style.cssText = "position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:10150;width:min(94vw,520px);background:#172033;color:#F8FAFC;border:1px solid rgba(245,158,11,.6);border-radius:16px;padding:11px 13px;box-shadow:0 12px 32px rgba(0,0,0,.55);font-size:12px;line-height:1.65;direction:rtl;";
      document.body.appendChild(el);
    }
    el.style.display = "block";
    el.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
        <b style="color:#FBBF24;font-size:13px">⚠️ هذه البوابة تحتاج VPN + الجسر المحلي (${portalHint})</b>
        <button type="button" onclick="document.getElementById('haronVpnBridgeBanner').style.display='none'" style="border:none;background:transparent;color:#94A3B8;font-size:16px;cursor:pointer">✕</button>
      </div>
      <div style="color:#CBD5E1">المتصفح لا يستطيع الوصول مباشرةً لسيرفرات الـ VPN الداخلية. شغّل الـ VPN ثم شغّل الجسر في Termux (<code dir="ltr">node ~/haron-vpn-bridge.mjs</code>) واضغط إعادة المحاولة.</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">
        <button type="button" class="btn btn-sm btn-green" style="width:auto;padding:5px 11px" onclick="window.HaronVpnBridge.retry()">↻ إعادة المحاولة</button>
        <button type="button" class="btn btn-sm btn-ghost" style="width:auto;padding:5px 11px" onclick="window.HaronVpnBridge.configure()">⚙️ رابط الجسر</button>
      </div>`;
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

  window.fetch = async function (input, init) {
    const urlStr = typeof input === "string" ? input : (input && input.url ? input.url : "");
    const baseNow = getBridgeBase();
    if (!urlStr || urlStr.startsWith(baseNow)) {
      return origFetch(input, init);
    }

    // 1) إيرثلنك (عبر VPN)
    if (urlStr.includes(EL_CLOUD_PROXY)) {
      const base = await ensureBridgeAlive();
      if (base) return origFetch(base + "/api/el/proxy", init);
      showVpnBanner("إيرثلنك");
      return origFetch(input, init);
    }

    // 2) أي بوابة SAS4 على IP داخلي (هالة سات، سوبرسيل، إلخ)
    const hdrs = extractHeadersMap(init && init.headers);
    const targetHdr = String(hdrs["x-target-url"] || hdrs["x-proxy-target"] || "").trim();
    const isSasProxy = urlStr.includes(SAS_CLOUD_PROXY) || /\/proxy(?:\?|$)/i.test(urlStr);
    const hasPrivateTarget = PRIVATE_IP_RE.test(targetHdr) || PRIVATE_IP_RE.test(urlStr);

    if (hasPrivateTarget && (isSasProxy || PRIVATE_IP_RE.test(urlStr))) {
      const base = await ensureBridgeAlive();
      if (base) {
        const nextUrl = isSasProxy ? (base + "/proxy") : (base + "/proxy?url=" + encodeURIComponent(urlStr));
        return origFetch(nextUrl, init);
      }
      showVpnBanner(targetHdr || "سيرفر VPN داخلي");
      return origFetch(input, init);
    }

    // 3) تحويل تلقائي لأي بوابة أخرى تمر عبر /proxy وتفشل على Cloudflare (502-530 أو انقطاع)
    if (isSasProxy && targetHdr) {
      try {
        const cloudResp = await origFetch(input, init);
        if (cloudResp && cloudResp.status >= 502 && cloudResp.status <= 530) {
          const base = await ensureBridgeAlive();
          if (base) return origFetch(base + "/proxy", init);
          showVpnBanner(targetHdr);
        }
        return cloudResp;
      } catch (err) {
        const base = await ensureBridgeAlive();
        if (base) return origFetch(base + "/proxy", init);
        throw err;
      }
    }

    return origFetch(input, init);
  };

  window.HaronVpnBridge = {
    getBase: getBridgeBase,
    check: () => ensureBridgeAlive(true),
    retry: async () => {
      const ok = await ensureBridgeAlive(true);
      if (ok && typeof window.refreshAll === "function") window.refreshAll();
      else if (ok && typeof window.doLogin === "function") window.doLogin(false);
    },
    configure: () => {
      const cur = localStorage.getItem("haron_vpn_bridge_url") || "";
      const v = prompt("أدخل رابط جسر الـ VPN (أو اتركه فارغاً للاستخدام المحلي 127.0.0.1:8788):", cur);
      if (v === null) return;
      const clean = String(v).trim();
      if (clean) localStorage.setItem("haron_vpn_bridge_url", clean);
      else localStorage.removeItem("haron_vpn_bridge_url");
      aliveAt = 0;
      window.HaronVpnBridge.retry();
    }
  };
})();
