// HARON NET PRO WEB — Bento 4-Tab Controller + Liquid Glass Dock + Swipe + Embedded AI
(function () {
  let currentTab = 0;
  const TAB_IDS = ["bentoTabHome", "bentoTabSubs", "bentoTabPages", "bentoTabAi"];
  const AI_KEY_STORE = "haron_web_gemini_key_v1";
  const AI_MODEL = "gemini-flash-lite-latest";
  const aiHistory = [];

  function syncDockVisibility() {
    const appView = document.getElementById("appView");
    const dock = document.getElementById("haronBottomNav");
    if (!appView || !dock) return;
    const shown = window.getComputedStyle(appView).display !== "none";
    dock.style.display = shown ? "flex" : "none";
  }

  // ترتيب التبويبات RTL: index 0 أقصى اليمين (الخانة 3 من اليسار)، index 3 أقصى اليسار (الخانة 0)
  function pillTranslatePercentForTab(idx) {
    return (3 - idx) * 100;
  }

  function updateBottomDockVisual(idx, customPct) {
    const pill = document.getElementById("haronBottomNavPill");
    if (pill) {
      const pct = typeof customPct === "number" ? customPct : pillTranslatePercentForTab(idx);
      pill.style.transform = `translateX(${pct}%)`;
      pill.classList.toggle("ai-mode", idx === 3 || pct < 45);
    }
    document.querySelectorAll("#haronBottomNav .haron-nav-item").forEach((b) => {
      const bi = Number(b.getAttribute("data-tab"));
      b.classList.toggle("on", bi === idx);
    });
  }

  function switchWebTab(idx) {
    const target = Math.max(0, Math.min(3, Number(idx || 0)));
    currentTab = target;
    TAB_IDS.forEach((id, i) => {
      const el = document.getElementById(id);
      if (el) el.classList.toggle("active", i === target);
    });
    updateBottomDockVisual(target);
    if (target === 2) renderEmbeddedPagesTab();
    if (target === 3) refreshEmbeddedAiHeader();
    try { window.scrollTo({ top: 0, behavior: "instant" }); } catch (_) { window.scrollTo(0, 0); }
  }
  window.switchWebTab = switchWebTab;

  // فلتر من بطاقات الرئيسية ينقل المستخدم فوراً إلى تبويب المشتركين مثل التطبيق
  window.haronHomeFilter = function (flt) {
    if (typeof window.setFilter === "function") window.setFilter(flt);
    syncFilterChips(flt);
    switchWebTab(1);
  };

  window.haronSubsChipFilter = function (flt) {
    if (typeof window.setFilter === "function") window.setFilter(flt);
    syncFilterChips(flt);
  };

  function syncFilterChips(flt) {
    document.querySelectorAll(".bento-fchip").forEach((c) => {
      c.classList.toggle("on", c.getAttribute("data-flt") === flt);
    });
  }

  // زر إضافة مشترك جديد الذكي حسب البوابة النشطة
  window.haronWebOpenAddSub = function () {
    if (typeof isFtthMode === "function" && isFtthMode()) {
      if (typeof openFtthOnboardingModal === "function") return openFtthOnboardingModal();
    }
    if (typeof isEarthlinkMode === "function" && isEarthlinkMode()) {
      if (typeof elOpenCreateUserModal === "function") return elOpenCreateUserModal();
    }
    if (typeof openCreateSasUserModal === "function") return openCreateSasUserModal();
    alert("افتح بوابة SAS4 أو FTTH أو إيرثلنك لإضافة مشترك جديد.");
  };

  // === سحب كبسولة الشريط السفلي بسلاسة (مطابق لتطبيق الأندرويد) ===
  function initDockDrag() {
    const dock = document.getElementById("haronBottomNav");
    const pill = document.getElementById("haronBottomNavPill");
    if (!dock || !pill || dock._dragInit) return;
    dock._dragInit = true;

    let dragging = false;
    let startX = 0;
    let liveIdx = currentTab;

    function tabFromClientX(clientX) {
      const rect = dock.getBoundingClientRect();
      const innerW = Math.max(1, rect.width - 12);
      const relFromLeft = Math.max(0, Math.min(innerW, clientX - rect.left - 6));
      const pctFromLeft = (relFromLeft / innerW) * 4; // 0..4
      const slotFromLeft = Math.max(0, Math.min(3, Math.floor(pctFromLeft)));
      const rtlIdx = 3 - slotFromLeft;
      const clampedPct = Math.max(0, Math.min(300, (pctFromLeft - 0.5) * 100));
      return { rtlIdx, clampedPct };
    }

    dock.addEventListener("pointerdown", (ev) => {
      startX = ev.clientX;
      dragging = false;
      liveIdx = currentTab;
      try { dock.setPointerCapture(ev.pointerId); } catch (_) {}
    });

    dock.addEventListener("pointermove", (ev) => {
      if (!dock.hasPointerCapture || !dock.hasPointerCapture(ev.pointerId)) return;
      if (!dragging && Math.abs(ev.clientX - startX) > 7) {
        dragging = true;
        pill.classList.add("dragging");
      }
      if (dragging) {
        const { rtlIdx, clampedPct } = tabFromClientX(ev.clientX);
        liveIdx = rtlIdx;
        updateBottomDockVisual(rtlIdx, clampedPct);
      }
    });

    function endDrag(ev) {
      if (dragging) {
        pill.classList.remove("dragging");
        dragging = false;
        switchWebTab(liveIdx);
      } else {
        const btn = ev.target && ev.target.closest ? ev.target.closest(".haron-nav-item") : null;
        if (btn) switchWebTab(Number(btn.getAttribute("data-tab") || 0));
      }
    }
    dock.addEventListener("pointerup", endDrag);
    dock.addEventListener("pointercancel", () => {
      pill.classList.remove("dragging");
      dragging = false;
      updateBottomDockVisual(currentTab);
    });
  }

  // === التنقل الانسيابي بالسحب يميناً ويساراً بين الواجهات الأربع ===
  function initViewportSwipe() {
    const vp = document.getElementById("bentoTabViewport");
    if (!vp || vp._swipeInit) return;
    vp._swipeInit = true;

    let sx = 0, sy = 0, active = false, horiz = false;

    function isHorizScrollable(el) {
      let cur = el;
      while (cur && cur !== vp) {
        if (cur.tagName === "INPUT" || cur.tagName === "TEXTAREA" || cur.tagName === "SELECT") return true;
        const st = window.getComputedStyle(cur);
        if ((st.overflowX === "auto" || st.overflowX === "scroll") && cur.scrollWidth > cur.clientWidth + 6) {
          return true;
        }
        cur = cur.parentElement;
      }
      return false;
    }

    vp.addEventListener("touchstart", (ev) => {
      if (ev.touches.length !== 1) return;
      if (isHorizScrollable(ev.target)) { active = false; return; }
      sx = ev.touches[0].clientX;
      sy = ev.touches[0].clientY;
      active = true;
      horiz = false;
    }, { passive: true });

    vp.addEventListener("touchmove", (ev) => {
      if (!active || ev.touches.length !== 1) return;
      const dx = ev.touches[0].clientX - sx;
      const dy = ev.touches[0].clientY - sy;
      if (!horiz) {
        if (Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx)) { active = false; return; }
        if (Math.abs(dx) > 18 && Math.abs(dx) > Math.abs(dy) * 1.25) horiz = true;
      }
      if (horiz) {
        const pane = document.getElementById(TAB_IDS[currentTab]);
        if (pane) {
          const damp = ((dx > 0 && currentTab >= 3) || (dx < 0 && currentTab <= 0)) ? 0.22 : 0.65;
          pane.style.transition = "none";
          pane.style.transform = `translateX(${dx * damp}px)`;
        }
      }
    }, { passive: true });

    vp.addEventListener("touchend", (ev) => {
      if (!active) return;
      const pane = document.getElementById(TAB_IDS[currentTab]);
      if (pane) {
        pane.style.transition = "transform 0.22s cubic-bezier(0.22,1,0.36,1)";
        pane.style.transform = "translateX(0px)";
        setTimeout(() => { if (pane) pane.style.transition = ""; }, 230);
      }
      if (horiz && ev.changedTouches && ev.changedTouches[0]) {
        const dx = ev.changedTouches[0].clientX - sx;
        if (dx > 58 && currentTab < 3) switchWebTab(currentTab + 1);
        else if (dx < -58 && currentTab > 0) switchWebTab(currentTab - 1);
      }
      active = false;
      horiz = false;
    }, { passive: true });
  }

  // === تبويب 2: الصفحات المحفوظة والتبديل السريع ===
  function renderEmbeddedPagesTab() {
    const host = document.getElementById("bentoPagesHost");
    if (!host) return;
    const curUser = localStorage.getItem("sas4_user") || "—";
    const curType = localStorage.getItem("sas4_portal_type") || "sas4";
    const curUrl = localStorage.getItem("sas4_login_url") || localStorage.getItem("sas4_api_base") || "—";
    const typeLbl = curType === "ftth" ? "FTTH الوطني" : (curType === "earthlink" ? "إيرثلنك" : "SAS4");

    let pages = [];
    try {
      const raw = localStorage.getItem("sas4_saved_pages_v1") || localStorage.getItem("sas4_saved_pages") || "[]";
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) pages = parsed;
    } catch (_) {}

    const esc = (s) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

    const listHtml = pages.length
      ? pages.map((p, idx) => {
          const isCur = String(p.user || "").toLowerCase() === curUser.toLowerCase() && (p.type || "sas4") === curType;
          const badgeCol = p.type === "ftth" ? "#34D399" : (p.type === "earthlink" ? "#FBBF24" : "#38BDF8");
          const badgeTxt = p.type === "ftth" ? "FTTH" : (p.type === "earthlink" ? "Earthlink" : "SAS4");
          return `<div class="box" style="display:flex;justify-content:space-between;align-items:center;gap:10px;border-color:${isCur ? badgeCol : "var(--m-border)"} !important;margin-bottom:8px">
            <div style="min-width:0;flex:1">
              <div style="display:flex;align-items:center;gap:6px">
                <b style="font-size:14px">${esc(p.user || p.name || "صفحة")}</b>
                <span style="font-size:10.5px;font-weight:800;padding:2px 8px;border-radius:99px;background:rgba(56,189,248,.12);color:${badgeCol}">${badgeTxt}</span>
                ${isCur ? '<span style="font-size:10.5px;color:#4ADE80;font-weight:800">● الحالية</span>' : ""}
              </div>
              <div style="font-size:11.5px;color:var(--m-muted);margin-top:3px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" dir="ltr">${esc(p.loginUrl || p.apiBase || "")}</div>
            </div>
            <button type="button" class="btn btn-sm" style="width:auto;padding:7px 14px" onclick="typeof switchToSavedPage==='function'?switchToSavedPage(${idx}):openPagesSwitcherModal()">${isCur ? "تحديث" : "دخول"}</button>
          </div>`;
        }).join("")
      : `<div class="box" style="text-align:center;color:var(--m-muted);font-size:13px">الصفحة الحالية محفوظة تلقائياً — اضغط زر «إدارة الصفحات وإضافة صفحة» أدناه لإضافة حسابات SAS4 أو FTTH أو إيرثلنك.</div>`;

    host.innerHTML = `
      <div class="box" style="border-color:rgba(56,189,248,.4) !important">
        <div style="font-size:12px;color:var(--m-muted)">البوابة النشطة حالياً</div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px">
          <b style="font-size:16px;color:var(--m-sky)">${esc(typeLbl)} · ${esc(curUser)}</b>
          <button type="button" class="btn btn-sm btn-ghost" style="width:auto;padding:5px 12px" onclick="refreshAll()">↻ تحديث</button>
        </div>
        <div style="font-size:11.5px;color:var(--m-muted);margin-top:4px;word-break:break-all" dir="ltr">${esc(curUrl)}</div>
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;margin:12px 2px 8px">
        <b style="font-size:14px">🌐 الصفحات والحسابات المحفوظة</b>
        <button type="button" class="btn btn-sm" style="width:auto;padding:6px 12px" onclick="if(typeof openPagesSwitcherModal==='function')openPagesSwitcherModal();else openSettingsModal()">+ إدارة / إضافة صفحة</button>
      </div>
      ${listHtml}

      <div class="box" style="margin-top:10px">
        <b style="font-size:13.5px;display:block;margin-bottom:8px">إجراءات سريعة</b>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
          <button type="button" class="btn btn-sm btn-ghost" onclick="openHistory()">📜 السجل المالي</button>
          <button type="button" class="btn btn-sm btn-ghost" onclick="openWebReferralModal()">🎁 المكافآت (+30 يوم)</button>
          <button type="button" class="btn btn-sm btn-ghost" onclick="openSupportChat()">💬 الدعم الفني</button>
          <button type="button" class="btn btn-sm btn-ghost" style="color:#FCA5A5" onclick="logout()">🚪 تسجيل الخروج</button>
        </div>
      </div>`;
  }
  window.renderEmbeddedPagesTab = renderEmbeddedPagesTab;

  // === تبويب 3: المساعد الذكي AI المدمج + دليل مفتاح Google AI Studio ===
  function getWebAiKey() {
    try { return (localStorage.getItem(AI_KEY_STORE) || "").trim(); } catch (_) { return ""; }
  }
  function saveWebAiKey(k) {
    try { localStorage.setItem(AI_KEY_STORE, String(k || "").trim()); } catch (_) {}
    refreshEmbeddedAiHeader();
  }

  function refreshEmbeddedAiHeader() {
    const st = document.getElementById("bentoAiKeyState");
    const inp = document.getElementById("bentoAiKeyInput");
    const k = getWebAiKey();
    if (st) {
      st.textContent = k ? "✓ مفتاح AI Studio مفعّل وجاهز" : "⚠ أضف مفتاح Google AI Studio لتشغيل المساعد";
      st.style.color = k ? "#4ADE80" : "#FBBF24";
    }
    if (inp && !inp.value && k) inp.value = k;
  }

  window.openWebAiKeyGuideModal = function () {
    let m = document.getElementById("webAiGuideModal");
    if (!m) {
      m = document.createElement("div");
      m.id = "webAiGuideModal";
      m.className = "modal-bg";
      m.style.zIndex = "90";
      m.onclick = (e) => { if (e.target === m) m.style.display = "none"; };
      m.innerHTML = `
        <div class="card" style="width:100%;max-width:440px;max-height:90vh;overflow-y:auto">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
            <b style="font-size:15.5px">🔑 دليل الحصول على مفتاح Google AI Studio</b>
            <button type="button" class="btn btn-sm btn-ghost" style="width:auto;padding:5px 11px" onclick="document.getElementById('webAiGuideModal').style.display='none'">إغلاق</button>
          </div>
          <div class="box" style="border-color:#38BDF8 !important">
            <b style="color:#38BDF8;font-size:13px">🌐 الرابط الرسمي المباشر (مجاني)</b>
            <div style="font-size:11.5px;color:var(--m-muted);margin:5px 0 9px;word-break:break-all" dir="ltr">https://aistudio.google.com/app/apikey</div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
              <a class="btn btn-sm" style="background:#38BDF8;color:#04131D;text-decoration:none;text-align:center" href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener">🌐 فتح صفحة المفاتيح</a>
              <button type="button" class="btn btn-sm btn-ghost" onclick="navigator.clipboard?.writeText('https://aistudio.google.com/app/apikey');this.textContent='✓ تم النسخ'">📋 نسخ الرابط</button>
            </div>
          </div>
          <div class="box"><b style="font-size:13px">الخطوة 1 · تسجيل الدخول</b><div style="font-size:12px;color:var(--m-muted);margin-top:4px">افتح الرابط أعلاه وسجّل الدخول بحساب Google (Gmail) ووافق على شروط الخدمة ثم اختر <b>Get API key</b>.</div></div>
          <div class="box"><b style="font-size:13px">الخطوة 2 · إنشاء مفتاح جديد</b><div style="font-size:12px;color:var(--m-muted);margin-top:4px">اضغط <b>+ Create API key</b> واختر مشروع Google Cloud الافتراضي ثم اضغط <b>Create key</b>.</div></div>
          <div class="box"><b style="font-size:13px">الخطوة 3 · نسخ المفتاح ولصقه هنا</b><div style="font-size:12px;color:var(--m-muted);margin-top:4px">انسخ المفتاح الذي يبدأ بـ <code dir="ltr">AIza...</code> والصقه أدناه لتشغيل المساعد الذكي فوراً.</div></div>
          <div class="box" style="border-color:#22C55E !important">
            <label>الصق مفتاح API هنا</label>
            <input id="webAiGuideKeyInp" type="text" dir="ltr" placeholder="AIzaSy..." value="${getWebAiKey()}">
            <button type="button" class="btn btn-green" onclick="const v=document.getElementById('webAiGuideKeyInp').value.trim();if(v.length<15){alert('أدخل مفتاح API صحيحاً');return;}window.saveWebAiKeyFromUi(v);document.getElementById('webAiGuideModal').style.display='none'">✓ حفظ وتفعيل المفتاح</button>
          </div>
        </div>`;
      document.body.appendChild(m);
    }
    const gi = document.getElementById("webAiGuideKeyInp");
    if (gi) gi.value = getWebAiKey();
    m.style.display = "flex";
  };

  window.saveWebAiKeyFromUi = function (val) {
    const k = String(val || (document.getElementById("bentoAiKeyInput")?.value) || "").trim();
    if (k.length < 15) { alert("يرجى إدخال مفتاح Google AI Studio صحيح."); return; }
    saveWebAiKey(k);
    const inp = document.getElementById("bentoAiKeyInput");
    if (inp) inp.value = k;
    const panel = document.getElementById("bentoAiKeyPanel");
    if (panel) panel.style.display = "none";
  };

  function appendAiBubble(role, txt) {
    const box = document.getElementById("bentoAiMsgs");
    if (!box) return;
    const d = document.createElement("div");
    d.className = "bento-ai-msg " + (role === "user" ? "user" : "bot");
    d.textContent = txt;
    box.appendChild(d);
    box.scrollTop = box.scrollHeight;
    return d;
  }

  function buildNetworkContextText() {
    const g = (id) => (document.getElementById(id)?.textContent || "—").trim();
    const subs = Array.isArray(window.allSubs) ? window.allSubs : [];
    const debtors = subs.filter(x => Number(x.loan || 0) > 0).slice(0, 12).map(x => `${x.fullName || x.username}: ${x.loan} IQD`).join(" | ");
    const expiring = subs.filter(x => x.isActive && x.days >= 0 && x.days <= 5).slice(0, 12).map(x => `${x.fullName || x.username} (${x.days} يوم)`).join(" | ");
    return [
      `أنت المساعد الذكي لمنصة HARON NET لإدارة وكلاء الإنترنت بالعربية باختصار ودقة.`,
      `إحصائيات الشبكة الحالية: الرصيد=${g("mBalance")}، الإجمالي=${g("mTotal")}، المتصلون=${g("mOnline")}، غير متصل=${g("mOffline")}، المنتهي=${g("mExpired")}، قرب الانتهاء=${g("mExpiring")}، عدد المدينين=${g("mDebtCount")}، إجمالي الديون=${g("mDebtTotal")}.`,
      debtors ? `أبرز المدينين: ${debtors}` : "",
      expiring ? `مشتركون قرب الانتهاء: ${expiring}` : ""
    ].filter(Boolean).join("\n");
  }

  window.sendWebAiPrompt = async function (presetText) {
    const inp = document.getElementById("bentoAiPromptInp");
    const q = String(presetText || (inp && inp.value) || "").trim();
    if (!q) return;
    const key = getWebAiKey();
    if (!key) {
      window.openWebAiKeyGuideModal();
      return;
    }
    if (inp && !presetText) inp.value = "";
    appendAiBubble("user", q);
    const waitEl = appendAiBubble("bot", "✦ جاري التحليل...");
    aiHistory.push({ role: "user", parts: [{ text: q }] });

    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(AI_MODEL)}:generateContent?key=${encodeURIComponent(key)}`;
      const r = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: buildNetworkContextText() }] },
          contents: aiHistory.slice(-10)
        })
      });
      const j = await r.json().catch(() => ({}));
      const reply = j?.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("").trim();
      if (r.ok && reply) {
        if (waitEl) waitEl.textContent = reply;
        aiHistory.push({ role: "model", parts: [{ text: reply }] });
      } else {
        const err = j?.error?.message || `HTTP ${r.status}`;
        if (waitEl) waitEl.textContent = "✕ تعذر الرد: " + err;
      }
    } catch (e) {
      if (waitEl) waitEl.textContent = "✕ خطأ اتصال: " + (e.message || e);
    }
  };

  // === مراقبة تغيير الرصيد لتنسيق IQD بشكل مطابق للتطبيق ===
  function hookBalanceDisplay() {
    const balEl = document.getElementById("mBalance");
    const unitEl = document.getElementById("bentoBalUnit");
    if (!balEl || !unitEl || balEl._obsHooked) return;
    balEl._obsHooked = true;
    const check = () => {
      const t = (balEl.textContent || "").trim();
      unitEl.style.display = /IQD|USD|\$/i.test(t) ? "none" : "inline";
    };
    new MutationObserver(check).observe(balEl, { childList: true, characterData: true, subtree: true });
    check();
  }

  function boot() {
    syncDockVisibility();
    initDockDrag();
    initViewportSwipe();
    hookBalanceDisplay();
    updateBottomDockVisual(currentTab);
    refreshEmbeddedAiHeader();

    const appView = document.getElementById("appView");
    if (appView) {
      new MutationObserver(syncDockVisibility).observe(appView, { attributes: true, attributeFilter: ["style", "class"] });
    }
  }

  if (document.readyState === "loading") {
    window.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
  setTimeout(boot, 350);
})();
