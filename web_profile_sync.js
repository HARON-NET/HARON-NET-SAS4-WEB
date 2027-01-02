/* HARON NET Web — Automatic Cross-Platform Profile Sync (Web <-> Android)
   Pull-First + Per-Item LWW + Tombstones + Account Isolation */
(function () {
  if (window.__haronProfileSyncBooted) return;
  window.__haronProfileSyncBooted = true;

  const WORKER = "https://haron-sas4-lic.haronmardin.workers.dev";
  const META_KEY = "haron_profile_sync_meta_v1";
  const MP_IDS_KEY = "pageIds";
  const MIN_PULL_MS = 15000;

  let syncBusy = false;
  let applyingCloud = false;
  let lastPullMs = 0;
  let pushTimer = null;
  let lastKnownAgent = "";
  let lastLocalDigest = "";

  function readJson(k, fb) {
    try {
      const r = localStorage.getItem(k);
      if (!r) return fb;
      const p = JSON.parse(r);
      return p != null ? p : fb;
    } catch (_) { return fb; }
  }
  function writeJson(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {}
  }

  function loadMeta() {
    const m = readJson(META_KEY, {});
    return {
      lastAgentId: String(m.lastAgentId || ""),
      pulledAgents: (m.pulledAgents && typeof m.pulledAgents === "object") ? m.pulledAgents : {},
      pageTs: (m.pageTs && typeof m.pageTs === "object") ? m.pageTs : {},
      deletedPages: (m.deletedPages && typeof m.deletedPages === "object") ? m.deletedPages : {},
      settingsTs: (m.settingsTs && typeof m.settingsTs === "object") ? m.settingsTs : {},
      settingsHashes: (m.settingsHashes && typeof m.settingsHashes === "object") ? m.settingsHashes : {},
      dirty: !!m.dirty
    };
  }
  function saveMeta(m) { writeJson(META_KEY, m); }

  function hostOf(url) {
    try { return new URL(/^https?:\/\//i.test(url) ? url : "https://" + url).host.toLowerCase(); }
    catch (_) { return String(url || "").trim().replace(/^https?:\/\//i, "").split(/[/?#]/)[0].toLowerCase(); }
  }
  function detectType(url, exp) {
    const t = String(exp || "").toLowerCase();
    if (t === "ftth" || t === "earthlink" || t === "ram_radius" || t === "sas4") return t;
    const u = String(url || "").toLowerCase();
    if (u.includes("ftth.iq")) return "ftth";
    if (u.includes("earthlink.iq")) return "earthlink";
    if (u.includes("ram-r.com")) return "ram_radius";
    return "sas4";
  }
  function pageIdOf(url, user) {
    return (hostOf(url) + "|" + String(user || "").trim()).toLowerCase();
  }
  function webPhoneKeyFor(loginUrl, username) {
    const h = String(loginUrl || "default").replace(/[^a-z0-9]/gi, "_");
    const u = String(username || "u").replace(/[^a-z0-9]/gi, "_");
    return `haron_sub_phones_${h}_${u}`;
  }

  function getAuthCreds() {
    const ls = window.localStorage;
    let token = ls.getItem("lic_cloud_token") || ls.getItem("cloud_token") || "";
    let phone = ls.getItem("lic_cloud_phone") || ls.getItem("cloud_phone") || "";
    let key = ls.getItem("lic_cloud_key") || ls.getItem("cloud_key") || "";
    let deviceId = ls.getItem("lic_device_id") || ls.getItem("sas4_device_id") || "";
    try {
      if (window.Sas4License && typeof window.Sas4License.getStatus === "function") {
        const st = window.Sas4License.getStatus();
        if (st) {
          if (!phone && st.phone) phone = st.phone;
          if (!token && st.token) token = st.token;
          if (!key && st.key) key = st.key;
        }
      }
    } catch (_) {}
    token = String(token).trim();
    phone = String(phone).trim();
    key = String(key).trim();
    deviceId = String(deviceId).trim();
    const agentId = (phone || (token.length > 16 ? ("tok_" + token.slice(-12)) : "")).toLowerCase();
    return { token, phone, key, deviceId, agentId };
  }

  function readLocalPages() {
    let arr = [];
    try {
      arr = (typeof window.getSavedPages === "function") ? (window.getSavedPages() || []) : readJson("sas4_saved_pages", []);
    } catch (_) { arr = []; }
    if (!Array.isArray(arr)) arr = [];
    const byId = {};
    arr.forEach((p) => {
      if (!p || typeof p !== "object") return;
      const lu = String(p.loginUrl || p.apiBase || "").trim();
      const us = String(p.username || p.user || "").trim();
      if (!lu || !us) return;
      const id = String(p.id || pageIdOf(lu, us)).trim().toLowerCase();
      const pt = detectType(lu, p.portalType || p.type);
      const h = hostOf(lu);
      byId[id] = {
        id,
        host: h,
        loginUrl: lu,
        apiBase: String(p.apiBase || ""),
        username: us,
        password: String(p.password || ""),
        portalType: pt,
        lastUsed: Number(p.lastUsed || p.ts || 1)
      };
    });
    const curUrl = (localStorage.getItem("sas4_login_url") || "").trim();
    const curUser = (localStorage.getItem("sas4_user") || "").trim();
    const curPass = localStorage.getItem("sas4_pass") || "";
    if (curUrl && curUser) {
      const cid = pageIdOf(curUrl, curUser);
      if (!byId[cid]) {
        byId[cid] = {
          id: cid,
          host: hostOf(curUrl),
          loginUrl: curUrl,
          apiBase: localStorage.getItem("sas4_api_base") || "",
          username: curUser,
          password: curPass,
          portalType: detectType(curUrl, localStorage.getItem("sas4_portal_type")),
          lastUsed: Date.now()
        };
      } else if (!byId[cid].password && curPass) {
        byId[cid].password = curPass;
      }
    }
    return Object.values(byId);
  }

  function writeLocalPagesRaw(list) {
    const formatted = list.slice(0, 25).map((p) => {
      const pt = detectType(p.loginUrl, p.portalType);
      const h = p.host || hostOf(p.loginUrl);
      return {
        id: String(p.id || pageIdOf(p.loginUrl, p.username)).toLowerCase(),
        label: (pt === "ftth" ? "FTTH • " : pt === "earthlink" ? "EL • " : pt === "ram_radius" ? "RAM • " : "") + h,
        host: h,
        loginUrl: p.loginUrl,
        apiBase: p.apiBase || "",
        username: p.username,
        password: p.password || "",
        portalType: pt,
        ts: Number(p.lastUsed || p.updatedAt || Date.now())
      };
    });
    writeJson("sas4_saved_pages", formatted);
    try { if (typeof window.renderSavedPagesUI === "function") window.renderSavedPagesUI(); } catch (_) {}
    try { if (typeof window.renderEmbeddedPagesTab === "function") window.renderEmbeddedPagesTab(); } catch (_) {}
    try {
      if (typeof window.haronRefreshHomePortalSwitcher === "function") window.haronRefreshHomePortalSwitcher();
      else window.dispatchEvent(new CustomEvent("haron:pages-synced"));
    } catch (_) {}
  }

  function collectLocalSettings() {
    const out = {};
    const ls = localStorage;
    const tm = ls.getItem("haron_mgr_theme_mode");
    if (tm === "light" || tm === "dark" || tm === "system") out.themeMode = tm;

    const wd = ls.getItem("haron_wa_days_thresh");
    if (wd != null && wd !== "") {
      const n = parseInt(wd, 10);
      if (n >= 1 && n <= 14) out.waExpiringDays = n;
    }
    const waAg = (ls.getItem("haron_wa_agent_name") || "").trim();
    if (waAg) out.waAgentName = waAg;
    const waExp = (ls.getItem("haron_wa_exp_tpl") || "").trim();
    if (waExp) out.waTplExpiring = waExp;
    const waRen = (ls.getItem("haron_wa_ren_tpl") || "").trim();
    if (waRen) out.waTplRenewal = waRen;

    const sn = (ls.getItem("haron_sub_net_name") || "").trim();
    if (sn) out.subNetName = sn;
    const sw = (ls.getItem("haron_sub_wa_phone") || "").trim();
    if (sw) out.subWaPhone = sw;
    const sc = (ls.getItem("haron_sub_call_phone") || "").trim();
    if (sc) out.subCallPhone = sc;

    const mpRaw = ls.getItem("sas4_multi_selection_v1");
    if (mpRaw) {
      const mp = readJson("sas4_multi_selection_v1", null);
      if (mp && typeof mp === "object") {
        const arr = Array.isArray(mp[MP_IDS_KEY]) ? mp[MP_IDS_KEY]
          : (Array.isArray(mp.ids) ? mp.ids : (Array.isArray(mp.selectedIds) ? mp.selectedIds : []));
        out.multiPortal = {
          enabled: !!mp.enabled,
          ids: arr.map((x) => String(x).toLowerCase())
        };
      }
    }

    const curUrl = (ls.getItem("sas4_login_url") || "").trim();
    const curUser = (ls.getItem("sas4_user") || "").trim();
    if (curUrl && curUser) out.activePageId = pageIdOf(curUrl, curUser);

    const pages = readLocalPages();
    const phonesByPage = {};
    pages.forEach((p) => {
      const k = webPhoneKeyFor(p.loginUrl, p.username);
      const pm = readJson(k, null);
      if (pm && typeof pm === "object" && Object.keys(pm).length) {
        const clean = {};
        Object.entries(pm).forEach(([uid, ph]) => {
          const v = String(ph || "").trim();
          if (v) clean[uid] = v;
        });
        if (Object.keys(clean).length) phonesByPage[p.id] = clean;
      }
    });
    if (Object.keys(phonesByPage).length) out.customPhones = phonesByPage;
    return out;
  }

  function hashVal(v) {
    const s = JSON.stringify(v);
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return String(h >>> 0);
  }

  function refreshSettingTimestamps(meta, current, seedIfFirst) {
    const now = Date.now();
    let changed = false;
    Object.entries(current).forEach(([k, v]) => {
      const h = hashVal(v);
      const prev = meta.settingsHashes[k];
      if (!prev) {
        if (seedIfFirst) {
          if (!meta.settingsTs[k]) meta.settingsTs[k] = now;
          meta.settingsHashes[k] = h;
          changed = true;
        }
      } else if (prev !== h) {
        meta.settingsTs[k] = now;
        meta.settingsHashes[k] = h;
        changed = true;
      }
    });
    if (changed) meta.dirty = true;
    return changed;
  }

  function computeLocalDigest() {
    const pages = readLocalPages().map((p) => `${p.id}:${p.password.length}:${p.lastUsed}`).join("|");
    const sets = JSON.stringify(collectLocalSettings());
    return hashVal(pages + "||" + sets);
  }

  function showSyncToast(msg) {
    if (typeof window.elToast === "function") return window.elToast(msg);
    let el = document.getElementById("haronProfileSyncToast");
    if (!el) {
      el = document.createElement("div");
      el.id = "haronProfileSyncToast";
      el.style.cssText = "position:fixed;bottom:86px;left:50%;transform:translateX(-50%);z-index:10100;background:var(--m-card,#0F172A);color:var(--m-text,#F8FAFC);border:1px solid var(--m-sky,#38BDF8);padding:9px 16px;border-radius:13px;font-size:13px;font-weight:800;box-shadow:0 10px 26px rgba(0,0,0,.45);transition:opacity .25s;max-width:92vw;text-align:center;";
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.opacity = "1";
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.style.opacity = "0"; }, 3200);
  }

  function applyCloudProfile(profile, meta, isAccountSwitch) {
    applyingCloud = true;
    try {
      const beforePages = isAccountSwitch ? [] : readLocalPages();
      const hadPagesBefore = beforePages.length > 0;
      const byId = {};
      beforePages.forEach((p) => { byId[p.id] = p; });

      if (isAccountSwitch) {
        meta.pageTs = {};
        meta.deletedPages = {};
        meta.settingsTs = {};
        meta.settingsHashes = {};
      }

      let pagesChanged = false;
      const cDel = (profile && profile.deletedPages && typeof profile.deletedPages === "object") ? profile.deletedPages : {};
      Object.entries(cDel).forEach(([rawId, dTs]) => {
        const id = String(rawId || "").toLowerCase();
        const ts = Number(dTs || 0);
        if (!id || ts <= 0) return;
        const best = Math.max(Number(meta.deletedPages[id] || 0), ts);
        meta.deletedPages[id] = best;
        const loc = byId[id];
        const lTs = Math.max(Number(meta.pageTs[id] || 0), Number(loc ? loc.lastUsed : 0));
        if (loc && lTs <= best) {
          delete byId[id];
          delete meta.pageTs[id];
          pagesChanged = true;
        }
      });

      const cPages = (profile && profile.pages && typeof profile.pages === "object") ? profile.pages : {};
      Object.entries(cPages).forEach(([rawId, cp]) => {
        if (!cp || !cp.loginUrl || !cp.username) return;
        const id = String(cp.id || rawId).toLowerCase();
        const cTs = Number(cp.updatedAt || cp.lastUsed || 1);
        if (Number(meta.deletedPages[id] || 0) >= cTs) return;
        const loc = byId[id];
        const lTs = loc ? Math.max(Number(meta.pageTs[id] || 0), Number(loc.lastUsed || 0)) : 0;
        if (!loc || cTs > lTs || (!loc.password && cp.password)) {
          byId[id] = {
            id,
            host: cp.host || hostOf(cp.loginUrl),
            loginUrl: cp.loginUrl,
            apiBase: cp.apiBase || (loc ? loc.apiBase : ""),
            username: cp.username,
            password: cp.password || (loc ? loc.password : ""),
            portalType: detectType(cp.loginUrl, cp.portalType),
            lastUsed: Math.max(Number(cp.lastUsed || cTs), Number(loc ? loc.lastUsed : 0))
          };
          meta.pageTs[id] = Math.max(cTs, lTs);
          delete meta.deletedPages[id];
          pagesChanged = true;
        }
      });

      const finalPages = Object.values(byId).sort((a, b) => (b.lastUsed || 0) - (a.lastUsed || 0));
      if (pagesChanged || isAccountSwitch) {
        writeLocalPagesRaw(finalPages);
      }

      const cs = (profile && profile.settings && typeof profile.settings === "object") ? profile.settings : {};
      const shouldTake = (k) => {
        const e = cs[k];
        if (!e || typeof e !== "object" || e.value === undefined || e.value === null) return null;
        const cTs = Number(e.updatedAt || 0);
        if (cTs <= 0) return null;
        return (isAccountSwitch || cTs > Number(meta.settingsTs[k] || 0)) ? e : null;
      };

      const tmE = shouldTake("themeMode");
      if (tmE) {
        const m = String(tmE.value);
        if (m === "light" || m === "dark" || m === "system") {
          if (typeof window.haronSetThemeMode === "function") window.haronSetThemeMode(m);
          else localStorage.setItem("haron_mgr_theme_mode", m);
          meta.settingsTs.themeMode = Number(tmE.updatedAt);
        }
      }
      const wdE = shouldTake("waExpiringDays");
      if (wdE) { localStorage.setItem("haron_wa_days_thresh", String(wdE.value)); meta.settingsTs.waExpiringDays = Number(wdE.updatedAt); }
      const waAgE = shouldTake("waAgentName");
      if (waAgE) { localStorage.setItem("haron_wa_agent_name", String(waAgE.value)); meta.settingsTs.waAgentName = Number(waAgE.updatedAt); }
      const waExpE = shouldTake("waTplExpiring");
      if (waExpE) { localStorage.setItem("haron_wa_exp_tpl", String(waExpE.value)); meta.settingsTs.waTplExpiring = Number(waExpE.updatedAt); }
      const waRenE = shouldTake("waTplRenewal");
      if (waRenE) { localStorage.setItem("haron_wa_ren_tpl", String(waRenE.value)); meta.settingsTs.waTplRenewal = Number(waRenE.updatedAt); }

      const snE = shouldTake("subNetName");
      if (snE) { localStorage.setItem("haron_sub_net_name", String(snE.value)); meta.settingsTs.subNetName = Number(snE.updatedAt); }
      const swE = shouldTake("subWaPhone");
      if (swE) { localStorage.setItem("haron_sub_wa_phone", String(swE.value)); meta.settingsTs.subWaPhone = Number(swE.updatedAt); }
      const scE = shouldTake("subCallPhone");
      if (scE) { localStorage.setItem("haron_sub_call_phone", String(scE.value)); meta.settingsTs.subCallPhone = Number(scE.updatedAt); }

      const mpE = shouldTake("multiPortal");
      if (mpE && mpE.value && typeof mpE.value === "object") {
        const idsArr = Array.isArray(mpE.value.ids) ? mpE.value.ids : [];
        const curMp = readJson("sas4_multi_selection_v1", {});
        const nextMp = Object.assign({}, curMp, { enabled: !!mpE.value.enabled, ids: idsArr });
        nextMp[MP_IDS_KEY] = idsArr;
        writeJson("sas4_multi_selection_v1", nextMp);
        meta.settingsTs.multiPortal = Number(mpE.updatedAt);
      }

      let activePageId = "";
      const apE = shouldTake("activePageId");
      if (apE) {
        activePageId = String(apE.value || "").toLowerCase();
        meta.settingsTs.activePageId = Number(apE.updatedAt);
      }

      if (cs.customPhones && cs.customPhones.value && typeof cs.customPhones.value === "object") {
        const pagesMap = {};
        finalPages.forEach((p) => { pagesMap[p.id] = p; });
        Object.entries(cs.customPhones.value).forEach(([pid, pMap]) => {
          const pg = pagesMap[String(pid).toLowerCase()];
          if (!pg || !pMap || typeof pMap !== "object") return;
          const storeK = webPhoneKeyFor(pg.loginUrl, pg.username);
          const cur = readJson(storeK, {});
          let diff = false;
          Object.entries(pMap).forEach(([uid, ph]) => {
            const clean = String(ph || "").trim();
            if (clean && cur[uid] !== clean) { cur[uid] = clean; diff = true; }
          });
          if (diff) writeJson(storeK, cur);
        });
        const cTs = Number(cs.customPhones.updatedAt || 0);
        if (cTs > Number(meta.settingsTs.customPhones || 0)) meta.settingsTs.customPhones = cTs;
      }

      const freshSettings = collectLocalSettings();
      meta.settingsHashes = {};
      Object.entries(freshSettings).forEach(([k, v]) => { meta.settingsHashes[k] = hashVal(v); });
      saveMeta(meta);
      lastLocalDigest = computeLocalDigest();

      const restoredFromEmpty = !hadPagesBefore && finalPages.length > 0;
      if (restoredFromEmpty) {
        showSyncToast(`☁️ تمت استعادة ${finalPages.length} صفحة وإعداداتك السحابية ✓`);
        const hasPortalSess = !!(localStorage.getItem("sas4_token") || localStorage.getItem("el_session_ok"));
        const target = finalPages.find((p) => p.id === activePageId) || finalPages[0];
        if (target && !hasPortalSess && !sessionStorage.getItem("haron_sync_auto_entered")) {
          sessionStorage.setItem("haron_sync_auto_entered", "1");
          const uEl = document.getElementById("username");
          const pEl = document.getElementById("password");
          const lEl = document.getElementById("loginUrl");
          if (lEl) lEl.value = target.loginUrl;
          if (uEl) uEl.value = target.username;
          if (pEl) pEl.value = target.password;
          if (target.password && typeof window.switchToSavedPage === "function") {
            setTimeout(() => {
              try { window.switchToSavedPage(target.id); } catch (_) {}
            }, 450);
          }
        }
      } else if (pagesChanged) {
        showSyncToast(`☁️ تمت مزامنة الصفحات السحابية (${finalPages.length}) ✓`);
      }
      return { pagesChanged, restoredFromEmpty, totalPages: finalPages.length };
    } finally {
      applyingCloud = false;
    }
  }

  async function callSyncApi(body) {
    const r = await fetch(WORKER + "/api/profile/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify(body)
    });
    return r.json().catch(() => ({ ok: false }));
  }

  async function syncNow(force = false) {
    if (syncBusy || applyingCloud) return;
    if (typeof window.haronIsLicenseAllowed === "function" && !(await window.haronIsLicenseAllowed())) return;
    const auth = getAuthCreds();
    if (!auth.agentId || (!auth.token && !auth.phone)) return;

    const meta = loadMeta();
    const now = Date.now();
    const isSwitch = !!(meta.lastAgentId && meta.lastAgentId !== auth.agentId);
    const hasPulled = !isSwitch && !!meta.pulledAgents[auth.agentId];
    if (!force && !meta.dirty && hasPulled && (now - lastPullMs) < MIN_PULL_MS) return;

    syncBusy = true;
    try {
      if (!hasPulled) {
        const pullRes = await callSyncApi({
          token: auth.token, phone: auth.phone, key: auth.key, deviceId: auth.deviceId, mode: "pull"
        });
        if (!pullRes || !pullRes.ok) return;
        const found = !!pullRes.found;
        if (found && pullRes.profile) {
          applyCloudProfile(pullRes.profile, meta, isSwitch);
        } else if (isSwitch) {
          writeLocalPagesRaw([]);
        }
        meta.lastAgentId = auth.agentId;
        meta.pulledAgents[auth.agentId] = true;
        saveMeta(meta);

        const locPages = readLocalPages();
        const locSettings = collectLocalSettings();
        refreshSettingTimestamps(meta, locSettings, !found);
        saveMeta(meta);
        if (!locPages.length && !Object.keys(locSettings).length) {
          lastPullMs = Date.now();
          meta.dirty = false;
          saveMeta(meta);
          return;
        }
      }

      const locSettings = collectLocalSettings();
      refreshSettingTimestamps(meta, locSettings, false);
      const locPages = readLocalPages().map((p) => ({
        ...p,
        updatedAt: Math.max(Number(meta.pageTs[p.id] || 0), Number(p.lastUsed || 1))
      }));
      const settingsPayload = {};
      Object.entries(locSettings).forEach(([k, v]) => {
        const ts = Number(meta.settingsTs[k] || 0);
        if (ts > 0) settingsPayload[k] = { value: v, updatedAt: ts };
      });

      const res = await callSyncApi({
        token: auth.token,
        phone: auth.phone,
        key: auth.key,
        deviceId: auth.deviceId,
        mode: "sync",
        pages: locPages,
        deletedPages: meta.deletedPages,
        settings: settingsPayload
      });
      if (res && res.ok) {
        lastPullMs = Date.now();
        meta.lastAgentId = auth.agentId;
        meta.pulledAgents[auth.agentId] = true;
        meta.dirty = false;
        saveMeta(meta);
        if (res.profile) applyCloudProfile(res.profile, meta, false);
      }
    } catch (_) {
    } finally {
      syncBusy = false;
    }
  }

  function schedulePush(delay = 1400) {
    if (applyingCloud) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => syncNow(true), delay);
  }

  function hookWebFunctions() {
    if (typeof window.upsertSavedPage === "function" && !window.upsertSavedPage.__syncWrapped) {
      const orig = window.upsertSavedPage;
      const wrapped = function (loginUrl, apiBase, username, password, portalType) {
        const out = orig.apply(this, arguments);
        if (!applyingCloud && loginUrl && username) {
          const id = pageIdOf(loginUrl, username);
          const m = loadMeta();
          m.pageTs[id] = Date.now();
          delete m.deletedPages[id];
          m.dirty = true;
          saveMeta(m);
          schedulePush(1200);
        }
        return out;
      };
      wrapped.__syncWrapped = true;
      window.upsertSavedPage = wrapped;
    }

    if (typeof window.removeSavedPage === "function" && !window.removeSavedPage.__syncWrapped) {
      const orig = window.removeSavedPage;
      const wrapped = function (id, ev) {
        const out = orig.apply(this, arguments);
        if (!applyingCloud && id) {
          const cid = String(id).trim().toLowerCase();
          const m = loadMeta();
          m.deletedPages[cid] = Date.now();
          delete m.pageTs[cid];
          m.dirty = true;
          saveMeta(m);
          schedulePush(1200);
        }
        return out;
      };
      wrapped.__syncWrapped = true;
      window.removeSavedPage = wrapped;
    }

    if (typeof window.haronSetThemeMode === "function" && !window.haronSetThemeMode.__syncWrapped) {
      const orig = window.haronSetThemeMode;
      const wrapped = function (mode) {
        const out = orig.apply(this, arguments);
        if (!applyingCloud) {
          const m = loadMeta();
          m.settingsTs.themeMode = Date.now();
          m.dirty = true;
          saveMeta(m);
          schedulePush(1400);
        }
        return out;
      };
      wrapped.__syncWrapped = true;
      window.haronSetThemeMode = wrapped;
    }
  }

  function tickWatcher() {
    if (applyingCloud) return;
    const auth = getAuthCreds();
    if (auth.agentId && auth.agentId !== lastKnownAgent) {
      lastKnownAgent = auth.agentId;
      syncNow(true);
      return;
    }
    if (!auth.agentId) return;
    const digest = computeLocalDigest();
    if (lastLocalDigest && digest !== lastLocalDigest) {
      lastLocalDigest = digest;
      const m = loadMeta();
      if (refreshSettingTimestamps(m, collectLocalSettings(), false)) {
        saveMeta(m);
      } else {
        m.dirty = true;
        saveMeta(m);
      }
      schedulePush(1500);
    } else if (!lastLocalDigest) {
      lastLocalDigest = digest;
    }
  }

  window.HaronProfileSync = {
    syncNow: () => syncNow(true),
    pullNow: () => syncNow(true)
  };

  window.addEventListener("DOMContentLoaded", () => {
    hookWebFunctions();
    lastLocalDigest = computeLocalDigest();
    setTimeout(() => { hookWebFunctions(); syncNow(true); }, 650);
    setInterval(tickWatcher, 3500);
    setInterval(() => { if (!document.hidden) syncNow(false); }, 60000);
  });
  window.addEventListener("online", () => syncNow(true));
  window.addEventListener("focus", () => syncNow(false));
  document.addEventListener("visibilitychange", () => { if (!document.hidden) syncNow(false); });
})();
