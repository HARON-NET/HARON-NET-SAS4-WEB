// HARON NET PRO WEB — Claude-Style Dual-Spring Floating Bottom Nav (60 FPS GPU-Only)
(function () {
  if (window.__haronClaudeNavInit) return;
  window.__haronClaudeNavInit = true;

  const MOBILE_MAX_WIDTH = 1079;
  const LEAD_STIFFNESS = 430;
  const LEAD_DAMPING = 32;
  const TRAIL_STIFFNESS = 175;
  const TRAIL_DAMPING = 24;
  const TIP_STIFFNESS = 320;
  const TIP_DAMPING = 28;
  const QUICK_TIP_MS = 420;
  const HOLD_SCRUB_MS = 135;
  const DRAG_THRESHOLD_PX = 6;
  const MAX_SUBSTEP_SEC = 0.008;

  const reducedMotionQuery =
    typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;

  function prefersReducedMotion() {
    return !!(reducedMotionQuery && reducedMotionQuery.matches);
  }

  function isFloatingDockMode() {
    return window.innerWidth <= MOBILE_MAX_WIDTH;
  }

  function vibrateTick() {
    try {
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        navigator.vibrate(8);
      }
    } catch (_) {}
  }

  function initClaudeNav() {
    const dock = document.getElementById("haronBottomNav");
    if (!dock || dock.__claudeNavBound) return;
    dock.__claudeNavBound = true;
    dock.classList.add("haron-claude-nav-active");

    // Create isolated Claude nav elements (never removing or altering existing IDs)
    let pill = dock.querySelector(".haron-claude-pill");
    if (!pill) {
      pill = document.createElement("div");
      pill.className = "haron-claude-pill";
      pill.setAttribute("aria-hidden", "true");
      dock.insertBefore(pill, dock.firstChild);
    }

    let tooltip = dock.querySelector(".haron-claude-tooltip");
    if (!tooltip) {
      tooltip = document.createElement("div");
      tooltip.className = "haron-claude-tooltip";
      tooltip.setAttribute("role", "status");
      tooltip.setAttribute("aria-live", "polite");
      dock.appendChild(tooltip);
    }

    // Remove any legacy full-screen dim overlay if previously created
    const legacyDim = document.querySelector(".haron-claude-dim");
    if (legacyDim) legacyDim.remove();

    const getButtons = () =>
      Array.from(dock.querySelectorAll(".haron-nav-item[data-tab]"));

    function getLabelForButton(btn) {
      if (!btn) return "";
      const span = btn.querySelector("span:not(.haron-nav-req-badge)");
      const txt = (span ? span.textContent : btn.getAttribute("aria-label") || "").trim();
      return txt;
    }

    // Cached layout metrics (updated ONLY on ResizeObserver / resize / pointerdown, never inside rAF)
    let dockWidth = 0;
    let dockLeft = 0;
    let metrics = []; // Array of { btn, idx, cx, left, right, width, label }
    let minCx = 0;
    let maxCx = 0;
    let defaultPillW = 68;

    function measureMetrics() {
      if (!isFloatingDockMode()) return false;
      const dr = dock.getBoundingClientRect();
      if (!dr.width || dr.width < 40) return false;
      dockWidth = dr.width;
      dockLeft = dr.left;

      const btns = getButtons();
      const next = [];
      let lo = Infinity;
      let hi = -Infinity;

      for (let i = 0; i < btns.length; i++) {
        const btn = btns[i];
        const br = btn.getBoundingClientRect();
        if (!br.width) continue;
        const idx = Number(btn.getAttribute("data-tab") || "0");
        const cx = br.left - dr.left + br.width * 0.5;
        const pw = Math.min(Math.max(54, br.width - 10), 76);
        const half = pw * 0.5;
        const left = Math.max(4, Math.min(dockWidth - 4 - pw, cx - half));
        const right = left + pw;
        if (cx < lo) lo = cx;
        if (cx > hi) hi = cx;
        defaultPillW = pw;
        next.push({
          btn,
          idx,
          cx,
          left,
          right,
          width: pw,
          label: getLabelForButton(btn),
        });
      }

      if (!next.length) return false;
      metrics = next;
      minCx = lo;
      maxCx = hi;
      return true;
    }

    function metricByIdx(idx) {
      for (let i = 0; i < metrics.length; i++) {
        if (metrics[i].idx === idx) return metrics[i];
      }
      return metrics[0] || null;
    }

    function nearestMetric(clientX) {
      if (!metrics.length) return null;
      const localX = clientX - dockLeft;
      let best = metrics[0];
      let bestDist = Infinity;
      for (let i = 0; i < metrics.length; i++) {
        const d = Math.abs(localX - metrics[i].cx);
        if (d < bestDist) {
          bestDist = d;
          best = metrics[i];
        }
      }
      return best;
    }

    function getDomActiveIdx() {
      const activeBtn = dock.querySelector(".haron-nav-item.on");
      return activeBtn ? Number(activeBtn.getAttribute("data-tab") || "0") : 0;
    }

    // Dual-spring state for pill left/right + spring for tooltip center X
    let hasInitialGeom = false;
    let curL = 0, velL = 0, tgtL = 0;
    let curR = 0, velR = 0, tgtR = 0;
    let moveDir = 0; // -1 moving left, +1 moving right

    let curTipX = 0, velTipX = 0, tgtTipX = 0;
    let rafId = 0;
    let lastFrameMs = 0;

    // Interaction state
    let settledIdx = getDomActiveIdx();
    let lastSwitchedIdx = settledIdx;
    let hoveredIdx = settledIdx;
    let activePointerId = null;
    let isScrubbing = false;
    let downX = 0;
    let downBtn = null;
    let holdTimer = 0;
    let quickTipTimer = 0;
    let suppressClickUntil = 0;
    let isInternalSwitch = false;

    function renderFrame() {
      let drawL = curL;
      let drawR = curR;
      if (drawR < drawL + 24) {
        const mid = (drawL + drawR) * 0.5;
        drawL = mid - 12;
        drawR = mid + 12;
      }
      const w = Math.max(24, drawR - drawL);
      pill.style.transform = `translate3d(${drawL.toFixed(2)}px, -50%, 0)`;
      pill.style.width = `${w.toFixed(2)}px`;
      pill.style.opacity = "1";

      const tipHalf = 46;
      const clampedTipX =
        dockWidth > tipHalf * 2
          ? Math.max(tipHalf, Math.min(dockWidth - tipHalf, curTipX))
          : curTipX;
      tooltip.style.setProperty("--haron-tip-x", `${clampedTipX.toFixed(2)}px`);
    }

    function stepSpring(pos, vel, target, stiffness, damping, dt) {
      const accel = -stiffness * (pos - target) - damping * vel;
      const nextVel = vel + accel * dt;
      const nextPos = pos + nextVel * dt;
      return [nextPos, nextVel];
    }

    function tick(now) {
      rafId = 0;
      if (!isFloatingDockMode() || !hasInitialGeom) return;

      const rawDt = lastFrameMs ? Math.min(0.032, Math.max(0.001, (now - lastFrameMs) / 1000)) : 0.016;
      lastFrameMs = now;

      // Determine leading vs trailing springs based on movement direction
      // Moving LEFT (moveDir < 0): left edge = fast (430/32), right edge = soft (175/24)
      // Moving RIGHT (moveDir > 0): right edge = fast (430/32), left edge = soft (175/24)
      let leftK = LEAD_STIFFNESS;
      let leftC = LEAD_DAMPING;
      let rightK = LEAD_STIFFNESS;
      let rightC = LEAD_DAMPING;

      if (moveDir < 0) {
        leftK = LEAD_STIFFNESS;
        leftC = LEAD_DAMPING;
        rightK = TRAIL_STIFFNESS;
        rightC = TRAIL_DAMPING;
      } else if (moveDir > 0) {
        rightK = LEAD_STIFFNESS;
        rightC = LEAD_DAMPING;
        leftK = TRAIL_STIFFNESS;
        leftC = TRAIL_DAMPING;
      }

      let remaining = rawDt;
      while (remaining > 0) {
        const dt = remaining > MAX_SUBSTEP_SEC ? MAX_SUBSTEP_SEC : remaining;
        remaining -= dt;

        [curL, velL] = stepSpring(curL, velL, tgtL, leftK, leftC, dt);
        [curR, velR] = stepSpring(curR, velR, tgtR, rightK, rightC, dt);

        // Tooltip follows current pill center smoothly
        tgtTipX = (curL + curR) * 0.5;
        [curTipX, velTipX] = stepSpring(curTipX, velTipX, tgtTipX, TIP_STIFFNESS, TIP_DAMPING, dt);
      }

      renderFrame();

      const settledL = Math.abs(curL - tgtL) < 0.08 && Math.abs(velL) < 0.08;
      const settledR = Math.abs(curR - tgtR) < 0.08 && Math.abs(velR) < 0.08;
      const settledTip = Math.abs(curTipX - tgtTipX) < 0.12 && Math.abs(velTipX) < 0.12;

      if (settledL && settledR && settledTip) {
        curL = tgtL;
        curR = tgtR;
        velL = 0;
        velR = 0;
        curTipX = (tgtL + tgtR) * 0.5;
        velTipX = 0;
        lastFrameMs = 0;
        renderFrame();
      } else {
        rafId = requestAnimationFrame(tick);
      }
    }

    function ensureAnimating() {
      if (prefersReducedMotion()) {
        curL = tgtL;
        curR = tgtR;
        velL = 0;
        velR = 0;
        curTipX = (tgtL + tgtR) * 0.5;
        velTipX = 0;
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        renderFrame();
        return;
      }
      if (!rafId) {
        lastFrameMs = 0;
        rafId = requestAnimationFrame(tick);
      }
    }

    function setPillTarget(left, right, immediate) {
      const nextCx = (left + right) * 0.5;
      const prevCx = hasInitialGeom ? (curL + curR) * 0.5 : nextCx;
      if (nextCx < prevCx - 0.5) {
        moveDir = -1;
      } else if (nextCx > prevCx + 0.5) {
        moveDir = 1;
      }

      tgtL = left;
      tgtR = right;

      if (immediate || !hasInitialGeom || prefersReducedMotion()) {
        hasInitialGeom = true;
        curL = left;
        curR = right;
        velL = 0;
        velR = 0;
        curTipX = nextCx;
        tgtTipX = nextCx;
        velTipX = 0;
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        renderFrame();
        return;
      }

      ensureAnimating();
    }

    function snapToTab(idx, immediate) {
      if (!isFloatingDockMode()) return;
      if (!metrics.length && !measureMetrics()) return;
      const m = metricByIdx(idx);
      if (!m) return;
      setPillTarget(m.left, m.right, immediate);
    }

    function showTooltip(label, centerX) {
      if (!label || !isFloatingDockMode()) return;
      clearTimeout(quickTipTimer);
      tooltip.textContent = label;
      if (typeof centerX === "number" && !tooltip.classList.contains("is-visible")) {
        curTipX = centerX;
        tgtTipX = centerX;
        velTipX = 0;
        renderFrame();
      }
      tooltip.classList.add("is-visible");
    }

    function hideTooltip() {
      clearTimeout(quickTipTimer);
      tooltip.classList.remove("is-visible");
    }

    function showQuickTooltip(metric) {
      if (!metric || !metric.label) return;
      showTooltip(metric.label, metric.cx);
      clearTimeout(quickTipTimer);
      quickTipTimer = setTimeout(() => {
        if (!isScrubbing) hideTooltip();
      }, QUICK_TIP_MS);
    }

    function setVisualHover(idx) {
      const btns = getButtons();
      for (let i = 0; i < btns.length; i++) {
        const b = btns[i];
        const bIdx = Number(b.getAttribute("data-tab") || "0");
        b.classList.toggle("is-claude-active", bIdx === idx);
      }
    }

    function clearVisualHover() {
      const btns = getButtons();
      for (let i = 0; i < btns.length; i++) {
        btns[i].classList.remove("is-claude-active");
      }
    }

    function switchTabOnce(targetIdx) {
      if (targetIdx === lastSwitchedIdx) return;
      lastSwitchedIdx = targetIdx;
      settledIdx = targetIdx;
      const m = metricByIdx(targetIdx);
      const btn = m ? m.btn : dock.querySelector(`.haron-nav-item[data-tab="${targetIdx}"]`);
      isInternalSwitch = true;
      try {
        if (btn) {
          btn.click();
        } else if (typeof window.switchWebTab === "function") {
          window.switchWebTab(targetIdx);
        }
      } finally {
        isInternalSwitch = false;
      }
    }

    function enterScrubMode(clientX) {
      if (isScrubbing) return;
      isScrubbing = true;
      clearTimeout(holdTimer);
      clearTimeout(quickTipTimer);
      dock.classList.add("is-scrubbing", "haron-nav-scrubbing");

      const m = nearestMetric(clientX);
      if (m) {
        hoveredIdx = m.idx;
        setVisualHover(m.idx);
        showTooltip(m.label, m.cx);
        vibrateTick();
        switchTabOnce(m.idx);
      }
      updateScrubPosition(clientX);
    }

    function updateScrubPosition(clientX) {
      if (!metrics.length) return;
      const localX = Math.max(minCx, Math.min(maxCx, clientX - dockLeft));
      const m = nearestMetric(clientX);
      const pw = m ? m.width : defaultPillW;
      // Follow finger smoothly with subtle magnetic pull toward the hovered icon center
      const targetCx = m ? localX * 0.72 + m.cx * 0.28 : localX;
      const left = Math.max(4, Math.min(dockWidth - 4 - pw, targetCx - pw * 0.5));
      const right = left + pw;
      setPillTarget(left, right, false);

      if (m && m.idx !== hoveredIdx) {
        hoveredIdx = m.idx;
        setVisualHover(m.idx);
        showTooltip(m.label);
        vibrateTick();
        switchTabOnce(m.idx);
      }
    }

    // Pointer Events Scrubbing
    dock.addEventListener("pointerdown", (ev) => {
      if (!isFloatingDockMode()) return;
      if (ev.pointerType === "mouse" && ev.button !== 0) return;

      measureMetrics();
      if (!metrics.length) return;

      settledIdx = getDomActiveIdx();
      lastSwitchedIdx = settledIdx;
      if (!hasInitialGeom) snapToTab(settledIdx, true);

      const m = nearestMetric(ev.clientX);
      if (!m) return;

      activePointerId = ev.pointerId;
      downX = ev.clientX;
      downBtn = m.btn;
      hoveredIdx = m.idx;
      isScrubbing = false;

      try {
        dock.setPointerCapture(ev.pointerId);
      } catch (_) {}

      // Switch immediately on pointerdown if the touched tab differs from current
      if (m.idx !== lastSwitchedIdx) {
        switchTabOnce(m.idx);
        snapToTab(m.idx, false);
        showQuickTooltip(m);
      }

      clearTimeout(holdTimer);
      holdTimer = setTimeout(() => {
        if (activePointerId === ev.pointerId && !isScrubbing) {
          enterScrubMode(downX);
        }
      }, HOLD_SCRUB_MS);
    });

    dock.addEventListener("pointermove", (ev) => {
      if (activePointerId === null || ev.pointerId !== activePointerId) return;
      if (!isFloatingDockMode()) return;

      if (!isScrubbing) {
        if (Math.abs(ev.clientX - downX) > DRAG_THRESHOLD_PX) {
          enterScrubMode(ev.clientX);
        }
        return;
      }

      updateScrubPosition(ev.clientX);
    });

    function finishPointer(ev, cancelled) {
      if (activePointerId === null || ev.pointerId !== activePointerId) return;
      const wasScrubbing = isScrubbing;
      const startBtn = downBtn;
      const finalHovered = hoveredIdx;

      clearTimeout(holdTimer);
      activePointerId = null;
      isScrubbing = false;
      downBtn = null;
      dock.classList.remove("is-scrubbing", "haron-nav-scrubbing");
      clearVisualHover();

      try {
        if (dock.hasPointerCapture && dock.hasPointerCapture(ev.pointerId)) {
          dock.releasePointerCapture(ev.pointerId);
        }
      } catch (_) {}

      if (cancelled) {
        hideTooltip();
        snapToTab(lastSwitchedIdx, false);
        return;
      }

      if (wasScrubbing) {
        hideTooltip();
        const targetIdx = finalHovered;
        snapToTab(targetIdx, false);
        suppressClickUntil = performance.now() + 320;
        switchTabOnce(targetIdx);
      } else {
        const m = startBtn
          ? metricByIdx(Number(startBtn.getAttribute("data-tab") || "0"))
          : nearestMetric(ev.clientX);
        const targetIdx = m ? m.idx : settledIdx;
        snapToTab(targetIdx, false);
        if (m) showQuickTooltip(m);
        suppressClickUntil = performance.now() + 320;
        switchTabOnce(targetIdx);
      }
    }

    dock.addEventListener("pointerup", (ev) => finishPointer(ev, false));
    dock.addEventListener("pointercancel", (ev) => finishPointer(ev, true));

    // Guard against duplicate browser-synthesized click after pointerup, while preserving programmatic/keyboard clicks
    dock.addEventListener(
      "click",
      (ev) => {
        if (isInternalSwitch) return;
        if (!isFloatingDockMode()) return;
        if (performance.now() < suppressClickUntil) {
          ev.preventDefault();
          ev.stopPropagation();
          return;
        }
        const btn = ev.target && ev.target.closest ? ev.target.closest(".haron-nav-item[data-tab]") : null;
        if (!btn) return;
        const idx = Number(btn.getAttribute("data-tab") || "0");
        settledIdx = idx;
        lastSwitchedIdx = idx;
        measureMetrics();
        const m = metricByIdx(idx);
        snapToTab(idx, false);
        if (m) showQuickTooltip(m);
      },
      true
    );

    // Sync pill when tab changes externally (e.g., switchWebTab from code or filter chip)
    function syncFromDom(immediate) {
      if (isScrubbing || isInternalSwitch || !isFloatingDockMode()) return;
      const idx = getDomActiveIdx();
      settledIdx = idx;
      lastSwitchedIdx = idx;
      if (measureMetrics()) {
        snapToTab(idx, !!immediate);
      }
    }

    const classObserver = new MutationObserver(() => {
      if (isScrubbing || isInternalSwitch) return;
      const idx = getDomActiveIdx();
      if (idx !== settledIdx || !hasInitialGeom) {
        settledIdx = idx;
        lastSwitchedIdx = idx;
        if (!metrics.length) measureMetrics();
        snapToTab(idx, !hasInitialGeom);
      }
    });
    getButtons().forEach((btn) =>
      classObserver.observe(btn, { attributes: true, attributeFilter: ["class"] })
    );

    // Watch #haronBottomNav and #appView visibility/size changes
    if (typeof ResizeObserver === "function") {
      const ro = new ResizeObserver(() => {
        if (!isFloatingDockMode()) {
          dock.classList.remove("is-scrubbing", "haron-nav-scrubbing");
          hideTooltip();
          return;
        }
        if (measureMetrics() && !isScrubbing) {
          snapToTab(getDomActiveIdx(), true);
        }
      });
      ro.observe(dock);
    }

    window.addEventListener(
      "resize",
      () => {
        if (!isFloatingDockMode()) {
          dock.classList.remove("is-scrubbing", "haron-nav-scrubbing");
          hideTooltip();
          return;
        }
        if (measureMetrics() && !isScrubbing) {
          snapToTab(getDomActiveIdx(), true);
        }
      },
      { passive: true }
    );

    const appView = document.getElementById("appView");
    if (appView) {
      new MutationObserver(() => {
        requestAnimationFrame(() => syncFromDom(true));
      }).observe(appView, { attributes: true, attributeFilter: ["style", "class"] });
    }

    // Initial sync
    requestAnimationFrame(() => syncFromDom(true));
    setTimeout(() => syncFromDom(true), 120);
    setTimeout(() => syncFromDom(true), 450);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initClaudeNav, { once: true });
  } else {
    initClaudeNav();
  }
  setTimeout(initClaudeNav, 250);
})();
