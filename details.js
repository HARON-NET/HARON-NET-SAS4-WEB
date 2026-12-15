let activeDetailUid = null;
let activeDetailTab = "info";
let detailCache = {};
let devCfg = { type: "ubnt", proto: "https", autoIp: true, manualIp: "", user: "ubnt", pass: "", proxyUrl: "" };
let activeDevSubTab = "basic";

let _detLivePollTimer = null;
let _detUptimeTimer = null;
let _detLiveBusy = false;
let _detSpeedHistory = {};
let _detLiveSourceLabel = "بث الجلسة";
let _sasLiveEpSupport = {};
let _cpeByteSnap = {};
let _detCpeLiveInfo = null;

function ensureDetailParityStyles() {
  if (typeof document === "undefined" || document.getElementById("haronDet1to1Css")) return;
  const st = document.createElement("style");
  st.id = "haronDet1to1Css";
  st.textContent = `
    #subDetailView { max-width: 560px !important; margin: 0 auto !important; padding-bottom: 28px !important; }
    #subDetailView #detTabBody { display: block !important; grid-template-columns: none !important; }
    #subDetailView .hpro-det-receipt-btn, #subDetailView #haronSasActionsBar, #subDetailView #haronInlineEditCard { display: none !important; }
    .hdet-cta-main {
      width: 100%; min-height: 50px; border: none; border-radius: 999px;
      background: var(--m-green, #10B981); color: #042F2E;
      font-family: inherit; font-size: 15px; font-weight: 800;
      display: flex; align-items: center; justify-content: center; gap: 6px;
      cursor: pointer; margin-top: 12px; transition: transform .12s ease, opacity .15s ease;
    }
    .hdet-cta-main:active { transform: scale(0.97); }
    .hdet-cta-main:disabled { opacity: .6; cursor: wait; }
    .hdet-sub-row { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 9px; }
    .hdet-sub-btn {
      min-height: 44px; border: none; border-radius: 999px;
      font-family: inherit; font-size: 13.5px; font-weight: 800;
      display: flex; align-items: center; justify-content: center;
      cursor: pointer; transition: transform .12s ease;
    }
    .hdet-sub-btn:active { transform: scale(0.96); }
    .hdet-sub-btn.blue { background: rgba(56,189,248,0.14); color: #38BDF8; }
    .hdet-sub-btn.amber { background: rgba(245,158,11,0.15); color: #FBBF24; }
    .hdet-sec-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
    .hdet-sec-head .m3-det-sec-title { margin: 0 !important; }
    .hdet-mini-grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 8px 0 10px; }
    .hdet-mini-tile {
      background: var(--m-surface, rgba(15,23,42,.55));
      border: 1px solid var(--m-border, rgba(148,163,184,.14));
      border-radius: 15px; padding: 10px 12px;
    }
    .hdet-mini-tile span { display: block; font-size: 11px; font-weight: 700; color: var(--m-muted); margin-bottom: 4px; }
    .hdet-mini-tile b { display: block; font-size: 14.5px; font-weight: 800; color: var(--m-text); }
    .hdet-inline-tile {
      background: var(--m-surface, rgba(15,23,42,.55));
      border: 1px solid var(--m-border, rgba(148,163,184,.14));
      border-radius: 16px; padding: 10px 12px;
    }
    .hdet-save-pill {
      display: none; align-items: center; border: none;
      background: var(--m-green, #10B981); color: #042F2E;
      border-radius: 999px; padding: 4px 11px;
      font-family: inherit; font-size: 11.5px; font-weight: 800; cursor: pointer; flex-shrink: 0;
    }
    .hdet-ios-card {
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
      background: var(--m-surface, rgba(15,23,42,.6));
      border: 1px solid var(--m-border); border-radius: 16px;
      padding: 12px 13px; margin-bottom: 12px; cursor: pointer;
    }
    .hdet-ios-sw {
      width: 52px; height: 30px; border-radius: 999px; position: relative; flex-shrink: 0;
      background: rgba(148,163,184,.35); transition: background .2s ease;
    }
    .hdet-ios-sw.on { background: var(--m-green, #10B981); }
    .hdet-ios-sw::after {
      content: ""; position: absolute; top: 3px; left: 3px; width: 24px; height: 24px;
      border-radius: 50%; background: #fff; box-shadow: 0 2px 6px rgba(0,0,0,.35);
      transition: transform .2s ease;
    }
    .hdet-ios-sw.on::after { transform: translateX(22px); }
    .hdet-prof-item {
      width: 100%; display: flex; justify-content: space-between; align-items: center;
      padding: 12px 14px; margin-bottom: 7px; border-radius: 14px;
      border: 1px solid var(--m-border); background: var(--m-surface, rgba(15,23,42,.5));
      color: var(--m-text); font-family: inherit; font-size: 13.5px; font-weight: 800;
      cursor: pointer; text-align: right;
    }
    .hdet-prof-item.cur { border-color: var(--m-green, #10B981); background: rgba(16,185,129,.12); color: #34D399; }
  `;
  document.head.appendChild(st);
}

function detailToast(msg, ok = true) {
  if (typeof window.elToast === "function") return window.elToast(msg);
  let el = document.getElementById("haronDetToast");
  if (!el) {
    el = document.createElement("div");
    el.id = "haronDetToast";
    el.style.cssText = "position:fixed;bottom:24px;left:50%;transform:translateX(-50%);z-index:10120;background:var(--m-card,#0F172A);color:var(--m-text,#F8FAFC);border:1px solid #38BDF8;padding:10px 16px;border-radius:14px;font-size:13px;font-weight:800;box-shadow:0 10px 28px rgba(0,0,0,.5);transition:opacity .2s;max-width:92vw;text-align:center;";
    document.body.appendChild(el);
  }
  el.style.borderColor = ok ? "var(--m-green,#10B981)" : "var(--m-red,#EF4444)";
  el.textContent = msg;
  el.style.opacity = "1";
  clearTimeout(el._t);
  el._t = setTimeout(() => { el.style.opacity = "0"; }, 2800);
}

function stopDetailLiveMonitor() {
  if (_detLivePollTimer) { clearInterval(_detLivePollTimer); _detLivePollTimer = null; }
  if (_detUptimeTimer) { clearInterval(_detUptimeTimer); _detUptimeTimer = null; }
  _detLiveBusy = false;
  _detCpeLiveInfo = null;
}

function hideSubDetailUI() {
  stopDetailLiveMonitor();
  const v = document.getElementById("subDetailView");
  if (v) v.style.display = "none";
  const app = document.getElementById("appView");
  if (app) app.style.display = "block";
  activeDetailUid = null;
}

function closeSubDetail() {
  if (history.state && history.state.subDetail) {
    history.back();
  } else {
    hideSubDetailUI();
  }
}

window.addEventListener("popstate", () => {
  if (activeDetailUid !== null) hideSubDetailUI();
});

function escDet(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function fmtSessionHMS(sec) {
  sec = Number(sec || 0);
  if (sec <= 0) return "—";
  const d = Math.floor(sec / 86400);
  const h = String(Math.floor((sec % 86400) / 3600)).padStart(2, "0");
  const m = String(Math.floor((sec % 3600) / 60)).padStart(2, "0");
  const s = String(Math.floor(sec % 60)).padStart(2, "0");
  return (d ? d + "ي " : "") + `${h}:${m}:${s}`;
}

function fmtIQD(val) {
  const n = Number(val || 0);
  return "IQD " + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtSpeedVal(mbps) {
  const v = Math.max(0, Number(mbps || 0));
  if (v > 0 && v < 0.1) return Math.round(v * 1000) + " Kbps";
  return v.toFixed(2) + " Mbps";
}

function parseSasPriceInfo(ac) {
  const rawUnit = String((ac && ac.unit_price) || "").trim();
  const rawUser = (ac && ac.user_price !== undefined && ac.user_price !== null) ? ac.user_price : 0;
  const userPriceNum = Number(String(rawUser).replace(/,/g, "")) || 0;
  const unitDigits = rawUnit.replace(/,/g, "").match(/\d+(?:\.\d+)?/g);
  const parsedUnitNum = unitDigits ? Math.max(...unitDigits.map(Number).filter(Number.isFinite)) : 0;

  let displayTxt = "—";
  if (rawUnit && rawUnit !== "—" && rawUnit !== "null" && parsedUnitNum > 0) {
    displayTxt = /[a-zA-Z\u0600-\u06FF]/.test(rawUnit) ? rawUnit : fmtIQD(parsedUnitNum);
  } else if (userPriceNum > 0) {
    displayTxt = fmtIQD(userPriceNum);
  }

  const apiPrice = userPriceNum > 0 ? userPriceNum : parsedUnitNum;
  const realIqd = parsedUnitNum >= 1000 ? parsedUnitNum : (userPriceNum >= 1000 ? userPriceNum : parsedUnitNum || userPriceNum);
  return { apiPrice, realIqd, displayTxt };
}

function extractSasLiveSpeed(json) {
  if (!json || typeof json !== "object") return null;
  let d = json.data !== undefined ? json.data : json;
  if (Array.isArray(d)) d = d[0];
  if (!d || typeof d !== "object") return null;

  const numOf = (v) => {
    if (v === undefined || v === null || v === "") return null;
    if (typeof v === "number" && Number.isFinite(v)) return v;
    const s = String(v).trim().toLowerCase().replace(/,/g, "");
    const m = s.match(/-?\d+(?:\.\d+)?/);
    if (!m) return null;
    const n = parseFloat(m[0]);
    if (s.includes("gbps") || s.includes("gbit")) return n * 1e9;
    if (s.includes("mbps") || s.includes("mbit")) return n * 1e6;
    if (s.includes("kbps") || s.includes("kbit")) return n * 1e3;
    return n;
  };

  let dnRaw = numOf(d.download ?? d.down ?? d.dl ?? d.tx_bits_per_second ?? d.tx_bps ?? d.tx_rate ?? d.tx);
  let upRaw = numOf(d.upload ?? d.up ?? d.ul ?? d.rx_bits_per_second ?? d.rx_bps ?? d.rx_rate ?? d.rx);
  if (dnRaw === null && upRaw === null) return null;

  const toMbps = (val, isBitsHint) => {
    const v = Math.max(0, Number(val || 0));
    if (v === 0) return 0;
    if (isBitsHint || v > 500) return v / 1e6;
    return v;
  };
  const isBits = ("tx_bits_per_second" in d) || ("rx_bits_per_second" in d) || ("tx_bps" in d) || ("rx_bps" in d) || ("tx" in d) || ("rx" in d);
  return { dn: toMbps(dnRaw, isBits), up: toMbps(upRaw, isBits) };
}

function copyField(txt, el) {
  if (!txt || txt === "—") return;
  if (typeof haptic === "function") haptic(18);
  navigator.clipboard.writeText(String(txt)).then(() => {
    detailToast("✓ تم النسخ إلى الحافظة");
    if (el) {
      const old = el.textContent;
      el.textContent = "✓";
      setTimeout(() => { el.textContent = old; }, 900);
    }
  }).catch(() => {});
}

function switchDetailTab(tab) {
  activeDetailTab = tab;
  const tInfo = document.getElementById("tabBtnInfo");
  const tDev = document.getElementById("tabBtnDev");
  if (tInfo && tDev) {
    tInfo.className = "det-tab" + (tab === "info" ? " on" : "");
    tDev.className = "det-tab" + (tab === "device" ? " on" : "");
  }
  renderDetailBody();
  if (activeDetailUid) pollActiveSubscriberLive(activeDetailUid);
}

function loadSavedDevCfg(uid) {
  const globalProxy = (localStorage.getItem("haron_cpe_local_proxy") || "").trim();
  try {
    const raw = localStorage.getItem("sas4_dev_" + uid);
    if (raw) {
      devCfg = Object.assign({ type: "ubnt", proto: "https", autoIp: true, manualIp: "", user: "ubnt", pass: "", proxyUrl: globalProxy }, JSON.parse(raw));
      if (!devCfg.proxyUrl && globalProxy) devCfg.proxyUrl = globalProxy;
      return;
    }
  } catch (e) {}
  devCfg = { type: "ubnt", proto: "https", autoIp: true, manualIp: "", user: "ubnt", pass: "", proxyUrl: globalProxy };
}

function saveDevCfg(uid) {
  try {
    localStorage.setItem("sas4_dev_" + uid, JSON.stringify(devCfg));
    if (devCfg.proxyUrl !== undefined) {
      localStorage.setItem("haron_cpe_local_proxy", String(devCfg.proxyUrl || "").trim());
    }
  } catch (e) {}
}

/* === تخزين وإدارة السكتر / AP المتصل (مطابق للأندرويد) === */
function _sectorScopeKey() {
  const host = String(localStorage.getItem("sas4_login_url") || localStorage.getItem("sas4_api_base") || "default").replace(/[^a-z0-9]/gi, "_");
  const usr = String(localStorage.getItem("sas4_user") || "u").replace(/[^a-z0-9]/gi, "_");
  return `${host}_${usr}`;
}
function _loadSectorMap() {
  try { return JSON.parse(localStorage.getItem("haron_sub_sector_map_" + _sectorScopeKey()) || "{}") || {}; } catch (_) { return {}; }
}
function _saveSectorMap(m) {
  try { localStorage.setItem("haron_sub_sector_map_" + _sectorScopeKey(), JSON.stringify(m || {})); } catch (_) {}
}
function _loadSectorList() {
  try {
    const arr = JSON.parse(localStorage.getItem("haron_sector_list_" + _sectorScopeKey()) || "[]");
    if (Array.isArray(arr) && arr.length) return arr;
  } catch (_) {}
  return ["SECTOR A", "SECTOR B", "SECTOR C", "SECTOR D"];
}
function _saveSectorList(list) {
  const uniq = Array.from(new Set((list || []).map(x => String(x || "").trim()).filter(Boolean)));
  try { localStorage.setItem("haron_sector_list_" + _sectorScopeKey(), JSON.stringify(uniq)); } catch (_) {}
}
function getSubscriberSector(username) {
  const key = String(username || "").trim().toLowerCase();
  if (!key) return "";
  return String(_loadSectorMap()[key] || "").trim();
}
function setSubscriberSector(username, secName) {
  const key = String(username || "").trim().toLowerCase();
  if (!key) return;
  const map = _loadSectorMap();
  const clean = String(secName || "").trim();
  if (clean) {
    map[key] = clean;
    const list = _loadSectorList();
    if (!list.includes(clean)) { list.push(clean); _saveSectorList(list); }
  } else {
    delete map[key];
  }
  _saveSectorMap(map);
}

window.openWebSectorPickerModal = function(uid) {
  const s = allSubs.find(x => Number(x.id) === Number(uid));
  if (!s) return;
  const cur = getSubscriberSector(s.username);
  const list = _loadSectorList();
  let m = document.getElementById("haronSectorPickerModal");
  if (!m) {
    m = document.createElement("div");
    m.id = "haronSectorPickerModal";
    m.className = "modal-bg";
    m.style.zIndex = "10080";
    m.onclick = (e) => { if (e.target === m) m.style.display = "none"; };
    document.body.appendChild(m);
  }
  m.style.display = "flex";
  m.innerHTML = `
    <div class="card m3-sheet-box" style="width:100%;max-width:420px;max-height:84vh;overflow-y:auto">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
        <b style="font-size:16px;color:var(--m-text)">اختيار السكتر / AP المتصل</b>
        <button type="button" class="m3-circle-x" onclick="document.getElementById('haronSectorPickerModal').style.display='none'">✕</button>
      </div>
      <div style="font-size:12px;color:var(--m-muted);margin-bottom:10px">${escDet(s.fullName || s.username)}</div>
      <div style="display:flex;gap:6px;margin-bottom:12px">
        <input id="haronNewSectorInp" type="text" placeholder="أضف سكتر جديد (مثل SECTOR A)..." style="flex:1;margin:0;border-radius:14px">
        <button type="button" class="m3-tonal-pill primary" style="padding:0 14px" onclick="window.__haronPickSectorVal(${uid}, document.getElementById('haronNewSectorInp')?.value || '')">حفظ</button>
      </div>
      <div>
        ${list.map(sec => `<button type="button" class="hdet-prof-item ${sec === cur ? "cur" : ""}" onclick="window.__haronPickSectorVal(${uid}, '${escDet(sec)}')"><span>${escDet(sec)}</span><span>${sec === cur ? "✓" : "‹"}</span></button>`).join("")}
      </div>
      ${cur ? `<button type="button" class="btn btn-sm btn-ghost" style="margin-top:6px;color:#F87171;border-color:rgba(239,68,68,.4)" onclick="window.__haronPickSectorVal(${uid}, '')">إلغاء ربط المشترك بالسكتر</button>` : ""}
    </div>`;
};
window.__haronPickSectorVal = function(uid, val) {
  const s = allSubs.find(x => Number(x.id) === Number(uid));
  if (!s) return;
  const clean = String(val || "").trim();
  setSubscriberSector(s.username, clean);
  const m = document.getElementById("haronSectorPickerModal");
  if (m) m.style.display = "none";
  detailToast(clean ? `✓ تم ربط المشترك بـ ${clean}` : "تم إلغاء ربط المشترك بالسكتر");
  if (activeDetailUid === uid) renderDetailBody();
};

/* === Unified Subscriber Phone & Smart WhatsApp Engine (1:1 Android Parity) === */
function _webPhoneStoreKey() {
  const host = String(localStorage.getItem("sas4_login_url") || localStorage.getItem("sas4_api_base") || "default").replace(/[^a-z0-9]/gi, "_");
  const usr = String(localStorage.getItem("sas4_user") || "u").replace(/[^a-z0-9]/gi, "_");
  return `haron_sub_phones_${host}_${usr}`;
}
function _loadWebPhoneMap() {
  try { return JSON.parse(localStorage.getItem(_webPhoneStoreKey()) || "{}") || {}; } catch (_) { return {}; }
}
function _saveWebPhoneMap(m) {
  try { localStorage.setItem(_webPhoneStoreKey(), JSON.stringify(m || {})); } catch (_) {}
}
window.getEffectiveWebPhone = function(s) {
  if (!s) return "";
  const clean = (v) => {
    const t = String(v || "").trim();
    return (!t || t === "—" || t === "null") ? "" : t;
  };
  const m = _loadWebPhoneMap();
  return clean(s.phone) || clean(m[String(s.id)]) || clean(detailCache[s.id]?.ov?.phone) || "";
};
window.normalizeWebWaPhone = function(raw) {
  const d = String(raw || "").replace(/\D/g, "");
  if (d.length < 7) return "";
  if (d.startsWith("00")) return d.slice(2);
  if (d.startsWith("0")) return "964" + d.slice(1);
  if (d.length === 10 && d.startsWith("7")) return "964" + d;
  return d;
};
window.openWebPhoneModal = function(uid, afterAction) {
  const s = allSubs.find(x => Number(x.id) === Number(uid));
  if (!s) return;
  const cur = getEffectiveWebPhone(s);
  let m = document.getElementById("haronPhoneQuickModal");
  if (!m) {
    m = document.createElement("div");
    m.id = "haronPhoneQuickModal";
    m.className = "modal-bg";
    m.style.zIndex = "10080";
    m.onclick = (e) => { if (e.target === m) m.style.display = "none"; };
    document.body.appendChild(m);
  }
  m.style.display = "flex";
  m.innerHTML = `
    <div class="card m3-sheet-box" style="width:100%;max-width:410px">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
        <b style="font-size:16.5px;color:var(--m-text)">${cur ? "تعديل رقم هاتف المشترك" : "إضافة رقم هاتف للمشترك"}</b>
        <button type="button" class="m3-circle-x" onclick="document.getElementById('haronPhoneQuickModal').style.display='none'">✕</button>
      </div>
      <div style="font-size:12px;color:var(--m-muted);margin-bottom:12px">${escDet(s.fullName || s.username)} · يُفعّل واتساب والاتصال فوراً</div>
      <input id="haronPhoneQuickInp" type="tel" dir="ltr" value="${escDet(cur)}" placeholder="07701234567" style="border-radius:16px;font-size:16px;font-weight:800;text-align:left;margin-bottom:9px">
      <div style="display:flex;gap:6px;margin-bottom:12px" dir="ltr">
        ${["077","078","075","079"].map(p => `<button type="button" class="m3-pfx-chip" onclick="const i=document.getElementById('haronPhoneQuickInp');if(i&&!i.value){i.value='${p}';i.focus();}">${p}</button>`).join("")}
      </div>
      <button type="button" class="btn m3-pill-btn" onclick="saveWebSubscriberPhone(${s.id}, '${afterAction || ""}')">${afterAction === "wa" ? "حفظ وفتح واتساب" : afterAction === "call" ? "حفظ والاتصال الآن" : "حفظ رقم الهاتف"}</button>
      ${!afterAction ? `<div style="display:flex;gap:8px;margin-top:8px">
        <button type="button" class="m3-tonal-pill wa" style="flex:1" onclick="saveWebSubscriberPhone(${s.id}, 'wa')">حفظ وواتساب</button>
        <button type="button" class="m3-tonal-pill call" style="flex:1" onclick="saveWebSubscriberPhone(${s.id}, 'call')">حفظ واتصال</button>
      </div>` : ""}
    </div>`;
  setTimeout(() => document.getElementById("haronPhoneQuickInp")?.focus(), 40);
};
window.saveWebSubscriberPhone = async function(uid, afterAction) {
  const inp = document.getElementById("haronPhoneQuickInp");
  const clean = String(inp?.value || "").trim().replace(/[^0-9+]/g, "");
  if (clean.replace(/\D/g, "").length < 7) { detailToast("أدخل رقم هاتف صحيح (7 أرقام فأكثر)", false); return; }
  const map = _loadWebPhoneMap();
  map[String(uid)] = clean;
  _saveWebPhoneMap(map);
  const s = allSubs.find(x => Number(x.id) === Number(uid));
  if (s) s.phone = clean;
  if (detailCache[uid]?.ov) detailCache[uid].ov.phone = clean;
  const modal = document.getElementById("haronPhoneQuickModal");
  if (modal) modal.style.display = "none";
  detailToast("✓ تم حفظ رقم الهاتف بنجاح");

  if (!(typeof isFtthMode === "function" && isFtthMode()) && !(typeof isEarthlinkMode === "function" && isEarthlinkMode())) {
    try {
      const rGet = await sasReq("GET", "user/" + uid);
      if (rGet.ok && rGet.json && rGet.json.data) {
        const payload = Object.assign({}, rGet.json.data, { phone: clean });
        if (payload.password && !payload.confirm_password) payload.confirm_password = payload.password;
        await sasReq("PUT", "user/" + uid, payload);
      }
    } catch (_) {}
  }

  if (typeof renderList === "function") renderList();
  if (activeDetailUid === uid) renderDetailBody();
  if (afterAction === "wa") openWebWhatsAppMenu(uid);
  else if (afterAction === "call") window.location.href = "tel:" + clean;
};
window.openWebWhatsAppMenu = function(uid) {
  const s = allSubs.find(x => Number(x.id) === Number(uid));
  if (!s) return;
  const ph = getEffectiveWebPhone(s);
  const wa = normalizeWebWaPhone(ph);
  if (!wa) { openWebPhoneModal(uid, "wa"); return; }
  let m = document.getElementById("haronWaMenuModal");
  if (!m) {
    m = document.createElement("div");
    m.id = "haronWaMenuModal";
    m.className = "modal-bg";
    m.style.zIndex = "10080";
    m.onclick = (e) => { if (e.target === m) m.style.display = "none"; };
    document.body.appendChild(m);
  }
  const name = s.fullName || s.username || "";
  const plan = s.profile || "الإنترنت";
  const exp = String(s.expiration || "").slice(0, 10);
  const days = Math.max(0, Number(s.days || 0));
  const debt = Math.round(Number(s.loan || 0));
  const waUrl = (txt) => `https://wa.me/${wa}` + (txt ? `?text=${encodeURIComponent(txt)}` : "");
  m.style.display = "flex";
  m.innerHTML = `
    <div class="card m3-sheet-box" style="width:100%;max-width:410px">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
        <b style="font-size:16px;color:var(--m-text)">واتساب · ${escDet(name)}</b>
        <button type="button" class="m3-circle-x" onclick="document.getElementById('haronWaMenuModal').style.display='none'">✕</button>
      </div>
      <div style="font-size:12px;color:var(--m-green);font-weight:700;margin-bottom:12px" dir="ltr">${escDet(ph)}</div>
      <div class="m3-wa-group">
        <a class="m3-wa-row teal" target="_blank" rel="noopener" href="${waUrl('')}" onclick="document.getElementById('haronWaMenuModal').style.display='none'">فتح محادثة واتساب مباشرة</a>
        <a class="m3-wa-row sky" target="_blank" rel="noopener" href="${waUrl(`مرحباً ${name}، نود تذكيركم بأن اشتراككم (${plan}) سينتهي بتاريخ ${exp} (متبقي ${days} يوم).`)}" onclick="document.getElementById('haronWaMenuModal').style.display='none'">تذكير بقرب الانتهاء (${days} يوم)</a>
        <a class="m3-wa-row red" target="_blank" rel="noopener" href="${waUrl(`مرحباً ${name}، انتهى اشتراك الإنترنت الخاص بكم (${plan}) بتاريخ ${exp}. تواصلوا معنا للتجديد.`)}" onclick="document.getElementById('haronWaMenuModal').style.display='none'">إشعار انتهاء الاشتراك</a>
        ${debt > 0 ? `<a class="m3-wa-row amber" target="_blank" rel="noopener" href="${waUrl(`مرحباً ${name}، نود تذكيركم بوجود مبلغ دين قدره ${debt.toLocaleString("en-US")} دينار عراقي على حساب الإنترنت.`)}" onclick="document.getElementById('haronWaMenuModal').style.display='none'">تذكير بتسديد الدين (${debt.toLocaleString("en-US")} IQD)</a>` : ""}
        <button type="button" class="m3-wa-row muted" onclick="document.getElementById('haronWaMenuModal').style.display='none';openWebPhoneModal(${s.id})">تعديل رقم الهاتف</button>
      </div>
    </div>`;
};

/* === نافذة تأكيد التفعيل المطابقة 1:1 لتطبيق الأندرويد (تستبدل renewModal القديمة) === */
window._haronActModalState = { uid: 0, isPaid: true, apiPrice: 0, realIqd: 0, priceTxt: "—", profileName: "—" };

window.openWebActivationConfirmModal = async function(uid) {
  const s = (window.allSubs || []).find(x => Number(x.id) === Number(uid));
  if (!s) return;
  ensureDetailParityStyles();

  let ac = detailCache[uid]?.ac;
  if (!ac || (!ac.unit_price && !ac.user_price)) {
    detailToast("جاري جلب بيانات التفعيل...");
    const ra = await sasReq("GET", "user/activationData/" + uid);
    if (ra && ra.ok && ra.json && ra.json.data) {
      ac = ra.json.data;
      detailCache[uid] = Object.assign({ ov: {}, extId: 24, extName: "TEST" }, detailCache[uid] || {}, { ac });
    } else {
      ac = {};
    }
  }
  const pInfo = parseSasPriceInfo(ac);
  const defDebtIqd = window.HaronSmartAmount
    ? window.HaronSmartAmount.resolveDefaultDebtIqd(pInfo.apiPrice, pInfo.displayTxt)
    : (pInfo.realIqd >= 1000 ? pInfo.realIqd : 35000);

  window._haronActModalState = {
    uid,
    isPaid: true,
    apiPrice: pInfo.apiPrice,
    realIqd: pInfo.realIqd || defDebtIqd,
    priceTxt: pInfo.displayTxt,
    profileName: ac.profile_name || s.profile || "—"
  };

  let m = document.getElementById("haronActConfirmModal");
  if (!m) {
    m = document.createElement("div");
    m.id = "haronActConfirmModal";
    m.className = "modal-bg";
    m.style.zIndex = "10090";
    m.onclick = (e) => { if (e.target === m) m.style.display = "none"; };
    document.body.appendChild(m);
  }

  const debtPickerHtml = window.HaronSmartAmount
    ? window.HaronSmartAmount.renderHtml("hActDebtAmt", ["25", "35", "45", "50", "60", "75"], defDebtIqd, "اختر مبلغ الدين السريع (بالآلاف) أو اكتبه يدوياً:")
    : `<input id="hActDebtAmt" type="text" inputmode="decimal" dir="ltr" value="${Math.round(defDebtIqd / 1000)}" placeholder="35">`;

  m.style.display = "flex";
  m.innerHTML = `
    <div class="card m3-sheet-box" style="width:min(94vw,430px);max-height:88vh;overflow-y:auto">
      <div style="font-size:17px;font-weight:800;color:var(--m-text);margin-bottom:8px">⚡ تأكيد تفعيل المشترك</div>
      <div style="font-size:13.5px;color:var(--m-muted);line-height:1.75;margin-bottom:13px">
        المشترك: <b style="color:var(--m-text)">${escDet(s.fullName || s.username)}</b><br>
        الباقة: <b style="color:var(--m-text)" dir="ltr">${escDet(window._haronActModalState.profileName)}</b><br>
        السعر: <b style="color:var(--m-text)" dir="ltr">${escDet(pInfo.displayTxt)}</b>
      </div>

      <div class="hdet-ios-card" onclick="window.__haronToggleActPaidSwitch()">
        <div style="min-width:0;flex:1">
          <div id="hActPaidStatus" style="font-size:13.5px;font-weight:800;color:var(--m-green,#34D399)">✓ مدفوع (واصل)</div>
          <div id="hActPaidHint" style="font-size:11.5px;color:var(--m-muted);margin-top:2px">لن يُضاف مبلغ إلى بطاقة الديون</div>
        </div>
        <div id="hActPaidSwitch" class="hdet-ios-sw on"></div>
      </div>

      <div id="hActDebtWrap" style="display:none;margin-bottom:12px">${debtPickerHtml}</div>

      <div style="display:grid;grid-template-columns:1.4fr 0.65fr;gap:8px;margin-top:4px">
        <button id="hActConfirmBtn" type="button" class="btn m3-pill-btn green" style="margin:0" onclick="window.__haronSubmitActConfirm()">✓ تأكيد التفعيل</button>
        <button type="button" class="btn btn-ghost" style="margin:0;border-radius:999px" onclick="document.getElementById('haronActConfirmModal').style.display='none'">إلغاء</button>
      </div>
    </div>`;

  const inp = document.getElementById("hActDebtAmt");
  if (inp) {
    inp.addEventListener("input", () => window.__haronSyncActDebtUi());
  }
  const wrap = document.getElementById("hActDebtWrap");
  if (wrap) {
    wrap.addEventListener("click", () => setTimeout(() => window.__haronSyncActDebtUi(), 10));
  }
  if (window.HaronSmartAmount) window.HaronSmartAmount.sync("hActDebtAmt");
};

window.__haronSyncActDebtUi = function() {
  const st = window._haronActModalState;
  const hint = document.getElementById("hActPaidHint");
  const btn = document.getElementById("hActConfirmBtn");
  if (!st || st.isPaid) return;
  const raw = document.getElementById("hActDebtAmt")?.value || "";
  const iqd = window.HaronSmartAmount ? window.HaronSmartAmount.parseIqd(raw) : (Math.abs(parseFloat(raw) || 0) * 1000);
  if (iqd > 0) {
    if (hint) hint.textContent = `سيُضاف +${iqd.toLocaleString("en-US")} IQD تلقائياً للديون`;
    if (btn) btn.textContent = `✓ تأكيد (+${iqd.toLocaleString("en-US")} دين)`;
  } else {
    if (hint) hint.textContent = "اختر أو اكتب مبلغ الدين بالآلاف";
    if (btn) btn.textContent = "✓ تأكيد التفعيل";
  }
};

window.__haronToggleActPaidSwitch = function() {
  const st = window._haronActModalState;
  st.isPaid = !st.isPaid;
  const sw = document.getElementById("hActPaidSwitch");
  const ttl = document.getElementById("hActPaidStatus");
  const hint = document.getElementById("hActPaidHint");
  const wrap = document.getElementById("hActDebtWrap");
  const btn = document.getElementById("hActConfirmBtn");
  if (sw) sw.className = "hdet-ios-sw" + (st.isPaid ? " on" : "");
  if (st.isPaid) {
    if (ttl) { ttl.textContent = "✓ مدفوع (واصل)"; ttl.style.color = "var(--m-green,#34D399)"; }
    if (hint) hint.textContent = "لن يُضاف مبلغ إلى بطاقة الديون";
    if (wrap) wrap.style.display = "none";
    if (btn) { btn.textContent = "✓ تأكيد التفعيل"; btn.className = "btn m3-pill-btn green"; }
  } else {
    if (ttl) { ttl.textContent = "⚠ غير مدفوع (دين)"; ttl.style.color = "#F87171"; }
    if (wrap) wrap.style.display = "block";
    if (btn) btn.className = "btn m3-pill-btn amber";
    if (window.HaronSmartAmount) window.HaronSmartAmount.sync("hActDebtAmt");
    window.__haronSyncActDebtUi();
  }
};

window.__haronSubmitActConfirm = async function() {
  const st = window._haronActModalState;
  if (!st || !st.uid) return;
  let chosenDebt = 0;
  if (!st.isPaid) {
    const raw = document.getElementById("hActDebtAmt")?.value || "";
    chosenDebt = window.HaronSmartAmount ? window.HaronSmartAmount.parseIqd(raw) : (Math.abs(parseFloat(raw) || 0) * 1000);
    if (!chosenDebt || chosenDebt <= 0) {
      detailToast("يرجى اختيار أو إدخال مبلغ الدين بالآلاف", false);
      return;
    }
  }
  const btn = document.getElementById("hActConfirmBtn");
  if (btn) { btn.disabled = true; btn.textContent = "جاري التفعيل..."; }

  const r = await sasReq("POST", "user/activate", {
    method: "credit",
    pin: "",
    user_id: String(st.uid),
    money_collected: st.isPaid ? 1 : 0,
    comments: null,
    user_price: Number(st.apiPrice || 0),
    issue_invoice: 0,
    transaction_id: uuid(),
    activation_units: 1
  });

  if (btn) btn.disabled = false;
  if (r.ok && r.json && Number(r.json.status) === 200) {
    const modal = document.getElementById("haronActConfirmModal");
    if (modal) modal.style.display = "none";
    detailToast("✓ تم تفعيل اشتراك المشترك بنجاح");

    const _sObj = (window.allSubs || []).find(x => Number(x.id) === Number(st.uid)) || {};
    if (!st.isPaid && chosenDebt > 0 && window.HaronDebtEngine && typeof window.HaronDebtEngine.adjustUserDebt === "function") {
      try { await window.HaronDebtEngine.adjustUserDebt(st.uid, chosenDebt, `تفعيل اشتراك غير مدفوع (${st.profileName})`); } catch (_) {}
    }
    const _effDebt = (window.HaronDebtEngine && typeof window.HaronDebtEngine.resolveEffectiveDebt === "function")
      ? window.HaronDebtEngine.resolveEffectiveDebt(st.uid, Number(_sObj.loan || 0))
      : (Number(_sObj.loan || 0) + (!st.isPaid ? chosenDebt : 0));
    const _ph = (typeof getEffectiveWebPhone === "function") ? getEffectiveWebPhone(_sObj) : (_sObj.phone || "");
    const _comp = _sObj.sourceCompanyName || (typeof window.__haronResolveCompanyName === "function" ? window.__haronResolveCompanyName(localStorage.getItem("sas4_login_url") || "", "sas4") : "SAS4");
    const _exp = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    const _recAmt = st.isPaid ? st.realIqd : chosenDebt;

    if (typeof window.openWebActivationExportModal === "function") {
      window.openWebActivationExportModal({
        subscriberName: _sObj.fullName || _sObj.username || String(st.uid),
        username: _sObj.username || String(st.uid),
        phone: _ph,
        portalName: _comp,
        planName: st.profileName || _sObj.profile || "—",
        amount: _recAmt,
        isPaid: st.isPaid,
        addedDebt: !st.isPaid ? chosenDebt : 0,
        totalDebt: _effDebt,
        expiryDate: _exp
      });
    }
    if (typeof refreshAll === "function") refreshAll();
    if (activeDetailUid === st.uid) setTimeout(() => openDetails(st.uid), 650);
  } else {
    if (btn) btn.textContent = "✓ تأكيد التفعيل";
    detailToast("✗ " + ((typeof trMsg === "function" ? trMsg(r.json && r.json.message) : (r.json && r.json.message)) || "فشل التفعيل"), false);
  }
};

// توحيد زر «تجديد» في قائمة المشتركين ليفتح نفس نافذة التطبيق الحديثة بدل renewModal القديمة
window.openRenew = function(uid) {
  if (typeof isEarthlinkMode === "function" && isEarthlinkMode() && typeof elOpenRefill === "function") {
    const s = (window.allSubs || []).find(x => Number(x.id) === Number(uid));
    if (s) return elOpenRefill(s.username);
  }
  return window.openWebActivationConfirmModal(uid);
};

/* === نافذة تغيير الباقة النظيفة (مطابقة للتطبيق) === */
window.openWebChangeProfileModal = async function(uid) {
  const s = (window.allSubs || []).find(x => Number(x.id) === Number(uid));
  if (!s) return;
  if (!Array.isArray(window.profilesCache) || !window.profilesCache.length) {
    const rp = await sasReq("GET", "list/profile/0");
    if (rp.ok && rp.json && Array.isArray(rp.json.data)) window.profilesCache = rp.json.data;
  }
  const list = Array.isArray(window.profilesCache) ? window.profilesCache : [];
  if (!list.length) { detailToast("تعذر تحميل قائمة الباقات", false); return; }
  const curPid = Number(detailCache[uid]?.ac?.profile_id || 0);

  let m = document.getElementById("haronChangeProfModal");
  if (!m) {
    m = document.createElement("div");
    m.id = "haronChangeProfModal";
    m.className = "modal-bg";
    m.style.zIndex = "10085";
    m.onclick = (e) => { if (e.target === m) m.style.display = "none"; };
    document.body.appendChild(m);
  }
  m.style.display = "flex";
  m.innerHTML = `
    <div class="card m3-sheet-box" style="width:min(94vw,420px);max-height:82vh;overflow-y:auto">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
        <b style="font-size:16px;color:var(--m-text)">تغيير الباقة فوراً</b>
        <button type="button" class="m3-circle-x" onclick="document.getElementById('haronChangeProfModal').style.display='none'">✕</button>
      </div>
      <div style="font-size:12px;color:var(--m-muted);margin-bottom:10px">${escDet(s.fullName || s.username)} · الباقة الحالية: <b dir="ltr">${escDet(s.profile || "—")}</b></div>
      <div>
        ${list.map(p => {
          const isCur = Number(p.id) === curPid || String(p.name || "").toLowerCase() === String(s.profile || "").toLowerCase();
          return `<button type="button" class="hdet-prof-item ${isCur ? "cur" : ""}" onclick="window.__haronApplyProfilePick(${uid}, ${Number(p.id)}, '${escDet(p.name)}')">
            <span dir="ltr">${escDet(p.name)}</span>
            <span>${isCur ? "✓ الحالية" : "تغيير ‹"}</span>
          </button>`;
        }).join("")}
      </div>
    </div>`;
};

window.__haronApplyProfilePick = async function(uid, pid, pname) {
  if (!confirm(`تأكيد تغيير الباقة فوراً إلى (${pname})؟`)) return;
  const m = document.getElementById("haronChangeProfModal");
  if (m) m.style.display = "none";
  detailToast("جاري تغيير الباقة فوراً...");
  const r = await sasReq("POST", "user/changeProfile", { user_id: String(uid), profile_id: Number(pid), change_type: "immediate" });
  if (r.ok && r.json && Number(r.json.status) === 200) {
    detailToast("✓ تم تغيير الباقة بنجاح");
    if (typeof refreshAll === "function") refreshAll();
    if (activeDetailUid === uid) setTimeout(() => openDetails(uid), 600);
  } else {
    detailToast("✗ " + ((typeof trMsg === "function" ? trMsg(r.json && r.json.message) : (r.json && r.json.message)) || "فشل تغيير الباقة"), false);
  }
};

/* === محرّك السرعة الحية المباشر لصفحة المشترك وقسم الجهاز === */
function pushSpeedSample(uid, dn, up) {
  if (!_detSpeedHistory[uid]) _detSpeedHistory[uid] = [];
  const arr = _detSpeedHistory[uid];
  arr.push({ dn: Math.max(0, Number(dn || 0)), up: Math.max(0, Number(up || 0)), t: Date.now() });
  if (arr.length > 26) arr.shift();
}

function drawLiveSpeedSparkline(uid) {
  const cv = document.getElementById("devLiveSpeedChart");
  if (!cv) return;
  const ctx = cv.getContext("2d");
  if (!ctx) return;
  const w = cv.width, h = cv.height;
  ctx.clearRect(0, 0, w, h);

  const hist = _detSpeedHistory[uid] || [];
  ctx.strokeStyle = "rgba(148,163,184,0.14)";
  ctx.lineWidth = 1;
  for (let i = 1; i <= 3; i++) {
    const gy = (h / 4) * i;
    ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
  }
  if (!hist.length) return;

  const maxV = Math.max(1, ...hist.map(p => Math.max(p.dn, p.up))) * 1.18;
  const drawCurve = (key, strokeCol, fillCol) => {
    if (hist.length < 2) {
      const y = h - 6 - ((hist[0][key] / maxV) * (h - 14));
      ctx.strokeStyle = strokeCol; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      return;
    }
    const step = w / Math.max(1, hist.length - 1);
    ctx.beginPath();
    hist.forEach((pt, idx) => {
      const x = idx * step;
      const y = h - 6 - ((pt[key] / maxV) * (h - 14));
      if (idx === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = strokeCol; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath();
    ctx.fillStyle = fillCol; ctx.fill();
  };
  drawCurve("dn", "#34D399", "rgba(52,211,153,0.14)");
  drawCurve("up", "#38BDF8", "rgba(56,189,248,0.10)");
}

window.updateDetailLiveDom = function(uid) {
  if (!activeDetailUid || Number(uid) !== Number(activeDetailUid)) return;
  const s = allSubs.find(x => Number(x.id) === Number(uid));
  if (!s) return;

  const dnTxt = fmtSpeedVal(s.dn);
  const upTxt = fmtSpeedVal(s.up);
  const upTimeTxt = fmtSessionHMS(s.uptime);
  const trafTxt = (typeof fmtBytes === "function") ? fmtBytes(s.traffic) : String(s.traffic || 0);

  const setTxt = (id, v) => { const el = document.getElementById(id); if (el && el.textContent !== v) el.textContent = v; };
  setTxt("detLiveDn", dnTxt);
  setTxt("detLiveUp", upTxt);
  setTxt("detLiveUptime", upTimeTxt);
  setTxt("detLiveTraffic", trafTxt);
  setTxt("devLiveDn", dnTxt);
  setTxt("devLiveUp", upTxt);
  setTxt("devLiveUptime", upTimeTxt);
  setTxt("devLiveBasicSpd", `↓ ${dnTxt} / ↑ ${upTxt}`);
  setTxt("devLiveSrcBadge", _detLiveSourceLabel);
  if (s.ip) setTxt("detLiveIpVal", s.ip);
  if (s.mac) setTxt("detLiveMacVal", s.mac);

  const avgEl = document.getElementById("devLiveAvgHint");
  if (avgEl) {
    if (s.isOnline && s.uptime > 0 && (s.outBytes > 0 || s.inBytes > 0)) {
      const avgDn = (s.outBytes * 8) / (s.uptime * 1e6);
      const avgUp = (s.inBytes * 8) / (s.uptime * 1e6);
      avgEl.textContent = `متوسط الجلسة: ↓ ${fmtSpeedVal(avgDn)} · ↑ ${fmtSpeedVal(avgUp)}`;
    } else if (s.isOnline) {
      avgEl.textContent = "بث حي نشط · يتم التحديث كل 2.5 ثانية";
    } else {
      avgEl.textContent = "المشترك غير متصل حالياً";
    }
  }
  drawLiveSpeedSparkline(uid);
};

async function pollActiveSubscriberLive(uid) {
  if (!activeDetailUid || Number(uid) !== Number(activeDetailUid) || _detLiveBusy) return;
  if (document.hidden) return;
  const s = allSubs.find(x => Number(x.id) === Number(uid));
  if (!s) return;
  _detLiveBusy = true;
  try {
    let gotLive = false;
    const nowSec = Date.now() / 1000;

    const ip = devCfg.autoIp ? (s.ip || "") : (devCfg.manualIp || "");
    if (activeDetailTab === "device" && ip && devCfg.proxyUrl) {
      try {
        const prx = String(devCfg.proxyUrl).trim().replace(/\/+$/, "");
        const scheme = devCfg.proto === "ssh" ? "http" : devCfg.proto;
        const rCpe = await fetch(`${prx}/status?ip=${encodeURIComponent(ip)}&proto=${encodeURIComponent(scheme)}&user=${encodeURIComponent(devCfg.user || "ubnt")}&pass=${encodeURIComponent(devCfg.pass || "")}`, { method: "GET" });
        if (rCpe.ok) {
          const jCpe = await rCpe.json().catch(() => null);
          if (jCpe) {
            _detCpeLiveInfo = jCpe;
            const ifaces = Array.isArray(jCpe.interfaces) ? jCpe.interfaces : [];
            const wlan = ifaces.find(x => /ath|wlan|wifi/i.test(String(x.ifname || ""))) || ifaces[0];
            const st = wlan && wlan.status ? wlan.status : (wlan && wlan.stats ? wlan.stats : null);
            const rxB = Number((st && (st.rx_bytes ?? st.rx)) || 0);
            const txB = Number((st && (st.tx_bytes ?? st.tx)) || 0);
            if (rxB > 0 || txB > 0) {
              const prev = _cpeByteSnap[uid];
              if (prev && (nowSec - prev.t) >= 0.4) {
                const dt = nowSec - prev.t;
                s.dn = Math.max(0, ((rxB - prev.rx) * 8) / (dt * 1e6));
                s.up = Math.max(0, ((txB - prev.tx) * 8) / (dt * 1e6));
                _detLiveSourceLabel = "بث مباشر من جهاز CPE";
                gotLive = true;
              }
              _cpeByteSnap[uid] = { rx: rxB, tx: txB, t: nowSec };
            }
          }
        }
      } catch (_) {}
    }

    const baseKey = localStorage.getItem("sas4_api_base") || "default";
    if (!gotLive && s.isOnline && _sasLiveEpSupport[baseKey] !== false && !(typeof isFtthMode === "function" && isFtthMode()) && !(typeof isEarthlinkMode === "function" && isEarthlinkMode())) {
      try {
        const rLt = await sasReq("GET", "user/liveTraffic/" + uid);
        if (rLt && rLt.ok && rLt.json) {
          const sp = extractSasLiveSpeed(rLt.json);
          if (sp) {
            _sasLiveEpSupport[baseKey] = true;
            s.dn = sp.dn; s.up = sp.up;
            _detLiveSourceLabel = "بث حي MikroTik";
            gotLive = true;
          } else if (Number(rLt.json.status || rLt.status) === 404 || Number(rLt.json.status || rLt.status) === 405) {
            _sasLiveEpSupport[baseKey] = false;
          }
        } else if (rLt && (rLt.status === 404 || rLt.status === 405 || rLt.status === 501)) {
          _sasLiveEpSupport[baseKey] = false;
        }
      } catch (_) {}
    }

    if (!gotLive && !(typeof isFtthMode === "function" && isFtthMode()) && !(typeof isEarthlinkMode === "function" && isEarthlinkMode())) {
      const ro = await sasReq("POST", "index/online", {
        page: 1, count: 20, sortBy: null, direction: "asc",
        search: s.username || "",
        columns: ["id","username","framedipaddress","callingstationid","acctsessiontime","acctinputoctets","acctoutputoctets","acctinputgigawords","acctoutputgigawords"]
      });
      if (ro && ro.ok && ro.json && Array.isArray(ro.json.data)) {
        const hit = ro.json.data.find(x => (x.user_details && Number(x.user_details.id) === Number(uid)) || String(x.username || "").toLowerCase() === String(s.username || "").toLowerCase());
        if (hit) {
          const inB = (typeof parseOctet64 === "function") ? parseOctet64(hit.acctinputoctets, hit.acctinputgigawords) : Number(hit.acctinputoctets || 0);
          const outB = (typeof parseOctet64 === "function") ? parseOctet64(hit.acctoutputoctets, hit.acctoutputgigawords) : Number(hit.acctoutputoctets || 0);
          const rt = (typeof computeRates === "function") ? computeRates(uid, inB, outB, nowSec) : { dn: 0, up: 0 };
          s.isOnline = true;
          if (hit.radacctid || hit.id) s.rad = hit.radacctid || hit.id;
          if (hit.framedipaddress) s.ip = hit.framedipaddress;
          if (hit.callingstationid) s.mac = hit.callingstationid;
          if (hit.nas_details && hit.nas_details.shortname) s.nas = hit.nas_details.shortname;
          if (Number(hit.acctsessiontime || 0) > 0) s.uptime = Number(hit.acctsessiontime);
          s.inBytes = inB; s.outBytes = outB;
          s.dn = Number(rt.dn || 0); s.up = Number(rt.up || 0);
          _detLiveSourceLabel = (s.dn > 0 || s.up > 0) ? "بث حي RADIUS" : "متصل · بانتظار نبضة السيرفر";
        } else {
          s.isOnline = false; s.dn = 0; s.up = 0;
          _detLiveSourceLabel = "غير متصل";
        }
      }
    }

    pushSpeedSample(uid, s.dn, s.up);
    window.updateDetailLiveDom(uid);
  } catch (_) {
  } finally {
    _detLiveBusy = false;
  }
}

function startDetailLiveMonitor(uid) {
  stopDetailLiveMonitor();
  const s = allSubs.find(x => Number(x.id) === Number(uid));
  if (s) pushSpeedSample(uid, s.dn, s.up);
  pollActiveSubscriberLive(uid);
  _detLivePollTimer = setInterval(() => {
    if (activeDetailUid === uid) pollActiveSubscriberLive(uid);
  }, 2500);
  _detUptimeTimer = setInterval(() => {
    if (activeDetailUid !== uid) return;
    const sub = allSubs.find(x => Number(x.id) === Number(uid));
    if (sub && sub.isOnline && Number(sub.uptime || 0) > 0) {
      sub.uptime = Number(sub.uptime) + 1;
      const t = fmtSessionHMS(sub.uptime);
      const e1 = document.getElementById("detLiveUptime");
      const e2 = document.getElementById("devLiveUptime");
      if (e1) e1.textContent = t;
      if (e2) e2.textContent = t;
    }
  }, 1000);
}

/* === التعديل الفوري للاسم والعنوان وكلمة السر بالضغط (مطابق للأندرويد) === */
window.focusInlineNameEdit = function() {
  const inp = document.getElementById("detInlineNameInp");
  if (!inp) return;
  inp.scrollIntoView({ behavior: "smooth", block: "center" });
  inp.focus();
  inp.select();
  const btn = document.getElementById("detSaveNameBtn");
  if (btn) btn.style.display = "inline-flex";
};

window.onDetInlineFieldInput = function(field) {
  const map = {
    fullName: { inp: "detInlineNameInp", btn: "detSaveNameBtn" },
    address: { inp: "detInlineAddrInp", btn: "detSaveAddrBtn" },
    password: { inp: "detInlinePassInp", btn: "detSavePassBtn" }
  };
  const cfg = map[field];
  if (!cfg) return;
  const inp = document.getElementById(cfg.inp);
  const btn = document.getElementById(cfg.btn);
  if (!inp || !btn) return;
  const orig = inp.getAttribute("data-orig") || "";
  const changed = inp.value.trim() !== orig.trim();
  btn.style.display = (changed || document.activeElement === inp) ? "inline-flex" : "none";
};

window.onDetPassFocus = function() {
  const inp = document.getElementById("detInlinePassInp");
  const btn = document.getElementById("detSavePassBtn");
  if (inp && inp.type === "password") {
    inp.type = "text";
    const tg = document.getElementById("detPassToggleBtn");
    if (tg) tg.textContent = "إخفاء";
  }
  if (btn) btn.style.display = "inline-flex";
};

window.saveDetailInlineField = async function(uid, field) {
  const cfgMap = {
    fullName: { inp: "detInlineNameInp", btn: "detSaveNameBtn", okMsg: "✓ تم حفظ الاسم بنجاح" },
    address: { inp: "detInlineAddrInp", btn: "detSaveAddrBtn", okMsg: "✓ تم حفظ العنوان بنجاح" },
    password: { inp: "detInlinePassInp", btn: "detSavePassBtn", okMsg: "✓ تم حفظ كلمة السر بنجاح" }
  };
  const cfg = cfgMap[field];
  if (!cfg) return;
  const inp = document.getElementById(cfg.inp);
  const btn = document.getElementById(cfg.btn);
  if (!inp) return;
  const val = inp.value.trim();
  if (field === "fullName" && !val) { detailToast("الاسم لا يمكن أن يكون فارغاً", false); return; }
  if (field === "password" && !val) { detailToast("أدخل كلمة السر الجديدة", false); return; }

  if (btn) { btn.disabled = true; btn.textContent = "..."; }
  try {
    const rGet = await sasReq("GET", "user/" + uid);
    const rawUser = (rGet && rGet.ok && rGet.json) ? (rGet.json.data || rGet.json) : null;
    if (!rawUser || typeof rawUser !== "object") throw new Error("تعذر جلب بيانات المشترك من السيرفر");
    const payload = Object.assign({}, rawUser);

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

    const rPut = await sasReq("PUT", "user/" + uid, payload);
    const ok = rPut && rPut.ok && (!rPut.json || Number(rPut.json.status || 200) <= 201);
    if (!ok) throw new Error((rPut && rPut.json && (rPut.json.message || rPut.json.error)) || "فشل الحفظ على السيرفر");

    inp.setAttribute("data-orig", val);
    if (btn) { btn.disabled = false; btn.textContent = "حفظ"; btn.style.display = "none"; }
    inp.blur();

    const s = allSubs.find(x => Number(x.id) === Number(uid));
    if (field === "fullName") {
      if (s) { s.fullName = val; s.initial = val.charAt(0) || "م"; }
      const hName = document.getElementById("detHeaderName");
      const heroName = document.getElementById("detHeroName");
      if (hName) hName.textContent = val;
      if (heroName) heroName.textContent = val;
      if (typeof renderList === "function") renderList();
    } else if (field === "address") {
      if (s) s.address = val;
      if (detailCache[uid]?.ov) detailCache[uid].ov.address = val;
    } else if (field === "password") {
      if (detailCache[uid]?.ov) detailCache[uid].ov.password = val;
      inp.setAttribute("data-pass", val);
    }
    detailToast(cfg.okMsg, true);
  } catch (e) {
    if (btn) { btn.disabled = false; btn.textContent = "حفظ"; }
    detailToast("✗ " + (e.message || "تعذر الحفظ"), false);
  }
};

window.__haronOpenDetailShell = function(opts) {
  const o = opts || {};
  ensureDetailParityStyles();
  stopDetailLiveMonitor();
  const fm = document.getElementById("ftthModal");
  if (fm) fm.style.display = "none";
  if (!(history.state && history.state.subDetail)) {
    history.pushState({ subDetail: o.uid }, "");
  }
  activeDetailUid = o.uid;
  activeDetailTab = "info";
  loadSavedDevCfg(o.uid);

  let view = document.getElementById("subDetailView");
  if (!view) {
    view = document.createElement("div");
    view.id = "subDetailView";
    view.className = "wrap";
    document.body.appendChild(view);
  }
  const app = document.getElementById("appView");
  if (app) app.style.display = "none";
  view.style.display = "block";
  window.scrollTo(0, 0);

  const infoLbl = o.infoLabel || "بيانات المشترك";
  const devLbl = o.devLabel || "جهاز المشترك";
  const tabFn = o.tabHandler || "switchDetailTab";

  view.innerHTML = `
    <div class="m3-det-header">
      <button type="button" class="m3-det-back" onclick="closeSubDetail()">›</button>
      <div class="m3-det-hmeta">
        <b id="detHeaderName">${escDet(o.title || "")}</b>
        <small dir="ltr">${escDet(o.subtitle || "")}</small>
      </div>
    </div>
    <div class="det-tabs m3-det-tabs">
      <button id="tabBtnInfo" type="button" class="det-tab on" onclick="${tabFn}('info')">${escDet(infoLbl)}</button>
      <button id="tabBtnDev" type="button" class="det-tab" onclick="${tabFn}('device')">${escDet(devLbl)}</button>
    </div>
    <div id="detTabBody"></div>
  `;
  return document.getElementById("detTabBody");
};

window.openDetails = async function(uid) {
  if (typeof isEarthlinkMode === "function" && isEarthlinkMode() && typeof elOpenDetails === "function") return elOpenDetails(uid);
  if (typeof isFtthMode === "function" && isFtthMode() && typeof ftthOpenDetails === "function") return ftthOpenDetails(uid);
  ensureDetailParityStyles();
  if (!(history.state && history.state.subDetail)) {
    history.pushState({ subDetail: uid }, "");
  }
  activeDetailUid = uid;
  activeDetailTab = "info";
  loadSavedDevCfg(uid);

  let view = document.getElementById("subDetailView");
  if (!view) {
    view = document.createElement("div");
    view.id = "subDetailView";
    view.className = "wrap";
    document.body.appendChild(view);
  }

  const s = allSubs.find(x => Number(x.id) === Number(uid)) || { id: uid, username: String(uid), fullName: String(uid), initial: "م" };
  document.getElementById("appView").style.display = "none";
  view.style.display = "block";
  window.scrollTo(0, 0);

  view.innerHTML = `
    <div class="m3-det-header">
      <button type="button" class="m3-det-back" onclick="closeSubDetail()">›</button>
      <div class="m3-det-hmeta">
        <b id="detHeaderName" style="cursor:pointer" title="اضغط لتعديل الاسم" onclick="focusInlineNameEdit()">${escDet(s.fullName || s.username)}</b>
        <small dir="ltr">${escDet(s.username || "")} · #${uid}</small>
      </div>
    </div>
    <div class="det-tabs m3-det-tabs">
      <button id="tabBtnInfo" type="button" class="det-tab on" onclick="switchDetailTab('info')">بيانات المشترك</button>
      <button id="tabBtnDev" type="button" class="det-tab" onclick="switchDetailTab('device')">جهاز المشترك</button>
    </div>
    <div id="detTabBody"></div>
  `;

  renderDetailBody();
  startDetailLiveMonitor(uid);

  const [ro, ra, re, rl, rp] = await Promise.all([
    sasReq("GET", "user/overview/" + uid),
    sasReq("GET", "user/activationData/" + uid),
    sasReq("GET", "user/extensionData/" + uid),
    sasReq("GET", "allowedExtensions/3"),
    profilesCache.length ? Promise.resolve({ ok: true, json: { data: profilesCache } }) : sasReq("GET", "list/profile/0")
  ]);

  if (rp.ok && rp.json && Array.isArray(rp.json.data)) profilesCache = rp.json.data;
  const ov = (ro.ok && ro.json && ro.json.data) ? ro.json.data : {};
  const ac = (ra.ok && ra.json && ra.json.data) ? ra.json.data : {};
  let extId = 24, extName = "Test";
  if (rl.ok && rl.json && Array.isArray(rl.json.data) && rl.json.data.length) {
    extId = Number(rl.json.data[0].id || 24);
    extName = String(rl.json.data[0].name || "Test");
  }
  detailCache[uid] = { ov, ac, extId, extName };
  if (activeDetailUid === uid) renderDetailBody();
};

function renderDetailBody() {
  const uid = activeDetailUid;
  const box = document.getElementById("detTabBody");
  if (!box || !uid) return;
  if (typeof isEarthlinkMode === "function" && isEarthlinkMode()) {
    const sEl = allSubs.find(x => Number(x.id) === Number(uid));
    if (activeDetailTab === "device") {
      if (sEl) { renderDeviceTab(box, sEl); drawLiveSpeedSparkline(uid); }
      return;
    }
    if (typeof window.__haronRenderElDetail === "function") {
      window.__haronRenderElDetail();
      return;
    }
  }
  if (typeof isFtthMode === "function" && isFtthMode()) {
    if (typeof window.__haronRenderFtthDetail === "function") {
      window.__haronRenderFtthDetail();
      return;
    }
  }
  const s = allSubs.find(x => Number(x.id) === Number(uid));
  if (!s) return;

  if (activeDetailTab === "device") {
    renderDeviceTab(box, s);
    drawLiveSpeedSparkline(uid);
    return;
  }

  const cached = detailCache[uid] || { ov: {}, ac: {}, extId: 24, extName: "Test" };
  const ov = cached.ov || {};
  const ac = cached.ac || {};
  const pInfo = parseSasPriceInfo(ac);
  const priceTxt = pInfo.displayTxt;
  const tone = !s.isActive ? "red" : (Number(s.days) <= 5 ? "amber" : (s.isOnline ? "green" : "red"));
  const stTxt = s.isOnline ? "● متصل الآن" : (s.isActive ? "● غير متصل" : "● منتهي");
  const stCls = s.isOnline ? "green" : "red";
  const daysNum = s.isActive ? Number(s.days || 0) : 0;
  const daysPct = s.isActive ? Math.max(6, Math.min(100, Math.round((daysNum / 30) * 100))) : 0;
  const debtVal = Math.round(
    (window.HaronDebtEngine && typeof window.HaronDebtEngine.resolveEffectiveDebt === "function")
      ? window.HaronDebtEngine.resolveEffectiveDebt(uid, Number(s.loan || 0))
      : Number(s.loan || 0)
  );

  const effPh = getEffectiveWebPhone(s);
  const hasPh = effPh.replace(/\D/g, "").length >= 7;
  const cleanName = (s.fullName && s.fullName !== "—") ? s.fullName : (s.username || "");
  const cleanAddr = (ov.address && ov.address !== "—" && ov.address !== "null") ? ov.address : (s.address || "");
  const cleanPass = (ov.password && ov.password !== "—" && ov.password !== "null") ? String(ov.password) : "";
  const linkedSec = getSubscriberSector(s.username);
  const actBtnTxt = priceTxt !== "—" ? `تفعيل المشترك · ${priceTxt}` : "تفعيل / تجديد المشترك";

  box.innerHTML = `
    <!-- 1. بطاقة البطل الكاملة (مطابقة 1:1 للتطبيق) -->
    <div class="card m3-det-hero">
      <div class="m3-det-hero-top">
        <div style="display:flex;align-items:center;gap:11px;min-width:0">
          <div class="m3-sub-av-wrap">
            <div class="mgr-avatar ${tone}" style="width:48px;height:48px;font-size:18px">${escDet(s.initial || "م")}</div>
            <span class="m3-sub-dot ${tone}"></span>
          </div>
          <div style="min-width:0">
            <div id="detHeroName" onclick="focusInlineNameEdit()" title="اضغط لتعديل الاسم" style="font-size:17px;font-weight:800;color:var(--m-text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer">${escDet(cleanName)}</div>
            <div style="font-size:12px;color:var(--m-muted);margin-top:2px;cursor:pointer" dir="ltr" onclick="copyField('${escDet(s.username)}', this)">${escDet(s.username)}</div>
          </div>
        </div>
        <span class="mgr-pill ${stCls}">${stTxt}</span>
      </div>

      <div class="m3-det-cycle">
        <div class="m3-det-cycle-row">
          <div>
            <b class="m3-st-val ${tone}" style="font-size:28px;display:inline">${daysNum}</b>
            <span style="font-size:12px;color:var(--m-muted);font-weight:700;margin-right:4px">${s.isActive ? "يوم متبقي" : "منتهي"}</span>
          </div>
          <div style="text-align:left">
            <div style="font-size:10.5px;color:var(--m-muted)">تاريخ الانتهاء</div>
            <b style="font-size:12.5px;color:var(--m-text)" dir="ltr">${escDet(String(s.expiration || "—").slice(0, 16))}</b>
          </div>
        </div>
        <div class="m3-days-track" style="height:6px;margin:8px 0 0"><div class="m3-days-fill ${tone}" style="width:${daysPct}%"></div></div>
      </div>

      <!-- شريط التواصل والهاتف -->
      <div class="m3-det-comm">
        <div style="min-width:0;flex:1">
          <div style="font-size:10px;color:var(--m-muted);font-weight:700">هاتف المشترك</div>
          <div style="font-size:13.5px;font-weight:800;color:${hasPh ? "var(--m-text)" : "var(--m-muted)"}" dir="ltr">${hasPh ? escDet(effPh) : "لا يوجد رقم هاتف مسجّل"}</div>
        </div>
        <div style="display:flex;gap:5px;flex-shrink:0">
          ${hasPh ? `<button type="button" class="m3-tonal-pill wa" onclick="openWebWhatsAppMenu(${uid})">واتساب</button>
          <a class="m3-tonal-pill call" href="tel:${escDet(effPh)}">اتصال</a>
          <button type="button" class="m3-tonal-pill neutral" onclick="openWebPhoneModal(${uid})">تعديل</button>`
          : `<button type="button" class="m3-tonal-pill primary" onclick="openWebPhoneModal(${uid})">+ إضافة رقم هاتف</button>`}
        </div>
      </div>

      <!-- زر التفعيل الأساسي وصف تغيير الباقة والتمديد (داخل بطاقة البطل تماماً مثل التطبيق) -->
      <button id="detActBtn" type="button" class="hdet-cta-main" onclick="openWebActivationConfirmModal(${uid})">${escDet(actBtnTxt)}</button>
      <div class="hdet-sub-row">
        <button id="detProfBtn" type="button" class="hdet-sub-btn blue" onclick="openWebChangeProfileModal(${uid})">تغيير الباقة</button>
        <button id="detExtBtn" type="button" class="hdet-sub-btn amber" onclick="detailDoExtend(${uid}, ${cached.extId})">تمديد مؤقت (${escDet(cached.extName)})</button>
      </div>
      <div id="detActMsg" class="status" style="display:none;margin-top:8px"></div>
    </div>

    <!-- 2. شبكة Bento 2×2 تونالية تفاعلية -->
    <div class="m3-det-kpi-grid">
      <div class="m3-det-kpi blue">
        <span>الاستهلاك اليومي</span>
        <b id="detLiveTraffic" dir="ltr">${fmtBytes(s.traffic)}</b>
        <small style="font-size:10.5px;opacity:.7;margin-top:2px;display:block">اليوم</small>
      </div>
      <div class="m3-det-kpi plum" style="cursor:pointer" onclick="openWebChangeProfileModal(${uid})">
        <span>الباقة الحالية</span>
        <b dir="ltr">${escDet(s.profile || "—")}</b>
        <small style="font-size:10.5px;opacity:.75;margin-top:2px;display:block">اضغط للتغيير ‹</small>
      </div>
      <div class="m3-det-kpi slate">
        <span>سعر التجديد · 30 يوم</span>
        <b dir="ltr">${escDet(priceTxt)}</b>
      </div>
      <div class="m3-det-kpi ${debtVal > 0 ? "amber" : "teal"}" style="cursor:pointer" onclick="window.__haronDebtModal && window.__haronDebtModal(${uid})">
        <span>الدين المسجل</span>
        <b dir="ltr">${debtVal.toLocaleString("en-US")} IQD</b>
        <small style="font-size:10.5px;opacity:.85;margin-top:2px;display:block">إضافة / تسديد ‹</small>
      </div>
    </div>

    <!-- 3. الشبكة والجلسة الحية (مطابقة 1:1 للتطبيق) -->
    <div class="card m3-det-card">
      <div class="hdet-sec-head">
        <div class="m3-det-sec-title">الشبكة والجلسة الحية</div>
        <span class="mgr-pill ${stCls}" style="font-size:11px;padding:3px 10px">${s.isOnline ? "● متصل" : "● غير متصل"}</span>
      </div>
      <div class="m3-det-ip-box" onclick="copyField('${escDet(s.ip || "")}', this)">
        <span>عنوان الآيبي (IP · اضغط للنسخ)</span>
        <b id="detLiveIpVal" dir="ltr">${escDet(s.ip || "—")}</b>
      </div>
      <div class="m3-det-speed-row">
        <div class="m3-det-spd dl"><span>⬇ التحميل الآن</span><b id="detLiveDn" dir="ltr">${fmtSpeedVal(s.dn)}</b></div>
        <div class="m3-det-spd ul"><span>⬆ الرفع الآن</span><b id="detLiveUp" dir="ltr">${fmtSpeedVal(s.up)}</b></div>
      </div>
      <div class="hdet-mini-grid2">
        <div class="hdet-mini-tile"><span>مدة الجلسة</span><b id="detLiveUptime" dir="ltr">${fmtSessionHMS(s.uptime)}</b></div>
        <div class="hdet-mini-tile"><span>الخدمة</span><b dir="ltr">PPPoE</b></div>
      </div>
      <div class="kv-row"><span>سيرفر NAS</span><b dir="ltr">${escDet(s.nas || "—")}</b></div>
      <div class="kv-row" style="border:none;padding-bottom:0"><span>Caller-ID / MAC</span><b id="detLiveMacVal" dir="ltr" style="cursor:pointer" onclick="copyField('${escDet(s.mac || "")}', this)">${escDet(s.mac || "—")}</b></div>
      ${s.isOnline && s.rad ? `<button type="button" class="m3-det-danger-btn" onclick="detailDoDisconnect(${uid}, ${s.rad})">فصل اتصال المشترك (DISCONNECT)</button>` : ""}
    </div>

    <!-- 4. بيانات الحساب والتعديل المباشر + السكتر/AP المتصل (مطابقة 1:1 للتطبيق) -->
    <div class="card m3-det-card">
      <div class="m3-det-sec-title">بيانات الحساب</div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:9px">
        <div class="hdet-inline-tile" onclick="document.getElementById('detInlineNameInp')?.focus()">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:3px;min-height:22px">
            <span style="font-size:11px;font-weight:700;color:var(--m-muted)">اسم المشترك</span>
            <button id="detSaveNameBtn" type="button" class="hdet-save-pill" onclick="event.stopPropagation();saveDetailInlineField(${uid}, 'fullName')">حفظ</button>
          </div>
          <input id="detInlineNameInp" type="text" value="${escDet(cleanName)}" data-orig="${escDet(cleanName)}" placeholder="اكتب الاسم..."
            onfocus="onDetInlineFieldInput('fullName')" oninput="onDetInlineFieldInput('fullName')"
            onkeydown="if(event.key==='Enter'){event.preventDefault();saveDetailInlineField(${uid},'fullName');}"
            style="width:100%;border:none;outline:none;background:transparent;color:var(--m-text);font-size:14.5px;font-weight:800;padding:2px 0;margin:0;box-shadow:none">
        </div>

        <div class="hdet-inline-tile" onclick="document.getElementById('detInlineAddrInp')?.focus()">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:3px;min-height:22px">
            <span style="font-size:11px;font-weight:700;color:var(--m-muted)">العنوان</span>
            <button id="detSaveAddrBtn" type="button" class="hdet-save-pill" onclick="event.stopPropagation();saveDetailInlineField(${uid}, 'address')">حفظ</button>
          </div>
          <input id="detInlineAddrInp" type="text" value="${escDet(cleanAddr)}" data-orig="${escDet(cleanAddr)}" placeholder="اكتب العنوان..."
            onfocus="onDetInlineFieldInput('address')" oninput="onDetInlineFieldInput('address')"
            onkeydown="if(event.key==='Enter'){event.preventDefault();saveDetailInlineField(${uid},'address');}"
            style="width:100%;border:none;outline:none;background:transparent;color:var(--m-text);font-size:14.5px;font-weight:800;padding:2px 0;margin:0;box-shadow:none">
        </div>
      </div>

      <!-- صندوق كلمة السر -->
      <div class="hdet-inline-tile" style="display:flex;align-items:center;gap:6px;margin-bottom:9px" onclick="document.getElementById('detInlinePassInp')?.focus()">
        <div style="flex:1;min-width:0">
          <div style="font-size:11px;font-weight:700;color:var(--m-muted);margin-bottom:2px">كلمة السر</div>
          <input id="detInlinePassInp" type="password" dir="ltr" value="${escDet(cleanPass)}" data-orig="${escDet(cleanPass)}" data-pass="${escDet(cleanPass)}" placeholder="••••••"
            onfocus="onDetPassFocus()" oninput="onDetInlineFieldInput('password')"
            onkeydown="if(event.key==='Enter'){event.preventDefault();saveDetailInlineField(${uid},'password');}"
            style="width:100%;border:none;outline:none;background:transparent;color:var(--m-text);font-size:15px;font-weight:800;text-align:right;padding:2px 0;margin:0;box-shadow:none">
        </div>
        <button id="detSavePassBtn" type="button" class="hdet-save-pill" style="padding:6px 12px" onclick="event.stopPropagation();saveDetailInlineField(${uid}, 'password')">حفظ</button>
        <button type="button" class="m3-tonal-pill neutral" style="flex-shrink:0" onclick="event.stopPropagation();copyField(document.getElementById('detInlinePassInp')?.value || '', this)">نسخ</button>
        <button id="detPassToggleBtn" type="button" class="m3-tonal-pill call" style="flex-shrink:0" onclick="event.stopPropagation();toggleDetPass(this)">إظهار</button>
      </div>

      <!-- صندوق السكتر / AP المتصل (مطابق للأندرويد) -->
      <div class="hdet-inline-tile" style="display:flex;align-items:center;gap:8px;margin-bottom:10px;cursor:pointer" onclick="openWebSectorPickerModal(${uid})">
        <div style="flex:1;min-width:0">
          <div style="font-size:11px;font-weight:700;color:var(--m-muted);margin-bottom:2px">السكتر / AP المتصل</div>
          <div style="font-size:14px;font-weight:800;color:${linkedSec ? "var(--m-text)" : "var(--m-muted)"};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${linkedSec ? escDet(linkedSec) : "غير محدد · اضغط لاختيار السكتر"}</div>
        </div>
        <span class="m3-tonal-pill ${linkedSec ? "call" : "primary"}" style="flex-shrink:0">${linkedSec ? "تغيير" : "اختيار"}</span>
      </div>

      <div class="kv-row"><span>آخر ظهور</span><b dir="ltr">${escDet(ov.last_online || "—")}</b></div>
      <div class="kv-row"><span>تاريخ الإنشاء</span><b dir="ltr">${escDet(ov.created_at || "—")}</b></div>
      <div class="kv-row" style="border:none;padding-bottom:0"><span>أنشئ بواسطة</span><b dir="ltr">${escDet(ov.created_by || "—")}</b></div>
    </div>
  `;
}

function toggleDetPass(btn) {
  const el = document.getElementById("detInlinePassInp");
  if (!el) return;
  const isPwd = el.type === "password";
  el.type = isPwd ? "text" : "password";
  if (btn) btn.textContent = isPwd ? "إخفاء" : "إظهار";
}

function setDetActionMsg(txt, ok) {
  const el = document.getElementById("detActMsg");
  if (!el) return;
  el.style.display = "block";
  el.style.color = ok ? "var(--m-green)" : "var(--m-red)";
  el.textContent = txt;
}

async function detailDoExtend(uid, eid) {
  if (!confirm("تأكيد التمديد المؤقت بالنقاط؟")) return;
  const b = document.getElementById("detExtBtn"); if (b) b.disabled = true;
  setDetActionMsg("جاري التمديد بالنقاط...", true);
  const r = await sasReq("POST", "user/extend", { user_id: String(uid), profile_id: String(eid), method: "reward_points", transaction_id: uuid() });
  if (b) b.disabled = false;
  if (r.ok && r.json && Number(r.json.status) === 200) {
    setDetActionMsg("تم تمديد الاشتراك بنجاح ✓", true);
    detailToast("✓ تم تمديد الاشتراك بنجاح");
    if (typeof refreshAll === "function") refreshAll();
    setTimeout(() => openDetails(uid), 700);
  } else {
    setDetActionMsg((typeof trMsg === "function" ? trMsg(r.json && r.json.message) : (r.json && r.json.message)) || "فشل التمديد", false);
  }
}

async function detailDoDisconnect(uid, rad) {
  if (!confirm("تأكيد فصل اتصال المشترك؟")) return;
  setDetActionMsg("جاري فصل الاتصال...", true);
  await sasReq("GET", "user/disconnect/acctid/" + rad);
  setDetActionMsg("تم فصل اتصال المشترك", true);
  detailToast("✓ تم فصل اتصال المشترك");
  if (typeof loadSubs === "function") loadSubs(true);
  setTimeout(() => openDetails(uid), 800);
}

/* === تبويب جهاز المشترك (CPE Inspector + سرعة حية ومخطط بياني لحظي) === */
function renderDeviceTab(box, s) {
  const defUser = devCfg.type === "mimosa" ? "admin" : "ubnt";
  const curUser = devCfg.user || defUser;
  const effIp = devCfg.autoIp ? (s.ip || "") : (devCfg.manualIp || "");
  const scheme = devCfg.proto === "ssh" ? "http" : devCfg.proto;

  box.innerHTML = `
    <div class="card m3-det-card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px">
        <div>
          <b style="font-size:15.5px;color:var(--m-text)">جهاز المشترك (CPE Inspector)</b>
          <div style="font-size:11.5px;color:var(--m-muted);margin-top:2px">${s.isOnline && s.ip ? `● متصل: <span dir="ltr">${escDet(s.ip)}</span>` : "● غير متصل حالياً"} · <span id="devLiveUptime" dir="ltr">${fmtSessionHMS(s.uptime)}</span></div>
        </div>
        <div style="display:flex;gap:5px;flex-shrink:0">
          <button type="button" class="m3-tonal-pill neutral" onclick="pollActiveSubscriberLive(${s.id})">تحديث</button>
          ${effIp ? `<a class="m3-tonal-pill call" target="_blank" rel="noopener" href="${scheme}://${escDet(effIp)}">فتح الجهاز</a>` : ""}
        </div>
      </div>

      <div style="background:var(--m-surface,rgba(15,23,42,.55));border:1px solid var(--m-border);border-radius:16px;padding:11px;margin-bottom:12px">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
          <span style="font-size:11.5px;font-weight:800;color:var(--m-text)">السرعة الحية للمشترك</span>
          <span id="devLiveSrcBadge" style="font-size:10.5px;font-weight:800;color:var(--m-green,#34D399);background:rgba(16,185,129,.12);padding:2px 8px;border-radius:999px">${escDet(_detLiveSourceLabel)}</span>
        </div>
        <div class="m3-det-speed-row" style="margin-bottom:8px">
          <div class="m3-det-spd dl"><span>⬇ التحميل الآن</span><b id="devLiveDn" dir="ltr">${fmtSpeedVal(s.dn)}</b></div>
          <div class="m3-det-spd ul"><span>⬆ الرفع الآن</span><b id="devLiveUp" dir="ltr">${fmtSpeedVal(s.up)}</b></div>
        </div>
        <canvas id="devLiveSpeedChart" width="360" height="68" style="width:100%;height:68px;display:block;border-radius:10px;background:rgba(2,6,23,.28)"></canvas>
        <div id="devLiveAvgHint" style="font-size:11px;color:var(--m-muted);text-align:center;margin-top:6px" dir="ltr">${s.isOnline ? "بث حي نشط · يتم التحديث كل 2.5 ثانية" : "المشترك غير متصل حالياً"}</div>
      </div>

      <label style="margin-bottom:6px;display:block">نوع الجهاز</label>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px">
        <button type="button" class="m3-seg-pill ${devCfg.type === "ubnt" ? "on" : ""}" dir="ltr" onclick="setDevType('ubnt')">Ubiquiti (airOS)</button>
        <button type="button" class="m3-seg-pill ${devCfg.type === "mimosa" ? "on" : ""}" dir="ltr" onclick="setDevType('mimosa')">Mimosa</button>
      </div>

      <label style="margin-bottom:6px;display:block">بروتوكول الاتصال</label>
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-bottom:12px">
        <button type="button" class="m3-seg-pill ${devCfg.proto === "https" ? "on" : ""}" dir="ltr" onclick="setDevProto('https')">HTTPS</button>
        <button type="button" class="m3-seg-pill ${devCfg.proto === "http" ? "on" : ""}" dir="ltr" onclick="setDevProto('http')">HTTP</button>
        <button type="button" class="m3-seg-pill ${devCfg.proto === "ssh" ? "on" : ""}" dir="ltr" onclick="setDevProto('ssh')">SSH</button>
      </div>

      <div class="m3-det-comm" style="margin-bottom:10px">
        <div>
          <div style="font-size:13px;font-weight:800;color:var(--m-text)">آيبي تلقائي من جلسة المشترك</div>
          <div style="font-size:11.5px;color:var(--m-muted);margin-top:2px" dir="ltr">${escDet(s.ip || "—")}</div>
        </div>
        <button type="button" class="sw-track ${devCfg.autoIp ? "on" : ""}" onclick="toggleDevAutoIp()"><span class="sw-knob"></span></button>
      </div>

      ${!devCfg.autoIp ? `<div class="fld-box"><div class="fld-cap">عنوان IP اليدوي</div><input id="devManualIp" type="text" dir="ltr" value="${escDet(devCfg.manualIp || "")}" placeholder="10.28.129.41" style="border:none;padding:2px 0;margin:0;background:transparent"></div>` : ""}

      <div class="fld-box"><div class="fld-cap">اسم المستخدم (الافتراضي: ${defUser})</div><input id="devUserInp" type="text" dir="ltr" value="${escDet(curUser)}" style="border:none;padding:2px 0;margin:0;background:transparent"></div>

      <div class="fld-box" style="display:flex;align-items:center;gap:8px">
        <input id="devPassInp" type="password" dir="ltr" value="${escDet(devCfg.pass || "")}" placeholder="كلمة المرور" style="border:none;padding:4px 0;margin:0;background:transparent;flex:1">
        <button type="button" class="m3-tonal-pill call" onclick="toggleDevPassInp(this)">إظهار</button>
      </div>

      <details style="margin:6px 0 10px;background:var(--m-surface,rgba(15,23,42,.4));border:1px solid var(--m-border);border-radius:12px;padding:8px 10px">
        <summary style="font-size:11.5px;font-weight:700;color:var(--m-muted);cursor:pointer">⚡ جسر محلي لقراءة الإشارة من المتصفح (اختياري)</summary>
        <div style="font-size:11px;color:var(--m-muted);margin:6px 0;line-height:1.6">أدخل عنوان وكيل الشبكة المحلي (Local CPE Proxy) داخل نفس الشبكة لقراءة الإشارة والضوضاء وسرعة الجهاز مباشرةً:</div>
        <input id="devProxyUrlInp" type="url" dir="ltr" value="${escDet(devCfg.proxyUrl || "")}" placeholder="http://192.168.1.10:8787" style="margin:0;padding:8px 10px;border-radius:10px">
      </details>

      <button type="button" class="btn m3-pill-btn" style="margin-top:4px" onclick="connectSubscriberDevice(${s.id})">اتصال وفحص الجهاز</button>
      <div id="devConnBox" style="margin-top:11px"></div>
    </div>
  `;
}

function setDevType(t) {
  devCfg.type = t;
  if (!devCfg.user || devCfg.user === "ubnt" || devCfg.user === "admin") devCfg.user = (t === "mimosa") ? "admin" : "ubnt";
  renderDetailBody();
}
function setDevProto(p) { devCfg.proto = p; renderDetailBody(); }
function toggleDevAutoIp() { devCfg.autoIp = !devCfg.autoIp; renderDetailBody(); }
function toggleDevPassInp(btn) {
  const inp = document.getElementById("devPassInp");
  if (!inp) return;
  const isPwd = inp.type === "password";
  inp.type = isPwd ? "text" : "password";
  btn.textContent = isPwd ? "إخفاء" : "إظهار";
}
function switchDevSubTab(tab) {
  activeDevSubTab = tab;
  document.querySelectorAll(".dev4-tab").forEach(b => b.classList.remove("on"));
  const btn = document.getElementById("d4-" + tab);
  if (btn) btn.classList.add("on");
  document.querySelectorAll(".dev4-pane").forEach(p => p.style.display = "none");
  const pane = document.getElementById("p4-" + tab);
  if (pane) pane.style.display = "block";
}

async function connectSubscriberDevice(uid) {
  const s = allSubs.find(x => Number(x.id) === Number(uid));
  if (!s) return;
  const uInp = document.getElementById("devUserInp");
  const pInp = document.getElementById("devPassInp");
  const mInp = document.getElementById("devManualIp");
  const prxInp = document.getElementById("devProxyUrlInp");
  if (uInp) devCfg.user = uInp.value.trim();
  if (pInp) devCfg.pass = pInp.value;
  if (mInp) devCfg.manualIp = mInp.value.trim();
  if (prxInp) devCfg.proxyUrl = prxInp.value.trim();
  saveDevCfg(uid);

  const ip = devCfg.autoIp ? (s.ip || "") : (devCfg.manualIp || "");
  const out = document.getElementById("devConnBox");
  if (!ip) {
    out.innerHTML = `<div class="status" style="color:#FCA5A5">لا يوجد عنوان IP متاح للجهاز حالياً (المشترك غير متصل أو لم يتم إدخال IP يدوي).</div>`;
    return;
  }

  const scheme = devCfg.proto === "ssh" ? "http" : devCfg.proto;
  const url = `${scheme}://${ip}`;
  out.innerHTML = `<div class="status" style="color:#38BDF8">تم حفظ إعدادات الجهاز (${devCfg.type.toUpperCase()} • ${escDet(ip)}) وجاري الفحص...</div>`;

  let info = null;
  const _isLocalIp = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(ip);
  try {
    if (devCfg.proxyUrl) {
      const prx = devCfg.proxyUrl.replace(/\/+$/, "");
      const r = await fetch(`${prx}/status?ip=${encodeURIComponent(ip)}&proto=${encodeURIComponent(scheme)}&user=${encodeURIComponent(devCfg.user)}&pass=${encodeURIComponent(devCfg.pass)}`);
      if (r.ok) info = await r.json().catch(() => null);
    } else if (!_isLocalIp) {
      const r = await apiCall("GET", url + "/status.cgi", null, false);
      if (r.ok && r.json) info = r.json;
    }
  } catch (e) {}

  pollActiveSubscriberLive(uid);

  const host = (info && info.host && info.host.hostname) || s.fullName || s.username;
  const fw = (info && info.host && info.host.fwversion) || (devCfg.type === "mimosa" ? "Mimosa OS" : "airOS");
  const sig = (info && info.wireless && info.wireless.signal) ? info.wireless.signal + " dBm" : "غير متاح من المتصفح";
  const noise = (info && info.wireless && info.wireless.noisef) ? info.wireless.noisef + " dBm" : "—";
  const ccq = (info && info.wireless && info.wireless.ccq) ? (Number(info.wireless.ccq) / 10).toFixed(1) + "%" : "—";

  out.innerHTML = `
    <div style="background:var(--m-card);border:1px solid var(--m-border);border-radius:13px;padding:11px">
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:5px;margin-bottom:10px">
        <button id="d4-basic" type="button" class="dev4-tab on" onclick="switchDevSubTab('basic')">الأساسية</button>
        <button id="d4-signal" type="button" class="dev4-tab" onclick="switchDevSubTab('signal')">الإشارة</button>
        <button id="d4-net" type="button" class="dev4-tab" onclick="switchDevSubTab('net')">الشبكة</button>
        <button id="d4-sys" type="button" class="dev4-tab" onclick="switchDevSubTab('sys')">النظام</button>
      </div>
      <div id="p4-basic" class="dev4-pane">
        <div class="kv-row"><span>اسم الجهاز</span><b dir="ltr">${escDet(host)}</b></div>
        <div class="kv-row"><span>النوع</span><b dir="ltr">${devCfg.type === 'mimosa' ? 'Mimosa' : 'Ubiquiti (airOS)'}</b></div>
        <div class="kv-row" style="border:none;padding-bottom:0"><span>السرعة الحية</span><b id="devLiveBasicSpd" dir="ltr">↓ ${fmtSpeedVal(s.dn)} / ↑ ${fmtSpeedVal(s.up)}</b></div>
      </div>
      <div id="p4-signal" class="dev4-pane" style="display:none">
        <div class="kv-row"><span>قوة الإشارة (Signal)</span><b dir="ltr" style="color:${info ? "#4ADE80" : "var(--m-muted)"}">${escDet(sig)}</b></div>
        <div class="kv-row"><span>الضوضاء (Noise)</span><b dir="ltr">${escDet(noise)}</b></div>
        <div class="kv-row" style="border:none;padding-bottom:0"><span>جودة الرابط (CCQ)</span><b dir="ltr">${escDet(ccq)}</b></div>
      </div>
      <div id="p4-net" class="dev4-pane" style="display:none">
        <div class="kv-row"><span>عنوان IP</span><b dir="ltr" style="cursor:pointer" onclick="copyField('${escDet(ip)}', this)">${escDet(ip)}</b></div>
        <div class="kv-row"><span>MAC</span><b dir="ltr">${escDet(s.mac || '—')}</b></div>
        <div class="kv-row" style="border:none;padding-bottom:0"><span>البروتوكول</span><b dir="ltr">${devCfg.proto.toUpperCase()}</b></div>
      </div>
      <div id="p4-sys" class="dev4-pane" style="display:none">
        <div class="kv-row"><span>النظام</span><b dir="ltr">${escDet(fw)}</b></div>
        <div class="kv-row"><span>المستخدم المحفوظ</span><b dir="ltr">${escDet(devCfg.user)}</b></div>
        <div class="kv-row" style="border:none;padding-bottom:0"><span>مدة الجلسة</span><b dir="ltr">${fmtSessionHMS(s.uptime)}</b></div>
      </div>
      ${!info ? `
        <div style="margin-top:10px;font-size:12px;color:#FBBF24;line-height:1.6">ملاحظة: الآيبي الداخلي (<span dir="ltr">${escDet(ip)}</span>) محمي بقواعد أمان المتصفح من القراءة السحابية المباشرة (قراءات الإشارة متاحة عبر تطبيق الأندرويد أو عبر الجسر المحلي أعلاه)؛ لفتح لوحة الجهاز مباشرةً:</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px">
          <a class="btn btn-sm" style="text-align:center;text-decoration:none;background:#0EA5E9;color:#082F49;font-weight:800" href="https://${escDet(ip)}" target="_blank" rel="noopener">فتح HTTPS</a>
          <a class="btn btn-sm btn-ghost" style="text-align:center;text-decoration:none;border-color:#38BDF8;color:#38BDF8;font-weight:800" href="http://${escDet(ip)}" target="_blank" rel="noopener">فتح HTTP</a>
        </div>` : ""}
    </div>
  `;
}

window.__haronDetHelpers = { parseSasPriceInfo, extractSasLiveSpeed, fmtSpeedVal };
