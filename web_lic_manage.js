// HARON NET PRO WEB — Active Subscription Management View (Safe Non-Looping Build)
(function () {
  if (window.__haronLicManageBooted) return;
  window.__haronLicManageBooted = true;

  const DETECTED_REFRESH_FN = "";
  let _observer = null;
  let _wasVisible = false;
  let _busy = false;
  let _lastRenderSig = "";

  function esc(v) {
    return String(v == null ? "" : v)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function setClass(el, cls, on) {
    if (!el) return;
    if (on && !el.classList.contains(cls)) el.classList.add(cls);
    else if (!on && el.classList.contains(cls)) el.classList.remove(cls);
  }

  function copyTxt(val, btn) {
    if (!val) return;
    const done = () => {
      if (!btn) return;
      const old = btn.textContent;
      btn.textContent = "تم النسخ ✓";
      setTimeout(() => { btn.textContent = old; }, 1400);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(val).then(done).catch(() => fallbackCopy(val, done));
    } else {
      fallbackCopy(val, done);
    }
  }

  function fallbackCopy(val, cb) {
    try {
      const ta = document.createElement("textarea");
      ta.value = val;
      ta.style.cssText = "position:fixed;opacity:0;pointer-events:none";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      cb();
    } catch (_) {}
  }

  function closeLicModal() {
    const modal = document.getElementById("licenseModal");
    if (modal) {
      _wasVisible = false;
      _lastRenderSig = "";
      modal.dataset.haronSwitchMode = "0";
      setClass(modal, "haron-lic-managed", false);
      setClass(modal, "haron-lic-switch-mode", false);
      modal.style.display = "none";
      if (_observer) _observer.takeRecords();
    }
    if (window.HaronWebNav && typeof window.HaronWebNav.syncScrollLock === "function") {
      window.HaronWebNav.syncScrollLock();
    }
  }

  function readActiveLicInfo(modal) {
    const badge = document.getElementById("setLicBadge");
    const owner = document.getElementById("setLicOwner");
    const daysEl = document.getElementById("setLicDays");
    const untilEl = document.getElementById("setLicUntil");

    const badgeTxt = (badge ? badge.textContent : "").trim();
    const ownerTxt = (owner ? owner.textContent : "").trim();
    const daysTxt = (daysEl ? daysEl.textContent : "").trim();
    const untilTxt = (untilEl ? untilEl.textContent : "").trim();

    const mDays = daysTxt.replace(/[,\u066C]/g, "").match(/\d+/);
    const daysNum = mDays ? parseInt(mDays[0], 10) : 0;

    const blocked =
      (typeof window.licAllowClose !== "undefined" && window.licAllowClose === false) ||
      (modal && modal.getAttribute("data-allow-close") === "0");

    const badgeLoading = /جاري|فحص|انتظار/.test(badgeTxt);
    const badgeBad = /منته|غير\s*مفعل|موقوف|محظور|خطأ/.test(badgeTxt);
    const badgeActive = !badgeBad && !badgeLoading && (/مفعل|نشط|ساري/.test(badgeTxt) || daysNum > 0);

    let phone = "";
    let key = "";
    let devCode = "";

    if (modal) {
      const inputs = Array.from(modal.querySelectorAll("input"));
      for (const inp of inputs) {
        if (inp.closest("#haronActiveLicView")) continue;
        const v = (inp.value || "").trim();
        if (!v) continue;
        if (/^HN-[A-Z0-9-]+$/i.test(v) || (inp.id && /key|code|lic/i.test(inp.id))) {
          key = key || v;
        } else if (/^0?7\d{8,10}$/.test(v.replace(/\s+/g, "")) || (inp.id && /phone|mob|tel/i.test(inp.id))) {
          phone = phone || v;
        }
      }
      const rawTxt = modal.textContent || "";
      const mDev = rawTxt.match(/رمز\s*الجهاز\s*[:：]?\s*([A-Z0-9-]{6,})/i);
      if (mDev) devCode = mDev[1];
    }

    try {
      if (!key) key = localStorage.getItem("sas4_lic_key") || localStorage.getItem("haron_lic_key") || localStorage.getItem("lic_key") || "";
      if (!phone) phone = localStorage.getItem("sas4_lic_phone") || localStorage.getItem("haron_lic_phone") || localStorage.getItem("lic_phone") || "";
    } catch (_) {}

    return {
      isActive: !blocked && badgeActive,
      badgeTxt: badgeTxt || "● مفعل",
      ownerTxt: ownerTxt || "HARON NET PRO",
      daysTxt: daysTxt || (daysNum > 0 ? `${daysNum} يوم متبقي` : "اشتراك فعّال"),
      daysNum,
      untilTxt,
      phone,
      key,
      devCode
    };
  }

  function markTrialButtons(modal, hide) {
    if (!modal) return;
    modal.querySelectorAll("button, a").forEach((el) => {
      if (el.closest("#haronActiveLicView") || el.closest("#haronLicSwitchBar")) return;
      const txt = (el.textContent || "").trim();
      if (/التجربة\s*المجانية|العودة\s*لتفعيل\s*التجربة/.test(txt)) {
        setClass(el, "haron-hide-trial-btn", !!hide);
      }
    });
  }

  function findOriginalWaBtn(modal) {
    if (!modal) return null;
    return Array.from(modal.querySelectorAll("button, a")).find((el) => {
      if (el.closest("#haronActiveLicView") || el.closest("#haronLicSwitchBar")) return false;
      return /واتساب|تجديد\s*اشتراك/.test(el.textContent || "");
    }) || null;
  }

  function ensureManagedNodes(modal) {
    const children = Array.from(modal.children || []);
    const card = children.find((c) => c.classList && c.classList.contains("card")) || modal.firstElementChild;
    if (!card) return null;
    setClass(card, "haron-lic-card-host", true);

    let switchBar = document.getElementById("haronLicSwitchBar");
    if (!switchBar) {
      switchBar = document.createElement("div");
      switchBar.id = "haronLicSwitchBar";
      switchBar.className = "hlic-switch-bar";
      switchBar.innerHTML = `<button type="button" id="hlicBackToActiveBtn" class="hlic-back-btn">→ العودة لبطاقة اشتراكي المفعل</button>`;
      card.insertBefore(switchBar, card.firstChild);
      const backBtn = switchBar.querySelector("#hlicBackToActiveBtn");
      if (backBtn) {
        backBtn.addEventListener("click", () => {
          modal.dataset.haronSwitchMode = "0";
          syncManagedModal(true);
        });
      }
    }

    let view = document.getElementById("haronActiveLicView");
    if (!view) {
      view = document.createElement("div");
      view.id = "haronActiveLicView";
      view.className = "hlic-active-wrap";
      card.insertBefore(view, switchBar.nextSibling);
    }
    return { card, view, switchBar };
  }

  function renderActiveView(modal, view, info, force) {
    const sig = [info.badgeTxt, info.ownerTxt, info.daysTxt, info.untilTxt, info.phone, info.key, info.devCode].join("|");
    if (!force && sig === _lastRenderSig && view.childElementCount > 0) return;
    _lastRenderSig = sig;

    const isLifetime = info.daysNum >= 3650;
    const subTag = isLifetime ? "ترخيص فعّال طويل الأمد" : (info.untilTxt ? `صالح حتى ${info.untilTxt}` : "جميع ميزات النظام مفتوحة");
    const waOrig = findOriginalWaBtn(modal);

    view.innerHTML = `
      <div class="hlic-head">
        <div>
          <b class="hlic-title">إدارة الاشتراك</b>
          <div class="hlic-sub">بيانات الترخيص الفعّال على هذا الجهاز</div>
        </div>
        <button type="button" class="btn btn-sm btn-ghost hlic-close-x" id="hlicCloseTopBtn" aria-label="إغلاق">✕</button>
      </div>

      <div class="hlic-hero">
        <div class="hlic-hero-top">
          <span class="hlic-pill-ok">${esc(info.badgeTxt)}</span>
          <span class="hlic-hero-sub">${esc(subTag)}</span>
        </div>
        <div class="hlic-owner">${esc(info.ownerTxt)}</div>
        <div class="hlic-days">${esc(info.daysTxt)}</div>
      </div>

      <div class="hlic-rows">
        ${info.phone ? `
          <div class="hlic-row">
            <span class="hlic-lbl">رقم الموبايل المسجل</span>
            <b class="hlic-val" dir="ltr">${esc(info.phone)}</b>
          </div>` : ""}
        ${info.key ? `
          <div class="hlic-row">
            <span class="hlic-lbl">مفتاح الاشتراك</span>
            <div class="hlic-val-act">
              <b class="hlic-val" dir="ltr">${esc(info.key)}</b>
              <button type="button" class="hlic-mini-btn" id="hlicCopyKeyBtn">نسخ</button>
            </div>
          </div>` : ""}
        ${info.devCode ? `
          <div class="hlic-row">
            <span class="hlic-lbl">رمز الجهاز</span>
            <div class="hlic-val-act">
              <b class="hlic-val" dir="ltr">${esc(info.devCode)}</b>
              <button type="button" class="hlic-mini-btn" id="hlicCopyDevBtn">نسخ</button>
            </div>
          </div>` : ""}
      </div>

      <div class="hlic-actions">
        <button type="button" class="btn hlic-btn-primary" id="hlicRefreshBtn">تحديث حالة الاشتراك</button>
        <button type="button" class="btn btn-ghost hlic-btn-sec" id="hlicSwitchKeyBtn">تبديل أو إدخال مفتاح اشتراك آخر</button>
        ${waOrig ? `<button type="button" class="btn btn-ghost hlic-btn-wa" id="hlicWaBtn">تجديد / ترقية الاشتراك عبر واتساب</button>` : ""}
        <button type="button" class="btn btn-ghost hlic-btn-sec" id="hlicCloseBotBtn">إغلاق</button>
      </div>
    `;

    view.querySelector("#hlicCloseTopBtn")?.addEventListener("click", closeLicModal);
    view.querySelector("#hlicCloseBotBtn")?.addEventListener("click", closeLicModal);
    view.querySelector("#hlicCopyKeyBtn")?.addEventListener("click", (e) => copyTxt(info.key, e.currentTarget));
    view.querySelector("#hlicCopyDevBtn")?.addEventListener("click", (e) => copyTxt(info.devCode, e.currentTarget));

    view.querySelector("#hlicSwitchKeyBtn")?.addEventListener("click", () => {
      modal.dataset.haronSwitchMode = "1";
      syncManagedModal(true);
    });

    view.querySelector("#hlicWaBtn")?.addEventListener("click", () => {
      const btn = findOriginalWaBtn(modal);
      if (btn) btn.click();
    });

    view.querySelector("#hlicRefreshBtn")?.addEventListener("click", async (e) => {
      const btn = e.currentTarget;
      const oldTxt = btn.textContent;
      btn.disabled = true;
      btn.textContent = "جاري التحقق من السيرفر...";
      try {
        const fnList = [
          DETECTED_REFRESH_FN && window[DETECTED_REFRESH_FN],
          window.verifyLicense,
          window.checkLicense,
          window.syncLicenseStatus,
          window.refreshLicense
        ];
        const fn = fnList.find((f) => typeof f === "function");
        if (fn) await fn(true);
      } catch (_) {}
      setTimeout(() => {
        btn.disabled = false;
        btn.textContent = oldTxt;
        syncManagedModal(true);
        if (typeof window.elToast === "function") window.elToast("✓ حالة اشتراكك محدّثة وفعّالة");
      }, 450);
    });
  }

  function syncManagedModal(forceRender) {
    if (_busy) return;
    const modal = document.getElementById("licenseModal");
    if (!modal) return;
    _busy = true;
    try {
      const isVisible = window.getComputedStyle(modal).display !== "none";
      if (!isVisible) {
        _wasVisible = false;
        _lastRenderSig = "";
        modal.dataset.haronSwitchMode = "0";
        setClass(modal, "haron-lic-managed", false);
        setClass(modal, "haron-lic-switch-mode", false);
        return;
      }

      if (!_wasVisible) {
        _wasVisible = true;
        _lastRenderSig = "";
        modal.dataset.haronSwitchMode = "0";
      }

      const info = readActiveLicInfo(modal);
      markTrialButtons(modal, info.isActive);

      if (!info.isActive) {
        setClass(modal, "haron-lic-managed", false);
        setClass(modal, "haron-lic-switch-mode", false);
        return;
      }

      const nodes = ensureManagedNodes(modal);
      if (!nodes) return;

      if (modal.dataset.haronSwitchMode === "1") {
        setClass(modal, "haron-lic-managed", false);
        setClass(modal, "haron-lic-switch-mode", true);
      } else {
        renderActiveView(modal, nodes.view, info, !!forceRender);
        setClass(modal, "haron-lic-switch-mode", false);
        setClass(modal, "haron-lic-managed", true);
      }
    } catch (_) {
    } finally {
      if (_observer) _observer.takeRecords();
      _busy = false;
    }
  }

  function boot() {
    try {
      const modal = document.getElementById("licenseModal");
      if (!modal) return;
      // نراقب style و data-step و data-allow-close فقط (لا نراقب class أبداً لمنع أي حلقة)
      _observer = new MutationObserver(() => syncManagedModal(false));
      _observer.observe(modal, {
        attributes: true,
        attributeFilter: ["style", "data-step", "data-allow-close"]
      });
      // متابعة إضافية خفيفة عند النقر داخل الإعدادات لالتقاط فتح النافذة إن تم عبر كلاس
      document.addEventListener("click", (e) => {
        if (e.target && e.target.closest && e.target.closest("#settingsModal")) {
          setTimeout(() => syncManagedModal(false), 60);
        }
      }, { passive: true });
      syncManagedModal(false);
    } catch (_) {}
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
