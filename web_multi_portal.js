/* HARON NET Web — Multi-Portal Scoped Engine, Picker Modal & Per-Company Hero Balances (Phase 2 & 3) */
(function () {
  const K_SEL = "sas4_multi_selection_v1";
  const K_VAULT = "sas4_multi_vault_v1";
  let _heroExpanded = false;
  let _multiReqGen = 0;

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
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (_) {}
  }

  function esc(s) {
    return String(s || "")
      .replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function extractHost(url) {
    return String(url || "").trim().replace(/^https?:\/\//i, "").split("/")[0].split("?")[0].toLowerCase();
  }

  function pageIdOf(loginUrl, username) {
    return (extractHost(loginUrl) + "|" + String(username || "").trim()).toLowerCase();
  }

  function detectPortalType(loginUrl, explicitType) {
    const t = String(explicitType || "").toLowerCase();
    if (t === "ftth" || t === "earthlink" || t === "ram_radius" || t === "sas4") return t;
    const u = String(loginUrl || "").toLowerCase();
    if (u.includes("ftth.iq")) return "ftth";
    if (u.includes("earthlink.iq")) return "earthlink";
    if (u.includes("ram-r.com")) return "ram_radius";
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
        ? Array.from(new Set(next.pageIds.map((x) => String(x || "").trim().toLowerCase()).filter(Boolean)))
        : cur.pageIds
    };
    writeJson(K_SEL, merged);
    return merged;
  }

  function addPageToSelection(pageId) {
    const clean = String(pageId || "").trim().toLowerCase();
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

  function getSavedPagesSafe() {
    let list = [];
    try {
      if (typeof window.getSavedPages === "function") list = window.getSavedPages() || [];
      else list = readJson("sas4_saved_pages", []);
    } catch (_) {}
    if (!Array.isArray(list)) list = [];
    return list.map((p) => {
      const loginUrl = String(p.loginUrl || p.apiBase || "").trim();
      const username = String(p.username || p.user || "").trim();
      const id = String(p.id || pageIdOf(loginUrl, username)).toLowerCase();
      return Object.assign({}, p, { id, loginUrl, username, portalType: detectPortalType(loginUrl, p.portalType || p.type) });
    }).filter((p) => p.loginUrl && p.username);
  }

  function resolveCompanyName(loginUrl, pType) {
    if (typeof window.__haronResolveCompanyName === "function") {
      return window.__haronResolveCompanyName(loginUrl, pType);
    }
    const u = String(loginUrl || "").toLowerCase();
    if (u.includes("nbtel.iq")) return "NBtel";
    if (u.includes("sas.jt.iq")) return "الجزيرة تيليكوم";
    if (u.includes("sas.otto-isp.com")) return "Otto ISP";
    if (u.includes("192.168.255.246")) return "هالة سات";
    if (u.includes("al-khafaji.ram-r.com")) return "الخفاجي (Ram)";
    if (pType === "ram_radius" || u.includes("ram-r.com")) return "Ram Radius";
    if (pType === "ftth" || u.includes("ftth.iq")) return "الوطني FTTH";
    if (pType === "earthlink" || u.includes("earthlink.iq")) return "إيرثلنك";
    return extractHost(loginUrl) || "SAS4";
  }

  function captureActiveSession() {
    if (getState().enabled) return "";
    const loginUrl = (localStorage.getItem("sas4_login_url") || localStorage.getItem("sas4_api_base") || "").trim();
    const username = (localStorage.getItem("sas4_user") || "").trim();
    if (!loginUrl || !username) return "";
    const portalType = detectPortalType(loginUrl, localStorage.getItem("sas4_portal_type"));
    const id = pageIdOf(loginUrl, username);
    const balEl = document.getElementById("bentoHeroBalance") || document.getElementById("mBalance");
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
    const balEl = document.getElementById("bentoHeroBalance") || document.getElementById("mBalance");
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

  function proxyBaseUrl() {
    let p = (localStorage.getItem("sas4_proxy") || "").trim().replace(/\/+$/, "");
    if (!/^https?:\/\//i.test(p)) p = "https://flat-flower-e68bsas4-proxy.haronmardin.workers.dev";
    return p;
  }

  async function scopedProxyCall(method, targetUrl, obj, token) {
    const h = { "Accept": "application/json, text/plain, */*", "X-Target-Url": String(targetUrl || "").trim() };
    if (token) h["Authorization"] = "Bearer " + token;
    let body;
    if (method === "POST" || method === "PUT") {
      h["Content-Type"] = "application/json; charset=utf-8";
      body = obj && typeof window.encSas === "function" ? JSON.stringify({ payload: await window.encSas(obj) }) : "{}";
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 14000);
    try {
      const res = await fetch(proxyBaseUrl() + "/proxy", { method, headers: h, body, signal: ctrl.signal, cache: "no-store" });
      clearTimeout(timer);
      const text = await res.text();
      let json = null; try { json = JSON.parse(text); } catch (_) {}
      return { ok: res.ok, status: res.status, text, json };
    } catch (e) {
      clearTimeout(timer);
      return { ok: false, status: 0, text: e.message || "تعذر الاتصال", json: null };
    }
  }

  async function scopedSasLogin(page) {
    const cleanUrl = String(page.loginUrl || "").trim();
    const host = extractHost(cleanUrl);
    const origin = /^https?:\/\//i.test(cleanUrl) ? new URL(cleanUrl).origin : ("https://" + host);
    const candidates = [
      [cleanUrl, page.apiBase || (origin + "/admin/api/index.php/api")],
      [origin + "/admin/api/index.php/api/login", origin + "/admin/api/index.php/api"],
      [origin + "/api.php?action=login", origin + "/admin/api/index.php/api"]
    ];
    for (const [epLogin, epApi] of candidates) {
      const r = await scopedProxyCall("POST", epLogin, { username: page.username, password: page.password, language: "ar" }, "");
      if (r.ok && r.json && r.json.token) {
        const apiBase = (r.json.api_base || epApi || "").replace(/\/+$/, "");
        saveVaultEntry(page.id, { token: r.json.token, apiBase, loginUrl: cleanUrl, username: page.username, portalType: "sas4" });
        return { ok: true, token: r.json.token, apiBase };
      }
    }
    return { ok: false, token: "", apiBase: "" };
  }

  async function fetchOneSas4Scoped(page, compName, entry) {
    let token = (entry && entry.token) || "";
    let apiBase = ((entry && entry.apiBase) || page.apiBase || "").replace(/\/+$/, "");
    if (!token && page.password) {
      const lg = await scopedSasLogin(page);
      if (lg.ok) { token = lg.token; apiBase = lg.apiBase; }
    }
    if (!token || !apiBase) {
      return {
        account: {
          pageId: page.id, companyName: compName, portalType: "sas4", username: page.username, host: extractHost(page.loginUrl),
          balanceRaw: (entry && entry.balanceRaw) || "—",
          totalUsers: Number((entry && entry.totalUsers) || 0), activeUsers: Number((entry && entry.activeUsers) || 0),
          onlineUsers: Number((entry && entry.onlineUsers) || 0), expiredUsers: Number((entry && entry.expiredUsers) || 0),
          ok: !!(entry && entry.cachedSubs && entry.cachedSubs.length), fromCache: true, error: "أعد الدخول لتحديث هذه الصفحة"
        },
        subs: (entry && entry.cachedSubs) || []
      };
    }

    const reqSas = (m, ep, body) => scopedProxyCall(m, apiBase + "/" + ep.replace(/^\/+/, ""), body, token);
    let rBal = await reqSas("GET", "widgetData/internal/wd_balance", null);
    if (!rBal.ok && (rBal.status === 401 || rBal.status === 403) && page.password) {
      const lg = await scopedSasLogin(page);
      if (lg.ok) {
        token = lg.token;
        apiBase = lg.apiBase;
        rBal = await scopedProxyCall("GET", apiBase + "/widgetData/internal/wd_balance", null, token);
      }
    }
    const [rUsers, rOnline] = await Promise.all([
      scopedProxyCall("POST", apiBase + "/index/user", {
        page: 1, count: 500,
        columns: ["idx","username","firstname","lastname","expiration","parent_username","name","loan_balance","traffic","remaining_days"],
        connection: -1, profile_id: -1, parent_id: -1, sub_users: true, mac: "", direction: "asc", sortBy: "username", search: ""
      }, token),
      scopedProxyCall("POST", apiBase + "/index/online", {
        page: 1, count: 500, sortBy: null, direction: "asc", search: "",
        columns: ["id","username","framedipaddress","callingstationid","acctsessiontime","acctinputoctets","acctoutputoctets"]
      }, token)
    ]);

    const om = {};
    if (rOnline.ok && rOnline.json && Array.isArray(rOnline.json.data)) {
      rOnline.json.data.forEach((x) => {
        const uid = x.user_details && Number(x.user_details.id);
        if (uid > 0) {
          om[uid] = {
            rad: x.radacctid || x.id || 0,
            ip: x.framedipaddress || "",
            mac: x.callingstationid || "",
            nas: (x.nas_details && x.nas_details.shortname) || "",
            uptime: Number(x.acctsessiontime || 0)
          };
        }
      });
    }

    let subs = (entry && entry.cachedSubs) || [];
    if (rUsers.ok && rUsers.json && Array.isArray(rUsers.json.data)) {
      subs = rUsers.json.data.map((u) => {
        const id = Number(u.id);
        const fn = (u.firstname && u.firstname !== "فارغ") ? u.firstname : "";
        const ln = u.lastname || "";
        const fullName = (fn + " " + ln).trim() || u.username || "—";
        const lv = om[id];
        return {
          id, username: u.username || "", fullName, initial: fullName.trim().charAt(0) || "م",
          profile: (u.profile_details && u.profile_details.name) || u.profile_name || "—",
          expiration: u.expiration || "—", days: Number(u.remaining_days || 0),
          isOnline: Number(u.online_status) === 1 || !!lv, isActive: !!(u.status && u.status.status),
          traffic: (u.daily_traffic_details && u.daily_traffic_details.traffic) || 0,
          loan: Number(u.loan_balance || 0),
          rad: lv ? lv.rad : 0, ip: lv ? lv.ip : "", mac: lv ? lv.mac : "", nas: lv ? lv.nas : "",
          uptime: lv ? lv.uptime : 0, dn: 0, up: 0,
          phone: String(u.phone || u.mobile || u.phone_number || "").trim(),
          address: String(u.address || "").trim(), fat: String(u.fat || "").trim(),
          sourcePageId: page.id, sourceCompanyName: compName, sourcePortalType: "sas4"
        };
      });
    }

    const balRaw = (rBal.ok && rBal.json && rBal.json.data !== undefined)
      ? String(rBal.json.data)
      : ((entry && entry.balanceRaw) || "—");
    const ok = rBal.ok || (rUsers.ok && rUsers.json && Array.isArray(rUsers.json.data));
    const totalUsers = subs.length;
    const activeUsers = subs.filter((s) => s.isActive || s.isActiveStatus).length;
    const onlineUsers = subs.filter((s) => s.isOnline).length;
    const expiredUsers = subs.filter((s) => !(s.isActive || s.isActiveStatus)).length;

    if (ok) {
      saveVaultEntry(page.id, {
        token, apiBase, balanceRaw: balRaw, totalUsers, activeUsers, onlineUsers, expiredUsers,
        cachedSubs: subs.slice(0, 600)
      });
    }

    return {
      account: {
        pageId: page.id, companyName: compName, portalType: "sas4", username: page.username, host: extractHost(page.loginUrl),
        balanceRaw: balRaw, totalUsers, activeUsers, onlineUsers, expiredUsers,
        ok, fromCache: false, error: ok ? "" : "تعذر الاتصال"
      },
      subs
    };
  }

  function buildMergedSnapshot(pages, accountsById, subsById) {
    const accounts = [];
    const mergedSubs = [];
    const seen = new Set();

    pages.forEach((p) => {
      const acc = accountsById[p.id];
      if (acc) accounts.push(acc);
      const list = subsById[p.id] || [];
      const compName = acc ? acc.companyName : resolveCompanyName(p.loginUrl, p.portalType);
      list.forEach((s) => {
        const key = `${p.id}|${s.id != null ? s.id : s.username}`;
        if (seen.has(key)) return;
        seen.add(key);
        mergedSubs.push(Object.assign({}, s, {
          sourcePageId: p.id,
          sourceCompanyName: compName,
          sourcePortalType: p.portalType,
          compositeKey: key
        }));
      });
    });

    const totalUsers = mergedSubs.length || accounts.reduce((a, x) => a + Number(x.totalUsers || 0), 0);
    const activeUsers = mergedSubs.length ? mergedSubs.filter((s) => s.isActive || s.isActiveStatus).length : accounts.reduce((a, x) => a + Number(x.activeUsers || 0), 0);
    const onlineUsers = mergedSubs.length ? mergedSubs.filter((s) => s.isOnline).length : accounts.reduce((a, x) => a + Number(x.onlineUsers || 0), 0);
    const expiredUsers = mergedSubs.length ? mergedSubs.filter((s) => !(s.isActive || s.isActiveStatus)).length : accounts.reduce((a, x) => a + Number(x.expiredUsers || 0), 0);
    const expiringUsers = mergedSubs.filter((s) => (s.isActive || s.isActiveStatus) && Number(s.days) <= 3).length;
    const offlineUsers = Math.max(0, activeUsers - onlineUsers);
    const debtors = mergedSubs.filter((s) => Number(s.loan || 0) > 0);
    const debtTotal = debtors.reduce((acc, s) => acc + Number(s.loan || 0), 0);

    return {
      accounts,
      heroBalanceRows: buildHeroBalanceRows(accounts),
      mergedSubs,
      totalUsers, activeUsers, onlineUsers, offlineUsers, expiredUsers, expiringUsers,
      debtCount: debtors.length, debtTotal
    };
  }

  function applySnapshotToDom(snap, done) {
    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    renderHeroBalanceRows(snap.heroBalanceRows, (row) => {
      const pages = getSavedPagesSafe();
      const idx = pages.findIndex((p) => p.id === row.pageId);
      if (idx >= 0 && typeof window.__haronHomeSwitchPage === "function") {
        setState({ enabled: false });
        renderHeroBalanceRows(null);
        window.__haronHomeSwitchPage(idx, null);
      }
    });
    setTxt("mTotal", snap.totalUsers);
    setTxt("mOnline", snap.onlineUsers);
    setTxt("mOffline", snap.offlineUsers);
    setTxt("mActive", snap.activeUsers);
    setTxt("mExpired", snap.expiredUsers);
    setTxt("mExpiring", snap.expiringUsers);
    setTxt("mDebtCount", snap.debtCount);
    setTxt("mDebtTotal", Math.round(snap.debtTotal).toLocaleString("en-US") + " IQD");

    const pill = document.getElementById("livePill");
    if (pill) {
      const okCnt = snap.accounts.filter((a) => a.ok).length;
      pill.textContent = done ? `● متعدد (${okCnt}/${snap.accounts.length})` : "● جاري التحديث...";
      pill.classList.remove("off");
    }

    const elTools = document.getElementById("bentoEarthlinkToolsCard");
    if (elTools) elTools.style.display = "none";

    window.allSubs = snap.mergedSubs;
    if (typeof window.renderList === "function") window.renderList();
    if (typeof window.renderHomePortalSwitcher === "function") window.renderHomePortalSwitcher();
  }

  async function refreshMultiPortal() {
    const st = getState();
    const allSaved = getSavedPagesSafe();
    const picked = allSaved.filter((p) => st.pageIds.includes(p.id));
    if (!st.enabled || picked.length < 2) {
      setState({ enabled: false });
      renderHeroBalanceRows(null);
      return false;
    }

    const gen = ++_multiReqGen;
    const vault = getVault();
    const accountsById = {};
    const subsById = {};

    picked.forEach((p) => {
      const compName = resolveCompanyName(p.loginUrl, p.portalType);
      const entry = vault[p.id] || {};
      const subs = Array.isArray(entry.cachedSubs) ? entry.cachedSubs : [];
      accountsById[p.id] = {
        pageId: p.id, companyName: compName, portalType: p.portalType, username: p.username, host: extractHost(p.loginUrl),
        balanceRaw: entry.balanceRaw || "—",
        totalUsers: Number(entry.totalUsers || subs.length || 0),
        activeUsers: Number(entry.activeUsers || 0),
        onlineUsers: Number(entry.onlineUsers || 0),
        expiredUsers: Number(entry.expiredUsers || 0),
        ok: true, fromCache: true, error: ""
      };
      subsById[p.id] = subs;
    });

    applySnapshotToDom(buildMergedSnapshot(picked, accountsById, subsById), false);

    await Promise.allSettled(picked.map(async (p) => {
      const compName = resolveCompanyName(p.loginUrl, p.portalType);
      const entry = getVault()[p.id] || {};
      if (p.portalType === "sas4") {
        const res = await fetchOneSas4Scoped(p, compName, entry);
        if (gen !== _multiReqGen || !getState().enabled) return;
        accountsById[p.id] = res.account;
        subsById[p.id] = res.subs;
      } else {
        // FTTH / Earthlink: قراءة آمنة من الخزنة المحفوظة دون تداخل كوكيز المتصفح
        const hasCache = !!(entry && (entry.balanceRaw || (entry.cachedSubs && entry.cachedSubs.length)));
        accountsById[p.id] = Object.assign({}, accountsById[p.id], {
          fromCache: !hasCache,
          ok: true
        });
      }
      applySnapshotToDom(buildMergedSnapshot(picked, accountsById, subsById), false);
    }));

    if (gen === _multiReqGen && getState().enabled) {
      applySnapshotToDom(buildMergedSnapshot(picked, accountsById, subsById), true);
    }
    return true;
  }

  function exitMultiMode() {
    setState({ enabled: false });
    renderHeroBalanceRows(null);
    if (typeof window.renderHomePortalSwitcher === "function") window.renderHomePortalSwitcher();
  }

  function openMultiPickerModal() {
    captureActiveSession();
    const pages = getSavedPagesSafe();
    if (!pages.length) {
      if (typeof window.__haronHomeAddPage === "function") window.__haronHomeAddPage();
      return;
    }

    const st = getState();
    const validIds = new Set(pages.map((p) => p.id));
    const prev = st.pageIds.filter((id) => validIds.has(id));
    const checked = new Set(prev.length ? prev : pages.map((p) => p.id));

    let modal = document.getElementById("haronMultiCompanyModal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "haronMultiCompanyModal";
      modal.className = "modal-bg";
      modal.addEventListener("click", (e) => { if (e.target === modal) modal.style.display = "none"; });
      document.body.appendChild(modal);
    }

    function renderModal() {
      const allOn = checked.size === pages.length;
      const doneLbl = checked.size === 0 ? "تم" : (checked.size === 1 ? "تم (شركة واحدة)" : `تم (${checked.size} شركات)`);

      const rowsHtml = pages.map((p, idx) => {
        const comp = resolveCompanyName(p.loginUrl, p.portalType);
        const badge = p.portalType === "ftth" ? "FTTH" : (p.portalType === "earthlink" ? "Earthlink" : (p.portalType === "ram_radius" ? "Ram Radius" : "SAS4"));
        const on = checked.has(p.id);
        return `
          <button type="button" class="m3-mp-row${on ? " on" : ""}" data-mp-idx="${idx}">
            <span class="m3-hp-mono ${esc(p.portalType)}">${esc(comp.slice(0, 2))}</span>
            <span class="m3-mp-info">
              <span class="m3-mp-top"><b>${esc(comp)}</b><span class="m3-mp-tag ${esc(p.portalType)}">${badge}</span></span>
              <small dir="ltr">${esc(p.username)} · ${esc(extractHost(p.loginUrl))}</small>
            </span>
            <span class="m3-mp-chk${on ? " on" : ""}">${on ? "✓" : ""}</span>
          </button>`;
      }).join("");

      modal.style.display = "flex";
      modal.innerHTML = `
        <div class="card m3-sheet-box m3-mp-sheet">
          <div class="m3-mp-hd">
            <div>
              <b>اختيار الشركات للعرض</b>
              <small>حدّد شركتين أو أكثر لعرضها معاً أو شركة واحدة</small>
            </div>
            <button type="button" class="m3-mp-allbtn" id="mpToggleAllBtn">${allOn ? "إلغاء الكل" : "تحديد الكل"}</button>
          </div>
          <div class="m3-mp-list">${rowsHtml}</div>
          <button type="button" class="m3-mp-addbtn" id="mpAddCompanyBtn">+ تسجيل دخول لشركة جديدة</button>
          <div class="m3-mp-foot">
            <button type="button" class="m3-mp-done" id="mpDoneBtn" ${checked.size === 0 ? "disabled" : ""}>${doneLbl}</button>
            <button type="button" class="m3-mp-cancel" id="mpCancelBtn">إلغاء</button>
          </div>
        </div>`;

      modal.querySelectorAll(".m3-mp-row[data-mp-idx]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const p = pages[Number(btn.getAttribute("data-mp-idx"))];
          if (!p) return;
          if (checked.has(p.id)) checked.delete(p.id); else checked.add(p.id);
          renderModal();
        });
      });

      document.getElementById("mpToggleAllBtn")?.addEventListener("click", () => {
        if (checked.size === pages.length) checked.clear();
        else pages.forEach((p) => checked.add(p.id));
        renderModal();
      });

      document.getElementById("mpAddCompanyBtn")?.addEventListener("click", () => {
        if (checked.size) setState({ pageIds: Array.from(checked) });
        modal.style.display = "none";
        if (typeof window.__haronHomeAddPage === "function") window.__haronHomeAddPage();
      });

      document.getElementById("mpCancelBtn")?.addEventListener("click", () => {
        modal.style.display = "none";
      });

      document.getElementById("mpDoneBtn")?.addEventListener("click", async () => {
        const picked = pages.filter((p) => checked.has(p.id));
        if (!picked.length) return;
        modal.style.display = "none";
        if (picked.length === 1) {
          setState({ enabled: false, pageIds: [picked[0].id] });
          renderHeroBalanceRows(null);
          const idx = pages.findIndex((x) => x.id === picked[0].id);
          if (idx >= 0 && typeof window.__haronHomeSwitchPage === "function") {
            await window.__haronHomeSwitchPage(idx, null);
          }
        } else {
          setState({ enabled: true, pageIds: picked.map((x) => x.id) });
          await refreshMultiPortal();
        }
      });
    }

    renderModal();
  }

  window.__haronOpenSubSmart = async function (uid, sourcePageId) {
    const cleanId = String(sourcePageId || "").trim().toLowerCase();
    const curId = pageIdOf(localStorage.getItem("sas4_login_url") || localStorage.getItem("sas4_api_base") || "", localStorage.getItem("sas4_user") || "");
    if (!getState().enabled || !cleanId || cleanId === curId) {
      if (typeof window.openDetails === "function") window.openDetails(uid);
      return;
    }
    const pages = getSavedPagesSafe();
    const idx = pages.findIndex((p) => p.id === cleanId);
    if (idx >= 0 && typeof window.__haronHomeSwitchPage === "function") {
      exitMultiMode();
      await window.__haronHomeSwitchPage(idx, null);
      setTimeout(() => { if (typeof window.openDetails === "function") window.openDetails(uid); }, 450);
    } else if (typeof window.openDetails === "function") {
      window.openDetails(uid);
    }
  };

  window.HaronMultiPortal = {
    getState,
    setState,
    addPageToSelection,
    getVault,
    saveVaultEntry,
    captureActiveSession,
    buildHeroBalanceRows,
    renderHeroBalanceRows,
    refreshMultiPortal,
    exitMultiMode,
    openMultiPickerModal,
    pageIdOf,
    detectPortalType
  };

  window.addEventListener("DOMContentLoaded", () => {
    setTimeout(async () => {
      if (typeof window.refreshAll === "function" && !window.refreshAll.__haronMultiWrapped) {
        const origRefresh = window.refreshAll;
        const wrapped = async function () {
          if (typeof window.haronAssertLicenseForApi === "function" && !(await window.haronAssertLicenseForApi())) return;
          if (getState().enabled) return refreshMultiPortal();
          return origRefresh.apply(this, arguments);
        };
        wrapped.__haronMultiWrapped = true;
        window.refreshAll = wrapped;
      }
      if (getState().enabled) {
        if (typeof window.haronIsLicenseAllowed === "function" && !(await window.haronIsLicenseAllowed())) return;
        refreshMultiPortal();
      } else {
        captureActiveSession();
      }
    }, 650);
    setInterval(captureActiveSession, 15000);
  });
})();
