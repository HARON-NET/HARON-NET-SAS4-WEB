// HARON NET PRO WEB — Full Android Parity Module
// (SAS4 Tools + Self-Deposit ZainCash/Voucher/Kushok + Full Earthlink Vault/Reports + WhatsApp Queue & Templates)
(function () {
  const SAS_EP_HINTS = {"loginHistory": ["index/userauthlog"], "earnings": ["report/profits"], "tickets": ["index/tickets"], "packages": ["list/profile/0", "user/activationData"]};
  const WA_STORE_DAYS = "haron_wa_days_thresh";
  const WA_STORE_AGENT = "haron_wa_agent_name";
  const WA_STORE_EXP_TPL = "haron_wa_exp_tpl";
  const WA_STORE_REN_TPL = "haron_wa_ren_tpl";
  const WA_STORE_SENT = "haron_wa_sent_map_v1";

  const DEFAULT_EXP_TPL =
    "السلام عليكم {name} المحترم 🌷\n" +
    "نود تذكيركم بأن اشتراك الإنترنت ({profile}) المتبقي عليه {days} يوم (ينتهي بتاريخ {expiry}).\n" +
    "{debt_line}" +
    "يرجى التواصل معنا لتجديد الاشتراك قبل الانقطاع.\n" +
    "مع تحيات: {agent}";

  const DEFAULT_REN_TPL =
    "✓ وصل تجديد اشتراك الإنترنت\n" +
    "المشترك: {name} ({username})\n" +
    "الباقة: {profile}\n" +
    "تاريخ الانتهاء الجديد: {expiry}\n" +
    "{debt_line}" +
    "شكراً لتواصلكم — {agent}";

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;")
      .replace(/'/g, "&#39;");
  }

  function toast(msg) {
    if (typeof window.elToast === "function") return window.elToast(msg);
    let el = document.getElementById("haronParityToast");
    if (!el) {
      el = document.createElement("div");
      el.id = "haronParityToast";
      el.style.cssText =
        "position:fixed;bottom:86px;left:50%;transform:translateX(-50%);z-index:9999;" +
        "background:var(--m-card,#0F172A);color:var(--m-text,#F8FAFC);border:1px solid var(--m-sky,#38BDF8);" +
        "padding:9px 16px;border-radius:13px;font-size:13px;font-weight:800;box-shadow:0 10px 26px rgba(0,0,0,.45);" +
        "transition:opacity .2s;max-width:92vw;text-align:center;";
      document.body.appendChild(el);
    }
    el.textContent = String(msg || "");
    el.style.opacity = "1";
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.style.opacity = "0"; }, 2800);
  }

  function copyStr(val, msg = "تم النسخ ✓") {
    const s = String(val || "").trim();
    if (!s || s === "—") return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(s).then(() => toast(msg)).catch(() => toast(msg));
    } else {
      const ta = document.createElement("textarea");
      ta.value = s;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); } catch (_) {}
      ta.remove();
      toast(msg);
    }
  }

  function openModal(title, sub, bodyHtml) {
    if (typeof window.elOpenSheet === "function") {
      window.elOpenSheet(title, sub || "", bodyHtml);
      return;
    }
    let m = document.getElementById("haronParityModal");
    if (!m) {
      m = document.createElement("div");
      m.id = "haronParityModal";
      m.className = "modal-bg";
      m.style.zIndex = "88";
      m.onclick = (e) => { if (e.target === m) m.style.display = "none"; };
      document.body.appendChild(m);
    }
    m.innerHTML = `
      <div class="card" style="width:100%;max-width:500px;max-height:90vh;display:flex;flex-direction:column;padding:14px">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;border-bottom:1px solid var(--m-divider,#1E293B);padding-bottom:8px">
          <div>
            <b style="font-size:15.5px;color:var(--m-text);display:block">${esc(title)}</b>
            ${sub ? `<small style="color:var(--m-muted);font-size:11.5px">${esc(sub)}</small>` : ""}
          </div>
          <button type="button" class="btn btn-sm btn-ghost" style="width:auto;padding:6px 12px" onclick="document.getElementById('haronParityModal').style.display='none'">إغلاق</button>
        </div>
        <div style="overflow-y:auto;flex:1;padding-bottom:6px">${bodyHtml}</div>
      </div>`;
    m.style.display = "flex";
  }

  function closeModal() {
    if (typeof window.closeFtthSheet === "function") window.closeFtthSheet();
    const m = document.getElementById("haronParityModal");
    if (m) m.style.display = "none";
  }

  function getPortalMode() {
    if (typeof window.isEarthlinkMode === "function" && window.isEarthlinkMode()) return "earthlink";
    if (typeof window.isFtthMode === "function" && window.isFtthMode()) return "ftth";
    const t = (localStorage.getItem("sas4_portal_type") || "sas4").toLowerCase();
    if (t === "earthlink" || t === "ftth") return t;
    return "sas4";
  }

  function syncHomeToolsCards() {
    const mode = getPortalMode();
    const sasCard = document.getElementById("bentoSas4ToolsCard");
    const elCard = document.getElementById("bentoEarthlinkToolsCard");
    if (sasCard) sasCard.style.display = mode === "sas4" ? "block" : "none";
    const sdHeroBtn = document.getElementById("bentoSas4SelfDepositBtn");
    if (sdHeroBtn) sdHeroBtn.style.display = mode === "sas4" ? "inline-flex" : "none";
    if (elCard) elCard.style.display = mode === "earthlink" ? "block" : "none";
  }
  window.haronSyncHomeToolsCards = syncHomeToolsCards;

  function parseJsonResp(r) {
    if (!r) return {};
    if (r.json && typeof r.json === "object") return r.json;
    if (typeof r.text === "string" && r.text.trim()) {
      try { return JSON.parse(r.text); } catch (_) {}
    }
    return (typeof r === "object") ? r : {};
  }

  function extractSasError(r, fallback) {
    const j = parseJsonResp(r);
    const parts = [];
    ["message", "msg", "error", "err", "description"].forEach((k) => {
      if (j && j[k] && String(j[k]).trim() && String(j[k]).toLowerCase() !== "null") {
        parts.push(String(j[k]).trim());
      }
    });
    if (j && j.errors && typeof j.errors === "object") {
      Object.values(j.errors).forEach((v) => {
        if (Array.isArray(v)) v.forEach((x) => x && parts.push(String(x)));
        else if (v) parts.push(String(v));
      });
    }
    const merged = parts.join(" · ") || fallback;
    if (/payment_gateway_error/i.test(merged)) {
      return `خطأ من بوابة الدفع في سيرفر SAS4 (${merged}) — تحقق من تفعيل وإعدادات ZainCashV2 في لوحة السيرفر`;
    }
    return merged;
  }

  // =========================================================================
  // 1) الإيداع المالي الذاتي الديناميكي لـ SAS4 (يسحب طرق كل شركة تلقائياً 1:1 مع التطبيق)
  // =========================================================================
  let _sdGateways = [];
  let _sdSelected = null;
  let _sdLastUrl = "";
  let _sdLastGwName = "";
  let _sdCacheScope = "";
  let _sdPreloadBusy = false;
  let _sdReturnWatchArmed = false;

  const SD_SVG_WALLET = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2.5"></rect><line x1="2" y1="10" x2="22" y2="10"></line><line x1="6" y1="15" x2="10" y2="15"></line></svg>';
  const SD_SVG_TICKET = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"></path><path d="M13 5v2M13 17v2M13 11v2"></path></svg>';
  const SD_SVG_RECEIPT = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 2v20l3-2 3 2 2-2 2 2 3-2 3 2V2H4z"></path><path d="M8 7h8M8 11h8M8 15h5"></path></svg>';
  const SD_SVG_ZAP = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>';
  const SD_SVG_EXT = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>';

  function sdNormalizeDigits(raw) {
    return String(raw || "")
      .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
      .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06F0))
      .trim();
  }

  function isPinGateway(internalName) {
    const low = String(internalName || "").toLowerCase();
    return low === "voucher" || low === "kushok";
  }

  function sdGatewayIcon(internalName) {
    const low = String(internalName || "").toLowerCase();
    if (low === "voucher" || low === "kushok") return SD_SVG_TICKET;
    if (low === "tasdid") return SD_SVG_RECEIPT;
    if (low.includes("zaincash")) return SD_SVG_ZAP;
    return SD_SVG_WALLET;
  }

  function sdGatewayTag(internalName) {
    const low = String(internalName || "").toLowerCase();
    if (low === "voucher") return "قسيمة ساس";
    if (low === "kushok") return "قسيمة كشك";
    if (low === "tasdid") return "فاتورة تسديد";
    if (low.includes("zaincash")) return "محفظة إلكترونية";
    if (low === "hyperpay") return "بطاقة مصرفية";
    return "دفع إلكتروني";
  }

  function sdCurrentScopeKey() {
    const base = (localStorage.getItem("sas4_api_base") || localStorage.getItem("sas4_login_url") || "").trim().toLowerCase();
    const usr = (localStorage.getItem("sas4_user") || "").trim().toLowerCase();
    return base + "|" + usr;
  }

  function sdHostLabel() {
    const raw = (localStorage.getItem("sas4_login_url") || localStorage.getItem("sas4_api_base") || "").trim();
    const host = raw.replace(/^https?:\/\//i, "").split("/")[0];
    return host || "سيرفر SAS4";
  }

  function sdParseGateways(r) {
    const j = parseJsonResp(r);
    const arr = Array.isArray(j.data) ? j.data : (Array.isArray(j) ? j : []);
    return arr.map((o) => {
      const rawInt = String(o.internal_name || o.internalName || "").trim();
      const low = rawInt.toLowerCase();
      return {
        id: Number(o.id || 0),
        name: String(o.name || rawInt.toUpperCase() || "Gateway").trim(),
        internalName: low,
        rawInternalName: rawInt || low
      };
    }).filter((g) => g.id > 0 && g.internalName);
  }

  function sdSyncHomeButtonUi(list, state = "ready") {
    const btn = document.getElementById("bentoSas4SelfDepositBtn");
    if (!btn || btn.classList.contains("haron-hero-deposit-btn")) return;
    const titleEl = btn.querySelector(".sd-btn-title");
    const subEl = btn.querySelector(".sd-btn-sub");
    if (!titleEl || !subEl) return;

    if (state === "loading") {
      btn.classList.remove("sd-btn-empty");
      titleEl.textContent = "الإيداع المالي الذاتي";
      subEl.textContent = "جاري جلب الطرق المفعّلة من صفحة الشركة...";
      return;
    }
    if (!Array.isArray(list) || !list.length) {
      btn.classList.add("sd-btn-empty");
      titleEl.textContent = "الإيداع المالي الذاتي";
      subEl.textContent = "غير مفعّل في هذه الشركة (اضغط لإعادة الفحص)";
      return;
    }
    btn.classList.remove("sd-btn-empty");
    const shownNames = list.slice(0, 3).map((g) => g.name).join(" · ");
    const extra = list.length > 3 ? ` +${list.length - 3}` : "";
    titleEl.textContent = `إيداع مالي ذاتي (${list.length === 1 ? "طريقة واحدة" : (list.length === 2 ? "طريقتان" : list.length + " طرق")})`;
    subEl.textContent = shownNames + extra;
  }

  window.haronResetSelfDepositCache = function () {
    _sdGateways = [];
    _sdSelected = null;
    _sdLastUrl = "";
    _sdLastGwName = "";
    _sdCacheScope = "";
    _sdReturnWatchArmed = false;
    sdSyncHomeButtonUi([], "loading");
  };

  let _sdRetryTimer = null;
  window.haronPreloadSas4Gateways = async function (force = false, attempt = 0) {
    if (getPortalMode() !== "sas4") return;
    if (!localStorage.getItem("sas4_token") || typeof window.sasReq !== "function") {
      if (attempt < 10) {
        clearTimeout(_sdRetryTimer);
        _sdRetryTimer = setTimeout(() => window.haronPreloadSas4Gateways(force, attempt + 1), 500);
      }
      return;
    }
    const scope = sdCurrentScopeKey();
    if (!force && _sdCacheScope === scope && _sdGateways.length) {
      sdSyncHomeButtonUi(_sdGateways, "ready");
      return;
    }
    if (_sdPreloadBusy) return;
    _sdPreloadBusy = true;
    sdSyncHomeButtonUi([], "loading");
    try {
      const r = await window.sasReq("GET", "paymentgateway/list/acp");
      if (sdCurrentScopeKey() !== scope || getPortalMode() !== "sas4") return;
      const list = sdParseGateways(r);
      _sdGateways = list;
      _sdCacheScope = scope;
      sdSyncHomeButtonUi(list, "ready");
    } catch (_) {
      sdSyncHomeButtonUi(_sdGateways, "ready");
    } finally {
      _sdPreloadBusy = false;
    }
  };

  // تحديث تلقائي للرصيد فور عودة المستخدم من صفحة بوابة الدفع
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && _sdReturnWatchArmed && getPortalMode() === "sas4") {
      _sdReturnWatchArmed = false;
      if (typeof window.loadMetrics === "function") window.loadMetrics();
      const stEl = document.getElementById("sdStatus");
      if (stEl) {
        stEl.style.color = "var(--m-green)";
        stEl.textContent = "تم فحص وتحديث رصيدك بعد العودة من بوابة الدفع.";
      }
      toast("تم تحديث الرصيد بعد العودة من بوابة الدفع ✓");
    }
  });

  function sdRenderGatewaysInModal(list) {
    const stEl = document.getElementById("sdStatus");
    const grid = document.getElementById("sdGwGrid");
    const amtBox = document.getElementById("sdAmountBox");
    const pinBox = document.getElementById("sdPinBox");
    const submitBtn = document.getElementById("sdSubmitBtn");
    const gwBox = document.getElementById("sdGatewayBox");
    const invBox = document.getElementById("sdInvoiceBox");

    if (gwBox) gwBox.style.display = "none";
    if (invBox) invBox.style.display = "none";

    if (!list.length) {
      if (amtBox) amtBox.style.display = "none";
      if (pinBox) pinBox.style.display = "none";
      if (submitBtn) submitBtn.style.display = "none";
      if (stEl) {
        stEl.style.color = "var(--m-amber)";
        stEl.textContent = "لا توجد طرق إيداع ذاتي مفعّلة لحسابك في سيرفر هذه الشركة حالياً.";
      }
      if (grid) {
        grid.innerHTML = `<div class="box" style="grid-column:1/-1;text-align:center;color:var(--m-muted);padding:16px;margin:0">
          لم يفعّل مزوّد الخدمة أي بوابة إيداع ذاتي على هذه الصفحة.<br>
          <button type="button" class="btn btn-sm btn-ghost" style="margin-top:10px;width:auto" onclick="window.__sdReloadGateways()">إعادة فحص السيرفر</button>
        </div>`;
      }
      return;
    }

    if (stEl) {
      stEl.style.color = "var(--m-muted)";
      stEl.textContent = `اختر طريقة الإيداع المناسبة (${list.length} ${list.length === 1 ? "طريقة متاحة" : (list.length === 2 ? "طريقتان متاحتان" : "طرق متاحة")} في هذه الشركة):`;
    }
    if (grid) {
      grid.innerHTML = list.map((g, idx) => `
        <button type="button" class="sd-gw-card" id="sdGwBtn_${idx}" onclick="window.__sdSelectGw(${idx})">
          <span class="sd-gw-ico">${sdGatewayIcon(g.internalName)}</span>
          <span class="sd-gw-meta">
            <b>${esc(g.name)}</b>
            <small>${esc(sdGatewayTag(g.internalName))}</small>
          </span>
          <span class="sd-gw-radio" aria-hidden="true"></span>
        </button>`).join("");
    }
    window.__sdSelectGw(0);
  }

  window.__sdReloadGateways = async function () {
    const stEl = document.getElementById("sdStatus");
    const grid = document.getElementById("sdGwGrid");
    if (stEl) {
      stEl.style.color = "var(--m-sky)";
      stEl.textContent = "جاري سحب طرق الإيداع المفعّلة من سيرفر الشركة...";
    }
    if (grid) {
      grid.innerHTML = '<div class="haron-skel" style="height:56px"></div><div class="haron-skel" style="height:56px"></div>';
    }
    const scope = sdCurrentScopeKey();
    try {
      const r = await window.sasReq("GET", "paymentgateway/list/acp");
      if (!r || (!r.ok && !r.json)) {
        throw new Error(extractSasError(r, "تعذر الاتصال بسيرفر الشركة"));
      }
      const list = sdParseGateways(r);
      _sdGateways = list;
      _sdCacheScope = scope;
      sdSyncHomeButtonUi(list, "ready");
      sdRenderGatewaysInModal(list);
    } catch (e) {
      if (stEl) {
        stEl.style.color = "var(--m-red)";
        stEl.textContent = "تعذر جلب طرق الإيداع: " + (e.message || e);
      }
      if (grid) {
        grid.innerHTML = `<div class="box" style="grid-column:1/-1;text-align:center;margin:0">
          <button type="button" class="btn btn-sm btn-ghost" style="width:auto" onclick="window.__sdReloadGateways()">إعادة المحاولة</button>
        </div>`;
      }
    }
  };

  window.openSas4SelfDepositModal = async function () {
    if (getPortalMode() !== "sas4") {
      toast("الإيداع المالي الذاتي مخصص لبوابات SAS4 فقط");
      return;
    }
    _sdSelected = null;
    _sdLastUrl = "";
    _sdLastGwName = "";

    openModal("الإيداع المالي الذاتي", `الطرق المفعّلة في ${sdHostLabel()}`, `
      <div id="sdStatus" class="status" style="margin-top:0;margin-bottom:10px;color:var(--m-sky)">جاري سحب طرق الإيداع المفعّلة من سيرفر الشركة...</div>
      <div id="sdGwGrid" class="sd-gw-list"></div>

      <div id="sdAmountBox" style="display:none;margin-top:12px;margin-bottom:12px">
        <label for="sdAmountInp">المبلغ المطلوب إيداعه (دينار عراقي IQD)</label>
        <input id="sdAmountInp" type="text" inputmode="numeric" dir="ltr" placeholder="مثال: 100000" style="font-size:17px;font-weight:700;font-variant-numeric:tabular-nums" onkeydown="if(event.key==='Enter')window.__sdSubmit()">
        <div class="sd-quick-row">
          <button type="button" class="btn btn-sm btn-ghost" onclick="window.__sdSetAmount('25000')">25 ألف</button>
          <button type="button" class="btn btn-sm btn-ghost" onclick="window.__sdSetAmount('50000')">50 ألف</button>
          <button type="button" class="btn btn-sm btn-ghost" onclick="window.__sdSetAmount('100000')">100 ألف</button>
          <button type="button" class="btn btn-sm btn-ghost" onclick="window.__sdSetAmount('250000')">250 ألف</button>
        </div>
      </div>

      <div id="sdPinBox" style="display:none;margin-top:12px;margin-bottom:12px">
        <label id="sdPinLbl" for="sdPinInp">رمز القسيمة (Voucher PIN)</label>
        <input id="sdPinInp" type="text" dir="ltr" autocomplete="off" placeholder="أدخل رقم الكارت أو القسيمة" style="font-size:16px;font-weight:700;font-variant-numeric:tabular-nums" onkeydown="if(event.key==='Enter')window.__sdSubmit()">
      </div>

      <button id="sdSubmitBtn" type="button" class="btn btn-green" style="display:none;margin-bottom:10px" onclick="window.__sdSubmit()">متابعة الإيداع</button>

      <!-- صندوق نتيجة الفواتير (Tasdid أو الإيداع المباشر) -->
      <div id="sdInvoiceBox" class="sd-result-box success" style="display:none">
        <div id="sdInvoiceTitle" style="font-size:14.5px;font-weight:700;color:var(--m-green);margin-bottom:5px">تم إنشاء الفاتورة بنجاح</div>
        <div id="sdInvoiceMsg" style="font-size:12.5px;color:var(--m-text-sub);line-height:1.65;margin-bottom:10px"></div>
        <div style="display:flex;gap:8px">
          <button id="sdInvoiceCopyBtn" type="button" class="btn btn-sm btn-ghost" style="display:none;flex:1" onclick="window.__sdCopyInvoiceRef()">نسخ رقم الفاتورة</button>
          <button type="button" class="btn btn-sm btn-green" style="flex:1" onclick="if(window.refreshAll)window.refreshAll();toast('تم تحديث الرصيد ✓');">تحديث الرصيد الآن</button>
        </div>
      </div>

      <!-- صندوق بوابة الدفع الإلكترونية (ZainCash / HyperPay / إلخ) -->
      <div id="sdGatewayBox" class="sd-result-box sky" style="display:none">
        <div style="font-size:14.5px;font-weight:700;color:var(--m-sky);margin-bottom:4px">بوابة الدفع الآمنة جاهزة</div>
        <div style="font-size:12px;color:var(--m-muted);margin-bottom:11px;line-height:1.6">
          افتح صفحة الدفع لإتمام العملية، وسيتحدّث رصيدك تلقائياً فور عودتك لهذه الصفحة.
        </div>
        <div style="display:grid;grid-template-columns:1.35fr 0.65fr;gap:8px;margin-bottom:12px">
          <a id="sdDirectLinkBtn" class="btn btn-green" style="text-decoration:none;display:inline-flex;align-items:center;justify-content:center;gap:7px" href="#" target="_blank" rel="noopener" onclick="window.__sdMarkReturnWatch()">${SD_SVG_EXT}<span>فتح بوابة الدفع</span></a>
          <button type="button" class="btn btn-ghost" onclick="window.__sdCopyGatewayUrl()">نسخ الرابط</button>
        </div>
        <label for="sdTokInp" style="font-size:11.5px">تأكيد يدوي برابط العودة أو رمز Token (إن طُلب)</label>
        <div style="display:flex;gap:6px;margin-bottom:9px">
          <input id="sdTokInp" type="text" dir="ltr" placeholder="الصق رابط العودة أو token هنا..." style="margin:0;flex:1">
          <button type="button" class="btn btn-sm btn-ghost" style="width:auto" onclick="window.__sdPasteToken()">لصق</button>
          <button type="button" class="btn btn-sm" style="width:auto" onclick="window.__sdConfirmToken()">تأكيد</button>
        </div>
        <button type="button" class="btn btn-ghost" style="border-color:var(--m-green);color:var(--m-green)" onclick="if(window.refreshAll)window.refreshAll();toast('تم تحديث الرصيد ✓');">تحديث الرصيد الآن</button>
      </div>
    `);

    const scope = sdCurrentScopeKey();
    if (_sdCacheScope === scope && _sdGateways.length) {
      sdRenderGatewaysInModal(_sdGateways);
    }
    await window.__sdReloadGateways();
  };

  window.__sdSetAmount = function (valStr) {
    const inp = document.getElementById("sdAmountInp");
    if (inp) {
      inp.value = valStr;
      inp.focus();
    }
  };

  window.__sdSelectGw = function (idx) {
    const gw = _sdGateways[idx];
    if (!gw) return;
    _sdSelected = gw;
    _sdGateways.forEach((_, i) => {
      const b = document.getElementById("sdGwBtn_" + i);
      if (b) b.classList.toggle("on", i === idx);
    });
    const isPin = isPinGateway(gw.internalName);
    const amtBox = document.getElementById("sdAmountBox");
    const pinBox = document.getElementById("sdPinBox");
    const pinLbl = document.getElementById("sdPinLbl");
    const btn = document.getElementById("sdSubmitBtn");
    const gwBox = document.getElementById("sdGatewayBox");
    const invBox = document.getElementById("sdInvoiceBox");

    if (gwBox) gwBox.style.display = "none";
    if (invBox) invBox.style.display = "none";
    if (amtBox) amtBox.style.display = isPin ? "none" : "block";
    if (pinBox) pinBox.style.display = isPin ? "block" : "none";
    if (pinLbl) {
      pinLbl.textContent = gw.internalName === "kushok"
        ? "رمز قسيمة كشك (Kushok PIN)"
        : "رمز قسيمة ساس (SAS Voucher PIN)";
    }
    if (btn) {
      btn.style.display = "block";
      btn.textContent = isPin ? "تعبئة القسيمة الآن" : `بدء الإيداع عبر ${gw.name}`;
    }
  };

  window.__sdMarkReturnWatch = function () {
    _sdReturnWatchArmed = true;
  };

  window.__sdCopyInvoiceRef = function () {
    const btn = document.getElementById("sdInvoiceCopyBtn");
    const val = btn ? btn.getAttribute("data-ref") : "";
    if (val) copyStr(val, "تم نسخ رقم الفاتورة ✓");
  };

  window.__sdPasteToken = async function () {
    try {
      if (navigator.clipboard && navigator.clipboard.readText) {
        const txt = await navigator.clipboard.readText();
        const inp = document.getElementById("sdTokInp");
        if (inp && txt) inp.value = txt.trim();
      } else {
        toast("الصق الرمز يدوياً داخل الحقل");
      }
    } catch (_) {
      toast("الصق الرمز يدوياً داخل الحقل");
    }
  };

  window.__sdSubmit = async function () {
    const gw = _sdSelected;
    if (!gw) return;
    const isPin = isPinGateway(gw.internalName);
    const stEl = document.getElementById("sdStatus");
    const btn = document.getElementById("sdSubmitBtn");
    const pin = sdNormalizeDigits(document.getElementById("sdPinInp")?.value || "");
    const amtClean = sdNormalizeDigits(document.getElementById("sdAmountInp")?.value || "").replace(/[,\s]/g, "");
    const amtRaw = parseFloat(amtClean);

    if (isPin && pin.length < 3) {
      toast("أدخل رمز القسيمة بشكل صحيح");
      return;
    }
    if (!isPin && (!Number.isFinite(amtRaw) || amtRaw <= 0)) {
      toast("أدخل مبلغ الإيداع بشكل صحيح");
      return;
    }

    if (btn) { btn.disabled = true; btn.textContent = "جاري إرسال طلب الإيداع..."; }
    if (stEl) { stEl.style.color = "var(--m-sky)"; stEl.textContent = "جاري التواصل مع سيرفر SAS4 وتجهيز العملية..."; }

    function buildPayload(useName, amtStr, incPin, methodStr) {
      const p = {
        method: methodStr ? String(gw.id) : gw.id,
        method_name: useName
      };
      if (incPin) p.pin = pin;
      if (!isPin && amtRaw > 0) {
        const isWhole = amtRaw % 1 === 0;
        p.amount = amtStr ? String(isWhole ? Math.round(amtRaw) : amtRaw) : (isWhole ? Math.round(amtRaw) : amtRaw);
      } else {
        p.amount = null;
      }
      return p;
    }

    const attempts = isPin
      ? [buildPayload(gw.rawInternalName, false, true, false)]
      : [
          buildPayload(gw.rawInternalName, false, false, false),
          buildPayload(gw.rawInternalName, true, true, false),
          buildPayload(gw.internalName, true, false, true)
        ];

    let lastErr = "تعذر إتمام طلب الإيداع";
    try {
      for (const payload of attempts) {
        const r = await window.sasReq("POST", "paymentgateway/requestSelfDeposit", payload);
        const j = parseJsonResp(r);
        const st = Number(j.status !== undefined ? j.status : (r.ok ? 200 : r.status));
        const dataStr = (j.data && String(j.data) !== "null") ? String(j.data).trim() : "";
        const integrity = (j.integrity && String(j.integrity) !== "null") ? String(j.integrity).trim() : "";

        if (st === 200 || (!isPin && /^https?:\/\//i.test(dataStr))) {
          if (isPin) {
            if (stEl) { stEl.style.color = "var(--m-green)"; stEl.textContent = "تم شحن القسيمة وتحديث رصيدك بنجاح."; }
            toast("تم شحن القسيمة وتحديث الرصيد بنجاح ✓");
            if (window.refreshAll) window.refreshAll();
            setTimeout(closeModal, 1200);
            return;
          }

          if (gw.internalName === "tasdid") {
            const invBox = document.getElementById("sdInvoiceBox");
            const invTitle = document.getElementById("sdInvoiceTitle");
            const invMsg = document.getElementById("sdInvoiceMsg");
            const invCopy = document.getElementById("sdInvoiceCopyBtn");
            if (stEl) { stEl.style.color = "var(--m-green)"; stEl.textContent = "تم إنشاء فاتورة تسديد بنجاح."; }
            if (invTitle) invTitle.textContent = "تم إنشاء فاتورة تسديد بنجاح";
            if (invMsg) {
              invMsg.textContent = dataStr
                ? `رقم/تفاصيل الفاتورة: ${dataStr} — يرجى تسديدها في أقرب منفذ حسب الرسالة النصية.`
                : "يرجى تسديد الفاتورة في أقرب منفذ حسب الرسالة النصية، وسيتحدث رصيدك تلقائياً.";
            }
            if (invCopy) {
              invCopy.style.display = dataStr ? "inline-flex" : "none";
              invCopy.setAttribute("data-ref", dataStr);
            }
            if (invBox) invBox.style.display = "block";
            toast("تم إنشاء فاتورة تسديد بنجاح ✓");
            return;
          }

          let targetUrl = dataStr;
          if (gw.internalName === "hyperpay" && integrity && targetUrl) {
            targetUrl += (targetUrl.includes("?") ? "&" : "?") + "integrity=" + encodeURIComponent(integrity);
          }

          if (/^https?:\/\//i.test(targetUrl)) {
            _sdLastUrl = targetUrl;
            _sdLastGwName = gw.internalName;
            _sdReturnWatchArmed = true;
            if (stEl) { stEl.style.color = "var(--m-green)"; stEl.textContent = "تم إنشاء جلسة الدفع بنجاح — اضغط «فتح بوابة الدفع» لإكمال العملية."; }
            const gwBox = document.getElementById("sdGatewayBox");
            const directA = document.getElementById("sdDirectLinkBtn");
            if (directA) directA.setAttribute("href", _sdLastUrl);
            if (gwBox) gwBox.style.display = "block";
            try { window.open(_sdLastUrl, "_blank", "noopener"); } catch (_) {}
            return;
          }

          // أي استجابة نجاح مباشرة غير رابط (مطابق لـ else في الأندرويد)
          const invBox = document.getElementById("sdInvoiceBox");
          const invTitle = document.getElementById("sdInvoiceTitle");
          const invMsg = document.getElementById("sdInvoiceMsg");
          const invCopy = document.getElementById("sdInvoiceCopyBtn");
          if (stEl) { stEl.style.color = "var(--m-green)"; stEl.textContent = "تمت عملية الإيداع بنجاح."; }
          if (invTitle) invTitle.textContent = "تم تنفيذ الطلب بنجاح";
          if (invMsg) invMsg.textContent = dataStr || (j.message ? String(j.message) : "تم تحديث رصيدك في السيرفر.");
          if (invCopy) invCopy.style.display = "none";
          if (invBox) invBox.style.display = "block";
          toast("تمت العملية بنجاح ✓");
          if (window.refreshAll) window.refreshAll();
          return;
        }

        if (gw.internalName === "kushok" && st === -2) lastErr = "رمز قسيمة كشك (Kushok) غير صحيح";
        else if (gw.internalName === "voucher" && st !== 200) lastErr = "رمز قسيمة ساس (Voucher) غير صحيح";
        else lastErr = extractSasError(r, `تعذر إتمام طلب الإيداع (رمز ${st})`);
        if (st !== -1) break;
      }
      if (stEl) { stEl.style.color = "var(--m-red)"; stEl.textContent = lastErr; }
    } catch (e) {
      if (stEl) { stEl.style.color = "var(--m-red)"; stEl.textContent = (e && e.message) ? e.message : lastErr; }
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = isPin ? "تعبئة القسيمة الآن" : `بدء الإيداع عبر ${gw.name}`;
      }
    }
  };

  window.__sdOpenGatewayUrl = function () {
    if (_sdLastUrl) {
      _sdReturnWatchArmed = true;
      window.open(_sdLastUrl, "_blank", "noopener");
    }
  };
  window.__sdCopyGatewayUrl = function () {
    if (_sdLastUrl) copyStr(_sdLastUrl, "تم نسخ رابط بوابة الدفع ✓");
  };
  window.__sdConfirmToken = async function () {
    let raw = String(document.getElementById("sdTokInp")?.value || "").trim();
    if (!raw) { toast("الصق رابط العودة أو رمز التأكيد أولاً"); return; }
    if (raw.includes("token=")) {
      try {
        const u = new URL(raw);
        raw = u.searchParams.get("token") || raw;
      } catch (_) {
        const m = raw.match(/[?&]token=([^&]+)/i);
        if (m) raw = decodeURIComponent(m[1]);
      }
    }
    const stEl = document.getElementById("sdStatus");
    if (stEl) { stEl.style.color = "var(--m-sky)"; stEl.textContent = "جاري تأكيد عملية الدفع وتحديث الرصيد..."; }
    try {
      const gwName = _sdLastGwName || (_sdSelected && _sdSelected.internalName) || "zaincashv2";
      const r = await window.sasReq("POST", "paymentgateway/process/" + gwName, {
        gateway: gwName,
        token: raw
      });
      const j = parseJsonResp(r);
      const st = Number(j.status !== undefined ? j.status : (r.ok ? 200 : r.status));
      if (st === 200) {
        if (stEl) { stEl.style.color = "var(--m-green)"; stEl.textContent = "تم تأكيد الدفع وتحديث الرصيد بنجاح."; }
        toast("تم تأكيد الدفع وتحديث الرصيد ✓");
        if (window.refreshAll) window.refreshAll();
        setTimeout(closeModal, 1200);
      } else {
        const err = extractSasError(r, `لم يتم تأكيد الدفع (رمز ${st})`);
        if (stEl) { stEl.style.color = "var(--m-red)"; stEl.textContent = err; }
      }
    } catch (e) {
      if (stEl) { stEl.style.color = "var(--m-red)"; stEl.textContent = (e && e.message) ? e.message : "تعذر تأكيد الدفع"; }
    }
  };

  // =========================================================================
  // 2) أدوات وتقارير SAS4 (سجل الدخول | الأرباح | الباقات | التذاكر)
  // =========================================================================
  let _sasToolTab = 0;
  let _sasEarnRange = 30; // 1 | 7 | 30 | 0 (all)

  window.openSas4ToolsModal = function (tabIdx = 0) {
    if (getPortalMode() !== "sas4") {
      toast("هذه التقارير مخصصة لبوابات SAS4");
      return;
    }
    _sasToolTab = Number(tabIdx || 0);
    openModal("أدوات وتقارير SAS4", "سجل الدخول · الأرباح · الباقات · التذاكر", `
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-bottom:10px">
        <button type="button" id="stTab0" class="btn btn-sm btn-ghost" onclick="window.__sasToolSwitch(0)">سجل الدخول</button>
        <button type="button" id="stTab1" class="btn btn-sm btn-ghost" onclick="window.__sasToolSwitch(1)">الأرباح</button>
        <button type="button" id="stTab2" class="btn btn-sm btn-ghost" onclick="window.__sasToolSwitch(2)">الباقات</button>
        <button type="button" id="stTab3" class="btn btn-sm btn-ghost" onclick="window.__sasToolSwitch(3)">التذاكر</button>
      </div>
      <div id="sasToolsBody"><div class="box" style="text-align:center;color:var(--m-muted)">⏳ جاري التحميل...</div></div>
    `);
    window.__sasToolSwitch(_sasToolTab);
  };

  window.__sasToolSwitch = function (idx) {
    _sasToolTab = idx;
    for (let i = 0; i < 4; i++) {
      const b = document.getElementById("stTab" + i);
      if (!b) continue;
      if (i === idx) {
        b.style.background = "var(--m-sky)";
        b.style.color = "var(--m-on-btn)";
        b.style.borderColor = "var(--m-sky)";
      } else {
        b.style.background = "";
        b.style.color = "";
        b.style.borderColor = "";
      }
    }
    if (idx === 0) loadSasLoginHistory();
    else if (idx === 1) loadSasEarnings(_sasEarnRange);
    else if (idx === 2) loadSasPackages();
    else loadSasTickets();
  };

  async function trySasEndpoints(candidates) {
    for (const c of candidates) {
      try {
        const r = await window.sasReq(c.m, c.p, c.b || null);
        const j = parseJsonResp(r);
        const arr = Array.isArray(j.data) ? j.data : (Array.isArray(j.rows) ? j.rows : (Array.isArray(j) ? j : null));
        if (r && r.ok && arr) return arr;
      } catch (_) {}
    }
    return null;
  }

  async function loadSasLoginHistory() {
    const box = document.getElementById("sasToolsBody");
    if (!box) return;
    box.innerHTML = `<div class="box" style="text-align:center;color:var(--m-muted)">⏳ جاري جلب سجل الدخول...</div>`;
    const body = { page: 1, count: 60, sortBy: "id", direction: "desc", search: "" };
    const cands = [];
    (SAS_EP_HINTS.loginHistory || []).forEach((p) => {
      cands.push({ m: "POST", p, b: body }, { m: "GET", p });
    });
    cands.push(
      { m: "POST", p: "index/radpostauth", b: body },
      { m: "POST", p: "index/authLog", b: body },
      { m: "POST", p: "index/loginHistory", b: body },
      { m: "POST", p: "reports/auth", b: body },
      { m: "POST", p: "index/log", b: body },
      { m: "POST", p: "index/online", b: { page: 1, count: 60, sortBy: "id", direction: "desc", search: "" } }
    );
    const rows = await trySasEndpoints(cands);
    if (!rows || !rows.length) {
      box.innerHTML = `<div class="box" style="text-align:center;color:var(--m-muted)">لا توجد سجلات دخول متاحة من السيرفر حالياً.</div>`;
      return;
    }
    box.innerHTML = `
      <input id="stLogSearch" type="search" placeholder="🔍 ابحث باليوزر أو الرسالة أو الـ IP..." oninput="window.__stFilterRows('stLogRow', this.value)" style="margin-bottom:8px">
      <div style="font-size:11.5px;color:var(--m-muted);margin-bottom:6px">النتائج: ${rows.length} سجل</div>
      ${rows.slice(0, 80).map((o) => {
        const u = o.username || o.user_details?.username || o.user || "—";
        const reply = String(o.reply || o.status || o.message || o.reason || "").trim();
        const isBad = /reject|fail|error|invalid|wrong|expir/i.test(reply);
        const dt = o.authdate || o.created_at || o.date || o.acctstarttime || "—";
        const ip = o.framedipaddress || o.ip || o.callingstationid || o.mac || "";
        const q = `${u} ${reply} ${ip} ${dt}`.toLowerCase();
        return `<div class="box stLogRow" data-q="${esc(q)}" style="margin-bottom:7px;padding:10px 12px">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
            <b dir="ltr" style="font-size:13.5px">${esc(u)}</b>
            <span style="font-size:11px;font-weight:800;padding:2px 8px;border-radius:99px;background:${isBad ? "var(--m-red-bg)" : "var(--m-green-bg)"};color:${isBad ? "var(--m-red)" : "var(--m-green)"}">${esc(reply || "دخول")}</span>
          </div>
          <div style="display:flex;justify-content:space-between;gap:8px;margin-top:5px;font-size:11.5px;color:var(--m-muted)" dir="ltr">
            <span>${esc(ip || "—")}</span><span>${esc(dt)}</span>
          </div>
        </div>`;
      }).join("")}
    `;
  }

  window.__sasEarnRange = function (days) {
    _sasEarnRange = days;
    loadSasEarnings(days);
  };

  async function loadSasEarnings(daysRange) {
    const box = document.getElementById("sasToolsBody");
    if (!box) return;
    box.innerHTML = `<div class="box" style="text-align:center;color:var(--m-muted)">⏳ جاري حساب الأرباح والتفعيلات...</div>`;
    const r = await window.sasReq("POST", "index/activations", {
      page: 1, count: 250, sortBy: "id", direction: "desc", search: "",
      columns: ["created_at", "username", "firstname", "lastname", "name", "price", "user_price", "activation_method", "refunded"]
    });
    const j = parseJsonResp(r);
    const all = Array.isArray(j.data) ? j.data : [];
    const nowMs = Date.now();
    const cutoff = daysRange > 0 ? (nowMs - daysRange * 86400000) : 0;
    const rows = all.filter((o) => {
      if (!cutoff) return true;
      const t = Date.parse(String(o.created_at || "").replace(" ", "T"));
      return !isNaN(t) ? t >= cutoff : true;
    });
    let totalCost = 0, totalUserPrice = 0, refundedCnt = 0;
    rows.forEach((o) => {
      if (Number(o.refunded || 0) === 1 || o.refunded === true) { refundedCnt++; return; }
      const p = parseFloat(String(o.price || "0").replace(/[^0-9.-]/g, "")) || 0;
      const up = parseFloat(String(o.user_price || o.price || "0").replace(/[^0-9.-]/g, "")) || 0;
      totalCost += p;
      totalUserPrice += up;
    });
    const netProfit = Math.max(0, totalUserPrice - totalCost);
    const btnRange = (d, lbl) => {
      const on = d === daysRange;
      return `<button type="button" class="btn btn-sm btn-ghost" style="${on ? "background:var(--m-sky);color:#04131D;border-color:var(--m-sky)" : ""}" onclick="window.__sasEarnRange(${d})">${lbl}</button>`;
    };
    box.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-bottom:10px">
        ${btnRange(1, "اليوم")}
        ${btnRange(7, "7 أيام")}
        ${btnRange(30, "30 يوم")}
        ${btnRange(0, "الكل")}
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px">
        <div class="box" style="margin:0;text-align:center">
          <div style="font-size:11px;color:var(--m-muted)">إجمالي التكلفة</div>
          <b dir="ltr" style="font-size:16px;color:var(--m-sky)">${Math.round(totalCost).toLocaleString("en-US")} IQD</b>
        </div>
        <div class="box" style="margin:0;text-align:center">
          <div style="font-size:11px;color:var(--m-muted)">صافي الربح التقديري</div>
          <b dir="ltr" style="font-size:16px;color:var(--m-green)">${Math.round(netProfit).toLocaleString("en-US")} IQD</b>
        </div>
      </div>
      <div style="font-size:11.5px;color:var(--m-muted);margin-bottom:8px">عدد العمليات: <b>${rows.length}</b> ${refundedCnt ? `· مسترجع: ${refundedCnt}` : ""}</div>
      ${rows.slice(0, 40).map((o) => {
        const ud = o.user_details || {};
        const nm = [ud.firstname, ud.lastname].filter((x) => x && x !== "null").join(" ").trim() || ud.username || o.username || "—";
        const prof = o.profile_details?.name || o.name || "—";
        const p = parseFloat(String(o.price || "0").replace(/[^0-9.-]/g, "")) || 0;
        return `<div class="box" style="margin-bottom:6px;padding:9px 11px">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
            <b style="font-size:13px">${esc(nm)}</b>
            <b dir="ltr" style="color:var(--m-amber);font-size:13px">${Math.round(p).toLocaleString("en-US")} IQD</b>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--m-muted);margin-top:4px">
            <span>${esc(prof)}</span><span dir="ltr">${esc(String(o.created_at || ""))}</span>
          </div>
        </div>`;
      }).join("") || `<div class="box" style="text-align:center;color:var(--m-muted)">لا توجد عمليات في هذه الفترة</div>`}
    `;
  }

  async function loadSasPackages() {
    const box = document.getElementById("sasToolsBody");
    if (!box) return;
    box.innerHTML = `<div class="box" style="text-align:center;color:var(--m-muted)">⏳ جاري جلب الباقات...</div>`;
    const rows = await trySasEndpoints([
      { m: "POST", p: "index/profile", b: { page: 1, count: 100 } },
      { m: "GET", p: "index/profile" },
      { m: "GET", p: "list/profile/0" }
    ]);
    if (!rows || !rows.length) {
      box.innerHTML = `<div class="box" style="text-align:center;color:var(--m-muted)">تعذر جلب قائمة الباقات حالياً.</div>`;
      return;
    }
    box.innerHTML = rows.map((p) => {
      const nm = p.name || p.title || ("باقة #" + p.id);
      const price = p.price ?? p.unit_price ?? p.user_price ?? "—";
      const dl = p.downrate || p.download || p.rx || "";
      const ul = p.uprate || p.upload || p.tx || "";
      const exp = p.expiration_amount ? `${p.expiration_amount} ${p.expiration_unit || ""}` : "";
      return `<div class="box" style="margin-bottom:7px;padding:11px 12px">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
          <b style="font-size:14px">${esc(nm)}</b>
          <b dir="ltr" style="color:var(--m-green);font-size:13.5px">${esc(price)} IQD</b>
        </div>
        <div style="font-size:11.5px;color:var(--m-muted);margin-top:4px;display:flex;justify-content:space-between">
          <span>${dl || ul ? `↓ ${esc(dl)} / ↑ ${esc(ul)}` : "معرّف #" + esc(p.id)}</span>
          <span>${esc(exp)}</span>
        </div>
      </div>`;
    }).join("");
  }

  async function loadSasTickets() {
    const box = document.getElementById("sasToolsBody");
    if (!box) return;
    box.innerHTML = `<div class="box" style="text-align:center;color:var(--m-muted)">⏳ جاري جلب التذاكر...</div>`;
    const body = { page: 1, count: 50, sortBy: "id", direction: "desc", search: "" };
    const cands = [];
    (SAS_EP_HINTS.tickets || []).forEach((p) => {
      cands.push({ m: "POST", p, b: body }, { m: "GET", p });
    });
    cands.push(
      { m: "POST", p: "index/ticket", b: body },
      { m: "GET", p: "index/ticket" },
      { m: "POST", p: "index/tickets", b: body }
    );
    const rows = await trySasEndpoints(cands);
    box.innerHTML = `
      <div class="box" style="margin-bottom:10px">
        <b style="font-size:13px;display:block;margin-bottom:6px">🎫 فتح تذكرة دعم جديدة</b>
        <input id="sasNewTktSubj" type="text" placeholder="عنوان التذكرة" style="margin-bottom:6px">
        <textarea id="sasNewTktMsg" rows="2" placeholder="تفاصيل المشكلة أو الطلب..." style="margin-bottom:8px"></textarea>
        <button type="button" class="btn btn-sm btn-green" onclick="window.__sasCreateTicket()">📤 إرسال التذكرة</button>
      </div>
      ${(rows && rows.length) ? rows.map((t) => {
        const subj = t.subject || t.title || ("تذكرة #" + (t.id || ""));
        const st = t.status_text || t.status || "مفتوحة";
        const dt = t.created_at || t.updated_at || "";
        return `<div class="box" style="margin-bottom:7px;padding:10px 12px">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
            <b style="font-size:13.5px">🎫 ${esc(subj)}</b>
            <span class="badge" style="margin:0">${esc(st)}</span>
          </div>
          ${t.message || t.description ? `<div style="font-size:12px;color:var(--m-muted);margin-top:4px">${esc(String(t.message || t.description).slice(0, 180))}</div>` : ""}
          ${dt ? `<div style="font-size:11px;color:var(--m-muted);margin-top:4px" dir="ltr">${esc(dt)}</div>` : ""}
        </div>`;
      }).join("") : `<div class="box" style="text-align:center;color:var(--m-muted)">لا توجد تذاكر مسجلة حالياً.</div>`}
    `;
  }

  window.__sasCreateTicket = async function () {
    const subject = String(document.getElementById("sasNewTktSubj")?.value || "").trim();
    const message = String(document.getElementById("sasNewTktMsg")?.value || "").trim();
    if (!subject || !message) return toast("أدخل عنوان التذكرة والتفاصيل");
    const r = await window.sasReq("POST", "ticket", { subject, message, description: message, priority: 1 });
    if (r && r.ok) {
      toast("تم إرسال التذكرة بنجاح ✓");
      loadSasTickets();
    } else {
      toast("⚠️ " + extractSasError(r, "تعذر إرسال التذكرة"));
    }
  };

  window.__stFilterRows = function (cls, q) {
    const low = String(q || "").trim().toLowerCase();
    document.querySelectorAll("." + cls).forEach((el) => {
      el.style.display = (!low || (el.getAttribute("data-q") || "").includes(low)) ? "" : "none";
    });
  };

  // =========================================================================
  // 3) دعم إيرثلنك الكامل (التقارير + قفل كلمة مرور الإيداع + تحويل الرصيد + وكيل الكارت + كل التقارير)
  // =========================================================================
  let _elVaultState = null;

  function elParseDynamicForm(url, html) {
    const doc = window.elParseHtml(html);
    const hidden = window.elHiddenInputs(doc);
    const fields = [];
    const submits = [];
    const summaries = [];

    doc.querySelectorAll('span[id*="Balance" i], span[id*="Deposit" i], span[id*="Credit" i], span[id*="Total" i], span[id*="Limit" i], span[id*="Info" i]').forEach((sp) => {
      const t = sp.textContent.trim().replace(/\s+/g, " ");
      if (t && t.length > 1 && t.length < 140 && !summaries.includes(t)) summaries.push(t);
    });

    const labelMap = {};
    doc.querySelectorAll("label[for]").forEach((lb) => {
      const f = lb.getAttribute("for");
      if (f) labelMap[f] = lb.textContent.trim();
    });

    doc.querySelectorAll("input, select, textarea").forEach((el) => {
      const tag = el.tagName.toLowerCase();
      const type = (el.getAttribute("type") || "text").toLowerCase();
      const name = el.getAttribute("name") || "";
      const id = el.getAttribute("id") || "";
      if (!name || el.disabled) return;
      if (type === "hidden") return;
      if (type === "submit" || type === "button" || type === "image") {
        const val = el.value || el.textContent.trim() || "تنفيذ";
        if (!/cancel|reset|back|print|export/i.test(name + " " + val)) {
          submits.push({ name, value: val });
        }
        return;
      }
      if (/^__/.test(name) || /ClientState/i.test(name)) return;
      const rawLabel = labelMap[id] || el.getAttribute("placeholder") || el.getAttribute("title") || name.split("$").pop() || name;
      if (tag === "select") {
        const options = Array.from(el.options || []).map((o) => ({ value: o.value, text: o.textContent.trim(), selected: o.selected }));
        fields.push({ tag: "select", type: "select", name, id, label: rawLabel, value: el.value || "", options });
      } else {
        fields.push({
          tag,
          type: (type === "password" || /pass/i.test(name)) ? "password" : type,
          name,
          id,
          label: rawLabel,
          value: type === "checkbox" ? (el.checked ? "on" : "") : (el.value || ""),
          checked: !!el.checked
        });
      }
    });

    const lowUrl = String(url || "").toLowerCase();
    const needsDepositLogin =
      lowUrl.includes("cardrequestlogin.aspx") ||
      fields.some((f) => /depositpass|cardrequest|txtpassword/i.test(f.name) && fields.length <= 2);

    return { url, html, hidden, fields, submits, summaries, needsDepositLogin };
  }

  function elExtractTableData(html) {
    const doc = window.elParseHtml(html);
    let bestTable = null;
    let bestScore = -1;
    doc.querySelectorAll("table").forEach((tbl) => {
      const rows = tbl.querySelectorAll("tr");
      if (rows.length < 2) return;
      const score = rows.length + (tbl.className && /rgMasterTable|grid/i.test(tbl.className) ? 50 : 0);
      if (score > bestScore) {
        bestScore = score;
        bestTable = tbl;
      }
    });
    const headers = [];
    const outRows = [];
    if (bestTable) {
      const trs = Array.from(bestTable.querySelectorAll("tr"));
      trs.forEach((tr, idx) => {
        const ths = Array.from(tr.querySelectorAll("th")).map((c) => c.textContent.trim().replace(/\s+/g, " ")).filter(Boolean);
        if (ths.length && !headers.length && idx < 3) {
          ths.forEach((h) => headers.push(h));
          return;
        }
        const tds = Array.from(tr.querySelectorAll("td")).map((c) => c.textContent.trim().replace(/\s+/g, " "));
        const nonEmpty = tds.filter((x) => x && x !== "\u00a0");
        if (nonEmpty.length && !/no records to display|command item/i.test(nonEmpty.join(" "))) {
          outRows.push(tds);
        }
      });
    }
    return { headers, rows: outRows };
  }

  function elBuildDefaultSearchPost(html) {
    const doc = window.elParseHtml(html);
    const searchBtn = Array.from(doc.querySelectorAll('input[type="submit"], button[type="submit"]')).find((b) =>
      /search|show|view|filter|submit|عرض|بحث/i.test((b.name || "") + " " + (b.value || "") + " " + (b.textContent || ""))
    );
    if (!searchBtn || !searchBtn.name) return null;
    const form = window.elHiddenInputs(doc);
    doc.querySelectorAll('input[type="radio"][name*="range" i]').forEach((r) => {
      if (/all/i.test(r.value || "")) form[r.name] = r.value;
    });
    doc.querySelectorAll("select[name]").forEach((s) => {
      if (s.value !== undefined) form[s.name] = s.value;
    });
    form[searchBtn.name] = searchBtn.value || "Search";
    return form;
  }

  async function elUnlockDepositPassword(state, depPass, targetRelativePath) {
    const form = Object.assign({}, state.hidden);
    const passField = state.fields.find((f) => f.type === "password") || state.fields[0];
    if (passField) form[passField.name] = depPass;
    const subBtn = state.submits[0];
    if (subBtn) form[subBtn.name] = subBtn.value || "Login";
    const r = await window.elAuthedCall(state.url, { method: "POST", formFields: form, referer: state.url });
    const err = window.elExtractError(window.elParseHtml(r.body), r.body);
    if (/cardrequestlogin\.aspx/i.test(r.finalUrl || "")) {
      throw new Error(err || "كلمة مرور الإيداع غير صحيحة");
    }
    if (targetRelativePath) {
      const cleanPath = "/" + String(targetRelativePath).replace(/^\/+/, "");
      return await window.elAuthedCall(cleanPath, { referer: r.finalUrl });
    }
    return r;
  }

  window.elOpenNativeReportModal = async function (relativePath, title) {
    const cleanPath = "/" + String(relativePath || "").replace(/^\/+/, "");
    openModal(title || "📊 تقرير Earthlink", cleanPath, `<div class="box" style="text-align:center;color:var(--m-muted)">⏳ جاري تحميل التقرير من بوابة إيرثلنك...</div>`);
    try {
      let r = await window.elAuthedCall(cleanPath);
      const st = elParseDynamicForm(r.finalUrl, r.body);
      if (st.needsDepositLogin) {
        _elVaultState = { state: st, targetPath: cleanPath, title, mode: "report" };
        openModal(title, "🔐 محمي بكلمة مرور الإيداع", `
          <div class="box" style="border-color:var(--m-amber);color:var(--m-amber);font-size:12.5px">
            🔐 هذا التقرير محمي بكلمة مرور الإيداع (Deposit Password) الخاصة بحسابك في إيرثلنك.
          </div>
          <label>كلمة مرور الإيداع</label>
          <input id="elVaultPassInp" type="password" dir="ltr" placeholder="Deposit Password" onkeydown="if(event.key==='Enter')window.__elSubmitVaultUnlock()">
          <div id="elVaultMsg" class="status" style="display:none;margin-bottom:8px"></div>
          <button id="elVaultBtn" type="button" class="btn btn-green" onclick="window.__elSubmitVaultUnlock()">🔓 فتح التقرير</button>
        `);
        return;
      }

      let parsed = elExtractTableData(r.body);
      if (!parsed.rows.length) {
        const postForm = elBuildDefaultSearchPost(r.body);
        if (postForm) {
          const r2 = await window.elAuthedCall(r.finalUrl, { method: "POST", formFields: postForm, referer: r.finalUrl });
          const parsed2 = elExtractTableData(r2.body);
          if (parsed2.rows.length) {
            r = r2;
            parsed = parsed2;
          }
        }
      }

      renderElReportTable(title, cleanPath, parsed, st.summaries);
    } catch (e) {
      openModal(title, cleanPath, `
        <div class="box" style="color:var(--m-red)">⚠️ ${esc(e.message || e)}</div>
        <a class="btn btn-ghost" href="https://admin.earthlink.iq${cleanPath}" target="_blank" rel="noopener">🌐 فتح الصفحة في بوابة إيرثلنك</a>
      `);
    }
  };

  function renderElReportTable(title, cleanPath, parsed, summaries) {
    const hdrs = parsed.headers || [];
    const rows = parsed.rows || [];
    const sumHtml = (summaries && summaries.length)
      ? `<div class="box" style="border-color:var(--m-sky);font-size:12px">${summaries.slice(0, 6).map((x) => `<div>• ${esc(x)}</div>`).join("")}</div>`
      : "";
    const rowsHtml = rows.length
      ? rows.slice(0, 120).map((cols) => {
          const pairs = cols.map((v, i) => {
            const k = hdrs[i] || `#${i + 1}`;
            return v ? `<div class="ftth-kv"><span>${esc(k)}</span><b>${esc(v)}</b></div>` : "";
          }).filter(Boolean).join("");
          const q = cols.join(" ").toLowerCase();
          return `<div class="box elRepRow" data-q="${esc(q)}" style="margin-bottom:7px;padding:9px 11px">${pairs}</div>`;
        }).join("")
      : `<div class="box" style="text-align:center;color:var(--m-muted);padding:18px">لا توجد بيانات مسجلة في هذا التقرير حالياً.</div>`;

    openModal(title, `${rows.length} سجل`, `
      ${sumHtml}
      ${rows.length ? `<input type="search" placeholder="🔍 بحث داخل التقرير..." oninput="window.__stFilterRows('elRepRow', this.value)" style="margin-bottom:8px">` : ""}
      ${rowsHtml}
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px">
        <button type="button" class="btn btn-sm btn-ghost" onclick="elOpenNativeReportModal('${esc(cleanPath)}','${esc(title)}')">↻ تحديث</button>
        <a class="btn btn-sm btn-ghost" style="text-align:center;text-decoration:none" href="https://admin.earthlink.iq${cleanPath}" target="_blank" rel="noopener">🌐 فتح بالمتصفح</a>
      </div>
    `);
  }

  window.elOpenDepositProtectedModal = async function (relativePath, title) {
    const cleanPath = "/" + String(relativePath || "").replace(/^\/+/, "");
    openModal(title || "🔐 إجراء إيرثلنك", cleanPath, `<div class="box" style="text-align:center;color:var(--m-muted)">⏳ جاري تحميل النموذج من بوابة إيرثلنك...</div>`);
    try {
      const r = await window.elAuthedCall(cleanPath);
      const st = elParseDynamicForm(r.finalUrl, r.body);
      renderElDynamicFormModal(st, cleanPath, title);
    } catch (e) {
      openModal(title, cleanPath, `
        <div class="box" style="color:var(--m-red)">⚠️ ${esc(e.message || e)}</div>
        <a class="btn btn-ghost" href="https://admin.earthlink.iq${cleanPath}" target="_blank" rel="noopener">🌐 فتح في بوابة إيرثلنك</a>
      `);
    }
  };

  function renderElDynamicFormModal(st, cleanPath, title) {
    if (st.needsDepositLogin) {
      _elVaultState = { state: st, targetPath: cleanPath, title, mode: "form" };
      openModal(title, "🔐 محمي بكلمة مرور الإيداع", `
        <div class="box" style="border-color:var(--m-amber);color:var(--m-amber);font-size:12.5px">
          🔐 هذا القسم محمي بكلمة مرور الإيداع (Deposit Password) الخاصة بحسابك.
        </div>
        <label>كلمة مرور الإيداع</label>
        <input id="elVaultPassInp" type="password" dir="ltr" placeholder="Deposit Password" onkeydown="if(event.key==='Enter')window.__elSubmitVaultUnlock()">
        <div id="elVaultMsg" class="status" style="display:none;margin-bottom:8px"></div>
        <button id="elVaultBtn" type="button" class="btn btn-green" onclick="window.__elSubmitVaultUnlock()">🔓 فتح القسم</button>
      `);
      return;
    }

    _elVaultState = { state: st, targetPath: cleanPath, title, mode: "submit" };
    const sumHtml = st.summaries.length
      ? `<div class="box" style="border-color:var(--m-green);font-size:12.5px">${st.summaries.slice(0, 6).map((x) => `<div>• ${esc(x)}</div>`).join("")}</div>`
      : "";
    const fieldsHtml = st.fields.map((f, i) => {
      if (f.tag === "select") {
        const opts = f.options.map((o) => `<option value="${esc(o.value)}" ${o.selected ? "selected" : ""}>${esc(o.text)}</option>`).join("");
        return `<label>${esc(f.label)}</label><select id="elDynF_${i}">${opts}</select>`;
      }
      if (f.type === "checkbox") {
        return `<label style="display:flex;align-items:center;gap:8px;margin-bottom:10px;cursor:pointer"><input id="elDynF_${i}" type="checkbox" ${f.checked ? "checked" : ""} style="width:auto;margin:0"><span>${esc(f.label)}</span></label>`;
      }
      return `<label>${esc(f.label)}</label><input id="elDynF_${i}" type="${esc(f.type === "password" ? "password" : "text")}" dir="ltr" value="${esc(f.value)}">`;
    }).join("");

    const btnLbl = (st.submits[0] && st.submits[0].value) ? st.submits[0].value : "تنفيذ العملية";
    openModal(title, cleanPath, `
      ${sumHtml}
      ${fieldsHtml || `<div class="box" style="color:var(--m-muted)">لا توجد حقول إدخال متاحة في هذه الصفحة.</div>`}
      <div id="elDynMsg" class="status" style="display:none;margin-bottom:8px"></div>
      ${st.fields.length ? `<button id="elDynBtn" type="button" class="btn btn-green" style="margin-bottom:8px" onclick="window.__elSubmitDynamicForm()">✅ ${esc(btnLbl)}</button>` : ""}
      <a class="btn btn-sm btn-ghost" style="display:block;text-align:center;text-decoration:none" href="https://admin.earthlink.iq${cleanPath}" target="_blank" rel="noopener">🌐 فتح الصفحة الأصلية بالمتصفح</a>
    `);
  }

  window.__elSubmitVaultUnlock = async function () {
    const ctx = _elVaultState;
    if (!ctx) return;
    const pw = String(document.getElementById("elVaultPassInp")?.value || "").trim();
    const msgEl = document.getElementById("elVaultMsg");
    const btn = document.getElementById("elVaultBtn");
    if (!pw) { toast("أدخل كلمة مرور الإيداع"); return; }
    if (btn) { btn.disabled = true; btn.textContent = "⏳ جاري التحقق..."; }
    try {
      const r = await elUnlockDepositPassword(ctx.state, pw, ctx.targetPath);
      if (ctx.mode === "report") {
        let parsed = elExtractTableData(r.body);
        if (!parsed.rows.length) {
          const postForm = elBuildDefaultSearchPost(r.body);
          if (postForm) {
            const r2 = await window.elAuthedCall(r.finalUrl, { method: "POST", formFields: postForm, referer: r.finalUrl });
            const p2 = elExtractTableData(r2.body);
            if (p2.rows.length) parsed = p2;
          }
        }
        renderElReportTable(ctx.title, ctx.targetPath, parsed, elParseDynamicForm(r.finalUrl, r.body).summaries);
      } else {
        renderElDynamicFormModal(elParseDynamicForm(r.finalUrl, r.body), ctx.targetPath, ctx.title);
      }
    } catch (e) {
      if (msgEl) { msgEl.style.display = "block"; msgEl.style.color = "var(--m-red)"; msgEl.textContent = "⚠️ " + (e.message || e); }
      if (btn) { btn.disabled = false; btn.textContent = "🔓 فتح"; }
    }
  };

  window.__elSubmitDynamicForm = async function () {
    const ctx = _elVaultState;
    if (!ctx || !ctx.state) return;
    const st = ctx.state;
    const btn = document.getElementById("elDynBtn");
    const msgEl = document.getElementById("elDynMsg");
    if (btn) { btn.disabled = true; btn.textContent = "⏳ جاري التنفيذ..."; }
    try {
      const form = Object.assign({}, st.hidden);
      st.fields.forEach((f, i) => {
        const el = document.getElementById("elDynF_" + i);
        if (!el) return;
        if (f.type === "checkbox") { if (el.checked) form[f.name] = "on"; }
        else form[f.name] = el.value;
      });
      if (st.submits[0]) form[st.submits[0].name] = st.submits[0].value;
      const r = await window.elAuthedCall(st.url, { method: "POST", formFields: form, referer: st.url });
      const err = window.elExtractError(window.elParseHtml(r.body), r.body);
      if (err) throw new Error(err);
      toast("تم تنفيذ العملية بنجاح ✓");
      if (msgEl) { msgEl.style.display = "block"; msgEl.style.color = "var(--m-green)"; msgEl.textContent = "✓ تم التنفيذ بنجاح"; }
      if (typeof window.elLoadMetrics === "function") window.elLoadMetrics();
    } catch (e) {
      if (msgEl) { msgEl.style.display = "block"; msgEl.style.color = "var(--m-red)"; msgEl.textContent = "⚠️ " + (e.message || e); }
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = "✅ تنفيذ العملية"; }
    }
  };

  window.elOpenChangeCardAffiliateModal = async function () {
    await window.elOpenDepositProtectedModal("PrepayCard/ChangeCardAffiliate.aspx", "🔄 تغيير وكيل الكارت · Earthlink");
  };

  window.elOpenChangeAccountPasswordModal = async function () {
    await window.elOpenDepositProtectedModal("ResellerInfo/Account.aspx", "🔐 تغيير كلمة مرور الحساب · Earthlink");
  };

  window.elOpenAllReportsHubModal = function () {
    const items = [
      { ic: "💸", t: "تحويل الرصيد", fn: "elOpenDepositProtectedModal('Deposit/BalanceTransfer.aspx','💸 تحويل الرصيد · Earthlink')" },
      { ic: "💳", t: "طلب كارتات / إيداع", fn: "elOpenDepositProtectedModal('Deposit/PAddRequest.aspx','💳 طلب كارتات / إيداع · Earthlink')" },
      { ic: "🔄", t: "تغيير وكيل الكارت", fn: "elOpenChangeCardAffiliateModal()" },
      { ic: "🔐", t: "كلمة مرور الحساب", fn: "elOpenChangeAccountPasswordModal()" },
      { ic: "🔑", t: "كلمة مرور الإيداع", fn: "elOpenDepositPassModal()" },
      { ic: "📊", t: "كشف الحساب", fn: "elOpenNativeReportModal('Deposit/AccountStatement.aspx','📊 كشف الحساب · Earthlink')" },
      { ic: "⚠️", t: "سجل أخطاء الدخول", fn: "elOpenNativeReportModal('UserLog.aspx','⚠️ سجل أخطاء الدخول · Earthlink')" },
      { ic: "🎫", t: "الكارتات المطلوبة", fn: "elOpenNativeReportModal('PrepayCard/PrePaidNeeded.aspx','🎫 الكارتات المطلوبة · Earthlink')" },
      { ic: "🔌", t: "جلسات المشتركين", fn: "elOpenNativeReportModal('Reports/Sessions.aspx','🔌 جلسات المشتركين · Earthlink')" },
      { ic: "🕵️", t: "سجل التدقيق", fn: "elOpenNativeReportModal('log/AuditLog.aspx','🕵️ سجل التدقيق · Earthlink')" },
      { ic: "📈", t: "إحصائيات الاشتراكات", fn: "elOpenNativeReportModal('Reports/UsersStats.aspx','📈 إحصائيات الاشتراكات · Earthlink')" },
      { ic: "📊", t: "أنواع الحسابات", fn: "elOpenNativeReportModal('Reports/PrepaidStats.aspx','📊 أنواع الحسابات · Earthlink')" },
      { ic: "🧪", t: "تقرير استهلاك التيستات", fn: "elOpenNativeReportModal('Reports/TestsUsageReport.aspx','🧪 استهلاك التيستات · Earthlink')" },
      { ic: "🏆", t: "برامج الحوافز", fn: "elOpenNativeReportModal('PrepayCard/IncentivePrograms.aspx','🏆 برامج الحوافز · Earthlink')" },
      { ic: "📡", t: "سجل فحوصات اللنك", fn: "elOpenNativeReportModal('Reports/LinkStatsHistory.aspx','📡 سجل فحوصات اللنك · Earthlink')" },
      { ic: "👥", t: "تقرير المجموعات", fn: "elOpenNativeReportModal('Reports/AffiliateGroupReport.aspx','👥 تقرير المجموعات · Earthlink')" },
      { ic: "❓", t: "الأسئلة الشائعة", fn: "elOpenNativeReportModal('Support/FAQ.aspx','❓ الأسئلة الشائعة · Earthlink')" },
      { ic: "🟢", t: "المتصلين الآن", fn: "elOpenOnlineUsersModal()" },
      { ic: "📢", t: "الإعلانات", fn: "elOpenAnnouncementsModal()" },
      { ic: "💰", t: "أسعار الكارتات", fn: "elOpenCardPricesModal()" },
      { ic: "🎫", t: "التذاكر والدعم", fn: "elOpenTicketsModal()" },
      { ic: "🔍", t: "فحص الكارتات", fn: "elOpenPrepaidCardsModal()" }
    ];
    openModal("📑 كل تقارير وأدوات إيرثلنك", "بوابة admin.earthlink.iq الكاملة", `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
        ${items.map((x) => `<button type="button" class="btn btn-ghost" style="padding:11px 8px;font-size:12.5px;border-radius:14px" onclick="${x.fn}">${x.ic} ${esc(x.t)}</button>`).join("")}
      </div>
    `);
  };

  // =========================================================================
  // 4) تنبيهات واتساب والقوالب (مطابق لـ Sas4WhatsAppEngine في التطبيق)
  // =========================================================================
  let _waTab = "expiring"; // expiring | expired | all | templates

  function normalizeIraqPhone(raw) {
    let d = String(raw || "").replace(/[^0-9]/g, "");
    if (!d) return "";
    if (d.startsWith("00964")) d = d.slice(2);
    if (d.startsWith("07") && d.length >= 11) d = "964" + d.slice(1);
    else if (d.startsWith("7") && d.length === 10) d = "964" + d;
    return d.length >= 10 ? d : "";
  }

  function getWaThreshold() {
    const v = parseInt(localStorage.getItem(WA_STORE_DAYS) || "3", 10);
    return (isNaN(v) || v < 1 || v > 14) ? 3 : v;
  }

  function getWaSentMap() {
    try { return JSON.parse(localStorage.getItem(WA_STORE_SENT) || "{}"); } catch (_) { return {}; }
  }
  function markWaSent(uid, exp) {
    const m = getWaSentMap();
    m[`${uid}_${String(exp || "").slice(0, 10)}`] = Date.now();
    try { localStorage.setItem(WA_STORE_SENT, JSON.stringify(m)); } catch (_) {}
  }
  function isWaSent(uid, exp) {
    const m = getWaSentMap();
    return Boolean(m[`${uid}_${String(exp || "").slice(0, 10)}`]);
  }

  function renderWaMsg(tpl, sub) {
    const agent = localStorage.getItem(WA_STORE_AGENT) || localStorage.getItem("web_company_name") || "HARON NET";
    const debt = Number(sub.loan || sub.loanBalance || 0);
    const debtStr = debt > 0 ? Math.round(debt).toLocaleString("en-US") + " IQD" : "0 IQD";
    const debtLine = debt > 0 ? `المبلغ المتبقي (دين): ${debtStr}\n` : "";
    return String(tpl || DEFAULT_EXP_TPL)
      .replace(/\{name\}/g, sub.fullName || sub.username || "")
      .replace(/\{username\}/g, sub.username || "")
      .replace(/\{days\}/g, String(sub.days ?? 0))
      .replace(/\{expiry\}/g, String(sub.expiration || "—").slice(0, 10))
      .replace(/\{profile\}/g, sub.profile || "—")
      .replace(/\{debt\}/g, debtStr)
      .replace(/\{debt_line\}/g, debtLine)
      .replace(/\{agent\}/g, agent);
  }

  const HARON_ALERTS_WORKER = "https://haron-sas4-lic.haronmardin.workers.dev";

  function effDebtOfSub(s) {
    const raw = Number((s && (s.loan ?? s.loanBalance)) || 0);
    if (window.HaronDebtEngine && typeof window.HaronDebtEngine.resolveEffectiveDebt === "function") {
      return Number(window.HaronDebtEngine.resolveEffectiveDebt(s.id, raw) || 0);
    }
    return raw;
  }

  function effPhoneOfSub(s) {
    if (typeof window.getEffectiveWebPhone === "function") return window.getEffectiveWebPhone(s);
    return String((s && (s.phone || s.mobile || s.phoneNumber)) || "").trim();
  }

  function getAlertLists() {
    const thresh = getWaThreshold();
    const subs = Array.isArray(window.allSubs) ? window.allSubs : [];
    const debtors = subs
      .filter((s) => effDebtOfSub(s) > 0.5)
      .sort((a, b) => effDebtOfSub(b) - effDebtOfSub(a));
    const expSoon = subs
      .filter((s) => s.isActive && Number(s.days || 0) >= 0 && Number(s.days || 0) <= thresh)
      .sort((a, b) => Number(a.days || 0) - Number(b.days || 0));
    return { thresh, debtors, expSoon };
  }

  function updateHomeAlertsCardSubtitle() {
    const subEl = document.getElementById("bentoAlertsSub");
    if (!subEl) return;
    const { debtors, expSoon } = getAlertLists();
    if (Array.isArray(window.allSubs) && window.allSubs.length > 0) {
      subEl.textContent = `المديونين: ${debtors.length} · قرب الانتهاء: ${expSoon.length} · واتساب وتنبيه التطبيق`;
    } else {
      subEl.textContent = "إرسال تنبيه واتساب أو تنبيه التطبيق للمديونين وقرب الانتهاء";
    }
  }
  window.__haronUpdateHomeAlertsSub = updateHomeAlertsCardSubtitle;

  function buildAlertMessage(s, kind) {
    const agent = localStorage.getItem(WA_STORE_AGENT) || localStorage.getItem("web_company_name") || "إدارة الشبكة";
    const name = s.fullName || s.username || "المشترك";
    const debt = Math.round(effDebtOfSub(s));
    if (kind === "debt" || (kind !== "expiring" && debt > 0)) {
      return {
        title: "💳 تذكير بتسديد الدين",
        text: `مرحباً ${name}، نود تذكيركم بوجود مبلغ دين قدره ${debt.toLocaleString("en-US")} IQD على اشتراك الإنترنت (${s.profile || "الإنترنت"}). يرجى المبادرة بالتسديد، شكراً لتعاونكم.\n— ${agent}`
      };
    }
    const tpl = localStorage.getItem(WA_STORE_EXP_TPL) || DEFAULT_EXP_TPL;
    return {
      title: "⏳ تذكير بقرب انتهاء الاشتراك",
      text: renderWaMsg(tpl, Object.assign({}, s, { loan: debt }))
    };
  }

  async function resolveAlertsCloudId() {
    let phone = "", deviceId = "";
    try {
      if (typeof Sas4License !== "undefined" && typeof Sas4License.status === "function") {
        const st = await Sas4License.status();
        if (st) {
          phone = String(st.phone || "").trim();
          deviceId = String(st.device || "").trim();
        }
      }
    } catch (_) {}
    if (!phone && window.currentLicStatus) {
      phone = String(window.currentLicStatus.phone || "").trim();
      deviceId = deviceId || String(window.currentLicStatus.device || "").trim();
    }
    if (!deviceId && typeof Sas4License !== "undefined" && typeof Sas4License.deviceCode === "function") {
      try { deviceId = String(await Sas4License.deviceCode() || "").trim(); } catch (_) {}
    }
    if (!localStorage.getItem("haron_sub_sync_secret") && typeof window.__wSubFetchInfo === "function") {
      try { await window.__wSubFetchInfo(true); } catch (_) {}
    }
    const syncSecret = String(localStorage.getItem("haron_sub_sync_secret") || "").trim();
    return { phone, deviceId, syncSecret };
  }

  async function postSubAppNoticeBatch(payload) {
    const id = await resolveAlertsCloudId();
    if (!id.phone) {
      return { ok: false, error: "يجب تفعيل الاشتراك السحابي وربط تطبيق المشتركين أولاً" };
    }
    try {
      const r = await fetch(HARON_ALERTS_WORKER + "/api/sub/agent/notice", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify(Object.assign({
          phone: id.phone,
          deviceId: id.deviceId,
          syncSecret: id.syncSecret,
          action: "add"
        }, payload))
      });
      const j = await r.json().catch(() => ({ ok: false, error: "استجابة غير صالحة" }));
      return (r.ok && j && j.ok)
        ? { ok: true, count: payload.targets ? payload.targets.length : 1 }
        : { ok: false, error: (j && j.error) || "تعذر إرسال التنبيه — تأكد من ربط تطبيق المشتركين" };
    } catch (_) {
      return { ok: false, error: "تعذر الاتصال بالسيرفر" };
    }
  }

  function sentStampFor(s, kind) {
    return kind === "debt" ? ("debt_" + Math.round(effDebtOfSub(s))) : String(s.expiration || "");
  }

  window.haronSendSingleWaAlert = function (uid, kind = "expiring") {
    const s = findSub(uid, "");
    if (!s) return;
    const rawPh = effPhoneOfSub(s);
    const intl = normalizeIraqPhone(rawPh);
    if (!intl) {
      if (typeof window.openWebPhoneModal === "function") return window.openWebPhoneModal(s.id, "wa");
      return toast("لا يوجد رقم هاتف مسجل لهذا المشترك");
    }
    const msg = buildAlertMessage(s, kind);
    markWaSent(s.id, sentStampFor(s, kind));
    window.open(`https://wa.me/${intl}?text=${encodeURIComponent(msg.text)}`, "_blank", "noopener");
  };

  window.haronSendSingleAppAlert = async function (uid, kind = "expiring", btnEl = null) {
    const s = findSub(uid, "");
    if (!s || !s.username) return toast("تعذر تحديد المشترك");
    const oldTxt = btnEl ? btnEl.textContent : "";
    if (btnEl) { btnEl.disabled = true; btnEl.textContent = "⏳..."; }
    const msg = buildAlertMessage(s, kind);
    const res = await postSubAppNoticeBatch({
      target: String(s.username).trim(),
      type: kind === "debt" ? "warning" : "info",
      title: msg.title,
      body: msg.text
    });
    if (btnEl) {
      btnEl.disabled = false;
      btnEl.textContent = res.ok ? "✓ أُرسل" : oldTxt;
      if (res.ok) setTimeout(() => { btnEl.textContent = oldTxt; }, 1800);
    }
    toast(res.ok ? `✓ تم إرسال تنبيه التطبيق إلى ${s.fullName || s.username}` : `✗ ${res.error}`);
  };

  window.__haronAlertsBulkWa = function (section) {
    const { debtors, expSoon } = getAlertLists();
    const isDebt = section === "debtors";
    const list = isDebt ? debtors : expSoon;
    const kind = isDebt ? "debt" : "expiring";
    const withPh = list.filter((s) => normalizeIraqPhone(effPhoneOfSub(s)));
    if (!withPh.length) return toast("لا يوجد مشتركين بأرقام هواتف صالحة في هذا القسم");
    const next = withPh.find((s) => !isWaSent(s.id, sentStampFor(s, kind))) || withPh[0];
    window.haronSendSingleWaAlert(next.id, kind);
    renderWaModal();
  };

  window.__haronAlertsBulkApp = async function (section, btnEl) {
    const { debtors, expSoon } = getAlertLists();
    const isDebt = section === "debtors";
    const list = isDebt ? debtors : expSoon;
    const usernames = Array.from(new Set(list.map((s) => String(s.username || "").trim().toLowerCase()).filter(Boolean)));
    if (!usernames.length) return toast("لا يوجد مشتركين في هذا القسم حالياً");
    const lbl = isDebt ? "جميع المديونين" : "جميع قريبي الانتهاء";
    if (!confirm(`إرسال تنبيه تطبيق المشتركين إلى ${lbl} (${usernames.length} مشترك)؟`)) return;
    const oldTxt = btnEl ? btnEl.textContent : "";
    if (btnEl) { btnEl.disabled = true; btnEl.textContent = "⏳ جاري الإرسال للكل..."; }
    const agent = localStorage.getItem(WA_STORE_AGENT) || localStorage.getItem("web_company_name") || "إدارة الشبكة";
    const payload = isDebt
      ? {
          targets: usernames,
          type: "warning",
          title: "💳 تذكير بتسديد الدين",
          body: `مرحباً، يرجى مراجعة ${agent} لتسديد مبلغ الدين المسجّل على حساب الإنترنت الخاص بكم. شكراً لتعاونكم.`
        }
      : {
          targets: usernames,
          type: "info",
          title: "⏳ تذكير بقرب انتهاء الاشتراك",
          body: `مرحباً، اشتراك الإنترنت الخاص بكم لدى ${agent} قريب من الانتهاء. يرجى المبادرة بالتجديد لضمان استمرار الخدمة دون انقطاع.`
        };
    const res = await postSubAppNoticeBatch(payload);
    if (btnEl) { btnEl.disabled = false; btnEl.textContent = oldTxt; }
    toast(res.ok ? `✓ تم إرسال تنبيه التطبيق إلى ${usernames.length} مشترك بنجاح` : `✗ ${res.error}`);
  };

  window.openWebWhatsAppQueueModal = function (tab = "debtors") {
    _waTab = (tab === "expiring" || tab === "templates") ? tab : "debtors";
    renderWaModal();
  };

  function renderWaModal() {
    const { thresh, debtors, expSoon } = getAlertLists();
    updateHomeAlertsCardSubtitle();

    const tabBtn = (k, lbl, col = "var(--m-green)") => {
      const on = _waTab === k;
      return `<button type="button" class="btn btn-sm btn-ghost" style="${on ? `background:${col};color:#041A12;border-color:${col};font-weight:900` : "font-weight:800"}" onclick="window.openWebWhatsAppQueueModal('${k}')">${lbl}</button>`;
    };

    let body = "";
    if (_waTab === "templates") {
      const expTpl = localStorage.getItem(WA_STORE_EXP_TPL) || DEFAULT_EXP_TPL;
      const renTpl = localStorage.getItem(WA_STORE_REN_TPL) || DEFAULT_REN_TPL;
      const agent = localStorage.getItem(WA_STORE_AGENT) || localStorage.getItem("web_company_name") || "";
      body = `
        <div class="box">
          <label>عدد أيام «قرب الانتهاء» (1 إلى 14 يوم)</label>
          <input id="waCfgDays" type="number" min="1" max="14" dir="ltr" value="${thresh}">
          <label>اسم الشبكة / الوكيل (يظهر مكان {agent})</label>
          <input id="waCfgAgent" type="text" value="${esc(agent)}" placeholder="مثال: شبكة هارون نت">
          <label>قالب تنبيه قرب الانتهاء</label>
          <textarea id="waCfgExpTpl" rows="4">${esc(expTpl)}</textarea>
          <label>قالب وصل التجديد</label>
          <textarea id="waCfgRenTpl" rows="3">${esc(renTpl)}</textarea>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            <button type="button" class="btn btn-green" onclick="window.__waSaveSettings()">✓ حفظ الإعدادات</button>
            <button type="button" class="btn btn-ghost" onclick="window.__waResetTemplates()">↺ الافتراضي</button>
          </div>
        </div>
      `;
    } else {
      const isDebtTab = _waTab === "debtors";
      const list = isDebtTab ? debtors : expSoon;
      const kind = isDebtTab ? "debt" : "expiring";

      const topActions = `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px">
          <button type="button" class="btn btn-green" style="margin:0;padding:11px 8px;font-size:13px" onclick="window.__haronAlertsBulkWa('${_waTab}')">💬 تنبيه واتساب</button>
          <button type="button" class="btn" style="margin:0;padding:11px 8px;font-size:13px;background:#38BDF8;color:#041826" onclick="window.__haronAlertsBulkApp('${_waTab}', this)">🔔 تنبيه التطبيق (للكل ${list.length})</button>
        </div>
      `;

      const itemsHtml = list.length ? list.slice(0, 150).map((s) => {
        const rawPh = effPhoneOfSub(s);
        const intl = normalizeIraqPhone(rawPh);
        const sent = isWaSent(s.id, sentStampFor(s, kind));
        const debt = Math.round(effDebtOfSub(s));
        const badgeHtml = isDebtTab
          ? `<span style="font-size:11.5px;font-weight:800;padding:3px 9px;border-radius:99px;background:var(--m-amber-bg);color:var(--m-amber)" dir="ltr">${debt.toLocaleString("en-US")} IQD</span>`
          : `<span style="font-size:11.5px;font-weight:800;padding:3px 9px;border-radius:99px;background:${Number(s.days || 0) <= 1 ? "var(--m-red-bg)" : "var(--m-amber-bg)"};color:${Number(s.days || 0) <= 1 ? "var(--m-red)" : "var(--m-amber)"}">${Number(s.days || 0)} يوم</span>`;
        return `<div class="box" style="margin-bottom:8px;padding:10px 12px;border-color:${sent ? "var(--m-green)" : "var(--m-border)"}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
            <div style="min-width:0">
              <b style="font-size:14px">${esc(s.fullName || s.username)}</b>
              <div style="font-size:11.5px;color:var(--m-muted);margin-top:2px" dir="ltr">${esc(s.username)} · ${esc(rawPh || "بدون رقم")}</div>
            </div>
            ${badgeHtml}
          </div>
          ${(!isDebtTab && debt > 0) ? `<div style="font-size:11.5px;color:var(--m-amber);margin-top:4px">💳 دين إضافي: ${debt.toLocaleString("en-US")} IQD</div>` : ""}
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:8px">
            ${intl
              ? `<button type="button" class="btn btn-sm ${sent ? "btn-ghost" : "btn-green"}" onclick="window.haronSendSingleWaAlert(${Number(s.id) || 0},'${kind}');window.openWebWhatsAppQueueModal('${_waTab}')">${sent ? "✓ واتساب (إعادة)" : "💬 تنبيه واتساب"}</button>`
              : `<button type="button" class="btn btn-sm btn-ghost" onclick="window.openWebPhoneModal && window.openWebPhoneModal(${Number(s.id) || 0},'wa')">+ إضافة هاتف (واتساب)</button>`
            }
            <button type="button" class="btn btn-sm btn-ghost" style="color:var(--m-sky);border-color:rgba(56,189,248,.45)" onclick="window.haronSendSingleAppAlert(${Number(s.id) || 0},'${kind}',this)">🔔 تنبيه التطبيق</button>
          </div>
        </div>`;
      }).join("") : `<div class="box" style="text-align:center;color:var(--m-muted);padding:22px">لا يوجد مشتركين في قسم ${isDebtTab ? "المديونين" : "قرب الانتهاء"} حالياً ✓</div>`;

      body = topActions + itemsHtml;
    }

    openModal("🔔 تنبيهات المديونين وقرب الانتهاء", `المديونين: ${debtors.length} · قرب الانتهاء (≤ ${thresh} أيام): ${expSoon.length}`, `
      <div style="display:grid;grid-template-columns:1fr 1fr auto;gap:6px;margin-bottom:10px">
        ${tabBtn("debtors", `💳 المديونين (${debtors.length})`, "var(--m-amber,#F59E0B)")}
        ${tabBtn("expiring", `⏳ قرب الانتهاء (${expSoon.length})`, "var(--m-green,#22C55E)")}
        ${tabBtn("templates", "⚙", "var(--m-sky,#38BDF8)")}
      </div>
      ${body}
    `);
  }

  function findSub(id, uname) {
    const subs = Array.isArray(window.allSubs) ? window.allSubs : [];
    return subs.find((s) => (id && Number(s.id) === Number(id)) || (uname && s.username === uname)) || null;
  }

  window.__waSendToSub = function (id, uname) {
    const s = findSub(id, uname);
    if (s) window.haronSendSingleWaAlert(s.id, "expiring");
  };

  window.__waCopyForSub = function (id, uname) {
    const s = findSub(id, uname);
    if (!s) return;
    const tpl = localStorage.getItem(WA_STORE_EXP_TPL) || DEFAULT_EXP_TPL;
    copyStr(renderWaMsg(tpl, s), "تم نسخ رسالة التنبيه ✓");
  };

  window.__waSaveSettings = function () {
    const d = Math.max(1, Math.min(14, parseInt(document.getElementById("waCfgDays")?.value || "3", 10) || 3));
    const ag = String(document.getElementById("waCfgAgent")?.value || "").trim();
    const exp = String(document.getElementById("waCfgExpTpl")?.value || "").trim() || DEFAULT_EXP_TPL;
    const ren = String(document.getElementById("waCfgRenTpl")?.value || "").trim() || DEFAULT_REN_TPL;
    localStorage.setItem(WA_STORE_DAYS, String(d));
    localStorage.setItem(WA_STORE_AGENT, ag);
    localStorage.setItem(WA_STORE_EXP_TPL, exp);
    localStorage.setItem(WA_STORE_REN_TPL, ren);
    toast("تم حفظ الإعدادات والقوالب ✓");
    if (typeof window.renderList === "function") window.renderList();
    renderWaModal();
  };

  window.__waResetTemplates = function () {
    localStorage.removeItem(WA_STORE_EXP_TPL);
    localStorage.removeItem(WA_STORE_REN_TPL);
    toast("تمت استعادة القوالب الافتراضية ✓");
    renderWaModal();
  };

  // =========================================================================
  // 5) ربط تلقائي مع دورة حياة الصفحة وتبديل البوابات
  // =========================================================================
  function hookLifecycle() {
    syncHomeToolsCards();
    ["loadMetrics", "doLogin", "updateElBrandChrome", "renderList"].forEach((fn) => {
      if (typeof window[fn] === "function" && !window[fn].__parityWrapped) {
        const orig = window[fn];
        const wrapped = function (...args) {
          syncHomeToolsCards();
          const r = orig.apply(this, args);
          if (typeof window.__haronUpdateHomeAlertsSub === 'function') window.__haronUpdateHomeAlertsSub();
          return r;
        };
        wrapped.__parityWrapped = true;
        window[fn] = wrapped;
      }
    });
    if (typeof window.haronWebOpenAddSub === "function" && !window.haronWebOpenAddSub.__elWrapped) {
      const origAdd = window.haronWebOpenAddSub;
      const wrappedAdd = function (...args) {
        if (getPortalMode() === "earthlink" && typeof window.elOpenCreateUserModal === "function") {
          return window.elOpenCreateUserModal();
        }
        return origAdd.apply(this, args);
      };
      wrappedAdd.__elWrapped = true;
      window.haronWebOpenAddSub = wrappedAdd;
    }
  }

  window.addEventListener("DOMContentLoaded", () => {
    hookLifecycle();
    setTimeout(hookLifecycle, 400);
    setTimeout(hookLifecycle, 1200);
  });
  setTimeout(hookLifecycle, 200);
})();


// === HARON_WEB_SUB_BRIDGE_START ===
(function () {
  const WORKER = "https://haron-sas4-lic.haronmardin.workers.dev";
  const NOTICE_EP = "/api/sub/agent/notice";
  const SUB_APK_URL = "https://github.com/HARON-NET/HARON-NET/releases/latest/download/HARON_NET.apk";
  const SUB_SITE_URL = "https://haron-net.github.io/";
  const SUB_WEB_PORTAL_URL = "https://haron-net.github.io/sub/";
  function buildSubWebUrl(code) {
    const c = String(code || "").trim();
    return c ? `${SUB_WEB_PORTAL_URL}?code=${encodeURIComponent(c)}` : SUB_WEB_PORTAL_URL;
  }
  const K_CODE = "haron_sub_agent_code";
  const K_SEC = "haron_sub_sync_secret";
  const K_CNT = "haron_sub_last_count";
  const K_TS = "haron_sub_last_sync_ts";
  const K_NET = "haron_sub_net_name";
  const K_WA = "haron_sub_wa_phone";
  const K_CALL = "haron_sub_call_phone";
  const K_AUTO = "haron_sub_auto_sync";

  let _autoSyncBusy = false;

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function showToast(msg) {
    if (typeof window.elToast === "function") return window.elToast(msg);
    let el = document.getElementById("haronParityToast");
    if (!el) {
      el = document.createElement("div");
      el.id = "haronParityToast";
      el.style.cssText =
        "position:fixed;bottom:86px;left:50%;transform:translateX(-50%);z-index:9999;" +
        "background:var(--m-card,#0F172A);color:var(--m-text,#F8FAFC);border:1px solid var(--m-sky,#38BDF8);" +
        "padding:9px 16px;border-radius:13px;font-size:13px;font-weight:800;box-shadow:0 10px 26px rgba(0,0,0,.45);" +
        "transition:opacity .2s;max-width:92vw;text-align:center;";
      document.body.appendChild(el);
    }
    el.textContent = String(msg || "");
    el.style.opacity = "1";
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.style.opacity = "0"; }, 2800);
  }

  function copyTxt(val, msg = "تم النسخ ✓") {
    const s = String(val || "").trim();
    if (!s) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(s).then(() => showToast(msg)).catch(() => showToast(msg));
    } else {
      const ta = document.createElement("textarea");
      ta.value = s;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); } catch (_) {}
      ta.remove();
      showToast(msg);
    }
  }

  function fmtUptime(sec) {
    const s = Math.max(0, Number(sec || 0));
    if (!s) return "";
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    const m = Math.floor((s % 3600) / 60);
    if (d > 0) return `${d}d ${h}h`;
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m`;
  }

  function buildUsersArray(subs) {
    if (!Array.isArray(subs)) return [];
    const out = [];
    for (const u of subs) {
      const uname = String(u.username || "").trim();
      if (!uname) continue;
      out.push({
        u: uname,
        n: String(u.fullName || uname).trim(),
        p: String(u.profile || u.profileName || "").trim(),
        exp: String(u.expiration || "").trim(),
        d: Number(u.days ?? u.remainingDays ?? 0),
        on: Boolean(u.isOnline),
        act: Boolean(u.isActive !== undefined ? u.isActive : (Number(u.days || 0) > 0)),
        ip: String(u.ip || u.ipAddress || "").trim(),
        up: fmtUptime(u.uptime || u.uptimeSec || 0),
        debt: Number(u.loan || u.loanBalance || 0),
        price: String(u.balance || u.price || "").trim(),
        ph: String(u.phone || u.mobile || "").trim()
      });
    }
    return out;
  }

  async function resolveCloudIdentity() {
    let token = "", phone = "", key = "", deviceId = "", name = "";
    try {
      if (typeof window.haronGetCloudIdentity === "function") {
        const id = await window.haronGetCloudIdentity();
        if (id) {
          token = String(id.token || "").trim();
          phone = String(id.phone || "").trim();
          key = String(id.key || "").trim();
          deviceId = String(id.deviceId || "").trim();
          name = String(id.name || "").trim();
        }
      }
    } catch (_) {}
    const ls = window.localStorage;
    if (!phone) phone = (ls.getItem("lic_cloud_phone") || ls.getItem("cloud_phone") || "").trim();
    if (!token) token = (ls.getItem("lic_cloud_token") || ls.getItem("cloud_token") || "").trim();
    if (!key) key = (ls.getItem("lic_cloud_key") || ls.getItem("cloud_key") || "").trim();
    if (!deviceId || deviceId.startsWith("web_")) {
      try {
        if (window.Sas4License && typeof window.Sas4License.status === "function") {
          const st = await window.Sas4License.status();
          const rd = st && (st.deviceCode || st.devCode || st.deviceId || st.device);
          if (rd) deviceId = String(rd).trim();
          if (!phone && st && st.phone) phone = String(st.phone).trim();
        }
      } catch (_) {}
    }
    if (!deviceId) {
      const domDev = String(document.getElementById("licDevCode")?.textContent || "").trim();
      if (domDev && domDev !== "-----") deviceId = domDev;
    }
    // توحيد صيغة الرقم العراقي (07XXXXXXXXX)
    const pDigits = phone.replace(/[^0-9]/g, "");
    if (pDigits.startsWith("9647") && pDigits.length === 13) phone = "0" + pDigits.slice(3);
    else if (pDigits.startsWith("7") && pDigits.length === 10) phone = "0" + pDigits;
    return { token, phone, key, deviceId, name };
  }

  function paintSubCardSummary() {
    const codeEl = document.getElementById("webSubAppCode");
    const cntEl = document.getElementById("webSubAppCount");
    const code = (localStorage.getItem(K_CODE) || "").trim();
    const subs = Array.isArray(window.allSubs) ? window.allSubs : [];
    const savedCnt = parseInt(localStorage.getItem(K_CNT) || "0", 10) || 0;
    const displayCnt = subs.length > 0 ? subs.length : savedCnt;
    if (codeEl) codeEl.textContent = code || "اضغط للتفعيل";
    if (cntEl) cntEl.textContent = `● ${displayCnt} مشترك`;
  }
  window.paintWebSubAppCard = paintSubCardSummary;

  async function autoSyncIfEnabled() {
    const subs = Array.isArray(window.allSubs) ? window.allSubs : [];
    if (!subs.length) return;
    if (localStorage.getItem(K_AUTO) === "0") return;
    const code = (localStorage.getItem(K_CODE) || "").trim();
    if (!code) return;
    const lastTs = parseInt(localStorage.getItem(K_TS) || "0", 10) || 0;
    if (Date.now() - lastTs < 300000) return;
    if (_autoSyncBusy) return;
    _autoSyncBusy = true;
    try {
      const id = await resolveCloudIdentity();
      if (!id.phone) return;
      const res = await fetch(WORKER + "/api/sub/agent/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({
          token: id.token || undefined,
          cloudToken: id.token || undefined,
          key: id.key || undefined,
          phone: id.phone,
          deviceId: id.deviceId,
          deviceCode: id.deviceId,
          syncSecret: localStorage.getItem(K_SEC) || "",
          users: buildUsersArray(subs)
        })
      }).then((r) => r.json()).catch(() => ({}));
      if (res && res.ok) {
        if (res.agentCode) localStorage.setItem(K_CODE, String(res.agentCode));
        if (res.syncSecret) localStorage.setItem(K_SEC, String(res.syncSecret));
        localStorage.setItem(K_CNT, String(res.syncedCount ?? subs.length));
        localStorage.setItem(K_TS, String(Date.now()));
        paintSubCardSummary();
      }
    } catch (_) {
    } finally {
      _autoSyncBusy = false;
    }
  }

  function openSheet(title, sub, bodyHtml) {
    if (typeof window.elOpenSheet === "function") {
      window.elOpenSheet(title, sub, bodyHtml);
      return;
    }
    let m = document.getElementById("haronParityModal");
    if (!m) {
      m = document.createElement("div");
      m.id = "haronParityModal";
      m.className = "modal-bg";
      m.style.zIndex = "88";
      m.onclick = (e) => { if (e.target === m) m.style.display = "none"; };
      document.body.appendChild(m);
    }
    m.innerHTML = `<div class="card" style="width:100%;max-width:520px;max-height:90vh;display:flex;flex-direction:column;padding:16px">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;border-bottom:1px solid var(--m-divider,#1E293B);padding-bottom:8px">
        <div><b style="font-size:15.5px">${esc(title)}</b>${sub ? `<div style="font-size:11.5px;color:var(--m-muted)">${esc(sub)}</div>` : ""}</div>
        <button type="button" class="btn btn-sm btn-ghost" style="width:auto" onclick="document.getElementById('haronParityModal').style.display='none'">إغلاق</button>
      </div>
      <div style="overflow-y:auto;flex:1">${bodyHtml}</div>
    </div>`;
    m.style.display = "flex";
  }

  let _lastSubReqPollAt = 0;
  let _lastSubInfoPollAt = 0;

  window.__wSubFetchInfo = async function (force = false) {
    const now = Date.now();
    if (!force && now - _lastSubInfoPollAt < 8000 && localStorage.getItem(K_CODE)) return;
    _lastSubInfoPollAt = now;
    const id = await resolveCloudIdentity();
    if (!id.phone) return;
    try {
      const r = await fetch(WORKER + "/api/sub/agent/info", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({
          phone: id.phone,
          deviceId: id.deviceId,
          syncSecret: localStorage.getItem(K_SEC) || ""
        })
      });
      const res = await r.json().catch(() => ({}));
      if (res && res.ok) {
        const code = String(res.agentCode || "").trim();
        const sec = String(res.syncSecret || "").trim();
        const nm = String(res.networkName || "").trim();
        const wa = String(res.whatsappPhone || "").trim();
        const cp = String(res.callPhone || "").trim();
        const cnt = Number(res.count || 0);
        if (code) localStorage.setItem(K_CODE, code);
        if (sec) localStorage.setItem(K_SEC, sec);
        if (nm) localStorage.setItem(K_NET, nm);
        if (wa) localStorage.setItem(K_WA, wa);
        if (cp) localStorage.setItem(K_CALL, cp);
        localStorage.setItem(K_CNT, String(cnt));

        const pill = document.getElementById("wSubCodePill");
        const cEl = document.getElementById("wSubCloudCnt");
        const nmInp = document.getElementById("wSubNetInp");
        const waInp = document.getElementById("wSubWaInp");
        const cpInp = document.getElementById("wSubCallInp");
        if (pill && code) pill.textContent = code;
        if (cEl) cEl.textContent = String(cnt);
        const hcEl = document.getElementById("wSubHeroSyncCnt");
        if (hcEl) hcEl.textContent = String(cnt);
        if (nmInp && !nmInp.value && nm) nmInp.value = nm;
        if (waInp && !waInp.value && wa) waInp.value = wa;
        if (cpInp && !cpInp.value && cp) cpInp.value = cp;
      }
    } catch (_) {}
  };
  let _subTabRenderedOnce = false;
  let _lastSubReqItems = [];
  let _wSubRenewCtx = null;

  function setDockReqBadge(cnt) {
    const n = Number(cnt || 0);
    const b1 = document.getElementById("navSubReqBadge");
    if (b1) {
      b1.textContent = n > 9 ? "9+" : String(n);
      b1.style.display = n > 0 ? "inline-flex" : "none";
    }
    const b2 = document.getElementById("wSubReqCountBadge");
    if (b2) {
      b2.textContent = String(n);
      b2.style.display = n > 0 ? "inline-flex" : "none";
    }
  }

  function reqKindMeta(k) {
    if (k === "renew_debt") return { lbl: "طلب تجديد (دين)", col: "var(--m-amber,#FBBF24)", bg: "rgba(251,191,36,0.16)" };
    if (k === "outage") return { lbl: "بلاغ انقطاع", col: "var(--m-red,#F87171)", bg: "rgba(248,113,113,0.16)" };
    if (k === "support") return { lbl: "دعم فني", col: "var(--m-sky,#38BDF8)", bg: "rgba(56,189,248,0.16)" };
    return { lbl: "طلب تجديد (كاش)", col: "var(--m-green,#34D399)", bg: "rgba(52,211,153,0.16)" };
  }

  async function sendAutoNoticeWeb(id, targetUser, title, body) {
    try {
      await fetch(WORKER + NOTICE_EP, {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({
          phone: id.phone,
          deviceId: id.deviceId,
          syncSecret: localStorage.getItem(K_SEC) || "",
          action: "add",
          target: targetUser,
          title,
          body
        })
      });
    } catch (_) {}
  }

  let _wSubReqFilter = "all";
  let _wSubLastReqResp = null;

  window.__wSubSetReqFilter = function (f) {
    _wSubReqFilter = f || "all";
    document.querySelectorAll(".wsub-fchip").forEach((b) => {
      b.classList.toggle("on", b.getAttribute("data-f") === _wSubReqFilter);
    });
    if (_wSubLastReqResp) renderWebSubRequestsList(_wSubLastReqResp);
  };

  window.__wSubSwitchSeg = function (idx) {
    const seg = Number(idx || 0);
    [0, 1, 2].forEach((i) => {
      const pane = document.getElementById("wSubSegPane" + i);
      const btn = document.getElementById("wSubSegBtn" + i);
      if (pane) pane.style.display = i === seg ? "block" : "none";
      if (btn) btn.classList.toggle("on", i === seg);
    });
  };

  window.__wSubApplyNoticePreset = function (title, body) {
    const t = document.getElementById("wSubNotTitle");
    const b = document.getElementById("wSubNotBody");
    if (t) t.value = title;
    if (b) b.value = body;
  };

  function renderWebSubRequestsList(res) {
    _wSubLastReqResp = res;
    const host = document.getElementById("wSubReqsListHost");
    const clrBtn = document.getElementById("wSubClearDoneBtn");
    if (!host) return;
    if (!res || !res.ok) {
      setDockReqBadge(0);
      if (clrBtn) clrBtn.style.display = "none";
      host.innerHTML = `<div class="wsub-empty-card" style="color:var(--m-red)">${esc((res && res.error) || "تعذر جلب الطلبات — تحقق من تفعيل حسابك")}</div>`;
      return;
    }
    const allItems = Array.isArray(res.items) ? res.items : [];
    _lastSubReqItems = allItems;
    const pend = Number(res.pendingCount || 0);
    setDockReqBadge(pend);
    const hasDone = allItems.some((x) => x && x.status !== "pending");
    if (clrBtn) clrBtn.style.display = hasDone ? "inline-flex" : "none";

    const items = allItems.filter((x) => {
      if (!x) return false;
      if (_wSubReqFilter === "pending") return x.status === "pending";
      if (_wSubReqFilter === "done") return x.status !== "pending";
      return true;
    });

    if (!items.length) {
      host.innerHTML = `<div class="wsub-empty-card">
        <b style="display:block;color:var(--m-text);font-size:14.5px;margin-bottom:4px">${_wSubReqFilter === "pending" ? "لا توجد طلبات معلّقة حالياً" : "لا توجد طلبات في هذا القسم"}</b>
        <span>أي طلب تجديد أو بلاغ انقطاع يرسله مشتركوك سيظهر هنا فوراً.</span>
      </div>`;
      return;
    }

    host.innerHTML = items.map((x) => {
      const km = reqKindMeta(x.kind);
      const isPend = x.status === "pending";
      const isRenew = x.kind === "renew_cash" || x.kind === "renew_debt";
      const stTxt = x.status === "approved" ? "مكتمل ✓" : (x.status === "rejected" ? "مرفوض" : "قيد الانتظار");
      const stCol = x.status === "approved" ? "var(--m-green)" : (x.status === "rejected" ? "var(--m-red)" : "var(--m-amber)");
      const dt = x.createdAt ? new Date(x.createdAt).toLocaleString("en-GB", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }) : "";
      const titleName = x.fullName && x.fullName !== x.username ? `${x.fullName} (@${x.username})` : (x.username || "مشترك");
      return `<div class="wsub-req-card${isPend ? " pend" : ""}">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px">
          <span style="padding:4px 11px;border-radius:999px;font-size:11.5px;font-weight:800;background:${km.bg};color:${km.col}">${esc(km.lbl)}</span>
          <span style="font-size:11.5px;font-weight:800;color:${stCol}">${stTxt}</span>
        </div>
        <div style="font-size:15px;font-weight:800;color:var(--m-text)">${esc(titleName)}</div>
        <div style="font-size:11.5px;color:var(--m-muted);margin-top:3px">${x.plan ? `الباقة: ${esc(x.plan)} · ` : ""}<span dir="ltr">${esc(dt)}</span></div>
        ${x.note ? `<div style="font-size:12.5px;color:var(--m-text);margin-top:8px;padding:8px 11px;border-radius:12px;background:var(--m-field);line-height:1.5">${esc(x.note)}</div>` : ""}
        ${x.phone ? `<a href="tel:${esc(x.phone)}" style="display:inline-block;margin-top:7px;font-size:12px;font-weight:800;color:var(--m-sky);text-decoration:none" dir="ltr">اتصال: ${esc(x.phone)}</a>` : ""}
        ${isPend ? `<div style="display:flex;gap:7px;margin-top:11px">
          <button type="button" class="btn btn-sm btn-green" style="flex:1.3;border-radius:999px" onclick="window.__wSubClickApprove('${esc(x.id)}')">${isRenew ? "✓ تجديد وموافقة" : "✓ موافقة وإتمام"}</button>
          <button type="button" class="btn btn-sm btn-ghost" style="flex:0.65;border-radius:999px;color:var(--m-red)" onclick="window.__wSubHandleReq('${esc(x.id)}','rejected','')">رفض</button>
        </div>` : ""}
      </div>`;
    }).join("");
  }

  window.__wSubFetchRequests = async function (force = false) {
    const now = Date.now();
    if (!force && now - _lastSubReqPollAt < 3500) return;
    _lastSubReqPollAt = now;
    const id = await resolveCloudIdentity();
    if (!id.phone) {
      const host = document.getElementById("wSubReqsListHost");
      if (host) host.innerHTML = `<div style="text-align:center;color:var(--m-amber);font-size:12.5px;padding:10px">فعّل اشتراكك السحابي أولاً لاستقبال طلبات المشتركين.</div>`;
      return;
    }
    const rBtn = document.getElementById("wSubReqRefreshBtn");
    if (rBtn && force) rBtn.textContent = "⏳ ...";
    try {
      const r = await fetch(WORKER + "/api/sub/agent/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({
          phone: id.phone,
          deviceId: id.deviceId,
          syncSecret: localStorage.getItem(K_SEC) || "",
          action: "list"
        })
      });
      const res = await r.json().catch(() => ({}));
      if (res && res.ok) {
        setDockReqBadge(res.pendingCount || 0);
        if (res.agentCode) {
          const ac = String(res.agentCode).trim();
          localStorage.setItem(K_CODE, ac);
          const pill = document.getElementById("wSubCodePill");
          if (pill) pill.textContent = ac;
        }
      }
      renderWebSubRequestsList(res);
    } catch (_) {
      const host = document.getElementById("wSubReqsListHost");
      if (host) host.innerHTML = `<div style="text-align:center;color:var(--m-red);font-size:12px;padding:10px">تعذر الاتصال بالسيرفر</div>`;
    } finally {
      if (rBtn) rBtn.textContent = "↻ تحديث";
    }
  };

  window.__wSubSetRenewPay = function (isPaid) {
    if (!_wSubRenewCtx) return;
    _wSubRenewCtx.isPaid = !!isPaid;
    const bPaid = document.getElementById("wSubPayPaidBtn");
    const bUnpaid = document.getElementById("wSubPayUnpaidBtn");
    const hint = document.getElementById("wSubPayHintBox");
    if (bPaid) {
      bPaid.style.background = isPaid ? "#16A34A" : "var(--m-field)";
      bPaid.style.color = isPaid ? "#FFF" : "var(--m-text)";
    }
    if (bUnpaid) {
      bUnpaid.style.background = !isPaid ? "#D97706" : "var(--m-field)";
      bUnpaid.style.color = !isPaid ? "#FFF" : "var(--m-text)";
    }
    if (hint) {
      const pLbl = _wSubRenewCtx.unitPrice || "مبلغ الباقة";
      hint.style.color = isPaid ? "var(--m-green)" : "var(--m-amber)";
      hint.textContent = isPaid
        ? "✓ واصل (كاش): سيتم تجديد الاشتراك بدون إضافة دين، وإرسال إشعار تلقائي لتطبيق المشترك."
        : `⏳ غير واصل (دين): سيتم تجديد الاشتراك وإضافة (${pLbl}) تلقائياً إلى سجل الديون، مع إرسال إشعار للمشترك.`;
    }
  };

  window.__wSubClickApprove = async function (reqId) {
    const item = _lastSubReqItems.find((x) => x && x.id === reqId);
    if (!item) return;
    const isRenew = item.kind === "renew_cash" || item.kind === "renew_debt";
    if (!isRenew) {
      const id = await resolveCloudIdentity();
      if (!id.phone) return;
      const nTitle = item.kind === "outage" ? "✅ تمت معالجة بلاغ الانقطاع" : "✅ تمت معالجة طلب الدعم الفني";
      const nBody = item.kind === "outage"
        ? "تمت مراجعة ومعالجة بلاغ انقطاع الخدمة الخاص بك من قبل الإدارة."
        : "تمت معالجة طلب الدعم الفني الخاص بك بنجاح من قبل الإدارة.";
      await sendAutoNoticeWeb(id, item.username, nTitle, nBody);
      await window.__wSubHandleReq(reqId, "approved", "");
      showToast("✓ تم إتمام الطلب وإرسال إشعار للمشترك");
      return;
    }

    const mode = (typeof window.isFtthMode === "function" && window.isFtthMode()) ? "ftth"
      : ((typeof window.isEarthlinkMode === "function" && window.isEarthlinkMode()) ? "earthlink" : "sas4");
    const subs = Array.isArray(window.allSubs) ? window.allSubs : [];
    const sub = subs.find((s) => String(s.username || "").toLowerCase() === String(item.username || "").toLowerCase())
      || subs.find((s) => String(s.id) === String(item.username));
    if (!sub) {
      showToast(`المشترك (${item.username}) غير موجود في قائمة البوابة الحالية`);
      return;
    }
    if (mode === "ftth") {
      window.__haronPendingSubReq = {
        reqId,
        username: item.username,
        portal: "ftth",
        initialPaid: item.kind !== "renew_debt"
      };
      if (typeof window.openFtthPurchaseModal === "function") {
        window.openFtthPurchaseModal(sub.id, false, item.plan || sub.profile || "");
      } else {
        showToast("تعذر فتح نافذة تجديد FTTH");
      }
      return;
    }
    if (mode === "earthlink") {
      window.__haronPendingSubReq = {
        reqId,
        username: item.username,
        portal: "earthlink",
        initialPaid: item.kind !== "renew_debt"
      };
      if (typeof window.elOpenRefillModal === "function") {
        window.elOpenRefillModal(sub.id);
      } else {
        showToast("تعذر فتح نافذة تجديد إيرثلنك");
      }
      return;
    }

    _wSubRenewCtx = {
      reqId,
      item,
      sub,
      isPaid: item.kind !== "renew_debt",
      userPrice: 0,
      unitPrice: "",
      planName: item.plan || sub.profile || ""
    };

    openSheet("تأكيد تجديد اشتراك المشترك", "سيتم التجديد الفعلي وإرسال إشعار تلقائي لتطبيق المشترك", `
      <div class="box" style="margin-bottom:10px">
        <div style="font-size:14px;font-weight:800;color:var(--m-text)">${esc(sub.fullName || item.fullName || sub.username)} <span dir="ltr" style="color:var(--m-muted);font-weight:700">(@${esc(sub.username)})</span></div>
        <div id="wSubRenewActInfo" style="font-size:12.5px;color:var(--m-sky);margin-top:6px">⏳ جاري جلب بيانات الباقة والسعر من السيرفر...</div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px">
        <button id="wSubPayPaidBtn" type="button" class="btn btn-sm" onclick="window.__wSubSetRenewPay(true)">✓ واصل (كاش)</button>
        <button id="wSubPayUnpaidBtn" type="button" class="btn btn-sm" onclick="window.__wSubSetRenewPay(false)">⏳ غير واصل (دين)</button>
      </div>
      <div id="wSubPayHintBox" class="box" style="font-size:12px;line-height:1.6;margin-bottom:10px"></div>
      <div id="wSubRenewErr" class="status" style="display:none;color:var(--m-red);margin-bottom:8px"></div>
      <button id="wSubRenewExecBtn" type="button" class="btn btn-green" disabled onclick="window.__wSubExecuteApprovedRenewal()">⏳ جاري التحضير...</button>
    `);
    window.__wSubSetRenewPay(_wSubRenewCtx.isPaid);

    try {
      const ra = await window.sasReq("GET", "user/activationData/" + sub.id);
      const d = ra && ra.json && ra.json.data ? ra.json.data : null;
      if (!ra || !ra.ok || !d) throw new Error("تعذر جلب بيانات التفعيل من سيرفر SAS4");
      _wSubRenewCtx.userPrice = Number(d.user_price || 0);
      _wSubRenewCtx.unitPrice = String(d.unit_price || _wSubRenewCtx.userPrice || "—");
      _wSubRenewCtx.planName = String(d.profile_name || _wSubRenewCtx.planName || "الإنترنت");
      const infoEl = document.getElementById("wSubRenewActInfo");
      if (infoEl) infoEl.innerHTML = `الباقة: <b>${esc(_wSubRenewCtx.planName)}</b> · السعر: <b>${esc(_wSubRenewCtx.unitPrice)}</b><br>رصيدك الحالي: <b style="color:var(--m-green)">${esc(d.manager_balance || "—")}</b>`;
      const btn = document.getElementById("wSubRenewExecBtn");
      if (btn) { btn.disabled = false; btn.textContent = "✓ تأكيد التجديد الآن"; }
      window.__wSubSetRenewPay(_wSubRenewCtx.isPaid);
    } catch (e) {
      const infoEl = document.getElementById("wSubRenewActInfo");
      if (infoEl) { infoEl.style.color = "var(--m-red)"; infoEl.textContent = "❌ " + (e.message || "فشل جلب السعر"); }
    }
  };

  window.__wSubCompleteExternalRenewal = async function (reqId, targetUser, planName, isPaid, priceLabel = "") {
    const id = await resolveCloudIdentity();
    if (!id.phone || !reqId) return;
    const payTxt = isPaid ? "واصل (مدفوع)" : (priceLabel ? `غير واصل (دين: ${priceLabel})` : "غير واصل (دين)");
    await sendAutoNoticeWeb(
      id,
      targetUser,
      "✅ تم تجديد اشتراكك بنجاح",
      `تمت الموافقة على طلبك وتجديد باقة (${planName || "الإنترنت"}) بنجاح — الحالة المالية: ${payTxt}.`
    );
    try {
      const ur = await fetch(WORKER + "/api/sub/agent/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({
          phone: id.phone,
          deviceId: id.deviceId,
          syncSecret: localStorage.getItem(K_SEC) || "",
          action: "update",
          id: reqId,
          status: "approved"
        })
      });
      const ures = await ur.json().catch(() => ({}));
      renderWebSubRequestsList(ures);
    } catch (_) {}
    showToast(isPaid ? "✅ تم تجديد الاشتراك (واصل) وإرسال الإشعار للمشترك" : "✅ تم تجديد الاشتراك (دين) وإرسال الإشعار للمشترك");
  };

  window.__wSubExecuteApprovedRenewal = async function () {
    const ctx = _wSubRenewCtx;
    if (!ctx) return;
    const btn = document.getElementById("wSubRenewExecBtn");
    const errEl = document.getElementById("wSubRenewErr");
    if (btn) { btn.disabled = true; btn.textContent = "⏳ جاري تجديد الاشتراك..."; }
    if (errEl) errEl.style.display = "none";
    try {
      const txId = typeof window.uuid === "function" ? window.uuid() : ("tx_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8));
      const r = await window.sasReq("POST", "user/activate", {
        method: "credit",
        pin: "",
        user_id: String(ctx.sub.id),
        money_collected: ctx.isPaid ? 1 : 0,
        comments: null,
        user_price: ctx.userPrice,
        issue_invoice: 0,
        transaction_id: txId,
        activation_units: 1
      });
      if (!r || !r.ok || !r.json || Number(r.json.status) !== 200) {
        const msg = (typeof window.trMsg === "function" && r && r.json && r.json.message)
          ? window.trMsg(r.json.message)
          : ((r && r.json && r.json.message) || "فشل تجديد الاشتراك على السيرفر");
        throw new Error(msg);
      }

      if (!ctx.isPaid && ctx.userPrice > 0 && window.HaronDebtEngine && typeof window.HaronDebtEngine.adjustUserDebt === "function") {
        await window.HaronDebtEngine.adjustUserDebt(ctx.sub.id, ctx.userPrice, `تجديد اشتراك غير واصل (${ctx.planName})`);
      }

      const id = await resolveCloudIdentity();
      if (id.phone) {
        const payTxt = ctx.isPaid ? "واصل (مدفوع)" : `غير واصل (دين: ${ctx.unitPrice})`;
        await sendAutoNoticeWeb(
          id,
          ctx.sub.username,
          "✅ تم تجديد اشتراكك بنجاح",
          `تمت الموافقة على طلبك وتجديد باقة (${ctx.planName}) بنجاح — الحالة المالية: ${payTxt}.`
        );
        const ur = await fetch(WORKER + "/api/sub/agent/requests", {
          method: "POST",
          headers: { "Content-Type": "application/json; charset=utf-8" },
          body: JSON.stringify({
            phone: id.phone,
            deviceId: id.deviceId,
            syncSecret: localStorage.getItem(K_SEC) || "",
            action: "update",
            id: ctx.reqId,
            status: "approved"
          })
        });
        const ures = await ur.json().catch(() => ({}));
        renderWebSubRequestsList(ures);
      }

      if (typeof window.closeFtthSheet === "function") window.closeFtthSheet();
      const pm = document.getElementById("haronParityModal");
      if (pm) pm.style.display = "none";
      if (typeof window.refreshAll === "function") window.refreshAll();
      showToast(ctx.isPaid ? "✅ تم تجديد الاشتراك (واصل) وإرسال الإشعار للمشترك" : "✅ تم تجديد الاشتراك وإضافة الدين وإرسال الإشعار للمشترك");
    } catch (e) {
      if (errEl) { errEl.style.display = "block"; errEl.textContent = "❌ " + (e.message || "فشل التجديد"); }
      if (btn) { btn.disabled = false; btn.textContent = "✓ تأكيد التجديد الآن"; }
    }
  };

  window.__wSubHandleReq = async function (reqId, status, username) {
    const id = await resolveCloudIdentity();
    if (!id.phone) return;
    try {
      const r = await fetch(WORKER + "/api/sub/agent/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({
          phone: id.phone,
          deviceId: id.deviceId,
          syncSecret: localStorage.getItem(K_SEC) || "",
          action: "update",
          id: reqId,
          status
        })
      });
      const res = await r.json().catch(() => ({}));
      renderWebSubRequestsList(res);
      if (status === "rejected") showToast("تم رفض الطلب");
    } catch (_) { showToast("تعذر تحديث حالة الطلب"); }
  };

  window.__wSubClearDoneReqs = async function () {
    const id = await resolveCloudIdentity();
    if (!id.phone) return;
    try {
      const r = await fetch(WORKER + "/api/sub/agent/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({
          phone: id.phone,
          deviceId: id.deviceId,
          syncSecret: localStorage.getItem(K_SEC) || "",
          action: "clear_done"
        })
      });
      const res = await r.json().catch(() => ({}));
      renderWebSubRequestsList(res);
      showToast("تم مسح الطلبات المكتملة ✓");
    } catch (_) {}
  };

  // ==================== قائمة اختيار وبحث المشتركين لخانة «المستهدف» ====================
  window.__wSubSelectTarget = function (usernameVal, displayLabel) {
    const inp = document.getElementById("wSubNotTarget");
    const disp = document.getElementById("wSubNotTargetDisp");
    if (inp) inp.value = usernameVal || "all";
    if (disp) disp.textContent = displayLabel || "الجميع (كل المشتركين)";
    if (typeof window.closeFtthSheet === "function") window.closeFtthSheet();
    const pm = document.getElementById("haronParityModal");
    if (pm) pm.style.display = "none";
  };

  window.__wSubFilterTargetPicker = function (queryRaw) {
    const listEl = document.getElementById("wSubTargetPickerList");
    if (!listEl) return;
    const subs = Array.isArray(window.allSubs) ? window.allSubs : [];
    const curVal = String(document.getElementById("wSubNotTarget")?.value || "all").trim();
    const q = String(queryRaw || "").trim().toLowerCase();
    let html = "";

    if (!q || "الجميع".includes(q) || "all".includes(q)) {
      const sel = curVal.toLowerCase() === "all";
      html += `<div onclick="window.__wSubSelectTarget('all','الجميع (كل المشتركين)')" style="cursor:pointer;display:flex;align-items:center;justify-content:space-between;padding:11px 13px;border-radius:15px;margin-bottom:6px;background:${sel ? "rgba(56,189,248,0.16)" : "var(--m-field)"};border:1px solid ${sel ? "var(--m-sky)" : "var(--m-border)"}">
        <div>
          <b style="font-size:13.5px;color:${sel ? "var(--m-sky)" : "var(--m-text)"};display:block">الجميع (كل المشتركين · ${subs.length})</b>
          <small style="font-size:11px;color:var(--m-muted)">يصل التبليغ إلى جميع مشتركي شبكتك</small>
        </div>
        ${sel ? '<b style="color:var(--m-sky)">✓</b>' : ""}
      </div>`;
    }

    const matched = !q ? subs : subs.filter((s) =>
      String(s.fullName || "").toLowerCase().includes(q) ||
      String(s.username || "").toLowerCase().includes(q) ||
      String(s.phone || "").includes(q)
    );

    if (!matched.length) {
      html += `<div style="text-align:center;color:var(--m-muted);font-size:12px;padding:14px">لا توجد نتائج مطابقة</div>`;
      if (q) {
        const clean = String(queryRaw || "").trim();
        html += `<button type="button" class="btn btn-sm btn-ghost" style="color:var(--m-sky)" onclick="window.__wSubSelectTarget('${esc(clean)}','@${esc(clean)}')">استخدام اسم المستخدم: ${esc(clean)}</button>`;
      }
    } else {
      html += matched.slice(0, 90).map((s) => {
        const u = String(s.username || "");
        const fn = String(s.fullName || u);
        const lbl = fn === u ? `@${u}` : `${fn} (@${u})`;
        const sel = curVal.toLowerCase() === u.toLowerCase();
        const stCol = s.isOnline ? "var(--m-green)" : (s.isActive ? "var(--m-sky)" : "var(--m-red)");
        const stTxt = s.isOnline ? "● متصل" : (s.isActive ? "● فعّال" : "● منتهي");
        return `<div data-sub-u="${esc(u)}" data-sub-lbl="${esc(lbl)}" onclick="window.__wSubSelectTarget(this.dataset.subU||'',this.dataset.subLbl||'')" style="cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;border-radius:14px;margin-bottom:5px;background:${sel ? "rgba(56,189,248,0.16)" : "var(--m-field)"};border:1px solid ${sel ? "var(--m-sky)" : "var(--m-border)"}">
          <div style="min-width:0;flex:1">
            <b style="font-size:13.5px;color:${sel ? "var(--m-sky)" : "var(--m-text)"};display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(fn)}</b>
            <small style="font-size:11px;color:var(--m-muted)" dir="ltr">@${esc(u)}${s.profile ? " · " + esc(s.profile) : ""}</small>
          </div>
          <span style="font-size:11px;font-weight:800;color:${sel ? "var(--m-sky)" : stCol};flex-shrink:0">${sel ? "✓ محدد" : stTxt}</span>
        </div>`;
      }).join("");
    }

    listEl.innerHTML = html;
  };

  window.__wSubOpenTargetPicker = function () {
    openSheet("اختيار المستهدف للتبليغ", "اختر الجميع أو ابحث عن مشترك محدد", `
      <input id="wSubTargetSearchInp" type="search" placeholder="🔍 ابحث بالاسم أو اليوزرنيم أو الهاتف..." oninput="window.__wSubFilterTargetPicker(this.value)" style="margin-bottom:10px">
      <div id="wSubTargetPickerList" style="max-height:56vh;overflow-y:auto"></div>
    `);
    window.__wSubFilterTargetPicker("");
    setTimeout(() => document.getElementById("wSubTargetSearchInp")?.focus(), 80);
  };

  function renderEmbeddedWebSubAppTab(forceFetch = false) {
    const host = document.getElementById("webSubTabHost");
    if (!host) return;
    const subs = Array.isArray(window.allSubs) ? window.allSubs : [];
    const code = (localStorage.getItem(K_CODE) || "").trim();
    const savedCnt = parseInt(localStorage.getItem(K_CNT) || "0", 10) || 0;
    const netName = localStorage.getItem(K_NET) || localStorage.getItem("web_company_name") || "";
    const waPh = localStorage.getItem(K_WA) || "";
    const callPh = localStorage.getItem(K_CALL) || "";
    const autoOn = localStorage.getItem(K_AUTO) !== "0";

    if (!_subTabRenderedOnce || !host.innerHTML.trim()) {
      _subTabRenderedOnce = true;
      host.innerHTML = `
      <div class="wsub-smart-wrap">
        <!-- 1. بطاقة البطل الذكية -->
        <div class="wsub-smart-hero">
          <div class="wsub-hero-top">
            <img src="./sub-icon.svg?v=20261211" alt="HARON NET" class="wsub-hero-logo">
            <div style="flex:1;min-width:0">
              <div class="wsub-hero-title">تطبيق المشتركين</div>
              <div class="wsub-hero-sub">HARON NET · أندرويد وآيفون</div>
            </div>
            <button type="button" class="wsub-hero-sync-pill" onclick="window.__wSubDoSync()">● <span id="wSubHeroSyncCnt">${savedCnt}</span> متزامن</button>
          </div>

          <div class="wsub-hero-codebar" onclick="window.__wSubCopyCode()">
            <span class="wsub-hero-codelbl">كود الشبكة</span>
            <b id="wSubCodePill" dir="ltr" class="wsub-hero-codeval">${code ? esc(code) : "غير مفعّل"}</b>
            <span class="wsub-hero-copytag">نسخ</span>
          </div>

          <div class="wsub-hero-actions">
            <button type="button" class="wsub-hact primary" onclick="window.__wSubShareWa()">مشاركة واتساب</button>
            <button type="button" class="wsub-hact" onclick="window.__wSubCopyWeb()">رابط الآيفون</button>
            <button type="button" class="wsub-hact" onclick="window.__wSubCopyApk()">رابط APK</button>
          </div>
        </div>

        <!-- 2. شريط التبديل الذكي (3 مساحات عمل) -->
        <div class="wsub-seg-bar">
          <button id="wSubSegBtn0" type="button" class="wsub-seg-btn on" onclick="window.__wSubSwitchSeg(0)">
            <span>الطلبات</span>
            <span id="wSubReqCountBadge" class="wsub-seg-badge" style="display:none">0</span>
          </button>
          <button id="wSubSegBtn1" type="button" class="wsub-seg-btn" onclick="window.__wSubSwitchSeg(1)">تبليغ</button>
          <button id="wSubSegBtn2" type="button" class="wsub-seg-btn" onclick="window.__wSubSwitchSeg(2)">الإعدادات</button>
        </div>

        <!-- المساحة 1: الطلبات -->
        <div id="wSubSegPane0" style="display:block">
          <div class="wsub-req-toolbar">
            <div class="wsub-fchips">
              <button type="button" class="wsub-fchip on" data-f="all" onclick="window.__wSubSetReqFilter('all')">الكل</button>
              <button type="button" class="wsub-fchip" data-f="pending" onclick="window.__wSubSetReqFilter('pending')">قيد الانتظار</button>
              <button type="button" class="wsub-fchip" data-f="done" onclick="window.__wSubSetReqFilter('done')">مكتمل</button>
            </div>
            <div style="display:flex;gap:6px">
              <button id="wSubClearDoneBtn" type="button" class="wsub-tbtn" style="display:none" onclick="window.__wSubClearDoneReqs()">مسح</button>
              <button id="wSubReqRefreshBtn" type="button" class="wsub-tbtn sky" onclick="window.__wSubFetchRequests(true)">↻ تحديث</button>
            </div>
          </div>
          <div id="wSubReqsListHost"><div class="wsub-empty-card">جاري فحص الطلبات الواردة...</div></div>
        </div>

        <!-- المساحة 2: التبليغات -->
        <div id="wSubSegPane1" style="display:none">
          <div class="card wsub-panel">
            <b style="font-size:15.5px;display:block;color:var(--m-text)">إرسال إشعار فوري للمشتركين</b>
            <small style="font-size:11.5px;color:var(--m-muted);display:block;margin:2px 0 11px">يظهر الإشعار مباشرةً داخل تطبيق وموقع المشتركين</small>
            <div class="wsub-presets-row">
              <button type="button" class="wsub-preset" onclick="window.__wSubApplyNoticePreset('تنويه صيانة سريعة','أعزاءنا المشتركين، تجري حالياً صيانة سريعة لتحسين جودة الخدمة وستعود مستقرة خلال دقائق.')">صيانة سريعة</button>
              <button type="button" class="wsub-preset" onclick="window.__wSubApplyNoticePreset('تذكير بتجديد الاشتراك','يرجى التأكد من تاريخ انتهاء اشتراكك وتجديده مبكراً لضمان عدم انقطاع الخدمة.')">تذكير تجديد</button>
              <button type="button" class="wsub-preset" onclick="window.__wSubApplyNoticePreset('عرض خاص للمشتركين','يسرّنا إعلامكم بتوفر عروض وباقات جديدة بسرعات عالية، تواصل معنا للتفاصيل.')">عرض جديد</button>
              <button type="button" class="wsub-preset" onclick="window.__wSubApplyNoticePreset('تنويه انقطاع مؤقت','نعتذر عن الانقطاع المؤقت في المصدر الرئيسي ونعمل على إعادة الخدمة بأسرع وقت.')">انقطاع مؤقت</button>
            </div>
            <label>المستهدف</label>
            <input id="wSubNotTarget" type="hidden" value="all">
            <button type="button" class="wsub-target-btn" onclick="window.__wSubOpenTargetPicker()">
              <span id="wSubNotTargetDisp">الجميع (كل المشتركين)</span>
              <span style="color:var(--m-sky);font-size:12px">تغيير ▾</span>
            </button>
            <label>عنوان التبليغ</label>
            <input id="wSubNotTitle" type="text" placeholder="مثال: صيانة سريعة للبرج">
            <label>نص التبليغ</label>
            <textarea id="wSubNotBody" rows="3" placeholder="اكتب رسالتك التي ستصل لتطبيق المشتركين..."></textarea>
            <div id="wSubNotStatus" class="status" style="display:none;margin:0 0 8px"></div>
            <button id="wSubNotBtn" type="button" class="btn" style="border-radius:999px" onclick="window.__wSubSendNotice()">إرسال التبليغ الآن</button>
          </div>
        </div>

        <!-- المساحة 3: الإعدادات والمزامنة -->
        <div id="wSubSegPane2" style="display:none">
          <div class="wsub-stats-grid">
            <div class="wsub-stat-tile blue">
              <b id="wSubLocalCnt">${subs.length}</b>
              <span>المشتركون المحمّلون</span>
            </div>
            <div class="wsub-stat-tile teal">
              <b id="wSubCloudCnt">${savedCnt}</b>
              <span>متزامن بالسحابة</span>
            </div>
          </div>

          <div class="card wsub-panel" style="margin-bottom:10px">
            <b style="font-size:15px;display:block;margin-bottom:10px;color:var(--m-text)">هوية الشبكة والمزامنة السحابية</b>
            <label>اسم الشبكة / البرج (يظهر في تطبيق المشترك)</label>
            <input id="wSubNetInp" type="text" value="${esc(netName)}" placeholder="مثال: شبكة هارون نت">
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
              <div>
                <label>واتساب الدعم</label>
                <input id="wSubWaInp" type="tel" dir="ltr" value="${esc(waPh)}" placeholder="077XXXXXXXX">
              </div>
              <div>
                <label>رقم الاتصال</label>
                <input id="wSubCallInp" type="tel" dir="ltr" value="${esc(callPh)}" placeholder="077XXXXXXXX">
              </div>
            </div>
            <label style="display:flex;align-items:center;gap:8px;margin-bottom:10px;cursor:pointer;font-size:12.5px">
              <input id="wSubAutoChk" type="checkbox" ${autoOn ? "checked" : ""} onchange="localStorage.setItem('${K_AUTO}', this.checked ? '1' : '0')" style="width:auto;margin:0">
              <span>تفعيل المزامنة التلقائية مع تطبيق المشتركين</span>
            </label>
            <div id="wSubSyncStatus" class="status" style="display:none;margin:0 0 8px"></div>
            <button id="wSubSyncBtn" type="button" class="btn btn-green" style="border-radius:999px" onclick="window.__wSubDoSync()">حفظ ومزامنة المشتركين الآن (${subs.length})</button>
          </div>

          <div class="card wsub-panel">
            <b style="font-size:14.5px;display:block;color:var(--m-text)">رسالة الدعوة المباشرة</b>
            <small style="font-size:11.5px;color:var(--m-muted);display:block;margin:3px 0 10px">تحتوي رابط الآيفون والويب + رابط تطبيق الأندرويد + كود شبكتك</small>
            <button type="button" class="btn btn-sm btn-ghost" style="border-radius:999px;color:var(--m-sky)" onclick="window.__wSubShareWa()">إرسال الدعوة عبر واتساب</button>
          </div>
        </div>
      </div>`;
    } else {
      const lc = document.getElementById("wSubLocalCnt");
      const sb = document.getElementById("wSubSyncBtn");
      if (lc) lc.textContent = String(subs.length);
      if (sb && !sb.disabled) sb.textContent = `حفظ ومزامنة المشتركين الآن (${subs.length})`;
    }

    window.__wSubFetchInfo(forceFetch);
    window.__wSubFetchRequests(forceFetch);
  }
  window.renderEmbeddedWebSubAppTab = renderEmbeddedWebSubAppTab;

  window.openWebSubAppModal = function () {
    renderEmbeddedWebSubAppTab(true);
    if (typeof window.haronSwitchTab === "function") window.haronSwitchTab(3);
    else if (typeof window.switchWebTab === "function") window.switchWebTab(3);
    else document.querySelector('#haronBottomNav .haron-nav-item[data-tab="3"]')?.click();
  };

  window.addEventListener("DOMContentLoaded", () => {
    const tab3Btn = document.querySelector('#haronBottomNav .haron-nav-item[data-tab="3"]');
    if (tab3Btn) tab3Btn.addEventListener("click", () => setTimeout(() => renderEmbeddedWebSubAppTab(true), 60));
    setTimeout(() => renderEmbeddedWebSubAppTab(false), 1200);
    setInterval(() => {
      if (document.visibilityState === "visible") window.__wSubFetchRequests(false);
    }, 45000);
  });

  window.__wSubCopyCode = function () {
    const c = (localStorage.getItem(K_CODE) || "").trim();
    if (!c) return showToast("اضغط «مزامنة المشتركين الآن» أولاً لتوليد كود الشبكة");
    copyTxt(c, "تم نسخ كود الشبكة: " + c);
  };

  window.__wSubCopyApk = function () {
    copyTxt(SUB_APK_URL, "تم نسخ رابط تطبيق الأندرويد ✓");
  };

  window.__wSubCopyWeb = function () {
    const code = (localStorage.getItem(K_CODE) || "").trim();
    const u = buildSubWebUrl(code);
    copyTxt(u, "تم نسخ رابط بوابة الآيفون والحاسبة ✓");
  };

  window.__wSubShareWa = function () {
    const code = (localStorage.getItem(K_CODE) || "").trim();
    const net = (document.getElementById("wSubNetInp")?.value || localStorage.getItem(K_NET) || "شبكتنا").trim();
    const webLink = buildSubWebUrl(code);
    const lines = [
      `🌐 بوابة وتطبيق المشتركين (${net})`,
      "تابع أيام اشتراكك، الديون، طلبات التجديد المباشرة، وفحص السرعة:",
      "",
      "📱 لمستخدمي الآيفون والحاسبة (بدون تحميل):",
      webLink,
      "",
      "🤖 لتحميل تطبيق الأندرويد (APK):",
      SUB_APK_URL,
      "",
      code ? `🔑 كود الشبكة: ${code}` : "",
      "👤 ثم أدخل اسم مستخدم اشتراكك"
    ].filter(Boolean).join("\n");
    window.open(`https://wa.me/?text=${encodeURIComponent(lines)}`, "_blank", "noopener");
  };

  window.__wSubDoSync = async function () {
    const btn = document.getElementById("wSubSyncBtn");
    const st = document.getElementById("wSubSyncStatus");
    const nm = String(document.getElementById("wSubNetInp")?.value || "").trim();
    const wa = String(document.getElementById("wSubWaInp")?.value || "").trim();
    const cp = String(document.getElementById("wSubCallInp")?.value || "").trim();
    localStorage.setItem(K_NET, nm);
    localStorage.setItem(K_WA, wa);
    localStorage.setItem(K_CALL, cp);

    const subs = Array.isArray(window.allSubs) ? window.allSubs : [];
    const id = await resolveCloudIdentity();
    if (!id.phone) {
      if (st) { st.style.display = "block"; st.style.color = "var(--m-red)"; st.textContent = "فعّل الاشتراك السحابي أولاً لتوليد كود الشبكة"; }
      return;
    }

    if (btn) { btn.disabled = true; btn.textContent = "جاري المزامنة..."; }
    if (st) { st.style.display = "block"; st.style.color = "var(--m-sky)"; st.textContent = "جاري رفع المشتركين إلى سحابة HARON NET..."; }

    try {
      const r = await fetch(WORKER + "/api/sub/agent/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({
          phone: id.phone,
          deviceId: id.deviceId,
          syncSecret: localStorage.getItem(K_SEC) || "",
          networkName: nm,
          whatsappPhone: wa,
          callPhone: cp,
          users: buildUsersArray(subs)
        })
      });
      const res = await r.json().catch(() => ({}));
      if (res && res.ok) {
        const code = String(res.agentCode || localStorage.getItem(K_CODE) || "").trim();
        const cnt = Number(res.syncedCount ?? subs.length);
        if (code) localStorage.setItem(K_CODE, code);
        if (res.syncSecret) localStorage.setItem(K_SEC, String(res.syncSecret));
        localStorage.setItem(K_CNT, String(cnt));
        localStorage.setItem(K_TS, String(Date.now()));
        const pill = document.getElementById("wSubCodePill");
        const cEl = document.getElementById("wSubCloudCnt");
        if (pill && code) pill.textContent = code;
        if (cEl) cEl.textContent = String(cnt);
        const hcEl = document.getElementById("wSubHeroSyncCnt");
        if (hcEl) hcEl.textContent = String(cnt);
        if (st) { st.style.color = "var(--m-green)"; st.textContent = `تمت مزامنة ${cnt} مشترك بنجاح ✓`; }
        paintSubCardSummary();
        showToast("تمت المزامنة بنجاح ✓");
      } else {
        throw new Error((res && res.error) || "فشلت المزامنة");
      }
    } catch (e) {
      if (st) { st.style.color = "var(--m-red)"; st.textContent = String(e.message || e); }
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = `مزامنة المشتركين الآن (${subs.length})`; }
    }
  };

  window.__wSubSendNotice = async function () {
    const title = String(document.getElementById("wSubNotTitle")?.value || "").trim();
    const body = String(document.getElementById("wSubNotBody")?.value || "").trim();
    const target = String(document.getElementById("wSubNotTarget")?.value || "all").trim() || "all";
    const btn = document.getElementById("wSubNotBtn");
    const st = document.getElementById("wSubNotStatus");
    if (!title && !body) return showToast("اكتب عنوان أو نص التبليغ");

    const id = await resolveCloudIdentity();
    const code = (localStorage.getItem(K_CODE) || "").trim();
    if (!id.phone || !code) {
      if (st) { st.style.display = "block"; st.style.color = "var(--m-amber)"; st.textContent = "اضغط «مزامنة المشتركين الآن» أولاً قبل إرسال التبليغات"; }
      return;
    }

    if (btn) { btn.disabled = true; btn.textContent = "⏳ جاري الإرسال..."; }
    try {
      const r = await fetch(WORKER + NOTICE_EP, {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({
          token: id.token || undefined,
          cloudToken: id.token || undefined,
          key: id.key || undefined,
          phone: id.phone,
          deviceId: id.deviceId,
          deviceCode: id.deviceId,
          syncSecret: localStorage.getItem(K_SEC) || "",
          agentCode: code,
          title,
          body,
          target
        })
      });
      const res = await r.json().catch(() => ({}));
      if (res && res.ok) {
        if (st) { st.style.display = "block"; st.style.color = "var(--m-green)"; st.textContent = "✅ تم إرسال التبليغ للمشتركين بنجاح!"; }
        document.getElementById("wSubNotTitle").value = "";
        document.getElementById("wSubNotBody").value = "";
        showToast("تم إرسال التبليغ بنجاح ✓");
      } else {
        throw new Error((res && res.error) || "تعذر إرسال التبليغ");
      }
    } catch (e) {
      if (st) { st.style.display = "block"; st.style.color = "var(--m-red)"; st.textContent = String(e.message || e); }
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = "📤 إرسال التبليغ"; }
    }
  };

  function hookSubBridge() {
    paintSubCardSummary();
    ["loadSubs", "renderList", "elLoadSubs", "ftthLoadSubs"].forEach((fn) => {
      if (typeof window[fn] === "function" && !window[fn].__subBridgeWrapped) {
        const orig = window[fn];
        const wrapped = function (...args) {
          const out = orig.apply(this, args);
          if (out && typeof out.then === "function") {
            return out.then((res) => {
              paintSubCardSummary();
              if (fn !== "renderList") autoSyncIfEnabled();
              return res;
            });
          }
          paintSubCardSummary();
          return out;
        };
        wrapped.__subBridgeWrapped = true;
        window[fn] = wrapped;
      }
    });
  }

  window.addEventListener("DOMContentLoaded", () => {
    hookSubBridge();
    setTimeout(hookSubBridge, 500);
    setTimeout(paintSubCardSummary, 1400);
  });
  setTimeout(hookSubBridge, 250);
})();
// === HARON_WEB_SUB_BRIDGE_END ===


// === HARON_ONBOARDING_STEP_CTRL_START ===
(function () {
  let _activeStep = null;
  let _userPickedStep = null;
  let _syncingDom = false;

  const COPY = {
    trial: {
      title: "مرحباً بك في HARON NET PRO",
      sub: "احصل على شهر مجاني كامل (30 يوم · جهاز واحد) يتفعّل تلقائياً وفوراً عبر واتساب بدون VPN.",
      phoneLbl: "رقم الموبايل العراقي (مهم إذا رقمك مخفي في واتساب)",
      phonePh: "07701234567 (اختياري)"
    },
    activate: {
      title: "تفعيل اشتراك مسبق",
      sub: "أدخل رقم موبايلك ومفتاح الاشتراك الحصري لتفعيل حسابك على هذا الجهاز، أو اشترك بالبطاقة فوراً.",
      phoneLbl: "رقم الموبايل المسجّل بالاشتراك",
      phonePh: "07701234567"
    }
  };

  function paintStepDom(mode) {
    const modal = document.getElementById("licenseModal");
    if (!modal) return;
    _syncingDom = true;
    try {
      const cfg = COPY[mode] || COPY.trial;
      if (modal.getAttribute("data-step") !== mode) modal.setAttribute("data-step", mode);

      const titleEl = document.getElementById("licModalTitle");
      const subEl = document.getElementById("licOnbSub");
      const phoneWrap = document.getElementById("licPhoneFieldWrap");
      const phoneLbl = document.getElementById("licPhoneLabel");
      const phoneInp = document.getElementById("licPhoneInput");
      const fbEl = document.getElementById("licFeedback");
      const slotTrial = document.getElementById("licPhoneSlotTrial");
      const slotAct = document.getElementById("licPhoneSlotActivate");
      const fbTrial = document.getElementById("licFeedbackSlotTrial");
      const fbAct = document.getElementById("licFeedbackSlotActivate");
      const sumEl = document.getElementById("licSummary");
      const trialToggle = document.getElementById("licTrialToggleBtn");

      if (trialToggle && trialToggle.textContent !== "لدي مفتاح اشتراك مسبقاً") {
        trialToggle.textContent = "لدي مفتاح اشتراك مسبقاً";
      }
      if (titleEl && titleEl.textContent !== cfg.title) titleEl.textContent = cfg.title;
      if (subEl && subEl.textContent !== cfg.sub) subEl.textContent = cfg.sub;
      if (phoneLbl && phoneLbl.textContent !== cfg.phoneLbl) phoneLbl.textContent = cfg.phoneLbl;
      if (phoneInp && phoneInp.placeholder !== cfg.phonePh) phoneInp.placeholder = cfg.phonePh;

      if (mode === "trial") {
        if (phoneWrap && slotTrial && phoneWrap.parentElement !== slotTrial) slotTrial.appendChild(phoneWrap);
        if (fbEl && fbTrial && fbEl.parentElement !== fbTrial) fbTrial.appendChild(fbEl);
        if (sumEl) sumEl.classList.remove("show");
      } else {
        if (phoneWrap && slotAct && phoneWrap.parentElement !== slotAct) slotAct.appendChild(phoneWrap);
        if (fbEl && fbAct && fbEl.parentElement !== fbAct) fbAct.appendChild(fbEl);
        if (sumEl) {
          const txt = (sumEl.textContent || "").trim();
          const showSum = Boolean(txt && /(فعّال|نشط|ينتهي|متبقي|تجريبي)/i.test(txt) && window.licAllowClose);
          sumEl.classList.toggle("show", showSum);
        }
      }
    } finally {
      _syncingDom = false;
    }
  }

  function setStep(step, isAuto = false) {
    const mode = step === "activate" ? "activate" : "trial";
    if (!isAuto) _userPickedStep = mode;
    _activeStep = mode;
    paintStepDom(mode);
  }

  window.setWebOnboardingStep = function (step) {
    setStep(step, false);
  };

  window.toggleCloudTrialBox = function () {
    setStep((_activeStep || "trial") === "trial" ? "activate" : "trial", false);
  };

  function resolveInitialStep() {
    if (_userPickedStep) return _userPickedStep;
    const waitBox = document.getElementById("webTrialWaitBox");
    if (waitBox && getComputedStyle(waitBox).display !== "none") return "trial";
    const keyVal = String(document.getElementById("licKeyInput")?.value || "").trim();
    const sumTxt = String(document.getElementById("licSummary")?.textContent || "");
    if (/(استهلك|موقوف|محظور)/i.test(sumTxt)) return "activate";
    if (window.licAllowClose && (keyVal.length >= 6 || /(اشتراكك|نشط|فعّال|متبقي)/i.test(sumTxt))) {
      return "activate";
    }
    return "trial";
  }

  function guardDomOverwrites() {
    if (_syncingDom) return;
    const modal = document.getElementById("licenseModal");
    if (!modal || getComputedStyle(modal).display === "none") return;
    const target = _userPickedStep || _activeStep || resolveInitialStep();
    _activeStep = target;
    paintStepDom(target);
  }

  function hookOpenLicenseModal() {
    if (typeof window.openLicenseModal === "function" && !window.openLicenseModal.__onbWrapped) {
      const orig = window.openLicenseModal;
      const wrapped = async function (...args) {
        const modal = document.getElementById("licenseModal");
        const alreadyOpen = modal && getComputedStyle(modal).display !== "none";
        const devReady = (document.getElementById("licDevCode")?.textContent || "").trim() !== "-----";
        if (alreadyOpen && args[0] === false && devReady) {
          guardDomOverwrites();
          return;
        }
        const out = await orig.apply(this, args);
        setStep(resolveInitialStep(), true);
        setTimeout(() => guardDomOverwrites(), 60);
        setTimeout(() => guardDomOverwrites(), 260);
        return out;
      };
      wrapped.__onbWrapped = true;
      window.openLicenseModal = wrapped;
    }

    const modal = document.getElementById("licenseModal");
    if (modal && !modal.__onbObs) {
      modal.__onbObs = new MutationObserver(() => {
        if (getComputedStyle(modal).display === "none") {
          _userPickedStep = null;
          _activeStep = null;
        } else {
          guardDomOverwrites();
        }
      });
      modal.__onbObs.observe(modal, { attributes: true, attributeFilter: ["style"] });
    }

    ["licModalTitle", "licPhoneLabel"].forEach((id) => {
      const el = document.getElementById(id);
      if (el && !el.__onbTextObs) {
        el.__onbTextObs = new MutationObserver(() => guardDomOverwrites());
        el.__onbTextObs.observe(el, { childList: true, characterData: true, subtree: true });
      }
    });
  }

  window.addEventListener("DOMContentLoaded", () => {
    hookOpenLicenseModal();
    setTimeout(hookOpenLicenseModal, 500);
    setTimeout(() => setStep(resolveInitialStep(), true), 300);
  });
  setTimeout(hookOpenLicenseModal, 200);
})();
// === HARON_ONBOARDING_STEP_CTRL_END ===


// === HARON_WEB_SAS_REPORT_START ===
(function () {
  const WORKER = "https://haron-sas4-lic.haronmardin.workers.dev";
  let _repBusy = false;

  async function resolveAuth() {
    const ls = window.localStorage;
    let token = (ls.getItem("lic_cloud_token") || ls.getItem("cloud_token") || "").trim();
    let phone = (ls.getItem("lic_cloud_phone") || ls.getItem("cloud_phone") || "").trim();
    let key = (ls.getItem("lic_cloud_key") || ls.getItem("cloud_key") || "").trim();
    let deviceId = (ls.getItem("lic_device_id") || ls.getItem("sas4_device_id") || "").trim();
    try {
      if (window.Sas4License) {
        if (typeof window.Sas4License.getSavedCloudInfo === "function") {
          const ci = await window.Sas4License.getSavedCloudInfo();
          if (ci) {
            if (!phone && ci.phone) phone = String(ci.phone).trim();
            if (!key && ci.key) key = String(ci.key).trim();
          }
        }
        if (typeof window.Sas4License.getStatus === "function") {
          const st = await Promise.resolve(window.Sas4License.getStatus());
          if (st) {
            if (!phone && st.phone) phone = String(st.phone).trim();
            if (!deviceId && st.device) deviceId = String(st.device).trim();
          }
        }
        if (!deviceId && typeof window.Sas4License.deviceCode === "function") {
          deviceId = String(await window.Sas4License.deviceCode() || "").trim();
        }
      }
    } catch (_) {}
    return { token, phone, key, deviceId };
  }

  function collectSafePortals() {
    const ls = window.localStorage;
    const mode = (ls.getItem("sas4_portal_type") || "sas4").toLowerCase();
    const curUrl = mode === "ftth"
      ? (ls.getItem("ftth_api_base") || "https://admin.ftth.iq")
      : (mode === "earthlink" ? "https://admin.earthlink.iq" : (ls.getItem("sas4_api_base") || ls.getItem("sas4_login_url") || ""));
    const curUser = (ls.getItem("sas4_user") || "").trim();
    const curComp = (ls.getItem("web_company_name") || (mode === "ftth" ? "الوطني من ايرثلنك" : (mode === "earthlink" ? "إيرثلنك" : ""))).trim();

    const list = [];
    if (curUrl && curUser) {
      list.push({ url: curUrl, company: curComp, username: curUser });
    }
    try {
      const saved = JSON.parse(ls.getItem("sas4_saved_pages") || "[]");
      if (Array.isArray(saved)) {
        for (const p of saved) {
          const u = String(p.url || p.loginUrl || p.apiBase || "").trim();
          if (u) {
            list.push({
              url: u,
              company: String(p.company || p.name || p.label || "").trim(),
              username: String(p.user || p.username || "").trim()
            });
          }
        }
      }
    } catch (_) {}
    return list;
  }

  async function reportWebPortalsSafe(force = false) {
    if (_repBusy) return;
    if (typeof window.haronIsLicenseAllowed === "function" && !(await window.haronIsLicenseAllowed())) return;
    const portals = collectSafePortals();
    if (!portals.length) return;
    const auth = await resolveAuth();
    if (!auth.token && !auth.phone) return;

    const sig = auth.phone + "|" + portals.map((p) => `${p.url}|${p.company}|${p.username}`).join(";");
    try {
      if (!force && sessionStorage.getItem("haron_web_sas_rep_sig") === sig) return;
    } catch (_) {}

    _repBusy = true;
    try {
      const r = await fetch(WORKER + "/api/sas/report", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({
          token: auth.token,
          phone: auth.phone,
          key: auth.key,
          deviceId: auth.deviceId,
          portals
        })
      });
      const resp = await r.json().catch(() => ({}));
      if (resp && resp.ok) {
        try { sessionStorage.setItem("haron_web_sas_rep_sig", sig); } catch (_) {}
      }
    } catch (_) {
    } finally {
      _repBusy = false;
    }
  }

  window.haronReportWebPortalsSafe = reportWebPortalsSafe;

  function hookReport() {
    ["doLogin", "loadSubs", "elLoadSubs", "ftthLoadSubs"].forEach((fn) => {
      if (typeof window[fn] === "function" && !window[fn].__sasRepWrapped) {
        const orig = window[fn];
        const wrapped = function (...args) {
          const out = orig.apply(this, args);
          if (out && typeof out.then === "function") {
            return out.then((res) => { setTimeout(() => reportWebPortalsSafe(false), 700); return res; });
          }
          setTimeout(() => reportWebPortalsSafe(false), 700);
          return out;
        };
        wrapped.__sasRepWrapped = true;
        window[fn] = wrapped;
      }
    });
  }

  window.addEventListener("DOMContentLoaded", () => {
    hookReport();
    setTimeout(() => { hookReport(); reportWebPortalsSafe(false); }, 1800);
  });
})();
// === HARON_WEB_SAS_REPORT_END ===


// === HARON_OFFLINE_UX_V1_START ===
(function () {
  function ensureOfflineBar() {
    let bar = document.getElementById("haronOfflineBar");
    if (bar) return bar;
    bar = document.createElement("div");
    bar.id = "haronOfflineBar";
    bar.className = "haron-offline-bar";
    bar.setAttribute("role", "status");
    bar.setAttribute("aria-live", "polite");
    bar.innerHTML =
      '<span id="haronOfflineTxt">لا يوجد اتصال بالإنترنت — البيانات المعروضة من آخر تحديث</span>' +
      '<button type="button" id="haronOfflineRetry" class="haron-offline-retry">إعادة المحاولة</button>';
    document.body.appendChild(bar);
    bar.querySelector("#haronOfflineRetry").addEventListener("click", () => {
      if (navigator.onLine) {
        updateNetState(true);
        if (typeof window.refreshAll === "function") window.refreshAll();
      } else {
        bar.querySelector("#haronOfflineTxt").textContent = "ما زال الاتصال منقطعاً — تحقق من الشبكة ثم حاول مجدداً";
      }
    });
    return bar;
  }

  let _wasOffline = false;
  function updateNetState(forceOnlineToast = false) {
    const bar = ensureOfflineBar();
    const txt = bar.querySelector("#haronOfflineTxt");
    const btn = bar.querySelector("#haronOfflineRetry");
    if (!navigator.onLine) {
      _wasOffline = true;
      bar.classList.remove("online-ok");
      bar.classList.add("show");
      txt.textContent = "لا يوجد اتصال بالإنترنت — تحقق من الشبكة للمتابعة";
      btn.style.display = "inline-block";
    } else if (_wasOffline || forceOnlineToast) {
      _wasOffline = false;
      bar.classList.add("show", "online-ok");
      txt.textContent = "تمت استعادة الاتصال بالإنترنت ✓";
      btn.style.display = "none";
      clearTimeout(bar._t);
      bar._t = setTimeout(() => bar.classList.remove("show", "online-ok"), 2400);
    } else {
      bar.classList.remove("show", "online-ok");
    }
  }

  function injectSettingsLegalLinks() {
    if (document.getElementById("haronSettingsLegalLinks")) return;
    const logoutBtn = Array.from(document.querySelectorAll("button")).find((b) => /تسجيل الخروج/.test(b.textContent || ""));
    if (!logoutBtn || !logoutBtn.parentElement) return;
    const div = document.createElement("div");
    div.id = "haronSettingsLegalLinks";
    if (document.querySelector("#settingsModal .haron-legal-mini")) return;
    div.className = "haron-legal-mini";
    div.innerHTML =
      '<a href="https://haron-net.github.io/privacy.html" target="_blank" rel="noopener">سياسة الخصوصية</a>' +
      '<span>·</span>' +
      '<a href="https://haron-net.github.io/terms.html" target="_blank" rel="noopener">شروط الاستخدام</a>' +
      '<span>·</span>' +
      '<a href="https://haron-net.github.io/" target="_blank" rel="noopener">الموقع الرسمي</a>';
    logoutBtn.parentElement.appendChild(div);
  }

  window.addEventListener("offline", () => updateNetState(false));
  window.addEventListener("online", () => updateNetState(true));
  window.addEventListener("DOMContentLoaded", () => {
    if (!navigator.onLine) updateNetState(false);
    injectSettingsLegalLinks();
    setTimeout(injectSettingsLegalLinks, 700);
  });
})();
// === HARON_OFFLINE_UX_V1_END ===


// === HARON_WEB_GOOGLE_M3_RUNTIME_START ===
(function () {
  const SVG_SUN = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"></path></svg>';
  const SVG_MOON = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>';

  window.haronSkeletonHtml = function (count = 4) {
    let cards = "";
    for (let i = 0; i < count; i++) {
      cards +=
        '<div class="haron-skel-card">' +
          '<div class="haron-skel-top">' +
            '<div class="haron-skel haron-skel-av"></div>' +
            '<div class="haron-skel-lines">' +
              '<div class="haron-skel haron-skel-line w60"></div>' +
              '<div class="haron-skel haron-skel-line w40"></div>' +
            '</div>' +
          '</div>' +
          '<div class="haron-skel-grid">' +
            '<div class="haron-skel haron-skel-pill"></div>' +
            '<div class="haron-skel haron-skel-pill"></div>' +
            '<div class="haron-skel haron-skel-pill"></div>' +
          '</div>' +
        '</div>';
    }
    return '<div class="haron-skel-wrap" aria-busy="true" aria-label="جاري التحميل">' + cards + '</div>';
  };

  function syncThemeChrome() {
    const isLight = document.documentElement.getAttribute("data-theme") === "light";
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", isLight ? "#F4F6F9" : "#090C12");
    ["loginThemeBtn", "mgrQuickThemeBtn"].forEach((id) => {
      const btn = document.getElementById(id);
      if (btn) btn.innerHTML = isLight ? SVG_MOON : SVG_SUN;
    });
  }

  // مزامنة فورية عند تغيير سمة data-theme
  try {
    new MutationObserver(syncThemeChrome).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  } catch (_) {}

  // اختصارات لوحة المفاتيح للكمبيوتر (Ctrl/Cmd+K للبحث، Esc لإغلاق النوافذ)
  document.addEventListener("keydown", (e) => {
    const lockOv = document.getElementById("haronWebAppLockOverlay");
    if (lockOv && lockOv.classList.contains("open")) return;

    if ((e.ctrlKey || e.metaKey) && (e.key === "k" || e.key === "K")) {
      const appV = document.getElementById("appView");
      if (appV && appV.style.display !== "none") {
        e.preventDefault();
        if (typeof window.haronSwitchTab === "function") window.haronSwitchTab(1);
        else document.querySelector('#haronBottomNav .haron-nav-item[data-tab="1"]')?.click();
        setTimeout(() => {
          const inp = document.getElementById("searchBox");
          if (inp) { inp.focus(); inp.select(); }
        }, 120);
      }
      return;
    }

    if (e.key === "Escape") {
      const openModals = Array.from(document.querySelectorAll(".modal-bg")).filter((m) => {
        if (m.id === "licenseModal" && m.getAttribute("data-allow-close") === "0") return false;
        return getComputedStyle(m).display !== "none";
      });
      if (openModals.length) {
        const top = openModals[openModals.length - 1];
        top.style.display = "none";
      }
    }
  });

  window.addEventListener("DOMContentLoaded", () => {
    syncThemeChrome();
    setTimeout(syncThemeChrome, 450);
  }, { once: true });
})();
// === HARON_WEB_GOOGLE_M3_RUNTIME_END ===
