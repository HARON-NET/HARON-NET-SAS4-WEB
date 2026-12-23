// HARON NET PRO WEB — Magnetic Scrubbable Dock + Instant Press Halo + Floating Label Pill
(function () {
  if (window.__haronDockMotionV2) return;
  window.__haronDockMotionV2 = true;

  function isMobileDock() {
    return window.innerWidth <= 900;
  }

  function initDockMotion() {
    const dock = document.getElementById("haronBottomNav");
    const pill = document.getElementById("haronBottomNavPill");
    if (!dock || !pill || dock.__haronMotionBound) return;
    dock.__haronMotionBound = true;

    let halo = document.getElementById("haronDockPressHalo");
    if (!halo) {
      halo = document.createElement("div");
      halo.id = "haronDockPressHalo";
      dock.appendChild(halo);
    }
    let ripple = document.getElementById("haronDockRipple");
    if (!ripple) {
      ripple = document.createElement("div");
      ripple.id = "haronDockRipple";
      dock.appendChild(ripple);
    }
    let scrim = document.getElementById("haronDockScrim");
    if (!scrim) {
      scrim = document.createElement("div");
      scrim.id = "haronDockScrim";
      document.body.appendChild(scrim);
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
      const sp = btn.querySelector("span:not(.haron-nav-req-badge)");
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
          w: r.width,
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

    let tipTimer = null;
    let holdTimer = null;
    let pressingBtn = null;
    let activePointerId = null;
    let downX = 0;
    let isScrubbing = false;
    let hoveredIdx = 0;
    let suppressClickUntil = 0;

    function showTooltipAt(localX, text, autoHideMs = 0) {
      if (!isMobileDock() || !text) return;
      clearTimeout(tipTimer);
      const dw = dock.clientWidth || 320;
      const clampedX = Math.max(46, Math.min(dw - 46, localX));
      tip.textContent = text;
      tip.style.left = clampedX + "px";
      tip.classList.add("show");
      scrim.classList.add("show");
      if (autoHideMs > 0) {
        tipTimer = setTimeout(() => { tip.classList.remove("show"); scrim.classList.remove("show"); }, autoHideMs);
      }
    }

    function hideTooltipSoon(delayMs = 0) {
      clearTimeout(tipTimer);
      if (delayMs <= 0) { tip.classList.remove("show"); scrim.classList.remove("show"); }
      else tipTimer = setTimeout(() => { tip.classList.remove("show"); scrim.classList.remove("show"); }, delayMs);
    }

    function triggerBurstForIdx(idx, briefTip) {
      if (!isMobileDock()) return;
      const list = btnMetrics();
      const hit = list.find((m) => m.idx === idx);
      if (!hit) return;

      ripple.style.left = hit.cx + "px";
      ripple.classList.toggle("ai", idx === 3);
      ripple.classList.remove("burst");
      void ripple.offsetWidth;
      ripple.classList.add("burst");

      hit.btn.classList.remove("is-pop");
      void hit.btn.offsetWidth;
      hit.btn.classList.add("is-pop");
      setTimeout(() => hit.btn.classList.remove("is-pop"), 400);

      if (briefTip && hit.label) {
        showTooltipAt(hit.cx, hit.label, 520);
      }
    }

    function clearPressVisual() {
      clearTimeout(holdTimer);
      if (pressingBtn) {
        pressingBtn.classList.remove("is-pressing");
        pressingBtn = null;
      }
      halo.classList.remove("show");
    }

    // ربط haronSwitchTab لتشغيل حركة الأيقونة وتلاشي الصفحة بسلاسة عند أي تبديل
    if (typeof window.haronSwitchTab === "function" && !window.haronSwitchTab.__dockMotionWrapped) {
      const origSwitch = window.haronSwitchTab;
      const wrapped = function (tabIdx) {
        const res = origSwitch.apply(this, arguments);
        const idx = Math.max(0, Math.min(3, Number(tabIdx || 0)));
        const pane = document.querySelector(".bento-tab-pane.is-active");
        if (pane) {
          pane.classList.remove("haron-fade-in");
          void pane.offsetWidth;
          pane.classList.add("haron-fade-in");
        }
        if (isMobileDock() && !isScrubbing) {
          triggerBurstForIdx(idx, false);
        }
        return res;
      };
      wrapped.__dockMotionWrapped = true;
      window.haronSwitchTab = wrapped;
    }

    dock.addEventListener("pointerdown", (ev) => {
      if (!isMobileDock()) return;
      if (ev.button && ev.button !== 0) return;
      const dr = dock.getBoundingClientRect();
      const localX = ev.clientX - dr.left;
      const list = btnMetrics();
      if (!list.length) return;
      const hit = nearestAtX(localX, list);

      activePointerId = ev.pointerId;
      downX = ev.clientX;
      isScrubbing = false;
      hoveredIdx = hit.idx;

      clearPressVisual();
      pressingBtn = hit.btn;
      pressingBtn.classList.add("is-pressing");
      halo.style.left = hit.cx + "px";
      halo.classList.toggle("ai", hit.idx === 3);
      halo.classList.add("show");

      holdTimer = setTimeout(() => {
        if (pressingBtn && !isScrubbing) {
          showTooltipAt(hit.cx, hit.label, 0);
          window.haronHaptic?.("tick");
        }
      }, 135);
    }, { passive: true, capture: true });

    dock.addEventListener("pointermove", (ev) => {
      if (!isMobileDock() || activePointerId !== ev.pointerId) return;
      const dx = Math.abs(ev.clientX - downX);
      if (!isScrubbing && dx > 7) {
        isScrubbing = true;
        clearPressVisual();
        pill.classList.add("dragging");
        try { dock.setPointerCapture(ev.pointerId); } catch (_) {}
      }
      if (!isScrubbing) return;

      const dr = dock.getBoundingClientRect();
      const localX = Math.max(8, Math.min(dr.width - 8, ev.clientX - dr.left));
      const list = btnMetrics();
      const cRight = list.find((m) => m.idx === 0)?.cx ?? dr.width;
      const cLeft = list.find((m) => m.idx === 3)?.cx ?? 0;
      const span = Math.max(1, cRight - cLeft);
      const tabPos = Math.max(0, Math.min(3, ((cRight - localX) / span) * 3));

      const pct = (3 - tabPos) * 100;
      pill.style.transform = `translate3d(${pct}%, 0, 0) scaleX(1.09)`;
      pill.classList.toggle("ai-mode", tabPos > 2.45);

      const near = nearestAtX(localX, list);
      if (near && near.idx !== hoveredIdx) {
        hoveredIdx = near.idx;
        window.haronHaptic?.("tick");
        getBtns().forEach((b) => b.classList.toggle("on", Number(b.getAttribute("data-tab")) === hoveredIdx));
        triggerBurstForIdx(hoveredIdx, false);
      }
      if (near) showTooltipAt(localX, near.label, 0);
    }, { passive: true });

    function finishPointer(ev, cancelled) {
      if (activePointerId !== ev.pointerId) return;
      activePointerId = null;
      const wasScrub = isScrubbing;
      isScrubbing = false;
      clearPressVisual();

      if (wasScrub) {
        pill.classList.remove("dragging");
        suppressClickUntil = Date.now() + 180;
        const targetIdx = cancelled
          ? Number(dock.querySelector(".haron-nav-item.on")?.getAttribute("data-tab") || "0")
          : hoveredIdx;
        pill.style.transform = `translate3d(${(3 - targetIdx) * 100}%, 0, 0)`;
        if (!cancelled && typeof window.haronSwitchTab === "function") {
          window.haronSwitchTab(targetIdx);
        }
        triggerBurstForIdx(targetIdx, false);
        hideTooltipSoon(0);
        return;
      }

      if (!cancelled) {
        const dr = dock.getBoundingClientRect();
        const hit = nearestAtX(ev.clientX - dr.left, btnMetrics());
        if (hit) {
          window.haronHaptic?.("tap");
          triggerBurstForIdx(hit.idx, false);
        }
      } else {
        hideTooltipSoon(0);
      }
    }

    dock.addEventListener("pointerup", (ev) => finishPointer(ev, false), { passive: true });
    dock.addEventListener("pointercancel", (ev) => finishPointer(ev, true), { passive: true });
    dock.addEventListener("click", (ev) => {
      if (Date.now() < suppressClickUntil) {
        ev.preventDefault();
        ev.stopImmediatePropagation();
      }
    }, true);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => setTimeout(initDockMotion, 80), { once: true });
  } else {
    setTimeout(initDockMotion, 80);
  }
})();
