// HARON NET PRO WEB — Cloud-Synced Passcode & Biometric App Lock (iOS Safari/PWA, Windows, macOS)
(function () {
  const WORKER = "https://haron-sas4-lic.haronmardin.workers.dev";
  const K_STATE = "haron_applock_state_v1";
  const K_ENABLED = "haron_applock_enabled";
  const K_HIDDEN = "haron_applock_hidden_at";
  const K_BIO = "haron_applock_bio_cred_v1";
  const K_IDLE = "haron_applock_idle_ms";

  const SVG_LOCK = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2.5"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>';
  const SVG_LOCK_LG = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="3"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>';
  const SVG_FACE = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8V6a2 2 0 0 1 2-2h2"></path><path d="M16 4h2a2 2 0 0 1 2 2v2"></path><path d="M4 16v2a2 2 0 0 0 2 2h2"></path><path d="M16 20h2a2 2 0 0 0 2-2v-2"></path><circle cx="9" cy="10" r="0.8" fill="currentColor"></circle><circle cx="15" cy="10" r="0.8" fill="currentColor"></circle><path d="M9.5 15a3.5 3.5 0 0 0 5 0"></path></svg>';
  const SVG_BACK = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 4H8l-7 8 7 8h13a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z"></path><line x1="18" y1="9" x2="12" y2="15"></line><line x1="12" y1="9" x2="18" y2="15"></line></svg>';

  let _unlocked = false;
  let _overlayOpen = false;
  let _bioSupported = false;
  let _cooldownTimer = null;
  let _idleTimer = null;
  let _syncBusy = false;

  // حالة اللوحة الحالية: unlock | setup_1 | setup_2 | change_old | change_1 | change_2 | disable
  let _mode = "unlock";
  let _buf = "";
  let _tempPin = "";
  let _tempOldHash = "";
  let _setupLen = 4;

  function loadState() {
    try {
      const raw = localStorage.getItem(K_STATE);
      if (raw) {
        const obj = JSON.parse(raw);
        if (obj && typeof obj === "object") return obj;
      }
    } catch (_) {}
    return { enabled: false, salt: "", hash: "", pinLength: 4, timeoutMs: 0, updatedAt: 0, lockedUntil: 0, failCount: 0 };
  }

  function saveState(st) {
    const clean = {
      enabled: Boolean(st && st.enabled && st.hash && st.salt),
      salt: String((st && st.salt) || ""),
      hash: String((st && st.hash) || ""),
      pinLength: [4, 6].includes(Number(st && st.pinLength)) ? Number(st.pinLength) : 4,
      timeoutMs: Number((st && st.timeoutMs != null) ? st.timeoutMs : 0),
      updatedAt: Number((st && st.updatedAt) || 0),
      lockedUntil: Number((st && st.lockedUntil) || 0),
      failCount: Number((st && st.failCount) || 0),
    };
    try {
      localStorage.setItem(K_STATE, JSON.stringify(clean));
      localStorage.setItem(K_ENABLED, clean.enabled ? "1" : "0");
    } catch (_) {}
    updateQuickLockBtn();
    refreshSettingsCardUi();
    return clean;
  }

  function showToast(msg) {
    if (typeof window.elToast === "function") return window.elToast(msg);
    let el = document.getElementById("haronParityToast");
    if (!el) {
      el = document.createElement("div");
      el.id = "haronParityToast";
      el.style.cssText =
        "position:fixed;bottom:86px;left:50%;transform:translateX(-50%);z-index:99999;" +
        "background:var(--m-card,#111620);color:var(--m-text,#F1F5F9);border:1px solid var(--m-sky,#38BDF8);" +
        "padding:9px 16px;border-radius:12px;font-size:13px;font-weight:700;box-shadow:0 10px 26px rgba(0,0,0,.45);" +
        "transition:opacity .2s;max-width:92vw;text-align:center;";
      document.body.appendChild(el);
    }
    el.textContent = String(msg || "");
    el.style.opacity = "1";
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.style.opacity = "0"; }, 2600);
  }

  function randomHex(bytesLen = 16) {
    const arr = new Uint8Array(bytesLen);
    crypto.getRandomValues(arr);
    return Array.from(arr).map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  async function hashPin(pin, salt) {
    const enc = new TextEncoder();
    const baseKey = await crypto.subtle.importKey("raw", enc.encode(String(pin)), { name: "PBKDF2" }, false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits(
      { name: "PBKDF2", salt: enc.encode("haron_applock_v1:" + String(salt)), iterations: 50000, hash: "SHA-256" },
      baseKey,
      256
    );
    return Array.from(new Uint8Array(bits)).map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  function b64uEnc(buf) {
    const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    let str = "";
    for (let i = 0; i < bytes.length; i++) str += String.fromCharCode(bytes[i]);
    return btoa(str).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function b64uDec(str) {
    const pad = "=".repeat((4 - (str.length % 4)) % 4);
    const bin = atob((str + pad).replace(/-/g, "+").replace(/_/g, "/"));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function resolveAuth() {
    const ls = window.localStorage;
    let token = (ls.getItem("lic_cloud_token") || ls.getItem("cloud_token") || "").trim();
    let phone = (ls.getItem("lic_cloud_phone") || ls.getItem("cloud_phone") || "").trim();
    let key = (ls.getItem("lic_cloud_key") || ls.getItem("cloud_key") || "").trim();
    let deviceId = (ls.getItem("lic_device_id") || ls.getItem("sas4_device_id") || "").trim();
    try {
      if (window.Sas4License) {
        if (typeof window.Sas4License.getSavedCloudInfo === "function") {
          const ci = await window.Sas4License.getSavedCloudInfo();
          if (ci) {
            if (!phone && ci.phone) phone = String(ci.phone).trim();
            if (!key && ci.key) key = String(ci.key).trim();
          }
        }
        if (typeof window.Sas4License.getStatus === "function") {
          const st = await Promise.resolve(window.Sas4License.getStatus());
          if (st) {
            if (!phone && st.phone) phone = String(st.phone).trim();
            if (!deviceId && st.device) deviceId = String(st.device).trim();
          }
        }
        if (!deviceId && typeof window.Sas4License.deviceCode === "function") {
          deviceId = String(await window.Sas4License.deviceCode() || "").trim();
        }
      }
    } catch (_) {}
    return { token, phone, key, deviceId };
  }

  async function apiPost(ep, extra = {}) {
    const auth = await resolveAuth();
    if (!auth.token && !auth.phone) {
      return { ok: false, code: "NO_AUTH", error: "فعّل الاشتراك السحابي أولاً لربط الباسكود بسجلك." };
    }
    const r = await fetch(WORKER + ep, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ ...auth, ...extra }),
    });
    const data = await r.json().catch(() => ({}));
    return { status: r.status, ...data };
  }

  // ==================== ستارة الخصوصية ====================
  function setCurtain(on) {
    document.documentElement.classList.toggle("haron-lock-curtain", Boolean(on));
  }

  function clearPendingPaintLock() {
    document.documentElement.classList.remove("haron-lock-pending");
  }

  // ==================== بناء شاشة القفل وإعداد الباسكود ====================
  function ensureOverlay() {
    let ov = document.getElementById("haronWebAppLockOverlay");
    if (ov) return ov;
    ov = document.createElement("div");
    ov.id = "haronWebAppLockOverlay";
    ov.className = "haron-lock-overlay";
    ov.setAttribute("dir", "rtl");
    ov.innerHTML = `
      <div class="haron-lock-box">
        <button type="button" id="hLockCloseBtn" class="haron-lock-x" aria-label="إغلاق">✕</button>
        <div class="haron-lock-icon">${SVG_LOCK_LG}</div>
        <div id="hLockTitle" class="haron-lock-title">قفل التطبيق</div>
        <div id="hLockSub" class="haron-lock-sub">أدخل الباسكود للمتابعة</div>

        <div id="hLockLenRow" class="haron-lock-len-row" style="display:none">
          <button type="button" class="haron-lock-chip on" data-len="4">4 أرقام</button>
          <button type="button" class="haron-lock-chip" data-len="6">6 أرقام</button>
        </div>

        <div id="hLockDots" class="haron-lock-dots" dir="ltr"></div>
        <div id="hLockErr" class="haron-lock-err"></div>

        <div id="hLockPad" class="haron-lock-pad" dir="ltr">
          <button type="button" class="haron-lock-key" data-k="1">1</button>
          <button type="button" class="haron-lock-key" data-k="2">2</button>
          <button type="button" class="haron-lock-key" data-k="3">3</button>
          <button type="button" class="haron-lock-key" data-k="4">4</button>
          <button type="button" class="haron-lock-key" data-k="5">5</button>
          <button type="button" class="haron-lock-key" data-k="6">6</button>
          <button type="button" class="haron-lock-key" data-k="7">7</button>
          <button type="button" class="haron-lock-key" data-k="8">8</button>
          <button type="button" class="haron-lock-key" data-k="9">9</button>
          <button type="button" class="haron-lock-key haron-lock-fn" id="hLockBioKey" aria-label="بصمة / Face ID" style="visibility:hidden">${SVG_FACE}</button>
          <button type="button" class="haron-lock-key" data-k="0">0</button>
          <button type="button" class="haron-lock-key haron-lock-fn" id="hLockDelKey" aria-label="حذف">${SVG_BACK}</button>
        </div>

        <div id="hLockFooter" class="haron-lock-foot">
          <button type="button" id="hLockBioBtn" class="haron-lock-bio-btn" style="display:none">${SVG_FACE} <span>فتح بالبصمة / Face ID</span></button>
          <button type="button" id="hLockForgotBtn" class="haron-lock-link" style="display:none">نسيت الباسكود؟</button>
        </div>

        <div id="hLockRecoverBox" class="haron-lock-recover" style="display:none">
          <div class="haron-lock-rec-title">استعادة الدخول وتصفير الباسكود</div>
          <div class="haron-lock-rec-sub">أدخل مفتاح اشتراكك الحصري لتعطيل القفل فوراً، أو تواصل مع المالك لتصفيره من السحابة.</div>
          <input id="hLockRecKeyInp" type="text" dir="ltr" placeholder="HN-XXXX-XXXX-XXXX" autocomplete="off">
          <div class="haron-lock-rec-actions">
            <button type="button" id="hLockRecSubmitBtn" class="btn btn-sm btn-green" style="flex:1">تأكيد وتصفير القفل</button>
            <button type="button" id="hLockRecCancelBtn" class="btn btn-sm btn-ghost" style="width:auto">رجوع</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(ov);

    ov.querySelectorAll(".haron-lock-key[data-k]").forEach((btn) => {
      btn.addEventListener("click", () => pushDigit(btn.getAttribute("data-k")));
    });
    ov.querySelector("#hLockDelKey").addEventListener("click", popDigit);
    ov.querySelector("#hLockCloseBtn").addEventListener("click", () => {
      if (_mode !== "unlock") closeOverlay();
    });
    ov.querySelectorAll(".haron-lock-chip").forEach((c) => {
      c.addEventListener("click", () => {
        _setupLen = Number(c.getAttribute("data-len")) === 6 ? 6 : 4;
        _buf = "";
        ov.querySelectorAll(".haron-lock-chip").forEach((x) => x.classList.toggle("on", x === c));
        renderDots();
      });
    });
    const runBio = () => tryBiometricUnlock();
    ov.querySelector("#hLockBioKey").addEventListener("click", runBio);
    ov.querySelector("#hLockBioBtn").addEventListener("click", runBio);

    ov.querySelector("#hLockForgotBtn").addEventListener("click", () => {
      const box = ov.querySelector("#hLockRecoverBox");
      const show = box.style.display === "none";
      box.style.display = show ? "block" : "none";
      ov.querySelector("#hLockPad").style.display = show ? "none" : "grid";
      if (show) setTimeout(() => ov.querySelector("#hLockRecKeyInp")?.focus(), 80);
    });
    ov.querySelector("#hLockRecCancelBtn").addEventListener("click", () => {
      ov.querySelector("#hLockRecoverBox").style.display = "none";
      ov.querySelector("#hLockPad").style.display = "grid";
    });
    ov.querySelector("#hLockRecSubmitBtn").addEventListener("click", submitRecovery);

    return ov;
  }

  function currentTargetLen() {
    if (_mode === "setup_1" || _mode === "setup_2" || _mode === "change_1" || _mode === "change_2") return _setupLen;
    return loadState().pinLength || 4;
  }

  function setError(msg, shake = false) {
    const ov = ensureOverlay();
    const el = ov.querySelector("#hLockErr");
    el.textContent = msg || "";
    if (shake) {
      const dots = ov.querySelector("#hLockDots");
      dots.classList.remove("shake");
      void dots.offsetWidth;
      dots.classList.add("shake");
    }
  }

  function renderDots() {
    const ov = ensureOverlay();
    const dots = ov.querySelector("#hLockDots");
    const len = currentTargetLen();
    let html = "";
    for (let i = 0; i < len; i++) {
      html += `<span class="haron-lock-dot${i < _buf.length ? " filled" : ""}"></span>`;
    }
    dots.innerHTML = html;
  }

  function startCooldownUi(untilMs) {
    clearInterval(_cooldownTimer);
    const tick = () => {
      const rem = Math.ceil((untilMs - Date.now()) / 1000);
      if (rem <= 0) {
        clearInterval(_cooldownTimer);
        setError("");
        return;
      }
      setError(`محاولات خاطئة متكررة — انتظر ${rem} ثانية`);
    };
    tick();
    _cooldownTimer = setInterval(tick, 1000);
  }

  function openOverlay(mode) {
    const ov = ensureOverlay();
    const st = loadState();
    _mode = mode;
    _buf = "";
    _overlayOpen = true;
    if (mode === "setup_1" || mode === "change_1") {
      _setupLen = st.pinLength || 4;
      ov.querySelectorAll(".haron-lock-chip").forEach((c) => {
        c.classList.toggle("on", Number(c.getAttribute("data-len")) === _setupLen);
      });
    }

    const titleEl = ov.querySelector("#hLockTitle");
    const subEl = ov.querySelector("#hLockSub");
    const closeBtn = ov.querySelector("#hLockCloseBtn");
    const lenRow = ov.querySelector("#hLockLenRow");
    const forgotBtn = ov.querySelector("#hLockForgotBtn");
    const recBox = ov.querySelector("#hLockRecoverBox");
    const pad = ov.querySelector("#hLockPad");
    const bioKey = ov.querySelector("#hLockBioKey");
    const bioBtn = ov.querySelector("#hLockBioBtn");

    recBox.style.display = "none";
    pad.style.display = "grid";
    setError("");

    const isUnlock = mode === "unlock";
    closeBtn.style.display = isUnlock ? "none" : "inline-flex";
    lenRow.style.display = (mode === "setup_1" || mode === "change_1") ? "flex" : "none";
    forgotBtn.style.display = isUnlock ? "inline-block" : "none";

    const hasBio = isUnlock && _bioSupported && Boolean(localStorage.getItem(K_BIO));
    bioKey.style.visibility = hasBio ? "visible" : "hidden";
    bioBtn.style.display = hasBio ? "inline-flex" : "none";

    const copy = {
      unlock: ["HARON NET PRO مقفول", "أدخل الباسكود للوصول إلى المشتركين والرصيد"],
      setup_1: ["إنشاء باسكود جديد", "اختر 4 أو 6 أرقام — سيُحفظ مشفّراً في سجلك السحابي"],
      setup_2: ["تأكيد الباسكود", "أعد إدخال نفس الباسكود للتأكيد"],
      change_old: ["تغيير الباسكود", "أدخل الباسكود الحالي أولاً"],
      change_1: ["الباسكود الجديد", "أدخل الباسكود الجديد الذي تريد اعتماده"],
      change_2: ["تأكيد الباسكود الجديد", "أعد إدخال الباسكود الجديد للحفظ في السحابة"],
      disable: ["إيقاف قفل التطبيق", "أدخل الباسكود الحالي لتعطيل القفل عن جميع أجهزتك"],
    }[mode] || ["قفل التطبيق", "أدخل الباسكود"];

    titleEl.textContent = copy[0];
    subEl.textContent = copy[1];

    renderDots();
    ov.style.zIndex = "2147483647"; ov.style.display = "flex"; ov.classList.add("open");
    if (isUnlock) {
      _unlocked = false;
      setCurtain(true);
      clearPendingPaintLock();
      if (Number(st.lockedUntil || 0) > Date.now()) {
        startCooldownUi(Number(st.lockedUntil));
      }
    }
  }

  function closeOverlay() {
    const ov = document.getElementById("haronWebAppLockOverlay");
    if (ov) { ov.classList.remove("open"); ov.style.display = "none"; }
    _overlayOpen = false;
    _buf = "";
    _tempPin = "";
    _tempOldHash = "";
    clearInterval(_cooldownTimer);
  }

  function unlockSuccess() {
    _unlocked = true;
    closeOverlay();
    setCurtain(false);
    clearPendingPaintLock();
    resetIdleTimer();
  }

  function pushDigit(d) {
    if (!_overlayOpen) return;
    if (!/^[0-9]$/.test(String(d))) return;
    const st = loadState();
    if (_mode === "unlock" && Number(st.lockedUntil || 0) > Date.now()) {
      startCooldownUi(Number(st.lockedUntil));
      return;
    }
    const len = currentTargetLen();
    if (_buf.length >= len) return;
    _buf += String(d);
    renderDots();
    if (_buf.length === len) {
      const entered = _buf;
      setTimeout(() => handlePinComplete(entered), 70);
    }
  }

  function popDigit() {
    if (!_overlayOpen || !_buf.length) return;
    _buf = _buf.slice(0, -1);
    renderDots();
  }

  async function handlePinComplete(pin) {
    const st = loadState();

    if (_mode === "setup_1") {
      _tempPin = pin;
      openOverlay("setup_2");
      return;
    }

    if (_mode === "setup_2") {
      if (pin !== _tempPin) {
        _buf = "";
        renderDots();
        setError("الباسكود غير متطابق — أعد المحاولة", true);
        return;
      }
      setError("جاري التشفير والحفظ في السحابة...");
      try {
        const salt = randomHex(16);
        const hash = await hashPin(pin, salt);
        const res = await apiPost("/api/applock/set", {
          salt,
          hash,
          pinLength: _setupLen,
          timeoutMs: st.timeoutMs || 0,
        });
        if (!res.ok) throw new Error(res.error || "تعذر حفظ الباسكود في السحابة");
        saveState(res.lock || { enabled: true, salt, hash, pinLength: _setupLen, timeoutMs: st.timeoutMs || 0, updatedAt: Date.now() });
        unlockSuccess();
        showToast("تم تفعيل قفل الباسكود وحفظه في السحابة ✓");
      } catch (e) {
        _buf = "";
        renderDots();
        setError(e.message || "تعذر الحفظ", true);
      }
      return;
    }

    if (_mode === "change_old") {
      setError("جاري التحقق...");
      const h = await hashPin(pin, st.salt);
      if (h !== st.hash) {
        _buf = "";
        renderDots();
        setError("الباسكود الحالي غير صحيح", true);
        return;
      }
      _tempOldHash = h;
      openOverlay("change_1");
      return;
    }

    if (_mode === "change_1") {
      _tempPin = pin;
      openOverlay("change_2");
      return;
    }

    if (_mode === "change_2") {
      if (pin !== _tempPin) {
        _buf = "";
        renderDots();
        setError("الباسكود الجديد غير متطابق", true);
        return;
      }
      setError("جاري تحديث الباسكود في السحابة...");
      try {
        const salt = randomHex(16);
        const hash = await hashPin(pin, salt);
        const res = await apiPost("/api/applock/set", {
          currentHash: _tempOldHash,
          salt,
          hash,
          pinLength: _setupLen,
          timeoutMs: st.timeoutMs || 0,
        });
        if (!res.ok) throw new Error(res.error || "فشل تحديث الباسكود");
        saveState(res.lock || { enabled: true, salt, hash, pinLength: _setupLen, timeoutMs: st.timeoutMs || 0, updatedAt: Date.now() });
        unlockSuccess();
        showToast("تم تحديث الباسكود وحفظه في السحابة ✓");
      } catch (e) {
        _buf = "";
        renderDots();
        setError(e.message || "فشل التحديث", true);
      }
      return;
    }

    if (_mode === "disable") {
      setError("جاري تعطيل القفل...");
      try {
        const h = await hashPin(pin, st.salt);
        if (h !== st.hash) {
          _buf = "";
          renderDots();
          setError("الباسكود غير صحيح", true);
          return;
        }
        const res = await apiPost("/api/applock/disable", { currentHash: h });
        if (!res.ok && res.code !== "NO_AUTH") throw new Error(res.error || "تعذر إيقاف القفل");
        localStorage.removeItem(K_BIO);
        saveState({ enabled: false, salt: "", hash: "", pinLength: 4, timeoutMs: 0, updatedAt: Date.now() });
        unlockSuccess();
        showToast("تم إيقاف قفل التطبيق ✓");
      } catch (e) {
        _buf = "";
        renderDots();
        setError(e.message || "تعذر إيقاف القفل", true);
      }
      return;
    }

    // وضع الفتح (unlock)
    setError("جاري التحقق...");
    const h = await hashPin(pin, st.salt);
    if (h === st.hash) {
      saveState({ ...st, failCount: 0, lockedUntil: 0 });
      unlockSuccess();
      apiPost("/api/applock/verify", { hash: h }).catch(() => {});
      return;
    }

    // تسجيل المحاولة الخاطئة محلياً وعلى السحابة لمنع التخمين
    let nextFails = Number(st.failCount || 0) + 1;
    let nextUntil = 0;
    if (nextFails >= 12) nextUntil = Date.now() + 300000;
    else if (nextFails >= 8) nextUntil = Date.now() + 120000;
    else if (nextFails >= 5) nextUntil = Date.now() + 30000;

    try {
      const res = await apiPost("/api/applock/verify", { hash: h });
      if (res && res.ok) {
        saveState({ ...st, failCount: 0, lockedUntil: 0 });
        unlockSuccess();
        return;
      }
      if (res && res.lockedUntil) nextUntil = Number(res.lockedUntil);
      if (res && res.failCount) nextFails = Number(res.failCount);
    } catch (_) {}

    saveState({ ...st, failCount: nextFails, lockedUntil: nextUntil });
    _buf = "";
    renderDots();
    if (nextUntil > Date.now()) {
      startCooldownUi(nextUntil);
    } else {
      setError(`الباسكود غير صحيح (${nextFails}/5)`, true);
    }
  }

  async function submitRecovery() {
    const ov = ensureOverlay();
    const inp = ov.querySelector("#hLockRecKeyInp");
    const key = String(inp?.value || "").trim().toUpperCase();
    if (key.length < 8) {
      setError("أدخل مفتاح الاشتراك الكامل (مثال: HN-XXXX-XXXX-XXXX)");
      return;
    }
    setError("جاري التحقق من مفتاح الاشتراك...");
    try {
      const res = await apiPost("/api/applock/recover", { recoveryKey: key });
      if (!res.ok) throw new Error(res.error || "مفتاح الاشتراك غير مطابق");
      localStorage.removeItem(K_BIO);
      saveState({ enabled: false, salt: "", hash: "", pinLength: 4, timeoutMs: 0, updatedAt: Date.now() });
      unlockSuccess();
      showToast("تم تصفير الباسكود بنجاح — يمكنك إنشاء باسكود جديد من الإعدادات ✓");
    } catch (e) {
      setError(e.message || "تعذر الاستعادة");
    }
  }

  // ==================== بصمة / Face ID / Windows Hello (WebAuthn) ====================
  async function detectBiometric() {
    try {
      if (window.PublicKeyCredential && typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === "function") {
        _bioSupported = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
      }
    } catch (_) {
      _bioSupported = false;
    }
    refreshSettingsCardUi();
  }

  async function enableBiometricOnDevice() {
    if (!_bioSupported) return showToast("البصمة أو Face ID غير متوفرة على هذا المتصفح");
    try {
      const challenge = new Uint8Array(32);
      const userId = new Uint8Array(16);
      crypto.getRandomValues(challenge);
      crypto.getRandomValues(userId);
      const auth = await resolveAuth();
      const cred = await navigator.credentials.create({
        publicKey: {
          challenge,
          rp: { name: "HARON NET PRO", id: window.location.hostname },
          user: {
            id: userId,
            name: auth.phone || "haron-agent",
            displayName: "وكيل HARON NET PRO",
          },
          pubKeyCredParams: [
            { type: "public-key", alg: -7 },
            { type: "public-key", alg: -257 },
          ],
          authenticatorSelection: {
            authenticatorAttachment: "platform",
            userVerification: "required",
          },
          timeout: 60000,
        },
      });
      if (!cred || !cred.rawId) throw new Error("لم يكتمل تسجيل البصمة");
      localStorage.setItem(K_BIO, b64uEnc(cred.rawId));
      refreshSettingsCardUi();
      showToast("تم تفعيل الفتح بالبصمة / Face ID على هذا الجهاز ✓");
    } catch (e) {
      showToast("تم إلغاء تفعيل البصمة");
    }
  }

  async function tryBiometricUnlock() {
    const rawId = localStorage.getItem(K_BIO);
    if (!_bioSupported || !rawId) return;
    try {
      const challenge = new Uint8Array(32);
      crypto.getRandomValues(challenge);
      const assertion = await navigator.credentials.get({
        publicKey: {
          challenge,
          allowCredentials: [{ id: b64uDec(rawId), type: "public-key" }],
          userVerification: "required",
          timeout: 60000,
        },
      });
      if (assertion) {
        unlockSuccess();
      }
    } catch (_) {
      setError("استخدم الباسكود للمتابعة");
    }
  }

  // ==================== المزامنة السحابية مع سجل الوكيل ====================
  async function syncFromCloud(lockIfNewlyEnabled = false) {
    if (_syncBusy) return;
    _syncBusy = true;
    try {
      const res = await apiPost("/api/applock/status");
      if (!res || !res.ok || !res.lock) return;
      const prev = loadState();
      const cloud = res.lock;
      const merged = saveState({
        ...cloud,
        failCount: prev.failCount || 0,
        lockedUntil: Math.max(Number(prev.lockedUntil || 0), Number(cloud.lockedUntil || 0)),
      });
      if (merged.enabled) {
        if ((!_unlocked && !_overlayOpen) || (lockIfNewlyEnabled && !prev.enabled)) {
          openOverlay("unlock");
        }
      } else {
        clearPendingPaintLock();
        setCurtain(false);
        if (_overlayOpen && _mode === "unlock") closeOverlay();
      }
    } catch (_) {
    } finally {
      _syncBusy = false;
    }
  }

  async function updateTimeoutCloud(ms) {
    const st = loadState();
    saveState({ ...st, timeoutMs: ms });
    if (st.enabled) {
      const res = await apiPost("/api/applock/set", { onlyTimeout: true, timeoutMs: ms });
      if (res && res.ok && res.lock) saveState(res.lock);
    }
    showToast("تم حفظ مؤقت القفل ✓");
  }

  // ==================== مراقبة الخروج والرجوع والخمول (iPhone / Windows / Mac) ====================
  function handleLeavePage() {
    const st = loadState();
    if (!st.enabled) return;
    try { localStorage.setItem(K_HIDDEN, String(Date.now())); } catch (_) {}
    setCurtain(true);
    if (Number(st.timeoutMs || 0) === 0) {
      _unlocked = false;
    }
  }

  function handleReturnPage() {
    const st = loadState();
    if (!st.enabled) {
      setCurtain(false);
      clearPendingPaintLock();
      return;
    }
    const hiddenAt = Number(localStorage.getItem(K_HIDDEN) || "0");
    const elapsed = hiddenAt > 0 ? (Date.now() - hiddenAt) : Number.MAX_SAFE_INTEGER;
    const timeoutMs = Number(st.timeoutMs || 0);
    if (!_unlocked || timeoutMs === 0 || elapsed >= timeoutMs) {
      openOverlay("unlock");
    } else {
      setCurtain(false);
      clearPendingPaintLock();
      resetIdleTimer();
    }
  }

  function resetIdleTimer() {
    clearTimeout(_idleTimer);
    const st = loadState();
    if (!st.enabled || !_unlocked) return;
    const idleMs = Number(localStorage.getItem(K_IDLE) || "0");
    if (idleMs > 0) {
      _idleTimer = setTimeout(() => {
        if (loadState().enabled && _unlocked) openOverlay("unlock");
      }, idleMs);
    }
  }

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") handleLeavePage();
    else handleReturnPage();
  });
  window.addEventListener("pagehide", handleLeavePage);
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) handleReturnPage();
  });

  // اختصارات الكيبورد للكمبيوتر (Windows / Mac): أرقام + Backspace + Ctrl/Cmd+L للقفل الفوري
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && (e.key === "l" || e.key === "L")) {
      if (loadState().enabled && _unlocked) {
        e.preventDefault();
        openOverlay("unlock");
      }
      return;
    }
    if (!_overlayOpen) {
      resetIdleTimer();
      return;
    }
    const recBox = document.getElementById("hLockRecoverBox");
    if (recBox && recBox.style.display !== "none") return;

    if (/^[0-9]$/.test(e.key)) {
      e.preventDefault();
      pushDigit(e.key);
    } else if (e.key === "Backspace") {
      e.preventDefault();
      popDigit();
    } else if (e.key === "Escape" && _mode !== "unlock") {
      e.preventDefault();
      closeOverlay();
    }
  });
  ["pointerdown", "touchstart"].forEach((ev) => {
    window.addEventListener(ev, () => resetIdleTimer(), { passive: true });
  });

  // ==================== زر القفل اليدوي في الشريط العلوي + بطاقة الإعدادات ====================
  function updateQuickLockBtn() {
    const st = loadState();
    const btn = document.getElementById("haronQuickLockBtn");
    if (btn) btn.style.display = st.enabled ? "inline-flex" : "none";
  }

  function injectTopBarLockBtn() {
    if (document.getElementById("haronQuickLockBtn")) {
      updateQuickLockBtn();
      return;
    }
    const gearBtn = document.querySelector("#appView .bento-circle-btn");
    if (!gearBtn || !gearBtn.parentElement) return;
    const btn = document.createElement("button");
    btn.id = "haronQuickLockBtn";
    btn.type = "button";
    btn.className = "bento-circle-btn";
    btn.title = "قفل التطبيق فوراً (Ctrl+L)";
    btn.setAttribute("aria-label", "قفل التطبيق فوراً");
    btn.innerHTML = SVG_LOCK;
    btn.style.display = loadState().enabled ? "inline-flex" : "none";
    btn.addEventListener("click", () => {
      if (loadState().enabled) openOverlay("unlock");
    });
    gearBtn.parentElement.insertBefore(btn, gearBtn);
  }

  function refreshSettingsCardUi() {
    const card = document.getElementById("haronWebLockSettingsCard");
    if (!card) return;
    const st = loadState();
    const pill = card.querySelector("#hLockStatePill");
    const btnMain = card.querySelector("#hLockPrimaryToggleBtn");
    const extra = card.querySelector("#hLockSettingsExtra");
    const bioRow = card.querySelector("#hLockBioSettingRow");
    const bioBtn = card.querySelector("#hLockBioToggleBtn");

    if (pill) {
      pill.textContent = st.enabled ? (localStorage.getItem(K_BIO) ? "بصمة + باسكود" : "باسكود مفعّل") : "غير مفعّل";
      pill.className = "haron-lock-pill" + (st.enabled ? " on" : "");
    }
    if (btnMain) {
      btnMain.textContent = st.enabled ? "إيقاف قفل الباسكود" : "تفعيل قفل الباسكود";
      btnMain.className = st.enabled ? "btn btn-sm btn-ghost" : "btn btn-sm btn-green";
    }
    if (extra) extra.style.display = st.enabled ? "block" : "none";

    card.querySelectorAll(".haron-to-chip").forEach((c) => {
      c.classList.toggle("on", Number(c.getAttribute("data-ms")) === Number(st.timeoutMs || 0));
    });
    const curIdle = Number(localStorage.getItem(K_IDLE) || "0");
    card.querySelectorAll(".haron-idle-chip").forEach((c) => {
      c.classList.toggle("on", Number(c.getAttribute("data-idle")) === curIdle);
    });

    if (bioRow) bioRow.style.display = (_bioSupported && st.enabled) ? "flex" : "none";
    if (bioBtn) {
      const bioOn = Boolean(localStorage.getItem(K_BIO));
      bioBtn.textContent = bioOn ? "مفعّلة ✓ (إيقاف)" : "تفعيل البصمة / Face ID";
      bioBtn.className = bioOn ? "btn btn-sm btn-ghost" : "btn btn-sm btn-green";
    }
  }

  function injectSettingsCard() {
    if (document.getElementById("haronWebLockSettingsCard")) {
      refreshSettingsCardUi();
      return;
    }
    const btns = Array.from(document.querySelectorAll("button"));
    const subBtn = btns.find((b) => /إدارة الاشتراك/.test(b.textContent || ""));
    if (!subBtn) return;
    const hostBox = subBtn.closest(".box") || subBtn.parentElement;
    if (!hostBox || !hostBox.parentElement) return;

    const card = document.createElement("div");
    card.id = "haronWebLockSettingsCard";
    card.className = "box haron-lock-settings-card";
    card.innerHTML = `
      <div class="haron-lock-set-head">
        <div class="haron-lock-set-ico">${SVG_LOCK}</div>
        <div style="flex:1;min-width:0">
          <div style="font-size:14px;font-weight:700;color:var(--m-text)">قفل التطبيق بالباسكود</div>
          <div style="font-size:11.5px;color:var(--m-muted)">يُحفظ مشفّراً في السحابة ويحمي الآيفون والكمبيوتر</div>
        </div>
        <span id="hLockStatePill" class="haron-lock-pill">غير مفعّل</span>
      </div>

      <div style="display:flex;gap:8px;margin-top:10px">
        <button type="button" id="hLockPrimaryToggleBtn" class="btn btn-sm btn-green" style="flex:1">تفعيل قفل الباسكود</button>
      </div>

      <div id="hLockSettingsExtra" style="display:none;margin-top:12px;padding-top:12px;border-top:1px solid var(--m-divider)">
        <div style="font-size:12px;color:var(--m-muted);margin-bottom:6px">القفل عند الخروج من الصفحة والرجوع:</div>
        <div class="haron-lock-chips-row">
          <button type="button" class="haron-to-chip on" data-ms="0">فوراً</button>
          <button type="button" class="haron-to-chip" data-ms="30000">30 ثانية</button>
          <button type="button" class="haron-to-chip" data-ms="60000">دقيقة</button>
          <button type="button" class="haron-to-chip" data-ms="300000">5 دقائق</button>
        </div>

        <div style="font-size:12px;color:var(--m-muted);margin:10px 0 6px">قفل الخمول التلقائي (عند ترك اللابتوب مفتوحاً):</div>
        <div class="haron-lock-chips-row">
          <button type="button" class="haron-idle-chip on" data-idle="0">معطّل</button>
          <button type="button" class="haron-idle-chip" data-idle="180000">3 دقائق</button>
          <button type="button" class="haron-idle-chip" data-idle="300000">5 دقائق</button>
          <button type="button" class="haron-idle-chip" data-idle="600000">10 دقائق</button>
        </div>

        <div id="hLockBioSettingRow" style="display:none;align-items:center;justify-content:space-between;gap:8px;margin-top:11px;padding-top:10px;border-top:1px solid var(--m-divider)">
          <span style="font-size:12.5px;color:var(--m-text-sub)">الفتح بالبصمة / Face ID / Windows Hello</span>
          <button type="button" id="hLockBioToggleBtn" class="btn btn-sm btn-green" style="width:auto">تفعيل</button>
        </div>

        <div style="display:flex;gap:8px;margin-top:11px">
          <button type="button" id="hLockChangeBtn" class="btn btn-sm btn-ghost" style="flex:1">تغيير الباسكود</button>
          <button type="button" id="hLockNowBtn" class="btn btn-sm btn-ghost" style="flex:1;color:var(--m-sky)">قفل الآن</button>
        </div>
      </div>
    `;

    hostBox.parentElement.insertBefore(card, hostBox.nextSibling);

    card.querySelector("#hLockPrimaryToggleBtn").addEventListener("click", () => {
      if (loadState().enabled) openOverlay("disable");
      else openOverlay("setup_1");
    });
    card.querySelector("#hLockChangeBtn").addEventListener("click", () => openOverlay("change_old"));
    card.querySelector("#hLockNowBtn").addEventListener("click", () => {
      const m = card.closest(".modal-bg");
      if (m) m.style.display = "none";
      openOverlay("unlock");
    });
    card.querySelectorAll(".haron-to-chip").forEach((c) => {
      c.addEventListener("click", () => updateTimeoutCloud(Number(c.getAttribute("data-ms") || "0")));
    });
    card.querySelectorAll(".haron-idle-chip").forEach((c) => {
      c.addEventListener("click", () => {
        localStorage.setItem(K_IDLE, String(Number(c.getAttribute("data-idle") || "0")));
        refreshSettingsCardUi();
        resetIdleTimer();
        showToast("تم حفظ مؤقت قفل الخمول ✓");
      });
    });
    card.querySelector("#hLockBioToggleBtn").addEventListener("click", () => {
      if (localStorage.getItem(K_BIO)) {
        localStorage.removeItem(K_BIO);
        refreshSettingsCardUi();
        showToast("تم إيقاف البصمة على هذا الجهاز");
      } else {
        enableBiometricOnDevice();
      }
    });

    refreshSettingsCardUi();
  }


  // HARON_APPLOCK_DELEGATION_FIX
  document.addEventListener("click", (e) => {
    const t = e.target && e.target.closest ? e.target.closest("#hLockPrimaryToggleBtn, #hLockChangeBtn, #hLockNowBtn, #hLockBioToggleBtn, .haron-to-chip, .haron-idle-chip, #haronQuickLockBtn") : null;
    if (!t) return;
    e.preventDefault();
    e.stopPropagation();
    const id = t.id;
    if (id === "hLockPrimaryToggleBtn") {
      if (loadState().enabled) openOverlay("disable");
      else openOverlay("setup_1");
    } else if (id === "hLockChangeBtn") {
      openOverlay("change_old");
    } else if (id === "hLockNowBtn" || id === "haronQuickLockBtn") {
      const m = t.closest(".modal-bg");
      if (m) m.style.display = "none";
      if (loadState().enabled) openOverlay("unlock");
    } else if (id === "hLockBioToggleBtn") {
      if (localStorage.getItem(K_BIO)) {
        localStorage.removeItem(K_BIO);
        refreshSettingsCardUi();
        showToast("تم إيقاف البصمة على هذا الجهاز");
      } else {
        enableBiometricOnDevice();
      }
    } else if (t.classList.contains("haron-to-chip")) {
      updateTimeoutCloud(Number(t.getAttribute("data-ms") || "0"));
    } else if (t.classList.contains("haron-idle-chip")) {
      localStorage.setItem(K_IDLE, String(Number(t.getAttribute("data-idle") || "0")));
      refreshSettingsCardUi();
      resetIdleTimer();
      showToast("تم حفظ مؤقت قفل الخمول ✓");
    }
  }, true);

  // مراقبة فتح نافذة الإعدادات لإعادة حقن البطاقة فوراً إن أُعيد رسمها
  try {
    new MutationObserver(() => {
      if (!document.getElementById("haronWebLockSettingsCard")) injectSettingsCard();
    }).observe(document.body, { childList: true, subtree: true });
  } catch (_) {}

  window.HaronWebAppLock = {
    lockNow: () => { if (loadState().enabled) openOverlay("unlock"); },
    openSetup: () => openOverlay("setup_1"),
    sync: () => syncFromCloud(true),
  };

  function boot() {
    const st = loadState();
    detectBiometric();
    injectTopBarLockBtn();
    injectSettingsCard();
    if (st.enabled) {
      openOverlay("unlock");
    } else {
      clearPendingPaintLock();
    }
    setTimeout(() => {
      injectTopBarLockBtn();
      injectSettingsCard();
      syncFromCloud(true);
    }, 650);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
