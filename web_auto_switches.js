// HARON NET AGENT WEB — Smooth iOS Switches for Auto Expiry & Debt Alerts
(function () {
  if (window.__haronAgentAutoSwitches) return;
  window.__haronAgentAutoSwitches = true;
  const WORKER = "https://haron-sas4-lic.haronmardin.workers.dev";
  let state = { expiry: false, debt: false };

  function injectCss() {
    if (document.getElementById("haronIosSwitchCss")) return;
    const st = document.createElement("style");
    st.id = "haronIosSwitchCss";
    st.textContent = `
      .h-ios-sw{position:relative;display:inline-block;width:50px;height:30px;flex-shrink:0;cursor:pointer;-webkit-tap-highlight-color:transparent}
      .h-ios-sw input{opacity:0;width:0;height:0;position:absolute}
      .h-ios-track{position:absolute;inset:0;border-radius:999px;background:rgba(148,163,184,.38);transition:background .28s cubic-bezier(.4,0,.2,1)}
      .h-ios-knob{position:absolute;top:2px;left:2px;width:26px;height:26px;border-radius:50%;background:#fff;box-shadow:0 2px 6px rgba(0,0,0,.32);transition:transform .3s cubic-bezier(.34,1.56,.64,1)}
      .h-ios-sw input:checked + .h-ios-track{background:#34C759}
      .h-ios-sw input:checked + .h-ios-track .h-ios-knob{transform:translateX(20px)}
      .h-auto-fab{position:fixed;bottom:76px;left:14px;z-index:9980;background:linear-gradient(135deg,#0EA5E9,#2563EB);color:#fff;border:1px solid rgba(255,255,255,.22);border-radius:999px;padding:9px 14px;font-weight:800;font-size:12px;box-shadow:0 10px 26px rgba(14,165,233,.38);cursor:pointer;display:flex;align-items:center;gap:6px;direction:rtl}
      .h-auto-sheet{position:fixed;inset:0;z-index:10160;background:rgba(2,6,23,.65);backdrop-filter:blur(6px);display:flex;align-items:flex-end;justify-content:center;padding:12px}
      .h-auto-card{width:min(96vw,440px);background:#0F172A;color:#F8FAFC;border:1px solid rgba(148,163,184,.25);border-radius:22px;padding:16px;direction:rtl;box-shadow:0 20px 50px rgba(0,0,0,.6)}
      .h-auto-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px;border-radius:16px;background:rgba(30,41,59,.75);border:1px solid rgba(148,163,184,.14);margin-bottom:10px}
    `;
    document.head.appendChild(st);
  }

  async function getAuth() {
    let phone = "", deviceId = "";
    try {
      if (typeof window.haronGetCloudIdentity === "function") {
        const id = await window.haronGetCloudIdentity();
        if (id) { phone = String(id.phone || "").trim(); deviceId = String(id.deviceId || "").trim(); }
      }
    } catch (_) {}
    if (!phone) phone = String(localStorage.getItem("lic_cloud_phone") || "").trim();
    if (!deviceId) deviceId = String(localStorage.getItem("lic_device_id") || "").trim();
    const syncSecret = String(localStorage.getItem("haron_sub_sync_secret") || "").trim();
    return phone ? { phone, deviceId, syncSecret } : null;
  }

  async function loadRemote() {
    const auth = await getAuth();
    if (!auth) return;
    try {
      const r = await fetch(WORKER + "/api/sub/agent/auto-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({ ...auth, action: "get" }),
      });
      const j = await r.json().catch(() => null);
      if (j && j.ok && j.autoAlerts) state = { expiry: !!j.autoAlerts.expiry, debt: !!j.autoAlerts.debt };
    } catch (_) {}
  }

  async function saveRemote(patch) {
    const auth = await getAuth();
    if (!auth) return typeof toast === "function" && toast("يرجى تسجيل الدخول السحابي أولاً");
    const next = Object.assign({}, state, patch);
    try {
      const r = await fetch(WORKER + "/api/sub/agent/auto-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({ ...auth, action: "set", expiry: next.expiry, debt: next.debt }),
      });
      const j = await r.json().catch(() => null);
      if (j && j.ok) {
        state = { expiry: !!j.autoAlerts.expiry, debt: !!j.autoAlerts.debt };
        if (typeof toast === "function") toast("✓ تم حفظ إعداد التنبيه التلقائي بنجاح");
      }
    } catch (_) {}
  }

  function openSheet() {
    injectCss();
    const old = document.getElementById("haronAgentAutoModal");
    if (old) old.remove();
    const wrap = document.createElement("div");
    wrap.id = "haronAgentAutoModal";
    wrap.className = "h-auto-sheet";
    wrap.innerHTML = `
      <div class="h-auto-card">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px">
          <b style="font-size:15px">⚡ التنبيهات التلقائية للمشتركين</b>
          <button type="button" id="hAutoClose" style="background:transparent;border:none;color:#94A3B8;font-size:18px;cursor:pointer">✕</button>
        </div>
        <div class="h-auto-row">
          <div>
            <b style="font-size:13.5px;display:block">⏳ تنبيه قرب الانتهاء تلقائياً</b>
            <small style="color:#94A3B8;font-size:11.5px">إرسال إشعار فوري تلقائي لمن يتبقى له يومان فأقل</small>
          </div>
          <label class="h-ios-sw"><input type="checkbox" id="hSwExp" ${state.expiry ? "checked" : ""}><span class="h-ios-track"><span class="h-ios-knob"></span></span></label>
        </div>
        <div class="h-auto-row">
          <div>
            <b style="font-size:13.5px;display:block">💳 تنبيه المديونية تلقائياً</b>
            <small style="color:#94A3B8;font-size:11.5px">إرسال تذكير فوري تلقائي لأصحاب الديون (مرة كل 24 ساعة)</small>
          </div>
          <label class="h-ios-sw"><input type="checkbox" id="hSwDebt" ${state.debt ? "checked" : ""}><span class="h-ios-track"><span class="h-ios-knob"></span></span></label>
        </div>
      </div>
    `;
    wrap.addEventListener("click", (e) => { if (e.target === wrap) wrap.remove(); });
    document.body.appendChild(wrap);
    document.getElementById("hAutoClose").onclick = () => wrap.remove();
    document.getElementById("hSwExp").onchange = (e) => saveRemote({ expiry: e.target.checked });
    document.getElementById("hSwDebt").onchange = (e) => saveRemote({ debt: e.target.checked });
  }

  function ensureFab() {
    if (!document.documentElement.classList.contains("haron-auth-ok")) return;
    injectCss();
    if (!document.getElementById("haronAgentAutoFab")) {
      const btn = document.createElement("button");
      btn.id = "haronAgentAutoFab";
      btn.type = "button";
      btn.className = "h-auto-fab";
      btn.innerHTML = "⚡ تنبيه تلقائي";
      btn.onclick = () => { loadRemote().then(openSheet); };
      document.body.appendChild(btn);
      loadRemote();
    }
  }

  window.HaronAgentAutoAlerts = { open: openSheet };
  setTimeout(ensureFab, 2500);
  setInterval(ensureFab, 8000);
})();
