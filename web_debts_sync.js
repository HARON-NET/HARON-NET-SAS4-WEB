// HARON NET SAS4 WEB — Exact Android Debt LWW Ledger & Cloud Sync (1:1 with Sas4Repository.kt)
(function () {
  const WORKER = "https://haron-sas4-lic.haronmardin.workers.dev";
  let debtClockOffsetMs = 0;
  let syncInFlight = false;

  function isFtthMode() {
    const t = (localStorage.getItem("sas4_portal_type") || "").toLowerCase();
    const u = (document.getElementById("loginUrl")?.value || localStorage.getItem("sas4_login_url") || "").toLowerCase();
    return t === "ftth" || u.includes("ftth.iq");
  }

  // مطابق 100% لـ Sas4Repository.currentPageCacheKey()
  function currentPageCacheKey() {
    const u = (document.getElementById("username")?.value || localStorage.getItem("sas4_user") || "").trim().toLowerCase();
    if (!u) return "";
    const ftth = isFtthMode();
    const raw = ftth
      ? (localStorage.getItem("ftth_api_base") || "https://admin.ftth.iq")
      : (document.getElementById("loginUrl")?.value || localStorage.getItem("sas4_login_url") || "");
    const host = String(raw)
      .replace(/^https?:\/\//i, "")
      .split("/")[0]
      .split("?")[0]
      .trim()
      .toLowerCase();
    const mode = ftth ? "ftth" : "sas4";
    return `${mode}_${host}_${u}`;
  }

  function debtStoreKey(pk) {
    return "cloud_debts_lww_" + (pk || currentPageCacheKey());
  }

  function readLedger(pk) {
    const k = debtStoreKey(pk);
    if (k === "cloud_debts_lww_") return {};
    try {
      const obj = JSON.parse(localStorage.getItem(k) || "{}");
      return (obj && typeof obj === "object") ? obj : {};
    } catch {
      return {};
    }
  }

  function writeLedger(map, pk) {
    const k = debtStoreKey(pk);
    if (k === "cloud_debts_lww_") return;
    try { localStorage.setItem(k, JSON.stringify(map || {})); } catch {}
  }

  function getCreds() {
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
    } catch {}
    return { token: String(token).trim(), phone: String(phone).trim(), key: String(key).trim(), deviceId: String(deviceId).trim() };
  }

  function updateDebtBannerFromSubs(subs) {
    if (!Array.isArray(subs)) return;
    let count = 0, total = 0;
    for (const s of subs) {
      const v = Number(s.loan || s.loanBalance || 0);
      if (v > 0.001) { count++; total += v; }
    }
    const cEl = document.getElementById("mDebtCount");
    const tEl = document.getElementById("mDebtTotal");
    if (cEl) cEl.textContent = String(count);
    if (tEl) tEl.textContent = Math.round(total).toLocaleString("en-US") + " IQD";
  }

  function applyLedgerToAllSubs(pk) {
    if (!Array.isArray(window.allSubs) || !window.allSubs.length) return false;
    const map = readLedger(pk);
    let changed = false;
    for (const sub of window.allSubs) {
      const uid = String(sub.id ?? sub.user_id ?? "");
      if (!uid) continue;
      const e = map[uid];
      if (e && typeof e === "object") {
        const amt = Math.max(0, Number(e.amount || 0));
        if (Math.abs(Number(sub.loan || 0) - amt) > 0.001) {
          sub.loan = amt;
          sub.loanBalance = amt;
          changed = true;
        }
      }
    }
    updateDebtBannerFromSubs(window.allSubs);
    return changed;
  }

  function recordLocalDebtState(userId, newAmount, note = "") {
    const pk = currentPageCacheKey();
    if (!pk) return;
    const safeAmt = Math.max(0, Number(newAmount || 0));
    const nowMs = Date.now() + debtClockOffsetMs;
    const map = readLedger(pk);
    const uid = String(userId);
    const prevTs = Number(map[uid]?.updatedAt || 0);
    const ts = Math.max(nowMs, prevTs + 1);
    map[uid] = { amount: safeAmt, updatedAt: ts, note: String(note || "").slice(0, 140) };
    writeLedger(map, pk);
    applyLedgerToAllSubs(pk);
    if (window.HaronAtomicCache?.saveNow) window.HaronAtomicCache.saveNow();
  }

  function resolveEffectiveDebt(userId, serverLoanBal = 0) {
    const map = readLedger();
    const e = map[String(userId)];
    if (e && typeof e === "object") return Math.max(0, Number(e.amount || 0));
    return Math.max(0, Number(serverLoanBal || 0));
  }

  async function syncDebtsWithCloud() {
    if (syncInFlight) return { ok: false, changed: false };
    if (typeof window.haronIsLicenseAllowed === "function" && !(await window.haronIsLicenseAllowed())) {
      return { ok: false, changed: false };
    }
    const portalKey = currentPageCacheKey();
    const creds = getCreds();
    if (portalKey.length < 3 || (!creds.token && !creds.phone)) return { ok: false, changed: false };

    syncInFlight = true;
    try {
      const localSnapshot = readLedger(portalKey);
      const res = await fetch(WORKER + "/api/debts/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({
          token: creds.token,
          phone: creds.phone,
          key: creds.key,
          deviceId: creds.deviceId,
          portalKey,
          entries: localSnapshot,
        }),
      });
      const resp = await res.json().catch(() => ({}));
      if (!resp || !resp.ok) return { ok: false, changed: false };

      if (Number(resp.serverNow || 0) > 0) {
        debtClockOffsetMs = Number(resp.serverNow) - Date.now();
      }

      const cloudEntries = resp.entries || {};
      const curLocal = readLedger(portalKey);
      let anyChanged = false;

      for (const [uid, cObj] of Object.entries(cloudEntries)) {
        if (!cObj || typeof cObj !== "object") continue;
        const cTs = Number(cObj.updatedAt || 0);
        const cAmt = Math.max(0, Number(cObj.amount || 0));
        const cNote = String(cObj.note || "");

        const lObj = curLocal[uid];
        const lTs = lObj ? Number(lObj.updatedAt || 0) : -1;
        const lAmt = lObj ? Number(lObj.amount || 0) : -1;

        if (!lObj || cTs > lTs || (cTs === lTs && Math.abs(cAmt - lAmt) > 0.001)) {
          curLocal[uid] = { amount: cAmt, updatedAt: cTs, note: cNote };
          anyChanged = true;
        }
      }

      if (anyChanged) writeLedger(curLocal, portalKey);

      const listChanged = applyLedgerToAllSubs(portalKey);
      if (listChanged || anyChanged) {
        if (window.HaronAtomicCache?.saveNow) window.HaronAtomicCache.saveNow();
        if (typeof window.renderList === "function") window.renderList();
      }
      return { ok: true, changed: anyChanged || listChanged };
    } catch {
      return { ok: false, changed: false };
    } finally {
      syncInFlight = false;
    }
  }

  async function adjustUserDebt(userId, deltaAmount, note = "") {
    const sub = Array.isArray(window.allSubs) ? window.allSubs.find(x => String(x.id) === String(userId)) : null;
    const cur = resolveEffectiveDebt(userId, sub ? Number(sub.loan || 0) : 0);
    const nextAmt = Math.max(0, cur + Number(deltaAmount || 0));
    recordLocalDebtState(userId, nextAmt, note);

    if (!isFtthMode() && !(typeof isEarthlinkMode === "function" && isEarthlinkMode()) && typeof window.sasReq === "function") {
      try {
        await window.sasReq("POST", deltaAmount < 0 ? "user/payLoan" : "user/loan", {
          user_id: String(userId),
          amount: Math.abs(Number(deltaAmount || 0)),
          comments: note,
        });
      } catch {}
    }
    await syncDebtsWithCloud();
    if (typeof window.renderList === "function") window.renderList();
    return nextAmt;
  }

  // تصدير المحرك وتوحيده مع web_upgrades.js و web_sas_actions.js
  window.HaronDebtEngine = {
    currentPageCacheKey,
    resolveEffectiveDebt,
    recordLocalDebtState,
    applyLedgerToAllSubs,
    syncDebtsWithCloud,
    adjustUserDebt,
    getClockOffset: () => debtClockOffsetMs,
  };
  window.HaronWebDebts = {
    sync: syncDebtsWithCloud,
    getClockOffset: () => debtClockOffsetMs,
  };


  // === محرّك إدخال الآلاف الذكي الموحّد للويب (25 -> 25,000 IQD) ===
  function normArDigits(raw) {
    return String(raw == null ? "" : raw)
      .replace(/[\u0660-\u0669]/g, (c) => String(c.charCodeAt(0) - 0x0660))
      .replace(/[\u06F0-\u06F9]/g, (c) => String(c.charCodeAt(0) - 0x06F0))
      .replace(/[\u066B\u060C]/g, ".");
  }
  function parseSmartIqd(raw) {
    const cleaned = normArDigits(raw).replace(/[,\s]/g, "").trim();
    if (!cleaned) return 0;
    const v = parseFloat(cleaned);
    if (!Number.isFinite(v) || v <= 0) return 0;
    return v >= 1000 ? Math.round(v) : Math.round(v * 1000);
  }
  function toSmartInput(iqd) {
    const n = Math.round(Number(iqd || 0));
    if (!Number.isFinite(n) || n <= 0) return "";
    if (n >= 1000 && n % 1000 === 0) return String(n / 1000);
    if (n >= 1000 && (n * 10) % 1000 === 0) return (n / 1000).toFixed(1);
    if (n >= 1000) return String(n);
    return (n / 1000).toFixed(3).replace(/0+$/, "").replace(/\.$/, "");
  }
  function resolveDefaultDebtIqd(priceNum, priceLabel) {
    const p = Number(priceNum || 0);
    if (Number.isFinite(p) && p >= 1000) return Math.round(p);
    const norm = normArDigits(priceLabel || "").replace(/,/g, "");
    const ms = norm.match(/\d+(?:\.\d+)?/g) || [];
    const big = ms.map(Number).filter((x) => Number.isFinite(x) && x >= 1000);
    if (big.length) return Math.round(Math.max(...big));
    return 35000;
  }
  function syncSmartWidget(inputId) {
    const inp = document.getElementById(inputId);
    if (!inp) return 0;
    const raw = normArDigits(inp.value).replace(/[,\s]/g, "").trim();
    const num = parseFloat(raw);
    const showZeros = !raw || (!raw.includes(".") && Number.isFinite(num) && num < 1000);
    const zEl = document.getElementById(inputId + "_zeros");
    const pEl = document.getElementById(inputId + "_prev");
    if (zEl) {
      zEl.style.display = showZeros ? "inline" : "none";
      zEl.style.opacity = raw ? "1" : "0.42";
    }
    const iqd = parseSmartIqd(raw);
    if (pEl) {
      pEl.textContent = iqd > 0
        ? ("المبلغ الفعلي: " + iqd.toLocaleString("en-US") + " IQD")
        : "اكتب الرقم بالآلاف (مثلاً 25 ← 25,000 IQD)";
      pEl.style.color = iqd > 0 ? "var(--m-amber,#FBBF24)" : "var(--m-muted,#94A3B8)";
    }
    const wrap = inp.closest("[data-smart-k-wrap]");
    if (wrap) {
      wrap.querySelectorAll("[data-smart-k]").forEach((b) => {
        const kv = b.getAttribute("data-smart-k");
        const active = raw === kv || (iqd > 0 && iqd === Number(kv) * 1000);
        b.style.borderColor = active ? "var(--m-amber,#F59E0B)" : "var(--m-border,#2A3548)";
        b.style.background = active ? "rgba(245,158,11,0.18)" : "var(--m-card,#121926)";
        b.style.color = active ? "var(--m-amber,#FBBF24)" : "var(--m-text,#E2E8F0)";
      });
    }
    return iqd;
  }
  function renderSmartWidgetHtml(inputId, presets, initialIqd, extraHint) {
    const initVal = initialIqd > 0 ? toSmartInput(initialIqd) : "";
    const chipsHtml = (presets || ["25", "35", "45", "50", "60", "75"]).map((k) =>
      `<button type="button" data-smart-k="${k}" onclick="window.HaronSmartAmount.pick('${inputId}','${k}')" style="border:1px solid var(--m-border,#2A3548);background:var(--m-card,#121926);color:var(--m-text,#E2E8F0);border-radius:10px;padding:7px 4px;font-family:inherit;font-size:12.5px;font-weight:800;cursor:pointer" dir="ltr">${k},000</button>`
    ).join("");
    return `<div data-smart-k-wrap="1" style="background:var(--m-surface,rgba(15,23,42,0.55));border:1px solid var(--m-border,#2A3548);border-radius:14px;padding:10px;margin-bottom:10px">
      ${extraHint ? `<div style="font-size:11.5px;font-weight:700;color:var(--m-amber,#FBBF24);margin-bottom:7px">${extraHint}</div>` : ""}
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:8px">${chipsHtml}</div>
      <div dir="ltr" onclick="const i=document.getElementById('${inputId}');if(i)i.focus();" style="display:flex;align-items:center;justify-content:center;gap:2px;background:var(--m-card,#0F172A);border:1.5px solid var(--m-border,#334155);border-radius:12px;padding:8px 12px;cursor:text">
        <input id="${inputId}" type="text" inputmode="decimal" dir="ltr" value="${initVal}" placeholder="35" oninput="window.HaronSmartAmount.sync('${inputId}')" style="width:74px;min-width:44px;border:none;outline:none;background:transparent;color:var(--m-text,#F8FAFC);font-size:21px;font-weight:800;text-align:right;padding:0;margin:0;box-shadow:none">
        <span id="${inputId}_zeros" style="font-size:21px;font-weight:800;color:var(--m-amber,#FBBF24);user-select:none">,000</span>
        <span style="font-size:12px;font-weight:800;color:var(--m-muted,#94A3B8);margin-left:5px;user-select:none">IQD</span>
      </div>
      <div id="${inputId}_prev" style="font-size:11.5px;font-weight:700;text-align:center;margin-top:6px;color:var(--m-muted,#94A3B8)"></div>
    </div>`;
  }
  window.HaronSmartAmount = {
    parseIqd: parseSmartIqd,
    toInput: toSmartInput,
    resolveDefaultDebtIqd,
    renderHtml: renderSmartWidgetHtml,
    sync: syncSmartWidget,
    pick: function (inputId, kVal) {
      const inp = document.getElementById(inputId);
      if (inp) { inp.value = String(kVal); syncSmartWidget(inputId); }
    },
    setIqd: function (inputId, iqd) {
      const inp = document.getElementById(inputId);
      if (inp) { inp.value = toSmartInput(iqd); syncSmartWidget(inputId); }
    }
  };

  // ربط دالة الديون في نافذة المشترك بالمحرك الموحد (مع دعم الآلاف التلقائي)
  window.__haronApplyDebt = async function (uid, sign) {
    const raw = document.getElementById("db_amt")?.value || "0";
    const amt = parseSmartIqd(raw);
    const note = (document.getElementById("db_note")?.value || "").trim();
    if (!amt || amt <= 0) {
      if (typeof window.elToast === "function") window.elToast("أدخل مبلغاً صحيحاً بالآلاف");
      return;
    }
    await adjustUserDebt(uid, sign * amt, note);
    const m = document.getElementById("haronDebtModal");
    if (m) m.style.display = "none";
    const _isOff = typeof navigator !== "undefined" && navigator.onLine === false;
    if (_isOff) {
      try { localStorage.setItem("haron_debt_offline_pending", String(Date.now())); } catch {}
    }
    if (typeof window.elToast === "function") {
      window.elToast(
        _isOff
          ? (sign > 0 ? "✓ تم حفظ الدين محلياً — سيُرفع فور عودة الإنترنت" : "✓ تم تسجيل التسديد محلياً — سيتحدث فور عودة الإنترنت")
          : (sign > 0 ? "✓ تم تسجيل الدين ومزامنته ☁️" : "✓ تم تسديد الدين ومزامنته ☁️")
      );
    }
    if (typeof window.renderDetailBody === "function") window.renderDetailBody();
  };

  window.addEventListener("DOMContentLoaded", () => {
    if (typeof window.renderList === "function") {
      const orig = window.renderList;
      window.renderList = function (...args) {
        applyLedgerToAllSubs();
        return orig.apply(this, args);
      };
    }
    if (typeof window.loadSubs === "function") {
      const origLoad = window.loadSubs;
      window.loadSubs = async function (...args) {
        const out = await origLoad.apply(this, args);
        applyLedgerToAllSubs();
        syncDebtsWithCloud();
        return out;
      };
    }
    setTimeout(() => {
      applyLedgerToAllSubs();
      syncDebtsWithCloud();
    }, 1200);
    setInterval(syncDebtsWithCloud, 45000);

    // مزامنة فورية عند عودة الإنترنت أو العودة لتبويب الـ PWA (Offline-First Reconnect)
    let _lastResumeSyncAt = 0;
    const flushReconnectSync = async (fromOnlineEvent) => {
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      const now = Date.now();
      if (!fromOnlineEvent && now - _lastResumeSyncAt < 10000) return;
      _lastResumeSyncAt = now;
      const hadPending = (() => {
        try { return Boolean(localStorage.getItem("haron_debt_offline_pending")); } catch { return false; }
      })();
      try {
        await syncDebtsWithCloud();
        if (hadPending) {
          try { localStorage.removeItem("haron_debt_offline_pending"); } catch {}
          if (typeof window.elToast === "function") {
            window.elToast("☁️ عاد الاتصال — تمت مزامنة الديون المعلّقة بنجاح");
          }
        }
      } catch {}
    };

    window.addEventListener("online", () => {
      setTimeout(() => flushReconnectSync(true), 600);
    });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") flushReconnectSync(false);
    });
  });
})();
