// HARON NET PRO — Clean Standalone First-Screen App Gate
// يخفي قسم الشركات وتسجيل الدخول للصفحة بالكامل حتى يسجل الوكيل دخوله للتطبيق
(function () {
  if (window.__haronCleanAppGateInit) return;
  window.__haronCleanAppGateInit = true;

  const STYLE_ID = "haronCleanGateStyle";
  const GATE_ID = "haronAppGateView";
  let _pollBusy = false;
  let _waOpenUrl = "";
  let _gateActive = false;

  function injectStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const st = document.createElement("style");
    st.id = STYLE_ID;
    st.textContent = `
      body.haron-gate-pending #loginView,
      body.haron-gate-pending #appView,
      body.haron-gate-locked #loginView,
      body.haron-gate-locked #licenseModal,
      body.haron-gate-locked #appView {
        display: none !important;
      }
      #${GATE_ID} {
        width: 100%;
        max-width: 480px;
        margin: 14px auto 28px;
        padding: 0 2px;
        direction: rtl;
        box-sizing: border-box;
      }
      .hg-shell {
        background: var(--m-card, #111927);
        border: 1px solid var(--m-border, #223044);
        border-radius: 26px;
        padding: 18px 16px 16px;
        box-shadow: 0 18px 42px rgba(0, 0, 0, 0.35);
      }
      .hg-head {
        margin-bottom: 14px;
      }
      .hg-title {
        font-size: 20px;
        font-weight: 900;
        color: var(--m-text, #F8FAFC);
        margin: 0 0 4px;
      }
      .hg-sub {
        font-size: 12.5px;
        color: var(--m-muted, #94A3B8);
        line-height: 1.6;
        margin: 0;
      }
      .hg-trial-card {
        background: linear-gradient(135deg, rgba(16, 185, 129, 0.16), rgba(6, 78, 59, 0.24));
        border: 1px solid rgba(52, 211, 153, 0.45);
        border-radius: 20px;
        padding: 14px;
        margin-bottom: 14px;
      }
      .hg-trial-top {
        display: flex;
        align-items: center;
        gap: 11px;
        margin-bottom: 11px;
      }
      .hg-trial-ic {
        width: 42px;
        height: 42px;
        border-radius: 14px;
        background: rgba(16, 185, 129, 0.2);
        color: #34D399;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 20px;
        flex-shrink: 0;
      }
      .hg-card {
        background: var(--m-surface, rgba(15, 23, 42, 0.65));
        border: 1px solid var(--m-border, #223044);
        border-radius: 20px;
        padding: 14px;
        margin-bottom: 12px;
      }
      .hg-card-title {
        font-size: 14.5px;
        font-weight: 800;
        color: var(--m-text, #F8FAFC);
        margin: 0 0 10px;
      }
      .hg-lbl {
        display: block;
        font-size: 12px;
        font-weight: 700;
        color: var(--m-muted, #94A3B8);
        margin: 0 0 5px;
      }
      .hg-inp {
        width: 100%;
        box-sizing: border-box;
        background: var(--m-field, #0B1220);
        color: var(--m-text, #F8FAFC);
        border: 1px solid var(--m-border, #263549);
        border-radius: 13px;
        padding: 12px 13px;
        font-size: 14.5px;
        font-family: inherit;
        margin-bottom: 10px;
        outline: none;
      }
      .hg-inp:focus {
        border-color: #38BDF8;
      }
      .hg-btn {
        width: 100%;
        border: none;
        border-radius: 14px;
        padding: 12px 14px;
        font-size: 14.5px;
        font-weight: 800;
        font-family: inherit;
        cursor: pointer;
        transition: opacity .15s ease, transform .1s ease;
      }
      .hg-btn:active { transform: scale(0.985); }
      .hg-btn:disabled { opacity: 0.6; cursor: not-allowed; }
      .hg-btn-green { background: #10B981; color: #041A12; }
      .hg-btn-sky { background: linear-gradient(135deg, #38BDF8, #2DD4BF); color: #041826; }
      .hg-btn-amber { background: rgba(245, 158, 11, 0.18); color: #FBBF24; border: 1px solid rgba(251, 191, 36, 0.45); }
      .hg-btn-ghost { background: transparent; color: var(--m-text, #E2E8F0); border: 1px solid var(--m-border, #2B3A4E); }
      .hg-msg {
        display: none;
        font-size: 12.5px;
        font-weight: 700;
        line-height: 1.55;
        margin: 8px 0 0;
        padding: 9px 11px;
        border-radius: 12px;
        background: rgba(15, 23, 42, 0.65);
        border: 1px solid rgba(148, 163, 184, 0.25);
        white-space: pre-line;
      }
      .hg-wait {
        display: none;
        margin-top: 10px;
        padding: 11px;
        border-radius: 14px;
        background: rgba(14, 165, 233, 0.12);
        border: 1px solid rgba(56, 189, 248, 0.4);
      }
      .hg-dev {
        text-align: center;
        font-size: 11.5px;
        color: var(--m-muted, #94A3B8);
        padding-top: 4px;
        cursor: pointer;
      }
    `;
    (document.head || document.documentElement).appendChild(st);
  }

  function setBoxMsg(id, text, color) {
    const el = document.getElementById(id);
    if (!el) return;
    if (!text) {
      el.style.display = "none";
      el.textContent = "";
      return;
    }
    el.style.display = "block";
    el.style.color = color || "#E2E8F0";
    el.style.borderColor = color || "rgba(148,163,184,0.3)";
    el.textContent = text;
  }

  function isCloudAllowed(st) {
    return Boolean(st && st.allowed && (st.cloud || st.licensed));
  }

  async function safeStatus() {
    if (typeof Sas4License === "undefined" || typeof Sas4License.status !== "function") {
      return { state: "unregistered", allowed: false, cloud: false, device: "—" };
    }
    try {
      const st = await Promise.race([
        Sas4License.status(),
        new Promise((res) => setTimeout(() => res({ state: "timeout", allowed: false, cloud: false, device: "—" }), 2500))
      ]);
      return st || { state: "unregistered", allowed: false, cloud: false, device: "—" };
    } catch (_) {
      return { state: "unregistered", allowed: false, cloud: false, device: "—" };
    }
  }

  function markGateReady() {
    window.__haronGateReady = true;
    document.documentElement.classList.remove("haron-preboot");
    const rb = document.getElementById("haronPrebootRetry");
    if (rb) rb.remove();
  }

  function unlockGate() {
    _gateActive = false;
    document.documentElement.classList.add("haron-auth-ok");
    markGateReady();
    document.body.classList.remove("haron-gate-pending", "haron-gate-locked");
    const existing = document.getElementById(GATE_ID);
    if (existing) existing.remove();
  }

  function renderGate(st) {
    _gateActive = true;
    document.documentElement.classList.remove("haron-auth-ok");
    markGateReady();
    document.body.classList.remove("haron-gate-pending");
    document.body.classList.add("haron-gate-locked");

    let host = document.getElementById(GATE_ID);
    if (!host) {
      host = document.createElement("div");
      host.id = GATE_ID;
      const loginView = document.getElementById("loginView");
      if (loginView && loginView.parentElement) {
        loginView.parentElement.insertBefore(host, loginView);
      } else {
        document.body.appendChild(host);
      }
    }

    const savedPh = (st && st.phone && !String(st.phone).includes("@")) ? String(st.phone) : "";
    const devTxt = (st && st.device) ? String(st.device) : "—";

    host.innerHTML = `
      <div class="hg-shell">
        <div class="hg-head">
          <h2 class="hg-title">الدخول إلى تطبيق HARON NET PRO</h2>
          <p class="hg-sub">فعّل تجربتك المجانية 30 يوماً، أو سجّل الدخول بمفتاح الاشتراك، أو استعد أيامك المتبقية بالكود التجريبي.</p>
        </div>

        <!-- 1) بطاقة تجربة مجانية 30 يوم -->
        <div class="hg-trial-card">
          <div class="hg-trial-top">
            <div class="hg-trial-ic">🎁</div>
            <div style="min-width:0;flex:1">
              <div style="font-size:15.5px;font-weight:900;color:#34D399">تجربة مجانية 30 يوماً</div>
              <div style="font-size:12px;color:var(--m-text-sub,#CBD5E1);margin-top:2px">تفعيل فوري عبر واتساب والحصول على كود التجربة الخاص بك</div>
            </div>
          </div>
          <button id="hgWaTrialBtn" type="button" class="hg-btn hg-btn-green">💬 الحصول على 30 يوم مجاني عبر واتساب</button>
          <div id="hgTrialWaitBox" class="hg-wait">
            <div style="font-size:13px;font-weight:800;color:#38BDF8;margin-bottom:4px">⏳ بانتظار إرسال كود التأكيد في واتساب...</div>
            <div style="font-size:12px;color:#CBD5E1;line-height:1.55;margin-bottom:9px">أرسل الرسالة الجاهزة في واتساب دون تعديلها، ثم ارجع هنا وسيُفتح التطبيق تلقائياً ويصلك كود تجربتك.</div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
              <button id="hgPollBtn" type="button" class="hg-btn hg-btn-green" style="padding:9px;font-size:12.5px">🔄 فحص التفعيل الآن</button>
              <button id="hgReopenWaBtn" type="button" class="hg-btn hg-btn-ghost" style="padding:9px;font-size:12.5px">💬 فتح واتساب</button>
            </div>
          </div>
          <div id="hgTrialMsg" class="hg-msg"></div>
        </div>

        <!-- 2) خانة رقم الوكيل + مفتاح الاشتراك + زر تسجيل الدخول -->
        <div class="hg-card">
          <div class="hg-card-title">🔑 تسجيل الدخول بمفتاح الاشتراك</div>
          <label class="hg-lbl" for="hgAgentPhone">رقم الوكيل (رقم الهاتف)</label>
          <input id="hgAgentPhone" class="hg-inp" type="tel" dir="ltr" placeholder="07701234567" value="${savedPh.replace(/"/g, "&quot;")}">
          <label class="hg-lbl" for="hgSubKey">مفتاح الاشتراك</label>
          <input id="hgSubKey" class="hg-inp" type="text" dir="ltr" placeholder="HN-XXXX-XXXX-XXXX">
          <button id="hgLoginBtn" type="button" class="hg-btn hg-btn-sky">تسجيل الدخول</button>
          <div id="hgTransferWrap" style="display:none;margin-top:8px">
            <button id="hgTransferBtn" type="button" class="hg-btn hg-btn-amber">نقل الاشتراك لهذا الجهاز</button>
          </div>
          <div id="hgLoginMsg" class="hg-msg"></div>
        </div>

        <!-- 3) خانة الكود التجريبي لإكمال الأيام المتبقية -->
        <div class="hg-card" style="margin-bottom:10px">
          <div class="hg-card-title">⏳ استعادة الحساب التجريبي (إكمال الأيام المتبقية)</div>
          <label class="hg-lbl" for="hgTrialCodeInp">الصق الكود التجريبي الذي حصلت عليه أول مرة</label>
          <input id="hgTrialCodeInp" class="hg-inp" type="text" dir="ltr" placeholder="TR-XXXXXX">
          <button id="hgTrialResumeBtn" type="button" class="hg-btn hg-btn-amber">تسجيل الدخول وإكمال الأيام المتبقية</button>
          <div id="hgResumeMsg" class="hg-msg"></div>
        </div>

        <div id="hgDevCopy" class="hg-dev" title="اضغط لنسخ رمز الجهاز">رمز الجهاز: <b dir="ltr">${devTxt.replace(/</g, "&lt;")}</b></div>
      </div>
    `;

    bindGateEvents(devTxt);
    checkPendingWaUi();
  }

  function buildWaUrlFromSession(code, phone, botPhone) {
    const target = String(botPhone || (typeof Sas4License !== "undefined" && typeof Sas4License.cachedWaBotPhone === "function" ? Sas4License.cachedWaBotPhone() : "") || "9647750149398").replace(/\D/g, "");
    const lines = ["TRIAL_" + String(code || "").trim()];
    if (phone) lines.push("الرقم: " + phone);
    return "https://wa.me/" + target + "?text=" + encodeURIComponent(lines.join("\n"));
  }

  function checkPendingWaUi() {
    if (typeof Sas4License === "undefined" || typeof Sas4License.getPendingTrial !== "function") return;
    const pend = Sas4License.getPendingTrial();
    const waitBox = document.getElementById("hgTrialWaitBox");
    if (pend && pend.code && waitBox) {
      if (!_waOpenUrl) {
        _waOpenUrl = pend.waUrl || buildWaUrlFromSession(pend.code, pend.phone || "", pend.waBotPhone || "");
      }
      waitBox.style.display = "block";
    }
  }

  async function onAuthSuccess(msgId, successMsg) {
    setBoxMsg(msgId, successMsg || "✓ تم تسجيل الدخول بنجاح، جاري فتح التطبيق...", "#4ADE80");
    try {
      const st = await safeStatus();
      window.currentLicStatus = st;
      const sum = document.getElementById("licSummary");
      if (sum && st.summary) sum.textContent = st.summary;
      const setSum = document.getElementById("setLicSummary");
      if (setSum && st.summary) setSum.textContent = st.summary;
    } catch (_) {}
    setTimeout(() => {
      unlockGate();
    }, 650);
  }

  async function runWaTrialStart() {
    const btn = document.getElementById("hgWaTrialBtn");
    const phVal = String(document.getElementById("hgAgentPhone")?.value || "").trim();
    const nmVal = phVal || "وكيل HARON NET";
    if (btn) btn.disabled = true;
    setBoxMsg("hgTrialMsg", "جارٍ تجهيز رابط التفعيل الفوري عبر واتساب...", "#38BDF8");
    try {
      let res = null;
      if (typeof Sas4License !== "undefined" && typeof Sas4License.startWhatsappAutoTrial === "function") {
        res = await Sas4License.startWhatsappAutoTrial(nmVal, phVal);
      } else {
        const dev = (typeof Sas4License !== "undefined" && typeof Sas4License.deviceCode === "function") ? await Sas4License.deviceCode() : ("WEB-" + Date.now());
        const r = await fetch("https://haron-sas4-lic.haronmardin.workers.dev/api/trial/start-wa", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: nmVal, phone: phVal, deviceId: dev, deviceName: "Web Browser" })
        });
        res = await r.json().catch(() => ({ ok: false, error: "استجابة غير صالحة" }));
      }
      if (btn) btn.disabled = false;
      if (res && res.ok && (res.restoredDirect || res.restored || res.status === "approved")) {
        await onAuthSuccess("hgTrialMsg", res.message || "✓ تم استعادة وتفعيل تجربتك المجانية بنجاح!");
        return;
      }
      if (res && res.ok && res.sessionCode) {
        _waOpenUrl = res.waUrl || buildWaUrlFromSession(res.sessionCode, phVal, res.waBotPhone || res.botPhone || "");
        const waitBox = document.getElementById("hgTrialWaitBox");
        if (waitBox) waitBox.style.display = "block";
        setBoxMsg("hgTrialMsg", "", "");
        window.open(_waOpenUrl, "_blank", "noopener");
      } else {
        setBoxMsg("hgTrialMsg", (res && (res.message || res.error)) || "تعذر تجهيز التجربة المجانية عبر واتساب", "#FCA5A5");
      }
    } catch (e) {
      if (btn) btn.disabled = false;
      setBoxMsg("hgTrialMsg", "تعذر الاتصال بالسيرفر، تحقق من الإنترنت ثم حاول مجدداً", "#FCA5A5");
    }
  }

  async function runWaTrialPoll(silent) {
    if (_pollBusy) return;
    if (typeof Sas4License === "undefined" || typeof Sas4License.getPendingTrial !== "function") return;
    const pend = Sas4License.getPendingTrial();
    if (!pend || !pend.code) return;
    _pollBusy = true;
    const pBtn = document.getElementById("hgPollBtn");
    if (pBtn) pBtn.disabled = true;
    if (!silent) setBoxMsg("hgTrialMsg", "جارٍ فحص التفعيل...", "#38BDF8");
    try {
      let res = null;
      if (typeof Sas4License.pollVerifiedTrial === "function") {
        res = await Sas4License.pollVerifiedTrial(pend.code);
      } else if (typeof window.pollWebTrialNow === "function") {
        await window.pollWebTrialNow(silent);
        const st = await safeStatus();
        if (isCloudAllowed(st)) res = { ok: true, message: "✓ تم تفعيل التجربة المجانية بنجاح!" };
      }
      if (res && res.ok) {
        await onAuthSuccess("hgTrialMsg", res.message || "✓ تم تفعيل التجربة المجانية (30 يوماً) بنجاح!");
      } else if (res && (res.code === "WAITING_TG" || res.status === "waiting")) {
        if (!silent) setBoxMsg("hgTrialMsg", res.message || "بانتظار إرسال كود التأكيد في واتساب...", "#FBBF24");
      } else if (res && res.message) {
        setBoxMsg("hgTrialMsg", res.message, "#FCA5A5");
      }
    } catch (_) {
      if (!silent) setBoxMsg("hgTrialMsg", "تعذر فحص التفعيل الآن، حاول مجدداً", "#FCA5A5");
    } finally {
      _pollBusy = false;
      if (pBtn) pBtn.disabled = false;
    }
  }

  async function runKeyLogin(forceReplace) {
    const phone = String(document.getElementById("hgAgentPhone")?.value || "").trim();
    const key = String(document.getElementById("hgSubKey")?.value || "").trim();
    const btn = document.getElementById("hgLoginBtn");
    const trWrap = document.getElementById("hgTransferWrap");
    if (trWrap) trWrap.style.display = "none";
    if (!phone) return setBoxMsg("hgLoginMsg", "أدخل رقم الوكيل (رقم الهاتف) أولاً", "#FCA5A5");
    if (!key) return setBoxMsg("hgLoginMsg", "أدخل مفتاح الاشتراك أولاً", "#FCA5A5");
    if (btn) btn.disabled = true;
    setBoxMsg("hgLoginMsg", forceReplace ? "جارٍ نقل الاشتراك لهذا الجهاز..." : "جارٍ التحقق وتسجيل الدخول...", "#38BDF8");
    try {
      const res = await Sas4License.activate(key, phone, forceReplace);
      if (btn) btn.disabled = false;
      if (res && res.ok) {
        await onAuthSuccess("hgLoginMsg", res.message || "✓ تم تسجيل الدخول بنجاح!");
      } else if (res && res.deviceLimitReached) {
        if (trWrap) trWrap.style.display = "block";
        setBoxMsg("hgLoginMsg", res.message || "وصلت للحد الأقصى للأجهزة — يمكنك نقل الاشتراك لهذا الجهاز.", "#FBBF24");
      } else {
        setBoxMsg("hgLoginMsg", (res && res.message) || "تعذر تسجيل الدخول، تأكد من الرقم والمفتاح", "#FCA5A5");
      }
    } catch (_) {
      if (btn) btn.disabled = false;
      setBoxMsg("hgLoginMsg", "تعذر الاتصال بالسيرفر", "#FCA5A5");
    }
  }

  async function runTrialCodeResume() {
    const rawCode = String(document.getElementById("hgTrialCodeInp")?.value || "").trim();
    const optPhone = String(document.getElementById("hgAgentPhone")?.value || "").trim();
    const btn = document.getElementById("hgTrialResumeBtn");
    if (!rawCode || rawCode.length < 4) {
      return setBoxMsg("hgResumeMsg", "الصق الكود التجريبي الذي حصلت عليه أول مرة (مثال: TR-XXXXXX)", "#FCA5A5");
    }
    const clean = rawCode.toUpperCase().replace(/\s+/g, "");
    const sendCode = /^TR(?:IAL)?[-_]/i.test(clean) ? clean : ("TR-" + clean);
    if (btn) btn.disabled = true;
    setBoxMsg("hgResumeMsg", "جارٍ استعادة حسابك التجريبي والأيام المتبقية...", "#38BDF8");
    try {
      const res = await Sas4License.activate(sendCode, optPhone, true);
      if (btn) btn.disabled = false;
      if (res && res.ok) {
        await onAuthSuccess("hgResumeMsg", res.message || "✓ تمت استعادة حسابك التجريبي وإكمال الأيام المتبقية بنجاح!");
      } else {
        setBoxMsg("hgResumeMsg", (res && res.message) || "الكود التجريبي غير صحيح أو انتهت فترته التجريبية", "#FCA5A5");
      }
    } catch (_) {
      if (btn) btn.disabled = false;
      setBoxMsg("hgResumeMsg", "تعذر الاتصال بالسيرفر", "#FCA5A5");
    }
  }

  function bindGateEvents(devTxt) {
    document.getElementById("hgWaTrialBtn")?.addEventListener("click", runWaTrialStart);
    document.getElementById("hgPollBtn")?.addEventListener("click", () => runWaTrialPoll(false));
    document.getElementById("hgReopenWaBtn")?.addEventListener("click", () => {
      if (_waOpenUrl) window.open(_waOpenUrl, "_blank", "noopener");
    });
    document.getElementById("hgLoginBtn")?.addEventListener("click", () => runKeyLogin(false));
    document.getElementById("hgTransferBtn")?.addEventListener("click", () => runKeyLogin(true));
    document.getElementById("hgTrialResumeBtn")?.addEventListener("click", runTrialCodeResume);
    document.getElementById("hgDevCopy")?.addEventListener("click", () => {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(devTxt).catch(() => {});
      }
      setBoxMsg("hgResumeMsg", "تم نسخ رمز الجهاز: " + devTxt, "#34D399");
    });
  }

  function hookOpenLicenseModal() {
    if (typeof window.openLicenseModal === "function" && !window.openLicenseModal.__hgWrapped) {
      const orig = window.openLicenseModal;
      const wrapped = async function (allowClose = true) {
        if (!allowClose) {
          const st = await safeStatus();
          if (!isCloudAllowed(st)) {
            renderGate(st);
            return;
          }
        }
        return orig.apply(this, arguments);
      };
      wrapped.__hgWrapped = true;
      window.openLicenseModal = wrapped;
    }
  }

  async function bootGate() {
    try {
      injectStyle();
      document.body.classList.add("haron-gate-pending");
      hookOpenLicenseModal();
      const st = await safeStatus();
      if (isCloudAllowed(st)) {
        unlockGate();
      } else {
        renderGate(st);
      }
      setTimeout(hookOpenLicenseModal, 350);
    } catch (_) {
      renderGate({ state: "unregistered", allowed: false, cloud: false, device: "—" });
    }
  }
  window.addEventListener("pageshow", (ev) => {
    if (ev && ev.persisted) bootGate();
  });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && _gateActive) runWaTrialPoll(true);
  });
  window.addEventListener("focus", () => {
    if (_gateActive) runWaTrialPoll(true);
  });

  window.HaronAppGate = {
    refresh: bootGate,
    unlock: unlockGate,
    show: async () => renderGate(await safeStatus())
  };

  if (document.body) {
    bootGate();
  } else {
    document.addEventListener("DOMContentLoaded", bootGate);
  }
})();
