// HARON NET SAS4 WEB — Full Android Parity (Isolated Cache, Instant Metrics, Company Cards, Alpha Scroller, Pagination, FTTH Team, Inline SAS4 Edit)
(function () {
  let pageSize = 50;
  let currentPage = 1;
  let lastPortalKey = "";
  let cacheSaveTimer = null;

  function isFtth() {
    return (localStorage.getItem("sas4_portal_type") || "sas4") === "ftth";
  }

  function esc(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function toast(msg) {
    let el = document.getElementById("haronWebToast");
    if (!el) {
      el = document.createElement("div");
      el.id = "haronWebToast";
      el.style.cssText =
        "position:fixed;bottom:22px;left:50%;transform:translateX(-50%);z-index:9999;background:var(--m-card);color:var(--m-text);border:1px solid #38BDF8;padding:9px 16px;border-radius:12px;font-size:13px;font-weight:700;box-shadow:0 8px 24px rgba(0,0,0,.5);transition:opacity .2s;";
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.opacity = "1";
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.style.opacity = "0"; }, 2600);
  }

  // ==================== 1. عزل كاش المشتركين لكل صفحة + الحساب الفوري للبطاقات ====================
  function getActivePortalKey() {
    const type = localStorage.getItem("sas4_portal_type") || "sas4";
    const user = (document.getElementById("username")?.value || localStorage.getItem("sas4_user") || "").trim().toLowerCase();
    const url = (document.getElementById("loginUrl")?.value || localStorage.getItem("sas4_login_url") || "").trim().toLowerCase();
    const host = url.replace(/^https?:\/\//, "").split(/[/?#]/)[0];
    if (!user) return "";
    return `${type}_${host || "default"}_${user}`.replace(/[^a-z0-9._:@-]/g, "_");
  }

  function syncInstantMetricCards(subs) {
    if (!Array.isArray(subs)) return;
    const total = subs.length;
    let online = 0, offline = 0, expired = 0, soon = 0;
    const now = Date.now();
    for (const s of subs) {
      const isExp = Boolean(s.expired || s.isExpired || (s.status && String(s.status).toLowerCase() === "expired"));
      const isOn = Boolean(s.isOnline || s.online);
      if (isExp) expired++;
      else if (isOn) online++;
      else offline++;
      if (!isExp && s.expiration) {
        const t = Date.parse(String(s.expiration).replace(" ", "T"));
        if (Number.isFinite(t) && t > now && (t - now) <= 3 * 86400000) soon++;
      }
    }
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = String(v); };
    if (total > 0) {
      set("mTotal", total);
      set("mOnline", online);
      set("mOffline", offline);
      set("mExpired", expired);
      const elSoon = document.getElementById("mSoon");
      if (elSoon) elSoon.textContent = String(soon);
    }
  }

  function savePortalSubsCache(subs) {
    const pk = getActivePortalKey();
    if (!pk || !Array.isArray(subs) || !subs.length) return;
    clearTimeout(cacheSaveTimer);
    cacheSaveTimer = setTimeout(() => {
      try {
        const slim = subs.slice(0, 1500);
        localStorage.setItem("haron_subs_cache_" + pk, JSON.stringify({ at: Date.now(), subs: slim }));
      } catch {}
    }, 500);
  }

  function restorePortalSubsCache() {
    const pk = getActivePortalKey();
    if (!pk) return false;
    try {
      const raw = localStorage.getItem("haron_subs_cache_" + pk);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.subs) && parsed.subs.length && typeof window.allSubs !== "undefined") {
        window.allSubs = parsed.subs;
        syncInstantMetricCards(parsed.subs);
        if (typeof window.renderList === "function") window.renderList();
        return true;
      }
    } catch {}
    return false;
  }

  // ==================== 2. بطاقات الشركات في شاشة الدخول ====================
  function injectCompanyCards() {
    const loginCard = document.querySelector("#loginView .card") || document.getElementById("loginView");
    const loginUrlInp = document.getElementById("loginUrl");
    if (!loginCard || !loginUrlInp || document.getElementById("haronCompanyCards")) return;

    const wrap = document.createElement("div");
    wrap.id = "haronCompanyCards";
    wrap.style.cssText = "margin-bottom:12px;";
    wrap.innerHTML = `
      <div style="font-size:12px;color:var(--m-muted);margin-bottom:6px">اختر الشركة</div>
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:7px;margin-bottom:8px">
        <button type="button" class="btn btn-sm btn-ghost" style="padding:10px 6px;border-color:var(--m-border);background:var(--m-card);display:flex;flex-direction:column;align-items:center;gap:4px" onclick="window.__haronPickCompany('الجزيرة تيليكوم','https://sas.jt.iq','sas4',this)">
          <span style="font-size:16px">🔵</span><span style="font-size:11px;font-weight:700">الجزيرة تيليكوم</span>
        </button>
        <button type="button" class="btn btn-sm btn-ghost" style="padding:10px 6px;border-color:var(--m-border);background:var(--m-card);display:flex;flex-direction:column;align-items:center;gap:4px" onclick="window.__haronPickCompany('NBtel','https://reseller.nbtel.iq/api.php?action=login','sas4',this)">
          <span style="font-size:16px">🟠</span><span style="font-size:11px;font-weight:700">NBtel</span>
        </button>
        <button type="button" class="btn btn-sm btn-ghost" style="padding:10px 6px;border-color:var(--m-border);background:var(--m-card);display:flex;flex-direction:column;align-items:center;gap:4px" onclick="window.__haronPickCompany('الوطني من ايرثلنك','https://admin.ftth.iq','ftth',this)">
          <span style="font-size:16px">🟢</span><span style="font-size:11px;font-weight:700">الوطني FTTH</span>
        </button>
      </div>
      <button type="button" class="btn btn-sm btn-ghost" style="width:100%;border-color:#38BDF866;color:#38BDF8" onclick="window.__haronToggleCustomCompany()">🔗 شركة أخرى / إدخال رابط مخصص</button>
    `;

    const firstLabel = loginCard.querySelector("label");
    if (firstLabel) loginCard.insertBefore(wrap, firstLabel);
    else loginCard.prepend(wrap);
  }

  window.__haronPickCompany = function (name, url, mode, btn) {
    const urlEl = document.getElementById("loginUrl");
    const compEl = document.getElementById("customCompanyName");
    if (urlEl) urlEl.value = url;
    if (compEl) { compEl.value = name; localStorage.setItem("web_company_name", name); }
    localStorage.setItem("sas4_portal_type", mode);
    document.querySelectorAll("#haronCompanyCards button").forEach((b) => { b.style.borderColor = "#1E293B"; });
    if (btn) btn.style.borderColor = "#38BDF8";
    toast("✓ تم اختيار: " + name);
  };

  window.__haronToggleCustomCompany = function () {
    const det = document.querySelector("#loginView details");
    if (det) det.open = !det.open;
    const compEl = document.getElementById("customCompanyName");
    if (compEl) compEl.focus();
  };

  // ==================== 3. التمرير الأبجدي السلس باللمس (بدون أزرار حروف) + شريط الفاتات التسلسلي ====================
  window.ftthSelectedFat = window.ftthSelectedFat || "";

  function normalizeFirstChar(text) {
    const s = String(text || "").trim();
    if (!s) return "";
    const ch = s[0];
    if ("أإآا".includes(ch)) return "أ";
    return ch;
  }

  function normFatKey(raw) {
    return String(raw || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  }

  function compareFatNaturally(a, b) {
    const sa = String(a || "").trim().toUpperCase();
    const sb = String(b || "").trim().toUpperCase();
    const ma = sa.match(/^([A-Z]+)?\s*0*(\d+)(.*)$/);
    const mb = sb.match(/^([A-Z]+)?\s*0*(\d+)(.*)$/);
    if (ma && mb) {
      const pa = ma[1] || "", pb = mb[1] || "";
      if (pa !== pb) return pa.localeCompare(pb);
      const na = parseInt(ma[2], 10), nb = parseInt(mb[2], 10);
      if (na !== nb) return na - nb;
      return (ma[3] || "").localeCompare(mb[3] || "");
    }
    return sa.localeCompare(sb, undefined, { numeric: true });
  }

  function renderFtthFatBar() {
    const mount = document.getElementById("haronFatBarMount");
    const oldBar = document.getElementById("haronFtthFatBar");
    if (!isFtth() || !Array.isArray(window.allSubs) || !window.allSubs.length) {
      if (oldBar) oldBar.remove();
      return;
    }

    const selZone = (window.ftthSelectedZone || "").trim();
    const selZoneKey = selZone.toLowerCase();
    if (typeof window.ftthEnsureOfficialFats === "function") {
      window.ftthEnsureOfficialFats(selZone);
    }

    const scoped = selZone
      ? window.allSubs.filter(s => String(s.nas || "").trim() === selZone)
      : window.allSubs;

    const fatMap = new Map(); // key -> { label, count }

    // 1) إدراج جميع الفاتات الرسمية للمنطقة المختارة (أو كافة المناطق عند اختيار الكل)
    const officialStore = window._ftthOfficialFatsByZone || {};
    if (selZoneKey) {
      (officialStore[selZoneKey] || []).forEach(nm => {
        const k = normFatKey(nm);
        if (k && !fatMap.has(k)) fatMap.set(k, { label: nm, count: 0 });
      });
    } else {
      Object.values(officialStore).forEach(list => {
        (list || []).forEach(nm => {
          const k = normFatKey(nm);
          if (k && !fatMap.has(k)) fatMap.set(k, { label: nm, count: 0 });
        });
      });
    }

    // 2) عدّ المشتركين الفعليين على كل FAT
    let totalWithFat = 0;
    for (const s of scoped) {
      const f = String(s.fat || "").trim();
      if (!f || f === "—") continue;
      const k = normFatKey(f);
      if (!k) continue;
      totalWithFat++;
      const prev = fatMap.get(k);
      if (prev) prev.count += 1;
      else fatMap.set(k, { label: f, count: 1 });
    }

    const entries = Array.from(fatMap.values()).sort((a, b) => compareFatNaturally(a.label, b.label));
    const isFetchingOfficial = Object.keys(window._ftthZoneFatsLoading || {}).length > 0;
    if (!entries.length && !isFetchingOfficial) {
      if (oldBar) oldBar.remove();
      return;
    }

    if (window.ftthSelectedFat && !entries.some(e => normFatKey(e.label) === normFatKey(window.ftthSelectedFat))) {
      window.ftthSelectedFat = "";
    }

    let bar = oldBar;
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "haronFtthFatBar";
      bar.style.cssText = "display:flex;gap:6px;overflow-x:auto;padding:2px 2px 6px;margin-top:4px;scrollbar-width:none;-webkit-overflow-scrolling:touch;";
      if (mount) mount.appendChild(bar);
      else {
        const sw = document.getElementById("searchWrap") || document.getElementById("subsList");
        if (sw && sw.parentElement) sw.parentElement.insertBefore(bar, sw);
      }
    }

    const activeKey = normFatKey(window.ftthSelectedFat || "");
    const idxProg = (window._ftthIndexingActive && totalWithFat < scoped.length) ? `${totalWithFat}/${scoped.length}` : `${totalWithFat}`;
    const allLabel = entries.length ? `كل الـ FAT (${entries.length} فات · ${idxProg})` : "⏳ جاري جلب الفاتات...";
    const allChip = `<button type="button" onclick="window.__haronSelectFat('')" style="flex:0 0 auto;border-radius:999px;padding:6px 13px;font-size:12px;font-weight:800;cursor:pointer;background:${!activeKey ? "#10B981" : "#111827"};color:${!activeKey ? "#04131D" : "#E2E8F0"};border:1px solid ${!activeKey ? "#10B981" : "#1E293B"}">${allLabel}</button>`;
    const chips = entries.map(e => {
      const on = activeKey === normFatKey(e.label);
      return `<button type="button" onclick="window.__haronSelectFat('${esc(e.label)}')" style="flex:0 0 auto;border-radius:999px;padding:6px 12px;font-size:12px;font-weight:700;cursor:pointer;background:${on ? "#10B981" : "#111827"};color:${on ? "#04131D" : "#CBD5E1"};border:1px solid ${on ? "#10B981" : "#1E293B"}">${esc(e.label)} (${e.count})</button>`;
    }).join("");
    bar.innerHTML = allChip + chips;
  }

  window.__haronRefreshFatBar = renderFtthFatBar;
  window.__haronSelectFat = function (fat) {
    window.ftthSelectedFat = fat || "";
    renderFtthFatBar();
    if (typeof window.renderList === "function") window.renderList();
  };

  // عند تغيير المنطقة، نصفر الـ FAT المختار ونجلب فاتات المنطقة فوراً
  window.addEventListener("DOMContentLoaded", () => {
    if (typeof window.setFtthZoneFilter === "function") {
      const origSetZone = window.setFtthZone;
      window.setFtthZone = function (z, ...rest) {
        window.ftthSelectedFat = "";
        const out = origSetZone.call(this, z, ...rest);
        if (typeof window.ftthEnsureOfficialFats === "function") window.ftthEnsureOfficialFats(z || "");
        setTimeout(renderFtthFatBar, 60);
        return out;
      };
    }
  });

  function injectAlphaScrollerAndNav() {
    // إزالة أي شريط حروف قديم
    const oldAlpha = document.getElementById("haronAlphaBar");
    if (oldAlpha) oldAlpha.remove();
    if (document.getElementById("haronAlphaRail")) return;

    const bubble = document.createElement("div");
    bubble.id = "haronAlphaBubble";
    bubble.style.cssText =
      "display:none;position:fixed;left:28px;top:50%;transform:translateY(-50%);z-index:60;width:54px;height:54px;border-radius:27px;background:#38BDF8;color:var(--m-on-btn);font-size:24px;font-weight:900;align-items:center;justify-content:center;box-shadow:0 6px 22px rgba(56,189,248,.45);pointer-events:none;";
    document.body.appendChild(bubble);

    const rail = document.createElement("div");
    rail.id = "haronAlphaRail";
    rail.style.cssText =
      "display:none;position:fixed;left:3px;top:16vh;height:68vh;width:16px;z-index:55;border-radius:10px;background:rgba(15,23,42,.45);touch-action:none;user-select:none;flex-direction:column;align-items:center;justify-content:space-between;padding:8px 0;";

    let dotsHtml = "";
    for (let i = 0; i < 12; i++) {
      dotsHtml += `<span style="width:2.5px;height:2.5px;border-radius:2px;background:#475569;pointer-events:none"></span>`;
    }
    rail.innerHTML = dotsHtml + `<div id="haronAlphaThumb" style="position:absolute;left:3px;top:8px;width:10px;height:32px;border-radius:8px;background:#38BDF8;pointer-events:none;transition:top .05s linear"></div>`;
    document.body.appendChild(rail);

    let scrubbing = false;
    function scrubAtY(clientY) {
      const rect = rail.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
      const thumb = document.getElementById("haronAlphaThumb");
      if (thumb) thumb.style.top = Math.round(ratio * (rect.height - 36)) + "px";
      const el = document.getElementById("subsList");
      if (!el) return;
      const cards = el.children;
      if (!cards.length) return;
      const idx = Math.min(cards.length - 1, Math.floor(ratio * cards.length));
      const target = cards[idx];
      if (target) {
        target.scrollIntoView({ behavior: "auto", block: "start" });
        bubble.textContent = normalizeFirstChar(target.textContent) || "•";
        bubble.style.top = Math.max(70, Math.min(window.innerHeight - 70, clientY)) + "px";
        bubble.style.display = "flex";
      }
    }
    function stopScrub() {
      if (!scrubbing) return;
      scrubbing = false;
      clearTimeout(bubble._t);
      bubble._t = setTimeout(() => { bubble.style.display = "none"; }, 400);
    }

    rail.addEventListener("touchstart", (e) => { scrubbing = true; scrubAtY(e.touches[0].clientY); }, { passive: true });
    rail.addEventListener("touchmove", (e) => { if (scrubbing) { e.preventDefault(); scrubAtY(e.touches[0].clientY); } }, { passive: false });
    rail.addEventListener("touchend", stopScrub);
    rail.addEventListener("mousedown", (e) => { scrubbing = true; scrubAtY(e.clientY); });
    window.addEventListener("mousemove", (e) => { if (scrubbing) scrubAtY(e.clientY); });
    window.addEventListener("mouseup", stopScrub);

    if (!document.getElementById("haronFabStyle")) {
      const st = document.createElement("style");
      st.id = "haronFabStyle";
      st.textContent = `
        #haronScrollFab{position:fixed;bottom:22px;left:50%;z-index:52;width:44px;height:44px;border-radius:50%;background:rgba(20,28,43,.92);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border:1px solid rgba(148,163,184,.24);box-shadow:0 6px 20px rgba(0,0,0,.48);display:flex;align-items:center;justify-content:center;padding:0;cursor:pointer;opacity:0;pointer-events:none;transform:translate3d(-50%,16px,0) scale(.8);transition:opacity .22s ease,transform .28s cubic-bezier(.22,1,.36,1),background .15s ease;will-change:transform,opacity;-webkit-tap-highlight-color:transparent}
        #haronScrollFab.show{opacity:1;pointer-events:auto;transform:translate3d(-50%,0,0) scale(1)}
        #haronScrollFab.show:active{transform:translate3d(-50%,0,0) scale(.88);background:rgba(30,41,59,.96)}
        #haronScrollFab .fab-ic{display:flex;align-items:center;justify-content:center;transition:transform .32s cubic-bezier(.34,1.5,.64,1);will-change:transform}
        #haronScrollFab.down .fab-ic{transform:rotate(180deg)}
      `;
      document.head.appendChild(st);
    }

    const fab = document.createElement("button");
    fab.id = "haronScrollFab";
    fab.type = "button";
    fab.setAttribute("aria-label", "التمرير السريع");
    fab.innerHTML = `<span class="fab-ic"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#E2E8F0" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="M5 12l7-7 7 7"/></svg></span>`;

    let lastY = window.scrollY || 0;
    let dirAccum = 0;
    let fabDir = "down";
    let hideTimer = null;
    let lockDirUntil = 0;

    function setFabDir(dir) {
      fabDir = dir;
      fab.classList.toggle("down", dir === "down");
    }
    function showFab() {
      fab.classList.add("show");
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => { fab.classList.remove("show"); }, 1350);
    }

    fab.onclick = () => {
      lockDirUntil = Date.now() + 650;
      const targetTop = fabDir === "up" ? 0 : document.body.scrollHeight;
      window.scrollTo({ top: targetTop, behavior: "smooth" });
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => { fab.classList.remove("show"); }, 700);
    };

    window.addEventListener("scroll", () => {
      const appVis = document.getElementById("appView")?.style.display !== "none";
      const maxScroll = Math.max(0, document.body.offsetHeight - window.innerHeight);
      const scrollable = maxScroll > 250;
      const curY = window.scrollY || 0;

      rail.style.display = appVis && scrollable ? "flex" : "none";
      if (!scrubbing && scrollable) {
        const p = Math.max(0, Math.min(1, curY / Math.max(1, maxScroll)));
        const thumb = document.getElementById("haronAlphaThumb");
        if (thumb) thumb.style.top = Math.round(p * (rail.clientHeight - 36)) + "px";
      }

      if (!appVis || !scrollable) {
        fab.classList.remove("show");
        lastY = curY;
        return;
      }

      const dy = curY - lastY;
      lastY = curY;

      if (Date.now() > lockDirUntil) {
        if ((dy > 0 && dirAccum < 0) || (dy < 0 && dirAccum > 0)) dirAccum = 0;
        dirAccum += dy;

        if (curY <= 40) {
          setFabDir("down");
          fab.classList.remove("show");
          return;
        } else if (curY >= maxScroll - 40) {
          setFabDir("up");
        } else if (dirAccum > 14) {
          setFabDir("down");
          dirAccum = 0;
        } else if (dirAccum < -14) {
          setFabDir("up");
          dirAccum = 0;
        }

        if (Math.abs(dy) >= 2) showFab();
      }
    }, { passive: true });

    document.body.appendChild(fab);
  }

  function applyPaginationToSubsList() {
    const pager = document.getElementById("haronPagerBar");
    if (pager) pager.remove();
    renderFtthFatBar();
  }

  // ==================== 4. شاشة «فريقي» (FTTH Team Management) ====================
  async function ftthTeamReq(method, path, body = null) {
    const proxy = (localStorage.getItem("sas4_proxy") || "https://flat-flower-e68bsas4-proxy.haronmardin.workers.dev").replace(/\/+$/, "");
    const tok = (localStorage.getItem("sas4_token") || "").replace(/^Bearer\s+/i, "").trim();
    const target = "https://admin.ftth.iq/api/" + path.replace(/^\/+/, "");
    const headers = {
      "X-Target-URL": target,
      "Accept": "application/json",
      "Content-Type": "application/json",
    };
    if (tok) headers["Authorization"] = "Bearer " + tok;
    const res = await fetch(proxy + "/proxy", {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
    });
    const txt = await res.text();
    let json = {};
    try { json = JSON.parse(txt || "{}"); } catch {}
    return { ok: res.ok, status: res.status, json };
  }

  window.openFtthTeamModal = async function () {
    if (!isFtth()) {
      toast("شاشة «فريقي» خاصة بحسابات الوطني FTTH");
      return;
    }
    let m = document.getElementById("haronTeamModal");
    if (!m) {
      m = document.createElement("div");
      m.id = "haronTeamModal";
      m.className = "modal-bg";
      m.style.zIndex = "88";
      m.onclick = (e) => { if (e.target === m) m.style.display = "none"; };
      document.body.appendChild(m);
    }
    m.innerHTML = `<div class="card" style="width:min(95vw,500px);max-height:86vh;overflow-y:auto;padding:15px;background:var(--m-card);border:1px solid var(--m-border);border-radius:20px">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
        <div><b style="font-size:16px;color:var(--m-text)">👥 فريقي</b><div style="font-size:11px;color:var(--m-muted)">إدارة أعضاء الفريق والصلاحيات والمحافظ</div></div>
        <button type="button" class="btn btn-sm btn-ghost" onclick="document.getElementById('haronTeamModal').style.display='none'">✕</button>
      </div>
      <div id="haronTeamBody" style="text-align:center;color:var(--m-muted);padding:24px">⏳ جاري تحميل أعضاء الفريق...</div>
    </div>`;
    m.style.display = "flex";

    const res = await ftthTeamReq("GET", "teams/members?pageNumber=1&pageSize=50");
    const items = (res.json && (res.json.items || res.json.data)) || [];
    const totalWallet = items.reduce((acc, x) => acc + Number(x.wallet?.balance || 0), 0);
    const body = document.getElementById("haronTeamBody");
    if (!body) return;

    body.style.textAlign = "right";
    body.style.padding = "0";
    body.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;background:var(--m-card);border:1px solid var(--m-border);border-radius:12px;margin-bottom:10px">
        <span style="font-size:13px;font-weight:700;color:var(--m-text)">عدد الأعضاء: ${items.length}</span>
        <span style="font-size:12px;font-weight:700;color:#4ADE80;background:var(--m-green-bg);padding:4px 9px;border-radius:9px">إجمالي المحافظ: ${totalWallet.toLocaleString("en-US")} IQD</span>
      </div>
      <button type="button" class="btn" style="background:#38BDF8;color:var(--m-on-btn);font-weight:800;margin-bottom:10px" onclick="window.openAddTeamMemberModal()">+ إضافة عضو إلى الفريق</button>
      <input id="teamSearchInp" type="text" placeholder="🔍 ابحث بالاسم أو اليوزر أو الوظيفة..." style="width:100%;margin-bottom:10px" oninput="window.__haronFilterTeam(this.value)">
      <div id="teamMembersList">
        ${items.map((mb) => {
          const full = [mb.firstName || "", mb.lastName || ""].join(" ").trim() || mb.username || "—";
          const role = mb.role?.name || mb.role || "عضو";
          const wal = mb.wallet && mb.wallet.hasWallet !== false ? `${Number(mb.wallet.balance || 0).toLocaleString("en-US")} IQD` : "بدون محفظة";
          return `<div class="team-row" data-q="${esc((full + " " + mb.username + " " + role).toLowerCase())}" style="padding:11px;background:var(--m-card);border:1px solid var(--m-border);border-radius:14px;margin-bottom:8px">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
              <div><b style="color:var(--m-text);font-size:14px">${esc(full)}</b><div dir="ltr" style="font-size:11.5px;color:var(--m-muted)">@${esc(mb.username)}</div></div>
              <span style="font-size:11px;font-weight:700;color:#C4B5FD;background:#2E1065;padding:3px 9px;border-radius:9px">${esc(role)}</span>
            </div>
            <div style="font-size:11.5px;color:#86EFAC;margin-bottom:8px">💳 ${esc(wal)}${mb.phoneNumber ? " · 📞 " + esc(mb.phoneNumber) : ""}</div>
            <div style="display:flex;gap:6px">
              <button type="button" class="btn btn-sm btn-ghost" style="flex:1;border-color:#38BDF855;color:#38BDF8" onclick="window.__haronRenameTeamMember('${esc(mb.id)}','${esc(mb.firstName || "")}','${esc(mb.lastName || "")}')">✏️ تعديل الاسم</button>
              <button type="button" class="btn btn-sm btn-ghost" style="width:auto;padding:6px 12px;border-color:#EF444455;color:#F87171" onclick="window.__haronDeleteTeamMember('${esc(mb.id)}')">🗑️ حذف</button>
            </div>
          </div>`;
        }).join("") || `<div style="text-align:center;color:var(--m-muted);padding:16px">لا يوجد أعضاء بعد.</div>`}
      </div>
    `;
  };

  window.__haronFilterTeam = (q) => {
    const n = String(q || "").trim().toLowerCase();
    document.querySelectorAll("#teamMembersList .team-row").forEach((el) => {
      el.style.display = (!n || (el.getAttribute("data-q") || "").includes(n)) ? "" : "none";
    });
  };

  window.__haronRenameTeamMember = async (id, fn, ln) => {
    const nextFirst = prompt("الاسم الأول:", fn);
    if (nextFirst === null) return;
    const nextLast = prompt("الاسم الأخير:", ln) || "";
    const r = await ftthTeamReq("PUT", "teams/members/" + encodeURIComponent(id), { firstName: nextFirst.trim(), lastName: nextLast.trim() });
    if (r.ok) { toast("✓ تم التحديث بنجاح"); window.openFtthTeamModal(); }
    else toast("✗ تعذر التحديث");
  };

  window.__haronDeleteTeamMember = async (id) => {
    if (!confirm("هل أنت متأكد من حذف هذا العضو من الفريق؟")) return;
    const r = await ftthTeamReq("DELETE", "teams/members/" + encodeURIComponent(id));
    if (r.ok) { toast("✓ تم حذف العضو بنجاح"); window.openFtthTeamModal(); }
    else toast("✗ تعذر حذف العضو");
  };

  window.openAddTeamMemberModal = async function () {
    const rolesRes = await ftthTeamReq("GET", "teams/roles");
    const roles = (rolesRes.json && (rolesRes.json.items || rolesRes.json.data || rolesRes.json)) || [];
    let m = document.getElementById("haronAddTeamModal");
    if (!m) {
      m = document.createElement("div");
      m.id = "haronAddTeamModal";
      m.className = "modal-bg";
      m.style.zIndex = "92";
      m.onclick = (e) => { if (e.target === m) m.style.display = "none"; };
      document.body.appendChild(m);
    }
    m.innerHTML = `<div class="card" style="width:min(95vw,470px);max-height:88vh;overflow-y:auto;padding:15px;background:var(--m-card);border:1px solid var(--m-border);border-radius:20px">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
        <b style="font-size:15.5px;color:var(--m-text)">+ إضافة عضو إلى الفريق</b>
        <button type="button" class="btn btn-sm btn-ghost" onclick="document.getElementById('haronAddTeamModal').style.display='none'">✕</button>
      </div>
      <label style="font-size:12px;color:var(--m-muted)">اسم المستخدم *</label>
      <input id="tm_user" type="text" dir="ltr" placeholder="ahmed_ftth" style="width:100%;margin-bottom:8px">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px">
        <div><label style="font-size:12px;color:var(--m-muted)">الاسم الأول</label><input id="tm_fn" type="text" style="width:100%"></div>
        <div><label style="font-size:12px;color:var(--m-muted)">الاسم الأخير</label><input id="tm_ln" type="text" style="width:100%"></div>
      </div>
      <label style="font-size:12px;color:var(--m-muted)">رقم الهاتف</label>
      <input id="tm_phone" type="tel" dir="ltr" placeholder="077XXXXXXXX" style="width:100%;margin-bottom:8px">
      <label style="font-size:12px;color:var(--m-muted)">الوظيفة / الصلاحية *</label>
      <select id="tm_role" style="width:100%;margin-bottom:8px;padding:10px;border-radius:10px;background:var(--m-card);color:var(--m-text);border:1px solid var(--m-border)">
        ${Array.isArray(roles) ? roles.map((r) => `<option value="${esc(r.id || r.name)}">${esc(r.name || r.id)}</option>`).join("") : `<option value="">—</option>`}
      </select>
      <label style="font-size:12px;color:var(--m-muted)">كلمة المرور * (12 حرفاً على الأقل: رقم + حرف صغير + حرف كبير)</label>
      <input id="tm_pw" type="password" dir="ltr" style="width:100%;margin-bottom:8px">
      <label style="font-size:12px;color:var(--m-muted)">تأكيد كلمة المرور *</label>
      <input id="tm_pw2" type="password" dir="ltr" style="width:100%;margin-bottom:10px">
      <label style="display:flex;align-items:center;gap:8px;font-size:13px;color:var(--m-text-sub);margin-bottom:6px;cursor:pointer">
        <input id="tm_wal_on" type="checkbox" style="width:auto;margin:0"> تفعيل محفظة للعضو (Wallet)
      </label>
      <input id="tm_wal_bal" type="number" dir="ltr" value="0" style="width:100%;margin-bottom:12px">
      <button id="tm_submit" type="button" class="btn btn-green" onclick="window.__haronSubmitTeamMember()">إنشاء حساب العضو</button>
    </div>`;
    m.style.display = "flex";
  };

  window.__haronSubmitTeamMember = async function () {
    const username = (document.getElementById("tm_user")?.value || "").trim();
    const firstName = (document.getElementById("tm_fn")?.value || "").trim();
    const lastName = (document.getElementById("tm_ln")?.value || "").trim();
    const phoneNumber = (document.getElementById("tm_phone")?.value || "").trim();
    const role = (document.getElementById("tm_role")?.value || "").trim();
    const password = document.getElementById("tm_pw")?.value || "";
    const pw2 = document.getElementById("tm_pw2")?.value || "";
    const hasWallet = Boolean(document.getElementById("tm_wal_on")?.checked);
    const balance = Math.max(0, Number(document.getElementById("tm_wal_bal")?.value || 0));

    if (!username || !role) { toast("أدخل اسم المستخدم واختر الصلاحية"); return; }
    if (password.length < 12 || !/[0-9]/.test(password) || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || password !== pw2) {
      toast("كلمة المرور يجب أن تكون 12+ حرفاً وتحتوي رقم وحرف كبير وصغير ومتطابقة");
      return;
    }
    const btn = document.getElementById("tm_submit");
    if (btn) { btn.disabled = true; btn.textContent = "⏳ جاري الإنشاء..."; }
    const res = await ftthTeamReq("POST", "teams/members", {
      username,
      firstName: firstName || null,
      lastName: lastName || null,
      phoneNumber: phoneNumber || null,
      password,
      zoneIds: [],
      role,
      accessibleLOBs: ["Ftth"],
      walletSetup: { hasWallet, balance: hasWallet ? balance : 0 },
    });
    if (btn) { btn.disabled = false; btn.textContent = "إنشاء حساب العضو"; }
    if (res.ok) {
      document.getElementById("haronAddTeamModal").style.display = "none";
      toast("✓ تم إنشاء حساب العضو بنجاح");
      window.openFtthTeamModal();
    } else {
      toast("✗ " + (res.json?.message || res.json?.title || "تعذر إنشاء العضو"));
    }
  };

  // ==================== 5. التعديل الفوري داخل تفاصيل مشترك SAS4 ====================
  function injectInlineSas4EditCard(uid) {
    if (isFtth() || !uid) return;
    const body = document.getElementById("modalBody");
    if (!body || document.getElementById("haronInlineEditCard")) return;
    const card = document.createElement("div");
    card.id = "haronInlineEditCard";
    card.style.cssText = "margin-top:12px;padding:11px;background:var(--m-card);border:1px solid var(--m-border);border-radius:14px;";
    card.innerHTML = `
      <div style="font-size:12px;font-weight:800;color:#38BDF8;margin-bottom:8px">معلومات الحساب (تعديل فوري)</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px">
        <div>
          <div style="font-size:11px;color:var(--m-muted);margin-bottom:3px">اسم المشترك</div>
          <div style="display:flex;gap:4px">
            <input id="ie_name_${uid}" type="text" placeholder="الاسم..." style="flex:1;margin:0;padding:7px">
            <button type="button" class="btn btn-sm btn-green" style="width:auto;padding:6px 9px" onclick="window.__haronQuickSaveField(${uid},'fullName','ie_name_${uid}')">حفظ</button>
          </div>
        </div>
        <div>
          <div style="font-size:11px;color:var(--m-muted);margin-bottom:3px">عنوان المشترك</div>
          <div style="display:flex;gap:4px">
            <input id="ie_addr_${uid}" type="text" placeholder="العنوان..." style="flex:1;margin:0;padding:7px">
            <button type="button" class="btn btn-sm btn-green" style="width:auto;padding:6px 9px" onclick="window.__haronQuickSaveField(${uid},'address','ie_addr_${uid}')">حفظ</button>
          </div>
        </div>
      </div>
      <div style="font-size:11px;color:var(--m-muted);margin-bottom:3px">كلمة السر</div>
      <div style="display:flex;gap:5px">
        <input id="ie_pass_${uid}" type="password" dir="ltr" placeholder="كلمة السر الجديدة..." style="flex:1;margin:0;padding:7px">
        <button type="button" class="btn btn-sm btn-ghost" style="width:auto;padding:6px 9px" onclick="const i=document.getElementById('ie_pass_${uid}');i.type=i.type==='password'?'text':'password'">إظهار</button>
        <button type="button" class="btn btn-sm btn-green" style="width:auto;padding:6px 10px" onclick="window.__haronQuickSaveField(${uid},'password','ie_pass_${uid}')">حفظ</button>
      </div>
    `;
    body.appendChild(card);

    if (typeof window.sasReq === "function") {
      window.sasReq("GET", "user/" + uid).then((r) => {
        const d = (r && r.data) || r || {};
        const nEl = document.getElementById("ie_name_" + uid);
        const aEl = document.getElementById("ie_addr_" + uid);
        if (nEl) nEl.value = [d.firstname || "", d.lastname || ""].join(" ").trim();
        if (aEl) aEl.value = d.address || "";
      }).catch(() => {});
    }
  }

  window.__haronQuickSaveField = async function (uid, field, inpId) {
    const val = (document.getElementById(inpId)?.value || "").trim();
    if (field === "password" && !val) { toast("أدخل كلمة السر الجديدة"); return; }
    try {
      const r = await window.sasReq("GET", "user/" + uid);
      const payload = Object.assign({}, (r && r.data) || r || { id: uid });
      if (field === "fullName") {
        const pts = val.split(/\s+/).filter(Boolean);
        payload.firstname = pts[0] || "";
        payload.lastname = pts.length > 1 ? pts.slice(1).join(" ") : "";
      } else if (field === "password") {
        payload.password = val;
        payload.confirm_password = val;
      } else {
        payload[field] = val;
      }
      if (field !== "password" && payload.password && !payload.confirm_password) {
        payload.confirm_password = payload.password;
      }
      const res = await window.sasReq("PUT", "user/" + uid, payload);
      if (Number((res && res.status) || 200) <= 201) {
        toast("✓ تم الحفظ بنجاح");
        if (typeof window.refreshAll === "function") window.refreshAll();
      } else {
        toast("✗ تعذر الحفظ");
      }
    } catch {
      toast("✗ تعذر الحفظ");
    }
  };

  // ==================== 6. ربط الأحداث عند التحميل ====================
  window.addEventListener("DOMContentLoaded", () => {
    injectCompanyCards();
    injectAlphaScrollerAndNav();

    // إضافة زر "فريقي" في الإعدادات
    const setLicBtn = document.querySelector('#settingsModal button[onclick="openLicenseModal(true)"]');
    if (setLicBtn && !document.getElementById("haronTeamSettingsBtn")) {
      const tb = document.createElement("button");
      tb.id = "haronTeamSettingsBtn";
      tb.type = "button";
      tb.className = "btn btn-ghost";
      tb.style.cssText = "margin-bottom:8px;border-color:#A78BFA66;color:#C4B5FD;";
      tb.textContent = "👥 فريقي (إدارة أعضاء فريق FTTH)";
      tb.onclick = () => window.openFtthTeamModal();
      setLicBtn.parentElement.insertBefore(tb, setLicBtn);
    }

    // ربط doLogin لعزل المشتركين فوراً عند تبديل الصفحة
    if (typeof window.doLogin === "function") {
      const origLogin = window.doLogin;
      window.doLogin = async function (...args) {
        const nextKey = getActivePortalKey();
        if (nextKey && nextKey !== lastPortalKey) {
          lastPortalKey = nextKey;
          if (typeof window.allSubs !== "undefined") window.allSubs = [];
          restorePortalSubsCache(); if (isFtth() && !window.__haronBootMetaStarted && Array.isArray(window.allSubs) && window.allSubs.length) { window.__haronBootMetaStarted = true; if (window.ftthHydrateCachedMeta) window.ftthHydrateCachedMeta(); if (window.renderList) window.renderList(); if (window.ftthEnsureOfficialFats) window.ftthEnsureOfficialFats(''); if (window.ftthStartMetaIndexer) window.ftthStartMetaIndexer(); }
        }
        return await origLogin.apply(this, args);
      };
    }

    // ربط renderList لحفظ الكاش المعزول وتطبيق تقسيم الصفحات والبطاقات الفورية
    if (typeof window.renderList === "function") {
      const origRender = window.renderList;
      window.renderList = function (...args) {
        const out = origRender.apply(this, args);
        if (Array.isArray(window.allSubs) && window.allSubs.length) {
          syncInstantMetricCards(window.allSubs);
          savePortalSubsCache(window.allSubs);
        }
        applyPaginationToSubsList();
        return out;
      };
    

    }

    // ربط openDetails لإظهار التعديل الفوري داخل تفاصيل مشترك SAS4
    if (typeof window.openDetails === "function") {
      const origOpen = window.openDetails;
      window.openDetails = async function (uid, ...rest) {
        const out = await origOpen.call(this, uid, ...rest);
        setTimeout(() => injectInlineSas4EditCard(uid), 400);
        setTimeout(() => injectInlineSas4EditCard(uid), 1150);
        return out;
      };
    }

    // استعادة فورية لكاش الصفحة الحالية عند فتح الموقع
    setTimeout(() => {
      lastPortalKey = getActivePortalKey();
      restorePortalSubsCache(); if (isFtth() && !window.__haronBootMetaStarted && Array.isArray(window.allSubs) && window.allSubs.length) { window.__haronBootMetaStarted = true; if (window.ftthHydrateCachedMeta) window.ftthHydrateCachedMeta(); if (window.renderList) window.renderList(); if (window.ftthEnsureOfficialFats) window.ftthEnsureOfficialFats(''); if (window.ftthStartMetaIndexer) window.ftthStartMetaIndexer(); }
    }, 300);
  });
})();
