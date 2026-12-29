// HARON NET AGENT WEB — Fix Bottom Nav Taps + Fix Subscribers Header Overlap
(function () {
  if (window.__haronWebUiHotfixV1) return;
  window.__haronWebUiHotfixV1 = true;

  function injectStyle() {
    if (document.getElementById("haronWebUiHotfixCss")) return;
    const st = document.createElement("style");
    st.id = "haronWebUiHotfixCss";
    st.textContent = `
      /* 1) ضمان استجابة اللمس الفورية لشريط التنقل السفلي على الهاتف */
      #haronBottomNavPill { pointer-events: none !important; }
      #haronBottomNav .haron-nav-row { position: relative; z-index: 2; }
      #haronBottomNav .haron-nav-item {
        position: relative;
        z-index: 3;
        pointer-events: auto !important;
        cursor: pointer !important;
        touch-action: manipulation !important;
      }
      #haronBottomNav .haron-nav-item * { pointer-events: none; }

      /* 2) إصلاح تداخل الشريط العلوي لصفحة المشتركين (صف للعدد والديون + صف للأزرار) */
      .h-triage-fixed {
        display: flex !important;
        flex-direction: column !important;
        align-items: stretch !important;
        gap: 10px !important;
        padding: 12px !important;
        overflow: hidden !important;
      }
      .h-triage-fixed .m3-subs-triage-meta {
        display: flex !important;
        flex-direction: row !important;
        align-items: center !important;
        justify-content: space-between !important;
        flex-wrap: wrap !important;
        gap: 8px !important;
        width: 100% !important;
        min-width: 0 !important;
      }
      .h-triage-fixed #webSubsMatchedCnt {
        font-size: 14px !important;
        font-weight: 800 !important;
        white-space: nowrap !important;
      }
      .h-triage-fixed #webSubsMatchedDebt {
        background: rgba(245, 158, 11, 0.15) !important;
        border: 1px solid rgba(245, 158, 11, 0.38) !important;
        color: #FBBF24 !important;
        border-radius: 999px !important;
        padding: 3px 10px !important;
        font-size: 11.5px !important;
        font-weight: 800 !important;
        white-space: nowrap !important;
        margin: 0 !important;
      }
      .h-triage-fixed .m3-subs-triage-acts {
        display: flex !important;
        flex-direction: row !important;
        align-items: center !important;
        justify-content: space-between !important;
        flex-wrap: wrap !important;
        gap: 8px !important;
        width: 100% !important;
        min-width: 0 !important;
      }
      .h-triage-fixed .m3-subs-sort-sel {
        flex: 1 1 115px !important;
        min-width: 0 !important;
        min-height: 40px !important;
        height: auto !important;
        padding: 8px 12px !important;
        font-size: 12.5px !important;
      }
      .h-triage-fixed .m3-subs-add-pill {
        flex: 1 1 auto !important;
        min-height: 40px !important;
        height: auto !important;
        padding: 8px 12px !important;
        font-size: 12.5px !important;
        white-space: nowrap !important;
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
      }
    `;
    document.head.appendChild(st);
  }

  function applyTriageClass() {
    const meta = document.querySelector(".m3-subs-triage-meta");
    if (meta && meta.parentElement) {
      meta.parentElement.classList.add("h-triage-fixed");
    }
  }

  function switchTabSafely(idx) {
    if (typeof window.haronSwitchTab === "function") {
      window.haronSwitchTab(idx);
      return true;
    }
    if (typeof window.switchWebTab === "function") {
      window.switchWebTab(idx);
      return true;
    }
    return false;
  }

  function bindBottomNavFix() {
    const nav = document.getElementById("haronBottomNav");
    if (!nav || nav.__haronNavTapFixed) return;
    nav.__haronNavTapFixed = true;

    let startX = 0, startY = 0, downBtn = null;

    nav.addEventListener("pointerdown", (e) => {
      const btn = e.target && e.target.closest ? e.target.closest(".haron-nav-item[data-tab]") : null;
      downBtn = btn;
      startX = e.clientX || 0;
      startY = e.clientY || 0;
    }, true);

    nav.addEventListener("pointerup", (e) => {
      const btn = (e.target && e.target.closest ? e.target.closest(".haron-nav-item[data-tab]") : null) || downBtn;
      downBtn = null;
      if (!btn) return;
      const dx = Math.abs((e.clientX || 0) - startX);
      const dy = Math.abs((e.clientY || 0) - startY);
      if (dx > 14 || dy > 14) return;
      const idx = Number(btn.getAttribute("data-tab") || "0");
      setTimeout(() => {
        const cur = nav.querySelector(".haron-nav-item.on");
        const curIdx = cur ? Number(cur.getAttribute("data-tab") || "-1") : -1;
        if (curIdx !== idx) switchTabSafely(idx);
      }, 45);
    }, true);

    nav.addEventListener("click", (e) => {
      const btn = e.target && e.target.closest ? e.target.closest(".haron-nav-item[data-tab]") : null;
      if (!btn) return;
      const idx = Number(btn.getAttribute("data-tab") || "0");
      setTimeout(() => {
        const cur = nav.querySelector(".haron-nav-item.on");
        const curIdx = cur ? Number(cur.getAttribute("data-tab") || "-1") : -1;
        if (curIdx !== idx) switchTabSafely(idx);
      }, 30);
    }, false);
  }

  function init() {
    injectStyle();
    applyTriageClass();
    bindBottomNavFix();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
  setTimeout(init, 600);
  setTimeout(init, 2000);
})();
