// HARON NET PRO WEB — Smart Multi-Screen Controller (iPad · Windows · macOS)
(function () {
  if (window.__haronRespBooted) return;
  window.__haronRespBooted = true;
  function detectViewportClass() {
    const w = window.innerWidth || document.documentElement.clientWidth || 390;
    if (w >= 1600) return "wide";
    if (w >= 1080) return "desktop";
    if (w >= 768) return "tablet";
    return "mobile";
  }

  function detectPortalMode() {
    if (typeof window.isEarthlinkMode === "function" && window.isEarthlinkMode()) return "earthlink";
    if (typeof window.isFtthMode === "function" && window.isFtthMode()) return "ftth";
    if (typeof window.isRamRadiusMode === "function" && window.isRamRadiusMode()) return "ram_radius";
    const t = (localStorage.getItem("sas4_portal_type") || "sas4").toLowerCase();
    return (t === "ftth" || t === "earthlink" || t === "ram_radius") ? t : "sas4";
  }

  function syncViewportAndPortal() {
    const vp = detectViewportClass();
    const pm = detectPortalMode();
    document.documentElement.setAttribute("data-viewport", vp);
    document.documentElement.setAttribute("data-portal", pm);

    const appView = document.getElementById("appView");
    const subDet = document.getElementById("subDetailView");
    const appShown = (appView && getComputedStyle(appView).display !== "none") ||
                     (subDet && getComputedStyle(subDet).display !== "none");
    document.body.classList.toggle("haron-desktop-app", Boolean(appShown && (vp === "desktop" || vp === "wide")));

    const subBadge = document.getElementById("haronDeskPortalSub");
    if (subBadge) {
      const label = pm === "ftth" ? "بوابة الوطني FTTH" : (pm === "earthlink" ? "بوابة إيرثلنك" : (pm === "ram_radius" ? "بوابة Ram Radius" : "بوابة SAS4"));
      const vpLbl = vp === "wide" ? "2K/4K" : (vp === "desktop" ? "سطح المكتب" : "تابلت");
      subBadge.textContent = `${label} · ${vpLbl}`;
    }
  }

  // تغليف عناصر الرئيسية داخل حاوية Bento داخلية دون المساس بمنطق السحب في #bentoTabHome
  function mountHomeGridWrapper() {
    const home = document.getElementById("bentoTabHome");
    if (!home || home.querySelector(":scope > .bento-home-grid")) return;
    const grid = document.createElement("div");
    grid.className = "bento-home-grid";
    while (home.firstChild) {
      grid.appendChild(home.firstChild);
    }
    home.appendChild(grid);
  }

  // تعزيز الشريط الجانبي لسطح المكتب داخل #haronBottomNav (مخفي تلقائياً على الهاتف والآيباد)
  function enhanceDesktopSidebar() {
    const nav = document.getElementById("haronBottomNav");
    if (!nav || nav.dataset.deskEnhanced === "1") return;
    nav.dataset.deskEnhanced = "1";

    const brand = document.createElement("div");
    brand.className = "haron-desk-brand";
    brand.innerHTML = `
      <div class="haron-desk-logo" style="padding:0;overflow:hidden;background:transparent"><img src="./haron_sas4_pwa_icon_1024.png" alt="HARON NET PRO" style="width:100%;height:100%;object-fit:cover;display:block"></div>
      <div style="min-width:0">
        <div class="haron-desk-title">HARON NET PRO</div>
        <div id="haronDeskPortalSub" class="haron-desk-sub">بوابة SAS4 · سطح المكتب</div>
      </div>`;
    nav.insertBefore(brand, nav.firstChild);

    // إضافة شارة اختصار لوحة المفاتيح لكل عنصر تنقل
    nav.querySelectorAll(".haron-nav-item[data-tab]").forEach((btn) => {
      const tabIdx = Number(btn.getAttribute("data-tab") || "0");
      if (!btn.querySelector(".haron-nav-kbd")) {
        const kbd = document.createElement("span");
        kbd.className = "haron-nav-kbd";
        kbd.textContent = String(tabIdx + 1);
        btn.appendChild(kbd);
      }
      // ضمان استجابة فورية للنقر بالماوس على سطح المكتب بدون تداخل السحب الأفقي
      btn.addEventListener("click", (e) => {
        if (window.innerWidth >= 1080 && typeof window.switchWebTab === "function") {
          e.stopPropagation();
          window.switchWebTab(tabIdx);
        }
      }, true);
    });

    const foot = document.createElement("div");
    foot.className = "haron-desk-foot";
    foot.innerHTML = `
      <div class="haron-desk-quick">
        <button type="button" class="haron-desk-qbtn" title="تحديث البيانات" onclick="refreshAll()">↻</button>
        <button type="button" class="haron-desk-qbtn" title="تبديل المظهر" onclick="haronToggleQuickTheme()">◐</button>
        <button type="button" class="haron-desk-qbtn" title="الإعدادات" onclick="openSettingsModal()"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg></button>
      </div>
      <div class="haron-desk-hint">بحث سريع: <b dir="ltr">/</b> · التبويبات: <b dir="ltr">Alt+1..4</b></div>`;
    nav.appendChild(foot);
  }

  // زر تبديل عرض بطاقات المشتركين (شبكة تلقائية / قائمة مدمجة) على الآيباد وسطح المكتب
  function injectDensityToggle() {
    const row = document.querySelector("#bentoTabSubs .bento-subs-filter-row");
    if (!row || document.getElementById("haronDensityBtn")) return;
    const saved = localStorage.getItem("haron_subs_view_mode") || "grid";
    document.body.classList.toggle("haron-subs-list", saved === "list");

    const btn = document.createElement("button");
    btn.id = "haronDensityBtn";
    btn.type = "button";
    btn.className = "bento-fchip haron-density-btn";
    btn.style.marginRight = "auto";
    const paint = () => {
      const isList = document.body.classList.contains("haron-subs-list");
      btn.textContent = isList ? "⊞ عرض شبكة" : "☰ عرض قائمة";
    };
    paint();
    btn.onclick = () => {
      const isList = document.body.classList.toggle("haron-subs-list");
      localStorage.setItem("haron_subs_view_mode", isList ? "list" : "grid");
      paint();
    };
    row.appendChild(btn);
  }

  // اختصارات لوحة المفاتيح الاحترافية لـ Windows و macOS
  function bindDesktopShortcuts() {
    if (window.__haronDeskKeysBound) return;
    window.__haronDeskKeysBound = true;

    document.addEventListener("keydown", (e) => {
      const ae = document.activeElement;
      const typing = ae && (ae.tagName === "INPUT" || ae.tagName === "TEXTAREA" || ae.tagName === "SELECT" || ae.isContentEditable);

      if (e.key === "Escape") {
        const modals = Array.from(document.querySelectorAll(".modal-bg")).filter((m) => getComputedStyle(m).display !== "none");
        if (modals.length) {
          const top = modals[modals.length - 1];
          if (top.id === "licenseModal" && typeof window.licAllowClose !== "undefined" && !window.licAllowClose) return;
          if (top.id === "ftthModal" && typeof window.closeFtthSheet === "function") window.closeFtthSheet();
          else top.style.display = "none";
          return;
        }
        const subDet = document.getElementById("subDetailView");
        if (subDet && getComputedStyle(subDet).display !== "none" && typeof window.closeSubDetail === "function") {
          window.closeSubDetail();
        }
        return;
      }

      if (!typing && e.key === "/") {
        const appView = document.getElementById("appView");
        if (appView && getComputedStyle(appView).display !== "none") {
          e.preventDefault();
          if (typeof window.switchWebTab === "function") window.switchWebTab(1);
          setTimeout(() => {
            const sb = document.getElementById("searchBox");
            if (sb) { sb.focus(); sb.select(); }
          }, 80);
        }
        return;
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey && ["1", "2", "3", "4"].includes(e.key)) {
        const appView = document.getElementById("appView");
        if (appView && getComputedStyle(appView).display !== "none" && typeof window.switchWebTab === "function") {
          e.preventDefault();
          window.switchWebTab(Number(e.key) - 1);
        }
      }
    });
  }

  function observeLayoutChanges() {
    const appView = document.getElementById("appView");
    if (appView) {
      new MutationObserver(syncViewportAndPortal).observe(appView, { attributes: true, attributeFilter: ["style", "class"] });
    }
    new MutationObserver(syncViewportAndPortal).observe(document.body, { childList: true, subtree: false });

    ["doLogin", "logout", "loadMetrics", "updateElBrandChrome", "haronSyncHomeToolsCards"].forEach((fn) => {
      if (typeof window[fn] === "function" && !window[fn].__respWrapped) {
        const orig = window[fn];
        const wrapped = function (...args) {
          const out = orig.apply(this, args);
          setTimeout(syncViewportAndPortal, 60);
          return out;
        };
        wrapped.__respWrapped = true;
        window[fn] = wrapped;
      }
    });
  }

  let resizeTimer = null;
  let lastInnerW = window.innerWidth || 0;
  function onViewportResize() {
    const curW = window.innerWidth || 0;
    if (Math.abs(curW - lastInnerW) < 4) return;
    lastInnerW = curW;
    syncViewportAndPortal();
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      syncViewportAndPortal();
    }, 150);
  }

  function boot() {
    mountHomeGridWrapper();
    enhanceDesktopSidebar();
    injectDensityToggle();
    bindDesktopShortcuts();
    observeLayoutChanges();
    syncViewportAndPortal();
  }

  window.addEventListener("resize", onViewportResize);
  window.addEventListener("orientationchange", onViewportResize);
  window.addEventListener("DOMContentLoaded", () => {
    boot();
    setTimeout(syncViewportAndPortal, 600);
  }, { once: true });
  if (document.readyState !== "loading") {
    boot();
  }
})();
