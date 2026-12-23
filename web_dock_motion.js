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
    if (!dock || !pill || dock.__haronMotionV5Bound) return;
    dock.__haronMotionV5Bound = true;

    enhanceDualIcons(dock);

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
    const btnMetrics = () => {
      const dr = dock.getBoundingClientRect();
      return getBtns().map((btn) => {
        const r = btn.getBoundingClientRect();
        return {
          btn,
          idx: Number(btn.getAttribute("data-tab") || "0"),
          cx: (r.left - dr.left) + r.width * 0.5,
          label: labelOfBtn(btn),
        };
      });
    };
    const nearestAtX = (localX, list) => {
      let best = list[0];
      let bestD = Infinity;
      for (const m of list) {
        const d = Math.abs(localX - m.cx);
        if (d < bestD) { bestD = d; best = m; }
      }
      return best;
    };

    let settledIdx = Number(dock.querySelector(".haron-nav-item.on")?.getAttribute("data-tab") || "0");
    let holdTimer = null;
    let pressingBtn = null;
    let activePid = null;
    let isScrubbing = false;
    let downX = 0;
    let hoveredIdx = settledIdx;
    let suppressClickUntil = 0;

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

    function setActiveVisual(idx) {
      getBtns().forEach((b) => b.classList.toggle("on", Number(b.getAttribute("data-tab")) === idx));
    }

    function popIcon(idx) {
      const btn = dock.querySelector(`.haron-nav-item[data-tab="${idx}"]`);
      if (!btn) return;
      btn.classList.remove("is-pop");
      void btn.offsetWidth;
      btn.classList.add("is-pop");
      setTimeout(() => btn.classList.remove("is-pop"), 380);
    }

    function clearPress() {
      clearTimeout(holdTimer);
      if (pressingBtn) {
        pressingBtn.classList.remove("is-pressing");
        pressingBtn = null;
      }
      halo.classList.remove("show");
    }

    function commitTabCrossFade(idx) {
      const target = Math.max(0, Math.min(3, Number(idx || 0)));
      const changed = target !== settledIdx;
      settledIdx = target;
      setActiveVisual(target);
      pill.style.transform = `translate3d(${(3 - target) * 100}%, 0, 0)`;

      if (typeof window.switchWebTab === "function") {
        window.switchWebTab(target, true);
      } else if (typeof window.haronSwitchTab === "function") {
        window.haronSwitchTab(target);
      }
      if (target === 3 && typeof window.renderEmbeddedWebSubAppTab === "function") {
        setTimeout(() => window.renderEmbeddedWebSubAppTab(true), 40);
      }
      if (changed) {
        const pane = document.querySelector(".bento-tab-pane.is-active");
        if (pane) {
          pane.classList.remove("haron-fade-in");
          void pane.offsetWidth;
          pane.classList.add("haron-fade-in");
        }
      }
      popIcon(target);
    }

    if (typeof window.switchWebTab === "function" && !window.switchWebTab.__dockSyncV5) {
      const _orig = window.switchWebTab;
      const wrapped = function (idx, instant) {
        settledIdx = Math.max(0, Math.min(3, Number(idx || 0)));
        return _orig.apply(this, arguments);
      };
      wrapped.__dockSyncV5 = true;
      window.switchWebTab = wrapped;
    }

    dock.addEventListener("pointerdown", (ev) => {
      if (!isMobileDock()) return;
      if (ev.button !== undefined && ev.button !== 0) return;
      ev.stopImmediatePropagation();

      const dr = dock.getBoundingClientRect();
      const localX = ev.clientX - dr.left;
      const list = btnMetrics();
      if (!list.length) return;
      const hit = nearestAtX(localX, list);

      activePid = ev.pointerId;
      downX = ev.clientX;
      isScrubbing = false;
      hoveredIdx = hit.idx;

      clearPress();
      pressingBtn = hit.btn;
      pressingBtn.classList.add("is-pressing");
      halo.style.left = hit.cx + "px";
      halo.classList.add("show");

      holdTimer = setTimeout(() => {
        if (activePid !== null && !isScrubbing) {
          showTooltip(hit.cx, hit.label);
          window.haronHaptic?.("tick");
        }
      }, 155);
    }, true);

    window.addEventListener("pointermove", (ev) => {
      if (!isMobileDock() || activePid === null || ev.pointerId !== activePid) return;
      const dx = Math.abs(ev.clientX - downX);
      if (!isScrubbing && dx > 8) {
        isScrubbing = true;
        clearPress();
        pill.classList.add("dragging");
      }
      if (!isScrubbing) return;
      if (ev.cancelable) ev.preventDefault();
      ev.stopImmediatePropagation();

      const dr = dock.getBoundingClientRect();
      const localX = Math.max(8, Math.min(dr.width - 8, ev.clientX - dr.left));
      const list = btnMetrics();
      const cRight = list.find((m) => m.idx === 0)?.cx ?? dr.width;
      const cLeft = list.find((m) => m.idx === 3)?.cx ?? 0;
      const span = Math.max(1, cRight - cLeft);
      const tabPos = Math.max(0, Math.min(3, ((cRight - localX) / span) * 3));

      pill.style.transform = `translate3d(${(3 - tabPos) * 100}%, 0, 0)`;

      const near = nearestAtX(localX, list);
      if (near && near.idx !== hoveredIdx) {
        hoveredIdx = near.idx;
        window.haronHaptic?.("tick");
        setActiveVisual(hoveredIdx);
        popIcon(hoveredIdx);
      }
      if (near) showTooltip(localX, near.label);
    }, { passive: false, capture: true });

    function finishPointer(ev, cancelled) {
      if (activePid === null || ev.pointerId !== activePid) return;
      activePid = null;
      const wasScrub = isScrubbing;
      isScrubbing = false;
      clearPress();
      hideTooltip();
      pill.classList.remove("dragging");
      suppressClickUntil = Date.now() + 280;

      if (cancelled) {
        setActiveVisual(settledIdx);
        pill.style.transform = `translate3d(${(3 - settledIdx) * 100}%, 0, 0)`;
        return;
      }

      if (wasScrub) {
        window.haronHaptic?.("tap");
        commitTabCrossFade(hoveredIdx);
      } else {
        const dr = dock.getBoundingClientRect();
        const hit = nearestAtX(ev.clientX - dr.left, btnMetrics());
        if (hit) {
          window.haronHaptic?.("tap");
          commitTabCrossFade(hit.idx);
        }
      }
    }

    window.addEventListener("pointerup", (ev) => finishPointer(ev, false), true);
    window.addEventListener("pointercancel", (ev) => finishPointer(ev, true), true);

    dock.addEventListener("click", (ev) => {
      if (isMobileDock() && Date.now() < suppressClickUntil) {
        ev.preventDefault();
        ev.stopImmediatePropagation();
      }
    }, true);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => setTimeout(initDockMotion, 90), { once: true });
  } else {
    setTimeout(initDockMotion, 90);
  }
})();
