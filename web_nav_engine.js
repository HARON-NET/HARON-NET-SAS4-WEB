// HARON NET PRO WEB — Native-Grade Back Stack Engine + Modal Scroll Lock + Smooth UX
(function () {
  if (window.__haronWebNavBooted) return;
  window.__haronWebNavBooted = true;

  const DET_VIEW_ID = "subDetailView";
  const DET_CLOSE_FN = "closeSubDetail";

  let _seq = 1;
  let _lastBackAt = 0;
  let _allowRealExit = false;
  let _gestureArmed = false;

  function isElVisible(el) {
    if (!el || !el.isConnected) return false;
    const cs = window.getComputedStyle(el);
    return cs.display !== "none" && cs.visibility !== "hidden" && cs.opacity !== "0";
  }

  function armHistoryGuard(fromGesture = false) {
    if (_allowRealExit) return;
    const activeGesture = fromGesture || Boolean(navigator.userActivation && navigator.userActivation.hasBeenActive);
    if (!activeGesture) return;
    try {
      if (!_gestureArmed || !history.state || !history.state.haronGuard) {
        if (!history.state || !history.state.haronBase) {
          history.replaceState({ haronBase: true }, "", location.pathname + location.search);
        }
        history.pushState({ haronGuard: true, seq: ++_seq }, "", location.pathname + location.search);
        _gestureArmed = true;
      }
    } catch (_) {}
  }

  function showBackToast(msg) {
    if (typeof window.elToast === "function") return window.elToast(msg);
    let el = document.getElementById("haronParityToast");
    if (!el) {
      el = document.createElement("div");
      el.id = "haronParityToast";
      el.style.cssText =
        "position:fixed;bottom:92px;left:50%;transform:translateX(-50%);z-index:2147483646;" +
        "background:var(--m-card,#111620);color:var(--m-text,#F1F5F9);border:1px solid var(--m-border);" +
        "padding:10px 18px;border-radius:999px;font-size:13px;font-weight:700;" +
        "box-shadow:0 12px 28px rgba(0,0,0,.35);transition:opacity .2s;max-width:90vw;text-align:center;";
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.opacity = "1";
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.style.opacity = "0"; }, 2100);
  }

  function getOpenModals() {
    const list = Array.from(document.querySelectorAll(".modal-bg")).filter((el) => {
      if (el.id === "haronWebAppLockOverlay") return false;
      if (!isElVisible(el)) return false;
      const cs = window.getComputedStyle(el);
      if (cs.pointerEvents === "none" || parseFloat(cs.opacity || "1") <= 0.05) return false;
      const r = el.getBoundingClientRect();
      return r.width > 40 && r.height > 40;
    });
    list.sort((a, b) => {
      const za = parseInt(window.getComputedStyle(a).zIndex || "50", 10) || 50;
      const zb = parseInt(window.getComputedStyle(b).zIndex || "50", 10) || 50;
      if (za !== zb) return zb - za;
      return (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) ? 1 : -1;
    });
    return list;
  }

  function syncModalScrollLock() {
    const lockOv = document.getElementById("haronWebAppLockOverlay");
    const hasOpen = (lockOv && lockOv.classList.contains("open")) || getOpenModals().length > 0;
    document.documentElement.classList.toggle("haron-modal-open", hasOpen);
  }

  function tryCloseTopModal() {
    const openModals = getOpenModals();
    if (!openModals.length) return false;
    const top = openModals[0];

    if (top.id === "licenseModal") {
      const closeBtn = document.getElementById("licCloseBtn");
      const canClose = (window.licAllowClose !== false) && (!closeBtn || isElVisible(closeBtn));
      if (!canClose) {
        showBackToast("فعّل الاشتراك أولاً للمتابعة");
        return true;
      }
      top.style.display = "none";
      syncModalScrollLock();
      return true;
    }

    if (top.id === "ftthModal" && typeof window.closeFtthSheet === "function") {
      window.closeFtthSheet();
      syncModalScrollLock();
      return true;
    }

    top.style.display = "none";
    syncModalScrollLock();
    return true;
  }

  function tryCloseDetailView() {
    const appView = document.getElementById("appView");
    const loginView = document.getElementById("loginView");
    const det = document.getElementById(DET_VIEW_ID) || document.getElementById("detailView") || document.getElementById("subDetailView");
    const appHidden = appView && !isElVisible(appView);
    const loginHidden = loginView && !isElVisible(loginView);
    const detVisible = (det && isElVisible(det) && det.id !== "detailModal") || (appHidden && loginHidden);
    if (!detVisible) return false;

    if (DET_CLOSE_FN && typeof window[DET_CLOSE_FN] === "function") {
      window[DET_CLOSE_FN]();
      return true;
    }
    for (const fnName of ["closeDetailView", "closeSubDetail", "closeDetail", "backToList", "closeDetails"]) {
      if (typeof window[fnName] === "function") {
        window[fnName]();
        return true;
      }
    }
    const scope = det || document;
    const backBtn = scope.querySelector('button[onclick*="close"], button[onclick*="back"], button[onclick*="Back"], .det-back-btn');
    if (backBtn) {
      backBtn.click();
      return true;
    }
    if (det) det.style.display = "none";
    if (appView) appView.style.display = "block";
    return true;
  }

  function getActiveTabIndex() {
    const activeBtn = document.querySelector("#haronBottomNav .haron-nav-item.on");
    return activeBtn ? Number(activeBtn.getAttribute("data-tab") || "0") : 0;
  }

  function performInAppBack() {
    // 1) شاشة قفل الباسكود
    const lockOv = document.getElementById("haronWebAppLockOverlay");
    if (lockOv && (lockOv.classList.contains("open") || isElVisible(lockOv))) {
      const closeBtn = document.getElementById("hLockCloseBtn");
      if (closeBtn && isElVisible(closeBtn) && window.HaronWebAppLock) {
        window.HaronWebAppLock.closeModal();
        syncModalScrollLock();
      } else {
        showBackToast("أدخل الباسكود لفتح التطبيق");
      }
      return true;
    }

    // 2) أعلى نافذة منبثقة مفتوحة
    if (tryCloseTopModal()) return true;

    // 3) صفحة تفاصيل المشترك الكاملة
    if (tryCloseDetailView()) return true;

    const appView = document.getElementById("appView");
    if (appView && isElVisible(appView)) {
      // 4) لوحة مفتاح AI المفتوحة
      const aiKeyPanel = document.getElementById("bentoAiKeyPanel");
      if (aiKeyPanel && isElVisible(aiKeyPanel)) {
        aiKeyPanel.style.display = "none";
        return true;
      }

      // 5) مسح البحث النشط في تبويب المشتركين
      const curTab = getActiveTabIndex();
      const sb = document.getElementById("searchBox");
      if (curTab === 1 && sb && sb.value.trim().length > 0) {
        if (typeof window.clearSmartSearch === "function") window.clearSmartSearch();
        else {
          sb.value = "";
          sb.dispatchEvent(new Event("input", { bubbles: true }));
        }
        sb.blur();
        return true;
      }

      // 6) الرجوع من أي تبويب فرعي إلى الرئيسية (تبويب 0)
      if (curTab !== 0) {
        if (typeof window.haronSwitchTab === "function") window.haronSwitchTab(0);
        else document.querySelector('#haronBottomNav .haron-nav-item[data-tab="0"]')?.click();
        return true;
      }
    }

    return false;
  }

  window.addEventListener("popstate", () => {
    if (_allowRealExit) return;

    if (performInAppBack()) {
      _lastBackAt = 0;
      window.haronHaptic?.("tick");
      try { history.pushState({ haronGuard: true, seq: ++_seq }, "", location.pathname + location.search); } catch (_) {}
      return;
    }

    const now = Date.now();
    if (now - _lastBackAt <= 2200) {
      _allowRealExit = true;
      history.back();
      return;
    }
    _lastBackAt = now;
    window.haronHaptic?.("tap");
    showBackToast("اضغط رجوع مرة أخرى للخروج من الصفحة");
    try { history.pushState({ haronGuard: true, seq: ++_seq }, "", location.pathname + location.search); } catch (_) {}
  });

  // تفعيل الحارس مع أول تفاعل للمستخدم (لضمان التزام Chrome/Safari بـ popstate)
  const onUserAct = () => {
    armHistoryGuard(true);
    setTimeout(syncModalScrollLock, 60);
  };
  document.addEventListener("pointerdown", onUserAct, { passive: true, capture: true });
  const markUserScrolling = () => { window.__haronTouchScrollUntil = Date.now() + 1800; };
  document.addEventListener("touchstart", () => { markUserScrolling(); armHistoryGuard(true); }, { passive: true, capture: true });
  document.addEventListener("touchmove", markUserScrolling, { passive: true, capture: true });
  window.addEventListener("scroll", markUserScrolling, { passive: true });
  document.addEventListener("click", () => setTimeout(syncModalScrollLock, 80), { passive: true, capture: true });
  document.addEventListener("keydown", (e) => {
    armHistoryGuard(true);
    if (e.key === "Escape") {
      if (performInAppBack()) {
        e.preventDefault();
        e.stopPropagation();
      }
    }
  });

  // زر الصعود السريع للأعلى في القوائم الطويلة
  function initScrollTopBtn() {
    if (document.getElementById("haronScrollTopBtn")) return;
    const btn = document.createElement("button");
    btn.id = "haronScrollTopBtn";
    btn.type = "button";
    btn.className = "haron-scroll-top-btn";
    btn.setAttribute("aria-label", "العودة لأعلى الصفحة");
    btn.title = "العودة للأعلى";
    btn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"></polyline></svg>';
    btn.addEventListener("click", () => {
      window.haronHaptic?.("tick");
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
    document.body.appendChild(btn);

    let ticking = false;
    window.addEventListener("scroll", () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const show = window.scrollY > 460 && !document.documentElement.classList.contains("haron-modal-open");
        btn.classList.toggle("show", show);
        ticking = false;
      });
    }, { passive: true });
  }

  window.HaronWebNav = {
    arm: armHistoryGuard,
    back: performInAppBack,
    syncScrollLock: syncModalScrollLock,
    unlockScroll: forceUnlockActiveTabScroll,
  };

  // === PRO8_SCROLL_GUARD_START ===
  let _lastCulprit = "none";
  function forceUnlockActiveTabScroll() {
    try {
      const openM = getOpenModals();
      const lockOv = document.getElementById("haronWebAppLockOverlay");
      const lockOpen = !!(lockOv && lockOv.classList.contains("open") && isElVisible(lockOv));
      const hasModal = lockOpen || openM.length > 0;
      document.documentElement.classList.toggle("haron-modal-open", hasModal);
      if (hasModal) {
        _lastCulprit = "modal:" + (lockOpen ? "appLock" : (openM[0].id || "unnamed"));
        return;
      }

      const vp = document.getElementById("bentoTabViewport");
      if (vp && vp.classList.contains("is-swiping") && !window.__haronActivelySwiping) {
        vp.classList.remove("is-swiping");
      }

      const fixedList = [];
      let el = document.getElementById("subsList") || document.querySelector(".bento-tab-pane.is-active") || document.body;
      while (el) {
        if (el !== document) {
          const cs = window.getComputedStyle(el);
          const tagId = el.id ? ("#" + el.id) : el.tagName.toLowerCase();
          if (cs.overflowY === "hidden" || cs.overflowY === "clip") {
            el.style.setProperty("overflow-y", "visible", "important");
            fixedList.push(tagId + ":oy");
          }
          if ((el === document.documentElement || el === document.body) && (cs.overflowX === "hidden" || cs.overflowX === "clip")) {
            el.style.setProperty("overflow-x", "visible", "important");
            fixedList.push(tagId + ":ox");
          }
          if (cs.touchAction === "none") {
            el.style.setProperty("touch-action", "auto", "important");
            fixedList.push(tagId + ":ta");
          }
          if (cs.position === "fixed" && (el === document.body || el === document.documentElement || el.id === "appView")) {
            el.style.setProperty("position", "static", "important");
            fixedList.push(tagId + ":fix");
          }
        }
        el = el.parentElement;
      }
      if (fixedList.length) _lastCulprit = fixedList.join(",");
    } catch (_) {}
  }

  function initOptInScrollDiag() {
    if (/[?&]diag=1(?:&|$)/.test(location.search)) {
      try { sessionStorage.setItem("haron_diag_scroll", "1"); } catch (_) {}
    } else if (/[?&]diag=0(?:&|$)/.test(location.search)) {
      try { sessionStorage.removeItem("haron_diag_scroll"); } catch (_) {}
    }
    let enabled = /[?&]diag=1(?:&|$)/.test(location.search);
    try { if (sessionStorage.getItem("haron_diag_scroll") === "1") enabled = true; } catch (_) {}
    if (!enabled || document.getElementById("haronDiagStrip")) return;

    const bar = document.createElement("div");
    bar.id = "haronDiagStrip";
    bar.dir = "ltr";
    bar.style.cssText = "position:fixed;top:0;left:0;right:0;z-index:2147483647;background:rgba(15,23,42,.95);color:#38BDF8;font:700 11px/1.35 monospace;padding:6px 8px;border-bottom:1px solid #38BDF8;pointer-events:none;white-space:pre-wrap";
    document.body.appendChild(bar);

    const upd = () => {
      const se = document.scrollingElement || document.documentElement;
      const sl = document.getElementById("subsList");
      const subPane = document.getElementById("bentoTabSubs");
      const csH = getComputedStyle(document.documentElement);
      const csB = getComputedStyle(document.body);
      const mo = document.documentElement.classList.contains("haron-modal-open") ? 1 : 0;
      const slH = sl ? Math.round(sl.getBoundingClientRect().height) : 0;
      const cards = sl ? sl.children.length : 0;
      bar.textContent =
        `v=pro8 sh=${se.scrollHeight} ih=${window.innerHeight} sy=${Math.round(window.scrollY)} slH=${slH} cards=${cards} mo=${mo}\n` +
        `html=${csH.overflowX}/${csH.overflowY} body=${csB.overflowX}/${csB.overflowY} subCls=${subPane?subPane.className:"-"} fix=${_lastCulprit}`;
    };
    setInterval(upd, 450);
    window.addEventListener("scroll", upd, { passive: true });
    upd();
  }
  // === PRO8_SCROLL_GUARD_END ===

  function boot() {
    initScrollTopBtn();
    syncModalScrollLock();
    forceUnlockActiveTabScroll();
    setInterval(forceUnlockActiveTabScroll, 1200);
    initOptInScrollDiag();
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
