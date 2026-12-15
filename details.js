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
  if (activeDetailUid !== null) {
    hideSubDetailUI();
  }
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

  // حقول صريحة بالـ download / upload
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
  return {
    dn: toMbps(dnRaw, isBits),
    up: toMbps(upRaw, isBits)
  };
}

function copyField(txt, el) {
  if (!txt || txt === "—") return;
  if (typeof haptic === "function") haptic(18);
  navigator.clipboard.writeText(String(txt)).then(() => {
    detailToast("✓ تم النسخ إلى الحافظة");
    if (el) {
      const old = el.textContent;
      el.textContent = "✓ تم النسخ";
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
  if (activeDetailUid) {
    pollActiveSubscriberLive(activeDetailUid);
  }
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
    m.style.zIndex = "10060";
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
  if (clean.replace(/\D/g, "").length < 7) {
    detailToast("أدخل رقم هاتف صحيح (7 أرقام فأكثر)", false);
    return;
  }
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
    m.style.zIndex = "10060";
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
  // خطوط شبكية خفيفة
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
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fillStyle = fillCol;
    ctx.fill();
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

    // 1) إذا كان الجسر المحلي لجهاز CPE مفعّلاً وفي تبويب الجهاز -> سحب سرعة لحظية حقيقية من الجهاز نفسه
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

    // 2) تجربة بث SAS4/MikroTik الحي (user/liveTraffic/{uid}) وتخزين الدعم تلقائياً
    const baseKey = localStorage.getItem("sas4_api_base") || "default";
    if (!gotLive && s.isOnline && _sasLiveEpSupport[baseKey] !== false && !(typeof isFtthMode === "function" && isFtthMode()) && !(typeof isEarthlinkMode === "function" && isEarthlinkMode())) {
      try {
        const rLt = await sasReq("GET", "user/liveTraffic/" + uid);
        if (rLt && rLt.ok && rLt.json) {
          const sp = extractSasLiveSpeed(rLt.json);
          if (sp) {
            _sasLiveEpSupport[baseKey] = true;
            s.dn = sp.dn;
            s.up = sp.up;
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

    // 3) استعلام موجّه لجلسة المشترك النشطة (index/online) لحساب عدّادات 64-بت بدقة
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
          s.inBytes = inB;
          s.outBytes = outB;
          s.dn = Number(rt.dn || 0);
          s.up = Number(rt.up || 0);
          _detLiveSourceLabel = (s.dn > 0 || s.up > 0) ? "بث حي RADIUS" : "متصل · بانتظار نبضة السيرفر";
        } else {
          s.isOnline = false;
          s.dn = 0;
          s.up = 0;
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
    fullName: { inp: "detInlineNameInp", btn: "detSaveNameBtn", okMsg: "✓ تم حفظ اسم المشترك بنجاح" },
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
  if (field === "password" && !val) { detailToast("كلمة السر لا يمكن أن تكون فارغة", false); return; }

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
    if (!ok) {
      const errMsg = (rPut && rPut.json && (rPut.json.message || rPut.json.error)) || "فشل الحفظ على السيرفر";
      throw new Error(errMsg);
    }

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

window.openDetails = async function(uid) {
  if (typeof isEarthlinkMode === "function" && isEarthlinkMode() && typeof elOpenDetails === "function") return elOpenDetails(uid);
  if (typeof isFtthMode === "function" && isFtthMode() && typeof ftthOpenDetails === "function") return ftthOpenDetails(uid);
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
  let extId = 24, extName = "TEST";
  if (rl.ok && rl.json && Array.isArray(rl.json.data) && rl.json.data.length) {
    extId = Number(rl.json.data[0].id || 24);
    extName = String(rl.json.data[0].name || "TEST").toUpperCase();
  }
  detailCache[uid] = { ov, ac, extId, extName };
  if (activeDetailUid === uid) renderDetailBody();
};

function renderDetailBody() {
  const uid = activeDetailUid;
  const box = document.getElementById("detTabBody");
  if (!box || !uid) return;
  const s = allSubs.find(x => Number(x.id) === Number(uid));
  if (!s) return;

  if (activeDetailTab === "device") {
    renderDeviceTab(box, s);
    drawLiveSpeedSparkline(uid);
    return;
  }

  const cached = detailCache[uid] || { ov: {}, ac: {}, extId: 24, extName: "TEST" };
  const ov = cached.ov || {};
  const ac = cached.ac || {};
  const pInfo = parseSasPriceInfo(ac);
  const price = pInfo.apiPrice;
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
  const curProfId = Number(ac.profile_id || 0);
  const profOpts = profilesCache.length
    ? profilesCache.map(p => `<option value="${p.id}" ${Number(p.id) === curProfId ? "selected" : ""}>${escDet(p.name)}</option>`).join("")
    : `<option value="">${escDet(s.profile || "—")}</option>`;

  const cleanName = (s.fullName && s.fullName !== "—") ? s.fullName : (s.username || "");
  const cleanAddr = (ov.address && ov.address !== "—" && ov.address !== "null") ? ov.address : (s.address || "");
  const cleanPass = (ov.password && ov.password !== "—" && ov.password !== "null") ? String(ov.password) : "";

  box.innerHTML = `
    <!-- 1. بطاقة البطل التفاعلية وشريط الهاتف الموحّد -->
    <div class="card m3-det-hero">
      <div class="m3-det-hero-top">
        <div style="display:flex;align-items:center;gap:11px;min-width:0">
          <div class="m3-sub-av-wrap">
            <div class="mgr-avatar ${tone}" style="width:48px;height:48px;font-size:18px">${escDet(s.initial || "م")}</div>
            <span class="m3-sub-dot ${tone}"></span>
          </div>
          <div style="min-width:0">
            <div id="detHeroName" onclick="focusInlineNameEdit()" title="اضغط لتعديل الاسم" style="font-size:17px;font-weight:800;color:var(--m-text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer">${escDet(cleanName)} <span style="font-size:11px;color:var(--m-muted);font-weight:600">✎</span></div>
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

      <!-- شريط التواصل والهاتف الذكي -->
      <div class="m3-det-comm">
        <div style="min-width:0;flex:1">
          <div style="font-size:10px;color:var(--m-muted);font-weight:700">هاتف المشترك</div>
          <div style="font-size:13.5px;font-weight:800;color:${hasPh ? "var(--m-text)" : "var(--m-muted)"}" dir="ltr">${hasPh ? escDet(effPh) : "لا يوجد رقم مسجّل"}</div>
        </div>
        <div style="display:flex;gap:5px;flex-shrink:0">
          ${hasPh ? `<button type="button" class="m3-tonal-pill wa" onclick="openWebWhatsAppMenu(${uid})">واتساب</button>
          <a class="m3-tonal-pill call" href="tel:${escDet(effPh)}">اتصال</a>
          <button type="button" class="m3-tonal-pill neutral" onclick="openWebPhoneModal(${uid})">تعديل</button>`
          : `<button type="button" class="m3-tonal-pill primary" onclick="openWebPhoneModal(${uid})">+ إضافة هاتف</button>`}
        </div>
      </div>
    </div>

    <!-- 2. شبكة Bento 2×2 تونالية تفاعلية (مثل الأندرويد) -->
    <div class="m3-det-kpi-grid">
      <div class="m3-det-kpi blue"><span>الاستهلاك اليومي</span><b id="detLiveTraffic" dir="ltr">${fmtBytes(s.traffic)}</b></div>
      <div class="m3-det-kpi plum" style="cursor:pointer" onclick="const el=document.getElementById('detProfSel');if(el){el.scrollIntoView({behavior:'smooth',block:'center'});el.focus();}">
        <span>الباقة الحالية</span>
        <b dir="ltr">${escDet(s.profile || "—")}</b>
        <small style="font-size:10.5px;opacity:.75;margin-top:2px;display:block">اضغط للتغيير ‹</small>
      </div>
      <div class="m3-det-kpi slate"><span>سعر التجديد · 30 يوم</span><b dir="ltr">${escDet(priceTxt)}</b></div>
      <div class="m3-det-kpi ${debtVal > 0 ? "amber" : "teal"}" style="cursor:pointer" onclick="window.__haronDebtModal && window.__haronDebtModal(${uid})">
        <span>الدين المسجل</span>
        <b dir="ltr">${debtVal.toLocaleString("en-US")} IQD</b>
        <small style="font-size:10.5px;opacity:.85;margin-top:2px;display:block">إضافة / تسديد ‹</small>
      </div>
    </div>

    <!-- 3. الشبكة والجلسة الحية -->
    <div class="card m3-det-card">
      <div class="m3-det-sec-title">الشبكة والجلسة الحية</div>
      <div class="m3-det-ip-box" onclick="copyField('${escDet(s.ip || "")}', this)">
        <span>عنوان الآيبي (اضغط للنسخ)</span>
        <b id="detLiveIpVal" dir="ltr">${escDet(s.ip || "—")}</b>
      </div>
      <div class="m3-det-speed-row">
        <div class="m3-det-spd dl"><span>⬇ التحميل الآن</span><b id="detLiveDn" dir="ltr">${fmtSpeedVal(s.dn)}</b></div>
        <div class="m3-det-spd ul"><span>⬆ الرفع الآن</span><b id="detLiveUp" dir="ltr">${fmtSpeedVal(s.up)}</b></div>
      </div>
      <div class="kv-row"><span>مدة الجلسة</span><b id="detLiveUptime" dir="ltr">${fmtSessionHMS(s.uptime)}</b></div>
      <div class="kv-row"><span>سيرفر NAS</span><b dir="ltr">${escDet(s.nas || "—")}</b></div>
      <div class="kv-row" style="border:none;padding-bottom:0"><span>Caller-ID / MAC</span><b id="detLiveMacVal" dir="ltr" style="cursor:pointer" onclick="copyField('${escDet(s.mac || "")}', this)">${escDet(s.mac || "—")}</b></div>
      ${s.isOnline && s.rad ? `<button type="button" class="m3-det-danger-btn" onclick="detailDoDisconnect(${uid}, ${s.rad})">فصل اتصال المشترك (DISCONNECT)</button>` : ""}
    </div>

    <!-- 4. بيانات الحساب مع التعديل المباشر بالضغط (الاسم + العنوان + الباسورد مثل الأندرويد تماماً) -->
    <div class="card m3-det-card">
      <div class="m3-det-sec-title">بيانات الحساب <small style="font-size:10.5px;font-weight:600;color:var(--m-muted);margin-right:4px">(اضغط على الاسم أو كلمة السر للتعديل)</small></div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px">
        <div style="background:var(--m-surface,rgba(15,23,42,.55));border:1px solid var(--m-border);border-radius:15px;padding:10px 11px">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:3px;min-height:24px">
            <span style="font-size:11px;font-weight:700;color:var(--m-muted)">اسم المشترك</span>
            <button id="detSaveNameBtn" type="button" onclick="saveDetailInlineField(${uid}, 'fullName')" style="display:none;align-items:center;border:none;background:var(--m-green,#10B981);color:#042F2E;border-radius:999px;padding:3px 10px;font-family:inherit;font-size:11px;font-weight:800;cursor:pointer">حفظ</button>
          </div>
          <input id="detInlineNameInp" type="text" value="${escDet(cleanName)}" data-orig="${escDet(cleanName)}" placeholder="اكتب الاسم..."
            onfocus="onDetInlineFieldInput('fullName')" oninput="onDetInlineFieldInput('fullName')"
            onkeydown="if(event.key==='Enter'){event.preventDefault();saveDetailInlineField(${uid},'fullName');}"
            style="width:100%;border:none;outline:none;background:transparent;color:var(--m-text);font-size:14.5px;font-weight:800;padding:2px 0;margin:0;box-shadow:none">
        </div>

        <div style="background:var(--m-surface,rgba(15,23,42,.55));border:1px solid var(--m-border);border-radius:15px;padding:10px 11px">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:3px;min-height:24px">
            <span style="font-size:11px;font-weight:700;color:var(--m-muted)">العنوان</span>
            <button id="detSaveAddrBtn" type="button" onclick="saveDetailInlineField(${uid}, 'address')" style="display:none;align-items:center;border:none;background:var(--m-green,#10B981);color:#042F2E;border-radius:999px;padding:3px 10px;font-family:inherit;font-size:11px;font-weight:800;cursor:pointer">حفظ</button>
          </div>
          <input id="detInlineAddrInp" type="text" value="${escDet(cleanAddr)}" data-orig="${escDet(cleanAddr)}" placeholder="اكتب العنوان..."
            onfocus="onDetInlineFieldInput('address')" oninput="onDetInlineFieldInput('address')"
            onkeydown="if(event.key==='Enter'){event.preventDefault();saveDetailInlineField(${uid},'address');}"
            style="width:100%;border:none;outline:none;background:transparent;color:var(--m-text);font-size:14.5px;font-weight:800;padding:2px 0;margin:0;box-shadow:none">
        </div>
      </div>

      <!-- صندوق كلمة السر مع إظهار + نسخ + تعديل مباشر مع زر حفظ -->
      <div style="display:flex;align-items:center;gap:6px;background:var(--m-surface,rgba(15,23,42,.55));border:1px solid var(--m-border);border-radius:15px;padding:9px 12px;margin-bottom:10px">
        <div style="flex:1;min-width:0">
          <div style="font-size:11px;font-weight:700;color:var(--m-muted);margin-bottom:2px">كلمة السر</div>
          <input id="detInlinePassInp" type="password" dir="ltr" value="${escDet(cleanPass)}" data-orig="${escDet(cleanPass)}" data-pass="${escDet(cleanPass)}" placeholder="اضغط لتعديل كلمة السر..."
            onfocus="onDetPassFocus()" oninput="onDetInlineFieldInput('password')"
            onkeydown="if(event.key==='Enter'){event.preventDefault();saveDetailInlineField(${uid},'password');}"
            style="width:100%;border:none;outline:none;background:transparent;color:var(--m-text);font-size:14.5px;font-weight:800;text-align:left;padding:2px 0;margin:0;box-shadow:none">
        </div>
        <button id="detSavePassBtn" type="button" onclick="saveDetailInlineField(${uid}, 'password')" style="display:none;align-items:center;border:none;background:var(--m-green,#10B981);color:#042F2E;border-radius:999px;padding:6px 12px;font-family:inherit;font-size:12px;font-weight:800;cursor:pointer;flex-shrink:0">حفظ</button>
        <button id="detPassToggleBtn" type="button" class="m3-tonal-pill call" style="flex-shrink:0" onclick="toggleDetPass(this)">إظهار</button>
        <button type="button" class="m3-tonal-pill neutral" style="flex-shrink:0" onclick="copyField(document.getElementById('detInlinePassInp')?.value || '', this)">نسخ</button>
      </div>

      <div class="kv-row"><span>اسم المستخدم</span><b dir="ltr" style="cursor:pointer" onclick="copyField('${escDet(s.username)}', this)">${escDet(s.username)}</b></div>
      <div class="kv-row"><span>آخر ظهور</span><b dir="ltr">${escDet(ov.last_online || "—")}</b></div>
      <div class="kv-row"><span>تاريخ الإنشاء</span><b dir="ltr">${escDet(ov.created_at || "—")}</b></div>
      <div class="kv-row" style="border:none;padding-bottom:0"><span>أنشئ بواسطة</span><b dir="ltr">${escDet(ov.created_by || "—")}</b></div>
    </div>

    <!-- 5. العمليات الفورية -->
    <div class="card m3-det-card">
      <div class="m3-det-sec-title">إدارة الاشتراك والعمليات الفورية</div>
      <label class="m3-det-check-row">
        <input id="detMoneyCollected" type="checkbox" checked onchange="window.__haronToggleDetActDebt(${price}, '${escDet(priceTxt)}')">
        <span>تم استلام المبلغ (واصل) — ألغِ التحديد لتسجيله كدين</span>
      </label>
      <div id="detActDebtWrap" style="display:none;margin:8px 0 10px"></div>
      <button id="detActBtn" type="button" class="btn m3-pill-btn green" onclick="detailDoActivate(${uid}, ${price}, '${escDet(priceTxt)}')">تفعيل الاشتراك بالرصيد (${escDet(priceTxt)})</button>
      <button id="detExtBtn" type="button" class="btn m3-pill-btn amber" style="margin-top:8px" onclick="detailDoExtend(${uid}, ${cached.extId})">تمديد مؤقت بالنقاط (${escDet(cached.extName)})</button>
      <label style="margin:12px 0 6px;display:block">تغيير الباقة فوراً</label>
      <div style="display:flex;gap:8px;align-items:center">
        <select id="detProfSel" dir="ltr" style="margin:0;flex:1;border-radius:16px">${profOpts}</select>
        <button id="detProfBtn" type="button" class="m3-tonal-pill primary" style="padding:11px 16px" onclick="detailDoProfile(${uid})">تغيير</button>
      </div>
      <div id="detActMsg" class="status" style="display:none;margin-top:10px"></div>
    </div>

    <!-- 6. أدوات إدارة المشترك الكاملة (مطابقة للأندرويد) -->
    <div id="haronNativeActionsCard" class="card m3-det-card">
      <div class="m3-det-sec-title">🛠️ إدارة المشترك والأدوات</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
        <button type="button" class="btn btn-sm btn-ghost" style="color:var(--m-amber,#FBBF24);border-color:rgba(245,158,11,.42)" onclick="window.__haronDebtModal && window.__haronDebtModal(${uid})">🧾 إضافة / تسديد دين</button>
        <button type="button" class="btn btn-sm btn-ghost" style="color:var(--m-green,#4ADE80);border-color:rgba(16,185,129,.42)" onclick="window.__haronDepositModal && window.__haronDepositModal(${uid})">💰 إيداع رصيد</button>
        <button type="button" class="btn btn-sm btn-ghost" onclick="window.__haronToggleEnable && window.__haronToggleEnable(${uid})">⚡ تفعيل / تعطيل</button>
        <button type="button" class="btn btn-sm btn-ghost" onclick="window.__haronResetMac && window.__haronResetMac(${uid})">🔄 تصفير MAC</button>
      </div>
      <button type="button" class="btn btn-sm btn-ghost hpro-det-receipt-btn" style="margin-top:8px;color:var(--m-green,#34D399);border-color:rgba(16,185,129,.45)" onclick="openSubscriberQuickReceipt(${uid})">📄 إصدار وصل (PDF / Excel / واتساب)</button>
      <button type="button" class="btn btn-sm btn-ghost" style="margin-top:8px;color:#F87171;border-color:rgba(239,68,68,.42)" onclick="window.__haronDeleteUser && window.__haronDeleteUser(${uid})">🗑️ حذف المشترك نهائياً</button>
    </div>
  `;
}

window.openSubscriberQuickReceipt = function(uid) {
  const s = allSubs.find(x => Number(x.id) === Number(uid));
  if (!s) return;
  const cached = detailCache[uid] || { ac: {} };
  const pInfo = parseSasPriceInfo(cached.ac || {});
  const debtVal = Math.round(
    (window.HaronDebtEngine && typeof window.HaronDebtEngine.resolveEffectiveDebt === "function")
      ? window.HaronDebtEngine.resolveEffectiveDebt(uid, Number(s.loan || 0))
      : Number(s.loan || 0)
  );
  if (typeof window.openWebActivationExportModal === "function") {
    window.openWebActivationExportModal({
      subscriberName: s.fullName || s.username,
      username: s.username,
      phone: getEffectiveWebPhone(s),
      portalName: s.sourceCompanyName || (typeof window.__haronResolveCompanyName === "function" ? window.__haronResolveCompanyName(localStorage.getItem("sas4_login_url") || "", "sas4") : "SAS4"),
      planName: s.profile || "—",
      amount: pInfo.realIqd || (debtVal > 0 ? debtVal : 35000),
      isPaid: debtVal <= 0,
      addedDebt: 0,
      totalDebt: debtVal,
      expiryDate: String(s.expiration || "—").slice(0, 10)
    });
  } else if (window.HaronProSuite && typeof window.HaronProSuite.openReceiptModal === "function") {
    window.HaronProSuite.openReceiptModal({
      username: s.username,
      fullName: s.fullName,
      phone: getEffectiveWebPhone(s),
      profile: s.profile,
      expiration: s.expiration,
      amount: debtVal > 0 ? debtVal : (pInfo.realIqd || 35000),
      payType: debtVal > 0 ? "دين" : "كاش"
    });
  }
};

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

window.__haronToggleDetActDebt = function(pr, priceTxt) {
  const paidEl = document.getElementById("detMoneyCollected");
  const wrap = document.getElementById("detActDebtWrap");
  if (!wrap) return;
  const isPaid = paidEl ? !!paidEl.checked : true;
  if (isPaid) {
    wrap.style.display = "none";
    return;
  }
  wrap.style.display = "block";
  if (!document.getElementById("detActDebtAmt")) {
    const defIqd = window.HaronSmartAmount ? window.HaronSmartAmount.resolveDefaultDebtIqd(pr, priceTxt) : (Number(pr) >= 1000 ? Number(pr) : 35000);
    wrap.innerHTML = window.HaronSmartAmount
      ? window.HaronSmartAmount.renderHtml("detActDebtAmt", ["25", "35", "45", "50", "60", "75"], defIqd, "اختر مبلغ الدين السريع (بالآلاف) أو اكتبه يدوياً:")
      : `<input id="detActDebtAmt" type="text" inputmode="decimal" dir="ltr" value="${Math.round(defIqd / 1000)}" placeholder="35">`;
    if (window.HaronSmartAmount) window.HaronSmartAmount.sync("detActDebtAmt");
  }
};

async function detailDoActivate(uid, pr, priceTxt) {
  const paidEl = document.getElementById("detMoneyCollected");
  const isPaid = paidEl ? !!paidEl.checked : true;
  let chosenDebt = 0;
  if (!isPaid) {
    const rawDebt = document.getElementById("detActDebtAmt")?.value || "";
    chosenDebt = window.HaronSmartAmount
      ? window.HaronSmartAmount.parseIqd(rawDebt)
      : (Math.abs(parseFloat(rawDebt) || 0) * (Math.abs(parseFloat(rawDebt) || 0) < 1000 ? 1000 : 1));
    if (!chosenDebt || chosenDebt <= 0) {
      setDetActionMsg("يرجى اختيار أو إدخال مبلغ الدين بالآلاف أولاً", false);
      return;
    }
  }
  const confirmLbl = isPaid ? "واصل · مدفوع" : `دين · +${chosenDebt.toLocaleString("en-US")} IQD`;
  if (!confirm(`تأكيد تفعيل اشتراك المشترك بالرصيد (${confirmLbl})؟`)) return;
  const b = document.getElementById("detActBtn"); if (b) b.disabled = true;
  setDetActionMsg("جاري تفعيل الاشتراك...", true);
  const r = await sasReq("POST", "user/activate", { method: "credit", pin: "", user_id: String(uid), money_collected: isPaid ? 1 : 0, comments: null, user_price: Number(pr || 0), issue_invoice: 0, transaction_id: uuid(), activation_units: 1 });
  if (b) b.disabled = false;
  if (r.ok && r.json && Number(r.json.status) === 200) {
    setDetActionMsg("تم تفعيل اشتراك المشترك بنجاح ✓", true);
    const _sObj = (window.allSubs || []).find(x => Number(x.id) === Number(uid)) || {};
    if (!isPaid && chosenDebt > 0 && window.HaronDebtEngine && typeof window.HaronDebtEngine.adjustUserDebt === "function") {
      try { await window.HaronDebtEngine.adjustUserDebt(uid, chosenDebt, `تفعيل اشتراك غير مدفوع (${_sObj.profile || ""})`); } catch (_) {}
    }
    const _effDebt = (window.HaronDebtEngine && typeof window.HaronDebtEngine.resolveEffectiveDebt === "function")
      ? window.HaronDebtEngine.resolveEffectiveDebt(uid, Number(_sObj.loan || 0))
      : (Number(_sObj.loan || 0) + (!isPaid ? chosenDebt : 0));
    const _ph = (typeof getEffectiveWebPhone === "function") ? getEffectiveWebPhone(_sObj) : (_sObj.phone || "");
    const _comp = _sObj.sourceCompanyName || (typeof window.__haronResolveCompanyName === "function" ? window.__haronResolveCompanyName(localStorage.getItem("sas4_login_url") || "", "sas4") : "SAS4");
    const _exp = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    const _recAmt = isPaid ? (window.HaronSmartAmount ? window.HaronSmartAmount.resolveDefaultDebtIqd(pr, priceTxt) : Number(pr || 0)) : chosenDebt;
    if (typeof window.openWebActivationExportModal === "function") {
      window.openWebActivationExportModal({
        subscriberName: _sObj.fullName || _sObj.username || String(uid),
        username: _sObj.username || String(uid),
        phone: _ph,
        portalName: _comp,
        planName: _sObj.profile || "—",
        amount: _recAmt,
        isPaid,
        addedDebt: !isPaid ? chosenDebt : 0,
        totalDebt: _effDebt,
        expiryDate: _exp
      });
    }
    refreshAll();
    setTimeout(() => openDetails(uid), 700);
  } else setDetActionMsg(trMsg(r.json && r.json.message), false);
}

async function detailDoExtend(uid, eid) {
  if (!confirm("تأكيد التمديد المؤقت بالنقاط؟")) return;
  const b = document.getElementById("detExtBtn"); if (b) b.disabled = true;
  setDetActionMsg("جاري التمديد بالنقاط...", true);
  const r = await sasReq("POST", "user/extend", { user_id: String(uid), profile_id: String(eid), method: "reward_points", transaction_id: uuid() });
  if (b) b.disabled = false;
  if (r.ok && r.json && Number(r.json.status) === 200) {
    setDetActionMsg("تم تمديد الاشتراك بنجاح ✓", true);
    refreshAll();
    setTimeout(() => openDetails(uid), 700);
  } else setDetActionMsg(trMsg(r.json && r.json.message), false);
}

async function detailDoProfile(uid) {
  const pid = Number(document.getElementById("detProfSel").value);
  if (!pid) return;
  const b = document.getElementById("detProfBtn"); if (b) b.disabled = true;
  setDetActionMsg("جاري تغيير الباقة فوراً...", true);
  const r = await sasReq("POST", "user/changeProfile", { user_id: String(uid), profile_id: pid, change_type: "immediate" });
  if (b) b.disabled = false;
  if (r.ok && r.json && Number(r.json.status) === 200) {
    setDetActionMsg("تم تغيير الباقة فوراً بنجاح ✓", true);
    refreshAll();
    setTimeout(() => openDetails(uid), 700);
  } else setDetActionMsg(trMsg(r.json && r.json.message), false);
}

async function detailDoDisconnect(uid, rad) {
  if (!confirm("تأكيد فصل اتصال المشترك؟")) return;
  setDetActionMsg("جاري فصل الاتصال...", true);
  await sasReq("GET", "user/disconnect/acctid/" + rad);
  setDetActionMsg("تم فصل اتصال المشترك", true);
  loadSubs(true);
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

      <!-- لوحة السرعة الحية المباشرة مع مخطط بياني لحظي -->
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
        <div style="font-size:11px;color:var(--m-muted);margin:6px 0;line-height:1.6">إذا شغّلت وكيل شبكة محلي (Local CPE Proxy) على راوترك أو Termux داخل نفس الشبكة، أدخل عنوانه هنا لقراءة Signal / Noise / CCQ وسرعة الجهاز مباشرةً:</div>
        <input id="devProxyUrlInp" type="url" dir="ltr" value="${escDet(devCfg.proxyUrl || "")}" placeholder="http://192.168.1.10:8787" style="margin:0;padding:8px 10px;border-radius:10px">
      </details>

      <button type="button" class="btn m3-pill-btn" style="margin-top:4px" onclick="connectSubscriberDevice(${s.id})">اتصال وفحص الجهاز</button>
      <div id="devConnBox" style="margin-top:11px"></div>
    </div>
  `;
}

function setDevType(t) {
  devCfg.type = t;
  if (!devCfg.user || devCfg.user === "ubnt" || devCfg.user === "admin") {
    devCfg.user = (t === "mimosa") ? "admin" : "ubnt";
  }
  renderDetailBody();
}

function setDevProto(p) {
  devCfg.proto = p;
  renderDetailBody();
}

function toggleDevAutoIp() {
  devCfg.autoIp = !devCfg.autoIp;
  renderDetailBody();
}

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

// تصدير دوال التحقق والاختبار
window.__haronDetHelpers = { parseSasPriceInfo, extractSasLiveSpeed, fmtSpeedVal };
