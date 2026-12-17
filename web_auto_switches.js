// HARON NET AGENT WEB — Smooth iOS Auto-Alert Switches Embedded Inside Debtors/Expiring Modal
(function () {
  if (window.__haronAgentAutoSwitchesV2) return;
  window.__haronAgentAutoSwitchesV2 = true;

  const WORKER = "https://haron-sas4-lic.haronmardin.workers.dev";
  const CANDIDATE_IDS = ["waCfgDays", "waCfgAgent", "waCfgExpTpl", "waCfgRenTpl"];
  let state = { expiry: false, debt: false };
  let loadedOnce = false;
  let rafPending = false;

  // إزالة أي زر عائم قديم إن وُجد
  const oldFab = document.getElementById("haronAgentAutoFab");
  if (oldFab) oldFab.remove();

  function injectCss() {
    if (document.getElementById("haronIosSwitchCssV2")) return;
    const st = document.createElement("style");
    st.id = "haronIosSwitchCssV2";
    st.textContent = `
      .h-ios-sw{position:relative;display:inline-block;width:50px;height:30px;flex-shrink:0;cursor:pointer;-webkit-tap-highlight-color:transparent}
      .h-ios-sw input{opacity:0;width:0;height:0;position:absolute}
      .h-ios-track{position:absolute;inset:0;border-radius:999px;background:rgba(148,163,184,.38);transition:background .28s cubic-bezier(.4,0,.2,1)}
      .h-ios-knob{position:absolute;top:2px;left:2px;width:26px;height:26px;border-radius:50%;background:#fff;box-shadow:0 2px 6px rgba(0,0,0,.32);transition:transform .3s cubic-bezier(.34,1.56,.64,1)}
      .h-ios-sw input:checked + .h-ios-track{background:#34C759}
      .h-ios-sw input:checked + .h-ios-track .h-ios-knob{transform:translateX(20px)}
      .h-auto-embedded{margin:0 0 12px 0;padding:11px 12px;border-radius:16px;background:rgba(15,23,42,.55);border:1px solid rgba(56,189,248,.28);direction:rtl}
      .h-auto-emb-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;font-size:12.5px;font-weight:800;color:#38BDF8}
      .h-auto-emb-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 10px;border-radius:12px;background:rgba(30,41,59,.62);border:1px solid rgba(148,163,184,.14);margin-top:7px}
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
    if (!phone) phone = String(localStorage.getItem("lic_cloud_phone") || localStorage.getItem("cloud_phone") || "").trim();
    if (!deviceId) deviceId = String(localStorage.getItem("lic_device_id") || "").trim();
    const syncSecret = String(localStorage.getItem("haron_sub_sync_secret") || "").trim();
    return phone ? { phone, deviceId, syncSecret } : null;
  }

  function syncDomCheckboxes() {
    const swExp = document.getElementById("hEmbSwExp");
    const swDebt = document.getElementById("hEmbSwDebt");
    if (swExp) swExp.checked = !!state.expiry;
    if (swDebt) swDebt.checked = !!state.debt;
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
      if (j && j.ok && j.autoAlerts) {
        state = { expiry: !!j.autoAlerts.expiry, debt: !!j.autoAlerts.debt };
        loadedOnce = true;
        syncDomCheckboxes();
      }
    } catch (_) {}
  }

  async function saveRemote(patch) {
    const auth = await getAuth();
    if (!auth) {
      if (typeof toast === "function") toast("يرجى تسجيل الدخول السحابي أولاً");
      syncDomCheckboxes();
      return;
    }
    const next = Object.assign({}, state, patch);
    try {
      const r = await fetch(WORKER + "/api/sub/agent/auto-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({ ...auth, action: "set", expiry: next.expiry, debt: next.debt }),
      });
      const j = await r.json().catch(() => null);
      if (j && j.ok && j.autoAlerts) {
        state = { expiry: !!j.autoAlerts.expiry, debt: !!j.autoAlerts.debt };
        syncDomCheckboxes();
        if (typeof toast === "function") toast("✓ تم حفظ إعداد التنبيه التلقائي بنجاح");
      } else {
        syncDomCheckboxes();
      }
    } catch (_) {
      syncDomCheckboxes();
    }
  }

  function findAlertsModalBody() {
    for (const cid of CANDIDATE_IDS) {
      const el = document.getElementById(cid);
      if (!el || el.offsetParent === null) continue;
      const body = el.querySelector(".modal-body, .sheet-body, .wa-body, [id*='body' i]") || el;
      if (body && body.offsetParent !== null) return body;
    }
    const modals = document.querySelectorAll("[class*='modal' i], [class*='sheet' i], [id*='modal' i], [id*='wa' i]");
    for (const m of modals) {
      if (m.offsetParent === null) continue;
      const cs = getComputedStyle(m);
      if (cs.position !== "fixed" && !m.closest("[style*='fixed']")) continue;
      const txt = m.textContent || "";
      if (txt.includes("المديونين") && txt.includes("قرب الانتهاء") && (txt.includes("قوالب") || txt.includes("واتساب"))) {
        return m.querySelector(".modal-body, .sheet-body, [id*='body' i]") || m;
      }
    }
    return null;
  }

  function mountInsideModal() {
    const host = findAlertsModalBody();
    if (!host) return;
    injectCss();
    let box = document.getElementById("haronAutoEmbeddedBox");
    if (box && host.contains(box)) {
      syncDomCheckboxes();
      return;
    }
    if (box) box.remove();
    box = document.createElement("div");
    box.id = "haronAutoEmbeddedBox";
    box.className = "h-auto-embedded";
    box.innerHTML = `
      <div class="h-auto-emb-head">
        <span>⚡ التنبيهات التلقائية (عند المزامنة)</span>
      </div>
      <div class="h-auto-emb-row">
        <div>
          <b style="font-size:13px;display:block;color:#F8FAFC">⏳ تنبيه قرب الانتهاء تلقائياً</b>
          <small style="color:#94A3B8;font-size:11px">إشعار فوري تلقائي لمن يتبقى له يومان فأقل</small>
        </div>
        <label class="h-ios-sw"><input type="checkbox" id="hEmbSwExp" ${state.expiry ? "checked" : ""}><span class="h-ios-track"><span class="h-ios-knob"></span></span></label>
      </div>
      <div class="h-auto-emb-row">
        <div>
          <b style="font-size:13px;display:block;color:#F8FAFC">💳 تنبيه المديونية تلقائياً</b>
          <small style="color:#94A3B8;font-size:11px">تذكير فوري تلقائي لأصحاب الديون (مرة كل 24 ساعة)</small>
        </div>
        <label class="h-ios-sw"><input type="checkbox" id="hEmbSwDebt" ${state.debt ? "checked" : ""}><span class="h-ios-track"><span class="h-ios-knob"></span></span></label>
      </div>
    `;
    host.insertBefore(box, host.firstChild);
    document.getElementById("hEmbSwExp").onchange = (e) => saveRemote({ expiry: e.target.checked });
    document.getElementById("hEmbSwDebt").onchange = (e) => saveRemote({ debt: e.target.checked });
    if (!loadedOnce) loadRemote();
  }

  function scheduleMount() {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(() => {
      rafPending = false;
      mountInsideModal();
    });
  }

  // ربط دالة فتح نافذة التنبيهات + مراقبة إعادة الرسم داخل النافذة
  function hookOpener() {
    if (typeof window.openWebWhatsAppQueueModal === "function" && !window.openWebWhatsAppQueueModal.__haronAutoHooked) {
      const orig = window.openWebWhatsAppQueueModal;
      const wrapped = function () {
        const ret = orig.apply(this, arguments);
        loadRemote();
        setTimeout(mountInsideModal, 60);
        setTimeout(mountInsideModal, 250);
        return ret;
      };
      wrapped.__haronAutoHooked = true;
      window.openWebWhatsAppQueueModal = wrapped;
    }
  }

  hookOpener();
  setTimeout(hookOpener, 1200);
  const obs = new MutationObserver(scheduleMount);
  if (document.body) obs.observe(document.body, { childList: true, subtree: true });
})();
