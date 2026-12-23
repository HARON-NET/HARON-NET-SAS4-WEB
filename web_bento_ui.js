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
  const TAB_IDS = ["bentoTabHome", "bentoTabSubs", "bentoTabPages", "bentoTabSubApp"];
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
    const peekH = Math.max(900, window.innerHeight || 0, document.documentElement.clientHeight || 0);
    if (vp) {
      window.__haronActivelySwiping = true;
      vp.classList.add("is-swiping");
      vp.style.minHeight = peekH + "px";
    }
    const tr0 = ensureTrack();
    if (tr0) tr0.style.transform = `translate3d(${-(3 - liveProgress) * 100}%, 0, 0)`;

    if (!lastPagesRenderAt) renderEmbeddedPagesTab();
    if (typeof window.renderEmbeddedWebSubAppTab === 'function') window.renderEmbeddedWebSubAppTab(false);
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
    if (vp) {
      window.__haronActivelySwiping = false;
      vp.classList.remove("is-swiping");
      vp.style.minHeight = "";
    }

    const t = ensureTrack();
    if (t) t.style.transform = "none";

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
    if (window.HaronWebNav && typeof window.HaronWebNav.unlockScroll === "function") window.HaronWebNav.unlockScroll();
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
    const sl = document.getElementById("subsList");
    if (sl) sl.__haronLastHtml = "";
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
    let startX = 0, startY = 0;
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
      startY = ev.clientY;
      lastDragPos = liveProgress;
    });

    window.addEventListener("pointermove", (ev) => {
      if (!pointerActive || ev.pointerId !== activePointerId) return;
      if (!dragging && Math.abs(ev.clientX - startX) > 26 && Math.abs(ev.clientX - startX) > Math.abs(ev.clientY - startY) * 1.4) {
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
      if (!cancelled) lastDockDragEndAt = performance.now();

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

    let sx = 0, sy = 0, startTime = 0, startScrollY = 0;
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
      startScrollY = window.scrollY || document.documentElement.scrollTop || 0;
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
        const curSY = window.scrollY || document.documentElement.scrollTop || 0;
        if (Math.abs(curSY - startScrollY) > 2) { lockedVert = true; active = false; return; }
        if (Math.abs(dy) > 7 && Math.abs(dy) >= Math.abs(dx)) {
          lockedVert = true;
          active = false;
          return;
        }
        if (Math.abs(dx) > 28 && Math.abs(dx) > Math.abs(dy) * 2.0) {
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

  // === تبويب 2: الصفحات وتسجيل الدخول (مطابق 1:1 لـ buildPagesContentView في الأندرويد) ===
  const DEFAULT_ISP_PRESETS = [
    { id: "jazeera", name: "الجزيرة تيليكوم", host: "sas.jt.iq", url: "https://sas.jt.iq", type: "sas4", logo: "./logos/logo_jazeera.jpg", color: "#3B63DC", badge: "JT" },
    { id: "nbtel", name: "NBtel", host: "reseller.nbtel.iq", url: "https://reseller.nbtel.iq/api.php?action=login", type: "sas4", logo: "./logos/logo_nbtel.jpg", color: "#F26B21", badge: "NB" },
    { id: "alwatani", name: "الوطني من ايرثلنك", host: "admin.ftth.iq", url: "https://admin.ftth.iq", type: "ftth", logo: "./logos/logo_alwatani.jpg", color: "#14B8A6", badge: "الوطني" },
    { id: "earthlink", name: "إيرثلنك", host: "admin.earthlink.iq", url: "https://admin.earthlink.iq", type: "earthlink", logo: "./logos/logo_earthlink.jpg", color: "#0284C7", badge: "EL" },
    { id: "otto", name: "Otto ISP", host: "sas.otto-isp.com", url: "https://sas.otto-isp.com", type: "sas4", logo: "", color: "#7C3AED", badge: "OT" },
    { id: "alkhafaji_ram", name: "الخفاجي (Ram Radius)", host: "al-khafaji.ram-r.com", url: "https://al-khafaji.ram-r.com", type: "ram_radius", logo: "", color: "#0284C7", badge: "KH" },
  ];
  function getActiveIspPresets() {
    if (Array.isArray(window.HARON_DYNAMIC_ISPS) && window.HARON_DYNAMIC_ISPS.length) return window.HARON_DYNAMIC_ISPS;
    return DEFAULT_ISP_PRESETS;
  }

  function matchIspPreset(rawUrl, rawType) {
    const list = getActiveIspPresets();
    const u = String(rawUrl || "").toLowerCase();
    const t = String(rawType || "").toLowerCase();
    const byHost = list.find((p) => p.host && u.includes(String(p.host).toLowerCase()));
    if (byHost) return byHost;
    if (t === "ftth" || u.includes("ftth.iq")) return list.find((p) => p.type === "ftth") || null;
    if (t === "earthlink" || u.includes("earthlink.iq")) return list.find((p) => p.type === "earthlink") || null;
    if (t === "ram_radius" || u.includes("ram-r.com")) return list.find((p) => p.type === "ram_radius") || null;
    return null;
  }

  function buildLogoHtml(preset, sizePx = 44) {
    if (preset && preset.logo) {
      return `<div class="hpage-logo-box" style="width:${sizePx}px;height:${sizePx}px"><img src="${preset.logo}" alt="${preset.name}" loading="lazy"></div>`;
    }
    if (preset && preset.badge) {
      return `<div class="hpage-logo-box" style="width:${sizePx}px;height:${sizePx}px;background:${preset.color || '#0284C7'};color:#fff;font-weight:800;font-size:${Math.round(sizePx * 0.34)}px;border:none">${preset.badge}</div>`;
    }
    return `<div class="hpage-logo-box hpage-logo-fallback" style="width:${sizePx}px;height:${sizePx}px"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"></circle><path d="M3 12h18"></path><path d="M12 3a14 14 0 0 1 0 18"></path><path d="M12 3a14 14 0 0 0 0 18"></path></svg></div>`;
  }

  function renderEmbeddedPagesTab() {
    const host = document.getElementById("bentoPagesHost");
    if (!host) return;
    lastPagesRenderAt = Date.now();
    const curUser = localStorage.getItem("sas4_user") || "—";
    const curType = localStorage.getItem("sas4_portal_type") || "sas4";
    const curUrl = localStorage.getItem("sas4_login_url") || localStorage.getItem("sas4_api_base") || "—";
    const curPreset = matchIspPreset(curUrl, curType);
    const curComp = (curPreset && curPreset.name) || localStorage.getItem("web_company_name") || (curType === "ftth" ? "الوطني FTTH" : curType === "earthlink" ? "إيرثلنك" : curType === "ram_radius" ? "Ram Radius" : "SAS4");
    const cleanHost = String(curUrl).replace(/^https?:\/\//i, "").split("/")[0] || curUrl;
    const curTypeLbl = curType === "ftth" ? "FTTH" : (curType === "earthlink" ? "Earthlink" : (curType === "ram_radius" ? "Ram Radius" : "SAS4"));

    let pages = [];
    try {
      if (typeof window.getSavedPages === "function") {
        pages = window.getSavedPages() || [];
      } else {
        const raw = localStorage.getItem("sas4_saved_pages") || localStorage.getItem("sas4_saved_pages_v1") || "[]";
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) pages = parsed;
      }
    } catch (_) {}

    const activeFilter = window.__haronPagesFilter || "all";
    const activeSearch = (window.__haronPagesQuery || "").trim().toLowerCase();
    const composerOpen = window.__haronPagesComposerOpen === true || pages.length === 0;

    const esc = (s) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    const ICO_EYE = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>';
    const ICO_HIST = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line></svg>';
    const ICO_GIFT = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 12 20 22 4 22 4 12"></polyline><rect x="2" y="7" width="20" height="5"></rect><line x1="12" y1="22" x2="12" y2="7"></line><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"></path><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"></path></svg>';
    const ICO_CHAT = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path></svg>';
    const ICO_OUT = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><polyline points="16 17 21 12 16 7"></polyline><line x1="21" y1="12" x2="9" y2="12"></line></svg>';

    const normType = (p) => {
      const pUrl = String(p.loginUrl || p.apiBase || "");
      return p.portalType || p.type || (pUrl.includes("ftth.iq") ? "ftth" : pUrl.includes("earthlink.iq") ? "earthlink" : (pUrl.includes("ram-r.com") ? "ram_radius" : "sas4"));
    };

    const counts = { all: pages.length, sas4: 0, ftth: 0, earthlink: 0, ram_radius: 0 };
    pages.forEach((p) => {
      const t = normType(p);
      if (counts[t] !== undefined) counts[t]++;
    });

    const filteredPages = pages.map((p, idx) => ({ p, idx })).filter(({ p }) => {
      const t = normType(p);
      if (activeFilter !== "all" && t !== activeFilter) return false;
      if (!activeSearch) return true;
      const pUrl = String(p.loginUrl || p.apiBase || "").toLowerCase();
      const pUser = String(p.username || p.user || p.name || "").toLowerCase();
      const pr = matchIspPreset(pUrl, t);
      const pName = String((pr && pr.name) || "").toLowerCase();
      return pUrl.includes(activeSearch) || pUser.includes(activeSearch) || pName.includes(activeSearch);
    });

    const ispRailHtml = getActiveIspPresets().map((pr) => `
      <button type="button" class="m3-isp-rail-chip" onclick="window.__haronPagesOpenForPreset('${pr.id}')">
        ${buildLogoHtml(pr, 32)}
        <span>
          <b>${esc(pr.name)}</b>
          <small>${pr.type === "ftth" ? "FTTH" : pr.type === "earthlink" ? "Earthlink" : (pr.type === "ram_radius" ? "Ram Radius" : "SAS4")}</small>
        </span>
      </button>
    `).join("") + `<button type="button" class="m3-isp-rail-chip m3-isp-rail-custom" onclick="window.__haronPagesOpenCustom()"><b>+ رابط مخصص</b></button>`;

    const filterDefs = [
      ["all", "الكل"],
      ["sas4", "SAS4"],
      ["ftth", "الوطني FTTH"],
      ["earthlink", "إيرثلنك"]
    ];
    const filtersHtml = pages.length >= 2 ? `<div class="m3-pages-filters">${filterDefs.map(([k, lbl]) => `
      <button type="button" class="m3-pg-fchip${activeFilter === k ? " on" : ""}" onclick="window.__haronPagesSetFilter('${k}')">${lbl}${counts[k] ? ` (${counts[k]})` : ""}</button>
    `).join("")}</div>` : "";

    const searchHtml = pages.length >= 3 ? `
      <div class="m3-pg-search-wrap">
        <input id="hpageSearchInp" type="search" value="${esc(window.__haronPagesQuery || "")}" placeholder="ابحث باسم الشركة، اليوزر، أو الرابط..." oninput="window.__haronPagesSetQuery(this.value)">
      </div>` : "";

    const savedHtml = filteredPages.length
      ? `<div class="m3-ws-group">${filteredPages.map(({ p, idx }) => {
          const pUser = p.username || p.user || p.name || "صفحة";
          const pUrl = p.loginUrl || p.apiBase || "";
          const pType = normType(p);
          const pHost = String(pUrl).replace(/^https?:\/\//i, "").split("/")[0] || pUrl;
          const pr = matchIspPreset(pUrl, pType);
          const isCur = String(pUser).toLowerCase() === curUser.toLowerCase() && pType === curType;
          const badgeTxt = pType === "ftth" ? "FTTH" : (pType === "earthlink" ? "Earthlink" : (pType === "ram_radius" ? "Ram Radius" : "SAS4"));
          const compTitle = (pr && pr.name) || pHost;
          return `<div class="m3-ws-row${isCur ? " is-current" : ""}" onclick="window.__haronPagesSwitch(${idx})">
            ${buildLogoHtml(pr, 44)}
            <div class="m3-ws-info">
              <div class="m3-ws-top">
                <b>${esc(compTitle)}</b>
                <span class="m3-ws-badge ${pType}">${badgeTxt}</span>
              </div>
              <div class="m3-ws-user" dir="ltr">${esc(pUser)}</div>
              <div class="m3-ws-host" dir="ltr">${esc(pHost)}</div>
            </div>
            <div class="m3-ws-acts" onclick="event.stopPropagation()">
              <button type="button" class="m3-ws-go${isCur ? " active" : ""}" onclick="window.__haronPagesSwitch(${idx})">${isCur ? "● متصل" : "دخول"}</button>
              <button type="button" class="m3-ws-del" title="حذف الصفحة" onclick="window.__haronPagesDelete(${idx})">✕</button>
            </div>
          </div>`;
        }).join("")}</div>`
      : `<div class="card m3-pg-empty">${pages.length ? "لا توجد صفحة مطابقة للبحث الحالي." : "اختر شركتك من الشريط أعلاه لتسجيل الدخول وحفظ صفحتك للتبديل السريع."}</div>`;

    const presetsHtml = getActiveIspPresets().map((pr) => {
      const sel = curPreset && curPreset.id === pr.id ? " on" : "";
      return `<button type="button" class="bento-isp-card hpage-isp-tile${sel}" data-pisp="${pr.id}" onclick="window.__haronPagesPickPreset('${pr.id}', this)">
        ${buildLogoHtml(pr, 40)}
        <span class="bento-isp-info">
          <b>${esc(pr.name)}</b>
          <small dir="ltr">${esc(pr.host)}</small>
        </span>
      </button>`;
    }).join("");

    host.innerHTML = `
      <div class="hpages-wrap m3-pages-v2">
        <div id="haronGlobalSearchMount"></div>
        <div id="haronCloudVaultMount"></div>

        <!-- 1. بطاقة البوابة النشطة (Contrast Workspace Hero Banner) -->
        <div class="m3-ws-hero">
          <div class="m3-ws-hero-top">
            <span class="m3-ws-live-chip">● نشطة الآن · ${curTypeLbl}</span>
            <span class="m3-ws-count-chip">${pages.length} صفحة</span>
          </div>
          <div class="m3-ws-hero-mid">
            ${buildLogoHtml(curPreset, 54)}
            <div class="m3-ws-hero-meta">
              <b>${esc(curComp)}</b>
              <div dir="ltr">${esc(curUser)} · ${esc(cleanHost)}</div>
            </div>
          </div>
          <div class="m3-ws-hero-actions">
            <button type="button" class="m3-ws-hero-primary" onclick="window.__haronPagesToggleComposer(true)">+ إضافة صفحة</button>
            <button type="button" class="m3-ws-hero-secondary" onclick="refreshAll()">↻ تحديث الجلسة</button>
          </div>
        </div>

        <!-- 2. شريط الشركات السريع -->
        <div class="hpages-sec-hd">
          <b>إضافة سريعة حسب الشركة</b>
          <span style="font-size:11.5px;color:var(--m-muted)">اضغط للدخول</span>
        </div>
        <div class="m3-isp-rail">${ispRailHtml}</div>

        <!-- 3. مساحات العمل المحفوظة -->
        <div class="hpages-sec-hd">
          <b>مساحات العمل المحفوظة (${pages.length})</b>
          <span style="font-size:11.5px;color:var(--m-muted)">تبديل بلمسة واحدة</span>
        </div>
        ${searchHtml}
        ${filtersHtml}
        ${savedHtml}

        <!-- 4. درج تسجيل الدخول وإضافة صفحة -->
        <div id="hpageComposerCard" class="card hpages-login-card" style="display:${composerOpen ? "block" : "none"}">
          <div class="hpages-sec-hd" style="margin-bottom:10px;padding:0">
            <b>إضافة صفحة / تسجيل دخول جديد</b>
            ${pages.length ? `<button type="button" class="btn btn-sm btn-ghost" style="width:auto;padding:4px 10px" onclick="window.__haronPagesToggleComposer(false)">إخفاء</button>` : ""}
          </div>

          <div class="bento-isp-grid hpages-isp-grid">
            ${presetsHtml}
          </div>

          <button type="button" class="bento-custom-isp-btn" style="margin-bottom:10px" onclick="window.__haronPagesPickCustom()">+ إدخال رابط بوابة SAS4 مخصص</button>

          <div id="hpageCustomUrlWrap" style="display:none">
            <label>اسم الشركة (اختياري)</label>
            <input id="hpageCompanyInp" type="text" placeholder="مثال: الجزيرة، ساس محلي...">
            <label>رابط الساس أو البوابة (URL أو IP)</label>
            <input id="hpageUrlInp" type="url" dir="ltr" value="${esc(curPreset ? curPreset.url : curUrl)}">
          </div>
          <input id="hpagePortalType" type="hidden" value="${esc(curType)}">

          <div id="hpageFtthTokWrap" style="display:${curType === "ftth" ? "block" : "none"}">
            <label>توكن FTTH (اختياري — فقط عند تفعيل 2FA)</label>
            <input id="hpageFtthTokInp" type="text" dir="ltr" placeholder="Bearer eyJhbGci...">
          </div>

          <label>اسم المستخدم (الوكيل)</label>
          <input id="hpageUserInp" type="text" dir="ltr" autocomplete="username" placeholder="اسم المستخدم">

          <label>كلمة المرور</label>
          <div class="bento-pass-wrap">
            <input id="hpagePassInp" type="password" dir="ltr" autocomplete="current-password" placeholder="••••••••" onkeydown="if(event.key==='Enter')window.__haronPagesDoLogin()">
            <button type="button" class="bento-pass-eye" title="إظهار / إخفاء" onclick="const i=document.getElementById('hpagePassInp');if(i)i.type=i.type==='password'?'text':'password'">${ICO_EYE}</button>
          </div>

          <div id="hpageStatusBox" class="status" style="display:none;margin-bottom:10px"></div>
          <button type="button" class="btn" onclick="window.__haronPagesDoLogin()">تسجيل الدخول وحفظ الصفحة</button>
        </div>

        <!-- 5. إجراءات سريعة -->
        <div class="card m3-pg-quick-card">
          <b style="font-size:13.5px;display:block;margin-bottom:10px;color:var(--m-text)">إجراءات الحساب</b>
          <div class="hpages-actions-grid">
            <button type="button" class="btn btn-sm btn-ghost hset-act-btn" onclick="openHistory()">${ICO_HIST}<span>السجل المالي</span></button>
            <button type="button" class="btn btn-sm btn-ghost hset-act-btn" onclick="openWebReferralModal()">${ICO_GIFT}<span>المكافآت (+30 يوم)</span></button>
            <button type="button" class="btn btn-sm btn-ghost hset-act-btn" onclick="__bentoOpenSupport()">${ICO_CHAT}<span>الدعم الفني</span></button>
            <button type="button" class="btn btn-sm btn-ghost hset-act-btn" style="color:var(--m-red)" onclick="__bentoLogout()">${ICO_OUT}<span>تسجيل الخروج</span></button>
          </div>
        </div>
      </div>`;

    if (window.HaronProSuite && typeof window.HaronProSuite.mountPagesExtras === "function") window.HaronProSuite.mountPagesExtras();

    window.__haronPagesSetFilter = function (f) {
      window.__haronPagesFilter = f;
      renderEmbeddedPagesTab();
    };
    window.__haronPagesSetQuery = function (q) {
      window.__haronPagesQuery = q;
      renderEmbeddedPagesTab();
      const inp = document.getElementById("hpageSearchInp");
      if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    };
    window.__haronPagesToggleComposer = function (open) {
      window.__haronPagesComposerOpen = !!open;
      const card = document.getElementById("hpageComposerCard");
      if (card) {
        card.style.display = open ? "block" : "none";
        if (open) card.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    };
    window.__haronPagesOpenForPreset = function (id) {
      window.__haronPagesToggleComposer(true);
      const btn = host.querySelector(`.hpage-isp-tile[data-pisp="${id}"]`);
      window.__haronPagesPickPreset(id, btn);
    };
    window.__haronPagesOpenCustom = function () {
      window.__haronPagesToggleComposer(true);
      window.__haronPagesPickCustom();
    };

    window.__haronPagesPickPreset = function (id, btnEl) {
      const pr = getActiveIspPresets().find((x) => x.id === id);
      if (!pr) return;
      host.querySelectorAll(".hpage-isp-tile").forEach((b) => b.classList.remove("on"));
      if (btnEl) btnEl.classList.add("on");
      const urlInp = document.getElementById("hpageUrlInp");
      const compInp = document.getElementById("hpageCompanyInp");
      const typeInp = document.getElementById("hpagePortalType");
      const custWrap = document.getElementById("hpageCustomUrlWrap");
      const tokWrap = document.getElementById("hpageFtthTokWrap");
      if (urlInp) urlInp.value = pr.url;
      if (compInp) compInp.value = pr.name;
      if (typeInp) typeInp.value = pr.type;
      if (custWrap) custWrap.style.display = "none";
      if (tokWrap) tokWrap.style.display = pr.type === "ftth" ? "block" : "none";
      document.getElementById("hpageUserInp")?.focus();
    };

    window.__haronPagesPickCustom = function () {
      host.querySelectorAll(".hpage-isp-tile").forEach((b) => b.classList.remove("on"));
      const custWrap = document.getElementById("hpageCustomUrlWrap");
      const typeInp = document.getElementById("hpagePortalType");
      const tokWrap = document.getElementById("hpageFtthTokWrap");
      if (custWrap) custWrap.style.display = "block";
      if (typeInp) typeInp.value = "sas4";
      if (tokWrap) tokWrap.style.display = "none";
      document.getElementById("hpageUrlInp")?.focus();
    };

    window.__haronPagesDoLogin = function () {
      const u = (document.getElementById("hpageUserInp")?.value || "").trim();
      const p = document.getElementById("hpagePassInp")?.value || "";
      const url = (document.getElementById("hpageUrlInp")?.value || "").trim();
      const comp = (document.getElementById("hpageCompanyInp")?.value || "").trim();
      const ptype = (document.getElementById("hpagePortalType")?.value || "sas4").trim();
      const ftok = (document.getElementById("hpageFtthTokInp")?.value || "").trim();
      const st = document.getElementById("hpageStatusBox");
      if (!u || !url) {
        if (st) { st.style.display = "block"; st.style.color = "var(--m-amber)"; st.textContent = "أدخل رابط البوابة واسم المستخدم أولاً."; }
        return;
      }
      if (st) { st.style.display = "block"; st.style.color = "var(--m-sky)"; st.textContent = "جاري الاتصال وتسجيل الدخول..."; }
      const loginUrlEl = document.getElementById("loginUrl");
      const userEl = document.getElementById("username");
      const passEl = document.getElementById("password");
      const compEl = document.getElementById("customCompanyName");
      const tokEl = document.getElementById("ftthManualToken");
      if (loginUrlEl) loginUrlEl.value = url;
      if (userEl) userEl.value = u;
      if (passEl) passEl.value = p;
      if (compEl && comp) compEl.value = comp;
      if (tokEl) tokEl.value = ftok;
      if (comp) localStorage.setItem("web_company_name", comp);
      localStorage.setItem("sas4_portal_type", ptype);
      if (typeof selectPortalPreset === "function") {
        try { selectPortalPreset(ptype); } catch (_) {}
      }
      if (typeof window.doLogin === "function") {
        Promise.resolve(window.doLogin(false)).then(() => {
          window.__haronPagesComposerOpen = false;
          setTimeout(() => {
            renderEmbeddedPagesTab();
            if (typeof window.switchWebTab === "function") window.switchWebTab(0);
          }, 500);
        });
      }
    };

    window.__haronPagesSwitch = async function (idx) {
      const p = pages[idx];
      if (!p) return;
      const targetUrl = p.loginUrl || p.apiBase || "";
      const targetUser = p.username || p.user || "";
      const targetPass = p.password || p.pass || "";
      const targetType = p.portalType || p.type || (window.HaronPortalIsolation ? window.HaronPortalIsolation.detectMode(targetUrl) : "sas4");

      localStorage.setItem("sas4_portal_type", targetType);
      if (window.HaronPortalIsolation) {
        window.HaronPortalIsolation.reset(targetType);
        window.HaronPortalIsolation.sync(targetType);
      }
      if (typeof window.switchToSavedPage === "function" && p.id) {
        await window.switchToSavedPage(p.id);
      } else {
        const loginUrlEl = document.getElementById("loginUrl");
        const userEl = document.getElementById("username");
        const passEl = document.getElementById("password");
        if (loginUrlEl) loginUrlEl.value = targetUrl;
        if (userEl) userEl.value = targetUser;
        if (passEl) passEl.value = targetPass;
        if (typeof window.doLogin === "function") await window.doLogin(false);
      }
      if (window.HaronPortalIsolation) window.HaronPortalIsolation.sync();
      renderEmbeddedPagesTab();
      renderHomePortalSwitcher();
      if (typeof window.switchWebTab === "function") window.switchWebTab(0);
    };

    window.__haronPagesDelete = function (idx) {
      const p = pages[idx];
      if (!p) return;
      if (typeof window.removeSavedPage === "function" && p.id) {
        window.removeSavedPage(p.id);
      } else {
        pages.splice(idx, 1);
        localStorage.setItem("sas4_saved_pages", JSON.stringify(pages));
      }
      renderEmbeddedPagesTab();
    };
  }
  window.renderEmbeddedPagesTab = renderEmbeddedPagesTab;

  // === HARON_HOME_PORTAL_SWITCHER_START ===
  function readSavedPagesSafe() {
    let list = [];
    try {
      if (typeof window.getSavedPages === "function") {
        list = window.getSavedPages() || [];
      } else {
        const raw = localStorage.getItem("sas4_saved_pages") || localStorage.getItem("sas4_saved_pages_v1") || "[]";
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) list = parsed;
      }
    } catch (_) {}
    const curUser = (localStorage.getItem("sas4_user") || "").trim();
    const curUrl = (localStorage.getItem("sas4_login_url") || localStorage.getItem("sas4_api_base") || "").trim();
    const curType = (localStorage.getItem("sas4_portal_type") || "sas4").trim();
    if (curUser && curUrl && !list.length) {
      list = [{ loginUrl: curUrl, username: curUser, portalType: curType }];
    }
    return list;
  }

  function renderHomePortalSwitcher() {
    const strip = document.getElementById("bentoHomePortalStrip");
    if (!strip) return;
    const pages = readSavedPagesSafe();
    if (!pages.length) {
      strip.style.display = "none";
      strip.innerHTML = "";
      return;
    }

    const curUser = (localStorage.getItem("sas4_user") || "").trim().toLowerCase();
    const curType = (localStorage.getItem("sas4_portal_type") || "sas4").trim().toLowerCase();
    const curUrl = (localStorage.getItem("sas4_login_url") || localStorage.getItem("sas4_api_base") || "").trim().toLowerCase();
    const esc = (s) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

    const metaList = pages.map((p) => {
      const pUrl = String(p.loginUrl || p.apiBase || "");
      const pType = String(p.portalType || p.type || (pUrl.includes("ftth.iq") ? "ftth" : pUrl.includes("earthlink.iq") ? "earthlink" : (pUrl.includes("ram-r.com") ? "ram_radius" : "sas4"))).toLowerCase();
      const pr = matchIspPreset(pUrl, pType);
      const pHost = pUrl.replace(/^https?:\/\//i, "").split("/")[0] || pUrl;
      const compName = (pr && pr.name) || (pType === "ftth" ? "الوطني FTTH" : pType === "earthlink" ? "إيرثلنك" : pHost || "SAS4");
      const badge = (pr && pr.badge) || (pType === "ftth" ? "و" : pType === "earthlink" ? "EL" : compName.slice(0, 2).toUpperCase());
      const pUser = String(p.username || p.user || p.name || "");
      const isCur = pUser.toLowerCase() === curUser && (pType === curType || (pHost && curUrl.includes(pHost.toLowerCase())));
      return { p, pUrl, pType, compName, badge, pUser, isCur };
    });

    const freq = {};
    metaList.forEach((m) => {
      const k = m.compName.toLowerCase();
      freq[k] = (freq[k] || 0) + 1;
    });

    const mpState = (window.HaronMultiPortal && window.HaronMultiPortal.getState) ? window.HaronMultiPortal.getState() : { enabled: false, pageIds: [] };
    const multiOn = !!(mpState.enabled && pages.length >= 2);
    const selSet = new Set(multiOn ? (mpState.pageIds || []).map((x) => String(x || "").toLowerCase()) : []);
    const allChipHtml = `
      <button type="button" class="m3-hp-chip${multiOn ? " active" : ""}" onclick="window.HaronMultiPortal && window.HaronMultiPortal.openMultiPickerModal()">
        ${multiOn ? '<span class="m3-hp-dot"></span>' : '<span class="m3-hp-mono sas4">⊞</span>'}
        <span class="m3-hp-txt"><b>${multiOn ? `عرض الكل · ${selSet.size}` : "عرض الكل"}</b></span>
      </button>`;

    strip.style.display = "flex";
    strip.innerHTML = allChipHtml + metaList.map((m, idx) => {
      const pid = String(m.p.id || (window.HaronMultiPortal ? window.HaronMultiPortal.pageIdOf(m.pUrl, m.pUser) : "")).toLowerCase();
      const inMulti = multiOn && selSet.has(pid);
      const isSingleActive = !multiOn && m.isCur;
      return `
      <button type="button" class="m3-hp-chip${isSingleActive ? " active" : ""}${inMulti ? " in-multi" : ""}" onclick="window.__haronHomeSwitchPage(${idx}, this)">
        ${isSingleActive ? '<span class="m3-hp-dot"></span>' : `<span class="m3-hp-mono ${esc(m.pType)}">${esc(m.badge.slice(0, 2))}</span>`}
        <span class="m3-hp-txt">
          <b>${inMulti ? "✓ " : ""}${esc(m.compName)}</b>
          ${freq[m.compName.toLowerCase()] > 1 ? `<small dir="ltr">${esc(m.pUser)}</small>` : ""}
        </span>
      </button>`;
    }).join("") + `<button type="button" class="m3-hp-add" title="إضافة شركة جديدة" onclick="window.__haronHomeAddPage()">+</button>`;
  }
  window.__haronResolveCompanyName = function (url, pType) {
    const pr = matchIspPreset(url, pType);
    if (pr && pr.name) return pr.name;
    return pType === "ftth" ? "الوطني FTTH" : (pType === "earthlink" ? "إيرثلنك" : (String(url || "").replace(/^https?:\/\//i, "").split("/")[0] || "SAS4"));
  };
  window.renderHomePortalSwitcher = renderHomePortalSwitcher;

  window.__haronHomeSwitchPage = async function (idx, btnEl) {
    const pages = readSavedPagesSafe();
    const p = pages[idx];
    if (!p) return;
    if (window.HaronMultiPortal && window.HaronMultiPortal.getState().enabled) {
      window.HaronMultiPortal.exitMultiMode();
    } else if (btnEl && btnEl.classList.contains("active")) {
      return;
    }
    if (btnEl) {
      const b = btnEl.querySelector("b");
      if (b) b.textContent = "جاري التبديل...";
      btnEl.style.opacity = "0.7";
    }
    const targetUrl = p.loginUrl || p.apiBase || "";
    const targetUser = p.username || p.user || "";
    const targetPass = p.password || p.pass || "";
    const targetType = p.portalType || p.type || (window.HaronPortalIsolation ? window.HaronPortalIsolation.detectMode(targetUrl) : "sas4");

    localStorage.setItem("sas4_portal_type", targetType);
    if (window.HaronPortalIsolation) {
      window.HaronPortalIsolation.reset(targetType);
      window.HaronPortalIsolation.sync(targetType);
    }
    try {
      if (typeof window.switchToSavedPage === "function" && p.id) {
        await window.switchToSavedPage(p.id);
      } else {
        const loginUrlEl = document.getElementById("loginUrl");
        const userEl = document.getElementById("username");
        const passEl = document.getElementById("password");
        if (loginUrlEl) loginUrlEl.value = targetUrl;
        if (userEl) userEl.value = targetUser;
        if (passEl) passEl.value = targetPass;
        if (typeof window.doLogin === "function") await window.doLogin(false);
      }
    } catch (_) {}
    if (window.HaronPortalIsolation) window.HaronPortalIsolation.sync();
    renderHomePortalSwitcher();
    renderEmbeddedPagesTab();
  };

  window.__haronHomeAddPage = function () {
    if (typeof window.haronSwitchTab === "function") window.haronSwitchTab(2);
    else if (typeof window.switchWebTab === "function") window.switchWebTab(2);
    setTimeout(() => {
      if (typeof window.__haronPagesToggleComposer === "function") window.__haronPagesToggleComposer(true);
    }, 140);
  };

  window.addEventListener("DOMContentLoaded", () => {
    setTimeout(renderHomePortalSwitcher, 250);
    setTimeout(renderHomePortalSwitcher, 1500);
    const origSwitch = window.haronSwitchTab;
    if (typeof origSwitch === "function") {
      window.haronSwitchTab = function (tabIdx) {
        const out = origSwitch.apply(this, arguments);
        if (Number(tabIdx) === 0) setTimeout(renderHomePortalSwitcher, 60);
        return out;
      };
    }
  });
  // === HARON_HOME_PORTAL_SWITCHER_END ===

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
      else if (url.includes("ram-r.com") || mode === "ram_radius") hit = "alkhafaji_ram";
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


  window.openWebAiModal = function () {
    const m = document.getElementById("webAiModal");
    if (!m) return;
    if (typeof refreshEmbeddedAiHeader === "function") {
      try { refreshEmbeddedAiHeader(); } catch (_) {}
    }
    m.style.display = "flex";
    if (window.HaronWebNav && typeof window.HaronWebNav.syncScrollLock === "function") {
      window.HaronWebNav.syncScrollLock();
    }
    setTimeout(() => {
      const inp = document.getElementById("bentoAiPromptInp");
      if (inp) inp.focus();
    }, 120);
  };

  window.closeWebAiModal = function () {
    const m = document.getElementById("webAiModal");
    if (m) m.style.display = "none";
    if (window.HaronWebNav && typeof window.HaronWebNav.syncScrollLock === "function") {
      window.HaronWebNav.syncScrollLock();
    }
  };

})();

// === HARON_DOCK_CLICK_GUARD_START ===
(function bindGuaranteedDockClicks() {
  function attach() {
    const nav = document.getElementById("haronBottomNav");
    if (!nav || nav.dataset.haronClickGuard === "1") return;
    nav.dataset.haronClickGuard = "1";
    nav.style.pointerEvents = "auto";

    nav.addEventListener("click", (ev) => {
      const btn = ev.target && ev.target.closest ? ev.target.closest(".haron-nav-item[data-tab]") : null;
      if (!btn) return;
      const idx = Number(btn.getAttribute("data-tab") || "0");
      if (Number.isNaN(idx)) return;
      if (typeof window.haronSwitchTab === "function") {
        window.haronSwitchTab(idx);
      } else if (typeof window.switchWebTab === "function") {
        window.switchWebTab(idx);
      }
      if (idx === 3 && typeof window.renderEmbeddedWebSubAppTab === "function") {
        setTimeout(() => window.renderEmbeddedWebSubAppTab(true), 50);
      }
    }, false);
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", attach, { once: true });
  } else {
    attach();
  }
  setTimeout(attach, 400);
})();
// === HARON_DOCK_CLICK_GUARD_END ===
