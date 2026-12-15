let activeDetailUid = null;
let activeDetailTab = "info";
let detailCache = {};
let devCfg = { type: "ubnt", proto: "https", autoIp: true, manualIp: "", user: "ubnt", pass: "" };
let activeDevSubTab = "basic";

function hideSubDetailUI() {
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


function fmtSessionHMS(sec) {
  sec = Number(sec || 0);
  if (sec <= 0) return "—";
  const d = Math.floor(sec / 86400);
  const h = String(Math.floor((sec % 86400) / 3600)).padStart(2, "0");
  const m = String(Math.floor((sec % 3600) / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  return (d ? d + "ي " : "") + `${h}:${m}:${s}`;
}

function fmtIQD(val) {
  const n = Number(val || 0);
  return "IQD " + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function copyField(txt, el) {
  if (!txt || txt === "—") return;
  if (typeof haptic === "function") haptic(18);
  navigator.clipboard.writeText(String(txt)).then(() => {
    if (el) {
      const old = el.textContent;
      el.textContent = "✓";
      setTimeout(() => { el.textContent = old; }, 1000);
    }
  });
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
}

function loadSavedDevCfg(uid) {
  try {
    const raw = localStorage.getItem("sas4_dev_" + uid);
    if (raw) {
      devCfg = Object.assign({ type: "ubnt", proto: "https", autoIp: true, manualIp: "", user: "ubnt", pass: "" }, JSON.parse(raw));
      return;
    }
  } catch (e) {}
  devCfg = { type: "ubnt", proto: "https", autoIp: true, manualIp: "", user: "ubnt", pass: "" };
}

function saveDevCfg(uid) {
  try { localStorage.setItem("sas4_dev_" + uid, JSON.stringify(devCfg)); } catch (e) {}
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
    m.onclick = (e) => { if (e.target === m) m.style.display = "none"; };
    document.body.appendChild(m);
  }
  const esc = (v) => String(v || "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  m.style.display = "flex";
  m.innerHTML = `
    <div class="card m3-sheet-box" style="width:100%;max-width:410px">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
        <b style="font-size:16.5px;color:var(--m-text)">${cur ? "تعديل رقم هاتف المشترك" : "إضافة رقم هاتف للمشترك"}</b>
        <button type="button" class="m3-circle-x" onclick="document.getElementById('haronPhoneQuickModal').style.display='none'">✕</button>
      </div>
      <div style="font-size:12px;color:var(--m-muted);margin-bottom:12px">${esc(s.fullName || s.username)} · يُفعّل واتساب والاتصال فوراً</div>
      <input id="haronPhoneQuickInp" type="tel" dir="ltr" value="${esc(cur)}" placeholder="07701234567" style="border-radius:16px;font-size:16px;font-weight:800;text-align:left;margin-bottom:9px">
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
    alert("أدخل رقم هاتف صحيح (7 أرقام فأكثر)");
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

  // مزامنة صامتة مع سيرفر SAS4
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
    m.onclick = (e) => { if (e.target === m) m.style.display = "none"; };
    document.body.appendChild(m);
  }
  const esc = (v) => String(v || "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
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
        <b style="font-size:16px;color:var(--m-text)">واتساب · ${esc(name)}</b>
        <button type="button" class="m3-circle-x" onclick="document.getElementById('haronWaMenuModal').style.display='none'">✕</button>
      </div>
      <div style="font-size:12px;color:var(--m-green);font-weight:700;margin-bottom:12px" dir="ltr">${esc(ph)}</div>
      <div class="m3-wa-group">
        <a class="m3-wa-row teal" target="_blank" rel="noopener" href="${waUrl('')}" onclick="document.getElementById('haronWaMenuModal').style.display='none'">فتح محادثة واتساب مباشرة</a>
        <a class="m3-wa-row sky" target="_blank" rel="noopener" href="${waUrl(`مرحباً ${name}، نود تذكيركم بأن اشتراككم (${plan}) سينتهي بتاريخ ${exp} (متبقي ${days} يوم).`)}" onclick="document.getElementById('haronWaMenuModal').style.display='none'">تذكير بقرب الانتهاء (${days} يوم)</a>
        <a class="m3-wa-row red" target="_blank" rel="noopener" href="${waUrl(`مرحباً ${name}، انتهى اشتراك الإنترنت الخاص بكم (${plan}) بتاريخ ${exp}. تواصلوا معنا للتجديد.`)}" onclick="document.getElementById('haronWaMenuModal').style.display='none'">إشعار انتهاء الاشتراك</a>
        ${debt > 0 ? `<a class="m3-wa-row amber" target="_blank" rel="noopener" href="${waUrl(`مرحباً ${name}، نود تذكيركم بوجود مبلغ دين قدره ${debt.toLocaleString("en-US")} دينار عراقي على حساب الإنترنت.`)}" onclick="document.getElementById('haronWaMenuModal').style.display='none'">تذكير بتسديد الدين (${debt.toLocaleString("en-US")} IQD)</a>` : ""}
        <button type="button" class="m3-wa-row muted" onclick="document.getElementById('haronWaMenuModal').style.display='none';openWebPhoneModal(${s.id})">تعديل رقم الهاتف</button>
      </div>
    </div>`;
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

  const s = allSubs.find(x => x.id === uid) || { id: uid, username: String(uid), fullName: String(uid), initial: "م" };
  document.getElementById("appView").style.display = "none";
  view.style.display = "block";
  window.scrollTo(0, 0);

  view.innerHTML = `
    <div class="m3-det-header">
      <button type="button" class="m3-det-back" onclick="closeSubDetail()">›</button>
      <div class="m3-det-hmeta">
        <b>${s.fullName || s.username}</b>
        <small dir="ltr">${s.username || ""} · #${uid}</small>
      </div>
    </div>
    <div class="det-tabs m3-det-tabs">
      <button id="tabBtnInfo" type="button" class="det-tab on" onclick="switchDetailTab('info')">بيانات المشترك</button>
      <button id="tabBtnDev" type="button" class="det-tab" onclick="switchDetailTab('device')">جهاز المشترك</button>
    </div>
    <div id="detTabBody"></div>
  `;

  renderDetailBody();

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
  const s = allSubs.find(x => x.id === uid);
  if (!s) return;

  if (activeDetailTab === "device") {
    renderDeviceTab(box, s);
    return;
  }

  const cached = detailCache[uid] || { ov: {}, ac: {}, extId: 24, extName: "TEST" };
  const ov = cached.ov || {};
  const ac = cached.ac || {};
  const price = Number(ac.unit_price || ac.user_price || 0);
  const priceTxt = price > 0 ? fmtIQD(price) : "—";
  const tone = !s.isActive ? "red" : (Number(s.days) <= 5 ? "amber" : (s.isOnline ? "green" : "red"));
  const stTxt = s.isOnline ? "● متصل الآن" : (s.isActive ? "● غير متصل" : "● منتهي");
  const stCls = s.isOnline ? "green" : "red";
  const daysNum = s.isActive ? Number(s.days || 0) : 0;
  const daysPct = s.isActive ? Math.max(6, Math.min(100, Math.round((daysNum / 30) * 100))) : 0;
  const debtVal = Math.round(Number(s.loan || 0));

  const effPh = getEffectiveWebPhone(s);
  const hasPh = effPh.replace(/\D/g, "").length >= 7;
  const curProfId = Number(ac.profile_id || 0);
  const profOpts = profilesCache.length
    ? profilesCache.map(p => `<option value="${p.id}" ${Number(p.id) === curProfId ? "selected" : ""}>${p.name}</option>`).join("")
    : `<option value="">${s.profile}</option>`;

  box.innerHTML = `
    <!-- 1. بطاقة البطل التفاعلية وشريط الهاتف الموحّد -->
    <div class="card m3-det-hero">
      <div class="m3-det-hero-top">
        <div style="display:flex;align-items:center;gap:11px;min-width:0">
          <div class="m3-sub-av-wrap">
            <div class="mgr-avatar ${tone}" style="width:48px;height:48px;font-size:18px">${s.initial || "م"}</div>
            <span class="m3-sub-dot ${tone}"></span>
          </div>
          <div style="min-width:0">
            <div style="font-size:17px;font-weight:800;color:var(--m-text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${s.fullName || s.username}</div>
            <div style="font-size:12px;color:var(--m-muted);margin-top:2px;cursor:pointer" dir="ltr" onclick="copyField('${s.username}', this)">${s.username}</div>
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
            <b style="font-size:12.5px;color:var(--m-text)" dir="ltr">${String(s.expiration || "—").slice(0, 16)}</b>
          </div>
        </div>
        <div class="m3-days-track" style="height:6px;margin:8px 0 0"><div class="m3-days-fill ${tone}" style="width:${daysPct}%"></div></div>
      </div>

      <!-- شريط التواصل والهاتف الذكي -->
      <div class="m3-det-comm">
        <div style="min-width:0;flex:1">
          <div style="font-size:10px;color:var(--m-muted);font-weight:700">هاتف المشترك</div>
          <div style="font-size:13.5px;font-weight:800;color:${hasPh ? "var(--m-text)" : "var(--m-muted)"}" dir="ltr">${hasPh ? effPh : "لا يوجد رقم مسجّل"}</div>
        </div>
        <div style="display:flex;gap:5px;flex-shrink:0">
          ${hasPh ? `<button type="button" class="m3-tonal-pill wa" onclick="openWebWhatsAppMenu(${uid})">واتساب</button>
          <a class="m3-tonal-pill call" href="tel:${effPh}">اتصال</a>
          <button type="button" class="m3-tonal-pill neutral" onclick="openWebPhoneModal(${uid})">تعديل</button>`
          : `<button type="button" class="m3-tonal-pill primary" onclick="openWebPhoneModal(${uid})">+ إضافة هاتف</button>`}
        </div>
      </div>
    </div>

    <!-- 2. شبكة Bento 2×2 تونالية -->
    <div class="m3-det-kpi-grid">
      <div class="m3-det-kpi blue"><span>الاستهلاك اليومي</span><b dir="ltr">${fmtBytes(s.traffic)}</b></div>
      <div class="m3-det-kpi plum"><span>الباقة الحالية</span><b dir="ltr">${s.profile || "—"}</b></div>
      <div class="m3-det-kpi slate"><span>سعر التجديد · 30 يوم</span><b dir="ltr">${priceTxt}</b></div>
      <div class="m3-det-kpi ${debtVal > 0 ? "amber" : "teal"}"><span>الدين المسجل</span><b dir="ltr">${debtVal.toLocaleString("en-US")} IQD</b></div>
    </div>

    <!-- 3. الشبكة والجلسة الحية -->
    <div class="card m3-det-card">
      <div class="m3-det-sec-title">الشبكة والجلسة الحية</div>
      <div class="m3-det-ip-box" onclick="copyField('${s.ip || ""}', this)">
        <span>عنوان الآيبي (اضغط للنسخ)</span>
        <b dir="ltr">${s.ip || "—"}</b>
      </div>
      <div class="m3-det-speed-row">
        <div class="m3-det-spd dl"><span>⬇ التحميل</span><b dir="ltr">${Number(s.dn || 0).toFixed(2)} Mbps</b></div>
        <div class="m3-det-spd ul"><span>⬆ الرفع</span><b dir="ltr">${Number(s.up || 0).toFixed(2)} Mbps</b></div>
      </div>
      <div class="kv-row"><span>مدة الجلسة</span><b dir="ltr">${fmtSessionHMS(s.uptime)}</b></div>
      <div class="kv-row"><span>سيرفر NAS</span><b dir="ltr">${s.nas || "—"}</b></div>
      <div class="kv-row" style="border:none;padding-bottom:0"><span>Caller-ID / MAC</span><b dir="ltr" style="cursor:pointer" onclick="copyField('${s.mac || ""}', this)">${s.mac || "—"}</b></div>
      ${s.isOnline && s.rad ? `<button type="button" class="m3-det-danger-btn" onclick="detailDoDisconnect(${uid}, ${s.rad})">فصل اتصال المشترك (DISCONNECT)</button>` : ""}
    </div>

    <!-- 4. معلومات الحساب -->
    <div class="card m3-det-card">
      <div class="m3-det-sec-title">بيانات الحساب</div>
      <div class="kv-row"><span>اسم المستخدم</span><b dir="ltr" style="cursor:pointer" onclick="copyField('${s.username}', this)">${s.username}</b></div>
      <div class="kv-row">
        <span>كلمة السر</span>
        <div style="display:flex;align-items:center;gap:6px">
          <b id="detPassTxt" dir="ltr" data-pass="${ov.password || ""}" data-shown="0">••••••</b>
          <button type="button" class="m3-tonal-pill call" onclick="toggleDetPass(this)">إظهار</button>
        </div>
      </div>
      <div class="kv-row"><span>العنوان</span><b>${ov.address || "—"}</b></div>
      <div class="kv-row"><span>آخر ظهور</span><b dir="ltr">${ov.last_online || "—"}</b></div>
      <div class="kv-row"><span>تاريخ الإنشاء</span><b dir="ltr">${ov.created_at || "—"}</b></div>
      <div class="kv-row" style="border:none;padding-bottom:0"><span>أنشئ بواسطة</span><b dir="ltr">${ov.created_by || "—"}</b></div>
    </div>

    <!-- 5. العمليات الفورية -->
    <div class="card m3-det-card">
      <div class="m3-det-sec-title">إدارة الاشتراك والعمليات الفورية</div>
      <label class="m3-det-check-row">
        <input id="detMoneyCollected" type="checkbox" checked onchange="window.__haronToggleDetActDebt(${price}, '${String(priceTxt || "").replace(/'/g, "")}')">
        <span>تم استلام المبلغ (واصل) — ألغِ التحديد لتسجيله كدين</span>
      </label>
      <div id="detActDebtWrap" style="display:none;margin:8px 0 10px"></div>
      <button id="detActBtn" type="button" class="btn m3-pill-btn green" onclick="detailDoActivate(${uid}, ${price}, '${String(priceTxt || "").replace(/'/g, "")}')">تفعيل الاشتراك بالرصيد (${priceTxt})</button>
      <button id="detExtBtn" type="button" class="btn m3-pill-btn amber" style="margin-top:8px" onclick="detailDoExtend(${uid}, ${cached.extId})">تمديد مؤقت بالنقاط (${cached.extName})</button>
      <label style="margin:12px 0 6px;display:block">تغيير الباقة فوراً</label>
      <div style="display:flex;gap:8px;align-items:center">
        <select id="detProfSel" dir="ltr" style="margin:0;flex:1;border-radius:16px">${profOpts}</select>
        <button id="detProfBtn" type="button" class="m3-tonal-pill primary" style="padding:11px 16px" onclick="detailDoProfile(${uid})">تغيير</button>
      </div>
      <div id="detActMsg" class="status" style="display:none;margin-top:10px"></div>
    </div>
  `;
}

function toggleDetPass(btn) {
  const el = document.getElementById("detPassTxt");
  if (!el) return;
  const shown = el.getAttribute("data-shown") === "1";
  const pass = el.getAttribute("data-pass") || "—";
  if (shown) {
    el.textContent = "••••••";
    el.setAttribute("data-shown", "0");
    btn.textContent = "إظهار";
  } else {
    el.textContent = pass || "—";
    el.setAttribute("data-shown", "1");
    btn.textContent = "إخفاء";
    if (pass) navigator.clipboard.writeText(pass);
  }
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
  const r = await sasReq("POST", "user/activate", { method: "credit", pin: "", user_id: String(uid), money_collected: isPaid ? 1 : 0, comments: null, user_price: pr, issue_invoice: 0, transaction_id: uuid(), activation_units: 1 });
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

/* Subscriber Device Tab (Redesigned NOC CPE Inspector) */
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
          <div style="font-size:11.5px;color:var(--m-muted);margin-top:2px">${s.isOnline && s.ip ? `● متصل: ${s.ip}` : "● غير متصل حالياً"}</div>
        </div>
        ${effIp ? `<a class="m3-tonal-pill call" target="_blank" rel="noopener" href="${scheme}://${effIp}">فتح بالمتصفح</a>` : ""}
      </div>

      <div class="m3-det-speed-row" style="margin-bottom:12px">
        <div class="m3-det-spd dl"><span>⬇ سرعة التحميل</span><b dir="ltr">${Number(s.dn || 0).toFixed(2)} Mbps</b></div>
        <div class="m3-det-spd ul"><span>⬆ سرعة الرفع</span><b dir="ltr">${Number(s.up || 0).toFixed(2)} Mbps</b></div>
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
          <div style="font-size:11.5px;color:var(--m-muted);margin-top:2px" dir="ltr">${s.ip || "—"}</div>
        </div>
        <button type="button" class="sw-track ${devCfg.autoIp ? "on" : ""}" onclick="toggleDevAutoIp()"><span class="sw-knob"></span></button>
      </div>

      ${!devCfg.autoIp ? `<div class="fld-box"><div class="fld-cap">عنوان IP اليدوي</div><input id="devManualIp" type="text" dir="ltr" value="${devCfg.manualIp || ""}" placeholder="10.28.129.41" style="border:none;padding:2px 0;margin:0;background:transparent"></div>` : ""}

      <div class="fld-box"><div class="fld-cap">اسم المستخدم (الافتراضي: ${defUser})</div><input id="devUserInp" type="text" dir="ltr" value="${curUser}" style="border:none;padding:2px 0;margin:0;background:transparent"></div>

      <div class="fld-box" style="display:flex;align-items:center;gap:8px">
        <input id="devPassInp" type="password" dir="ltr" value="${devCfg.pass || ""}" placeholder="كلمة المرور" style="border:none;padding:4px 0;margin:0;background:transparent;flex:1">
        <button type="button" class="m3-tonal-pill call" onclick="toggleDevPassInp(this)">إظهار</button>
      </div>

      <button type="button" class="btn m3-pill-btn" style="margin-top:6px" onclick="connectSubscriberDevice(${s.id})">اتصال وفحص الجهاز</button>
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
  const s = allSubs.find(x => x.id === uid);
  if (!s) return;
  const uInp = document.getElementById("devUserInp");
  const pInp = document.getElementById("devPassInp");
  const mInp = document.getElementById("devManualIp");
  if (uInp) devCfg.user = uInp.value.trim();
  if (pInp) devCfg.pass = pInp.value;
  if (mInp) devCfg.manualIp = mInp.value.trim();
  saveDevCfg(uid);

  const ip = devCfg.autoIp ? (s.ip || "") : (devCfg.manualIp || "");
  const out = document.getElementById("devConnBox");
  if (!ip) {
    out.innerHTML = `<div class="status" style="color:#FCA5A5">لا يوجد عنوان IP متاح للجهاز حالياً (المشترك غير متصل أو لم يتم إدخال IP يدوي).</div>`;
    return;
  }

  const scheme = devCfg.proto === "ssh" ? "http" : devCfg.proto;
  const url = `${scheme}://${ip}`;
  out.innerHTML = `<div class="status" style="color:#38BDF8">تم حفظ إعدادات الجهاز (${devCfg.type.toUpperCase()} • ${ip}) وجاري محاولة الاتصال...</div>`;

  let info = null;
  try {
    const _isLocalIp = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(ip);
  const r = _isLocalIp ? { ok: false, status: 0, text: "", json: null } : await apiCall("GET", url + "/status.cgi", null, false);
    if (r.ok && r.json) info = r.json;
  } catch (e) {}

  const host = (info && info.host && info.host.hostname) || s.fullName;
  const fw = (info && info.host && info.host.fwversion) || (devCfg.type === "mimosa" ? "Mimosa OS" : "airOS");
  const sig = (info && info.wireless && info.wireless.signal) ? info.wireless.signal + " dBm" : "—";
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
        <div class="kv-row"><span>اسم الجهاز</span><b dir="ltr">${host}</b></div>
        <div class="kv-row"><span>النوع</span><b dir="ltr">${devCfg.type === 'mimosa' ? 'Mimosa' : 'Ubiquiti (airOS)'}</b></div>
        <div class="kv-row" style="border:none;padding-bottom:0"><span>السرعة الحية</span><b dir="ltr">↓ ${s.dn.toFixed(1)} / ↑ ${s.up.toFixed(1)} Mbps</b></div>
      </div>
      <div id="p4-signal" class="dev4-pane" style="display:none">
        <div class="kv-row"><span>قوة الإشارة (Signal)</span><b dir="ltr" style="color:#4ADE80">${sig}</b></div>
        <div class="kv-row"><span>الضوضاء (Noise)</span><b dir="ltr">${noise}</b></div>
        <div class="kv-row" style="border:none;padding-bottom:0"><span>جودة الرابط (CCQ)</span><b dir="ltr">${ccq}</b></div>
      </div>
      <div id="p4-net" class="dev4-pane" style="display:none">
        <div class="kv-row"><span>عنوان IP</span><b dir="ltr">${ip}</b></div>
        <div class="kv-row"><span>MAC</span><b dir="ltr">${s.mac || '—'}</b></div>
        <div class="kv-row" style="border:none;padding-bottom:0"><span>البروتوكول</span><b dir="ltr">${devCfg.proto.toUpperCase()}</b></div>
      </div>
      <div id="p4-sys" class="dev4-pane" style="display:none">
        <div class="kv-row"><span>النظام</span><b dir="ltr">${fw}</b></div>
        <div class="kv-row"><span>المستخدم المحفوظ</span><b dir="ltr">${devCfg.user}</b></div>
        <div class="kv-row" style="border:none;padding-bottom:0"><span>مدة الجلسة</span><b dir="ltr">${fmtSessionHMS(s.uptime)}</b></div>
      </div>
      ${!info ? `
        <div style="margin-top:10px;font-size:12px;color:#FBBF24;line-height:1.6">ملاحظة: الآيبي الداخلي (<span dir="ltr">${ip}</span>) يعمل ضمن الشبكة المحلية أو نفق VPN ولا يمكن قراءته عبر السحابة الخارجية؛ لفتحه مباشرة اختر البروتوكول:</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px">
        <a class="btn btn-sm" style="text-align:center;text-decoration:none;background:#0EA5E9;color:#082F49;font-weight:800" href="https://${ip}" target="_blank" rel="noopener">فتح HTTPS</a>
        <a class="btn btn-sm btn-ghost" style="text-align:center;text-decoration:none;border-color:#38BDF8;color:#38BDF8;font-weight:800" href="http://${ip}" target="_blank" rel="noopener">فتح HTTP</a>
      </div>
      <div style="margin-top:8px;padding:8px 10px;border-radius:10px;background:rgba(56,189,248,0.08);border:1px solid rgba(56,189,248,0.25);font-size:11.5px;line-height:1.65;color:var(--m-text-sub)">
        <b style="color:#38BDF8">تلميح لمستخدمي الآيفون (Safari):</b> عند ظهور <b>«هذا الاتصال غير خاص»</b> اضغط <b>«إظهار التفاصيل»</b> ثم <b>«زيارة هذا الموقع الإلكتروني»</b>، أو استخدم زر <b>فتح HTTP</b> مباشرة إذا كان مفعّلاً على الجهاز.
      </div>` : ""}
    </div>
  `;
}
