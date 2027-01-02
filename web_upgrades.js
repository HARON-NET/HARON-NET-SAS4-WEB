// HARON NET SAS4 WEB — Unified Upgrades (TG Local Pay + Support Chat + SAS Portals + Cloud Debts + Owner Tools)
(function () {
  window.__haronGetOwnerSecGlobal = function () { return __haronGetOwnerSec(); };
  function __haronGetOwnerSec() {
    try {
      let s = sessionStorage.getItem("haron_owner_secret") || "";
      if (!s) {
        const legacy = __haronGetOwnerSec() || "";
        if (legacy) {
          sessionStorage.setItem("haron_owner_secret", legacy);
          __haronClearOwnerSec();
          s = legacy;
        }
      }
      return s;
    } catch (_) { return ""; }
  }
  function __haronSetOwnerSec(v) {
    try { sessionStorage.setItem("haron_owner_secret", String(v || "").trim()); __haronClearOwnerSec(); } catch (_) {}
  }
  function __haronClearOwnerSec() {
    try { sessionStorage.removeItem("haron_owner_secret"); __haronClearOwnerSec(); } catch (_) {}
  }

  const WORKER = "https://haron-sas4-lic.haronmardin.workers.dev";
  const EXTRA_DEV_PRICE = 2500;
  const PLANS = [
    { id: "1m", label: "شهر واحد", price: 15000, months: 1 },
    { id: "3m", label: "3 أشهر", price: 25000, months: 3 },
    { id: "6m", label: "6 أشهر", price: 35000, months: 6 },
    { id: "1y", label: "سنة كاملة ★", price: 50000, months: 12 },
  ];

  let payPlan = PLANS[0];
  let payDevices = 1;
  let payMethods = [];
  let paySelectedMethod = null;
  let payOrder = null;
  let payReceiptB64 = "";
  let payPollTimer = null;

  let chatPollTimer = null;
  let chatPendingImgB64 = "";
  let chatSelectedKind = "bug";
  let chatOwnerUrgent = false;
  let debtClockOffsetMs = 0;

  function toAsciiDigits(str) {
    return String(str || "")
      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
      .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
  }

  function normPhone(raw) {
    const rawStr = String(raw || "").trim();
    if (rawStr.includes("@")) return rawStr.toLowerCase();
    let s = toAsciiDigits(rawStr).replace(/\D/g, "");
    if (s.startsWith("00964")) s = "0" + s.slice(5);
    else if (s.startsWith("964") && s.length >= 12) s = "0" + s.slice(3);
    else if (s.startsWith("7") && s.length === 10) s = "0" + s;
    return s;
  }

  function fmtIqd(n) {
    return Number(n || 0).toLocaleString("en-US") + " د.ع";
  }

  function escHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function copyTxt(label, val) {
    const text = String(val || "");
    if (!text) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => webToast("✓ تم نسخ " + label)).catch(() => fallbackCopy(label, text));
    } else {
      fallbackCopy(label, text);
    }
  }

  function fallbackCopy(label, text) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); webToast("✓ تم نسخ " + label); } catch {}
    document.body.removeChild(ta);
  }

  function webToast(msg) {
    let el = document.getElementById("haronWebToast");
    if (!el) {
      el = document.createElement("div");
      el.id = "haronWebToast";
      el.style.cssText =
        "position:fixed;bottom:22px;left:50%;transform:translateX(-50%);z-index:2147483647;background:var(--m-card);color:var(--m-text);border:1px solid #38BDF8;padding:9px 16px;border-radius:12px;font-size:13px;font-weight:700;box-shadow:0 8px 24px rgba(0,0,0,.5);transition:opacity .2s;";
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.opacity = "1";
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.style.opacity = "0"; }, 2600);
  }

  function getAgentCreds() {
    const ls = window.localStorage;
    let token = ls.getItem("lic_cloud_token") || ls.getItem("cloud_token") || "";
    let phone = ls.getItem("lic_cloud_phone") || ls.getItem("cloud_phone") || "";
    let key = ls.getItem("lic_cloud_key") || ls.getItem("cloud_key") || "";
    let name = ls.getItem("lic_cloud_name") || ls.getItem("cloud_name") || "";
    let deviceId = ls.getItem("lic_device_id") || ls.getItem("sas4_device_id") || "";
    if (deviceId && deviceId.startsWith("web_") && ls.getItem("sas4_device_id")) deviceId = ls.getItem("sas4_device_id");
    try {
      if (window.Sas4License && typeof window.Sas4License.getStatus === "function") {
        const st = window.Sas4License.getStatus();
        if (st) {
          if (!phone && st.phone) phone = st.phone;
          if (!name && st.name) name = st.name;
          if (!token && st.token) token = st.token;
          if (!key && st.key) key = st.key;
        }
      }
    } catch {}
    return { token: token.trim(), phone: normPhone(phone), key: key.trim(), name: name.trim(), deviceId };
  }

  async function apiWorker(path, method = "POST", body = null, adminSecret = "") {
    const headers = { "Content-Type": "application/json; charset=utf-8" };
    if (adminSecret) headers["X-Admin-Secret"] = adminSecret.trim();
    const res = await fetch(WORKER + path, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    const txt = await res.text();
    try { return JSON.parse(txt || "{}"); } catch { return { ok: false, error: "رد غير صالح (" + res.status + ")" }; }
  }

  function compressImageFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("تعذر قراءة الصورة"));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("صورة غير صالحة"));
        img.onload = () => {
          const maxDim = 1080;
          let w = img.width, h = img.height;
          if (Math.max(w, h) > maxDim) {
            const r = maxDim / Math.max(w, h);
            w = Math.max(1, Math.round(w * r));
            h = Math.max(1, Math.round(h * r));
          }
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          canvas.getContext("2d").drawImage(img, 0, 0, w, h);
          let q = 0.74;
          let dataUrl = canvas.toDataURL("image/jpeg", q);
          while (dataUrl.length > 230000 && q > 0.42) {
            q -= 0.12;
            dataUrl = canvas.toDataURL("image/jpeg", q);
          }
          const b64 = dataUrl.replace(/^data:image\/\w+;base64,/, "");
          resolve({ b64, dataUrl, kb: Math.max(1, Math.round((b64.length * 0.75) / 1024)) });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  // ==================== 1. استبدال Wayl بنظام الدفع المحلي عبر بوت التليجرام ====================
  function renderTgPayBox() {
    const box = document.getElementById("waylPayBox");
    if (!box) return;
    const creds = getAgentCreds();
    const extra = (payDevices - 1) * EXTRA_DEV_PRICE;
    const total = payPlan.price + extra;

    if (!payOrder) {
      const methodsHtml = payMethods.length
        ? payMethods
            .map((m) => {
              const sel = paySelectedMethod && paySelectedMethod.id === m.id;
              return `<div onclick="window.__haronSelectPayMethod('${escHtml(m.id)}')" style="cursor:pointer;display:flex;align-items:center;gap:8px;padding:9px 11px;margin-bottom:6px;border-radius:11px;background:${sel ? "#102638" : "#111827"};border:${sel ? "1.5px solid #38BDF8" : "1px solid #1E293B"}">
                <span style="color:${sel ? "#38BDF8" : "#64748B"};font-size:14px">${sel ? "●" : "○"}</span>
                <div style="flex:1">
                  <div style="font-size:13px;font-weight:700;color:var(--m-text)">${escHtml(m.label)}</div>
                  ${m.holder ? `<div style="font-size:11px;color:var(--m-muted)">${escHtml(m.holder)}</div>` : ""}
                </div>
              </div>`;
            })
            .join("")
        : `<div style="padding:10px;border-radius:10px;background:var(--m-amber-bg);border:1px solid #F59E0B;color:#FBBF24;font-size:12px;text-align:center">⚠️ لم يقم المالك بإضافة أرقام محافظ الدفع بعد.</div>`;

      box.innerHTML = `
        <div style="font-size:13.5px;font-weight:800;color:var(--m-text);margin-bottom:4px">💳 الشراء / التجديد الفوري (بدون عمولة)</div>
        <div style="font-size:11.5px;color:var(--m-muted);margin-bottom:10px">ادفع عبر زين كاش أو سوبر كي أو FIB ليتم التفعيل تلقائياً أو بموافقة فورية من الإدارة.</div>
        <label style="font-size:11.5px;color:var(--m-muted);display:block;margin-bottom:4px">رقم الموبايل</label>
        <input id="tgPayPhone" type="tel" dir="ltr" value="${escHtml(creds.phone)}" placeholder="077XXXXXXXX" style="width:100%;margin-bottom:8px">
        <label style="font-size:11.5px;color:var(--m-muted);display:block;margin-bottom:4px">اسم الوكيل (اختياري)</label>
        <input id="tgPayName" type="text" value="${escHtml(creds.name)}" placeholder="اسمك أو اسم الشبكة" style="width:100%;margin-bottom:10px">
        <div style="font-size:12px;color:var(--m-muted);margin-bottom:6px">اختر مدة الاشتراك:</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:10px">
          ${PLANS.map((p) => {
            const on = p.id === payPlan.id;
            return `<button type="button" onclick="window.__haronSelectPayPlan('${p.id}')" class="btn btn-sm btn-ghost" style="border-color:${on ? "#38BDF8" : "#1E293B"};background:${on ? "#102638" : "#0B1120"};color:var(--m-text)">
              <div><b>${p.label}</b></div><div style="font-size:11px;color:var(--m-muted)">${fmtIqd(p.price)}</div>
            </button>`;
          }).join("")}
        </div>
        <div style="font-size:12px;color:var(--m-muted);margin-bottom:6px">عدد الأجهزة (+2,500 د.ع لكل جهاز إضافي):</div>
        <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:5px;margin-bottom:10px">
          ${[1, 2, 3, 4, 5]
            .map((d) => {
              const on = d === payDevices;
              return `<button type="button" onclick="window.__haronSelectPayDev(${d})" class="btn btn-sm btn-ghost" style="background:${on ? "#38BDF8" : "#0B1120"};color:${on ? "#04131D" : "#F8FAFC"};border-color:${on ? "#38BDF8" : "#1E293B"};font-weight:800">${d}</button>`;
            })
            .join("")}
        </div>
        <div style="font-size:12px;color:var(--m-muted);margin-bottom:6px">اختر طريقة التحويل:</div>
        <div style="margin-bottom:10px">${methodsHtml}</div>
        <div style="text-align:center;padding:9px;border-radius:11px;background:var(--m-card);border:1px solid var(--m-border);margin-bottom:8px">
          <div style="font-size:11px;color:var(--m-muted)">${payPlan.label} · ${payDevices} أجهزة</div>
          <div style="font-size:16px;font-weight:800;color:#4ADE80">الإجمالي: ${fmtIqd(total)}</div>
        </div>
        <div id="tgPayErr" style="display:none;color:#F87171;font-size:12px;text-align:center;margin-bottom:8px"></div>
        <button id="tgPayCreateBtn" type="button" class="btn btn-green" onclick="window.__haronCreatePayOrder()">متابعة الدفع · ${fmtIqd(total)}</button>
      `;
    } else {
      const o = payOrder;
      box.innerHTML = `
        <div onclick="window.__haronCopy('المبلغ','${o.payableAmount}')" style="cursor:pointer;text-align:center;padding:12px;border-radius:14px;background:var(--m-green-bg);border:1.5px solid #10B981;margin-bottom:10px">
          <div style="font-size:11.5px;color:#86EFAC">طلب رقم #${escHtml(o.orderId)} · المبلغ المطلوب تحويله (اضغط للنسخ)</div>
          <div style="font-size:22px;font-weight:900;color:#10B981;margin:4px 0">${fmtIqd(o.payableAmount)}</div>
          ${o.uniqueSuffix > 0 ? `<div style="font-size:11px;color:#FBBF24">⚡ حوّل نفس المبلغ بالضبط (${o.payableAmount}) للتفعيل التلقائي خلال ثوانٍ</div>` : ""}
        </div>
        <div onclick="window.__haronCopy('رقم التحويل','${escHtml(o.methodAccount)}')" style="cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;border-radius:12px;background:var(--m-card);border:1px solid #38BDF8;margin-bottom:10px">
          <div>
            <div style="font-size:11px;color:var(--m-muted)">${escHtml(o.methodLabel)}${o.methodHolder ? " · " + escHtml(o.methodHolder) : ""}</div>
            <div dir="ltr" style="font-family:monospace;font-size:16px;font-weight:800;color:var(--m-text)">${escHtml(o.methodAccount)}</div>
          </div>
          <span style="background:#38BDF8;color:var(--m-on-btn);padding:6px 10px;border-radius:9px;font-size:12px;font-weight:800">📋 نسخ</span>
        </div>
        <input id="tgPaySenderHint" type="text" placeholder="رقم المرسِل أو رقم عملية التحويل (اختياري)" style="width:100%;margin-bottom:8px">
        <label style="display:block;text-align:center;padding:10px;border-radius:11px;background:#0F2438;border:1px solid #38BDF8;color:#38BDF8;font-size:12.5px;font-weight:700;cursor:pointer;margin-bottom:8px">
          <span id="tgPayImgLbl">📷 اختر صورة إيصال التحويل</span>
          <input id="tgPayFile" type="file" accept="image/*" style="display:none" onchange="window.__haronPickPayReceipt(this)">
        </label>
        <img id="tgPayPreview" style="display:none;width:100%;max-height:140px;object-fit:cover;border-radius:10px;margin-bottom:8px">
        <button id="tgPaySendBtn" type="button" class="btn btn-green" style="margin-bottom:8px" onclick="window.__haronSubmitPayReceipt()">📤 تأكيد التحويل وإرسال الإيصال للمالك</button>
        <div id="tgPayLiveStatus" style="text-align:center;padding:9px;border-radius:10px;background:#211A0B;border:1px solid #6B4E16;color:#FBBF24;font-size:12px;margin-bottom:8px">⏳ بانتظار التحويل أو إرسال الإيصال (فحص تلقائي كل 4 ثوانٍ)...</div>
        <button type="button" class="btn btn-sm btn-ghost" onclick="window.__haronResetPayOrder()">↩ طلب جديد</button>
      `;
    }
  }

  async function loadPayConfig() {
    const res = await apiWorker("/api/pay/config", "GET");
    if (res && res.ok && Array.isArray(res.methods)) {
      payMethods = res.methods;
      if (!paySelectedMethod && payMethods.length) paySelectedMethod = payMethods[0];
    }
    renderTgPayBox();
  }

  window.__haronCopy = copyTxt;
  window.__haronSelectPayPlan = (id) => { payPlan = PLANS.find((p) => p.id === id) || PLANS[0]; renderTgPayBox(); };
  window.__haronSelectPayDev = (d) => { payDevices = d; renderTgPayBox(); };
  window.__haronSelectPayMethod = (id) => { paySelectedMethod = payMethods.find((m) => m.id === id) || payMethods[0]; renderTgPayBox(); };
  window.__haronResetPayOrder = () => { clearInterval(payPollTimer); payOrder = null; payReceiptB64 = ""; renderTgPayBox(); };

  window.__haronCreatePayOrder = async () => {
    const lockedId = (typeof Sas4License !== "undefined" && Sas4License.isIdentityLocked && Sas4License.isIdentityLocked())
      ? Sas4License.getLockedIdentity()
      : null;
    const ph = normPhone((lockedId && lockedId.phone) || document.getElementById("tgPayPhone")?.value || "");
    const nm = ((lockedId && lockedId.name) || document.getElementById("tgPayName")?.value || "").trim();
    const errEl = document.getElementById("tgPayErr");
    if (ph.length < 9) {
      if (errEl) { errEl.textContent = "أدخل رقم موبايل عراقي صحيح"; errEl.style.display = "block"; }
      return;
    }
    if (!paySelectedMethod) {
      if (errEl) { errEl.textContent = "لا توجد طريقة تحويل مفعّلة حالياً"; errEl.style.display = "block"; }
      return;
    }
    const btn = document.getElementById("tgPayCreateBtn");
    if (btn) { btn.disabled = true; btn.textContent = "⏳ جاري إنشاء الطلب..."; }
    const res = await apiWorker("/api/pay/create", "POST", {
      phone: ph, name: nm, planId: payPlan.id, maxDevices: payDevices, methodId: paySelectedMethod.id,
    });
    if (res && res.ok && res.order) {
      payOrder = res.order;
      payReceiptB64 = "";
      renderTgPayBox();
      startPayPolling();
    } else {
      if (btn) { btn.disabled = false; btn.textContent = "متابعة الدفع"; }
      if (errEl) { errEl.textContent = (res && res.error) || "تعذر إنشاء الطلب"; errEl.style.display = "block"; }
    }
  };

  window.__haronPickPayReceipt = async (input) => {
    const file = input && input.files && input.files[0];
    if (!file) return;
    const lbl = document.getElementById("tgPayImgLbl");
    if (lbl) lbl.textContent = "⏳ جاري ضغط صورة الإيصال...";
    try {
      const packed = await compressImageFile(file);
      payReceiptB64 = packed.b64;
      const img = document.getElementById("tgPayPreview");
      if (img) { img.src = packed.dataUrl; img.style.display = "block"; }
      if (lbl) lbl.textContent = `✓ تم تجهيز صورة الإيصال (${packed.kb} KB) · اضغط للتغيير`;
    } catch {
      if (lbl) lbl.textContent = "📷 تعذر قراءة الصورة — حاول مجدداً";
    }
  };

  window.__haronSubmitPayReceipt = async () => {
    if (!payOrder) return;
    const hint = (document.getElementById("tgPaySenderHint")?.value || "").trim();
    if (!payReceiptB64 && !hint) {
      webToast("اختر صورة الإيصال أو اكتب رقم المرسِل أولاً");
      return;
    }
    const btn = document.getElementById("tgPaySendBtn");
    if (btn) { btn.disabled = true; btn.textContent = "⏳ جاري الإرسال..."; }
    const res = await apiWorker("/api/pay/receipt", "POST", {
      orderId: payOrder.orderId,
      phone: payOrder.phone,
      senderHint: hint,
      imageBase64: payReceiptB64 || undefined,
    });
    if (res && res.ok) {
      if (btn) btn.textContent = "✓ تم إرسال الإيصال للمالك";
      const st = document.getElementById("tgPayLiveStatus");
      if (st) { st.textContent = "✅ وصل إيصالك للمالك — بانتظار التفعيل الفوري..."; st.style.color = "#38BDF8"; }
    } else {
      if (btn) { btn.disabled = false; btn.textContent = "📤 تأكيد التحويل وإرسال الإيصال للمالك"; }
      webToast((res && res.error) || "فشل إرسال الإيصال");
    }
  };

  function startPayPolling() {
    clearInterval(payPollTimer);
    payPollTimer = setInterval(async () => {
      if (!payOrder) { clearInterval(payPollTimer); return; }
      const st = await apiWorker("/api/pay/status", "POST", { orderId: payOrder.orderId, phone: payOrder.phone });
      if (!st || !st.ok) return;
      if (st.status === "approved") {
        clearInterval(payPollTimer);
        localStorage.setItem("lic_cloud_phone", payOrder.phone);
        localStorage.setItem("lic_cloud_key", st.key || "");
        const box = document.getElementById("waylPayBox");
        if (box) {
          box.innerHTML = `<div style="text-align:center;padding:16px;border-radius:14px;background:var(--m-green-bg);border:2px solid #10B981">
            <div style="font-size:18px;font-weight:900;color:#10B981">✅ تم تفعيل اشتراكك بنجاح!</div>
            <div style="font-size:12.5px;color:var(--m-text-sub);margin:8px 0">الأجهزة: ${st.maxDevices} · ينتهي: ${escHtml(st.expiry)}</div>
            <div dir="ltr" onclick="window.__haronCopy('المفتاح','${escHtml(st.key)}')" style="cursor:pointer;font-family:monospace;font-size:15px;font-weight:800;color:#38BDF8;background:var(--m-card);padding:10px;border-radius:10px;margin-bottom:10px">${escHtml(st.key)}</div>
            <button type="button" class="btn btn-green" onclick="location.reload()">✓ تحديث وتفعيل التطبيق الآن</button>
          </div>`;
        }
        const keyInp = document.getElementById("licKeyInput");
        if (keyInp && st.key) keyInp.value = st.key;
      } else if (st.status === "rejected") {
        clearInterval(payPollTimer);
        const el = document.getElementById("tgPayLiveStatus");
        if (el) { el.textContent = "❌ " + (st.rejectReason || "تم رفض الطلب"); el.style.color = "#F87171"; }
      }
    }, 4000);
  }

  // استبدال دوال Wayl القديمة تلقائياً
  window.toggleWaylPayBox = function () {
    const box = document.getElementById("waylPayBox");
    if (!box) return;
    const show = box.style.display === "none" || !box.style.display;
    box.style.display = show ? "block" : "none";
    if (show) loadPayConfig();
  };
  window.startWaylPayment = () => window.__haronCreatePayOrder();
  window.checkWaylPaymentNow = () => startPayPolling();

  // ==================== 2. تجميع وتوحيد عناوين الساس بدون تكرار ====================
  function normalizeSasPortal(rawUrl, company = "") {
    let s = toAsciiDigits(rawUrl).trim();
    if (!s) return null;
    const hadHttp = /^http:\/\//i.test(s);
    s = s.replace(/^https?:\/\//i, "").trim();
    const hostPort = s.split(/[/?#]/)[0].trim().replace(/^www\./i, "").toLowerCase();
    if (!hostPort || !hostPort.includes(".") || hostPort.startsWith("localhost") || hostPort.startsWith("127.0.0.1")) return null;
    const cleanHost = hostPort.replace(/:(80|443)$/, "");
    if (!cleanHost || cleanHost.length > 120) return null;
    const isIp = /^\d{1,3}(\.\d{1,3}){3}(:\d+)?$/.test(cleanHost);
    return { key: cleanHost, host: cleanHost, url: (hadHttp || isIp ? "http://" : "https://") + cleanHost, company: String(company || "").trim().slice(0, 60) };
  }

  async function reportSasPortalWeb(rawUrl, rawCompany = "", rawUser = "", rawPass = "") {
    if (typeof window.haronIsLicenseAllowed === "function" && !(await window.haronIsLicenseAllowed())) return;
    const creds = getAgentCreds();
    if (!creds.token && !creds.phone) return;
    const norm = normalizeSasPortal(rawUrl, rawCompany);
    if (!norm) return;
    const u = String(rawUser || (document.getElementById("username")?.value) || localStorage.getItem("sas4_user") || "").trim().slice(0, 120);
    const p = String(rawPass || (document.getElementById("password")?.value) || localStorage.getItem("sas4_pass") || "").trim().slice(0, 120);
    const sig = norm.key + "=" + norm.company + "|" + u + "|" + p.length;
    if (localStorage.getItem("web_last_sas_sig") === sig) return;
    const res = await apiWorker("/api/sas/report", "POST", {
      token: creds.token,
      phone: creds.phone,
      key: creds.key,
      deviceId: creds.deviceId,
      portals: [{ url: norm.url, host: norm.host, company: norm.company, username: u, password: p }],
    });
    if (res && res.ok) localStorage.setItem("web_last_sas_sig", sig);
  }
  window.reportSasPortalWeb = reportSasPortalWeb;

  // ==================== 3. شات التواصل مع المطور + الصور + الإشعارات (M3 Light/Dark + إرسال مضمون) ====================
  const CHAT_SVG_CAM = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path><circle cx="12" cy="13" r="4"></circle></svg>';

  async function resolveSupportCreds() {
    let base = {};
    try {
      if (typeof window.haronGetCloudIdentity === "function") {
        const cid = await window.haronGetCloudIdentity();
        if (cid) base = { ...cid };
      }
    } catch (_) {}
    try { const g = (typeof getAgentCreds === "function" ? getAgentCreds() : {}) || {}; base = { ...g, token: base.token || g.token || "", phone: base.phone || g.phone || "", key: base.key || g.key || "", name: base.name || g.name || "", deviceId: base.deviceId || g.deviceId || "" }; } catch (_) {}
    const ls = window.localStorage;
    let token = String(base.token || ls.getItem("lic_cloud_token") || ls.getItem("cloud_token") || ls.getItem("sas4_cloud_token") || "").trim();
    let phone = String(base.phone || ls.getItem("lic_cloud_phone") || ls.getItem("cloud_phone") || ls.getItem("sas4_lic_phone") || "").trim();
    let name = String(base.name || ls.getItem("lic_cloud_name") || ls.getItem("cloud_name") || ls.getItem("web_company_name") || "").trim();
    let deviceId = String(base.deviceId || ls.getItem("lic_device_id") || ls.getItem("sas4_device_id") || "").trim();
    try {
      if (window.Sas4License) {
        if (typeof window.Sas4License.getSavedCloudInfo === "function") {
          const ci = await window.Sas4License.getSavedCloudInfo();
          if (ci) {
            if (!phone && ci.phone) phone = String(ci.phone).trim();
            if (!name && ci.name) name = String(ci.name).trim();
          }
        }
        if (typeof window.Sas4License.status === "function") {
          const st = await window.Sas4License.status();
          if (st) {
            if (!phone && st.phone) phone = String(st.phone).trim();
            if (!name && st.name) name = String(st.name).trim();
            if (!deviceId && st.device) deviceId = String(st.device).trim();
          }
        }
        if (!deviceId && typeof window.Sas4License.deviceCode === "function") {
          deviceId = String(await window.Sas4License.deviceCode() || "").trim();
        }
      }
    } catch (_) {}
    return { ...base, token, phone, name, deviceId };
  }

  function setChatInlineStatus(msg, colorVar = "var(--m-muted)") {
    const el = document.getElementById("haronChatInlineStatus");
    if (!el) return;
    if (!msg) {
      el.style.display = "none";
      el.textContent = "";
      return;
    }
    el.style.display = "block";
    el.style.color = colorVar;
    el.textContent = msg;
  }

  function ensureSupportChatModal() {
    let div = document.getElementById("haronChatModal");
    if (div) return;
    div = document.createElement("div");
    div.id = "haronChatModal";
    div.className = "modal-bg";
    div.style.zIndex = "136";
    div.onclick = (e) => { if (e.target === div) closeSupportChat(); };
    div.innerHTML = `
      <div class="card" style="width:min(95vw,480px);max-height:88dvh;display:flex;flex-direction:column;padding:15px;background:var(--m-card);border:1px solid var(--m-border);border-radius:22px">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px">
          <div>
            <b id="haronChatTitle" style="font-size:16px;color:var(--m-text)">تواصل مع المطور</b>
            <div id="haronChatSub" style="font-size:11.5px;color:var(--m-muted);margin-top:2px">أرسل بلاغ خطأ، اقتراح ميزة، أو لقطة شاشة</div>
          </div>
          <button type="button" class="btn btn-sm btn-ghost" style="width:36px;height:36px;padding:0;border-radius:50%;display:inline-flex;align-items:center;justify-content:center" onclick="window.closeSupportChat()">✕</button>
        </div>
        <div id="haronChatList" style="flex:1;overflow-y:auto;background:var(--m-field);border:1px solid var(--m-border);border-radius:16px;padding:10px;margin-bottom:8px;min-height:230px"></div>
        <div id="haronChatInlineStatus" class="status" style="display:none;margin:0 0 8px;font-size:12px"></div>
        <div id="haronChatChips" style="display:flex;gap:6px;margin-bottom:8px"></div>
        <div id="haronChatPreviewBar" style="display:none;align-items:center;gap:8px;padding:6px 8px;background:var(--m-field);border:1px solid var(--m-sky);border-radius:12px;margin-bottom:8px">
          <img id="haronChatThumb" style="width:42px;height:42px;object-fit:cover;border-radius:8px">
          <span id="haronChatThumbInfo" style="flex:1;font-size:11.5px;color:var(--m-sky);font-weight:700"></span>
          <button type="button" class="btn btn-sm btn-ghost" style="color:var(--m-red);width:32px;height:32px;padding:0" onclick="window.__haronDropChatImg()">✕</button>
        </div>
        <div style="display:flex;gap:6px;align-items:center">
          <label title="إرفاق صورة" style="cursor:pointer;display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:12px;background:var(--m-field);border:1px solid var(--m-border);color:var(--m-text-sub);margin:0;flex-shrink:0">
            ${CHAT_SVG_CAM}
            <input type="file" accept="image/*" style="display:none" onchange="window.__haronPickChatImg(this)">
          </label>
          <input id="haronChatInput" type="text" placeholder="اكتب رسالتك هنا..." style="flex:1;margin:0" onkeydown="if(event.key==='Enter'){event.preventDefault();window.__haronSendChat();}">
          <button id="haronChatSendBtn" type="button" class="btn btn-sm" style="width:auto;padding:11px 16px;flex-shrink:0" onclick="window.__haronSendChat()">إرسال</button>
        </div>
      </div>`;
    document.body.appendChild(div);
  }

  let chatModeOwner = false;
  let chatTargetAgent = "";
  let chatAdminSecret = "";

  function renderChatChips() {
    const el = document.getElementById("haronChatChips");
    if (!el) return;
    if (!chatModeOwner) {
      const defs = [
        ["bug", "بلاغ خطأ", "var(--m-red)", "rgba(239,68,68,0.13)"],
        ["feature", "اقتراح ميزة", "var(--m-sky)", "rgba(56,189,248,0.13)"],
        ["chat", "استفسار", "var(--m-green)", "rgba(34,197,94,0.13)"],
      ];
      el.innerHTML = defs
        .map(([k, lbl, col, soft]) => {
          const on = chatSelectedKind === k;
          return `<button type="button" onclick="window.__haronSetChatKind('${k}')" class="btn btn-sm btn-ghost" style="flex:1;border-color:${on ? col : "var(--m-border)"};color:${on ? col : "var(--m-muted)"};background:${on ? soft : "var(--m-field)"}">${lbl}</button>`;
        })
        .join("");
    } else {
      el.innerHTML = `<button type="button" onclick="window.__haronToggleUrgent()" class="btn btn-sm btn-ghost" style="width:100%;border-color:${chatOwnerUrgent ? "var(--m-amber)" : "var(--m-border)"};color:${chatOwnerUrgent ? "var(--m-amber)" : "var(--m-muted)"};background:${chatOwnerUrgent ? "var(--m-amber-bg)" : "var(--m-field)"}">إرسال كتنبيه مهم للوكيل: ${chatOwnerUrgent ? "مفعّل ✓" : "متوقف"}</button>`;
    }
  }

  function renderChatMessages(msgs) {
    const list = document.getElementById("haronChatList");
    if (!list) return;
    if (!msgs || !msgs.length) {
      list.innerHTML = `<div style="text-align:center;color:var(--m-muted);font-size:12.5px;padding:34px 12px">لا توجد رسائل بعد — اكتب رسالتك بالأسفل وسيرد عليك المطور مباشرة.</div>`;
      return;
    }
    list.innerHTML = msgs
      .map((m) => {
        const isMine = (chatModeOwner && m.from === "owner") || (!chatModeOwner && m.from === "agent");
        const bg = m.urgent ? "var(--m-amber-bg)" : isMine ? "rgba(56,189,248,0.13)" : "var(--m-card)";
        const bd = m.urgent ? "var(--m-amber)" : isMine ? "rgba(56,189,248,0.38)" : "var(--m-border)";
        const badge = m.urgent
          ? `<div style="font-size:10.5px;font-weight:700;color:var(--m-amber);margin-bottom:3px">تنبيه مهم من المطور</div>`
          : m.from === "owner"
          ? `<div style="font-size:10.5px;font-weight:700;color:var(--m-green);margin-bottom:3px">المطور</div>`
          : m.kind === "bug"
          ? `<div style="font-size:10.5px;font-weight:700;color:var(--m-red);margin-bottom:3px">بلاغ خطأ</div>`
          : m.kind === "feature"
          ? `<div style="font-size:10.5px;font-weight:700;color:var(--m-sky);margin-bottom:3px">اقتراح ميزة</div>`
          : "";
        const imgHtml = m.imageId
          ? `<div style="margin-top:6px"><button type="button" class="btn btn-sm btn-ghost" style="border-color:var(--m-sky);color:var(--m-sky)" onclick="window.__haronLoadChatImg('${escHtml(m.imageId)}', this)">عرض الصورة المرفقة</button></div>`
          : "";
        const metaHtml = chatModeOwner && m.meta ? `<div style="font-size:10px;color:var(--m-muted);margin-top:4px">${escHtml(m.meta)}</div>` : "";
        const dt = m.at ? new Date(m.at).toLocaleString("en-GB", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }) : "";
        return `<div style="display:flex;justify-content:${isMine ? "flex-start" : "flex-end"};margin-bottom:8px">
          <div style="max-width:85%;background:${bg};border:1px solid ${bd};border-radius:14px;padding:9px 12px">
            ${badge}
            ${m.text ? `<div style="font-size:13px;color:var(--m-text);white-space:pre-wrap;word-break:break-word;line-height:1.55">${escHtml(m.text)}</div>` : ""}
            ${imgHtml}${metaHtml}
            <div dir="ltr" style="font-size:10px;color:var(--m-muted);margin-top:4px">${dt}</div>
          </div>
        </div>`;
      })
      .join("");
    list.scrollTop = list.scrollHeight;
  }

  async function fetchChatMessages(isInitial = false) {
    const list = document.getElementById("haronChatList");
    if (isInitial && list && !list.innerHTML.trim()) {
      list.innerHTML = `<div style="text-align:center;color:var(--m-muted);font-size:12.5px;padding:30px 10px">جاري تحميل المحادثة...</div>`;
    }
    try {
      let res;
      if (chatModeOwner) {
        res = await apiWorker("/admin/chat/list", "POST", { phone: chatTargetAgent, markRead: true }, chatAdminSecret);
      } else {
        const creds = await resolveSupportCreds();
        if (!creds.token && !creds.phone) {
          if (list) list.innerHTML = `<div style="text-align:center;color:var(--m-amber);font-size:12.5px;padding:24px 12px">يرجى تفعيل الاشتراك السحابي أولاً لفتح المحادثة المباشرة مع المطور.</div>`;
          return;
        }
        res = await apiWorker("/api/chat/list", "POST", { ...creds, markRead: true });
      }
      if (res && res.ok) {
        setChatInlineStatus("");
        renderChatMessages(res.messages || []);
      } else if (isInitial) {
        const errTxt = (res && res.error) || "تعذر تحميل الرسائل من السيرفر";
        setChatInlineStatus(errTxt, "var(--m-amber)");
        if (list) list.innerHTML = `<div style="text-align:center;color:var(--m-muted);font-size:12.5px;padding:26px 12px">لا توجد رسائل معروضة حالياً.</div>`;
      }
    } catch (e) {
      if (isInitial) setChatInlineStatus("تعذر الاتصال بخادم الدعم: " + (e && e.message ? e.message : ""), "var(--m-red)");
    }
  }

  window.openSupportChat = function () {
    ensureSupportChatModal();
    chatModeOwner = false;
    chatTargetAgent = "";
    setChatInlineStatus("");
    const sm = document.getElementById("settingsModal");
    if (sm) sm.style.display = "none";
    document.getElementById("haronChatTitle").textContent = "تواصل مع المطور";
    document.getElementById("haronChatSub").textContent = "أرسل بلاغ خطأ، اقتراح ميزة، أو لقطة شاشة";
    renderChatChips();
    const cm = document.getElementById("haronChatModal");
    if (cm) cm.style.display = "flex";
    if (window.HaronWebNav && typeof window.HaronWebNav.syncScrollLock === "function") window.HaronWebNav.syncScrollLock();
    fetchChatMessages(true);
    clearInterval(chatPollTimer);
    chatPollTimer = setInterval(() => fetchChatMessages(false), 6000);
  };

  window.openOwnerAgentChat = function (agentId, agentName, secret) {
    ensureSupportChatModal();
    chatModeOwner = true;
    chatTargetAgent = agentId;
    chatAdminSecret = secret;
    chatOwnerUrgent = false;
    setChatInlineStatus("");
    document.getElementById("haronChatTitle").textContent = agentName || agentId;
    document.getElementById("haronChatSub").textContent = "محادثة وإشعارات الوكيل · " + agentId;
    renderChatChips();
    const cm = document.getElementById("haronChatModal");
    if (cm) cm.style.display = "flex";
    if (window.HaronWebNav && typeof window.HaronWebNav.syncScrollLock === "function") window.HaronWebNav.syncScrollLock();
    fetchChatMessages(true);
    clearInterval(chatPollTimer);
    chatPollTimer = setInterval(() => fetchChatMessages(false), 6000);
  };

  window.closeSupportChat = function () {
    clearInterval(chatPollTimer);
    const m = document.getElementById("haronChatModal");
    if (m) m.style.display = "none";
    if (window.HaronWebNav && typeof window.HaronWebNav.syncScrollLock === "function") window.HaronWebNav.syncScrollLock();
  };

  window.__haronSetChatKind = (k) => { chatSelectedKind = k; renderChatChips(); };
  window.__haronToggleUrgent = () => { chatOwnerUrgent = !chatOwnerUrgent; renderChatChips(); };
  window.__haronDropChatImg = () => {
    chatPendingImgB64 = "";
    const bar = document.getElementById("haronChatPreviewBar");
    if (bar) bar.style.display = "none";
  };
  window.__haronPickChatImg = async (inp) => {
    const f = inp && inp.files && inp.files[0];
    if (!f) return;
    try {
      const packed = await compressImageFile(f);
      chatPendingImgB64 = packed.b64;
      document.getElementById("haronChatThumb").src = packed.dataUrl;
      document.getElementById("haronChatThumbInfo").textContent = `صورة جاهزة (${packed.kb} KB)`;
      document.getElementById("haronChatPreviewBar").style.display = "flex";
    } catch { webToast("تعذر قراءة الصورة"); }
  };
  window.__haronLoadChatImg = async (imageId, btn) => {
    btn.disabled = true;
    btn.textContent = "جاري التحميل...";
    try {
      const creds = chatModeOwner ? {} : await resolveSupportCreds();
      const res = chatModeOwner
        ? await apiWorker("/admin/chat/image", "POST", { imageId }, chatAdminSecret)
        : await apiWorker("/api/chat/image", "POST", { ...creds, imageId });
      if (res && res.ok && res.imageBase64) {
        const img = document.createElement("img");
        img.src = "data:image/jpeg;base64," + res.imageBase64;
        img.style.cssText = "width:100%;max-height:220px;object-fit:contain;border-radius:10px;cursor:pointer;";
        img.onclick = () => window.open(img.src, "_blank");
        btn.replaceWith(img);
      } else {
        btn.textContent = "الصورة منتهية الصلاحية";
      }
    } catch {
      btn.disabled = false;
      btn.textContent = "إعادة تحميل الصورة";
    }
  };
  window.__haronSendChat = async () => {
    const inp = document.getElementById("haronChatInput");
    const txt = (inp?.value || "").trim();
    if (!txt && !chatPendingImgB64) {
      setChatInlineStatus("اكتب رسالتك أو أرفق صورة أولاً.", "var(--m-amber)");
      return;
    }
    const btn = document.getElementById("haronChatSendBtn");
    if (btn) { btn.disabled = true; btn.textContent = "جاري..."; }
    setChatInlineStatus("جاري إرسال الرسالة...", "var(--m-sky)");
    try {
      let res;
      if (chatModeOwner) {
        res = await apiWorker("/admin/chat/send", "POST", {
          phone: chatTargetAgent, text: txt, urgent: chatOwnerUrgent, imageBase64: chatPendingImgB64 || undefined,
        }, chatAdminSecret);
      } else {
        const creds = await resolveSupportCreds();
        if (!creds.token && !creds.phone) {
          throw new Error("الحساب السحابي غير مفعّل — فعّل اشتراكك أولاً لإرسال الرسائل.");
        }
        const pt = (localStorage.getItem("sas4_portal_type") || "sas4").toUpperCase();
        res = await apiWorker("/api/chat/send", "POST", {
          ...creds, text: txt, kind: chatSelectedKind, meta: "Web · " + pt, imageBase64: chatPendingImgB64 || undefined,
        });
      }
      if (res && res.ok) {
        if (inp) inp.value = "";
        window.__haronDropChatImg();
        setChatInlineStatus("");
        renderChatMessages(res.messages || []);
        webToast("تم إرسال رسالتك إلى المطور ✓");
      } else {
        const err = (res && res.error) || "فشل إرسال الرسالة — تحقق من الاتصال وحاول مجدداً";
        setChatInlineStatus(err, "var(--m-red)");
        webToast(err);
      }
    } catch (e) {
      const err = (e && e.message) || "تعذر الاتصال بخادم الدعم";
      setChatInlineStatus(err, "var(--m-red)");
      webToast(err);
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = "إرسال"; }
    }
  };

  // فحص صامت لرسائل وتنبيهات المطور
  async function pollAgentChatBadge() {
    try {
      if (typeof window.haronIsLicenseAllowed === "function" && !(await window.haronIsLicenseAllowed())) return;
      const creds = await resolveSupportCreds();
      if (!creds.token && !creds.phone) return;
      const res = await apiWorker("/api/chat/poll", "POST", creds);
      if (!res || !res.ok) return;
      const badge = document.getElementById("haronChatBadge");
      if (badge) {
        badge.textContent = res.unreadForAgent > 0 ? String(res.unreadForAgent) : "";
        badge.style.display = res.unreadForAgent > 0 ? "inline-block" : "none";
      }
      if (res.unreadForAgent > 0 && res.lastOwnerMsg && res.lastOwnerMsg.urgent) {
        const seenId = localStorage.getItem("web_last_urgent_id") || "";
        if (res.lastOwnerMsg.id !== seenId) {
          localStorage.setItem("web_last_urgent_id", res.lastOwnerMsg.id);
          webToast("تنبيه مهم من المطور: " + (res.lastOwnerMsg.text || "رسالة جديدة"));
        }
      }
    } catch (_) {}
  }

  // ==================== 4. عزل ومزامنة الديون السحابية للويب ====================
  function getPortalKeyWeb() {
    const u = (document.getElementById("username")?.value || localStorage.getItem("sas4_user") || "").trim().toLowerCase();
    const l = (document.getElementById("loginUrl")?.value || localStorage.getItem("sas4_login_url") || "").trim().toLowerCase();
    const host = l.replace(/^https?:\/\//, "").split(/[/?#]/)[0];
    return (host && u) ? (host + "_" + u).replace(/[^a-z0-9._:@-]/g, "_") : "";
  }

  async function syncWebDebts() {
    if (typeof window.haronIsLicenseAllowed === "function" && !(await window.haronIsLicenseAllowed())) return;
    const portalKey = getPortalKeyWeb();
    const creds = getAgentCreds();
    if (portalKey.length < 3 || (!creds.token && !creds.phone)) return;
    const storeKey = "cloud_debts_lww_" + portalKey;
    let localMap = {};
    try { localMap = JSON.parse(localStorage.getItem(storeKey) || "{}"); } catch {}
    const res = await apiWorker("/api/debts/sync", "POST", {
      token: creds.token,
      phone: creds.phone,
      key: creds.key,
      deviceId: creds.deviceId,
      portalKey,
      entries: localMap,
    });
    if (res && res.ok && res.entries) {
      if (res.serverNow) debtClockOffsetMs = Number(res.serverNow) - Date.now();
      localStorage.setItem(storeKey, JSON.stringify(res.entries));
    }
  }
  window.HaronWebDebts = { sync: syncWebDebts, getClockOffset: () => debtClockOffsetMs };

  // ==================== 5. لوحة المالك السريعة على الويب (الساسات + المحافظ + الشات) ====================
  window.openWebOwnerPanel = async function () {
    let sec = __haronGetOwnerSec() || "";
    if (!sec) {
      sec = prompt("أدخل رمز الإدارة (Admin Secret):") || "";
      if (!sec.trim()) return;
      __haronSetOwnerSec(sec.trim());
    }
    const [listRes, payRes] = await Promise.all([
      apiWorker("/admin/list", "GET", null, sec),
      apiWorker("/admin/pay/config", "GET", null, sec),
    ]);
    if (!listRes || !listRes.ok) {
      __haronClearOwnerSec();
      webToast("⛔ رمز الإدارة غير صحيح");
      return;
    }
    const items = listRes.items || [];
    // تجميع الساسات بدون تكرار
    const sasMap = new Map();
    items.forEach((it) => {
      (it.sasPortals || []).forEach((p) => {
        const k = String(p.key || p.host || "").toLowerCase();
        if (!k) return;
        const cur = sasMap.get(k) || { host: p.host || k, company: p.company || "", count: 0 };
        if (!cur.company && p.company) cur.company = p.company;
        cur.count++;
        sasMap.set(k, cur);
      });
    });
    const uniqueSas = Array.from(sasMap.values()).sort((a, b) => b.count - a.count);

    let m = document.getElementById("haronOwnerModal");
    if (!m) {
      m = document.createElement("div");
      m.id = "haronOwnerModal";
      m.className = "modal-bg";
      m.style.zIndex = "80";
      m.onclick = (e) => { if (e.target === m) m.style.display = "none"; };
      document.body.appendChild(m);
    }
    const sasDump = uniqueSas.map((s) => (s.company ? `${s.company}: ${s.host}` : s.host)).join("\n");
    const unreadAgents = items.filter((it) => Number(it.chatUnreadOwner || 0) > 0);

    m.innerHTML = `<div class="card" style="width:min(95vw,520px);max-height:86vh;overflow-y:auto;padding:15px;background:var(--m-card);border:1px solid var(--m-border);border-radius:20px">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
        <b style="font-size:16px;color:var(--m-text)">👑 لوحة المالك السريعة</b>
        <button type="button" class="btn btn-sm btn-ghost" onclick="document.getElementById('haronOwnerModal').style.display='none'">✕</button>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px">
        <button type="button" class="btn btn-sm" style="background:#0E2030;color:#38BDF8;border:1px solid #38BDF866" onclick="window.__haronOpenWebPayOrders()">📥 طلبات الدفع (${(payRes && payRes.pendingCount) || 0})</button>
        <button type="button" class="btn btn-sm" style="background:#0B261D;color:#34D399;border:1px solid #10B98166" onclick="window.__haronOpenWebComms()">🌐 واتساب والبروكسي</button>
      </div>
      <div style="background:#0D1D2E;border:1px solid #1D4E75;border-radius:14px;padding:12px;margin-bottom:12px">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
          <b style="color:#38BDF8;font-size:13.5px">🌐 الساسات المضافة بدون تكرار (${uniqueSas.length})</b>
          ${uniqueSas.length ? `<button type="button" class="btn btn-sm" style="width:auto;padding:4px 10px" onclick="window.__haronCopy('جميع الساسات', decodeURIComponent('${encodeURIComponent(sasDump)}'))">📋 نسخ الكل</button>` : ""}
        </div>
        <div style="max-height:170px;overflow-y:auto">
          ${uniqueSas.length ? uniqueSas.map((s) => `<div onclick="window.__haronCopy('عنوان الساس','${escHtml(s.host)}')" style="cursor:pointer;display:flex;justify-content:space-between;align-items:center;padding:7px 9px;background:var(--m-card);border-radius:9px;margin-bottom:5px">
            <div><div style="font-size:11.5px;color:#34D399;font-weight:700">${escHtml(s.company || "شركة")}</div><div dir="ltr" style="font-family:monospace;font-size:13px;color:var(--m-text)">${escHtml(s.host)}</div></div>
            <span style="font-size:11px;color:#38BDF8">👥 ${s.count} · 📋</span>
          </div>`).join("") : `<div style="font-size:12px;color:var(--m-muted)">لا توجد ساسات مسجّلة بعد.</div>`}
        </div>
      </div>
      <div style="background:var(--m-card);border:1px solid var(--m-border);border-radius:14px;padding:12px;margin-bottom:12px">
        <b style="color:var(--m-text);font-size:13.5px;display:block;margin-bottom:8px">💬 رسائل الوكلاء (${unreadAgents.length} جديد)</b>
        <div style="max-height:180px;overflow-y:auto">
          ${items.slice(0, 15).map((it) => {
            const un = Number(it.chatUnreadOwner || 0);
            return `<div data-owner-chat-phone="${escHtml(it.phone)}" data-owner-chat-name="${escHtml(it.name || it.phone)}" onclick="window.openOwnerAgentChat(this.dataset.ownerChatPhone||'', this.dataset.ownerChatName||'', window.__haronGetOwnerSecGlobal?window.__haronGetOwnerSecGlobal():'')" style="cursor:pointer;display:flex;justify-content:space-between;align-items:center;padding:8px 10px;background:var(--m-card);border:1px solid ${un ? "#38BDF8" : "#1E293B"};border-radius:10px;margin-bottom:5px">
              <div><div style="font-size:13px;font-weight:700;color:var(--m-text)">${escHtml(it.name || it.phone)}</div><div style="font-size:11px;color:var(--m-muted)">${escHtml(it.chatLastText || it.phone)}</div></div>
              ${un ? `<span style="background:#EF4444;color:#fff;padding:2px 8px;border-radius:8px;font-size:11px;font-weight:700">${un} جديد</span>` : `<span style="color:var(--m-muted)">‹</span>`}
            </div>`;
          }).join("")}
        </div>
      </div>
      <div style="font-size:11.5px;color:var(--m-muted);text-align:center">معرّف تليجرام المالك: <b style="color:#34D399">${escHtml(payRes?.effectiveOwnerTgChatId || "غير مربوط")}</b> · الطلبات المعلّقة: <b>${payRes?.pendingCount || 0}</b></div>
    </div>`;
    m.style.display = "flex";
  };

  // ==================== 6. ربط الأحداث عند تحميل الصفحة ====================
  window.addEventListener("DOMContentLoaded", () => {
    // ربط doLogin لتسجيل اسم الشركة وعنوان الساس ومزامنة الديون تلقائياً
    if (typeof window.doLogin === "function") {
      const origLogin = window.doLogin;
      window.doLogin = async function (...args) {
        const url = document.getElementById("loginUrl")?.value || "";
        const comp = document.getElementById("customCompanyName")?.value || "";
        if (url) reportSasPortalWeb(url, comp);
        const out = await origLogin.apply(this, args);
        setTimeout(() => syncWebDebts(), 1500);
        return out;
      };
    }
    setTimeout(() => {
      pollAgentChatBadge();
      syncWebDebts();
      const savedUrl = localStorage.getItem("sas4_login_url") || document.getElementById("loginUrl")?.value || "";
      if (savedUrl) reportSasPortalWeb(savedUrl, localStorage.getItem("web_company_name") || "");
    }, 2200);
    setInterval(pollAgentChatBadge, 45000);
  });

  window.__haronOpenWebPayOrders = async function () {
    const sec = __haronGetOwnerSec() || "";
    if (!sec) return webToast("أدخل رمز الإدارة أولاً");
    const res = await apiWorker("/admin/pay/orders", "GET", null, sec);
    if (!res || !res.ok) return webToast("❌ تعذر جلب الطلبات");
    let m = document.getElementById("haronWebOrdersModal");
    if (!m) {
      m = document.createElement("div");
      m.id = "haronWebOrdersModal";
      m.className = "modal-bg";
      m.style.zIndex = "92";
      m.onclick = (e) => { if (e.target === m) m.style.display = "none"; };
      document.body.appendChild(m);
    }
    const orders = res.orders || [];
    const cards = orders.length ? orders.map((o) => {
      const st = o.status === "approved" ? "✅ مفعّل" : (o.status === "rejected" ? "❌ مرفوض" : (o.receiptSubmitted ? "🧾 إيصال بانتظار المراجعة" : "⏳ بانتظار التحويل"));
      return `<div class="box" style="margin-bottom:8px;border-color:#263248">
        <div style="display:flex;justify-content:space-between;font-size:13px;font-weight:700;margin-bottom:4px">
          <span style="color:#38BDF8">#${o.orderId} · ${Number(o.payableAmount || 0).toLocaleString("en-US")} د.ع</span>
          <span>${st}</span>
        </div>
        <div style="font-size:12px;color:var(--m-text-sub);line-height:1.5;margin-bottom:8px">
          الوكيل: <b>${o.name || o.phone}</b> (${o.phone})<br>
          الباقة: ${o.planLabel || ""} · ${o.maxDevices || 1} أجهزة · ${o.methodLabel || ""}
        </div>
        ${o.hasReceiptImage ? `<button type="button" class="btn btn-sm btn-ghost" style="width:100%;margin-bottom:6px;color:#38BDF8" onclick="window.__haronViewPayReceipt('${o.orderId}')">🖼 عرض صورة الإيصال</button>` : ""}
        ${o.status === "pending" ? `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
          <button type="button" class="btn btn-sm btn-green" onclick="window.__haronActPayOrder('${o.orderId}','approve')">✅ موافقة وتفعيل</button>
          <button type="button" class="btn btn-sm btn-red" onclick="window.__haronActPayOrder('${o.orderId}','reject')">❌ رفض</button>
        </div>` : ""}
      </div>`;
    }).join("") : `<div class="meta">لا توجد طلبات دفع حالياً.</div>`;
    m.innerHTML = `<div class="card" style="width:min(95vw,500px);max-height:86vh;overflow-y:auto;padding:15px;background:var(--m-card);border:1px solid var(--m-border);border-radius:18px">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
        <b style="font-size:15.5px">📥 طلبات الدفع والإيصالات</b>
        <button type="button" class="btn btn-sm btn-ghost" onclick="document.getElementById('haronWebOrdersModal').style.display='none'">✕</button>
      </div>${cards}</div>`;
    m.style.display = "flex";
  };

  window.__haronViewPayReceipt = async function (oid) {
    const sec = __haronGetOwnerSec() || "";
    const res = await apiWorker("/admin/pay/receipt-image?orderId=" + encodeURIComponent(oid), "GET", null, sec);
    if (!res || !res.ok || !res.imageBase64) return webToast("لا توجد صورة إيصال");
    const raw = String(res.imageBase64 || "").trim();
    let safeSrc = "";
    const mData = raw.match(/^data:image\/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=\s]+)$/i);
    if (mData) {
      safeSrc = "data:image/" + mData[1].toLowerCase().replace("jpg", "jpeg") + ";base64," + mData[2].replace(/\s+/g, "");
    } else if (/^[A-Za-z0-9+/=\s]+$/.test(raw)) {
      safeSrc = "data:image/jpeg;base64," + raw.replace(/\s+/g, "");
    } else {
      return webToast("صيغة صورة الإيصال غير صالحة أو غير آمنة");
    }
    const w = window.open("", "_blank");
    if (w && w.document) {
      try { w.opener = null; } catch (_) {}
      w.document.open();
      w.document.write("<!doctype html><html><head><meta charset='utf-8'><title>إيصال الدفع</title></head><body style='margin:0;background:#000;display:flex;align-items:center;justify-content:center;min-height:100vh'></body></html>");
      w.document.close();
      const img = w.document.createElement("img");
      img.src = safeSrc;
      img.alt = "إيصال الدفع";
      img.style.cssText = "max-width:100%;max-height:100vh;object-fit:contain";
      w.document.body.appendChild(img);
    }
  };

  window.__haronActPayOrder = async function (oid, action) {
    const sec = __haronGetOwnerSec() || "";
    const res = await apiWorker("/admin/pay/action", "POST", { orderId: oid, action }, sec);
    webToast((res && (res.message || res.error)) || "تم التنفيذ");
    window.__haronOpenWebPayOrders();
  };

  window.__haronOpenWebComms = async function () {
    const sec = __haronGetOwnerSec() || "";
    const res = await apiWorker("/admin/pay/config", "GET", null, sec);
    const comms = (res && res.comms) || {};
    const waPhone = prompt("رقم واتساب التفعيل (بدون +، مثال: 9647750149398):", comms.waBotPhone || "9647750149398");
    if (waPhone === null) return;
    const r = await apiWorker("/admin/comms/config", "POST", { waBotPhone: waPhone.trim(), tgProxyUrl: "" }, sec);
    webToast(r && r.ok ? "✅ تم حفظ رقم واتساب التفعيل" : "❌ تعذر الحفظ");
  };

})();
