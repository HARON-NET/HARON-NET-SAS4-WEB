// HARON NET PRO WEB — Smart PWA Auto-Updater & Lightweight Error Telemetry (P1)
(function () {
  if (window.__haronPwaUpdaterP1) return;
  window.__haronPwaUpdaterP1 = true;

  const WORKER = "https://haron-sas4-lic.haronmardin.workers.dev";
  const VER_STORE = "haron_web_applied_ver";
  let lastCheckAt = 0;
  let bannerShown = false;
  let errSentCount = 0;

  function currentVer() {
    return String(window.__HARON_WEB_VER || localStorage.getItem(VER_STORE) || "").trim();
  }

  function showUpdateBanner(remoteVer) {
    if (bannerShown || document.getElementById("haronPwaUpdateBar")) return;
    bannerShown = true;
    const bar = document.createElement("div");
    bar.id = "haronPwaUpdateBar";
    bar.setAttribute("role", "status");
    bar.style.cssText = [
      "position:fixed", "left:50%", "top:max(12px,env(safe-area-inset-top,12px))",
      "transform:translateX(-50%)", "z-index:9999", "width:min(calc(100% - 24px), 420px)",
      "background:rgba(15,23,42,0.96)", "color:#F8FAFC", "border:1px solid rgba(56,189,248,0.45)",
      "border-radius:16px", "padding:10px 12px", "display:flex", "align-items:center",
      "justify-content:space-between", "gap:10px", "direction:rtl",
      "box-shadow:0 14px 36px rgba(0,0,0,0.45)", "backdrop-filter:blur(14px)",
      "-webkit-backdrop-filter:blur(14px)", "font-family:inherit", "font-size:13px"
    ].join(";");
    bar.innerHTML =
      '<div style="display:flex;align-items:center;gap:8px;min-width:0">' +
      '<span style="font-size:16px">✨</span>' +
      '<div style="line-height:1.35"><b style="display:block;font-size:13px">يتوفر تحديث جديد للمنصة</b>' +
      '<small style="color:#94A3B8;font-size:11px">تحسينات سرعة واستقرار فورية</small></div></div>' +
      '<button id="haronPwaReloadBtn" type="button" style="border:0;border-radius:10px;padding:7px 12px;' +
      'background:#38BDF8;color:#082F49;font-weight:800;font-size:12px;cursor:pointer;white-space:nowrap">تحديث الآن</button>';
    document.body.appendChild(bar);

    const btn = document.getElementById("haronPwaReloadBtn");
    if (btn) {
      btn.addEventListener("click", async () => {
        btn.disabled = true;
        btn.textContent = "جاري التحديث...";
        try { localStorage.setItem(VER_STORE, remoteVer); } catch (_) {}
        try {
          if ("caches" in window) {
            const ks = await caches.keys();
            await Promise.all(ks.map((k) => caches.delete(k)));
          }
          if ("serviceWorker" in navigator) {
            const regs = await navigator.serviceWorker.getRegistrations();
            await Promise.all(regs.map((r) => r.update().catch(() => {})));
          }
        } catch (_) {}
        const u = new URL(window.location.href);
        u.searchParams.set("_u", remoteVer);
        window.location.replace(u.toString());
      });
    }
  }

  async function checkForWebUpdate(force = false) {
    const now = Date.now();
    if (!force && now - lastCheckAt < 5 * 60 * 1000) return;
    lastCheckAt = now;
    try {
      const r = await fetch("./version.json?t=" + now, { cache: "no-store" });
      if (!r.ok) return;
      const j = await r.json().catch(() => null);
      const remoteVer = String((j && j.version) || "").trim();
      if (!remoteVer) return;
      const cur = currentVer();
      if (!cur) {
        try { localStorage.setItem(VER_STORE, remoteVer); } catch (_) {}
        return;
      }
      if (remoteVer !== cur) {
        showUpdateBanner(remoteVer);
      }
    } catch (_) {}
  }

  // إرسال أخطاء JS الحرجة فقط (بحد أقصى بلاغين بالجلسة لمنع أي إزعاج)
  function sendWebError(exc, stack) {
    if (errSentCount >= 2) return;
    const msg = String(exc || "").trim();
    if (!msg || /ResizeObserver|Script error\.?$/i.test(msg)) return;
    errSentCount++;
    try {
      const payload = JSON.stringify({
        platform: "web",
        appVersion: currentVer() || "web",
        device: String(navigator.userAgent || "").slice(0, 88),
        exception: msg.slice(0, 240),
        stackTop: String(stack || "").slice(0, 1000),
      });
      if (navigator.sendBeacon) {
        navigator.sendBeacon(WORKER + "/api/telemetry/crash", new Blob([payload], { type: "application/json" }));
      } else {
        fetch(WORKER + "/api/telemetry/crash", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: payload,
          keepalive: true,
        }).catch(() => {});
      }
    } catch (_) {}
  }

  window.addEventListener("error", (ev) => {
    if (ev && ev.message) {
      sendWebError(ev.message, (ev.error && ev.error.stack) || `${ev.filename || ""}:${ev.lineno || 0}`);
    }
  });
  window.addEventListener("unhandledrejection", (ev) => {
    const reason = ev && ev.reason;
    const msg = reason ? (reason.message || String(reason)) : "";
    const stk = reason && reason.stack ? reason.stack : "";
    if (msg) sendWebError("Promise: " + msg, stk);
  });

  // تنظيف باراميتر _u من العنوان بعد التحديث
  try {
    const curUrl = new URL(window.location.href);
    if (curUrl.searchParams.has("_u")) {
      curUrl.searchParams.delete("_u");
      window.history.replaceState({}, "", curUrl.toString());
    }
    if (window.__HARON_WEB_VER) localStorage.setItem(VER_STORE, String(window.__HARON_WEB_VER));
  } catch (_) {}

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") checkForWebUpdate(false);
  });
  setTimeout(() => checkForWebUpdate(true), 3500);
  setInterval(() => checkForWebUpdate(false), 15 * 60 * 1000);
})();
