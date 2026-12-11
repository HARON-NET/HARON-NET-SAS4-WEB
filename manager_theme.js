// HARON NET PRO WEB — Theme Engine (Dark / Light / System) with Crisp SVG Icons
(function () {
  if (window.__haronThemeEngineBooted) return;
  window.__haronThemeEngineBooted = true;

  const THEME_KEY = "haron_mgr_theme_mode";
  const SVG_SUN = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"></path></svg>';
  const SVG_MOON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>';
  const SVG_AUTO = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="17" x2="12" y2="21"></line></svg>';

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
    if (document.documentElement.getAttribute("data-theme") !== eff) {
      document.documentElement.setAttribute("data-theme", eff);
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", eff === "light" ? "#F4F6F9" : "#090C12");
    ["mgrQuickThemeBtn", "loginThemeBtn"].forEach((id) => {
      const btn = document.getElementById(id);
      if (btn) btn.innerHTML = eff === "light" ? SVG_MOON : SVG_SUN;
    });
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
    const mount = document.getElementById("mgrThemeSettingsMount");
    const settingsCard = document.querySelector("#settingsModal .card");
    if (!document.getElementById("mgrThemeSettingsBox") && (mount || settingsCard)) {
      const box = document.createElement("div");
      box.id = "mgrThemeSettingsBox";
      box.className = "box";
      box.innerHTML = `
        <b style="font-size:14px;display:block;margin-bottom:3px;color:var(--m-text)">مظهر التطبيق</b>
        <div style="font-size:11.5px;color:var(--m-muted)">اختر الوضع المريح للعين مع حفظ تلقائي فوري</div>
        <div class="mgr-theme-seg">
          <button type="button" class="mgr-theme-btn" data-tmode="dark" onclick="haronSetThemeMode('dark')">${SVG_MOON}<span>داكن</span></button>
          <button type="button" class="mgr-theme-btn" data-tmode="light" onclick="haronSetThemeMode('light')">${SVG_SUN}<span>فاتح</span></button>
          <button type="button" class="mgr-theme-btn" data-tmode="system" onclick="haronSetThemeMode('system')">${SVG_AUTO}<span>تلقائي</span></button>
        </div>`;
      if (mount) {
        mount.innerHTML = "";
        mount.appendChild(box);
      } else {
        const firstBox = settingsCard.querySelector(".box");
        if (firstBox) settingsCard.insertBefore(box, firstBox);
        else settingsCard.appendChild(box);
      }
    }
    applyTheme();
  }

  applyTheme();
  if (window.matchMedia) {
    window.matchMedia("(prefers-color-scheme: light)").addEventListener("change", () => {
      if (getThemeMode() === "system") applyTheme("system");
    });
  }
  window.addEventListener("DOMContentLoaded", injectThemeControls, { once: true });
  setTimeout(injectThemeControls, 220);
})();
