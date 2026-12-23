// HARON NET PRO WEB — Strict Portal Isolation Engine (SAS4 / Earthlink / FTTH)
(function () {
  if (window.__haronPortalIsoBooted) return;
  window.__haronPortalIsoBooted = true;

  function detectModeFromUrl(rawUrl) {
    const u = String(rawUrl || "").trim().toLowerCase();
    if (!u) return null;
    if (u.includes("ftth.iq") || u === "ftth") return "ftth";
    if (u.includes("earthlink.iq") || u === "earthlink") return "earthlink";
    if (u.includes("ram-r.com") || u === "ram_radius") return "ram_radius";
    return "sas4";
  }

  function getActiveMode() {
    const saved = String(localStorage.getItem("sas4_portal_type") || "").toLowerCase();
    if (saved === "ftth" || saved === "earthlink" || saved === "ram_radius" || saved === "sas4") return saved;
    return detectModeFromUrl(localStorage.getItem("sas4_login_url")) || "sas4";
  }

  function resetPortalRuntimeState(nextMode) {
    const mode = nextMode || getActiveMode();
    try {
      if (typeof window.liveTimer !== "undefined" && window.liveTimer) {
        clearInterval(window.liveTimer);
        window.liveTimer = null;
      }
    } catch (_) {}

    // تصفير كل مصفوفات وكاشات الذاكرة الخاصة بالبوابة السابقة
    try { if (Array.isArray(window.allSubs)) window.allSubs.length = 0; } catch (_) {}
    try { if (Array.isArray(window.profilesCache)) window.profilesCache.length = 0; } catch (_) {}
    try { if (window.octetSnaps && typeof window.octetSnaps === "object") window.octetSnaps = {}; } catch (_) {}
    try { if (window.detailCache && typeof window.detailCache === "object") window.detailCache = {}; } catch (_) {}
    try { if (Array.isArray(window.elProfilesCache)) window.elProfilesCache.length = 0; } catch (_) {}

    window.ftthSelectedZone = "";
    window._ftthLastError = "";
    window._ftthMetricsError = "";
    window.haronSelectedFat = "";
    if (typeof window.haronResetSelfDepositCache === "function") window.haronResetSelfDepositCache();
    if (typeof window.currentFilter !== "undefined") window.currentFilter = "all";

    // إغلاق أي نوافذ أو صفحة تفاصيل مفتوحة من البوابة السابقة
    ["detailModal", "renewModal", "ftthModal", "settingsModal", "haronParityModal"].forEach((id) => {
      const m = document.getElementById(id);
      if (m) m.style.display = "none";
    });
    const dv = document.getElementById("subDetailView");
    if (dv) dv.style.display = "none";

    // تفريغ حاويات البوابات الأخرى فوراً لمنع أي بقايا بصرية
    if (mode !== "ftth") {
      ["ftthDashChrome", "ftthZonesMount", "haronFatBarMount"].forEach((id) => {
        const el = document.getElementById(id);
        if (el) { el.innerHTML = ""; el.style.display = "none"; }
      });
    }
    if (mode !== "earthlink") {
      const elc = document.getElementById("elDashChrome");
      if (elc) { elc.innerHTML = ""; elc.style.display = "none"; }
    }

    // تصفير عدادات الرئيسية وقائمة المشتركين لحين وصول بيانات البوابة الجديدة
    ["mBalance", "mTotal", "mOnline", "mOffline", "mActive", "mExpired", "mExpiring"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.textContent = "—";
    });
    const dc = document.getElementById("mDebtCount");
    const dt = document.getElementById("mDebtTotal");
    if (dc) dc.textContent = "0";
    if (dt) dt.textContent = "0 IQD";

    const subsEl = document.getElementById("subsList");
    if (subsEl) {
      subsEl.__haronLastHtml = "";
      subsEl.innerHTML = typeof window.haronSkeletonHtml === "function" ? window.haronSkeletonHtml(4) : "";
    }
    const sb = document.getElementById("searchBox");
    if (sb) sb.value = "";
  }

  function syncPortalChrome(forceMode) {
    const mode = forceMode || getActiveMode();
    if (document.documentElement.getAttribute("data-portal") !== mode) {
      document.documentElement.setAttribute("data-portal", mode);
    }

    // 1) عنوان الشريط العلوي مطابق للأندرويد
    const titleEl = document.querySelector("#appView .brand-title");
    if (titleEl) {
      titleEl.textContent =
        mode === "ftth" ? "HARON NET · FTTH" :
        mode === "earthlink" ? "HARON NET · EARTHLINK" :
        mode === "ram_radius" ? "HARON NET · RAM RADIUS" :
        "HARON NET · SAS4";
    }

    // 2) عزل بطاقات الأدوات واللوحات في الرئيسية
    const sasCard = document.getElementById("bentoSas4ToolsCard");
    const elCard = document.getElementById("bentoEarthlinkToolsCard");
    const ftthCh = document.getElementById("ftthDashChrome");
    const elCh = document.getElementById("elDashChrome");
    const zMount = document.getElementById("ftthZonesMount");
    const fatMount = document.getElementById("haronFatBarMount");

    if (sasCard) sasCard.style.display = mode === "sas4" ? "block" : "none";
    const sdHeroBtn = document.getElementById("bentoSas4SelfDepositBtn");
    if (sdHeroBtn) sdHeroBtn.style.display = mode === "sas4" ? "inline-flex" : "none";
    if (mode === "sas4" && typeof window.haronPreloadSas4Gateways === "function") window.haronPreloadSas4Gateways(false);
    if (elCard) elCard.style.display = mode === "earthlink" ? "block" : "none";

    if (ftthCh) {
      if (mode === "ftth") {
        ftthCh.style.display = "block";
        if (typeof window.renderFtthChrome === "function") window.renderFtthChrome();
      } else {
        ftthCh.style.display = "none";
        ftthCh.innerHTML = "";
      }
    }
    if (elCh) {
      if (mode === "earthlink") {
        elCh.style.display = "block";
        if (typeof window.renderElDashChrome === "function") window.renderElDashChrome();
      } else {
        elCh.style.display = "none";
        elCh.innerHTML = "";
      }
    }
    if (mode !== "ftth") {
      if (zMount) { zMount.innerHTML = ""; zMount.style.display = "none"; }
      if (fatMount) { fatMount.innerHTML = ""; fatMount.style.display = "none"; }
    } else {
      if (zMount) zMount.style.display = "";
      if (fatMount) fatMount.style.display = "";
    }

    // 3) شارة أسفل بطاقة الرصيد (تتبدل حسب البوابة بدون بقايا من بوابة سابقة)
    const ptsWrap = document.getElementById("mPointsWrap");
    if (ptsWrap) {
      ptsWrap.style.display = (mode === "sas4" || mode === "ram_radius") ? "none" : "inline-flex";
      if (mode === "sas4" && !ptsWrap.textContent.includes("نقاط")) {
        ptsWrap.innerHTML = 'نقاط المكافآت: <b id="mPoints">0</b> <span id="mPointsUnit">نقطة</span>';
      } else if (mode === "ftth") {
        const rev = (window.ftthLastExtra && Number(window.ftthLastExtra.monthRevenue || 0)) || 0;
        ptsWrap.innerHTML = `إيراد الشهر: <b id="mPoints" dir="ltr">${Math.round(rev).toLocaleString("en-US")}</b> <span id="mPointsUnit">IQD</span>`;
      } else if (mode === "earthlink") {
        const ex = window.elLiveExtra || {};
        ptsWrap.innerHTML = `كارتات الشهر: <b id="mPoints">${Number(ex.cardsActivatedMonth || 0)}</b> · غير مسدد: <b>${Number(ex.didntPay || 0)}</b>`;
      }
    }

    // 4) تسمية زر إضافة مشترك في تبويب المشتركين
    const addChip = document.getElementById("webSubsAddChip");
    if (addChip) {
      addChip.textContent =
        mode === "ftth" ? "+ إضافة مشترك FTTH جديد" :
        mode === "earthlink" ? "+ إضافة مشترك إيرثلنك جديد" :
        "+ إضافة مشترك جديد";
    }

    // 5) تسمية رابط السجل المالي أسفل بطاقة الرصيد
    const histLink = document.querySelector(".bento-hist-link");
    if (histLink) {
      histLink.innerHTML =
        mode === "ftth" ? 'سجل المحفظة <span>‹</span>' :
        mode === "earthlink" ? 'كشف الحساب <span>‹</span>' :
        mode === "ram_radius" ? 'سجل التفعيلات <span>‹</span>' :
        'السجل المالي <span>‹</span>';
    }
  }

  // توجيه الضغط على بطاقة الرصيد حسب البوابة النشطة (مطابق للأندرويد)
  window.haronOpenPortalFinance = function () {
    const mode = getActiveMode();
    if (mode === "earthlink") {
      if (typeof window.elOpenNativeReportModal === "function") {
        return window.elOpenNativeReportModal("Deposit/AccountStatement.aspx", "كشف الحساب · Earthlink");
      }
      if (typeof window.elOpenPaymentsModal === "function") return window.elOpenPaymentsModal("");
    }
    if (mode === "ftth") {
      if (typeof window.openFtthWalletModal === "function") return window.openFtthWalletModal();
      if (typeof window.ftthOpenWalletModal === "function") return window.ftthOpenWalletModal();
      const wb = document.querySelector('#ftthDashChrome [onclick*="Wallet"], #ftthDashChrome [onclick*="wallet"]');
      if (wb) return wb.click();
    }
    if (typeof window.openHistory === "function") return window.openHistory();
  };

  function hookPortalLifecycle() {
    if (typeof window.doLogin === "function" && !window.doLogin.__isoWrapped) {
      const origDoLogin = window.doLogin;
      const wrapped = async function (silent = false) {
        const lurl = (document.getElementById("loginUrl")?.value || localStorage.getItem("sas4_login_url") || "").trim();
        const user = (document.getElementById("username")?.value || localStorage.getItem("sas4_user") || "").trim();
        const prevMode = getActiveMode();
        const prevUser = (localStorage.getItem("sas4_user") || "").trim();
        const targetMode = detectModeFromUrl(lurl) || prevMode;
        const switched = (targetMode !== prevMode) || (user && prevUser && user.toLowerCase() !== prevUser.toLowerCase());

        if (switched && !silent) {
          localStorage.setItem("sas4_portal_type", targetMode);
          resetPortalRuntimeState(targetMode);
          syncPortalChrome(targetMode);
        }
        const res = await origDoLogin.apply(this, arguments);
        if (res) {
          const finalMode = getActiveMode();
          syncPortalChrome(finalMode);
          if (typeof window.renderEmbeddedPagesTab === "function") {
            setTimeout(() => window.renderEmbeddedPagesTab(), 150);
          }
        }
        return res;
      };
      wrapped.__isoWrapped = true;
      window.doLogin = wrapped;
    }

    if (typeof window.refreshAll === "function" && !window.refreshAll.__isoWrapped) {
      const origRefresh = window.refreshAll;
      const wrapped = function () {
        syncPortalChrome();
        return origRefresh.apply(this, arguments);
      };
      wrapped.__isoWrapped = true;
      window.refreshAll = wrapped;
    }

    if (typeof window.ftthLoadMetrics === "function" && !window.ftthLoadMetrics.__isoWrapped) {
      const orig = window.ftthLoadMetrics;
      const wrapped = async function () {
        const out = await orig.apply(this, arguments);
        if (getActiveMode() === "ftth") syncPortalChrome("ftth");
        return out;
      };
      wrapped.__isoWrapped = true;
      window.ftthLoadMetrics = wrapped;
    }

    if (typeof window.elLoadMetrics === "function" && !window.elLoadMetrics.__isoWrapped) {
      const orig = window.elLoadMetrics;
      const wrapped = async function () {
        const out = await orig.apply(this, arguments);
        if (getActiveMode() === "earthlink") syncPortalChrome("earthlink");
        return out;
      };
      wrapped.__isoWrapped = true;
      window.elLoadMetrics = wrapped;
    }
  }

  window.HaronPortalIsolation = {
    getMode: getActiveMode,
    detectMode: detectModeFromUrl,
    reset: resetPortalRuntimeState,
    sync: syncPortalChrome,
  };

  function boot() {
    hookPortalLifecycle();
    syncPortalChrome();
    setTimeout(() => {
      hookPortalLifecycle();
      syncPortalChrome();
    }, 350);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
