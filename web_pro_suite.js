// HARON NET PRO SUITE v1.0 — All-in-One ISP Operating System Layer (Web)
// 1) Dynamic ISP Directory  2) HD Branded Receipts (WhatsApp PNG + Thermal 58/80mm)
// 3) Arabic-Safe Excel/CSV Export  4) Outage & FAT/Sector Radar
// 5) Daily Cashflow Shift Closure + Debt Aging  6) Global Cross-Portal Search
// 7) Zero-Knowledge AES-GCM Cloud Vault  8) Subscriber App Requests Inbox
// 9) Live Actionable ISP AI Copilot
(function () {
  if (window.__haronProSuiteBooted) return;
  window.__haronProSuiteBooted = true;

  const WORKER = "https://haron-sas4-lic.haronmardin.workers.dev";
  const K_ISP_CACHE = "haron_isp_dir_cache_v1";
  const K_GLOBAL_IDX = "haron_global_sub_idx_v1";
  const K_CASH_LEDGER = "haron_daily_cashflow_v1";
  const K_RADAR_SNAP = "haron_radar_online_snap_v1";

  const SVG = {
    radar: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 12m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"></path><path d="M16.24 7.76a6 6 0 0 1 0 8.49m-8.48 -.01a6 6 0 0 1 0 -8.49"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14m-14.14 0a10 10 0 0 1 0 -14.14"></path></svg>',
    cash: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="2"></rect><circle cx="12" cy="12" r="2.5"></circle><path d="M6 12h.01M18 12h.01"></path></svg>',
    receipt: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 2v20l3-2 3 2 2-2 2 2 3-2 3 2V2H4z"></path><path d="M8 7h8M8 11h8M8 15h5"></path></svg>',
    excel: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><path d="M8 13h8M8 17h8M10 9h4"></path></svg>',
    inbox: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12"></polyline><path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"></path></svg>',
    vault: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>',
    search: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>',
    spark: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>',
    print: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"></polyline><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path><rect x="6" y="14" width="12" height="8"></rect></svg>',
    share: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line></svg>',
  };

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function toast(msg) {
    let el = document.getElementById("haronProToast");
    if (!el) {
      el = document.createElement("div");
      el.id = "haronProToast";
      el.style.cssText = "position:fixed;bottom:86px;left:50%;transform:translateX(-50%);background:var(--m-card);color:var(--m-text);border:1px solid var(--m-sky);padding:10px 18px;border-radius:999px;font-size:13px;font-weight:700;z-index:2147483647;max-width:92vw;text-align:center;box-shadow:var(--m-shadow);transition:opacity .2s ease;pointer-events:none";
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.opacity = "1";
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.style.opacity = "0"; }, 2900);
  }

  function getSubs() {
    return Array.isArray(window.allSubs) ? window.allSubs : [];
  }

  function getPortalMode() {
    if (window.HaronPortalIsolation) return window.HaronPortalIsolation.getMode();
    return (localStorage.getItem("sas4_portal_type") || "sas4").toLowerCase();
  }

  function getNetworkName() {
    return (
      localStorage.getItem("haron_sub_net_name") ||
      localStorage.getItem("web_company_name") ||
      localStorage.getItem("sas4_user") ||
      "HARON NET"
    ).trim();
  }

  function getSupportPhone() {
    return (
      localStorage.getItem("haron_sub_wa_phone") ||
      localStorage.getItem("haron_sub_call_phone") ||
      localStorage.getItem("lic_cloud_phone") ||
      ""
    ).trim();
  }

  function fmtIqd(n) {
    const v = Math.round(Number(n || 0));
    return v.toLocaleString("en-US") + " IQD";
  }

  function todayIso() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  async function getCloudAuth() {
    if (typeof window.haronGetCloudIdentity === "function") {
      try {
        const id = await window.haronGetCloudIdentity();
        if (id && id.phone) {
          return {
            phone: id.phone,
            deviceId: id.deviceId || "",
            syncSecret: localStorage.getItem("haron_sub_sync_secret") || "",
          };
        }
      } catch (_) {}
    }
    return {
      phone: (localStorage.getItem("lic_cloud_phone") || "").trim(),
      deviceId: (localStorage.getItem("lic_device_id") || "").trim(),
      syncSecret: localStorage.getItem("haron_sub_sync_secret") || "",
    };
  }

  function openProModal(title, sub, bodyHtml) {
    let m = document.getElementById("haronProModal");
    if (!m) {
      m = document.createElement("div");
      m.id = "haronProModal";
      m.className = "modal-bg";
      m.style.zIndex = "138";
      m.onclick = (e) => {
        if (e.target === m) closeProModal();
      };
      document.body.appendChild(m);
    }
    m.innerHTML = `
      <div class="card hpro-sheet" style="width:min(96vw,540px);max-height:90dvh;display:flex;flex-direction:column;padding:15px">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px">
          <div style="min-width:0">
            <b style="font-size:16.5px;color:var(--m-text);display:block">${esc(title)}</b>
            ${sub ? `<div style="font-size:11.5px;color:var(--m-muted);margin-top:2px">${esc(sub)}</div>` : ""}
          </div>
          <button type="button" class="btn btn-sm btn-ghost hset-close-x" onclick="window.HaronProSuite.closeModal()">✕</button>
        </div>
        <div id="hproModalBody" style="overflow-y:auto;flex:1;padding-left:2px">${bodyHtml}</div>
      </div>`;
    m.style.zIndex = "95";
    m.style.display = "flex";
    if (window.HaronWebNav && typeof window.HaronWebNav.syncScrollLock === "function") {
      window.HaronWebNav.syncScrollLock();
    }
  }

  function closeProModal() {
    const m = document.getElementById("haronProModal");
    if (m) m.style.display = "none";
    if (window.HaronWebNav && typeof window.HaronWebNav.syncScrollLock === "function") {
      window.HaronWebNav.syncScrollLock();
    }
  }

  // ===========================================================================
  // 1) دليل الشركات الديناميكي (يسحب من Worker + يحدّث شاشة الدخول والصفحات تلقائياً)
  // ===========================================================================
  async function loadDynamicIspDirectory() {
    try {
      const cached = JSON.parse(localStorage.getItem(K_ISP_CACHE) || "null");
      if (Array.isArray(cached) && cached.length) {
        window.HARON_DYNAMIC_ISPS = cached;
        injectExtraLoginIspCards(cached);
      }
    } catch (_) {}

    try {
      const r = await fetch(WORKER + "/api/directory/isps", { cache: "no-store" });
      const j = await r.json().catch(() => ({}));
      if (j && j.ok && Array.isArray(j.items) && j.items.length) {
        window.HARON_DYNAMIC_ISPS = j.items;
        localStorage.setItem(K_ISP_CACHE, JSON.stringify(j.items));
        injectExtraLoginIspCards(j.items);
        if (typeof window.renderEmbeddedPagesTab === "function") {
          const pagesPane = document.getElementById("bentoTabPages");
          if (pagesPane && pagesPane.classList.contains("is-active")) {
            window.renderEmbeddedPagesTab();
          }
        }
      }
    } catch (_) {}
  }

  function injectExtraLoginIspCards(items) {
    const grid = document.querySelector("#loginView .bento-isp-grid");
    if (!grid) return;
    items.forEach((pr) => {
      if (grid.querySelector(`[data-dyn-isp="${pr.id}"]`)) return;
      // تجنّب تكرار الشركات الأربع المثبّتة أصلاً في شاشة الدخول
      if (["jazeera", "nbtel", "alwatani", "earthlink"].includes(pr.id)) return;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "bento-isp-card";
      btn.setAttribute("data-dyn-isp", pr.id);
      const logoHtml = pr.logo
        ? `<span class="hpage-logo-box" style="width:40px;height:40px"><img src="${esc(pr.logo)}" alt="${esc(pr.name)}"></span>`
        : `<span class="bento-isp-badge" style="width:40px;height:40px;border-radius:12px;background:${esc(pr.color || "#7C3AED")}">${esc(pr.badge || "ISP")}</span>`;
      btn.innerHTML = `${logoHtml}<span class="bento-isp-info"><b>${esc(pr.name)}</b><small dir="ltr">${esc(pr.host)}</small></span>`;
      btn.onclick = () => {
        grid.querySelectorAll(".bento-isp-card").forEach((c) => c.classList.remove("on"));
        btn.classList.add("on");
        const lEl = document.getElementById("loginUrl");
        if (lEl) lEl.value = pr.url;
        localStorage.setItem("sas4_portal_type", pr.type || "sas4");
        localStorage.setItem("web_company_name", pr.name);
        if (typeof window.selectPortalPreset === "function") {
          try { window.selectPortalPreset(pr.type || "sas4"); } catch (_) {}
        }
        if (lEl) lEl.value = pr.url;
        document.getElementById("username")?.focus();
      };
      grid.appendChild(btn);
    });
  }

  // ===========================================================================
  // 2) تصدير Excel / CSV عربي سليم (UTF-8 BOM)
  // ===========================================================================
  function exportSubscribersCsv(scope = "all") {
    const subs = getSubs();
    if (!subs.length) return toast("لا توجد بيانات مشتركين لتصديرها حالياً");
    let list = subs;
    let suffix = "all";
    if (scope === "debt") {
      list = subs.filter((s) => Number(s.loan || 0) > 0);
      suffix = "debtors";
    } else if (scope === "expiring") {
      list = subs.filter((s) => s.isActive && Number(s.days || 0) <= 3);
      suffix = "expiring_3d";
    } else if (scope === "expired") {
      list = subs.filter((s) => !s.isActive);
      suffix = "expired";
    } else if (scope === "offline") {
      list = subs.filter((s) => s.isActive && !s.isOnline);
      suffix = "offline";
    }
    if (!list.length) return toast("لا توجد سجلات مطابقة لهذا التصنيف");

    const headers = [
      "الاسم الكامل", "اسم المستخدم", "الباقة", "حالة الاشتراك", "حالة الاتصال",
      "الأيام المتبقية", "تاريخ الانتهاء", "الدين (IQD)", "رقم الهاتف", "العنوان",
      "المنطقة / NAS", "FAT", "عنوان IP"
    ];
    const q = (v) => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
    const rows = [headers.map(q).join(",")];
    list.forEach((s) => {
      rows.push([
        s.fullName || s.username,
        s.username,
        s.profile || "—",
        s.isActive ? "فعّال" : "منتهي",
        s.isOnline ? "متصل" : "غير متصل",
        s.isActive ? Math.max(0, Number(s.days || 0)) : 0,
        s.expiration || "—",
        Number(s.loan || 0),
        s.phone || "",
        s.address || "",
        s.nas || "",
        s.fat || "",
        s.ip || ""
      ].map(q).join(","));
    });

    const blob = new Blob(["\uFEFF" + rows.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `HARON_${getPortalMode().toUpperCase()}_${suffix}_${todayIso()}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast(`تم تصدير ${list.length} مشترك إلى ملف Excel/CSV ✓`);
  }

  function openExportModal() {
    const subs = getSubs();
    const debts = subs.filter((s) => Number(s.loan || 0) > 0).length;
    const exp3 = subs.filter((s) => s.isActive && Number(s.days || 0) <= 3).length;
    const expired = subs.filter((s) => !s.isActive).length;
    const offline = subs.filter((s) => s.isActive && !s.isOnline).length;
    openProModal("تصدير كشف المشتركين (Excel / CSV)", "يدعم Microsoft Excel واللغة العربية بالكامل (UTF-8 BOM)", `
      <div class="hpro-grid-2">
        <button type="button" class="hpro-tile-btn" onclick="window.HaronProSuite.exportCsv('all')"><b>جميع المشتركين</b><small>${subs.length} سجل</small></button>
        <button type="button" class="hpro-tile-btn" onclick="window.HaronProSuite.exportCsv('debt')"><b style="color:var(--m-amber)">أصحاب الديون فقط</b><small>${debts} مشترك</small></button>
        <button type="button" class="hpro-tile-btn" onclick="window.HaronProSuite.exportCsv('expiring')"><b style="color:var(--m-sky)">ينتهون خلال 3 أيام</b><small>${exp3} مشترك</small></button>
        <button type="button" class="hpro-tile-btn" onclick="window.HaronProSuite.exportCsv('expired')"><b style="color:var(--m-red)">المنتهون فقط</b><small>${expired} مشترك</small></button>
        <button type="button" class="hpro-tile-btn" style="grid-column:1/-1" onclick="window.HaronProSuite.exportCsv('offline')"><b>الفعّالون غير المتصلين حالياً</b><small>${offline} مشترك</small></button>
      </div>
    `);
  }

  // ===========================================================================
  // 3) إيصال التجديد والتسديد المصوّر للواتساب (Canvas PNG) + طباعة حرارية 58/80mm
  // ===========================================================================
  let _lastReceiptData = null;

  function renderReceiptCanvas(data) {
    const cv = document.getElementById("hproReceiptCanvas");
    if (!cv) return null;
    const W = 760, H = 960;
    cv.width = W;
    cv.height = H;
    const ctx = cv.getContext("2d");

    // خلفية إيصال احترافية نظيفة
    ctx.fillStyle = "#F8FAFC";
    ctx.fillRect(0, 0, W, H);

    // بطاقة الوصل الرئيسية
    const pad = 28;
    ctx.fillStyle = "#FFFFFF";
    ctx.strokeStyle = "#CBD5E1";
    ctx.lineWidth = 2;
    roundRect(ctx, pad, pad, W - pad * 2, H - pad * 2, 28, true, true);

    // الهيدر المتدرج
    const grad = ctx.createLinearGradient(pad, pad, W - pad, pad + 170);
    grad.addColorStop(0, "#0F172A");
    grad.addColorStop(1, "#0284C7");
    ctx.fillStyle = grad;
    roundRect(ctx, pad, pad, W - pad * 2, 172, 26, true, false);

    ctx.direction = "rtl";
    ctx.textAlign = "center";
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "800 34px 'Cairo', 'Tajawal', sans-serif";
    ctx.fillText(data.networkName || "HARON NET", W / 2, pad + 68);

    ctx.fillStyle = "rgba(255,255,255,0.88)";
    ctx.font = "700 22px 'Cairo', 'Tajawal', sans-serif";
    ctx.fillText(data.title || "وصل تجديد اشتراك إنترنت", W / 2, pad + 112);

    ctx.fillStyle = "#BAE6FD";
    ctx.font = "600 17px monospace";
    ctx.fillText(`#${data.serial}  ·  ${data.dateTime}`, W / 2, pad + 148);

    // شارة المبلغ وحالة الدفع
    const boxY = pad + 196;
    ctx.fillStyle = data.payType === "دين" ? "#FEF3C7" : "#DCFCE7";
    ctx.strokeStyle = data.payType === "دين" ? "#F59E0B" : "#16A34A";
    ctx.lineWidth = 2;
    roundRect(ctx, pad + 34, boxY, W - (pad + 34) * 2, 108, 18, true, true);

    ctx.fillStyle = "#475569";
    ctx.font = "700 18px 'Cairo', sans-serif";
    ctx.fillText(`المبلغ (${data.payType || "كاش"})`, W / 2, boxY + 36);

    ctx.fillStyle = data.payType === "دين" ? "#B45309" : "#15803D";
    ctx.font = "900 38px 'Cairo', sans-serif";
    ctx.fillText(fmtIqd(data.amount), W / 2, boxY + 86);

    // جدول التفاصيل
    const rows = [
      ["اسم المشترك", data.fullName || "—"],
      ["اسم المستخدم", data.username || "—"],
      ["الباقة / الاشتراك", data.profile || "—"],
      ["تاريخ الانتهاء الجديد", data.expiration || "—"],
      ["طريقة الدفع", data.payType || "كاش"],
      ["ملاحظة", data.note || "تم التوثيق بنجاح"],
    ];
    let y = boxY + 148;
    rows.forEach(([k, v]) => {
      ctx.fillStyle = "#64748B";
      ctx.textAlign = "right";
      ctx.font = "700 21px 'Cairo', sans-serif";
      ctx.fillText(k, W - pad - 40, y);

      ctx.fillStyle = "#0F172A";
      ctx.textAlign = "left";
      ctx.font = "800 21px 'Cairo', sans-serif";
      ctx.fillText(String(v).slice(0, 32), pad + 40, y);

      ctx.strokeStyle = "#E2E8F0";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(pad + 36, y + 18);
      ctx.lineTo(W - pad - 36, y + 18);
      ctx.stroke();
      y += 66;
    });

    // التذييل
    ctx.textAlign = "center";
    ctx.fillStyle = "#0F172A";
    ctx.font = "700 20px 'Cairo', sans-serif";
    ctx.fillText(data.supportPhone ? `للدعم الفني والاستفسار: ${data.supportPhone}` : "شكراً لاختياركم شبكتنا", W / 2, H - pad - 68);

    ctx.fillStyle = "#64748B";
    ctx.font = "600 16px 'Cairo', sans-serif";
    ctx.fillText("صادر عبر منظومة HARON NET PRO", W / 2, H - pad - 32);
    return cv;
  }

  function roundRect(ctx, x, y, w, h, r, fill, stroke) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    if (fill) ctx.fill();
    if (stroke) ctx.stroke();
  }

  function openReceiptModal(prefill = {}) {
    const serial = "HN-" + Date.now().toString(36).toUpperCase().slice(-6);
    const nowStr = new Date().toLocaleString("en-GB", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
    _lastReceiptData = {
      serial,
      dateTime: nowStr,
      networkName: getNetworkName(),
      supportPhone: getSupportPhone(),
      title: prefill.title || "وصل تجديد اشتراك إنترنت",
      fullName: prefill.fullName || "",
      username: prefill.username || "",
      phone: prefill.phone || "",
      profile: prefill.profile || "",
      expiration: prefill.expiration || "",
      amount: Number(prefill.amount || 35000),
      payType: prefill.payType || "كاش",
      note: prefill.note || "تم التفعيل بنجاح",
    };

    const subs = getSubs();
    const datalist = subs.slice(0, 600).map((s) => `<option value="${esc(s.username)}">${esc(s.fullName || s.username)}</option>`).join("");

    openProModal("إصدار وصل احترافي للواتساب والطباعة", "يولّد صورة وصل جاهزة للمشاركة أو الطباعة الحرارية 58/80mm", `
      <div class="box" style="margin-bottom:10px">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
          <div>
            <label>اسم المستخدم (اختر أو اكتب)</label>
            <input id="rcUserInp" list="rcSubsList" dir="ltr" value="${esc(_lastReceiptData.username)}" placeholder="username" oninput="window.HaronProSuite.onReceiptPickUser(this.value)">
            <datalist id="rcSubsList">${datalist}</datalist>
          </div>
          <div>
            <label>اسم المشترك</label>
            <input id="rcNameInp" value="${esc(_lastReceiptData.fullName)}" placeholder="الاسم الكامل" oninput="window.HaronProSuite.redrawReceipt()">
          </div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
          <div>
            <label>المبلغ (IQD)</label>
            <input id="rcAmtInp" type="number" dir="ltr" value="${_lastReceiptData.amount}" oninput="window.HaronProSuite.redrawReceipt()">
          </div>
          <div>
            <label>طريقة الدفع</label>
            <select id="rcTypeInp" onchange="window.HaronProSuite.redrawReceipt()">
              <option value="كاش" ${_lastReceiptData.payType === "كاش" ? "selected" : ""}>كاش (واصل)</option>
              <option value="دين" ${_lastReceiptData.payType === "دين" ? "selected" : ""}>دين (آجل)</option>
              <option value="تحويل" ${_lastReceiptData.payType === "تحويل" ? "selected" : ""}>تحويل إلكتروني</option>
            </select>
          </div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
          <div>
            <label>الباقة</label>
            <input id="rcProfInp" value="${esc(_lastReceiptData.profile)}" placeholder="مثال: 35K" oninput="window.HaronProSuite.redrawReceipt()">
          </div>
          <div>
            <label>تاريخ الانتهاء</label>
            <input id="rcExpInp" dir="ltr" value="${esc(_lastReceiptData.expiration)}" placeholder="2027-01-12" oninput="window.HaronProSuite.redrawReceipt()">
          </div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
          <div>
            <label>هاتف المشترك (لواتساب)</label>
            <input id="rcPhInp" dir="ltr" value="${esc(_lastReceiptData.phone)}" placeholder="077XXXXXXXX" oninput="window.HaronProSuite.redrawReceipt()">
          </div>
          <div>
            <label>ملاحظة</label>
            <input id="rcNoteInp" value="${esc(_lastReceiptData.note)}" oninput="window.HaronProSuite.redrawReceipt()">
          </div>
        </div>
      </div>

      <div style="text-align:center;margin-bottom:10px">
        <canvas id="hproReceiptCanvas" style="width:100%;max-width:340px;border-radius:16px;border:1px solid var(--m-border);box-shadow:var(--m-shadow)"></canvas>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px">
        <button type="button" class="btn btn-green" style="display:inline-flex;align-items:center;justify-content:center;gap:6px" onclick="window.HaronProSuite.shareReceiptImage()">${SVG.share}<span>مشاركة صورة الوصل</span></button>
        <button type="button" class="btn btn-ghost" style="display:inline-flex;align-items:center;justify-content:center;gap:6px" onclick="window.HaronProSuite.printThermalReceipt()">${SVG.print}<span>طباعة حرارية</span></button>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
        <button type="button" class="btn btn-sm btn-ghost" onclick="window.HaronProSuite.sendReceiptWhatsAppText()">إرسال نصي لواتساب المشترك</button>
        <button type="button" class="btn btn-sm btn-ghost" style="color:var(--m-sky)" onclick="window.HaronProSuite.saveReceiptToCashflow()">تقييد في صندوق اليومية</button>
      </div>
    `);

    setTimeout(() => redrawReceipt(), 30);
  }

  function onReceiptPickUser(u) {
    const sub = getSubs().find((s) => String(s.username || "").toLowerCase() === String(u || "").trim().toLowerCase());
    if (sub) {
      const setV = (id, v) => { const el = document.getElementById(id); if (el && v) el.value = v; };
      setV("rcNameInp", sub.fullName);
      setV("rcProfInp", sub.profile);
      setV("rcExpInp", sub.expiration);
      setV("rcPhInp", sub.phone);
      if (sub.loan > 0) setV("rcAmtInp", sub.loan);
    }
    redrawReceipt();
  }

  function redrawReceipt() {
    if (!_lastReceiptData) return;
    _lastReceiptData.username = (document.getElementById("rcUserInp")?.value || "").trim();
    _lastReceiptData.fullName = (document.getElementById("rcNameInp")?.value || "").trim() || _lastReceiptData.username;
    _lastReceiptData.amount = Number(document.getElementById("rcAmtInp")?.value || 0);
    _lastReceiptData.payType = document.getElementById("rcTypeInp")?.value || "كاش";
    _lastReceiptData.profile = (document.getElementById("rcProfInp")?.value || "").trim();
    _lastReceiptData.expiration = (document.getElementById("rcExpInp")?.value || "").trim();
    _lastReceiptData.phone = (document.getElementById("rcPhInp")?.value || "").trim();
    _lastReceiptData.note = (document.getElementById("rcNoteInp")?.value || "").trim();
    renderReceiptCanvas(_lastReceiptData);
  }

  async function shareReceiptImage() {
    redrawReceipt();
    const cv = document.getElementById("hproReceiptCanvas");
    if (!cv) return;
    cv.toBlob(async (blob) => {
      if (!blob) return toast("تعذر توليد صورة الوصل");
      const file = new File([blob], `receipt_${_lastReceiptData.serial}.png`, { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({
            files: [file],
            title: _lastReceiptData.title,
            text: `وصل اشتراك ${_lastReceiptData.fullName} — ${fmtIqd(_lastReceiptData.amount)}`,
          });
          return;
        } catch (_) {}
      }
      // بديل مضمون للحفظ المباشر على كل المتصفحات
      const u = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = u;
      a.download = `HARON_Receipt_${_lastReceiptData.username || _lastReceiptData.serial}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 4000);
      toast("تم حفظ صورة الوصل في التنزيلات — يمكنك إرسالها مباشرة عبر واتساب ✓");
    }, "image/png");
  }

  function sendReceiptWhatsAppText() {
    redrawReceipt();
    const d = _lastReceiptData;
    const msg = [
      `وصل اشتراك — ${d.networkName}`,
      `رقم الوصل: #${d.serial}`,
      `المشترك: ${d.fullName} (${d.username})`,
      `الباقة: ${d.profile || "—"}`,
      `المبلغ: ${fmtIqd(d.amount)} (${d.payType})`,
      `تاريخ الانتهاء: ${d.expiration || "—"}`,
      d.note ? `ملاحظة: ${d.note}` : "",
      d.supportPhone ? `الدعم الفني: ${d.supportPhone}` : "",
    ].filter(Boolean).join("\n");
    const ph = String(d.phone || "").replace(/[^0-9]/g, "");
    const intl = ph ? (ph.startsWith("0") ? "964" + ph.slice(1) : ph) : "";
    window.open(`https://wa.me/${intl}?text=${encodeURIComponent(msg)}`, "_blank", "noopener");
  }

  function printThermalReceipt() {
    redrawReceipt();
    const d = _lastReceiptData;
    const win = window.open("", "_blank", "width=340,height=600");
    if (!win) return toast("اسمح بالنوافذ المنبثقة للطباعة");
    try { win.opener = null; } catch (_) {}
    win.document.write(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>وصل #${esc(d.serial)}</title>
      <style>@page{size:58mm auto;margin:2mm}body{font-family:Tahoma,Arial,sans-serif;width:54mm;margin:0 auto;color:#000;font-size:12px;line-height:1.5}
      .c{text-align:center}.b{font-weight:700}.hr{border-top:1px dashed #000;margin:6px 0}.row{display:flex;justify-content:space-between;gap:6px}</style></head><body>
      <div class="c b" style="font-size:15px">${esc(d.networkName)}</div>
      <div class="c">${esc(d.title)}</div>
      <div class="c" style="font-size:11px">#${esc(d.serial)} · ${esc(d.dateTime)}</div>
      <div class="hr"></div>
      <div class="row"><span>المشترك:</span><span class="b">${esc(d.fullName)}</span></div>
      <div class="row"><span>اليوزر:</span><span dir="ltr">${esc(d.username)}</span></div>
      <div class="row"><span>الباقة:</span><span>${esc(d.profile || "—")}</span></div>
      <div class="row"><span>الانتهاء:</span><span dir="ltr">${esc(d.expiration || "—")}</span></div>
      <div class="hr"></div>
      <div class="c b" style="font-size:16px">${esc(fmtIqd(d.amount))}</div>
      <div class="c">الحالة: ${esc(d.payType)}</div>
      <div class="hr"></div>
      <div class="c" style="font-size:11px">${esc(d.supportPhone ? "الدعم: " + d.supportPhone : "شكراً لاختياركم")}</div>
      <script>window.onload=function(){window.print();setTimeout(function(){window.close();},400);};</script>
    </body></html>`);
    win.document.close();
  }

  function saveReceiptToCashflow() {
    redrawReceipt();
    const d = _lastReceiptData;
    addCashEntry({
      username: d.username,
      fullName: d.fullName,
      amount: d.amount,
      kind: d.payType === "دين" ? "debt" : (d.payType === "تحويل" ? "transfer" : "cash"),
      note: d.profile ? `باقة ${d.profile}` : d.note,
    });
    toast("تم تقييد الوصل في صندوق اليومية ✓");
  }

  // ===========================================================================
  // 4) رادار الأعطال الذكي (Outage & FAT / Sector Radar)
  // ===========================================================================
  let _lastRadarReport = { alerts: [], groups: [], onlineNow: 0, activeNow: 0 };

  function groupKeyOf(s) {
    const mode = getPortalMode();
    if (mode === "ftth") {
      if (s.fat && String(s.fat).trim()) return "FAT: " + String(s.fat).trim();
      if (s.nas && String(s.nas).trim()) return "منطقة: " + String(s.nas).trim();
      return "عام FTTH";
    }
    if (s.nas && String(s.nas).trim()) return "سكتر/NAS: " + String(s.nas).trim();
    if (s.address && String(s.address).trim()) return "منطقة: " + String(s.address).trim().slice(0, 22);
    return "الشبكة العامة";
  }

  function analyzeRadar() {
    const subs = getSubs();
    if (!subs.length) return _lastRadarReport;
    const scopeKey = getPortalMode() + "|" + (localStorage.getItem("sas4_user") || "");
    let prevMap = {};
    try {
      const saved = JSON.parse(sessionStorage.getItem(K_RADAR_SNAP) || "{}");
      if (saved.scope === scopeKey && saved.onlineMap) prevMap = saved.onlineMap;
    } catch (_) {}

    const curOnlineMap = {};
    const groupStats = new Map();
    let onlineNow = 0, activeNow = 0;

    subs.forEach((s) => {
      const idKey = String(s.id || s.username);
      if (s.isActive) activeNow++;
      if (s.isOnline) {
        onlineNow++;
        curOnlineMap[idKey] = 1;
      }
      if (!s.isActive) return;
      const gk = groupKeyOf(s);
      if (!groupStats.has(gk)) {
        groupStats.set(gk, { name: gk, active: 0, online: 0, offline: 0, dropped: 0, affected: [] });
      }
      const g = groupStats.get(gk);
      g.active++;
      if (s.isOnline) g.online++;
      else {
        g.offline++;
        const wasOn = Boolean(prevMap[idKey]);
        if (wasOn) g.dropped++;
        g.affected.push(s);
      }
    });

    try {
      sessionStorage.setItem(K_RADAR_SNAP, JSON.stringify({ scope: scopeKey, ts: Date.now(), onlineMap: curOnlineMap }));
    } catch (_) {}

    const groups = Array.from(groupStats.values())
      .map((g) => ({
        ...g,
        healthPct: g.active ? Math.round((g.online / g.active) * 100) : 100,
      }))
      .sort((a, b) => (b.dropped - a.dropped) || (a.healthPct - b.healthPct) || (b.offline - a.offline));

    const alerts = groups.filter((g) =>
      g.dropped >= 3 || (g.active >= 4 && g.offline >= 3 && g.healthPct <= 45)
    );

    _lastRadarReport = { alerts, groups, onlineNow, activeNow };
    paintRadarBanner();
    return _lastRadarReport;
  }

  function paintRadarBanner() {
    if (!isFtthHubAllowed()) { const sl = document.getElementById("hproRadarAlertSlot"); if (sl) sl.style.display = "none"; return; }
    const slot = document.getElementById("hproRadarAlertSlot");
    if (!slot) return;
    const { alerts } = _lastRadarReport;
    if (!alerts.length) {
      slot.style.display = "none";
      slot.innerHTML = "";
      return;
    }
    const top = alerts[0];
    slot.style.display = "flex";
    slot.innerHTML = `
      <span class="hset-ico-box red">${SVG.radar}</span>
      <div style="flex:1;min-width:0">
        <b style="font-size:13.5px;color:var(--m-red);display:block">تنبيه رادار الأعطال: ${esc(top.name)}</b>
        <span style="font-size:11.5px;color:var(--m-muted)">${top.dropped >= 3 ? `انقطع ${top.dropped} مشترك دفعة واحدة الآن` : `${top.offline} من أصل ${top.active} فعّال غير متصل (${top.healthPct}% صحة)`}</span>
      </div>
      <button type="button" class="btn btn-sm btn-red" style="width:auto;padding:7px 12px" onclick="window.HaronProSuite.openRadarModal()">فحص</button>
    `;
  }

  function openRadarModal() {
    const rep = analyzeRadar();
    const overallPct = rep.activeNow ? Math.round((rep.onlineNow / rep.activeNow) * 100) : 100;
    const listHtml = rep.groups.length
      ? rep.groups.slice(0, 30).map((g, idx) => {
          const col = g.healthPct >= 80 ? "var(--m-green)" : (g.healthPct >= 50 ? "var(--m-amber)" : "var(--m-red)");
          return `<div class="box" style="margin-bottom:8px;border-color:${g.healthPct < 50 ? "var(--m-red)" : "var(--m-border)"}">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px">
              <b style="font-size:13.5px;color:var(--m-text)">${esc(g.name)}</b>
              <span style="font-size:12px;font-weight:800;color:${col};font-variant-numeric:tabular-nums">${g.healthPct}% (${g.online}/${g.active})</span>
            </div>
            <div style="height:6px;border-radius:99px;background:var(--m-card);overflow:hidden;margin-bottom:8px">
              <div style="height:100%;width:${g.healthPct}%;background:${col}"></div>
            </div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
              <span style="font-size:11.5px;color:var(--m-muted)">غير متصل: <b>${g.offline}</b>${g.dropped ? ` · <span style="color:var(--m-red)">خرجوا الآن: ${g.dropped}</span>` : ""}</span>
              ${g.offline > 0 ? `<button type="button" class="btn btn-sm btn-ghost" style="width:auto;padding:5px 10px;font-size:11.5px" onclick="window.HaronProSuite.sendOutageAlert(${idx})">تنبيه صيانة للمتأثرين</button>` : ""}
            </div>
          </div>`;
        }).join("")
      : `<div class="box" style="text-align:center;color:var(--m-muted)">بانتظار تحميل قائمة المشتركين لتحليل السكترات والـ FAT.</div>`;

    openProModal("رادار الأعطال الذكي (FAT / السكتر)", `صحة الشبكة العامة: ${overallPct}% · متصل ${rep.onlineNow} من ${rep.activeNow} فعّال`, `
      <div style="display:flex;gap:8px;margin-bottom:10px">
        <button type="button" class="btn btn-sm btn-ghost" style="flex:1" onclick="if(window.loadSubs)window.loadSubs(true);setTimeout(()=>window.HaronProSuite.openRadarModal(),600)">تحديث فوري</button>
        <button type="button" class="btn btn-sm btn-ghost" style="flex:1;color:var(--m-amber)" onclick="window.HaronProSuite.exportCsv('offline')">تصدير غير المتصلين</button>
      </div>
      ${listHtml}
    `);
  }

  function sendOutageAlert(groupIdx) {
    const g = _lastRadarReport.groups[groupIdx];
    if (!g) return;
    const msg = `تنويه صيانة من ${getNetworkName()}:\nنعمل حالياً على معالجة خلل فني مؤقت في (${g.name})، وستعود الخدمة بأقرب وقت ممكن. شكراً لتفهمكم.`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(msg).catch(() => {});
    }
    const openSub = confirm(`تم نسخ نص التنويه للحافظة:\n\n${msg}\n\nهل تريد فتح نافذة «تطبيق المشتركين» لإرساله كتبليغ فوري للجميع؟`);
    if (openSub && typeof window.openWebSubAppModal === "function") {
      closeProModal();
      window.openWebSubAppModal();
      setTimeout(() => {
        const t = document.getElementById("wSubNotTitle");
        const b = document.getElementById("wSubNotBody");
        if (t) t.value = `تنويه صيانة — ${g.name}`;
        if (b) b.value = msg;
      }, 120);
    } else {
      toast("تم نسخ رسالة تنويه الصيانة ✓");
    }
  }

  // ===========================================================================
  // 5) صندوق اليومية (كاش / دين / تحويل) + تصنيف عمر الديون
  // ===========================================================================
  function loadCashLedger() {
    try {
      const arr = JSON.parse(localStorage.getItem(K_CASH_LEDGER) || "[]");
      return Array.isArray(arr) ? arr : [];
    } catch (_) { return []; }
  }

  function addCashEntry({ username, fullName, amount, kind, note }) {
    const arr = loadCashLedger();
    arr.unshift({
      id: "cf_" + Date.now().toString(36),
      date: todayIso(),
      ts: Date.now(),
      portal: getPortalMode(),
      username: String(username || "").trim(),
      fullName: String(fullName || username || "مشترك").trim(),
      amount: Math.max(0, Number(amount || 0)),
      kind: ["cash", "debt", "transfer"].includes(kind) ? kind : "cash",
      note: String(note || "").trim(),
    });
    if (arr.length > 300) arr.length = 300;
    localStorage.setItem(K_CASH_LEDGER, JSON.stringify(arr));
    paintHubSummary();
    syncHomeProHubVisibility();
  }

  function getTodayTotals() {
    const td = todayIso();
    const list = loadCashLedger().filter((x) => x.date === td);
    let cash = 0, debt = 0, transfer = 0;
    list.forEach((x) => {
      if (x.kind === "debt") debt += Number(x.amount || 0);
      else if (x.kind === "transfer") transfer += Number(x.amount || 0);
      else cash += Number(x.amount || 0);
    });
    return { cash, debt, transfer, total: cash + debt + transfer, count: list.length, list };
  }

  function openCashflowModal() {
    const t = getTodayTotals();
    const subs = getSubs();
    const debtors = subs.filter((s) => Number(s.loan || 0) > 0);
    const b7 = debtors.filter((s) => Number(s.days || 0) >= 0);
    const b30 = debtors.filter((s) => Number(s.days || 0) < 0 && Number(s.days || 0) >= -30);
    const bOld = debtors.filter((s) => Number(s.days || 0) < -30);
    const sumOf = (arr) => arr.reduce((a, x) => a + Number(x.loan || 0), 0);

    const rowsHtml = t.list.length
      ? t.list.map((x) => {
          const col = x.kind === "debt" ? "var(--m-amber)" : (x.kind === "transfer" ? "var(--m-sky)" : "var(--m-green)");
          const lbl = x.kind === "debt" ? "دين" : (x.kind === "transfer" ? "تحويل" : "كاش");
          return `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 0;border-bottom:1px solid var(--m-divider)">
            <div style="min-width:0">
              <b style="font-size:13px;color:var(--m-text)">${esc(x.fullName)}</b>
              <div style="font-size:11px;color:var(--m-muted)">${esc(x.note || x.username || "تقييد مالي")}</div>
            </div>
            <div style="text-align:left;flex-shrink:0">
              <b style="font-size:13px;color:${col}" dir="ltr">${esc(fmtIqd(x.amount))}</b>
              <div style="font-size:10.5px;color:var(--m-muted)">${lbl}</div>
            </div>
          </div>`;
        }).join("")
      : `<div style="text-align:center;color:var(--m-muted);font-size:12px;padding:12px">لا توجد حركات مسجلة في يومية ${todayIso()} بعد.</div>`;

    openProModal("صندوق اليومية وتصنيف عمر الديون", `إغلاق يومية ${todayIso()} · الكاش مقابل الدين`, `
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:10px">
        <div class="box" style="margin:0;text-align:center;padding:10px 6px"><div style="font-size:11px;color:var(--m-muted)">كاش اليوم</div><b style="font-size:14px;color:var(--m-green)" dir="ltr">${esc(fmtIqd(t.cash))}</b></div>
        <div class="box" style="margin:0;text-align:center;padding:10px 6px"><div style="font-size:11px;color:var(--m-muted)">دين اليوم</div><b style="font-size:14px;color:var(--m-amber)" dir="ltr">${esc(fmtIqd(t.debt))}</b></div>
        <div class="box" style="margin:0;text-align:center;padding:10px 6px"><div style="font-size:11px;color:var(--m-muted)">تحويل</div><b style="font-size:14px;color:var(--m-sky)" dir="ltr">${esc(fmtIqd(t.transfer))}</b></div>
      </div>

      <div class="box" style="margin-bottom:10px">
        <b style="font-size:13px;display:block;margin-bottom:8px;color:var(--m-text)">تقييد حركة سريعة (+ إصدار وصل اختياري)</b>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
          <input id="cfNameInp" placeholder="اسم المشترك أو اليوزر">
          <input id="cfAmtInp" type="number" dir="ltr" placeholder="المبلغ (مثال 35000)">
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
          <select id="cfKindInp">
            <option value="cash">كاش (واصل)</option>
            <option value="debt">دين (آجل)</option>
            <option value="transfer">تحويل إلكتروني</option>
          </select>
          <input id="cfNoteInp" placeholder="ملاحظة (مثال: تجديد شهر)">
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
          <button type="button" class="btn btn-sm btn-green" onclick="window.HaronProSuite.submitCashQuick(false)">تسجيل في اليومية</button>
          <button type="button" class="btn btn-sm btn-ghost" style="color:var(--m-sky)" onclick="window.HaronProSuite.submitCashQuick(true)">تسجيل + وصل واتساب</button>
        </div>
      </div>

      <div class="box" style="margin-bottom:10px">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
          <b style="font-size:13px;color:var(--m-text)">تصنيف عمر الديون الحالية (${debtors.length} مدين)</b>
          <button type="button" class="btn btn-sm btn-ghost" style="width:auto;padding:4px 10px;font-size:11px" onclick="window.HaronProSuite.exportCsv('debt')">تصدير Excel</button>
        </div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;text-align:center">
          <div style="background:var(--m-card);border:1px solid var(--m-border);border-radius:12px;padding:8px 4px">
            <div style="font-size:10.5px;color:var(--m-muted)">ديون جارية</div>
            <b style="font-size:13px;color:var(--m-sky)">${b7.length}</b>
            <div style="font-size:10px;color:var(--m-muted)" dir="ltr">${esc(fmtIqd(sumOf(b7)))}</div>
          </div>
          <div style="background:var(--m-card);border:1px solid var(--m-border);border-radius:12px;padding:8px 4px">
            <div style="font-size:10.5px;color:var(--m-muted)">متأخر 1-30 يوم</div>
            <b style="font-size:13px;color:var(--m-amber)">${b30.length}</b>
            <div style="font-size:10px;color:var(--m-muted)" dir="ltr">${esc(fmtIqd(sumOf(b30)))}</div>
          </div>
          <div style="background:var(--m-card);border:1px solid var(--m-border);border-radius:12px;padding:8px 4px">
            <div style="font-size:10.5px;color:var(--m-muted)">متأخر +30 يوم</div>
            <b style="font-size:13px;color:var(--m-red)">${bOld.length}</b>
            <div style="font-size:10px;color:var(--m-muted)" dir="ltr">${esc(fmtIqd(sumOf(bOld)))}</div>
          </div>
        </div>
      </div>

      <div class="box" style="margin-bottom:0">
        <b style="font-size:13px;display:block;margin-bottom:6px;color:var(--m-text)">حركات اليوم (${t.count})</b>
        ${rowsHtml}
      </div>
    `);
  }

  function submitCashQuick(andReceipt) {
    const nm = (document.getElementById("cfNameInp")?.value || "").trim();
    const amt = Number(document.getElementById("cfAmtInp")?.value || 0);
    const kind = document.getElementById("cfKindInp")?.value || "cash";
    const note = (document.getElementById("cfNoteInp")?.value || "").trim();
    if (!nm || amt <= 0) return toast("أدخل اسم المشترك والمبلغ بشكل صحيح");
    addCashEntry({ username: nm, fullName: nm, amount: amt, kind, note });
    toast("تم التقييد في صندوق اليومية ✓");
    if (andReceipt) {
      openReceiptModal({
        fullName: nm,
        username: nm,
        amount: amt,
        payType: kind === "debt" ? "دين" : (kind === "transfer" ? "تحويل" : "كاش"),
        note: note || "وصل مالي",
      });
    } else {
      openCashflowModal();
    }
  }

  // ===========================================================================
  // 6) البحث الشامل عبر كل البوابات المحفوظة (مع بقاء العزل التام)
  // ===========================================================================
  function snapshotCurrentPortalForGlobalSearch() {
    const subs = getSubs();
    if (!subs.length) return;
    const pType = getPortalMode();
    const pUser = (localStorage.getItem("sas4_user") || "").trim();
    const pUrl = (localStorage.getItem("sas4_login_url") || "").trim();
    if (!pUser) return;
    const key = `${pType}|${pUser.toLowerCase()}|${pUrl.replace(/^https?:\/\//i, "").split("/")[0].toLowerCase()}`;
    let store = {};
    try { store = JSON.parse(localStorage.getItem(K_GLOBAL_IDX) || "{}"); } catch (_) { store = {}; }
    store[key] = {
      key,
      portalType: pType,
      agentUser: pUser,
      loginUrl: pUrl,
      company: localStorage.getItem("web_company_name") || pUrl.replace(/^https?:\/\//i, "").split("/")[0] || pType.toUpperCase(),
      updatedAt: Date.now(),
      items: subs.slice(0, 1500).map((s) => ({
        id: s.id,
        u: s.username || "",
        n: s.fullName || "",
        ph: s.phone || "",
        p: s.profile || "",
        d: Number(s.days || 0),
        act: Boolean(s.isActive),
        on: Boolean(s.isOnline),
        loan: Number(s.loan || 0),
      })),
    };
    try { localStorage.setItem(K_GLOBAL_IDX, JSON.stringify(store)); } catch (_) {}
  }

  function runGlobalSearch(q) {
    const box = document.getElementById("hproGlobalSearchRes");
    if (!box) return;
    const term = String(q || "").trim().toLowerCase();
    if (term.length < 2) {
      box.style.display = "none";
      box.innerHTML = "";
      return;
    }
    let store = {};
    try { store = JSON.parse(localStorage.getItem(K_GLOBAL_IDX) || "{}"); } catch (_) { store = {}; }
    const hits = [];
    Object.values(store).forEach((bucket) => {
      if (!bucket || !Array.isArray(bucket.items)) return;
      for (const s of bucket.items) {
        if (
          String(s.u).toLowerCase().includes(term) ||
          String(s.n).toLowerCase().includes(term) ||
          String(s.ph).includes(term)
        ) {
          hits.push({ ...s, bucket });
          if (hits.length >= 18) break;
        }
      }
    });
    box.style.display = "block";
    if (!hits.length) {
      box.innerHTML = `<div style="font-size:12px;color:var(--m-muted);padding:8px;text-align:center">لا توجد نتائج مطابقة في كاش البوابات المحفوظة.</div>`;
      return;
    }
    box.innerHTML = hits.map((h) => {
      const bCol = h.bucket.portalType === "ftth" ? "var(--m-green)" : (h.bucket.portalType === "earthlink" ? "var(--m-amber)" : "var(--m-sky)");
      const isSame = h.bucket.portalType === getPortalMode() && h.bucket.agentUser.toLowerCase() === (localStorage.getItem("sas4_user") || "").toLowerCase();
      return `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 6px;border-bottom:1px solid var(--m-divider)">
        <div style="min-width:0">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            <b style="font-size:13px;color:var(--m-text)">${esc(h.n || h.u)}</b>
            <span style="font-size:10.5px;font-weight:700;color:${bCol}">${esc(h.bucket.company)}</span>
          </div>
          <div style="font-size:11px;color:var(--m-muted)" dir="ltr">${esc(h.u)} · ${h.act ? (h.d + "d") : "منتهي"}${h.loan > 0 ? " · دين " + fmtIqd(h.loan) : ""}</div>
        </div>
        ${isSame
          ? `<button type="button" class="btn btn-sm" style="width:auto;padding:6px 10px" onclick="window.openDetails && window.openDetails(${Number(h.id)})">فتح</button>`
          : `<button type="button" class="btn btn-sm btn-ghost" style="width:auto;padding:6px 10px" onclick="window.HaronProSuite.jumpToPortal('${esc(h.bucket.agentUser)}','${esc(h.bucket.portalType)}')">انتقال للبوابة</button>`}
      </div>`;
    }).join("");
  }

  function jumpToPortal(agentUser, portalType) {
    const pages = typeof window.getSavedPages === "function" ? window.getSavedPages() : [];
    const target = pages.find((p) =>
      String(p.username || p.user || "").toLowerCase() === String(agentUser).toLowerCase() &&
      String(p.portalType || p.type || "sas4").toLowerCase() === String(portalType).toLowerCase()
    );
    if (target && target.id && typeof window.switchToSavedPage === "function") {
      window.switchToSavedPage(target.id);
      if (typeof window.switchWebTab === "function") window.switchWebTab(1);
    } else {
      toast("افتح الصفحة من قائمة «الصفحات المحفوظة» أدناه");
    }
  }

  // ===========================================================================
  // 7) الخزنة السحابية المشفّرة (Zero-Knowledge PBKDF2 + AES-256-GCM)
  // ===========================================================================
  const te = new TextEncoder();
  const td = new TextDecoder();

  function b64Enc(bytes) {
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }
  function b64Dec(str) {
    const bin = atob(str);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function deriveVaultKey(passcode, saltBytes) {
    const baseKey = await crypto.subtle.importKey("raw", te.encode(passcode), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey(
      { name: "PBKDF2", salt: saltBytes, iterations: 120000, hash: "SHA-256" },
      baseKey,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
  }

  async function encryptVaultObj(obj, passcode) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveVaultKey(passcode, salt);
    const pt = te.encode(JSON.stringify(obj));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, pt));
    return JSON.stringify({ v: 1, s: b64Enc(salt), iv: b64Enc(iv), ct: b64Enc(ct) });
  }

  async function decryptVaultObj(cipherStr, passcode) {
    const box = JSON.parse(cipherStr);
    const key = await deriveVaultKey(passcode, b64Dec(box.s));
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64Dec(box.iv) }, key, b64Dec(box.ct));
    return JSON.parse(td.decode(pt));
  }

  function openCloudVaultModal() {
    const pages = typeof window.getSavedPages === "function" ? window.getSavedPages() : [];
    openProModal("الخزنة السحابية المشفّرة للصفحات", "تشفير محلي AES-256-GCM قبل الرفع — لا يمكن لأي طرف قراءة كلمات مرورك", `
      <div class="box" style="margin-bottom:10px">
        <div style="font-size:12.5px;color:var(--m-text-sub);line-height:1.65;margin-bottom:10px">
          احفظ كل صفحاتك المحفوظة حالياً (<b>${pages.length}</b> صفحة) وقوالب واتساب مشفّرةً بكلمة سر من اختيارك، واستعدها بضغطة زر عند فتح حسابك من أي آيفون أو كمبيوتر أو هاتف جديد.
        </div>
        <label>كلمة سر الخزنة (4 أحرف/أرقام على الأقل)</label>
        <input id="hVaultPassInp" type="password" dir="ltr" placeholder="أدخل كلمة سر الخزنة">
        <div id="hVaultStatus" class="status" style="display:none;margin:0 0 10px"></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
          <button type="button" class="btn btn-green" onclick="window.HaronProSuite.saveCloudVault()">حفظ ورفع مشفّر</button>
          <button type="button" class="btn btn-ghost" style="color:var(--m-sky)" onclick="window.HaronProSuite.loadCloudVault()">استعادة من السحابة</button>
        </div>
      </div>
    `);
  }

  async function saveCloudVault() {
    const pw = (document.getElementById("hVaultPassInp")?.value || "").trim();
    const st = document.getElementById("hVaultStatus");
    if (pw.length < 4) {
      if (st) { st.style.display = "block"; st.style.color = "var(--m-amber)"; st.textContent = "أدخل كلمة سر لا تقل عن 4 أحرف/أرقام."; }
      return;
    }
    const auth = await getCloudAuth();
    if (!auth.phone) {
      if (st) { st.style.display = "block"; st.style.color = "var(--m-red)"; st.textContent = "فعّل الاشتراك السحابي أولاً لاستخدام الخزنة."; }
      return;
    }
    const pages = typeof window.getSavedPages === "function" ? window.getSavedPages() : [];
    if (st) { st.style.display = "block"; st.style.color = "var(--m-sky)"; st.textContent = "جاري التشفير المحلي والرفع الآمن..."; }
    try {
      const bundle = {
        pages,
        waTemplate: localStorage.getItem("haron_wa_template") || "",
        netName: getNetworkName(),
        supportPhone: getSupportPhone(),
        savedAt: Date.now(),
      };
      const cipher = await encryptVaultObj(bundle, pw);
      const r = await fetch(WORKER + "/api/vault/save", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({ ...auth, cipher, pagesCount: pages.length }),
      });
      const res = await r.json().catch(() => ({}));
      if (res && res.ok) {
        if (st) { st.style.color = "var(--m-green)"; st.textContent = `تم حفظ وتشفير ${pages.length} صفحة في السحابة بنجاح ✓`; }
        toast("تمت مزامنة الخزنة المشفّرة بنجاح ✓");
      } else {
        throw new Error((res && res.error) || "فشل الحفظ السحابي");
      }
    } catch (e) {
      if (st) { st.style.color = "var(--m-red)"; st.textContent = String(e.message || e); }
    }
  }

  async function loadCloudVault() {
    const pw = (document.getElementById("hVaultPassInp")?.value || "").trim();
    const st = document.getElementById("hVaultStatus");
    if (pw.length < 4) {
      if (st) { st.style.display = "block"; st.style.color = "var(--m-amber)"; st.textContent = "أدخل كلمة سر الخزنة لفك التشفير."; }
      return;
    }
    const auth = await getCloudAuth();
    if (!auth.phone) {
      if (st) { st.style.display = "block"; st.style.color = "var(--m-red)"; st.textContent = "فعّل الاشتراك السحابي أولاً."; }
      return;
    }
    if (st) { st.style.display = "block"; st.style.color = "var(--m-sky)"; st.textContent = "جاري جلب وفك تشفير الخزنة..."; }
    try {
      const r = await fetch(WORKER + "/api/vault/load", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify(auth),
      });
      const res = await r.json().catch(() => ({}));
      if (!res || !res.ok) throw new Error((res && res.error) || "تعذر الوصول للخزنة");
      if (!res.found || !res.cipher) {
        if (st) { st.style.color = "var(--m-amber)"; st.textContent = "لا توجد نسخة محفوظة في الخزنة السحابية بعد."; }
        return;
      }
      const data = await decryptVaultObj(res.cipher, pw);
      if (Array.isArray(data.pages)) {
        const cur = typeof window.getSavedPages === "function" ? window.getSavedPages() : [];
        const byId = new Map();
        cur.forEach((p) => byId.set(p.id || (p.loginUrl + "|" + p.username), p));
        data.pages.forEach((p) => byId.set(p.id || (p.loginUrl + "|" + p.username), p));
        localStorage.setItem("sas4_saved_pages", JSON.stringify(Array.from(byId.values())));
      }
      if (data.waTemplate) localStorage.setItem("haron_wa_template", data.waTemplate);
      if (data.netName) localStorage.setItem("haron_sub_net_name", data.netName);
      if (data.supportPhone) localStorage.setItem("haron_sub_wa_phone", data.supportPhone);
      if (typeof window.renderSavedPagesUI === "function") window.renderSavedPagesUI();
      if (typeof window.renderEmbeddedPagesTab === "function") window.renderEmbeddedPagesTab();
      if (st) { st.style.color = "var(--m-green)"; st.textContent = `تمت استعادة ${(data.pages || []).length} صفحة بنجاح ✓`; }
      toast("تمت استعادة جميع صفحاتك المشفّرة ✓");
    } catch (e) {
      if (st) { st.style.color = "var(--m-red)"; st.textContent = "كلمة سر الخزنة غير صحيحة أو تعذر فك التشفير."; }
    }
  }

  // ===========================================================================
  // 8) صندوق طلبات المشتركين (تجديد كاش/دين + بلاغات انقطاع من تطبيق المشتركين)
  // ===========================================================================
  let _pendingSubReqsCount = 0;

  async function pollSubRequestsBadge() {
    try {
      const auth = await getCloudAuth();
      if (!auth.phone) return;
      const r = await fetch(WORKER + "/api/sub/agent/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({ ...auth, action: "list" }),
      });
      const res = await r.json().catch(() => ({}));
      if (res && res.ok) {
        _pendingSubReqsCount = Number(res.pendingCount || 0);
        const b = document.getElementById("hproReqBadge");
        if (b) {
          b.textContent = _pendingSubReqsCount > 0 ? String(_pendingSubReqsCount) : "";
          b.style.display = _pendingSubReqsCount > 0 ? "inline-flex" : "none";
        }
      }
    } catch (_) {}
  }

  async function openSubRequestsModal() {
    openProModal("طلبات المشتركين (تجديد وصيانة)", "الطلبات الواردة مباشرة من تطبيق المشتركين (HARON NET)", `
      <div id="hproReqsBody" style="text-align:center;color:var(--m-muted);padding:24px">جاري تحميل الطلبات الواردة...</div>
    `);
    const body = document.getElementById("hproReqsBody");
    const auth = await getCloudAuth();
    if (!auth.phone) {
      if (body) body.innerHTML = `<div class="box">فعّل اشتراكك السحابي وزامن تطبيق المشتركين لاستقبال الطلبات.</div>`;
      return;
    }
    try {
      const r = await fetch(WORKER + "/api/sub/agent/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({ ...auth, action: "list" }),
      });
      const res = await r.json().catch(() => ({}));
      if (!res || !res.ok) throw new Error((res && res.error) || "تعذر جلب الطلبات");
      const items = Array.isArray(res.items) ? res.items : [];
      _pendingSubReqsCount = Number(res.pendingCount || 0);
      pollSubRequestsBadge();

      if (!items.length) {
        body.style.textAlign = "right";
        body.innerHTML = `<div class="box" style="text-align:center;color:var(--m-muted);padding:22px">
          لا توجد طلبات تجديد أو صيانة واردة من المشتركين حالياً.<br>
          <span style="font-size:11.5px">كود شبكتك الحالي: <b dir="ltr" style="color:var(--m-sky)">${esc(res.agentCode || "—")}</b></span>
        </div>`;
        return;
      }

      const kindLabel = (k) => k === "renew_debt" ? "طلب تجديد (دين)" : (k === "outage" ? "بلاغ انقطاع" : (k === "support" ? "دعم فني" : "طلب تجديد (كاش)"));
      body.style.textAlign = "right";
      body.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
          <span style="font-size:12px;color:var(--m-muted)">المعلّقة: <b>${res.pendingCount || 0}</b></span>
          <button type="button" class="btn btn-sm btn-ghost" style="width:auto" onclick="window.HaronProSuite.clearDoneRequests()">مسح المكتملة</button>
        </div>
        ${items.map((x) => {
          const isPend = x.status === "pending";
          const stCol = x.status === "approved" ? "var(--m-green)" : (x.status === "rejected" ? "var(--m-red)" : "var(--m-amber)");
          const stTxt = x.status === "approved" ? "مكتمل" : (x.status === "rejected" ? "مرفوض" : "قيد الانتظار");
          const dt = x.createdAt ? new Date(x.createdAt).toLocaleString("en-GB", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }) : "";
          return `<div class="box" style="margin-bottom:8px">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px">
              <b style="font-size:13.5px;color:var(--m-text)">${esc(x.fullName || x.username)}</b>
              <span style="font-size:11px;font-weight:700;color:${stCol}">${stTxt}</span>
            </div>
            <div style="font-size:12px;color:var(--m-sky);margin-bottom:4px">${kindLabel(x.kind)}${x.plan ? " · " + esc(x.plan) : ""}</div>
            ${x.note ? `<div style="font-size:12px;color:var(--m-text-sub);margin-bottom:6px">${esc(x.note)}</div>` : ""}
            <div style="font-size:11px;color:var(--m-muted);margin-bottom:8px" dir="ltr">${esc(x.username)} · ${dt}</div>
            ${isPend ? `<div style="display:flex;gap:6px">
              <button type="button" class="btn btn-sm btn-green" style="flex:1" onclick="window.HaronProSuite.handleSubRequest('${esc(x.id)}','approved','${esc(x.username)}')">موافقة وفتح المشترك</button>
              <button type="button" class="btn btn-sm btn-ghost" style="width:auto;color:var(--m-red)" onclick="window.HaronProSuite.handleSubRequest('${esc(x.id)}','rejected','')">رفض</button>
            </div>` : ""}
          </div>`;
        }).join("")}
      `;
    } catch (e) {
      if (body) body.innerHTML = `<div class="box" style="color:var(--m-red)">${esc(e.message || e)}</div>`;
    }
  }

  async function handleSubRequest(id, status, username) {
    const auth = await getCloudAuth();
    await fetch(WORKER + "/api/sub/agent/requests", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ ...auth, action: "update", id, status }),
    }).catch(() => {});
    toast(status === "approved" ? "تمت الموافقة على الطلب ✓" : "تم رفض الطلب");
    if (status === "approved" && username) {
      const sub = getSubs().find((s) => String(s.username || "").toLowerCase() === username.toLowerCase());
      if (sub && typeof window.openDetails === "function") {
        closeProModal();
        window.openDetails(sub.id);
        return;
      }
    }
    openSubRequestsModal();
  }

  async function clearDoneRequests() {
    const auth = await getCloudAuth();
    await fetch(WORKER + "/api/sub/agent/requests", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ ...auth, action: "clear_done" }),
    }).catch(() => {});
    openSubRequestsModal();
  }

  // ===========================================================================
  // 9) المساعد التنفيذي الحي داخل تبويب AI (تحليل فوري من بيانات شبكتك)
  // ===========================================================================
  function runLiveAiCommand(cmd) {
    const out = document.getElementById("hproAiExecOut");
    if (!out) return;
    const subs = getSubs();
    const q = String(cmd || "").trim().toLowerCase();

    if (!subs.length) {
      out.innerHTML = `<div class="bento-ai-msg bot">لم تُحمّل قائمة المشتركين بعد — اضغط تحديث في الشاشة الرئيسية أولاً.</div>`;
      return;
    }

    if (q.includes("ديون") || q.includes("مدين") || q === "cmd_debts") {
      const top = subs.filter((s) => Number(s.loan || 0) > 0).sort((a, b) => b.loan - a.loan);
      const sum = top.reduce((a, x) => a + Number(x.loan || 0), 0);
      out.innerHTML = `<div class="bento-ai-msg bot">
        <b>تحليل الديون الحي (${top.length} مدين · الإجمالي ${esc(fmtIqd(sum))})</b>
        ${top.slice(0, 8).map((s) => `<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid var(--m-divider)">
          <span onclick="window.openDetails && window.openDetails(${Number(s.id)})" style="cursor:pointer;color:var(--m-sky);font-weight:700">${esc(s.fullName || s.username)}</span>
          <b style="color:var(--m-amber)" dir="ltr">${esc(fmtIqd(s.loan))}</b>
        </div>`).join("") || "<div>لا توجد ديون مسجلة حالياً.</div>"}
        <div style="margin-top:8px"><button type="button" class="btn btn-sm btn-ghost" onclick="window.HaronProSuite.exportCsv('debt')">تصدير كشف الديون (Excel)</button></div>
      </div>`;
      return;
    }

    if (q.includes("ينته") || q.includes("قارب") || q.includes("باجر") || q.includes("باچر") || q === "cmd_expiring") {
      const exp = subs.filter((s) => s.isActive && Number(s.days || 0) <= 3).sort((a, b) => a.days - b.days);
      out.innerHTML = `<div class="bento-ai-msg bot">
        <b>المشتركون الذين تنتهي اشتراكاتهم خلال 3 أيام (${exp.length})</b>
        ${exp.slice(0, 10).map((s) => `<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid var(--m-divider)">
          <span onclick="window.openDetails && window.openDetails(${Number(s.id)})" style="cursor:pointer;color:var(--m-sky);font-weight:700">${esc(s.fullName || s.username)}</span>
          <span style="color:var(--m-amber);font-weight:700">متبقي ${Math.max(0, Number(s.days || 0))} يوم</span>
        </div>`).join("") || "<div>ممتاز! لا يوجد مشترك ينتهي خلال 3 أيام.</div>"}
        <div style="margin-top:8px;display:flex;gap:6px">
          <button type="button" class="btn btn-sm btn-green" style="flex:1" onclick="typeof openWebWhatsAppQueueModal==='function'&&openWebWhatsAppQueueModal('expiring')">إرسال تذكير واتساب</button>
          <button type="button" class="btn btn-sm btn-ghost" style="flex:1" onclick="window.HaronProSuite.exportCsv('expiring')">تصدير Excel</button>
        </div>
      </div>`;
      return;
    }

    if (q.includes("عطل") || q.includes("انقطاع") || q.includes("رادار") || q.includes("fat") || q === "cmd_radar") {
      const rep = analyzeRadar();
      const worst = rep.groups.slice(0, 5);
      out.innerHTML = `<div class="bento-ai-msg bot">
        <b>تقرير رادار الشبكة (${rep.onlineNow} متصل من ${rep.activeNow} فعّال)</b>
        ${worst.map((g) => `<div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid var(--m-divider)">
          <span>${esc(g.name)}</span>
          <b style="color:${g.healthPct < 50 ? "var(--m-red)" : "var(--m-green)"}">${g.healthPct}% (${g.online}/${g.active})</b>
        </div>`).join("")}
        <div style="margin-top:8px"><button type="button" class="btn btn-sm btn-ghost" onclick="window.HaronProSuite.openRadarModal()">فتح رادار الأعطال الكامل</button></div>
      </div>`;
      return;
    }

    if (q.includes("باقة") || q.includes("باقات") || q.includes("توزيع") || q === "cmd_profiles") {
      const map = new Map();
      subs.forEach((s) => {
        const p = s.profile || "غير محدد";
        map.set(p, (map.get(p) || 0) + 1);
      });
      const rows = Array.from(map.entries()).sort((a, b) => b[1] - a[1]).slice(0, 8);
      out.innerHTML = `<div class="bento-ai-msg bot">
        <b>توزيع الباقات الأكثر طلباً في شبكتك</b>
        ${rows.map(([name, cnt]) => `<div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid var(--m-divider)">
          <span>${esc(name)}</span>
          <b style="color:var(--m-sky)">${cnt} مشترك (${Math.round((cnt / subs.length) * 100)}%)</b>
        </div>`).join("")}
      </div>`;
      return;
    }

    if (q.includes("يوم") || q.includes("مال") || q.includes("كاش") || q === "cmd_today") {
      const t = getTodayTotals();
      const totalDebt = subs.reduce((a, x) => a + Number(x.loan || 0), 0);
      out.innerHTML = `<div class="bento-ai-msg bot">
        <b>ملخص الوضع المالي اليوم (${todayIso()})</b>
        <div>• كاش مسجّل اليوم: <b style="color:var(--m-green)" dir="ltr">${esc(fmtIqd(t.cash))}</b></div>
        <div>• دين مسجّل اليوم: <b style="color:var(--m-amber)" dir="ltr">${esc(fmtIqd(t.debt))}</b></div>
        <div>• إجمالي الديون القائمة بالشبكة: <b style="color:var(--m-amber)" dir="ltr">${esc(fmtIqd(totalDebt))}</b></div>
        <div style="margin-top:8px"><button type="button" class="btn btn-sm btn-ghost" onclick="window.HaronProSuite.openCashflowModal()">فتح صندوق اليومية</button></div>
      </div>`;
      return;
    }

    // بحث ذكي فوري بالاسم أو اليوزر إذا كتب المستخدم اسماً
    const matched = subs.filter((s) =>
      String(s.fullName || "").toLowerCase().includes(q) ||
      String(s.username || "").toLowerCase().includes(q) ||
      String(s.phone || "").includes(q)
    ).slice(0, 6);
    if (matched.length) {
      out.innerHTML = `<div class="bento-ai-msg bot">
        <b>نتائج مطابقة من شبكتك (${matched.length})</b>
        ${matched.map((s) => `<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid var(--m-divider)">
          <span onclick="window.openDetails && window.openDetails(${Number(s.id)})" style="cursor:pointer;color:var(--m-sky);font-weight:700">${esc(s.fullName || s.username)}</span>
          <span style="font-size:11.5px;color:var(--m-muted)">${s.isOnline ? "متصل" : (s.isActive ? "غير متصل" : "منتهي")} · ${Math.max(0, Number(s.days || 0))} يوم</span>
        </div>`).join("")}
      </div>`;
      return;
    }

    const activeCnt = subs.filter((s) => s.isActive).length;
    const onlineCnt = subs.filter((s) => s.isOnline).length;
    const expiredCnt = subs.length - activeCnt;
    out.innerHTML = `<div class="bento-ai-msg bot">
      <b>ملخص فوري لشبكتك (${getPortalMode().toUpperCase()})</b>
      <div>إجمالي المشتركين: <b>${subs.length}</b> · متصل الآن: <b style="color:var(--m-green)">${onlineCnt}</b> · منتهي: <b style="color:var(--m-red)">${expiredCnt}</b></div>
      <div style="font-size:11.5px;color:var(--m-muted);margin-top:5px">جرّب الأزرار السريعة بالأعلى أو اكتب اسم مشترك أو كلمة (ديون / ينتهون / أعطال / باقات / يومية).</div>
    </div>`;
  }

  function mountAiCopilotCard() {
    const aiPane = document.getElementById("bentoTabAi");
    if (!aiPane || document.getElementById("hproAiCopilotBox")) return;
    const box = document.createElement("div");
    box.id = "hproAiCopilotBox";
    box.className = "card";
    box.style.marginBottom = "12px";
    box.innerHTML = `
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">
        <span class="hset-ico-box sky" style="width:32px;height:32px;border-radius:10px">${SVG.spark}</span>
        <div>
          <b style="font-size:14px;color:var(--m-text);display:block">المساعد التنفيذي الحي لشبكتك</b>
          <span style="font-size:11px;color:var(--m-muted)">تحليل فوري من بياناتك الحية (الديون · المنتهون · الأعطال · الباقات)</span>
        </div>
      </div>
      <div class="bento-ai-chips" style="margin-bottom:8px">
        <button type="button" class="bento-ai-chip" onclick="window.HaronProSuite.ai('cmd_debts')">أكبر المدينين</button>
        <button type="button" class="bento-ai-chip" onclick="window.HaronProSuite.ai('cmd_expiring')">ينتهون خلال 3 أيام</button>
        <button type="button" class="bento-ai-chip" onclick="window.HaronProSuite.ai('cmd_radar')">فحص الأعطال</button>
        <button type="button" class="bento-ai-chip" onclick="window.HaronProSuite.ai('cmd_profiles')">توزيع الباقات</button>
        <button type="button" class="bento-ai-chip" onclick="window.HaronProSuite.ai('cmd_today')">ملخص اليوم المالي</button>
      </div>
      <div style="display:flex;gap:6px;margin-bottom:8px">
        <input id="hproAiCmdInp" type="text" placeholder="اسأل عن مشترك أو ديون أو أعطال..." style="flex:1;margin:0" onkeydown="if(event.key==='Enter'){window.HaronProSuite.ai(this.value);}">
        <button type="button" class="btn btn-sm" style="width:auto;padding:9px 14px" onclick="window.HaronProSuite.ai(document.getElementById('hproAiCmdInp')?.value)">تحليل</button>
      </div>
      <div id="hproAiExecOut"></div>
    `;
    aiPane.insertBefore(box, aiPane.firstChild);
  }

  // ===========================================================================
  // 10) التركيب الذكي على الرئيسية + المشتركين + الصفحات + تفاصيل المشترك
  // ===========================================================================
  // === HARON_PRO_HUB_FTTH_GATE_START ===
  function isFtthHubAllowed() {
    try { if (typeof window.isFtthMode === "function") return !!window.isFtthMode(); } catch (_) {}
    try { if (typeof getPortalMode === "function") return getPortalMode() === "ftth"; } catch (_) {}
    return document.documentElement.getAttribute("data-portal") === "ftth";
  }

  function syncHomeProHubVisibility() {
    const show = isFtthHubAllowed();
    const val = show ? "1" : "0";
    const hub = document.getElementById("hproHomeHubCard");
    if (hub) {
      if (hub.getAttribute("data-ftth-show") !== val) {
        hub.setAttribute("data-ftth-show", val);
      }
      const wantDisp = show ? "" : "none";
      if (hub.style.display !== wantDisp) hub.style.display = wantDisp;
    }
    const radar = document.getElementById("hproRadarAlertSlot");
    if (radar && !show && radar.style.display !== "none") {
      radar.style.display = "none";
    }
  }
  // === HARON_PRO_HUB_FTTH_GATE_END ===

  function paintHubSummary() {
    const cfSub = document.getElementById("hproCashSub");
    if (cfSub) {
      const t = getTodayTotals();
      cfSub.textContent = t.total > 0 ? fmtIqd(t.total) : "تقييد كاش / دين";
    }
  }

  function mountHomeProHub() {
    const tabHome = document.getElementById("bentoTabHome");
    if (!tabHome || document.getElementById("hproHomeHubCard")) return;
    const grid = tabHome.querySelector(".bento-home-grid");

    // 1) شريط رادار الأعطال (يختفي تماماً عندما تكون الشبكة سليمة)
    const radarBanner = document.createElement("div");
    radarBanner.id = "hproRadarAlertSlot";
    radarBanner.className = "card hpro-radar-alert";
    radarBanner.style.display = "none";

    // 2) بطاقة مركز القيادة الاحترافي
    const hub = document.createElement("div");
    hub.id = "hproHomeHubCard";
    hub.className = "card hpro-hub-card";
    hub.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;flex-wrap:wrap">
        <div style="display:flex;align-items:center;gap:8px">
          <span class="hset-ico-box sky" style="width:30px;height:30px;border-radius:9px">${SVG.spark}</span>
          <b style="font-size:14px;color:var(--m-text)">مركز القيادة الاحترافي</b>
        </div>
        <button type="button" class="btn btn-sm btn-ghost" style="width:auto;padding:5px 10px;font-size:11.5px;display:inline-flex;align-items:center;gap:5px;white-space:nowrap" onclick="window.HaronProSuite.openSubRequestsModal()">
          ${SVG.inbox}<span>طلبات المشتركين</span>
          <span id="hproReqBadge" style="display:none;background:var(--m-red);color:#fff;border-radius:99px;padding:1px 6px;font-size:10.5px;font-weight:800"></span>
        </button>
      </div>
      <div class="hpro-hub-grid">
        <button type="button" class="hpro-hub-btn" onclick="window.HaronProSuite.openRadarModal()">
          <span class="hpro-hub-ico sky">${SVG.radar}</span>
          <b>رادار الأعطال</b>
          <small>FAT والسكتر</small>
        </button>
        <button type="button" class="hpro-hub-btn" onclick="window.HaronProSuite.openCashflowModal()">
          <span class="hpro-hub-ico green">${SVG.cash}</span>
          <b>صندوق اليومية</b>
          <small id="hproCashSub">تقييد كاش / دين</small>
        </button>
        <button type="button" class="hpro-hub-btn" onclick="window.HaronProSuite.openReceiptModal()">
          <span class="hpro-hub-ico amber">${SVG.receipt}</span>
          <b>وصل واتساب</b>
          <small>صورة + طباعة</small>
        </button>
        <button type="button" class="hpro-hub-btn" onclick="window.HaronProSuite.openExportModal()">
          <span class="hpro-hub-ico sky">${SVG.excel}</span>
          <b>تصدير Excel</b>
          <small>CSV عربي سليم</small>
        </button>
      </div>
    `;

    if (grid && grid.parentElement === tabHome) {
      tabHome.insertBefore(radarBanner, grid);
      grid.insertAdjacentElement("afterend", hub);
    } else {
      tabHome.insertBefore(radarBanner, tabHome.firstChild);
      tabHome.appendChild(hub);
    }
    paintHubSummary();
  }

  function mountSubsExportChip() {
    const row = document.querySelector("#bentoTabSubs .bento-subs-filter-row");
    if (!row || document.getElementById("hproSubsExcelChip")) return;
    const btn = document.createElement("button");
    btn.id = "hproSubsExcelChip";
    btn.type = "button";
    btn.className = "bento-fchip";
    btn.style.color = "var(--m-green)";
    btn.textContent = "تصدير Excel";
    btn.onclick = () => openExportModal();
    row.appendChild(btn);
  }

  function mountPagesExtras() {
    const gsMount = document.getElementById("haronGlobalSearchMount");
    if (gsMount && !gsMount.dataset.mounted) {
      gsMount.dataset.mounted = "1";
      gsMount.innerHTML = `
        <div class="card" style="margin-bottom:10px">
          <div style="display:flex;align-items:center;gap:7px;margin-bottom:8px">
            <span style="color:var(--m-sky);display:inline-flex">${SVG.search}</span>
            <b style="font-size:13.5px;color:var(--m-text)">بحث شامل عبر جميع شركاتك المحفوظة</b>
          </div>
          <input type="text" placeholder="ابحث بالاسم أو اليوزر أو الهاتف عبر كل البوابات..." style="margin:0" oninput="window.HaronProSuite.globalSearch(this.value)">
          <div id="hproGlobalSearchRes" style="display:none;margin-top:8px"></div>
        </div>
      `;
    }

    const vMount = document.getElementById("haronCloudVaultMount");
    if (vMount && !vMount.dataset.mounted) {
      vMount.dataset.mounted = "1";
      vMount.innerHTML = `
        <button type="button" class="hset-action-row" style="margin-bottom:10px" onclick="window.HaronProSuite.openCloudVaultModal()">
          <span class="hset-ico-box sky">${SVG.vault}</span>
          <span class="hset-row-txt">
            <b>الخزنة السحابية المشفّرة للصفحات</b>
            <small>حفظ واستعادة جميع صفحاتك على الآيفون والكمبيوتر بكلمة سر (AES-256)</small>
          </span>
          <span class="hset-chev">‹</span>
        </button>
      `;
    }
  }

  // حقن زر «إصدار وصل واتساب / طباعة» تلقائياً داخل شاشة تفاصيل المشترك (SAS4 / FTTH / Earthlink)
  function injectReceiptIntoDetail(uid) {
    const sub = getSubs().find((s) => Number(s.id) === Number(uid));
    if (!sub) return;
    setTimeout(() => {
      const targets = [document.getElementById("ftthModalBody")].filter(Boolean);
      targets.forEach((box) => {
        if (!box.innerHTML.trim() || box.querySelector(".hpro-det-receipt-btn")) return;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn btn-sm btn-ghost hpro-det-receipt-btn";
        btn.style.cssText = "margin-bottom:10px;border-color:var(--m-green);color:var(--m-green);display:inline-flex;align-items:center;justify-content:center;gap:6px";
        btn.innerHTML = `${SVG.receipt}<span>إصدار وصل تجديد (واتساب / طباعة حرارية)</span>`;
        btn.onclick = () => openReceiptModal({
          username: sub.username,
          fullName: sub.fullName,
          phone: sub.phone,
          profile: sub.profile,
          expiration: sub.expiration,
          amount: sub.loan > 0 ? sub.loan : 35000,
          payType: sub.loan > 0 ? "دين" : "كاش",
        });
        box.insertBefore(btn, box.firstChild);
      });
    }, 180);
  }

  function hookAppEvents() {
    if (typeof window.renderList === "function" && !window.renderList.__hproWrapped) {
      const orig = window.renderList;
      const wrapped = function () {
        const res = orig.apply(this, arguments);
        setTimeout(() => {
          analyzeRadar();
          snapshotCurrentPortalForGlobalSearch();
          mountSubsExportChip();
        }, 80);
        return res;
      };
      wrapped.__hproWrapped = true;
      window.renderList = wrapped;
    }

    if (typeof window.openDetails === "function" && !window.openDetails.__hproWrapped) {
      const orig = window.openDetails;
      const wrapped = function (uid) {
        const res = orig.apply(this, arguments);
        injectReceiptIntoDetail(uid);
        return res;
      };
      wrapped.__hproWrapped = true;
      window.openDetails = wrapped;
    }
  }

  window.HaronProSuite = {
    syncHubVisibility: syncHomeProHubVisibility,
    closeModal: closeProModal,
    exportCsv: exportSubscribersCsv,
    openExportModal,
    openReceiptModal,
    onReceiptPickUser,
    redrawReceipt,
    shareReceiptImage,
    sendReceiptWhatsAppText,
    printThermalReceipt,
    saveReceiptToCashflow,
    openRadarModal,
    sendOutageAlert,
    openCashflowModal,
    submitCashQuick,
    globalSearch: runGlobalSearch,
    jumpToPortal,
    openCloudVaultModal,
    saveCloudVault,
    loadCloudVault,
    openSubRequestsModal,
    handleSubRequest,
    clearDoneRequests,
    ai: runLiveAiCommand,
    mountPagesExtras,
  };

  function boot() {
    setInterval(syncHomeProHubVisibility, 1000);
    mountHomeProHub();
    mountSubsExportChip();
    mountAiCopilotCard();
    mountPagesExtras();
    hookAppEvents();
    loadDynamicIspDirectory();
    setTimeout(() => {
      mountHomeProHub();
      mountSubsExportChip();
      mountAiCopilotCard();
      hookAppEvents();
      analyzeRadar();
      snapshotCurrentPortalForGlobalSearch();
      pollSubRequestsBadge();
    }, 700);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
