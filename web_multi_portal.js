/* HARON NET Web — Multi-Portal Scoped Session Vault & Per-Company Hero Balances (Phase 1) */
(function () {
  const K_SEL = "sas4_multi_selection_v1";
  const K_VAULT = "sas4_multi_vault_v1";
  let _heroExpanded = false;

  function readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed != null ? parsed : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function writeJson(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (_) {}
  }

  function esc(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function extractHost(url) {
    return String(url || "")
      .trim()
      .replace(/^https?:\/\//i, "")
      .split("/")[0]
      .split("?")[0]
      .toLowerCase();
  }

  function pageIdOf(loginUrl, username) {
    return (extractHost(loginUrl) + "|" + String(username || "").trim()).toLowerCase();
  }

  function detectPortalType(loginUrl, explicitType) {
    const t = String(explicitType || "").toLowerCase();
    if (t === "ftth" || t === "earthlink" || t === "sas4") return t;
    const u = String(loginUrl || "").toLowerCase();
    if (u.includes("ftth.iq")) return "ftth";
    if (u.includes("earthlink.iq")) return "earthlink";
    return "sas4";
  }

  function getState() {
    const st = readJson(K_SEL, { enabled: false, pageIds: [] });
    return {
      enabled: !!st.enabled,
      pageIds: Array.isArray(st.pageIds) ? st.pageIds.filter(Boolean) : []
    };
  }

  function setState(next) {
    const cur = getState();
    const merged = {
      enabled: next && typeof next.enabled === "boolean" ? next.enabled : cur.enabled,
      pageIds: next && Array.isArray(next.pageIds)
        ? Array.from(new Set(next.pageIds.map((x) => String(x || "").trim()).filter(Boolean)))
        : cur.pageIds
    };
    writeJson(K_SEL, merged);
    return merged;
  }

  function addPageToSelection(pageId) {
    const clean = String(pageId || "").trim();
    if (!clean) return getState();
    const st = getState();
    if (!st.pageIds.includes(clean)) {
      st.pageIds.push(clean);
      writeJson(K_SEL, st);
    }
    return st;
  }

  function getVault() {
    const v = readJson(K_VAULT, {});
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  }

  function saveVaultEntry(pageId, patch) {
    const id = String(pageId || "").trim().toLowerCase();
    if (!id) return;
    const vault = getVault();
    vault[id] = Object.assign({}, vault[id] || {}, patch || {}, { updatedAt: Date.now() });
    writeJson(K_VAULT, vault);
  }

  function captureActiveSession() {
    if (getState().enabled) return "";
    const loginUrl = (localStorage.getItem("sas4_login_url") || localStorage.getItem("sas4_api_base") || "").trim();
    const username = (localStorage.getItem("sas4_user") || "").trim();
    if (!loginUrl || !username) return "";
    const portalType = detectPortalType(loginUrl, localStorage.getItem("sas4_portal_type"));
    const id = pageIdOf(loginUrl, username);
    const balEl = document.getElementById("bentoHeroBalance") || document.getElementById("balVal");
    const balRaw = balEl ? String(balEl.textContent || "").replace(/\s+/g, " ").trim() : "";
    const subs = Array.isArray(window.allSubs) ? window.allSubs : [];
    const patch = {
      id,
      loginUrl,
      apiBase: (localStorage.getItem("sas4_api_base") || "").trim(),
      username,
      portalType,
      token: (localStorage.getItem("sas4_token") || "").trim(),
      ftthRefresh: (localStorage.getItem("ftth_refresh_token") || "").trim(),
      ftthAccountId: (localStorage.getItem("ftth_account_id") || "").trim(),
      elCookies: (localStorage.getItem("el_cookies") || "").trim()
    };
    if (balRaw && balRaw !== "—") patch.balanceRaw = balRaw;
    if (subs.length) {
      patch.totalUsers = subs.length;
      patch.activeUsers = subs.filter((s) => s && (s.isActive || s.isActiveStatus)).length;
      patch.onlineUsers = subs.filter((s) => s && s.isOnline).length;
      patch.expiredUsers = subs.filter((s) => s && !(s.isActive || s.isActiveStatus)).length;
      patch.cachedSubs = subs.slice(0, 600).map((s) => Object.assign({}, s, { sourcePageId: id }));
    }
    saveVaultEntry(id, patch);
    return id;
  }

  function formatCleanBalance(raw) {
    const s = String(raw || "").trim();
    if (!s || s === "—") return "—";
    return s.replace(/د\.ع/g, "IQD").replace(/\s+/g, " ").trim();
  }

  function buildHeroBalanceRows(accounts) {
    const freq = {};
    (accounts || []).forEach((a) => {
      const k = String((a && a.companyName) || "").trim().toLowerCase();
      freq[k] = (freq[k] || 0) + 1;
    });
    return (accounts || []).map((a) => {
      const name = String(a.companyName || a.host || "شركة").trim();
      const dup = (freq[name.toLowerCase()] || 0) > 1;
      const cleanBal = formatCleanBalance(a.balanceRaw);
      const statusState = !a.ok ? "error" : (a.fromCache ? "cached" : "live");
      const balanceText = cleanBal !== "—"
        ? cleanBal
        : (!a.ok ? "تعذر الاتصال" : (a.fromCache ? "جاري التحديث..." : "—"));
      return {
        pageId: a.pageId,
        companyName: name,
        username: String(a.username || ""),
        showUsername: dup && !!a.username,
        portalType: a.portalType || "sas4",
        balanceText,
        statusState,
        errorText: a.error || ""
      };
    });
  }

  function renderHeroBalanceRows(rows, onRowClick) {
    const balEl = document.getElementById("bentoHeroBalance");
    if (!balEl || !balEl.parentElement) return;
    let box = document.getElementById("bentoHeroMultiBalances");
    if (!box) {
      box = document.createElement("div");
      box.id = "bentoHeroMultiBalances";
      box.className = "m3-hero-multi-bals";
      balEl.insertAdjacentElement("afterend", box);
    }
    const heroCard = balEl.closest(".bento-hero-card, .bento-hero, #bentoHeroCard") || balEl.parentElement;
    const lblEl = heroCard ? heroCard.querySelector(".bento-hero-lbl, [data-hero-title]") : null;

    if (!Array.isArray(rows) || !rows.length) {
      box.style.display = "none";
      box.innerHTML = "";
      balEl.style.display = "";
      if (lblEl && lblEl.dataset.origHeroTitle) lblEl.textContent = lblEl.dataset.origHeroTitle;
      return;
    }

    if (lblEl) {
      if (!lblEl.dataset.origHeroTitle) lblEl.dataset.origHeroTitle = lblEl.textContent || "الرصيد الحالي";
      lblEl.textContent = `أرصدة الشركات (${rows.length})`;
    }
    balEl.style.display = "none";
    box.style.display = "flex";

    const visible = (!_heroExpanded && rows.length > 4) ? rows.slice(0, 4) : rows;
    const rowsHtml = visible.map((r, i) => `
      <div class="m3-hmb-row" data-hmb-idx="${i}">
        <span class="m3-hmb-dot ${esc(r.statusState)}"></span>
        <span class="m3-hmb-name">
          <b>${esc(r.companyName)}</b>
          ${r.showUsername ? `<small dir="ltr">${esc(r.username)}</small>` : ""}
        </span>
        <b class="m3-hmb-bal${r.statusState === "error" && r.balanceText === "تعذر الاتصال" ? " err" : ""}" dir="ltr">${esc(r.balanceText)}</b>
      </div>
    `).join("");

    const toggleHtml = rows.length > 4
      ? `<button type="button" class="m3-hmb-toggle" id="bentoHeroMultiToggle">${_heroExpanded ? "طي القائمة ▴" : `عرض بقية الشركات (+${rows.length - 4}) ▾`}</button>`
      : "";

    box.innerHTML = rowsHtml + toggleHtml;

    if (typeof onRowClick === "function") {
      box.querySelectorAll(".m3-hmb-row[data-hmb-idx]").forEach((el) => {
        el.addEventListener("click", (ev) => {
          ev.stopPropagation();
          const item = visible[Number(el.getAttribute("data-hmb-idx"))];
          if (item) onRowClick(item);
        });
      });
    }
    const togBtn = document.getElementById("bentoHeroMultiToggle");
    if (togBtn) {
      togBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        _heroExpanded = !_heroExpanded;
        renderHeroBalanceRows(rows, onRowClick);
      });
    }
  }

  function buildCachedSnapshot(pages, resolveCompanyName) {
    const vault = getVault();
    const accounts = [];
    const mergedSubs = [];
    const seen = new Set();

    (pages || []).forEach((p) => {
      const pUrl = String(p.loginUrl || p.apiBase || "");
      const pUser = String(p.username || p.user || "");
      const pId = String(p.id || pageIdOf(pUrl, pUser)).toLowerCase();
      const pType = detectPortalType(pUrl, p.portalType || p.type);
      const compName = typeof resolveCompanyName === "function" ? resolveCompanyName(pUrl, pType) : extractHost(pUrl);
      const entry = vault[pId] || {};
      const subs = Array.isArray(entry.cachedSubs) ? entry.cachedSubs : [];
      const rawBal = entry.balanceRaw || "—";

      accounts.push({
        pageId: pId,
        companyName: compName,
        portalType: pType,
        username: pUser,
        host: extractHost(pUrl),
        balanceRaw: rawBal,
        totalUsers: Number(entry.totalUsers || subs.length || 0),
        activeUsers: Number(entry.activeUsers || 0),
        onlineUsers: Number(entry.onlineUsers || 0),
        expiredUsers: Number(entry.expiredUsers || 0),
        ok: true,
        fromCache: true,
        error: ""
      });

      subs.forEach((s) => {
        const key = `${pId}|${s.id != null ? s.id : s.username}`;
        if (seen.has(key)) return;
        seen.add(key);
        mergedSubs.push(Object.assign({}, s, {
          sourcePageId: pId,
          sourceCompanyName: compName,
          sourcePortalType: pType,
          compositeKey: key
        }));
      });
    });

    mergedSubs.sort((a, b) => (Number(!!b.isOnline) - Number(!!a.isOnline)) || (Number(!!(b.isActive || b.isActiveStatus)) - Number(!!(a.isActive || a.isActiveStatus))));
    return {
      accounts,
      heroBalanceRows: buildHeroBalanceRows(accounts),
      mergedSubs,
      totalUsers: mergedSubs.length || accounts.reduce((acc, a) => acc + a.totalUsers, 0),
      activeUsers: mergedSubs.length ? mergedSubs.filter((s) => s.isActive || s.isActiveStatus).length : accounts.reduce((acc, a) => acc + a.activeUsers, 0),
      onlineUsers: mergedSubs.length ? mergedSubs.filter((s) => s.isOnline).length : accounts.reduce((acc, a) => acc + a.onlineUsers, 0),
      expiredUsers: mergedSubs.length ? mergedSubs.filter((s) => !(s.isActive || s.isActiveStatus)).length : accounts.reduce((acc, a) => acc + a.expiredUsers, 0)
    };
  }

  window.HaronMultiPortal = {
    getState,
    setState,
    addPageToSelection,
    getVault,
    saveVaultEntry,
    captureActiveSession,
    buildHeroBalanceRows,
    renderHeroBalanceRows,
    buildCachedSnapshot,
    pageIdOf,
    detectPortalType
  };

  window.addEventListener("DOMContentLoaded", () => {
    setTimeout(captureActiveSession, 1200);
    setInterval(captureActiveSession, 15000);
  });
})();
