// HARON NET AGENT WEB — Closed-Tab Web Push Client
(function () {
  if (window.__haronAgentWebPushInit) return;
  window.__haronAgentWebPushInit = true;

  const WORKER = "https://haron-sas4-lic.haronmardin.workers.dev";
  const DISMISS_KEY = "haron_agent_push_prompt_dismissed_v1";

  function b64ToUint8(b64) {
    const pad = "=".repeat((4 - (b64.length % 4)) % 4);
    const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }

  async function resolveAgentCreds() {
    let phone = "", deviceId = "";
    try {
      if (typeof Sas4License !== "undefined" && typeof Sas4License.status === "function") {
        const st = await Sas4License.status();
        if (st && st.allowed) {
          phone = String(st.phone || "").trim();
          deviceId = String(st.device || "").trim();
        }
      }
    } catch (_) {}
    if (!phone && window.currentLicStatus && window.currentLicStatus.allowed) {
      phone = String(window.currentLicStatus.phone || "").trim();
      deviceId = deviceId || String(window.currentLicStatus.device || "").trim();
    }
    if (!phone) return null;
    let syncSecret = String(localStorage.getItem("haron_sub_sync_secret") || "").trim();
    if (!syncSecret) {
      try {
        const r = await fetch(WORKER + "/api/sub/agent/info", {
          method: "POST",
          headers: { "Content-Type": "application/json; charset=utf-8" },
          body: JSON.stringify({ phone, deviceId, syncSecret: "" }),
        });
        const j = await r.json().catch(() => null);
        if (j && j.ok && j.syncSecret) {
          syncSecret = String(j.syncSecret).trim();
          localStorage.setItem("haron_sub_sync_secret", syncSecret);
        }
      } catch (_) {}
    }
    return { phone, deviceId, syncSecret };
  }

  async function subscribeAndRegister(interactive = false) {
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      if (interactive && typeof toast === "function") toast("متصفحك لا يدعم الإشعارات الفورية (على الآيفون: أضف الموقع للشاشة الرئيسية أولاً)");
      return false;
    }
    let perm = Notification.permission;
    if (perm === "default" && interactive) {
      perm = await Notification.requestPermission();
    }
    if (perm !== "granted") {
      if (interactive && typeof toast === "function") toast("يرجى السماح بالإشعارات من إعدادات المتصفح");
      return false;
    }
    const creds = await resolveAgentCreds();
    if (!creds) return false;
    try {
      const reg = await navigator.serviceWorker.register("./push-sw.js", { scope: "./", updateViaCache: "none" });
      await navigator.serviceWorker.ready;
      const vr = await fetch(WORKER + "/api/push/vapid-key", { cache: "no-store" });
      const vj = await vr.json().catch(() => null);
      if (!vj || !vj.ok || !vj.publicKey) return false;

      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: b64ToUint8(vj.publicKey),
        });
      }
      const res = await fetch(WORKER + "/api/push/agent/register", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({
          phone: creds.phone,
          deviceId: creds.deviceId,
          syncSecret: creds.syncSecret,
          subscription: sub.toJSON(),
        }),
      });
      const out = await res.json().catch(() => null);
      if (out && out.ok) {
        hidePrompt();
        if (interactive && typeof toast === "function") toast("✓ تم تفعيل الإشعارات الفورية — ستصلك طلبات المشتركين حتى عند إغلاق المتصفح");
        return true;
      }
    } catch (_) {}
    return false;
  }

  function hidePrompt() {
    const el = document.getElementById("haronAgentPushBanner");
    if (el) el.remove();
  }

  function maybeShowPrompt() {
    if (!("Notification" in window) || !("PushManager" in window)) return;
    if (Notification.permission !== "default") return;
    if (sessionStorage.getItem(DISMISS_KEY) === "1") return;
    if (!document.documentElement.classList.contains("haron-auth-ok")) return;
    if (document.getElementById("haronAgentPushBanner")) return;
    const bar = document.createElement("div");
    bar.id = "haronAgentPushBanner";
    bar.style.cssText = "position:fixed;bottom:14px;left:50%;transform:translateX(-50%);z-index:10120;width:min(94vw,460px);background:#0F172A;color:#F8FAFC;border:1px solid rgba(56,189,248,.55);border-radius:16px;padding:11px 13px;box-shadow:0 14px 36px rgba(0,0,0,.55);display:flex;align-items:center;gap:10px;direction:rtl;font-size:12.5px;";
    bar.innerHTML = `
      <div style="flex:1;line-height:1.5">
        <b style="color:#38BDF8">🔔 الإشعارات الفورية للطلبات</b>
        <div style="color:#CBD5E1;font-size:11.5px">فعّلها لتصلك طلبات المشتركين فوراً حتى لو أغلقت المتصفح.</div>
      </div>
      <button type="button" id="haronAgentPushEnableBtn" style="background:#10B981;color:#041A12;border:none;border-radius:11px;padding:8px 12px;font-weight:800;font-size:12px;cursor:pointer;white-space:nowrap">تفعيل</button>
      <button type="button" id="haronAgentPushCloseBtn" style="background:transparent;border:none;color:#94A3B8;font-size:16px;cursor:pointer;padding:2px 4px">✕</button>
    `;
    document.body.appendChild(bar);
    document.getElementById("haronAgentPushEnableBtn").onclick = () => subscribeAndRegister(true);
    document.getElementById("haronAgentPushCloseBtn").onclick = () => {
      sessionStorage.setItem(DISMISS_KEY, "1");
      hidePrompt();
    };
  }

  window.HaronAgentWebPush = { enable: () => subscribeAndRegister(true), sync: () => subscribeAndRegister(false) };

  function boot() {
    setTimeout(() => {
      if (window.Notification && Notification.permission === "granted") subscribeAndRegister(false);
      else maybeShowPrompt();
    }, 2200);
    setTimeout(() => {
      if (window.Notification && Notification.permission === "granted") subscribeAndRegister(false);
      else maybeShowPrompt();
    }, 8000);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
