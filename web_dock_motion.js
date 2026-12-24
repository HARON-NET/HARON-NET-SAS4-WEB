// HARON NET PRO WEB — Exact Reference Floating Dock Engine v5 (Capture-First, True Cutout Icons, Cross-Fade)
(function () {
  if (window.__haronDockMotionV5) return;
  window.__haronDockMotionV5 = true;

  const FILLED_SVGS = {
    0: `<svg class="haron-ico-fill" viewBox="0 0 24 24" aria-hidden="true">
      <defs><mask id="hDockMaskHome"><rect width="24" height="24" fill="#fff"/><rect x="9.4" y="13.4" width="5.2" height="8.2" rx="1.7" fill="#000"/></mask></defs>
      <path d="M3.4 10.2L12 3l8.6 7.2V19.2a1.8 1.8 0 0 1-1.8 1.8H5.2a1.8 1.8 0 0 1-1.8-1.8V10.2z" fill="currentColor" mask="url(#hDockMaskHome)"/>
    </svg>`,
    1: `<svg class="haron-ico-fill" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="16.4" cy="8.5" r="2.7" fill="currentColor" opacity="0.68"/>
      <path d="M21.2 19.6c0-2.6-1.9-4.5-4.5-4.6-.7 0-1.3.1-1.9.3 1.4 1 2.2 2.5 2.3 4.3h4.1z" fill="currentColor" opacity="0.68"/>
      <circle cx="9.4" cy="7.5" r="3.6" fill="currentColor"/>
      <path d="M2.8 20.2c0-3.7 2.9-6.2 6.6-6.2s6.6 2.5 6.6 6.2a.8.8 0 0 1-.8.8H3.6a.8.8 0 0 1-.8-.8z" fill="currentColor"/>
    </svg>`,
    2: `<svg class="haron-ico-fill" viewBox="0 0 24 24" aria-hidden="true">
      <defs><mask id="hDockMaskGlobe">
        <rect width="24" height="24" fill="#fff"/>
        <line x1="2" y1="12" x2="22" y2="12" stroke="#000" stroke-width="1.7"/>
        <ellipse cx="12" cy="12" rx="3.9" ry="9.4" fill="none" stroke="#000" stroke-width="1.7"/>
        <path d="M4.5 7.6Q12 9.5 19.5 7.6M4.5 16.4Q12 14.5 19.5 16.4" fill="none" stroke="#000" stroke-width="1.5"/>
      </mask></defs>
      <circle cx="12" cy="12" r="9" fill="currentColor" mask="url(#hDockMaskGlobe)"/>
    </svg>`,
    3: `<svg class="haron-ico-fill" viewBox="0 0 24 24" aria-hidden="true">
      <defs><mask id="hDockMaskApp">
        <rect width="24" height="24" fill="#fff"/>
        <line x1="10.2" y1="5.6" x2="13.8" y2="5.6" stroke="#000" stroke-width="1.7" stroke-linecap="round"/>
        <line x1="9.5" y1="18.3" x2="14.5" y2="18.3" stroke="#000" stroke-width="1.8" stroke-linecap="round"/>
      </mask></defs>
      <rect x="6" y="2.3" width="12" height="19.4" rx="3.1" fill="currentColor" mask="url(#hDockMaskApp)"/>
    </svg>`,
  };

  function isMobileDock() {
    return window.innerWidth <= 900;
  }

  function enhanceDualIcons(dock) {
    dock.querySelectorAll(".haron-nav-item[data-tab]").forEach((btn) => {
      if (btn.querySelector(".haron-ico-stack")) return;
      const idx = Number(btn.getAttribute("data-tab") || "0");
      const outSvg = btn.querySelector("svg");
      if (!outSvg) return;
      outSvg.classList.add("haron-ico-out");
      const stack = document.createElement("span");
      stack.className = "haron-ico-stack";
      outSvg.parentNode.insertBefore(stack, outSvg);
      stack.appendChild(outSvg);
      const fillMarkup = FILLED_SVGS[idx];
      if (fillMarkup) stack.insertAdjacentHTML("beforeend", fillMarkup);
    });
  }

  function initDockMotion() {
    const dock = document.getElementById("haronBottomNav");
    const pill = document.getElementById("haronBottomNavPill");
    if (!dock || !pill || dock.__haronMotionV8Exact) return;
    dock.__haronMotionV8Exact = true;
    dock.__haronMotionV5Bound = true;

    enhanceDualIcons(dock);

    let previewOv = document.getElementById("haronDockPreviewOverlay");
    if (!previewOv) {
      previewOv = document.createElement("div");
      previewOv.id = "haronDockPreviewOverlay";
      previewOv.innerHTML = '<div id="haronDockPreviewIcon"></div>';
      document.body.appendChild(previewOv);
    }
    const previewIco = document.getElementById("haronDockPreviewIcon");

    let scrim = document.getElementById("haronDockScrim");
    if (!scrim) {
      scrim = document.createElement("div");
      scrim.id = "haronDockScrim";
      document.body.appendChild(scrim);
    }
    let halo = document.getElementById("haronDockPressHalo");
    if (!halo) {
      halo = document.createElement("div");
      halo.id = "haronDockPressHalo";
      dock.appendChild(halo);
    }
    let tip = document.getElementById("haronDockFloatLabel");
    if (!tip) {
      tip = document.createElement("div");
      tip.id = "haronDockFloatLabel";
      dock.appendChild(tip);
    }

    const getBtns = () => Array.from(dock.querySelectorAll(".haron-nav-item[data-tab]"));
    const labelOfBtn = (btn) => {
      if (!btn) return "";
      const sp = btn.querySelector("span:not(.haron-nav-req-badge):not(.haron-ico-stack)");
      return (sp ? sp.textContent : btn.getAttribute("aria-label") || "").trim();
    };
    const metricOfIdx = (idx) => {
      const btn = dock.querySelector(`.haron-nav-item[data-tab="${idx}"]`);
      if (!btn) return null;
      const dr = dock.getBoundingClientRect();
      const br = btn.getBoundingClientRect();
      if (!dr.width || !br.width) return null;
      const cx = (br.left - dr.left) + br.width * 0.5;
      const pw = Math.min(Math.max(48, br.width - 4), 60);
      return { btn, idx, cx, left: cx - pw * 0.5, right: cx + pw * 0.5 };
    };
    const nearestMetric = (clientX) => {
      const dr = dock.getBoundingClientRect();
      const localX = clientX - dr.left;
      let best = null, bestD = Infinity;
      for (const btn of getBtns()) {
        const br = btn.getBoundingClientRect();
        const cx = (br.left - dr.left) + br.width * 0.5;
        const d = Math.abs(localX - cx);
        if (d < bestD) {
          bestD = d;
          const pw = Math.min(Math.max(48, br.width - 4), 60);
          best = { btn, idx: Number(btn.getAttribute("data-tab") || "0"), cx, left: cx - pw * 0.5, right: cx + pw * 0.5 };
        }
      }
      return best;
    };

    let settledIdx = Number(dock.querySelector(".haron-nav-item.on")?.getAttribute("data-tab") || "0");
    let curL = -1, curR = -1;
    let wormRaf = 0;
    let holdTimer = null;
    let pressingBtn = null;
    let activePid = null;
    let isScrubbing = false;
    let downX = 0;
    let hoveredIdx = settledIdx;
    let previewIdx = -1;
    let suppressClickUntil = 0;

    function applyPillGeom(l, r) {
      curL = l; curR = r;
      pill.style.left = l.toFixed(2) + "px";
      pill.style.width = Math.max(44, r - l).toFixed(2) + "px";
    }

    function cancelWorm() {
      if (wormRaf) { cancelAnimationFrame(wormRaf); wormRaf = 0; }
    }

    // نقل فوري بدون أي انزلاق أفقي (للنقر العادي والتبديل البرمجي)
    function snapPillDirect(idx, withPop = true) {
      if (!isMobileDock()) return;
      cancelWorm();
      const m = metricOfIdx(idx);
      if (!m) return;
      pill.classList.remove("dragging");
      applyPillGeom(m.left, m.right);
      if (withPop) {
        pill.classList.remove("is-pill-pop");
        void pill.offsetWidth;
        pill.classList.add("is-pill-pop");
        setTimeout(() => pill.classList.remove("is-pill-pop"), 200);
      }
    }

    // حركة التمدد المطاطي ثنائي الحافة (اليرقة السائلة) — تعمل أثناء السحب بالإصبع فقط
    function animateWormTo(idx) {
      if (!isMobileDock()) return;
      const m = metricOfIdx(idx);
      if (!m) return;
      if (curL < 0 || curR < 0) {
        applyPillGeom(m.left, m.right);
        return;
      }
      cancelWorm();
      pill.classList.add("dragging");

      const startL = curL, startR = curR;
      const endL = m.left, endR = m.right;
      const movingRight = endR >= startR;
      const t0 = performance.now();
      const leadDur = 125, trailDelay = 55, trailDur = 175;
      const easeOut = (t) => 1 - Math.pow(1 - t, 3);

      function step(now) {
        const dt = now - t0;
        const pLead = easeOut(Math.min(1, dt / leadDur));
        const pTrail = easeOut(Math.min(1, Math.max(0, dt - trailDelay) / trailDur));
        const nl = movingRight ? (startL + (endL - startL) * pTrail) : (startL + (endL - startL) * pLead);
        const nr = movingRight ? (startR + (endR - startR) * pLead) : (startR + (endR - startR) * pTrail);
        applyPillGeom(nl, nr);
        if (dt < trailDelay + trailDur) {
          wormRaf = requestAnimationFrame(step);
        } else {
          wormRaf = 0;
          applyPillGeom(endL, endR);
        }
      }
      wormRaf = requestAnimationFrame(step);
    }

    function showTooltip(localX, text) {
      if (!isMobileDock() || !text) return;
      const dw = dock.clientWidth || 320;
      const clampedX = Math.max(48, Math.min(dw - 48, localX));
      tip.textContent = text;
      tip.style.left = clampedX + "px";
      tip.classList.add("show");
      scrim.classList.add("show");
    }

    function hideTooltip() {
      tip.classList.remove("show");
      scrim.classList.remove("show");
    }

    function updatePreview(idx, show) {
      if (!isMobileDock() || !show) {
        previewIdx = -1;
        previewOv.classList.remove("show");
        if (previewIco) previewIco.classList.remove("vis");
        return;
      }
      previewOv.classList.add("show");
      if (previewIdx !== idx && previewIco) {
        previewIdx = idx;
        previewIco.classList.remove("vis");
        previewIco.innerHTML = FILLED_SVGS[idx] || "";
        const svg = previewIco.querySelector("svg");
        if (svg) svg.classList.remove("haron-ico-fill");
        void previewIco.offsetWidth;
        previewIco.classList.add("vis");
      }
    }

    function setActiveVisual(idx) {
      getBtns().forEach((b) => b.classList.toggle("on", Number(b.getAttribute("data-tab")) === idx));
    }

    function popIcon(idx) {
      const btn = dock.querySelector(`.haron-nav-item[data-tab="${idx}"]`);
      if (!btn) return;
      btn.classList.remove("is-pop");
      void btn.offsetWidth;
      btn.classList.add("is-pop");
      setTimeout(() => btn.classList.remove("is-pop"), 350);
    }

    function clearPress() {
      clearTimeout(holdTimer);
      if (pressingBtn) {
        pressingBtn.classList.remove("is-pressing");
        pressingBtn = null;
      }
      halo.classList.remove("show");
    }

    dock.addEventListener("pointerdown", (ev) => {
      if (!isMobileDock()) return;
      if (ev.button !== undefined && ev.button !== 0) return;
      const m = nearestMetric(ev.clientX);
      if (!m) return;

      const curOn = dock.querySelector(".haron-nav-item.on");
      if (curOn) settledIdx = Number(curOn.getAttribute("data-tab") || "0");
      if (curL < 0) snapPillDirect(settledIdx, false);

      activePid = ev.pointerId;
      downX = ev.clientX;
      isScrubbing = false;
      hoveredIdx = settledIdx;
      pressingBtn = m.btn;
      m.btn.classList.add("is-pressing");

      // هالة الضغط الخفيفة خلف الأيقونة المضغوطة (إذا كانت مختلفة عن النشطة)
      if (m.idx !== settledIdx) {
        halo.style.left = m.cx + "px";
        halo.classList.add("show");
      }

      clearTimeout(holdTimer);
      holdTimer = setTimeout(() => {
        if (activePid !== null && !isScrubbing && pressingBtn === m.btn) {
          isScrubbing = true;
          clearPress();
          hoveredIdx = m.idx;
          setActiveVisual(m.idx);
          showTooltip(m.cx, labelOfBtn(m.btn));
          if (m.idx !== settledIdx) {
            animateWormTo(m.idx);
            updatePreview(m.idx, true);
          }
          if (typeof window.haronHaptic === "function") window.haronHaptic("tick");
        }
      }, 150);
    }, { passive: true });

    window.addEventListener("pointermove", (ev) => {
      if (activePid === null || ev.pointerId !== activePid) return;
      const m = nearestMetric(ev.clientX);
      if (!m) return;
      const dx = Math.abs(ev.clientX - downX);

      if (!isScrubbing && dx > 8) {
        isScrubbing = true;
        clearPress();
        hoveredIdx = m.idx;
        setActiveVisual(m.idx);
        animateWormTo(m.idx);
        popIcon(m.idx);
        showTooltip(m.cx, labelOfBtn(m.btn));
        updatePreview(m.idx, m.idx !== settledIdx);
        if (typeof window.haronHaptic === "function") window.haronHaptic("tick");
      } else if (isScrubbing && m.idx !== hoveredIdx) {
        hoveredIdx = m.idx;
        setActiveVisual(m.idx);
        animateWormTo(m.idx);
        popIcon(m.idx);
        showTooltip(m.cx, labelOfBtn(m.btn));
        updatePreview(m.idx, m.idx !== settledIdx);
        if (typeof window.haronHaptic === "function") window.haronHaptic("tick");
      }
    }, { passive: true });

    function finishPointer(ev, cancelled) {
      if (activePid === null || ev.pointerId !== activePid) return;
      const wasScrub = isScrubbing;
      const m = nearestMetric(ev.clientX);
      const targetIdx = wasScrub
        ? hoveredIdx
        : (pressingBtn ? Number(pressingBtn.getAttribute("data-tab") || "0") : (m ? m.idx : settledIdx));

      activePid = null;
      isScrubbing = false;
      clearPress();
      hideTooltip();
      updatePreview(-1, false);
      pill.classList.remove("dragging");

      if (cancelled) {
        setActiveVisual(settledIdx);
        snapPillDirect(settledIdx, false);
        return;
      }

      suppressClickUntil = performance.now() + 280;
      settledIdx = targetIdx;
      setActiveVisual(targetIdx);
      if (wasScrub) {
        animateWormTo(targetIdx);
      } else {
        snapPillDirect(targetIdx, true);
        popIcon(targetIdx);
      }
      if (typeof window.haronHaptic === "function") window.haronHaptic("nav");
      if (typeof window.switchWebTab === "function") {
        window.switchWebTab(targetIdx, false);
      }
    }

    window.addEventListener("pointerup", (ev) => finishPointer(ev, false), { passive: true });
    window.addEventListener("pointercancel", (ev) => finishPointer(ev, true), { passive: true });

    dock.addEventListener("click", (ev) => {
      if (!isMobileDock()) return;
      if (performance.now() < suppressClickUntil) {
        ev.preventDefault();
        ev.stopPropagation();
        return;
      }
      const btn = ev.target && ev.target.closest ? ev.target.closest(".haron-nav-item[data-tab]") : null;
      if (!btn) return;
      const idx = Number(btn.getAttribute("data-tab") || "0");
      settledIdx = idx;
      snapPillDirect(idx, true);
      popIcon(idx);
    }, true);

    // مزامنة موقع الكبسولة تلقائياً عند التبديل البرمجي أو تغيير حجم الشاشة
    const syncToActive = () => {
      if (isScrubbing || !isMobileDock()) return;
      const onBtn = dock.querySelector(".haron-nav-item.on");
      const idx = onBtn ? Number(onBtn.getAttribute("data-tab") || "0") : settledIdx;
      settledIdx = idx;
      snapPillDirect(idx, false);
    };
    const obs = new MutationObserver(syncToActive);
    getBtns().forEach((b) => obs.observe(b, { attributes: true, attributeFilter: ["class"] }));
    const appView = document.getElementById("appView");
    if (appView) new MutationObserver(() => setTimeout(syncToActive, 40)).observe(appView, { attributes: true, attributeFilter: ["style", "class"] });
    window.addEventListener("resize", syncToActive, { passive: true });
    setTimeout(syncToActive, 80);
    setTimeout(syncToActive, 420);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initDockMotion);
  } else {
    initDockMotion();
  }
  setTimeout(initDockMotion, 320);
})();
