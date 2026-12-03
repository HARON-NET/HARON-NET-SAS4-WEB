// HARON NET PRO WEB — Theme Engine (Dark / Light / System) + Manager UI Polish
(function () {
  const THEME_KEY = "haron_mgr_theme_mode"; // "dark" | "light" | "system"

  function getThemeMode() {
    const v = localStorage.getItem(THEME_KEY);
    return (v === "light" || v === "system" || v === "dark") ? v : "dark";
  }

  function resolveEffectiveTheme(mode) {
    if (mode === "system") {
      return (window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches) ? "light" : "dark";
    }
    return mode === "light" ? "light" : "dark";
  }

  function applyTheme(mode) {
    const m = mode || getThemeMode();
    const eff = resolveEffectiveTheme(m);
    document.documentElement.setAttribute("data-theme", eff);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", eff === "light" ? "#EFF3F8" : "#080D14");
    const topBtn = document.getElementById("mgrQuickThemeBtn");
    if (topBtn) topBtn.textContent = eff === "light" ? "🌙" : "☀️";
    document.querySelectorAll(".mgr-theme-btn").forEach((b) => {
      b.classList.toggle("on", b.getAttribute("data-tmode") === m);
    });
  }

  window.haronSetThemeMode = function (mode) {
    localStorage.setItem(THEME_KEY, mode);
    applyTheme(mode);
  };

  window.haronToggleQuickTheme = function () {
    const eff = resolveEffectiveTheme(getThemeMode());
    window.haronSetThemeMode(eff === "light" ? "dark" : "light");
  };

  function injectThemeControls() {
    // 1) زر التبديل السريع في الشريط العلوي
    const grp = document.querySelector(".topbar .icon-grp");
    if (grp && !document.getElementById("mgrQuickThemeBtn")) {
      const btn = document.createElement("button");
      btn.id = "mgrQuickThemeBtn";
      btn.type = "button";
      btn.className = "icon-btn";
      btn.title = "تبديل المظهر داكن/فاتح";
      btn.onclick = () => window.haronToggleQuickTheme();
      grp.insertBefore(btn, grp.firstChild);
    }

    // 2) بطاقة اختيار المظهر (داكن / فاتح / تلقائي) داخل الإعدادات
    const settingsCard = document.querySelector("#settingsModal .card");
    if (settingsCard && !document.getElementById("mgrThemeSettingsBox")) {
      const box = document.createElement("div");
      box.id = "mgrThemeSettingsBox";
      box.className = "box";
      box.innerHTML = `
        <b style="font-size:14px;display:block;margin-bottom:3px">🎨 مظهر التطبيق</b>
        <div style="font-size:11.5px;color:var(--m-muted)">اختر الوضع المريح للعين مع حفظ تلقائي فوري</div>
        <div class="mgr-theme-seg">
          <button type="button" class="mgr-theme-btn" data-tmode="dark" onclick="haronSetThemeMode('dark')">🌙 داكن</button>
          <button type="button" class="mgr-theme-btn" data-tmode="light" onclick="haronSetThemeMode('light')">☀️ فاتح</button>
          <button type="button" class="mgr-theme-btn" data-tmode="system" onclick="haronSetThemeMode('system')">📱 تلقائي</button>
        </div>`;
      const firstBox = settingsCard.querySelector(".box");
      if (firstBox) settingsCard.insertBefore(box, firstBox);
      else settingsCard.appendChild(box);
    }

    // 3) إضافة بطاقة إيرثلنك إلى شبكة الشركات إن وُجدت (#haronCompanyCards)
    const compGrid = document.getElementById("haronCompanyCards");
    if (compGrid && !document.getElementById("haronCompEarthlinkBtn")) {
      const btn = document.createElement("button");
      btn.id = "haronCompEarthlinkBtn";
      btn.type = "button";
      btn.className = "btn btn-sm btn-ghost";
      btn.style.cssText = "text-align:right;padding:10px 12px;border-color:var(--m-border)";
      btn.innerHTML = `<div style="font-weight:800;color:var(--m-amber)">🌐 إيرثلنك</div><div style="font-size:11px;color:var(--m-muted)" dir="ltr">admin.earthlink.iq</div>`;
      btn.onclick = () => {
        if (typeof selectPortalPreset === "function") selectPortalPreset("earthlink");
        const cName = document.getElementById("customCompanyName");
        if (cName) cName.value = "إيرثلنك";
        localStorage.setItem("web_company_name", "إيرثلنك");
        document.querySelectorAll("#haronCompanyCards button").forEach((b) => { b.style.borderColor = "var(--m-border)"; });
        btn.style.borderColor = "var(--m-amber)";
      };
      compGrid.appendChild(btn);
    }

    applyTheme();
  }

  applyTheme();
  if (window.matchMedia) {
    window.matchMedia("(prefers-color-scheme: light)").addEventListener("change", () => {
      if (getThemeMode() === "system") applyTheme("system");
    });
  }
  window.addEventListener("DOMContentLoaded", () => setTimeout(injectThemeControls, 80));
  setTimeout(injectThemeControls, 450);
})();
