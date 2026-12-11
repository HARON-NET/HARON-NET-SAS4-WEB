// HARON NET PRO WEB — Zero-Flicker 60fps GPU Track + Reliable Dock Tap + Full 4-Tab Swipe + Haptics
(function () {
  let currentTab = 0;
  let prevSettledTab = 0;
  let liveProgress = 0;
  let lastNearTab = 0;
  let animRafId = 0;
  let inTransition = false;
  let trackEl = null;
  let lastDockDragEndAt = 0;

  // الترتيب المنطقي RTL: 0=الرئيسية، 1=المشتركين، 2=الصفحات، 3=AI
  const TAB_IDS = ["bentoTabHome", "bentoTabSubs", "bentoTabPages", "bentoTabAi"];
  const AI_KEY_STORE = "haron_web_gemini_key_v1";
  const AI_MODEL = "gemini-flash-lite-latest";
  const aiHistory = [];
  let lastPagesRenderAt = 0;

  // === محرّك الاهتزاز اللمسي الخفيف (Haptic Feedback) ===
  let lastHapticAt = 0;
  function haronHaptic(kind = "tap") {
    try {
      if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
      const now = performance.now();
      const minGap = kind === "tick" ? 28 : 36;
      if (now - lastHapticAt < minGap) return;
      lastHapticAt = now;
      if (kind === "tick") navigator.vibrate(7);
      else if (kind === "nav") navigator.vibrate(12);
      else if (kind === "success") navigator.vibrate([10, 28, 12]);
      else navigator.vibrate(10);
    } catch (_) {}
  }
  window.haronHaptic = haronHaptic;

  function initGlobalButtonHaptics() {
    if (document._haronHapticBound) return;
    document._haronHapticBound = true;
    const sel = [
      "button", ".btn", ".icon-btn", ".bento-circle-btn", ".bento-wifi-badge",
      ".bento-stat-card", ".bento-ai-bar", ".bento-add-bar", ".bento-debt-card",
      ".bento-hero-card", ".bento-fchip", ".bento-ai-chip", ".bento-live-pill",
      ".sub-card", ".ftth-plan-card", ".mgr-theme-btn", "a.btn"
    ].join(",");
    document.addEventListener("click", (ev) => {
      const target = ev.target && ev.target.closest ? ev.target.closest(sel) : null;
      if (!target) return;
      if (target.closest("#haronBottomNav")) return;
      haronHaptic("tap");
    }, { passive: true, capture: true });
  }

  function syncDockVisibility() {
    const appView = document.getElementById("appView");
    const dock = document.getElementById("haronBottomNav");
    if (!appView || !dock) return;
    const shown = window.getComputedStyle(appView).display !== "none";
    dock.style.display = shown ? "flex" : "none";
  }

  function ensureTrack() {
    const vp = document.getElementById("bentoTabViewport");
    if (!vp) return null;
    if (trackEl && trackEl.parentElement === vp) return trackEl;
    let t = document.getElementById("bentoTabTrack");
    if (!t) {
      t = document.createElement("div");
      t.id = "bentoTabTrack";
      t.className = "bento-tab-track";
      // الترتيب الفيزيائي داخل المسار LTR: [AI(3), Pages(2), Subs(1), Home(0)]
      [3, 2, 1, 0].forEach((idx) => {
        const pane = document.getElementById(TAB_IDS[idx]);
        if (pane) t.appendChild(pane);
      });
      vp.appendChild(t);
    }
    trackEl = t;
    return trackEl;
  }

  function cancelLiveAnim() {
    if (animRafId) {
      cancelAnimationFrame(animRafId);
      animRafId = 0;
    }
  }

  function beginTransition() {
    if (inTransition) return;
    inTransition = true;
    const vp = document.getElementById("bentoTabViewport");
    const peekH = Math.max(520, Math.min(window.innerHeight - 130, 820));
    if (vp) vp.style.minHeight = peekH + "px";

    if (!lastPagesRenderAt) renderEmbeddedPagesTab();
    refreshEmbeddedAiHeader();

    for (let i = 0; i < TAB_IDS.length; i++) {
      const pane = document.getElementById(TAB_IDS[i]);
      if (!pane) continue;
      if (i === currentTab) {
        pane.classList.add("is-active");
        pane.classList.remove("is-peek", "is-collapsed");
        pane.style.height = "";
      } else {
        pane.classList.add("is-peek");
        pane.classList.remove("is-active", "is-collapsed");
        pane.style.height = peekH + "px";
      }
    }
  }

  function updateBottomDockVisual(pos, triggerTick = false) {
    const clamped = Math.max(0, Math.min(3, pos));
    const pill = document.getElementById("haronBottomNavPill");
    if (pill) {
      const pct = (3 - clamped) * 100;
      pill.style.transform = `translate3d(${pct}%, 0, 0)`;
      pill.classList.toggle("ai-mode", clamped > 2.45);
    }
    const nearIdx = Math.round(clamped);
    if (nearIdx !== lastNearTab) {
      lastNearTab = nearIdx;
      if (triggerTick) haronHaptic("tick");
      document.querySelectorAll("#haronBottomNav .haron-nav-item").forEach((b) => {
        const bi = Number(b.getAttribute("data-tab"));
        b.classList.toggle("on", bi === nearIdx);
      });
    }
  }

  function applyLiveProgress(pos, triggerTick = false) {
    liveProgress = pos;
    const t = ensureTrack();
    if (t) {
      const shiftPct = -(3 - pos) * 100;
      t.style.transform = `translate3d(${shiftPct}%, 0, 0)`;
    }
    updateBottomDockVisual(pos, triggerTick);
  }

  function settleTab(targetIdx) {
    const target = Math.max(0, Math.min(3, Number(targetIdx || 0)));
    const changed = target !== prevSettledTab;
    currentTab = target;
    prevSettledTab = target;
    liveProgress = target;
    lastNearTab = target;
    inTransition = false;

    const vp = document.getElementById("bentoTabViewport");
    if (vp) vp.style.minHeight = "";

    const t = ensureTrack();
    if (t) t.style.transform = `translate3d(${-(3 - target) * 100}%, 0, 0)`;

    for (let i = 0; i < TAB_IDS.length; i++) {
      const pane = document.getElementById(TAB_IDS[i]);
      if (!pane) continue;
      pane.style.height = "";
      if (i === target) {
        pane.classList.add("is-active", "active");
        pane.classList.remove("is-peek", "is-collapsed");
      } else {
        pane.classList.add("is-collapsed");
        pane.classList.remove("is-active", "is-peek", "active");
      }
    }

    const pill = document.getElementById("haronBottomNavPill");
    if (pill) {
      pill.style.transform = `translate3d(${(3 - target) * 100}%, 0, 0)`;
      pill.classList.toggle("ai-mode", target === 3);
    }
    document.querySelectorAll("#haronBottomNav .haron-nav-item").forEach((b) => {
      b.classList.toggle("on", Number(b.getAttribute("data-tab")) === target);
    });

    if (target === 2 && (Date.now() - lastPagesRenderAt > 4000)) renderEmbeddedPagesTab();
    if (target === 3) refreshEmbeddedAiHeader();
    if (changed && window.scrollY > 8) {
      try { window.scrollTo({ top: 0, behavior: "instant" }); } catch (_) { window.scrollTo(0, 0); }
    }
  }

  function animateToTab(targetIdx, instant = false) {
    const target = Math.max(0, Math.min(3, Number(targetIdx || 0)));
    cancelLiveAnim();
    if (instant || Math.abs(target - liveProgress) < 0.004) {
      settleTab(target);
      return;
    }
    beginTransition();
    const startPos = liveProgress;
    const dist = Math.abs(target - startPos);
    const dur = Math.min(300, Math.max(195, 195 + dist * 42));
    const t0 = performance.now();

    function step(now) {
      const p = Math.min(1, (now - t0) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      applyLiveProgress(startPos + (target - startPos) * eased, false);
      if (p < 1) {
        animRafId = requestAnimationFrame(step);
      } else {
        animRafId = 0;
        settleTab(target);
      }
    }
    animRafId = requestAnimationFrame(step);
  }

  function switchWebTab(idx, instant = false) {
    const target = Math.max(0, Math.min(3, Number(idx || 0)));
    if (target !== currentTab) haronHaptic("nav");
    animateToTab(target, instant);
  }
  window.switchWebTab = switchWebTab;

  window.haronHomeFilter = function (flt) {
    if (typeof window.setFilter === "function") window.setFilter(flt);
    syncFilterChips(flt);
    switchWebTab(1);
  };

  window.haronSubsChipFilter = function (flt) {
    if (typeof window.setFilter === "function") window.setFilter(flt);
    syncFilterChips(flt);
  };

  function syncFilterChips(flt) {
    document.querySelectorAll(".bento-fchip").forEach((c) => {
      c.classList.toggle("on", c.getAttribute("data-flt") === flt);
    });
  }

  window.haronWebOpenAddSub = function () {
    if (typeof isFtthMode === "function" && isFtthMode()) {
      if (typeof openFtthOnboardingModal === "function") return openFtthOnboardingModal();
    }
    if (typeof isEarthlinkMode === "function" && isEarthlinkMode()) {
      if (typeof elOpenCreateUserModal === "function") return elOpenCreateUserModal();
    }
    if (typeof openCreateSasUserModal === "function") return openCreateSasUserModal();
    alert("افتح بوابة SAS4 أو FTTH أو إيرثلنك لإضافة مشترك جديد.");
  };

  // === الكبسولة الزجاجية السفلية: نقر مباشر مستقل لكل زر + سحب حيّ بدون خطف النقرات ===
  function initDockDrag() {
    const dock = document.getElementById("haronBottomNav");
    if (!dock || dock._dragInit) return;
    dock._dragInit = true;

    // 1) ربط النقر المباشر بكل زر في الكبسولة (يضمن عمل الرئيسية والمشتركين والصفحات وAI دائماً)
    dock.querySelectorAll(".haron-nav-item[data-tab]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        if (performance.now() - lastDockDragEndAt < 260) {
          ev.preventDefault();
          ev.stopPropagation();
          return;
        }
        const idx = Number(btn.getAttribute("data-tab") || 0);
        haronHaptic("nav");
        animateToTab(idx);
      });
    });

    // 2) السحب الحيّ على الكبسولة عبر window بدون استدعاء setPointerCapture عند pointerdown
    let pointerActive = false;
    let activePointerId = null;
    let dragging = false;
    let startX = 0;
    let lastDragPos = 0;

    function calcDragPos(clientX) {
      const rect = dock.getBoundingClientRect();
      const innerLeft = rect.left + 6;
      const innerW = Math.max(1, rect.width - 12);
      const slotW = innerW / 4;
      const normFromLeft = (clientX - (innerLeft + slotW * 0.5)) / (slotW * 3);
      return Math.max(0, Math.min(3, (1 - normFromLeft) * 3));
    }

    dock.addEventListener("pointerdown", (ev) => {
      if (ev.button !== undefined && ev.button !== 0) return;
      pointerActive = true;
      activePointerId = ev.pointerId;
      dragging = false;
      startX = ev.clientX;
      lastDragPos = liveProgress;
    });

    window.addEventListener("pointermove", (ev) => {
      if (!pointerActive || ev.pointerId !== activePointerId) return;
      if (!dragging && Math.abs(ev.clientX - startX) > 10) {
        dragging = true;
        cancelLiveAnim();
        beginTransition();
      }
      if (dragging) {
        lastDragPos = calcDragPos(ev.clientX);
        applyLiveProgress(lastDragPos, true);
      }
    }, { passive: true });

    function finishDockPointer(ev, cancelled) {
      if (!pointerActive || (activePointerId !== null && ev.pointerId !== activePointerId)) return;
      pointerActive = false;
      activePointerId = null;

      if (!dragging) return; // النقر العادي يتولاه حدث click المباشر على الزر
      dragging = false;
      lastDockDragEndAt = performance.now();

      if (cancelled) {
        animateToTab(currentTab);
        return;
      }
      const target = Math.max(0, Math.min(3, Math.round(lastDragPos)));
      haronHaptic("nav");
      animateToTab(target);
    }

    window.addEventListener("pointerup", (ev) => finishDockPointer(ev, false), { passive: true });
    window.addEventListener("pointercancel", (ev) => finishDockPointer(ev, true), { passive: true });
  }

  // === السحب الأفقي الحيّ 1:1 على كامل الشاشة (بما فيها شاشة المساعد الذكي AI) ===
  function initViewportSwipe() {
    const appView = document.getElementById("appView");
    const vp = document.getElementById("bentoTabViewport");
    if (!appView || !vp || appView._swipeInit) return;
    appView._swipeInit = true;

    let sx = 0, sy = 0, startTime = 0;
    let dragStartPos = 0, dragStartTab = 0;
    let active = false, horiz = false, lockedVert = false;
    let touchTarget = null;

    function isIgnoredStartTarget(el) {
      if (!el || !el.closest) return false;
      if (el.closest("#haronBottomNav") || el.closest(".bento-topbar") || el.closest(".modal-bg")) return true;
      // لا تحظر السحب على الحقول إلا إذا كانت مفعّلة للكتابة فعلياً
      if ((el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT") && document.activeElement === el) {
        return true;
      }
      return false;
    }

    function canChildScrollHorizInDir(el, dx) {
      let cur = el;
      while (cur && cur !== appView && cur !== document.body) {
        if (
          cur.id === "bentoAiMsgs" ||
          cur.id === "bentoTabViewport" ||
          cur.id === "bentoTabTrack" ||
          cur.classList.contains("bento-tab-pane") ||
          cur.classList.contains("bento-ai-chat-box")
        ) {
          cur = cur.parentElement;
          continue;
        }
        const st = window.getComputedStyle(cur);
        const ox = st.overflowX;
        if ((ox === "auto" || ox === "scroll") && cur.scrollWidth > cur.clientWidth + 10) {
          const maxScroll = cur.scrollWidth - cur.clientWidth;
          const sl = Math.abs(cur.scrollLeft);
          // إذا كان الشريط الأفقي يستطيع التمرير فعلاً في اتجاه السحب اتركه يمرّر
          if (maxScroll > 10 && (sl > 2 && sl < maxScroll - 2)) return true;
          if (cur.classList.contains("bento-subs-filter-row") || cur.id === "ftthZonesMount" || cur.id === "haronFatBarMount") {
            return true;
          }
        }
        cur = cur.parentElement;
      }
      return false;
    }

    appView.addEventListener("touchstart", (ev) => {
      if (ev.touches.length !== 1) return;
      if (isIgnoredStartTarget(ev.target)) { active = false; return; }
      touchTarget = ev.target;
      sx = ev.touches[0].clientX;
      sy = ev.touches[0].clientY;
      startTime = performance.now();
      dragStartPos = liveProgress;
      dragStartTab = currentTab;
      active = true;
      horiz = false;
      lockedVert = false;
    }, { passive: true });

    appView.addEventListener("touchmove", (ev) => {
      if (!active || lockedVert || ev.touches.length !== 1) return;
      const dx = ev.touches[0].clientX - sx;
      const dy = ev.touches[0].clientY - sy;
      if (!horiz) {
        if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx) * 1.15) {
          lockedVert = true;
          active = false;
          return;
        }
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.15) {
          if (canChildScrollHorizInDir(touchTarget, dx)) {
            lockedVert = true;
            active = false;
            return;
          }
          horiz = true;
          sx = ev.touches[0].clientX;
          startTime = performance.now();
          dragStartPos = liveProgress;
          dragStartTab = currentTab;
          cancelLiveAnim();
          beginTransition();
        } else {
          return;
        }
      }
      if (ev.cancelable) ev.preventDefault();
      const w = Math.max(1, vp.clientWidth || window.innerWidth);
      const curDx = ev.touches[0].clientX - sx;
      const rawPos = dragStartPos + (curDx / w);
      const pos = rawPos < 0 ? rawPos * 0.20 : (rawPos > 3 ? 3 + (rawPos - 3) * 0.20 : rawPos);
      applyLiveProgress(pos, true);
    }, { passive: false });

    function finishSwipe(ev, cancelled) {
      if (!active) return;
      const wasHoriz = horiz;
      active = false;
      horiz = false;
      lockedVert = false;
      touchTarget = null;
      if (!wasHoriz) return;

      if (cancelled) {
        animateToTab(dragStartTab);
        return;
      }
      const endX = (ev.changedTouches && ev.changedTouches[0]) ? ev.changedTouches[0].clientX : sx;
      const dx = endX - sx;
      const w = Math.max(1, vp.clientWidth || window.innerWidth);
      const dt = Math.max(16, performance.now() - startTime);
      const vx = dx / dt;

      let target;
      if (vx > 0.28 || dx > w * 0.20) target = Math.min(3, dragStartTab + 1);
      else if (vx < -0.28 || dx < -w * 0.20) target = Math.max(0, dragStartTab - 1);
      else target = Math.max(0, Math.min(3, Math.round(liveProgress)));
      if (target !== dragStartTab) haronHaptic("nav");
      animateToTab(target);
    }

    appView.addEventListener("touchend", (ev) => finishSwipe(ev, false), { passive: true });
    appView.addEventListener("touchcancel", (ev) => finishSwipe(ev, true), { passive: true });
  }

  // === دوال آمنة لأزرار تبويب الصفحات ===
  window.__bentoOpenSupport = function () {
    if (typeof window.openWebSupportChat === "function") return window.openWebSupportChat();
    if (typeof window.openSupportChat === "function") return window.openSupportChat();
    const btn = Array.from(document.querySelectorAll("#settingsModal button")).find(b => /تواصل|الدعم|بلاغ/.test(b.textContent || ""));
    if (btn) return btn.click();
    if (typeof openSettingsModal === "function") openSettingsModal();
  };

  window.__bentoLogout = function () {
    if (typeof window.doLogout === "function") return window.doLogout();
    if (typeof window.logout === "function") return window.logout();
    const btn = Array.from(document.querySelectorAll("#settingsModal button")).find(b => /تسجيل الخروج|خروج/.test(b.textContent || ""));
    if (btn) return btn.click();
    if (typeof openSettingsModal === "function") openSettingsModal();
  };

  // === تبويب 2: الصفحات (مطابق 1:1 لشاشة الصفحات في تطبيق الأندرويد) ===
  function renderEmbeddedPagesTab() {
    const host = document.getElementById("bentoPagesHost");
    if (!host) return;
    lastPagesRenderAt = Date.now();
    const curUser = localStorage.getItem("sas4_user") || "—";
    const curType = localStorage.getItem("sas4_portal_type") || "sas4";
    const curUrl = localStorage.getItem("sas4_login_url") || localStorage.getItem("sas4_api_base") || "—";
    const typeLbl = curType === "ftth" ? "الوطني FTTH" : (curType === "earthlink" ? "إيرثلنك" : "SAS4");

    let pages = [];
    try {
      const raw = localStorage.getItem("sas4_saved_pages_v1") || localStorage.getItem("sas4_saved_pages") || "[]";
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) pages = parsed;
    } catch (_) {}

    const esc = (s) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    const ICO_HIST = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line></svg>';
    const ICO_GIFT = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 12 20 22 4 22 4 12"></polyline><rect x="2" y="7" width="20" height="5"></rect><line x1="12" y1="22" x2="12" y2="7"></line><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"></path><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"></path></svg>';
    const ICO_CHAT = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path></svg>';
    const ICO_OUT = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><polyline points="16 17 21 12 16 7"></polyline><line x1="21" y1="12" x2="9" y2="12"></line></svg>';

    const listHtml = pages.length
      ? `<div class="hpages-saved-grid">${pages.map((p, idx) => {
          const isCur = String(p.user || "").toLowerCase() === curUser.toLowerCase() && (p.type || "sas4") === curType;
          const badgeCol = p.type === "ftth" ? "var(--m-green)" : (p.type === "earthlink" ? "var(--m-amber)" : "var(--m-sky)");
          const badgeTxt = p.type === "ftth" ? "FTTH" : (p.type === "earthlink" ? "Earthlink" : "SAS4");
          return `<div class="card hpage-item-card${isCur ? " is-current" : ""}">
            <div style="min-width:0;flex:1">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                <b style="font-size:14.5px;color:var(--m-text)">${esc(p.user || p.name || "صفحة")}</b>
                <span class="hpage-type-pill" style="color:${badgeCol}">${badgeTxt}</span>
                ${isCur ? '<span style="font-size:11px;color:var(--m-green);font-weight:700">● الحالية</span>' : ""}
              </div>
              <div style="font-size:11.5px;color:var(--m-muted);margin-top:4px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" dir="ltr">${esc(p.loginUrl || p.apiBase || "")}</div>
            </div>
            <button type="button" class="btn btn-sm${isCur ? " btn-ghost" : ""}" style="width:auto;padding:8px 14px;flex-shrink:0" onclick="typeof switchToSavedPage==='function'?switchToSavedPage(${idx}):(typeof openPagesSwitcherModal==='function'?openPagesSwitcherModal():openSettingsModal())">${isCur ? "تحديث" : "دخول"}</button>
          </div>`;
        }).join("")}</div>`
      : `<div class="card" style="text-align:center;color:var(--m-muted);font-size:13px;padding:18px">الصفحة الحالية محفوظة تلقائياً — اختر إحدى الشركات أدناه أو اضغط «إضافة صفحة» لإضافة حسابات أخرى.</div>`;

    window.__haronQuickAddPreset = function (isp, name, url, type) {
      if (typeof window.openPagesSwitcherModal === "function") {
        window.openPagesSwitcherModal();
      } else if (typeof window.openSettingsModal === "function") {
        window.openSettingsModal();
        setTimeout(() => {
          const det = document.getElementById("haronSetConnDetails");
          if (det) det.open = true;
          const u = document.getElementById("setLoginUrl");
          if (u) u.value = url;
          localStorage.setItem("web_company_name", name);
          if (typeof selectPortalPreset === "function") selectPortalPreset(type);
        }, 120);
      }
    };

    host.innerHTML = `
      <div class="hpages-wrap">
        <div class="card hpages-active-hero">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px">
            <div style="min-width:0">
              <div style="font-size:12px;color:var(--m-muted);font-weight:500">البوابة النشطة حالياً</div>
              <div style="font-size:16.5px;font-weight:700;color:var(--m-sky);margin-top:3px">${esc(typeLbl)} · ${esc(curUser)}</div>
              <div style="font-size:11.5px;color:var(--m-muted);margin-top:4px;word-break:break-all" dir="ltr">${esc(curUrl)}</div>
            </div>
            <button type="button" class="btn btn-sm btn-ghost" style="width:auto;padding:8px 14px;flex-shrink:0" onclick="refreshAll()">↻ تحديث</button>
          </div>
        </div>

        <div class="hpages-sec-hd">
          <b>الصفحات المحفوظة (${pages.length})</b>
          <button type="button" class="btn btn-sm" style="width:auto;padding:7px 14px" onclick="if(typeof openPagesSwitcherModal==='function')openPagesSwitcherModal();else openSettingsModal()">＋ إضافة صفحة</button>
        </div>
        ${listHtml}

        <div class="hpages-sec-hd" style="margin-top:14px">
          <b>الشركات والبوابات المعتمدة</b>
        </div>
        <div class="bento-isp-grid hpages-isp-grid">
          <button type="button" class="bento-isp-card" onclick="__haronQuickAddPreset('jazeera','الجزيرة تيليكوم','https://sas.jt.iq','sas4')">
            <span class="bento-isp-badge" style="background:#1E3A8A">JT</span>
            <span class="bento-isp-info"><b>الجزيرة تيليكوم</b><small dir="ltr">sas.jt.iq</small></span>
          </button>
          <button type="button" class="bento-isp-card" onclick="__haronQuickAddPreset('nbtel','NBtel','https://reseller.nbtel.iq/api.php?action=login','sas4')">
            <span class="bento-isp-badge" style="background:#EA580C">NB</span>
            <span class="bento-isp-info"><b>NBtel</b><small dir="ltr">reseller.nbtel.iq</small></span>
          </button>
          <button type="button" class="bento-isp-card" onclick="__haronQuickAddPreset('alwatani','الوطني من ايرثلنك','https://admin.ftth.iq','ftth')">
            <span class="bento-isp-badge" style="background:#1D4ED8;font-size:10px">الوطني</span>
            <span class="bento-isp-info"><b>الوطني FTTH</b><small dir="ltr">admin.ftth.iq</small></span>
          </button>
          <button type="button" class="bento-isp-card" onclick="__haronQuickAddPreset('earthlink','إيرثلنك','https://admin.earthlink.iq','earthlink')">
            <span class="bento-isp-badge" style="background:#0284C7">EL</span>
            <span class="bento-isp-info"><b>إيرثلنك</b><small dir="ltr">admin.earthlink.iq</small></span>
          </button>
        </div>

        <div class="card" style="margin-top:12px">
          <b style="font-size:13.5px;display:block;margin-bottom:10px;color:var(--m-text)">إجراءات سريعة</b>
          <div class="hpages-actions-grid">
            <button type="button" class="btn btn-sm btn-ghost hset-act-btn" onclick="openHistory()">${ICO_HIST}<span>السجل المالي</span></button>
            <button type="button" class="btn btn-sm btn-ghost hset-act-btn" onclick="openWebReferralModal()">${ICO_GIFT}<span>المكافآت (+30 يوم)</span></button>
            <button type="button" class="btn btn-sm btn-ghost hset-act-btn" onclick="__bentoOpenSupport()">${ICO_CHAT}<span>الدعم الفني</span></button>
            <button type="button" class="btn btn-sm btn-ghost hset-act-btn" style="color:var(--m-red)" onclick="__bentoLogout()">${ICO_OUT}<span>تسجيل الخروج</span></button>
          </div>
        </div>
      </div>`;
  }
  window.renderEmbeddedPagesTab = renderEmbeddedPagesTab;

  // === تبويب 3: المساعد الذكي AI المدمج + دليل مفتاح Google AI Studio ===
  function getWebAiKey() {
    try { return (localStorage.getItem(AI_KEY_STORE) || "").trim(); } catch (_) { return ""; }
  }
  function saveWebAiKey(k) {
    try { localStorage.setItem(AI_KEY_STORE, String(k || "").trim()); } catch (_) {}
    refreshEmbeddedAiHeader();
  }

  function refreshEmbeddedAiHeader() {
    const st = document.getElementById("bentoAiKeyState");
    const inp = document.getElementById("bentoAiKeyInput");
    const k = getWebAiKey();
    if (st) {
      st.textContent = k ? "مفتاح AI Studio مفعّل وجاهز" : "أضف مفتاح Google AI Studio لتشغيل المساعد";
      st.style.color = k ? "#4ADE80" : "#FBBF24";
    }
    if (inp && !inp.value && k) inp.value = k;
  }

  window.openWebAiKeyGuideModal = function () {
    let m = document.getElementById("webAiGuideModal");
    if (!m) {
      m = document.createElement("div");
      m.id = "webAiGuideModal";
      m.className = "modal-bg";
      m.style.zIndex = "90";
      m.onclick = (e) => { if (e.target === m) m.style.display = "none"; };
      m.innerHTML = `
        <div class="card" style="width:100%;max-width:440px;max-height:90vh;overflow-y:auto">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
            <b style="font-size:15.5px">دليل الحصول على مفتاح Google AI Studio</b>
            <button type="button" class="btn btn-sm btn-ghost" style="width:auto;padding:5px 11px" onclick="document.getElementById('webAiGuideModal').style.display='none'">إغلاق</button>
          </div>
          <div class="box" style="border-color:#38BDF8 !important">
            <b style="color:#38BDF8;font-size:13px">الرابط الرسمي المباشر (مجاني)</b>
            <div style="font-size:11.5px;color:var(--m-muted);margin:5px 0 9px;word-break:break-all" dir="ltr">https://aistudio.google.com/app/apikey</div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
              <a class="btn btn-sm" style="background:#38BDF8;color:#04131D;text-decoration:none;text-align:center" href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener">فتح صفحة المفاتيح</a>
              <button type="button" class="btn btn-sm btn-ghost" onclick="navigator.clipboard?.writeText('https://aistudio.google.com/app/apikey');this.textContent='✓ تم النسخ'">نسخ الرابط</button>
            </div>
          </div>
          <div class="box"><b style="font-size:13px">الخطوة 1 · تسجيل الدخول</b><div style="font-size:12px;color:var(--m-muted);margin-top:4px">افتح الرابط أعلاه وسجّل الدخول بحساب Google (Gmail) ووافق على شروط الخدمة ثم اختر <b>Get API key</b>.</div></div>
          <div class="box"><b style="font-size:13px">الخطوة 2 · إنشاء مفتاح جديد</b><div style="font-size:12px;color:var(--m-muted);margin-top:4px">اضغط <b>+ Create API key</b> واختر مشروع Google Cloud الافتراضي ثم اضغط <b>Create key</b>.</div></div>
          <div class="box"><b style="font-size:13px">الخطوة 3 · نسخ المفتاح ولصقه هنا</b><div style="font-size:12px;color:var(--m-muted);margin-top:4px">انسخ المفتاح الذي يبدأ بـ <code dir="ltr">AIza...</code> والصقه أدناه لتشغيل المساعد الذكي فوراً.</div></div>
          <div class="box" style="border-color:#22C55E !important">
            <label>الصق مفتاح API هنا</label>
            <input id="webAiGuideKeyInp" type="text" dir="ltr" placeholder="AIzaSy..." value="${getWebAiKey()}">
            <button type="button" class="btn btn-green" onclick="const v=document.getElementById('webAiGuideKeyInp').value.trim();if(v.length<15){alert('أدخل مفتاح API صحيحاً');return;}window.saveWebAiKeyFromUi(v);document.getElementById('webAiGuideModal').style.display='none'">✓ حفظ وتفعيل المفتاح</button>
          </div>
        </div>`;
      document.body.appendChild(m);
    }
    const gi = document.getElementById("webAiGuideKeyInp");
    if (gi) gi.value = getWebAiKey();
    m.style.display = "flex";
  };

  window.saveWebAiKeyFromUi = function (val) {
    const k = String(val || (document.getElementById("bentoAiKeyInput")?.value) || "").trim();
    if (k.length < 15) { alert("يرجى إدخال مفتاح Google AI Studio صحيح."); return; }
    saveWebAiKey(k);
    haronHaptic("success");
    const inp = document.getElementById("bentoAiKeyInput");
    if (inp) inp.value = k;
    const panel = document.getElementById("bentoAiKeyPanel");
    if (panel) panel.style.display = "none";
  };

  function appendAiBubble(role, txt) {
    const box = document.getElementById("bentoAiMsgs");
    if (!box) return;
    const d = document.createElement("div");
    d.className = "bento-ai-msg " + (role === "user" ? "user" : "bot");
    d.textContent = txt;
    box.appendChild(d);
    box.scrollTop = box.scrollHeight;
    return d;
  }

  function buildNetworkContextText() {
    const g = (id) => (document.getElementById(id)?.textContent || "—").trim();
    const subs = Array.isArray(window.allSubs) ? window.allSubs : [];
    const debtors = subs.filter(x => Number(x.loan || 0) > 0).slice(0, 12).map(x => `${x.fullName || x.username}: ${x.loan} IQD`).join(" | ");
    const expiring = subs.filter(x => x.isActive && x.days >= 0 && x.days <= 5).slice(0, 12).map(x => `${x.fullName || x.username} (${x.days} يوم)`).join(" | ");
    return [
      `أنت المساعد الذكي لمنصة HARON NET لإدارة وكلاء الإنترنت بالعربية باختصار ودقة.`,
      `إحصائيات الشبكة الحالية: الرصيد=${g("mBalance")}، الإجمالي=${g("mTotal")}، المتصلون=${g("mOnline")}، غير متصل=${g("mOffline")}، المنتهي=${g("mExpired")}، قرب الانتهاء=${g("mExpiring")}، عدد المدينين=${g("mDebtCount")}، إجمالي الديون=${g("mDebtTotal")}.`,
      debtors ? `أبرز المدينين: ${debtors}` : "",
      expiring ? `مشتركون قرب الانتهاء: ${expiring}` : ""
    ].filter(Boolean).join("\n");
  }

  window.sendWebAiPrompt = async function (presetText) {
    const inp = document.getElementById("bentoAiPromptInp");
    const q = String(presetText || (inp && inp.value) || "").trim();
    if (!q) return;
    const key = getWebAiKey();
    if (!key) {
      window.openWebAiKeyGuideModal();
      return;
    }
    if (inp && !presetText) inp.value = "";
    appendAiBubble("user", q);
    const waitEl = appendAiBubble("bot", "✦ جاري التحليل...");
    aiHistory.push({ role: "user", parts: [{ text: q }] });

    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(AI_MODEL)}:generateContent?key=${encodeURIComponent(key)}`;
      const r = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: buildNetworkContextText() }] },
          contents: aiHistory.slice(-10)
        })
      });
      const j = await r.json().catch(() => ({}));
      const reply = j?.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("").trim();
      if (r.ok && reply) {
        if (waitEl) waitEl.textContent = reply;
        aiHistory.push({ role: "model", parts: [{ text: reply }] });
        haronHaptic("tick");
      } else {
        const err = j?.error?.message || `HTTP ${r.status}`;
        if (waitEl) waitEl.textContent = "✕ تعذر الرد: " + err;
      }
    } catch (e) {
      if (waitEl) waitEl.textContent = "✕ خطأ اتصال: " + (e.message || e);
    }
  };

  function hookBalanceDisplay() {
    const balEl = document.getElementById("mBalance");
    const unitEl = document.getElementById("bentoBalUnit");
    if (!balEl || !unitEl || balEl._obsHooked) return;
    balEl._obsHooked = true;
    const check = () => {
      const t = (balEl.textContent || "").trim();
      unitEl.style.display = /IQD|USD|\$/i.test(t) ? "none" : "inline";
    };
    new MutationObserver(check).observe(balEl, { childList: true, characterData: true, subtree: true });
    check();
  }

  function boot() {
    ensureTrack();
    syncDockVisibility();
    initGlobalButtonHaptics();
    initDockDrag();
    initViewportSwipe();
    hookBalanceDisplay();
    settleTab(currentTab);
    refreshEmbeddedAiHeader();

    const appView = document.getElementById("appView");
    if (appView && !appView._dockObs) {
      appView._dockObs = true;
      new MutationObserver(syncDockVisibility).observe(appView, { attributes: true, attributeFilter: ["style", "class"] });
    }
  }

  if (document.readyState === "loading") {
    window.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
  setTimeout(boot, 350);

  // === مزامنة أيقونة وحالة زر ملاءمة وملء الشاشة ===
  function syncFullscreenBtnUi() {
    const btn = document.getElementById("bentoFsBtn");
    if (!btn) return;
    const isFs = !!(document.fullscreenElement || document.webkitFullscreenElement);
    btn.classList.toggle("fs-on", isFs);
    btn.title = isFs ? "إنهاء ملء الشاشة" : "ملاءمة وملء الشاشة";
    btn.innerHTML = isFs
      ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3v3a2 2 0 0 1-2 2H3"></path><path d="M21 8h-3a2 2 0 0 1-2-2V3"></path><path d="M3 16h3a2 2 0 0 1 2 2v3"></path><path d="M16 21v-3a2 2 0 0 1 2-2h3"></path></svg>'
      : '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3"></path><path d="M21 8V5a2 2 0 0 0-2-2h-3"></path><path d="M3 16v3a2 2 0 0 0 2 2h3"></path><path d="M16 21h3a2 2 0 0 0 2-2v-3"></path></svg>';
    // إخفاء أي زر ملء شاشة قديم مكرر من سكربتات سابقة
    document.querySelectorAll('[onclick*="toggleFullScreen"]').forEach((el) => {
      if (el.id !== "bentoFsBtn" && el.closest && !el.closest("#settingsModal")) {
        el.style.display = "none";
      }
    });
  }
  document.addEventListener("fullscreenchange", syncFullscreenBtnUi);
  document.addEventListener("webkitfullscreenchange", syncFullscreenBtnUi);
  window.addEventListener("DOMContentLoaded", () => setTimeout(syncFullscreenBtnUi, 120));
  setTimeout(syncFullscreenBtnUi, 450);


  // === منطق شاشة بداية الدخول المطابق لتطبيق الأندرويد ===
  window.haronPickLoginCompany = function (id, name, url, mode, btnEl) {
    if (typeof window.selectPortalPreset === "function") {
      try { window.selectPortalPreset(mode); } catch (_) {}
    }
    const urlInp = document.getElementById("loginUrl");
    const compInp = document.getElementById("customCompanyName");
    const tokWrap = document.getElementById("ftthTokenWrap");
    if (urlInp) urlInp.value = url;
    if (compInp) compInp.value = name;
    if (tokWrap) tokWrap.style.display = (mode === "ftth") ? "block" : "none";
    try {
      localStorage.setItem("web_company_name", name);
      localStorage.setItem("sas4_portal_type", mode);
      localStorage.setItem("sas4_login_url", url);
    } catch (_) {}
    document.querySelectorAll("#haronCompanyCards .bento-isp-card").forEach((c) => {
      c.classList.toggle("on", btnEl ? (c === btnEl) : (c.getAttribute("data-isp") === id));
    });
    const st = document.getElementById("statusBox");
    if (st) {
      st.style.color = "#38BDF8";
      st.textContent = "✓ البوابة المختارة: " + name;
    }
    if (typeof window.haronHaptic === "function") window.haronHaptic("tap");
  };

  window.haronToggleCustomServerBox = function () {
    const det = document.getElementById("loginCustomDetails");
    if (det) det.open = !det.open;
    const urlInp = document.getElementById("loginUrl");
    if (det && det.open && urlInp) setTimeout(() => urlInp.focus(), 60);
    if (typeof window.haronHaptic === "function") window.haronHaptic("tap");
  };

  window.haronToggleLoginPass = function (btn) {
    const inp = document.getElementById("password");
    if (!inp) return;
    const show = inp.type === "password";
    inp.type = show ? "text" : "password";
    if (btn) btn.textContent = show ? "🙈" : "👁";
  };

  function syncLoginCompanyHighlight() {
    const url = (document.getElementById("loginUrl")?.value || localStorage.getItem("sas4_login_url") || "").toLowerCase();
    const mode = (localStorage.getItem("sas4_portal_type") || "").toLowerCase();
    let hit = "";
    if (url.includes("ftth.iq") || mode === "ftth") hit = "alwatani";
    else if (url.includes("earthlink.iq") || mode === "earthlink") hit = "earthlink";
    else if (url.includes("sas.jt.iq") || url.includes("jazira")) hit = "jazeera";
    else if (url.includes("nbtel.iq")) hit = "nbtel";
    document.querySelectorAll("#haronCompanyCards .bento-isp-card").forEach((c) => {
      c.classList.toggle("on", !!hit && c.getAttribute("data-isp") === hit);
    });
  }

  function syncLoginTopButtons() {
    const eff = document.documentElement.getAttribute("data-theme") || "dark";
    const tBtn = document.getElementById("loginThemeBtn");
    if (tBtn) tBtn.textContent = eff === "light" ? "🌙" : "☀";

    const fsBtn = document.getElementById("loginFsBtn");
    if (fsBtn) {
      const isFs = !!(document.fullscreenElement || document.webkitFullscreenElement);
      fsBtn.classList.toggle("fs-on", isFs);
      fsBtn.innerHTML = isFs
        ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3v3a2 2 0 0 1-2 2H3"></path><path d="M21 8h-3a2 2 0 0 1-2-2V3"></path><path d="M3 16h3a2 2 0 0 1 2 2v3"></path><path d="M16 21v-3a2 2 0 0 1 2-2h3"></path></svg>'
        : '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3"></path><path d="M21 8V5a2 2 0 0 0-2-2h-3"></path><path d="M3 16v3a2 2 0 0 0 2 2h3"></path><path d="M16 21h3a2 2 0 0 0 2-2v-3"></path></svg>';
    }
  }

  document.addEventListener("fullscreenchange", syncLoginTopButtons);
  document.addEventListener("webkitfullscreenchange", syncLoginTopButtons);
  new MutationObserver(syncLoginTopButtons).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  window.addEventListener("DOMContentLoaded", () => {
    setTimeout(() => { syncLoginCompanyHighlight(); syncLoginTopButtons(); }, 100);
  });
  setTimeout(() => { syncLoginCompanyHighlight(); syncLoginTopButtons(); }, 500);

})();
