// HARON NET SAS4 WEB — Atomic Snapshot Cache & Generation Guard (1:1 with Android MainActivity.kt & Sas4Repository.kt)
(function () {
  let dashboardLoadGen = 0;
  let listRenderGen = 0;
  let activeKey = "";

  function getPageCacheKey() {
    const type = (localStorage.getItem("sas4_portal_type") || "sas4").toLowerCase();
    const user = (document.getElementById("username")?.value || localStorage.getItem("sas4_user") || "").trim().toLowerCase();
    const url = (document.getElementById("loginUrl")?.value || localStorage.getItem("sas4_login_url") || "").trim().toLowerCase();
    const host = url.replace(/^https?:\/\//, "").split(/[/?#]/)[0].replace(/^www\./, "");
    if (!user) return "";
    return `${type}_${host || "default"}_${user}`.replace(/[^a-z0-9._:@-]/g, "_");
  }

  function nextGen() {
    dashboardLoadGen += 1;
    return dashboardLoadGen;
  }

  function readMetricsFromDom() {
    const g = (id) => document.getElementById(id)?.textContent?.trim() || "";
    return {
      total: g("mTotal"),
      online: g("mOnline"),
      offline: g("mOffline"),
      active: g("mActive"),
      expired: g("mExpired"),
      expiring: g("mExpiring"),
    };
  }

  function paintMetricsToDom(m) {
    if (!m) return;
    const s = (id, v) => {
      const el = document.getElementById(id);
      if (el && v !== undefined && v !== null && v !== "") el.textContent = String(v);
    };
    s("mTotal", m.total);
    s("mOnline", m.online);
    s("mOffline", m.offline);
    s("mActive", m.active);
    s("mExpired", m.expired);
    s("mExpiring", m.expiring ?? m.soon);
  }

  function computeMetrics(subs) {
    if (!Array.isArray(subs) || !subs.length) return null;
    let online = 0, offline = 0, active = 0, expired = 0, expiring = 0;
    for (const u of subs) {
      const isAct = (u.isActive !== undefined) ? Boolean(u.isActive) : !(u.expired || u.isExpired);
      const isOn = Boolean(u.isOnline || u.online);
      if (isOn) online++;
      if (isAct) {
        active++;
        if (!isOn) offline++;
        if (Number(u.days || 0) <= 3) expiring++;
      } else {
        expired++;
      }
    }
    return { total: subs.length, online, offline, active, expired, expiring };
  }

  function saveAtomicSnapshot(portalKey, subs, metricsOverride = null) {
    if (!portalKey || !Array.isArray(subs) || !subs.length) return;
    // لا نحفظ إذا تغيّرت الصفحة الحالية أثناء الطلب
    if (portalKey !== getPageCacheKey()) return;
    const metrics = metricsOverride || computeMetrics(subs) || readMetricsFromDom();
    const payload = {
      v: 2,
      portalKey,
      updatedAt: Date.now(),
      metrics,
      subs: subs.slice(0, 2000),
    };
    try {
      localStorage.setItem("haron_atomic_snap_" + portalKey, JSON.stringify(payload));
    } catch {
      // في حال امتلاء المساحة، نحفظ نسخة أخف
      try {
        payload.subs = subs.slice(0, 600);
        localStorage.setItem("haron_atomic_snap_" + portalKey, JSON.stringify(payload));
      } catch {}
    }
  }

  function loadAtomicSnapshot(portalKey) {
    if (!portalKey) return null;
    try {
      const raw = localStorage.getItem("haron_atomic_snap_" + portalKey);
      if (!raw) return null;
      const snap = JSON.parse(raw);
      if (!snap || snap.portalKey !== portalKey || !Array.isArray(snap.subs)) return null;
      return snap;
    } catch {
      return null;
    }
  }

  function clearUiForPageSwitch() {
    if (typeof window.allSubs !== "undefined") window.allSubs = [];
    paintMetricsToDom({ total: "0", online: "0", offline: "0", active: "0", expired: "0", expiring: "0" });
    const listEl = document.getElementById("subsList");
    if (listEl) listEl.innerHTML = `<div style="text-align:center;color:#94A3B8;padding:24px">⏳ جاري تحميل الصفحة...</div>`;
  }

  function renderCachedSnapshotIfAvailable(portalKey) {
    const snap = loadAtomicSnapshot(portalKey);
    if (!snap) return false;
    if (snap.metrics) paintMetricsToDom(snap.metrics);
    if (typeof window.allSubs !== "undefined") {
      window.allSubs = snap.subs;
      if (typeof window.renderList === "function") window.renderList();
    }
    return true;
  }

  function wrapAsyncWithGenGuard(fnName, onAfterValid) {
    if (typeof window[fnName] !== "function") return;
    const orig = window[fnName];
    window[fnName] = async function (...args) {
      const myGen = dashboardLoadGen;
      const myKey = getPageCacheKey();
      const prevSubsRef = Array.isArray(window.allSubs) ? window.allSubs.slice() : [];
      const res = await orig.apply(this, args);

      // إذا بدّل المستخدم الصفحة أو بدأ تحديث أحدث أثناء انتظار هذا الطلب -> تجاهل النتيجة
      if (myGen !== dashboardLoadGen || (myKey && myKey !== getPageCacheKey())) {
        if (myKey !== getPageCacheKey()) {
          const curSnap = loadAtomicSnapshot(getPageCacheKey());
          if (curSnap && typeof window.allSubs !== "undefined") {
            window.allSubs = curSnap.subs;
            paintMetricsToDom(curSnap.metrics);
            if (typeof window.renderList === "function") window.renderList();
          }
        }
        return res;
      }

      if (typeof onAfterValid === "function") {
        onAfterValid(myKey, prevSubsRef);
      }
      return res;
    };
  }

  window.HaronAtomicCache = {
    nextGen,
    getGen: () => dashboardLoadGen,
    getPageKey: getPageCacheKey,
    renderSnapshot: () => renderCachedSnapshotIfAvailable(getPageCacheKey()),
    saveNow: () => saveAtomicSnapshot(getPageCacheKey(), window.allSubs || []),
  };

  window.addEventListener("DOMContentLoaded", () => {
    activeKey = getPageCacheKey();

    // 1) عند تبديل الصفحة أو تسجيل الدخول: نرفع الجيل فوراً، نصفر القديم، ونعرض كاش الصفحة الجديدة إن وجد
    if (typeof window.doLogin === "function") {
      const origLogin = window.doLogin;
      window.doLogin = async function (...args) {
        nextGen();
        const nextKey = getPageCacheKey();
        if (nextKey && nextKey !== activeKey) {
          activeKey = nextKey;
          clearUiForPageSwitch();
          renderCachedSnapshotIfAvailable(nextKey);
        }
        return await origLogin.apply(this, args);
      };
    }

    // 2) عند التحديث اليدوي: نرفع الجيل لمنع تداخل الطلبات السابقة
    if (typeof window.refreshAll === "function") {
      const origRef = window.refreshAll;
      window.refreshAll = function (...args) {
        nextGen();
        return origRef.apply(this, args);
      };
    }

    // 3) حراسة دوال جلب المشتركين والبطاقات ضد الردود المتأخرة
    wrapAsyncWithGenGuard("loadSubs", (key) => {
      if (Array.isArray(window.allSubs) && window.allSubs.length) {
        const m = computeMetrics(window.allSubs);
        if (m) paintMetricsToDom(m);
        saveAtomicSnapshot(key, window.allSubs, m);
      }
    });
    wrapAsyncWithGenGuard("loadMetrics", (key) => {
      if (Array.isArray(window.allSubs) && window.allSubs.length) {
        saveAtomicSnapshot(key, window.allSubs, readMetricsFromDom());
      }
    });

    // 4) حارس رسم القائمة ضد التداخل السريع
    if (typeof window.renderList === "function") {
      const origRender = window.renderList;
      window.renderList = function (...args) {
        const myRender = ++listRenderGen;
        const out = origRender.apply(this, args);
        if (myRender === listRenderGen && Array.isArray(window.allSubs) && window.allSubs.length) {
          const m = computeMetrics(window.allSubs);
          if (m) paintMetricsToDom(m);
        }
        return out;
      };
    }

    // 5) عند تسجيل الخروج: رفع الجيل وتصفير الذاكرة
    if (typeof window.logout === "function") {
      const origLogout = window.logout;
      window.logout = function (...args) {
        nextGen();
        activeKey = "";
        if (typeof window.allSubs !== "undefined") window.allSubs = [];
        return origLogout.apply(this, args);
      };
    }

    // 6) عرض فوري من الكاش الذري عند فتح الموقع
    if (activeKey) {
      setTimeout(() => renderCachedSnapshotIfAvailable(activeKey), 150);
    }
  });
})();
