// HARON NET PRO WEB — Liquid Glass Water Droplet Navigation Indicator (60 FPS, GPU-only)
// Non-destructive visual layer: injects .haron-water-drop inside #haronBottomNav behind icons.
// Zero navigation logic, onclick, or DOM ID modifications.
(function () {
  "use strict";
  if (window.__haronLiquidNavInit) return;
  window.__haronLiquidNavInit = true;

  const DOCK_SELECTOR = "#haronBottomNav";
  const ITEM_SELECTOR = ".haron-nav-item[data-tab]";
  const ACTIVE_CLASS = "on";
  const DROP_CLASS = "haron-water-drop";
  const DESKTOP_BREAKPOINT = 1080;

  const reducedMotionQuery =
    typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;

  function prefersReducedMotion() {
    return !!(reducedMotionQuery && reducedMotionQuery.matches);
  }

  function isFloatingDockMode() {
    return window.innerWidth < DESKTOP_BREAKPOINT;
  }

  function initLiquidNav() {
    const dock = document.querySelector(DOCK_SELECTOR);
    if (!dock || dock.__haronLiquidDropBound) return;
    dock.__haronLiquidDropBound = true;

    let drop = dock.querySelector("." + DROP_CLASS);
    if (!drop) {
      drop = document.createElement("div");
      drop.className = DROP_CLASS;
      drop.setAttribute("aria-hidden", "true");
      dock.insertBefore(drop, dock.firstChild);
    }

    const getButtons = () => Array.from(dock.querySelectorAll(ITEM_SELECTOR));
    const getActiveButton = () =>
      dock.querySelector(ITEM_SELECTOR + "." + ACTIVE_CLASS) || getButtons()[0] || null;

    let hasPlaced = false;
    let currentX = 0;
    let currentY = 0;
    let currentW = 0;
    let currentH = 0;
    let lastActiveBtn = null;
    let glideTimer = 0;
    let rippleTimer = 0;
    let settleRaf = 0;
    let isPressed = false;

    function clearMotionTimers() {
      if (glideTimer) {
        clearTimeout(glideTimer);
        glideTimer = 0;
      }
      if (settleRaf) {
        cancelAnimationFrame(settleRaf);
        settleRaf = 0;
      }
    }

    function triggerRipple() {
      if (prefersReducedMotion()) return;
      if (rippleTimer) {
        clearTimeout(rippleTimer);
        rippleTimer = 0;
      }
      drop.classList.remove("is-ripple");
      // Force single-frame restart of CSS ::after ripple animation
      void drop.offsetWidth;
      drop.classList.add("is-ripple");
      rippleTimer = setTimeout(() => {
        drop.classList.remove("is-ripple");
        rippleTimer = 0;
      }, 460);
    }

    function measureButton(btn) {
      if (!btn || !isFloatingDockMode()) return null;
      const dr = dock.getBoundingClientRect();
      const br = btn.getBoundingClientRect();
      if (dr.width < 10 || dr.height < 10 || br.width < 10 || br.height < 10) {
        return null;
      }
      const isCompact = window.innerWidth <= 900;
      const padX = isCompact ? 8 : 10;
      const maxW = isCompact ? 76 : 112;
      const minW = isCompact ? 54 : 68;
      const innerH = dock.clientHeight || dr.height;
      const w = Math.min(maxW, Math.max(minW, br.width - padX));
      const h = Math.min(isCompact ? 46 : 52, Math.max(38, innerH - 12));
      // Physical left delta via getBoundingClientRect() minus border offset is 100% RTL-safe & pixel-exact
      const x = (br.left - dr.left - (dock.clientLeft || 0)) + (br.width - w) * 0.5;
      const y = (innerH - h) * 0.5;
      return { x, y, w, h };
    }

    function applyGeometry(x, y, w, h, sx, sy) {
      if (Math.abs(w - currentW) > 0.25) {
        drop.style.width = w.toFixed(2) + "px";
        currentW = w;
      }
      if (Math.abs(h - currentH) > 0.25) {
        drop.style.height = h.toFixed(2) + "px";
        currentH = h;
      }
      drop.style.transform =
        `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scaleX(${sx}) scaleY(${sy})`;
    }

    function snapToButton(btn) {
      const m = measureButton(btn);
      if (!m) {
        drop.classList.remove("is-ready");
        return;
      }
      clearMotionTimers();
      drop.classList.remove("is-gliding", "is-settling", "is-pressed");
      drop.classList.add("is-instant");
      currentX = m.x;
      currentY = m.y;
      lastActiveBtn = btn;
      applyGeometry(m.x, m.y, m.w, m.h, 1, 1);
      if (!hasPlaced) {
        hasPlaced = true;
        drop.classList.add("is-ready");
      }
      // Remove instant guard on next frame so future moves animate smoothly
      settleRaf = requestAnimationFrame(() => {
        settleRaf = 0;
        drop.classList.remove("is-instant");
      });
    }

    function moveToButton(btn, animate) {
      const m = measureButton(btn);
      if (!m) {
        drop.classList.remove("is-ready");
        return;
      }

      if (!hasPlaced || !animate || prefersReducedMotion()) {
        snapToButton(btn);
        return;
      }

      const dx = m.x - currentX;
      const movedFar = Math.abs(dx) > 2;

      if (!movedFar) {
        currentX = m.x;
        currentY = m.y;
        lastActiveBtn = btn;
        drop.classList.remove("is-gliding", "is-instant");
        drop.classList.add("is-settling");
        applyGeometry(m.x, m.y, m.w, m.h, 1, 1);
        return;
      }

      clearMotionTimers();
      drop.classList.remove("is-instant", "is-pressed", "is-settling");

      // Phase 1: directional liquid stretch toward destination (scaleX 1.22, scaleY 0.84)
      const midX = currentX + dx * 0.62;
      drop.classList.add("is-gliding");
      applyGeometry(midX, m.y, m.w, m.h, 1.22, 0.84);

      currentX = m.x;
      currentY = m.y;
      lastActiveBtn = btn;

      // Phase 2: soft water-bounce settle (cubic-bezier(0.34, 1.48, 0.64, 1)) + subtle ripple
      glideTimer = setTimeout(() => {
        glideTimer = 0;
        drop.classList.remove("is-gliding");
        drop.classList.add("is-settling");
        applyGeometry(m.x, m.y, m.w, m.h, 1, 1);
        triggerRipple();
      }, 105);
    }

    function syncActive(animate) {
      if (!isFloatingDockMode()) {
        drop.classList.remove("is-ready");
        return;
      }
      const activeBtn = getActiveButton();
      if (!activeBtn) return;
      const changed = activeBtn !== lastActiveBtn;
      moveToButton(activeBtn, animate && changed);
    }

    // Subtle tactile press feedback on pointerdown (GPU transform only)
    function setPressed(pressed) {
      if (isPressed === pressed) return;
      isPressed = pressed;
      if (!hasPlaced || !isFloatingDockMode() || prefersReducedMotion()) return;
      if (glideTimer) return; // Don't fight an active glide
      drop.classList.toggle("is-pressed", pressed);
      if (pressed) {
        drop.classList.remove("is-settling", "is-gliding", "is-instant");
        applyGeometry(currentX, currentY, currentW, currentH, 1.08, 0.91);
      } else {
        drop.classList.add("is-settling");
        applyGeometry(currentX, currentY, currentW, currentH, 1, 1);
      }
    }

    dock.addEventListener(
      "pointerdown",
      (ev) => {
        if (!isFloatingDockMode()) return;
        if (ev.button !== undefined && ev.button !== 0) return;
        const btn = ev.target && ev.target.closest ? ev.target.closest(ITEM_SELECTOR) : null;
        if (!btn) return;
        setPressed(true);
      },
      { passive: true }
    );

    const releasePress = () => {
      if (isPressed) setPressed(false);
    };
    window.addEventListener("pointerup", releasePress, { passive: true });
    window.addEventListener("pointercancel", releasePress, { passive: true });
    dock.addEventListener("pointerleave", releasePress, { passive: true });

    // Observe active class (.on) changes on nav buttons
    const classObserver = new MutationObserver(() => {
      syncActive(true);
    });
    getButtons().forEach((btn) => {
      classObserver.observe(btn, { attributes: true, attributeFilter: ["class"] });
    });

    // Observe dock size / layout / visibility changes via ResizeObserver (100% RTL & responsive)
    if (typeof ResizeObserver === "function") {
      const resizeObserver = new ResizeObserver(() => {
        const activeBtn = getActiveButton();
        if (activeBtn) snapToButton(activeBtn);
      });
      resizeObserver.observe(dock);
    }
    window.addEventListener(
      "resize",
      () => {
        const activeBtn = getActiveButton();
        if (activeBtn) snapToButton(activeBtn);
      },
      { passive: true }
    );

    // Observe #appView and dock style/class visibility transitions (e.g. login -> dashboard)
    const visObserver = new MutationObserver(() => {
      requestAnimationFrame(() => {
        const activeBtn = getActiveButton();
        if (activeBtn) snapToButton(activeBtn);
      });
    });
    visObserver.observe(dock, { attributes: true, attributeFilter: ["style", "class"] });
    const appView = document.getElementById("appView");
    if (appView) {
      visObserver.observe(appView, { attributes: true, attributeFilter: ["style", "class"] });
    }

    // Initial placement attempts (handles immediate load and deferred layout)
    syncActive(false);
    requestAnimationFrame(() => syncActive(false));
    setTimeout(() => syncActive(false), 120);
    setTimeout(() => syncActive(false), 450);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initLiquidNav);
  } else {
    initLiquidNav();
  }
  setTimeout(initLiquidNav, 350);
})();
