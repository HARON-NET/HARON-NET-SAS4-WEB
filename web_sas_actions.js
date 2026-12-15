(function () {
  function isFtthActive() { return (localStorage.getItem("sas4_portal_type") || "sas4") === "ftth"; }
  function isElActive() { return (localStorage.getItem("sas4_portal_type") || "sas4") === "earthlink"; }
  function esc(s) { return String(s || "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }
  function toast(msg) {
    let el = document.getElementById("haronWebToast");
    if (!el) {
      el = document.createElement("div"); el.id = "haronWebToast";
      el.style.cssText = "position:fixed;bottom:22px;left:50%;transform:translateX(-50%);z-index:10120;background:var(--m-card,#0F172A);color:var(--m-text,#F8FAFC);border:1px solid #38BDF8;padding:9px 16px;border-radius:12px;font-size:13px;font-weight:700;box-shadow:0 8px 24px rgba(0,0,0,.5);transition:opacity .2s;max-width:92vw;text-align:center;";
      document.body.appendChild(el);
    }
    el.textContent = msg; el.style.opacity = "1";
    clearTimeout(el._t); el._t = setTimeout(() => { el.style.opacity = "0"; }, 2800);
  }
  function unwrap(r) {
    if (!r || typeof r !== "object") return { ok: false, status: 0, body: null, data: null };
    const body = (r.json && typeof r.json === "object") ? r.json : r;
    const st = Number((body && body.status) || r.status || 0);
    const ok = (r.ok !== false) && (st === 0 || (st >= 200 && st <= 201));
    const data = (body && body.data !== undefined) ? body.data : body;
    return { ok, status: st, body, data };
  }
  function extractErr(r, fb) {
    if (!r) return fb;
    if (typeof r === "string") return r || fb;
    const b = (r.json && typeof r.json === "object") ? r.json : r;
    return b.message || b.error || b.data?.message || r.text || fb;
  }
  async function sasCall(m, p, o = null) { return await window.sasReq(m, p, o); }

  async function fetchRawUser(uid) {
    const r = unwrap(await sasCall("GET", "user/" + uid));
    const d = (r.data && typeof r.data === "object") ? r.data : { id: uid };
    if (d && d.parent_id) localStorage.setItem("sas4_cached_manager_id", String(d.parent_id));
    return d;
  }
  async function resolveManagerId() {
    const s = parseInt(localStorage.getItem("sas4_cached_manager_id") || "0", 10);
    if (s > 0) return s;
    try {
      const r = unwrap(await sasCall("GET", "auth/user"));
      const d = r.data || r.body?.user || {};
      const id = parseInt(d.id || "0", 10);
      if (id > 0) { localStorage.setItem("sas4_cached_manager_id", String(id)); return id; }
    } catch {}
    return 0;
  }
  async function fetchProfilesList() {
    if (Array.isArray(window.profilesCache) && window.profilesCache.length) return window.profilesCache;
    try {
      const r0 = unwrap(await sasCall("GET", "list/profile/0"));
      if (Array.isArray(r0.data) && r0.data.length) return r0.data;
    } catch {}
    try {
      const r = unwrap(await sasCall("GET", "index/profile"));
      const a = Array.isArray(r.data) ? r.data : (r.body?.profiles || []);
      if (a.length) return a;
    } catch {}
    try {
      const r = unwrap(await sasCall("POST", "index/profile", { page: 1, count: 100 }));
      return Array.isArray(r.data) ? r.data : (r.body?.profiles || []);
    } catch {}
    return [];
  }
  async function updateUserFields(uid, updates) {
    const payload = Object.assign({}, await fetchRawUser(uid));
    for (const [k, v] of Object.entries(updates)) {
      if (k === "fullName") {
        const pts = String(v || "").trim().split(/\s+/).filter(Boolean);
        payload.firstname = pts[0] || ""; payload.lastname = pts.length > 1 ? pts.slice(1).join(" ") : "";
      } else if (k === "password") {
        if (v) { payload.password = String(v); payload.confirm_password = String(v); }
      } else if (k === "enabled") {
        payload.enabled = (v === true || v === 1 || v === "1") ? 1 : 0;
      } else payload[k] = v;
    }
    if (!("password" in updates) && payload.password && !payload.confirm_password) payload.confirm_password = payload.password;
    const res = await sasCall("PUT", "user/" + uid, payload);
    const u = unwrap(res);
    return u.ok ? { ok: true } : { ok: false, error: extractErr(res, "تعذر التحديث") };
  }
  function ensureModal(id, title, bodyHtml) {
    let m = document.getElementById(id);
    if (!m) {
      m = document.createElement("div"); m.id = id; m.className = "modal-bg"; m.style.zIndex = "10070";
      m.onclick = (e) => { if (e.target === m) m.style.display = "none"; };
      document.body.appendChild(m);
    }
    m.innerHTML = `<div class="card" style="width:min(95vw,470px);max-height:86vh;overflow-y:auto;padding:15px;background:var(--m-card);border:1px solid var(--m-border);border-radius:20px"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px"><b style="font-size:15.5px;color:var(--m-text)">${title}</b><button type="button" class="btn btn-sm btn-ghost" onclick="document.getElementById('${id}').style.display='none'">✕</button></div>${bodyHtml}</div>`;
    m.style.display = "flex";
  }

  window.openCreateSasUserModal = async function () {
    if (isFtthActive() || isElActive()) { toast("هذه الميزة مخصصة لبوابات SAS4"); return; }
    ensureModal("haronAddUserModal", "➕ إضافة مشترك جديد (SAS4)", `
      <label style="font-size:12px;color:var(--m-muted)">اسم المستخدم *</label><input id="nu_user" type="text" dir="ltr" placeholder="ali123" style="width:100%;margin-bottom:8px">
      <label style="font-size:12px;color:var(--m-muted)">كلمة المرور *</label><input id="nu_pass" type="text" dir="ltr" placeholder="123456" style="width:100%;margin-bottom:8px">
      <label style="font-size:12px;color:var(--m-muted)">الاسم الكامل</label><input id="nu_name" type="text" placeholder="علي محمد" style="width:100%;margin-bottom:8px">
      <label style="font-size:12px;color:var(--m-muted)">الباقة</label><select id="nu_prof" style="width:100%;margin-bottom:8px;padding:10px;border-radius:10px;background:var(--m-card);color:var(--m-text);border:1px solid var(--m-border)"><option value="">⏳ جاري تحميل الباقات...</option></select>
      <label style="font-size:12px;color:var(--m-muted)">رقم الهاتف</label><input id="nu_phone" type="tel" dir="ltr" placeholder="077XXXXXXXX" style="width:100%;margin-bottom:8px">
      <label style="font-size:12px;color:var(--m-muted)">العنوان</label><input id="nu_addr" type="text" placeholder="العنوان أو البرج" style="width:100%;margin-bottom:8px">
      <label style="font-size:12px;color:var(--m-muted)">Static IP</label><input id="nu_ip" type="text" dir="ltr" placeholder="10.0.0.x" style="width:100%;margin-bottom:8px">
      <label style="font-size:12px;color:var(--m-muted)">ملاحظات</label><input id="nu_notes" type="text" style="width:100%;margin-bottom:10px">
      <label style="display:flex;align-items:center;gap:8px;font-size:13px;color:var(--m-text-sub);margin-bottom:12px"><input id="nu_en" type="checkbox" checked style="width:auto;margin:0"> تفعيل الحساب مباشرةً</label>
      <div id="nu_err" style="display:none;color:#F87171;font-size:12px;text-align:center;margin-bottom:8px"></div>
      <button id="nu_btn" type="button" class="btn btn-green" onclick="window.__haronSubmitNewUser()">✓ إنشاء المشترك</button>`);
    const profs = await fetchProfilesList();
    const sel = document.getElementById("nu_prof");
    if (sel) sel.innerHTML = profs.length ? profs.map(p => `<option value="${esc(p.id)}">${esc(p.name || p.title || ("باقة #" + p.id))}</option>`).join("") : `<option value="">تعذر جلب الباقات</option>`;
  };

  window.__haronSubmitNewUser = async function () {
    const username = (document.getElementById("nu_user")?.value || "").trim();
    const password = (document.getElementById("nu_pass")?.value || "").trim();
    const profileId = parseInt(document.getElementById("nu_prof")?.value || "0", 10);
    const errEl = document.getElementById("nu_err");
    if (!username || !password || !profileId) { if (errEl) { errEl.textContent = "أدخل اليوزر وكلمة المرور واختر الباقة"; errEl.style.display = "block"; } return; }
    const btn = document.getElementById("nu_btn"); if (btn) { btn.disabled = true; btn.textContent = "⏳ جاري الإنشاء..."; }
    try {
      const pts = (document.getElementById("nu_name")?.value || "").trim().split(/\s+/).filter(Boolean);
      const pid = await resolveManagerId();
      const payload = { username, password, confirm_password: password, profile_id: profileId, firstname: pts[0] || username, lastname: pts.length > 1 ? pts.slice(1).join(" ") : "", phone: (document.getElementById("nu_phone")?.value || "").trim(), email: "", address: (document.getElementById("nu_addr")?.value || "").trim(), company: "", national_id: "", contract_id: "", notes: (document.getElementById("nu_notes")?.value || "").trim(), enabled: document.getElementById("nu_en")?.checked ? 1 : 0, simultaneous_sessions: 1, static_ip: (document.getElementById("nu_ip")?.value || "").trim() };
      if (pid > 0) payload.parent_id = pid;
      const r = await sasCall("POST", "user", payload);
      const u = unwrap(r);
      if (u.ok) { document.getElementById("haronAddUserModal").style.display = "none"; toast("✓ تم إنشاء المشترك (" + username + ")"); if (window.refreshAll) window.refreshAll(); }
      else throw new Error(extractErr(r, "تعذر إنشاء المشترك"));
    } catch (e) { if (errEl) { errEl.textContent = e.message; errEl.style.display = "block"; } }
    finally { if (btn) { btn.disabled = false; btn.textContent = "✓ إنشاء المشترك"; } }
  };

  window.__haronToggleEnable = async function (uid) {
    try {
      const u = await fetchRawUser(uid);
      const next = !(Number(u.enabled) === 1 || u.enabled === true);
      if (!confirm(next ? "تفعيل حساب المشترك؟" : "تعطيل حساب المشترك؟")) return;
      const res = await updateUserFields(uid, { enabled: next ? 1 : 0 });
      toast(res.ok ? (next ? "✓ تم تفعيل الحساب" : "✓ تم تعطيل الحساب") : "✗ " + res.error);
      if (res.ok && window.refreshAll) window.refreshAll();
    } catch (e) { toast("✗ " + e.message); }
  };

  window.__haronResetMac = async function (uid) {
    if (!confirm("تصفير عنوان MAC لهذا المشترك؟")) return;
    try {
      const r = await sasCall("GET", "user/resetMac/" + uid);
      if (unwrap(r).ok) { toast("✓ تم تصفير MAC بنجاح"); return; }
    } catch {}
    const res = await updateUserFields(uid, { mac: "" });
    toast(res.ok ? "✓ تم مسح MAC بنجاح" : "✗ " + res.error);
  };

  window.__haronDepositModal = function (uid) {
    const widget = window.HaronSmartAmount
      ? window.HaronSmartAmount.renderHtml("dep_amt", ["5", "10", "15", "25", "35", "45"], 0, "اختر مبلغ الإيداع بالآلاف أو اكتبه (تظهر الأصفار تلقائياً):")
      : `<input id="dep_amt" type="text" inputmode="decimal" dir="ltr" placeholder="35" style="width:100%;margin-bottom:8px">`;
    ensureModal("haronDepModal", "💰 إيداع رصيد للمشترك", `${widget}<input id="dep_note" type="text" placeholder="ملاحظة (اختياري)" style="width:100%;margin-bottom:12px"><button id="dep_btn" type="button" class="btn btn-green" onclick="window.__haronSubmitDeposit(${uid})">✓ تأكيد الإيداع</button>`);
    if (window.HaronSmartAmount) window.HaronSmartAmount.sync("dep_amt");
  };
  window.__haronSubmitDeposit = async function (uid) {
    const raw = document.getElementById("dep_amt")?.value || "0";
    const amt = window.HaronSmartAmount ? window.HaronSmartAmount.parseIqd(raw) : Math.abs(parseFloat(raw) || 0);
    if (!amt || amt <= 0) { toast("أدخل مبلغاً صحيحاً بالآلاف"); return; }
    const txId = crypto?.randomUUID ? crypto.randomUUID() : ("tx_" + Date.now());
    const r = await sasCall("POST", "user/deposit", { user_id: String(uid), amount: amt, comments: (document.getElementById("dep_note")?.value || "").trim(), transaction_id: txId });
    if (unwrap(r).ok) { document.getElementById("haronDepModal").style.display = "none"; toast("✓ تم الإيداع بنجاح (" + amt.toLocaleString("en-US") + " IQD)"); if (window.refreshAll) window.refreshAll(); }
    else toast("✗ " + extractErr(r, "فشل الإيداع"));
  };

  window.__haronDebtModal = function (uid) {
    const sub = Array.isArray(window.allSubs) ? window.allSubs.find(x => Number(x.id) === Number(uid)) : null;
    const curDebt = (window.HaronDebtEngine && typeof window.HaronDebtEngine.resolveEffectiveDebt === "function")
      ? window.HaronDebtEngine.resolveEffectiveDebt(uid, Number(sub ? (sub.loan || 0) : 0))
      : Number(sub ? (sub.loan || 0) : 0);
    const widget = window.HaronSmartAmount
      ? window.HaronSmartAmount.renderHtml("db_amt", ["5", "10", "15", "25", "35", "45"], 0, "اختر المبلغ بالآلاف أو اكتبه (تظهر الأصفار تلقائياً):")
      : `<input id="db_amt" type="text" inputmode="decimal" dir="ltr" placeholder="35" style="width:100%;margin-bottom:8px">`;
    const payAllBtn = curDebt > 0
      ? `<button type="button" class="btn btn-sm btn-ghost" style="margin-bottom:8px;color:#4ADE80;border-color:#10B98155" onclick="window.HaronSmartAmount&&window.HaronSmartAmount.setIqd('db_amt',${Math.round(curDebt)})">✓ تعبئة كامل الدين (${Math.round(curDebt).toLocaleString("en-US")} IQD)</button>`
      : "";
    ensureModal("haronDebtModal", "🧾 إدارة الديون (متزامنة سحابياً)", `<div style="font-size:13px;font-weight:800;color:${curDebt > 0 ? "#FBBF24" : "#4ADE80"};margin-bottom:8px">الدين الحالي: ${Math.round(curDebt).toLocaleString("en-US")} IQD</div>${widget}${payAllBtn}<input id="db_note" type="text" placeholder="ملاحظة (اختياري)" style="width:100%;margin-bottom:12px"><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><button type="button" class="btn btn-amber" onclick="window.__haronApplyDebt(${uid},1)">➕ إضافة دين</button><button type="button" class="btn btn-green" onclick="window.__haronApplyDebt(${uid},-1)">✅ تسديد دين</button></div>`);
    if (window.HaronSmartAmount) window.HaronSmartAmount.sync("db_amt");
  };
  window.__haronApplyDebt = async function (uid, sign) {
    const rawVal = document.getElementById("db_amt")?.value || "0";
    const amt = window.HaronSmartAmount ? window.HaronSmartAmount.parseIqd(rawVal) : Math.abs(parseFloat(rawVal) || 0);
    const note = (document.getElementById("db_note")?.value || "").trim();
    if (!amt || amt <= 0) { toast("أدخل مبلغاً صحيحاً بالآلاف"); return; }
    if (window.HaronDebtEngine && typeof window.HaronDebtEngine.adjustUserDebt === "function") {
      await window.HaronDebtEngine.adjustUserDebt(uid, sign * amt, note);
    }
    const m = document.getElementById("haronDebtModal");
    if (m) m.style.display = "none";
    toast(sign > 0 ? "✓ تم تسجيل الدين ومزامنته" : "✓ تم تسديد الدين ومزامنته");
    if (typeof window.renderDetailBody === "function") window.renderDetailBody();
    if (window.refreshAll) window.refreshAll();
  };

  window.__haronDeleteUser = async function (uid) {
    if (!confirm("⚠️ حذف هذا المشترك نهائياً؟ لا يمكن التراجع!")) return;
    const r = await sasCall("DELETE", "user/" + uid);
    if (unwrap(r).ok) {
      const dm = document.getElementById("detailModal"); if (dm) dm.style.display = "none";
      if (typeof window.closeSubDetail === "function") window.closeSubDetail();
      toast("✓ تم حذف المشترك نهائياً");
      if (window.refreshAll) window.refreshAll();
    } else toast("✗ " + extractErr(r, "تعذر الحذف"));
  };

  function injectTopbarAddButton() {
    if (document.getElementById("haronTopAddUserBtn")) return;
    const setBtn = document.querySelector('button[onclick="openSettingsModal()"]');
    if (!setBtn || !setBtn.parentElement) return;
    const btn = document.createElement("button");
    btn.id = "haronTopAddUserBtn"; btn.type = "button"; btn.className = "icon-btn";
    btn.title = "إضافة مشترك جديد"; btn.textContent = "➕";
    btn.style.cssText = "color:#34D399;border-color:#10B98166;";
    btn.onclick = () => window.openCreateSasUserModal();
    setBtn.parentElement.insertBefore(btn, setBtn);
  }
  function injectActionsBarIntoDetails(uid) {
    if (isFtthActive() || isElActive() || !uid) return;
    if (document.getElementById("haronNativeActionsCard")) return;
    const body = document.getElementById("detTabBody") || document.getElementById("modalBody");
    if (!body) return;
    const old = document.getElementById("haronSasActionsBar"); if (old) old.remove();
    const bar = document.createElement("div"); bar.id = "haronSasActionsBar";
    bar.style.cssText = "margin-top:10px;padding:10px;background:var(--m-card);border:1px solid var(--m-border);border-radius:14px;";
    bar.innerHTML = `<div style="font-size:12px;font-weight:800;color:#38BDF8;margin-bottom:8px">🛠️ إدارة المشترك</div><div style="display:grid;grid-template-columns:1fr 1fr;gap:6px"><button type="button" class="btn btn-sm btn-ghost" onclick="window.__haronToggleEnable(${uid})">⚡ تفعيل / تعطيل</button><button type="button" class="btn btn-sm btn-ghost" onclick="window.__haronResetMac(${uid})">🔄 تصفير MAC</button><button type="button" class="btn btn-sm btn-ghost" style="color:#4ADE80;border-color:#10B98155" onclick="window.__haronDepositModal(${uid})">💰 إيداع رصيد</button><button type="button" class="btn btn-sm btn-ghost" style="color:#FBBF24;border-color:#F59E0B55" onclick="window.__haronDebtModal(${uid})">🧾 الديون</button></div><button type="button" class="btn btn-sm btn-ghost" style="margin-top:6px;color:#F87171;border-color:#EF444455" onclick="window.__haronDeleteUser(${uid})">🗑️ حذف المشترك نهائياً</button>`;
    body.appendChild(bar);
  }

  window.addEventListener("DOMContentLoaded", () => {
    injectTopbarAddButton();
    if (typeof window.openDetails === "function") {
      const orig = window.openDetails;
      window.openDetails = async function (uid, ...rest) {
        const out = await orig.call(this, uid, ...rest);
        setTimeout(() => injectActionsBarIntoDetails(uid), 350);
        return out;
      };
    }
  });
})();
