// HARON NET PRO WEB — Full Bento Devices Engine (MikroTik + UBNT + Mimosa)
// 60/120fps VSync Canvas Topology (P2P / Star PTMP / MikroTik) + In-Place Live Updates + Hardware Renders
(function () {
  const STORE_DEVS = "sas4_web_devices_v1";
  const STORE_PORTS = "sas4_web_mt_ports_v1";
  const STORE_BRIDGE = "sas4_web_devices_bridge_v1";
  const STORE_DEMO = "sas4_web_devices_demo_v1";

  const TYPE_MT = "mikrotik";
  const TYPE_UBNT = "ubnt";
  const TYPE_MIM = "mimosa";

  let filterType = "all";
  let isTabVisible = false;
  let pollTimer = null;
  let rafId = 0;

  const liveMap = new Map();
  const expandedMap = new Map();
  const inFlight = new Set();
  const activeSlots = new Map();
  const activeCanvases = new Set();
  const imgCache = new Map();
  const imgFailed = new Set();

  // ==================== أنماط Bento الدقيقة (داكن + فاتح) ====================
  function injectStyles() {
    if (document.getElementById("haronWebDevicesCss")) return;
    const st = document.createElement("style");
    st.id = "haronWebDevicesCss";
    st.textContent = `
#bentoDevicesHost{
  --dev-bg:#070b14;--dev-tile:#111a2b;--dev-line:#23324b;--dev-tx:#ffffff;--dev-mut:#8b97a8;
  --dev-acc:#5db8f0;--dev-ok:#6ee7a0;--dev-warn:#fbbf24;--dev-bad:#f87171;--dev-on-acc:#07131f;
  font-family:"Tajawal","Cairo",system-ui,sans-serif;color:var(--dev-tx);
  padding:8px 2px calc(118px + env(safe-area-inset-bottom,0px));direction:rtl;
}
:root[data-theme="light"] #bentoDevicesHost{
  --dev-bg:#eef3f8;--dev-tile:#ffffff;--dev-line:#d3deeb;--dev-tx:#0b1320;--dev-mut:#5b6677;
  --dev-acc:#1d8fd6;--dev-ok:#119a55;--dev-warn:#b7791f;--dev-bad:#dc2626;--dev-on-acc:#07131f;
}
#bentoDevicesHost *{box-sizing:border-box}
.dev-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.dev-w2{grid-column:span 2}
.dev-group{margin-bottom:26px}
.dev-tile{background:var(--dev-tile);border:1px solid var(--dev-line);border-radius:28px;padding:16px;min-width:0}
.dev-tn{background:linear-gradient(150deg,rgba(93,184,240,.16),rgba(110,231,160,.06))}
.dev-tb{background:linear-gradient(150deg,rgba(93,184,240,.24),rgba(93,184,240,.04));border-color:rgba(93,184,240,.4)}
.dev-tg{background:linear-gradient(150deg,rgba(110,231,160,.22),rgba(110,231,160,.04));border-color:rgba(110,231,160,.4)}
.dev-ty{background:linear-gradient(150deg,rgba(251,191,36,.22),rgba(251,191,36,.04));border-color:rgba(251,191,36,.4)}
.dev-tap{cursor:pointer;user-select:none;transition:transform .12s ease}
.dev-tap:active{transform:scale(.98)}
.dev-row{display:flex;align-items:center;justify-content:space-between;gap:8px}
.dev-lbl{font-size:15px;color:var(--dev-mut);font-weight:500}
.dev-num{font-size:38px;font-weight:800;line-height:1.15;direction:ltr;text-align:right;margin-top:2px;font-variant-numeric:tabular-nums}
.dev-num small{font-size:15px;font-weight:500;color:var(--dev-mut);margin-inline-start:5px}
.dev-nm{font-size:24px;font-weight:800;direction:ltr;text-align:right;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1;min-width:0}
.dev-sub{color:var(--dev-mut);font-size:13.5px;direction:ltr;text-align:right;margin-top:6px;word-break:break-all}
.dev-pill{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:99px;font-size:14px;font-weight:700;white-space:nowrap}
.dev-dot{width:9px;height:9px;border-radius:50%;display:inline-block}
.dev-thumb{width:42px;height:42px;border-radius:12px;background:rgba(127,127,127,.14);flex:none;display:block}
.dev-thumb-sm{width:38px;height:38px;border-radius:11px;background:rgba(127,127,127,.14);flex:none;display:block}
.dev-btn{border:0;border-radius:99px;padding:10px 18px;font-weight:800;font-size:15px;background:var(--dev-acc);color:var(--dev-on-acc);cursor:pointer;font-family:inherit}
.dev-btn-c{width:44px;height:44px;padding:0;border-radius:50%;background:var(--dev-tile);border:1px solid var(--dev-line);color:var(--dev-acc);font-size:19px;cursor:pointer;flex:none;display:grid;place-items:center}
.dev-btn-menu{width:34px;height:34px;border-radius:50%;background:var(--dev-tile);border:1px solid var(--dev-line);color:var(--dev-mut);font-size:17px;cursor:pointer;flex:none;display:grid;place-items:center}
.dev-sum-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:10px 0 14px}
.dev-sum-tot{grid-row:span 2;display:flex;flex-direction:column;justify-content:space-between}
.dev-sum-tot .dev-num{font-size:66px}
.dev-tabs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:0 0 18px}
.dev-tab{padding:13px 2px;border-radius:99px;background:var(--dev-tile);border:1px solid var(--dev-line);color:var(--dev-tx);font-weight:700;font-size:15px;cursor:pointer;font-family:inherit}
.dev-tab.on{background:var(--dev-acc);color:var(--dev-on-acc);border-color:var(--dev-acc)}
.dev-gh{margin:4px 6px 12px;font-size:20px;font-weight:800;display:flex;justify-content:space-between;align-items:center}
.dev-gh small{color:var(--dev-mut);font-weight:500;font-size:15px}
.dev-bar{height:6px;background:rgba(127,127,127,.22);border-radius:9px;margin-top:10px;overflow:hidden}
.dev-bar i{display:block;height:100%;border-radius:9px;transition:width .6s cubic-bezier(.22,1,.36,1)}
.dev-hint{display:flex;justify-content:space-between;align-items:center;color:var(--dev-mut);font-size:14.5px;font-weight:500}
.dev-ar{transition:transform .25s ease;font-size:20px;display:inline-block}
.dev-open .dev-ar{transform:rotate(180deg)}
.dev-ring{width:84px;height:84px;display:block;margin:8px auto 0;direction:ltr}
.dev-ring .rv{fill:var(--dev-tx);font-size:17px;font-weight:800;font-family:inherit}
.dev-ring circle.prog{transition:stroke-dasharray .45s ease,stroke .3s ease}
.dev-mtag{display:inline-block;margin-top:10px;background:rgba(93,184,240,.16);color:var(--dev-acc);border-radius:99px;padding:5px 14px;font-size:14.5px;font-weight:700}
.dev-hscroll{overflow-x:auto;-webkit-overflow-scrolling:touch;scrollbar-width:none}
.dev-hscroll::-webkit-scrollbar{display:none}
.dev-chips{display:flex;gap:8px;margin-top:10px;width:max-content}
.dev-chip{background:rgba(127,127,127,.16);border-radius:14px;padding:8px 13px;font-size:15px;font-weight:700;direction:ltr;white-space:nowrap}
.dev-topo-canvas{width:100%;display:block;border-radius:16px}
.dev-cl{display:flex;align-items:center;gap:10px;padding:14px}
.dev-rank{width:30px;height:30px;border-radius:50%;background:rgba(93,184,240,.18);color:var(--dev-acc);font-size:15px;font-weight:800;display:grid;place-items:center;flex:none}
.dev-cn{flex:1;min-width:0}
.dev-cn .n{font-size:19px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dev-cn .s{font-size:14.5px;font-weight:500;direction:ltr;margin-top:4px;display:flex;gap:10px;justify-content:flex-end;font-variant-numeric:tabular-nums}
.dev-sig{display:flex;flex-direction:column;align-items:center;flex:none;min-width:68px}
.dev-sig b{font-size:17.5px;font-weight:800;direction:ltr;font-variant-numeric:tabular-nums}
.dev-sig small{font-size:12px;color:var(--dev-mut);direction:ltr}
.dev-bars{display:flex;gap:3px;align-items:flex-end;height:16px;margin-top:4px;direction:ltr}
.dev-bars u{width:5px;background:rgba(127,127,127,.3);border-radius:2px;display:block}
.dev-bars u:nth-child(1){height:5px}.dev-bars u:nth-child(2){height:9px}.dev-bars u:nth-child(3){height:13px}.dev-bars u:nth-child(4){height:16px}
.dev-pt.off{opacity:.5}
.dev-pt-ed{background:none;border:1px solid var(--dev-line);color:var(--dev-mut);border-radius:11px;width:34px;height:34px;font-size:15px;cursor:pointer;flex:none}
.dev-sp{display:inline-block;padding:3px 10px;border-radius:10px;font-size:13.5px;font-weight:700;direction:ltr}
.dev-sp.g{background:rgba(110,231,160,.2);color:var(--dev-ok)}
.dev-sp.y{background:rgba(251,191,36,.2);color:var(--dev-warn)}
.dev-sp.n0{background:rgba(127,127,127,.2);color:var(--dev-mut)}
.dev-rates{font-size:14.5px;font-weight:700;direction:ltr;margin-top:8px;display:flex;flex-direction:column;gap:2px;text-align:right;font-variant-numeric:tabular-nums}
.dev-modal-bg{position:fixed;inset:0;background:rgba(4,8,16,.72);backdrop-filter:blur(6px);z-index:120;display:flex;align-items:center;justify-content:center;padding:16px;direction:rtl}
.dev-modal{width:100%;max-width:420px;max-height:90vh;overflow-y:auto;background:var(--dev-tile,#111a2b);color:var(--dev-tx,#fff);border:1px solid var(--dev-line,#23324b);border-radius:26px;padding:18px;font-family:"Tajawal","Cairo",system-ui,sans-serif}
.dev-modal input{width:100%;background:var(--dev-bg,#070b14);color:var(--dev-tx,#fff);border:1px solid var(--dev-line,#23324b);border-radius:14px;padding:11px 12px;font-size:16px;margin-bottom:10px;font-family:inherit}
.dev-modal input:focus{outline:none;border-color:var(--dev-acc,#5db8f0)}
.dev-type-row{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:12px}
.dev-type-btn{padding:10px 4px;border-radius:14px;border:1px solid var(--dev-line,#23324b);background:var(--dev-bg,#070b14);color:var(--dev-tx,#fff);font-weight:700;font-size:14px;cursor:pointer;font-family:inherit}
.dev-type-btn.on{background:var(--dev-acc,#5db8f0);color:#07131f;border-color:var(--dev-acc,#5db8f0)}
.dev-banner{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;padding:10px 14px;border-radius:20px;border:1px solid rgba(93,184,240,.35);background:rgba(93,184,240,.1);font-size:13.5px}
`;
    document.head.appendChild(st);
  }

  // ==================== أدوات مساعدة والتخزين ====================
  function isLightTheme() {
    return (document.documentElement.getAttribute("data-theme") || "dark") === "light";
  }
  function getPalette() {
    return isLightTheme()
      ? { isDark: false, bg: "#eef3f8", tile: "#ffffff", line: "#d3deeb", tx: "#0b1320", mut: "#5b6677", acc: "#1d8fd6", ok: "#119a55", warn: "#b7791f", bad: "#dc2626" }
      : { isDark: true, bg: "#070b14", tile: "#111a2b", line: "#23324b", tx: "#ffffff", mut: "#8b97a8", acc: "#5db8f0", ok: "#6ee7a0", warn: "#fbbf24", bad: "#f87171" };
  }

  function esc(s) { return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function fmt1(v) { return Number(v || 0).toFixed(1); }
  function cut(s, n = 11) { s = String(s || ""); return s.length > n ? s.slice(0, n - 1) + "…" : s; }
  function sigCol(v) { return v >= -65 ? "var(--dev-ok)" : v >= -75 ? "var(--dev-warn)" : "var(--dev-bad)"; }
  function sigColHex(v, p) { return v >= -65 ? p.ok : v >= -75 ? p.warn : p.bad; }
  function sigLvl(v) { return v >= -55 ? 4 : v >= -65 ? 3 : v >= -72 ? 2 : 1; }
  function pctCol(v) { return v < 60 ? "var(--dev-ok)" : v < 85 ? "var(--dev-warn)" : "var(--dev-bad)"; }
  function tempCol(t) { return t < 55 ? "var(--dev-ok)" : t < 70 ? "var(--dev-warn)" : "var(--dev-bad)"; }

  function loadDevices() {
    try { const a = JSON.parse(localStorage.getItem(STORE_DEVS) || "[]"); return Array.isArray(a) ? a : []; } catch (_) { return []; }
  }
  function saveDevices(list) {
    try { localStorage.setItem(STORE_DEVS, JSON.stringify(list)); } catch (_) {}
  }
  function getPortNames() {
    try { return JSON.parse(localStorage.getItem(STORE_PORTS) || "{}") || {}; } catch (_) { return {}; }
  }
  function getCustomPortName(devId, portId) {
    const m = getPortNames();
    return (m[`${devId}_${portId}`] || "").trim() || portId;
  }
  function saveCustomPortName(devId, portId, name) {
    const m = getPortNames();
    m[`${devId}_${portId}`] = String(name || "").trim() || portId;
    try { localStorage.setItem(STORE_PORTS, JSON.stringify(m)); } catch (_) {}
  }
  function getBridgeUrl() {
    try { return (localStorage.getItem(STORE_BRIDGE) || "").trim().replace(/\/+$/, ""); } catch (_) { return ""; }
  }
  function setBridgeUrl(u) {
    try { localStorage.setItem(STORE_BRIDGE, String(u || "").trim().replace(/\/+$/, "")); } catch (_) {}
  }
  function isDemoMode() {
    try { return localStorage.getItem(STORE_DEMO) === "1"; } catch (_) { return false; }
  }
  function setDemoMode(on) {
    try { localStorage.setItem(STORE_DEMO, on ? "1" : "0"); } catch (_) {}
  }

  // ==================== رسّام صور العتاد الأصلية (PNG محلي + رسوم واقعية لكل موديل) ====================
  function normalizeDeviceKey(model, type) {
    const m = String(model || "").toLowerCase();
    if (m.includes("c5x")) return "mimosa_c5x";
    if (m.includes("c5c") || (m.includes("c5") && type === TYPE_MIM)) return "mimosa_c5c";
    if (m.includes("b5c") || m.includes("b5x") || m.includes("b11") || m.includes("b24")) return "mimosa_b5c";
    if (m.includes("a5")) return "mimosa_a5";
    if (m.includes("rocket") && m.includes("ac")) return "ubnt_rocket_5ac";
    if (m.includes("rocket")) return "ubnt_rocket_m5";
    if (m.includes("litebeam") || m.includes("lbe")) return "ubnt_litebeam";
    if (m.includes("powerbeam") || m.includes("pbe")) return "ubnt_powerbeam";
    if (m.includes("nanobeam") || m.includes("nbe")) return "ubnt_nanobeam";
    if (m.includes("nanostation") || m.includes("loco") || m.includes("ns5") || m.includes("nsm")) return "ubnt_nanostation";
    if (m.includes("airfiber") || m.includes("af-")) return "ubnt_dish";
    if (m.includes("rb3011") || m.includes("rb4011") || m.includes("rb5009") || m.includes("ccr") || m.includes("crs") || type === TYPE_MT) return "mikrotik_rack";
    if (type === TYPE_MIM) return "mimosa_c5c";
    return "ubnt_rocket_5ac";
  }

  function tryGetPng(key) {
    if (imgCache.has(key)) return imgCache.get(key);
    if (imgFailed.has(key)) return null;
    const im = new Image();
    im.onload = () => { imgCache.set(key, im); };
    im.onerror = () => { imgFailed.add(key); };
    im.src = `./device_imgs/${key}.png`;
    imgFailed.add(key);
    return null;
  }

  function rrect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawHardware(ctx, cx, cy, sz, model, type, pal) {
    const key = normalizeDeviceKey(model, type);
    const png = tryGetPng(key);
    if (png && png.complete && png.naturalWidth > 0) {
      const sc = Math.min(sz / png.naturalWidth, sz / png.naturalHeight);
      const dw = png.naturalWidth * sc, dh = png.naturalHeight * sc;
      ctx.drawImage(png, cx - dw / 2, cy - dh / 2, dw, dh);
      return;
    }

    ctx.save();
    if (key === "mikrotik_rack") {
      const w = sz * 1.18, h = sz * 0.44, l = cx - w / 2, t = cy - h / 2;
      const g = ctx.createLinearGradient(l, t, l, t + h);
      g.addColorStop(0, "#2a364b"); g.addColorStop(1, "#141b29");
      rrect(ctx, l, t, w, h, sz * 0.08); ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = "#64748b"; ctx.lineWidth = sz * 0.025; ctx.stroke();
      const lcdW = w * 0.18, lcdH = h * 0.56;
      rrect(ctx, l + w - lcdW - w * 0.06, cy - lcdH / 2, lcdW, lcdH, sz * 0.03);
      ctx.fillStyle = "#38bdf8"; ctx.fill();
      const pw = w * 0.052, ph = h * 0.36, sx = l + w * 0.07;
      for (let i = 0; i < 8; i++) {
        const px = sx + i * (pw + w * 0.022) + (i >= 4 ? w * 0.03 : 0);
        rrect(ctx, px, cy - ph * 0.25, pw, ph, sz * 0.015);
        ctx.fillStyle = "#0a0f1a"; ctx.fill();
        ctx.beginPath(); ctx.arc(px + pw / 2, cy - ph * 0.52, sz * 0.022, 0, Math.PI * 2);
        ctx.fillStyle = i < 5 ? pal.ok : "#475569"; ctx.fill();
      }
    } else if (key === "mimosa_c5c" || key === "mimosa_b5c" || key === "mimosa_c5x") {
      const isB5c = key === "mimosa_b5c";
      const bw = sz * (isB5c ? 0.56 : 0.48), bh = sz * 0.74, l = cx - bw / 2, t = cy - bh / 2 + sz * 0.07;
      const cw = bw * 0.14, ch = sz * 0.15;
      const xs = isB5c ? [cx - bw * 0.28, cx, cx + bw * 0.28] : [cx - bw * 0.22, cx + bw * 0.22];
      ctx.fillStyle = "#cbd5e1";
      xs.forEach((x) => { rrect(ctx, x - cw / 2, t - ch + sz * 0.02, cw, ch, sz * 0.02); ctx.fill(); });
      const g = ctx.createLinearGradient(l, t, l + bw, t + bh);
      g.addColorStop(0, "#f8fafc"); g.addColorStop(1, "#cbd5e1");
      rrect(ctx, l, t, bw, bh, sz * 0.12); ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = sz * 0.025; ctx.stroke();
      rrect(ctx, l + bw * 0.16, t + bh * 0.18, bw * 0.68, bh * 0.12, sz * 0.04); ctx.fillStyle = "#334155"; ctx.fill();
      rrect(ctx, cx - bw * 0.26, t + bh * 0.46, bw * 0.52, bh * 0.10, sz * 0.04); ctx.fillStyle = pal.ok; ctx.fill();
      rrect(ctx, cx - bw * 0.16, t + bh - sz * 0.04, bw * 0.32, sz * 0.10, sz * 0.02); ctx.fillStyle = "#64748b"; ctx.fill();
    } else if (key === "mimosa_a5") {
      const bw = sz * 0.42, bh = sz * 0.84, l = cx - bw / 2, t = cy - bh / 2;
      const g = ctx.createLinearGradient(l, t, l + bw, t);
      g.addColorStop(0, "#e2e8f0"); g.addColorStop(1, "#ffffff");
      rrect(ctx, l, t, bw, bh, bw * 0.42); ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = sz * 0.025; ctx.stroke();
      rrect(ctx, l + bw * 0.10, t + bh * 0.22, bw * 0.80, bh * 0.06, sz * 0.03); ctx.fillStyle = pal.ok; ctx.fill();
    } else if (key === "ubnt_litebeam" || key === "ubnt_powerbeam" || key === "ubnt_nanobeam" || key === "ubnt_dish") {
      const r = sz * 0.40;
      const g = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
      g.addColorStop(0, "#ffffff"); g.addColorStop(1, "#cbd5e1");
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = sz * 0.03; ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, r * 0.64, 0, Math.PI * 2); ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = sz * 0.02; ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, r * 0.26, 0, Math.PI * 2); ctx.fillStyle = "#334155"; ctx.fill();
      ctx.beginPath(); ctx.arc(cx, cy, r * 0.13, 0, Math.PI * 2); ctx.fillStyle = pal.acc; ctx.fill();
    } else if (key === "ubnt_nanostation") {
      const w = sz * 0.44, h = sz * 0.80, l = cx - w / 2, t = cy - h / 2;
      const g = ctx.createLinearGradient(l, t, l + w, t + h);
      g.addColorStop(0, "#ffffff"); g.addColorStop(1, "#cbd5e1");
      rrect(ctx, l, t, w, h, sz * 0.10); ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = sz * 0.024; ctx.stroke();
      rrect(ctx, cx - w * 0.22, t + h * 0.18, w * 0.44, h * 0.08, sz * 0.03); ctx.fillStyle = pal.acc; ctx.fill();
    } else {
      const sw = sz * 0.24, sh = sz * 0.90;
      const g1 = ctx.createLinearGradient(cx - sw / 2, cy, cx + sw / 2, cy);
      g1.addColorStop(0, "#cbd5e1"); g1.addColorStop(1, "#f8fafc");
      rrect(ctx, cx - sw / 2, cy - sh / 2, sw, sh, sz * 0.06); ctx.fillStyle = g1; ctx.fill();
      const rw = sz * 0.44, rh = sz * 0.56, rl = cx - rw / 2, rt = cy - rh / 2 + sz * 0.04;
      const g2 = ctx.createLinearGradient(rl, rt, rl + rw, rt + rh);
      g2.addColorStop(0, "#ffffff"); g2.addColorStop(1, "#cbd5e1");
      rrect(ctx, rl, rt, rw, rh, sz * 0.09); ctx.fillStyle = g2; ctx.fill();
      ctx.strokeStyle = "#64748b"; ctx.lineWidth = sz * 0.022; ctx.stroke();
      for (let i = 0; i < 4; i++) {
        ctx.beginPath(); ctx.arc(cx - rw * 0.24 + i * rw * 0.16, rt + rh * 0.68, sz * 0.028, 0, Math.PI * 2);
        ctx.fillStyle = i < 3 ? pal.acc : pal.ok; ctx.fill();
      }
      rrect(ctx, cx - rw * 0.26, rt + rh * 0.22, rw * 0.52, rh * 0.12, sz * 0.03); ctx.fillStyle = "#1e293b"; ctx.fill();
    }
    ctx.restore();
  }

  function renderThumbCanvas(canvas, model, type) {
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth || 42, h = canvas.clientHeight || 42;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    drawHardware(ctx, w / 2, h / 2, w * 0.80, model, type, getPalette());
  }

  // ==================== حلقة VSync 60/120fps موحدة لكل رسوم الطوبولوجيا ====================
  function ensureRafLoop() {
    if (rafId || !isTabVisible || activeCanvases.size === 0) return;
    const tick = (now) => {
      if (!isTabVisible || activeCanvases.size === 0) { rafId = 0; return; }
      for (const ctrl of Array.from(activeCanvases)) {
        if (!ctrl.canvas.isConnected) { activeCanvases.delete(ctrl); continue; }
        ctrl.draw(now);
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
  }

  function createWirelessTopoController(canvas, devName, devModel, devType, capMbps, clients) {
    const smoothW = new Map();
    const lerpW = (k, target) => {
      const cur = smoothW.has(k) ? smoothW.get(k) : target;
      const nx = cur + (target - cur) * 0.14;
      smoothW.set(k, nx);
      return nx;
    };

    const ctrl = {
      canvas, devName, devModel, devType, capMbps, clients,
      update(newModel, newCap, newClients) {
        ctrl.devModel = newModel; ctrl.capMbps = newCap; ctrl.clients = newClients;
      },
      draw(now) {
        const list = ctrl.clients || [];
        if (!list.length) return;
        const pal = getPalette();
        const dpr = window.devicePixelRatio || 1;
        const vW = list.length > 4 ? Math.max(360, list.length * 92 + 16) : 360;
        const hostW = canvas.parentElement ? canvas.parentElement.clientWidth : 360;
        const cssW = list.length > 4 ? Math.round((vW / 360) * Math.max(320, hostW)) : Math.max(280, hostW);
        const cssH = Math.round((204 / vW) * cssW);
        if (canvas.style.width !== cssW + "px") canvas.style.width = cssW + "px";
        if (canvas.style.height !== cssH + "px") canvas.style.height = cssH + "px";
        const pw = Math.round(cssW * dpr), ph = Math.round(cssH * dpr);
        if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }

        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, cssW, cssH);

        const s = cssH / 204;
        const cap = Math.max(10, Number(ctrl.capMbps || 150));
        const shortDev = cut(String(ctrl.devName || "").replace(/MIMOSA\s*/i, ""));
        const tCycle = (now % 1000) / 1000;
        const dashOff = -tCycle * 12 * s;

        ctx.textAlign = "center";
        ctx.textBaseline = "alphabetic";
        ctx.lineCap = "round";

        if (list.length === 1) {
          const c = list[0];
          const w1 = lerpW("dl", 2 + Math.min(1, (c.dlMbps / cap) * 8) * 5.5) * s;
          const w2 = lerpW("ul", 2 + Math.min(1, (c.ulMbps / cap) * 8) * 5.5) * s;

          // خط التنزيل الأزرق
          ctx.save();
          ctx.strokeStyle = pal.acc; ctx.globalAlpha = 0.22; ctx.lineWidth = w1 + 4.5 * s;
          ctx.beginPath(); ctx.moveTo(116 * s, 82 * s); ctx.lineTo(244 * s, 82 * s); ctx.stroke();
          ctx.globalAlpha = 1; ctx.lineWidth = w1; ctx.setLineDash([6 * s, 6 * s]); ctx.lineDashOffset = dashOff;
          ctx.beginPath(); ctx.moveTo(116 * s, 82 * s); ctx.lineTo(244 * s, 82 * s); ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = pal.acc;
          ctx.beginPath(); ctx.arc((116 + 128 * tCycle) * s, 82 * s, Math.max(3.2 * s, w1 * 0.72), 0, Math.PI * 2); ctx.fill();

          // خط الرفع الأخضر (اتجاه معاكس)
          ctx.strokeStyle = pal.ok; ctx.globalAlpha = 0.22; ctx.lineWidth = w2 + 4.5 * s;
          ctx.beginPath(); ctx.moveTo(244 * s, 120 * s); ctx.lineTo(116 * s, 120 * s); ctx.stroke();
          ctx.globalAlpha = 1; ctx.lineWidth = w2; ctx.setLineDash([6 * s, 6 * s]); ctx.lineDashOffset = dashOff;
          ctx.beginPath(); ctx.moveTo(244 * s, 120 * s); ctx.lineTo(116 * s, 120 * s); ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = pal.ok;
          ctx.beginPath(); ctx.arc((244 - 128 * tCycle) * s, 120 * s, Math.max(3.2 * s, w2 * 0.72), 0, Math.PI * 2); ctx.fill();
          ctx.restore();

          ctx.font = `700 ${11.8 * s}px Tajawal,sans-serif`;
          ctx.fillStyle = pal.acc; ctx.fillText(`⬇ ${fmt1(c.dlMbps)} Mbps`, 180 * s, 66 * s);
          ctx.fillStyle = pal.ok; ctx.fillText(`⬆ ${fmt1(c.ulMbps)} Mbps`, 180 * s, 144 * s);
          ctx.font = `500 ${9.8 * s}px Tajawal,sans-serif`;
          ctx.fillStyle = pal.mut; ctx.fillText(`SNR ${c.snr} dB`, 180 * s, 104 * s);

          // بطاقة الرئيسي
          rrect(ctx, 6 * s, 26 * s, 108 * s, 150 * s, 20 * s);
          ctx.fillStyle = pal.tile; ctx.fill(); ctx.strokeStyle = pal.ok; ctx.lineWidth = 1.35 * s; ctx.stroke();
          drawHardware(ctx, 60 * s, 64 * s, 46 * s, ctrl.devModel, ctrl.devType, pal);
          ctx.font = `700 ${11.8 * s}px Tajawal,sans-serif`; ctx.fillStyle = pal.tx; ctx.fillText(shortDev, 60 * s, 108 * s);
          ctx.font = `500 ${9.8 * s}px Tajawal,sans-serif`; ctx.fillStyle = pal.mut; ctx.fillText("الرئيسي", 60 * s, 124 * s);
          ctx.font = `700 ${11.8 * s}px Tajawal,sans-serif`; ctx.fillStyle = sigColHex(c.signal, pal); ctx.fillText(`${c.signal} dBm`, 60 * s, 152 * s);

          // بطاقة البعيد
          rrect(ctx, 246 * s, 26 * s, 108 * s, 150 * s, 20 * s);
          ctx.fillStyle = pal.tile; ctx.fill(); ctx.strokeStyle = pal.ok; ctx.lineWidth = 1.35 * s; ctx.stroke();
          drawHardware(ctx, 300 * s, 64 * s, 46 * s, c.remoteModel || ctrl.devModel, ctrl.devType, pal);
          ctx.font = `700 ${11.8 * s}px Tajawal,sans-serif`; ctx.fillStyle = pal.tx; ctx.fillText(cut(String(c.name || "").split(" · ")[0]), 300 * s, 108 * s);
          ctx.font = `500 ${9.8 * s}px Tajawal,sans-serif`; ctx.fillStyle = pal.mut; ctx.fillText("الجهاز البعيد", 300 * s, 124 * s);
          ctx.font = `700 ${11.8 * s}px Tajawal,sans-serif`; ctx.fillStyle = sigColHex(c.remoteSignal, pal); ctx.fillText(`${c.remoteSignal} dBm`, 300 * s, 152 * s);
        } else {
          // الوضع النجمي PTMP
          const n = list.length;
          const centerX = vW / 2;
          const nodeW = n <= 4 ? Math.min(108, Math.floor(340 / n) - 6) : 84;
          const gap = 6;
          const totalW = n * (nodeW + gap) - gap;
          const startX = (vW - totalW) / 2;

          list.forEach((c, idx) => {
            const x = startX + idx * (nodeW + gap);
            const cx = x + nodeW / 2;
            const cc = sigColHex(c.signal, pal);
            const wd = lerpW("s_" + idx, 1.6 + Math.min(1, ((c.dlMbps + c.ulMbps) / cap) * 8) * 4.6) * s;

            ctx.save();
            ctx.beginPath();
            ctx.moveTo(centerX * s, 64 * s);
            ctx.bezierCurveTo(centerX * s, 96 * s, cx * s, 90 * s, cx * s, 118 * s);
            ctx.strokeStyle = cc; ctx.globalAlpha = 0.20; ctx.lineWidth = wd + 3.5 * s; ctx.stroke();
            ctx.globalAlpha = 1; ctx.lineWidth = wd; ctx.setLineDash([6 * s, 6 * s]); ctx.lineDashOffset = dashOff; ctx.stroke();
            ctx.restore();

            rrect(ctx, x * s, 118 * s, nodeW * s, 80 * s, 14 * s);
            ctx.fillStyle = pal.tile; ctx.fill(); ctx.strokeStyle = pal.ok; ctx.lineWidth = 1.3 * s; ctx.stroke();
            drawHardware(ctx, cx * s, 137 * s, 26 * s, c.remoteModel || "LiteBeam", ctrl.devType, pal);
            const maxC = nodeW < 85 ? 8 : 11;
            ctx.font = `700 ${11 * s}px Tajawal,sans-serif`; ctx.fillStyle = pal.tx; ctx.fillText(cut(c.name, maxC), cx * s, 162 * s);
            ctx.fillStyle = cc; ctx.fillText(`${c.signal} dBm`, cx * s, 176 * s);
            ctx.font = `500 ${9.4 * s}px Tajawal,sans-serif`; ctx.fillStyle = pal.mut; ctx.fillText(`⬇${fmt1(c.dlMbps)} ⬆${fmt1(c.ulMbps)}`, cx * s, 190 * s);
          });

          // بطاقة الـ AP في الأعلى
          rrect(ctx, (centerX - 64) * s, 4 * s, 128 * s, 60 * s, 16 * s);
          ctx.fillStyle = pal.tile; ctx.fill(); ctx.strokeStyle = pal.ok; ctx.lineWidth = 1.35 * s; ctx.stroke();
          drawHardware(ctx, (centerX - 42) * s, 34 * s, 34 * s, ctrl.devModel, ctrl.devType, pal);
          ctx.font = `700 ${11.5 * s}px Tajawal,sans-serif`; ctx.fillStyle = pal.tx; ctx.fillText(cut(shortDev, 10), (centerX + 14) * s, 30 * s);
          ctx.font = `500 ${9.8 * s}px Tajawal,sans-serif`; ctx.fillStyle = pal.mut; ctx.fillText(`AP · ${n} روابط`, (centerX + 14) * s, 48 * s);
        }
      }
    };
    activeCanvases.add(ctrl);
    ensureRafLoop();
    return ctrl;
  }

  function createMikroTikTopoController(canvas, routerName, boardName, ports) {
    const smoothW = new Map();
    const lerpW = (k, target) => {
      const cur = smoothW.has(k) ? smoothW.get(k) : target;
      const nx = cur + (target - cur) * 0.14;
      smoothW.set(k, nx);
      return nx;
    };

    const ctrl = {
      canvas, routerName, boardName, ports,
      update(newBoard, newPorts) { ctrl.boardName = newBoard; ctrl.ports = newPorts; },
      draw(now) {
        const list = ctrl.ports || [];
        if (!list.length) return;
        const pal = getPalette();
        const dpr = window.devicePixelRatio || 1;
        const hostW = canvas.parentElement ? canvas.parentElement.clientWidth : 340;
        const cssW = Math.max(280, hostW);
        const half = Math.ceil(list.length / 2);
        const cssH = Math.max(240, 16 + half * 52);
        if (canvas.style.width !== cssW + "px") canvas.style.width = cssW + "px";
        if (canvas.style.height !== cssH + "px") canvas.style.height = cssH + "px";
        const pw = Math.round(cssW * dpr), ph = Math.round(cssH * dpr);
        if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }

        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, cssW, cssH);

        const nodeW = cssW * 0.28, nodeH = 38;
        const rtW = cssW * 0.27, rtH = 122;
        const rtLeft = (cssW - rtW) / 2, rtTop = (cssH - rtH) / 2;
        const tCycle = (now % 1000) / 1000;
        const dashOff = -tCycle * 12;

        list.forEach((p, idx) => {
          const isLeft = idx < half;
          const k = isLeft ? idx : idx - half;
          const cntCol = isLeft ? half : Math.max(1, list.length - half);
          const step = (cssH - 16) / Math.max(1, cntCol);
          const y = 8 + k * step + (step - nodeH) / 2;
          const x = isLeft ? 4 : cssW - nodeW - 4;
          const ex = isLeft ? rtLeft : rtLeft + rtW;
          const px = isLeft ? x + nodeW : x;
          const py = y + nodeH / 2;
          const ry = cssH / 2 + (k - (cntCol - 1) / 2) * 14;
          const col = !p.running ? pal.line : p.speedMbps >= 1000 ? pal.ok : pal.warn;

          ctx.save();
          ctx.beginPath();
          ctx.moveTo(ex, ry);
          const cx = (ex + px) / 2;
          ctx.bezierCurveTo(cx, ry, cx, py, px, py);
          ctx.strokeStyle = col;
          ctx.lineCap = "round";
          if (p.running) {
            const load = Math.min(1, ((p.rxMbps + p.txMbps) / Math.max(100, p.speedMbps)) * 4);
            const wd = lerpW(p.id, 1.6 + load * 4.5);
            ctx.globalAlpha = 0.20; ctx.lineWidth = wd + 3; ctx.stroke();
            ctx.globalAlpha = 1; ctx.lineWidth = wd; ctx.setLineDash([6, 6]); ctx.lineDashOffset = dashOff; ctx.stroke();
          } else {
            ctx.lineWidth = 1; ctx.setLineDash([2, 4]); ctx.stroke();
          }
          ctx.restore();

          rrect(ctx, x, y, nodeW, nodeH, 10);
          ctx.fillStyle = pal.tile; ctx.fill();
          ctx.strokeStyle = p.running ? pal.ok : pal.line; ctx.lineWidth = 1.2; ctx.stroke();
          ctx.textAlign = "left";
          ctx.font = "700 11.5px Tajawal,sans-serif"; ctx.fillStyle = pal.tx; ctx.fillText(cut(p.displayName, 10), x + 7, y + 15);
          ctx.font = "500 9.5px Tajawal,sans-serif"; ctx.fillStyle = pal.mut;
          ctx.fillText(p.running ? `⬇${fmt1(p.rxMbps)} ⬆${fmt1(p.txMbps)}` : "—", x + 7, y + 30);
        });

        rrect(ctx, rtLeft, rtTop, rtW, rtH, 16);
        ctx.fillStyle = pal.tile; ctx.fill();
        ctx.strokeStyle = pal.acc; ctx.lineWidth = 1.5; ctx.stroke();
        drawHardware(ctx, cssW / 2, rtTop + 34, rtW * 0.78, ctrl.boardName, TYPE_MT, pal);
        ctx.textAlign = "center";
        ctx.font = "700 11.5px Tajawal,sans-serif"; ctx.fillStyle = pal.tx; ctx.fillText(cut(ctrl.routerName, 10), cssW / 2, rtTop + 80);
        ctx.font = "500 9.5px Tajawal,sans-serif"; ctx.fillStyle = pal.mut; ctx.fillText(cut(ctrl.boardName, 11), cssW / 2, rtTop + 98);
      }
    };
    activeCanvases.add(ctrl);
    ensureRafLoop();
    return ctrl;
  }

  // ==================== بيانات المعاينة الحية (عند تفعيل وضع المعاينة فقط) ====================
  const demoDevices = [
    { id: "demo_mt", name: "mikrotik", type: TYPE_MT, url: "http://10.250.41.4", username: "admin", password: "" },
    { id: "demo_ac", name: "SECTOR AC", type: TYPE_UBNT, url: "https://10.250.41.4:8447/", username: "ubnt", password: "" },
    { id: "demo_c5c", name: "master", type: TYPE_MIM, url: "https://10.250.41.4:8450/", username: "configure", password: "" },
    { id: "demo_a5", name: "MIMOSA A5-14", type: TYPE_MIM, url: "http://10.250.41.20", username: "configure", password: "" }
  ];
  const demoState = {
    cpu: 7, mem: 14, temp: 46, ppp: 13,
    ports: [
      { id: "ether1", running: true, speedMbps: 1000, rxMbps: 42.4, txMbps: 11.2 },
      { id: "ether2", running: true, speedMbps: 1000, rxMbps: 12.1, txMbps: 2.8 },
      { id: "ether3", running: true, speedMbps: 100, rxMbps: 3.4, txMbps: 0.9 },
      { id: "ether4", running: true, speedMbps: 1000, rxMbps: 8.5, txMbps: 2.1 },
      { id: "ether5", running: true, speedMbps: 100, rxMbps: 14.2, txMbps: 3.3 },
      { id: "ether6", running: false, speedMbps: 0, rxMbps: 0, txMbps: 0 },
      { id: "ether7", running: false, speedMbps: 0, rxMbps: 0, txMbps: 0 },
      { id: "sfp1", running: false, speedMbps: 0, rxMbps: 0, txMbps: 0 }
    ],
    ubntClients: [
      { name: "أحمد - البيت", mac: "AA:11", signal: -52, remoteSignal: -54, snr: 43, dlMbps: 14.5, ulMbps: 3.2, remoteModel: "LiteBeam 5AC" },
      { name: "مكتب النور", mac: "BB:22", signal: -63, remoteSignal: -65, snr: 32, dlMbps: 8.7, ulMbps: 1.9, remoteModel: "PowerBeam 5AC" },
      { name: "سارة", mac: "CC:33", signal: -73, remoteSignal: -75, snr: 22, dlMbps: 4.1, ulMbps: 0.8, remoteModel: "NanoBeam 5AC" }
    ],
    c5c: { signal: -44, remoteSignal: -45, snr: 34, dlMbps: 15.8, ulMbps: 0.9 },
    a5Clients: [
      { name: "فيلا الياسمين", mac: "M1", signal: -55, remoteSignal: -56, snr: 39, dlMbps: 19.2, ulMbps: 4.1, remoteModel: "C5c" },
      { name: "شركة المدار", mac: "M2", signal: -61, remoteSignal: -63, snr: 33, dlMbps: 11.4, ulMbps: 2.6, remoteModel: "C5x" },
      { name: "بيت أبو خالد", mac: "M3", signal: -70, remoteSignal: -72, snr: 24, dlMbps: 6.3, ulMbps: 1.3, remoteModel: "C5c" }
    ]
  };

  function tickDemoStatus(dev) {
    const j = (v, r, lo, hi) => Math.max(lo, Math.min(hi, v + (Math.random() - 0.5) * r));
    if (dev.id === "demo_mt") {
      demoState.cpu = Math.round(j(demoState.cpu, 6, 2, 92));
      demoState.mem = Math.round(j(demoState.mem, 2, 8, 90));
      demoState.temp = Math.round(j(demoState.temp, 2, 38, 76));
      let tr = 0, tt = 0;
      const ports = demoState.ports.map((p) => {
        if (p.running) {
          p.rxMbps = j(p.rxMbps, p.rxMbps * 0.35 + 1, 0.2, 240);
          p.txMbps = j(p.txMbps, p.txMbps * 0.35 + 0.5, 0.05, 80);
          tr += p.rxMbps; tt += p.txMbps;
        }
        return { ...p, displayName: getCustomPortName(dev.id, p.id) };
      });
      return { online: true, model: "RB3011UiAS", cpuPct: demoState.cpu, memPct: demoState.mem, tempC: demoState.temp, pppoeCount: demoState.ppp, totalDlMbps: tr, totalUlMbps: tt, ports, clients: [] };
    }
    if (dev.id === "demo_ac") {
      demoState.ubntClients.forEach((c) => {
        c.dlMbps = j(c.dlMbps, 5, 0.4, 70); c.ulMbps = j(c.ulMbps, 1.8, 0.1, 20);
        c.signal = Math.round(j(c.signal, 2, -82, -40)); c.remoteSignal = c.signal - 2; c.snr = Math.max(10, c.signal + 95);
      });
      const cl = demoState.ubntClients.slice().sort((a, b) => b.signal - a.signal);
      const td = cl.reduce((s, x) => s + x.dlMbps, 0), tu = cl.reduce((s, x) => s + x.ulMbps, 0);
      const avg = Math.round(cl.reduce((s, x) => s + x.signal, 0) / cl.length);
      return { online: true, model: "Rocket 5AC Lite", portSpeedMbps: 1000, totalDlMbps: td, totalUlMbps: tu, avgSignal: avg, avgSnr: Math.max(0, avg + 95), noiseFloor: -95, freqLabel: "5310M", channelWidth: "40MHz", streams: "2×2", distanceLabel: "1.8 km", capMbps: 250, clients: cl, ports: [] };
    }
    if (dev.id === "demo_c5c") {
      demoState.c5c.dlMbps = j(demoState.c5c.dlMbps, 5, 1, 90);
      demoState.c5c.ulMbps = j(demoState.c5c.ulMbps, 1.2, 0.2, 25);
      demoState.c5c.signal = Math.round(j(demoState.c5c.signal, 2, -62, -38));
      demoState.c5c.remoteSignal = demoState.c5c.signal - 1;
      const c = { name: "wwwa", mac: "", signal: demoState.c5c.signal, remoteSignal: demoState.c5c.remoteSignal, snr: demoState.c5c.snr, dlMbps: demoState.c5c.dlMbps, ulMbps: demoState.c5c.ulMbps, remoteModel: "C5c" };
      return { online: true, model: "C5c · 2×2 · 40MHz", portSpeedMbps: 1000, totalDlMbps: c.dlMbps, totalUlMbps: c.ulMbps, avgSignal: c.signal, avgSnr: c.snr, noiseFloor: -78, freqLabel: "6090M", channelWidth: "40MHz", streams: "2×2", distanceLabel: "2.4 km", capMbps: 400, clients: [c], ports: [] };
    }
    demoState.a5Clients.forEach((c) => {
      c.dlMbps = j(c.dlMbps, 6, 0.5, 80); c.ulMbps = j(c.ulMbps, 2, 0.1, 25);
      c.signal = Math.round(j(c.signal, 2, -80, -45)); c.remoteSignal = c.signal - 1; c.snr = Math.max(10, c.signal + 94);
    });
    const cl = demoState.a5Clients.slice().sort((a, b) => b.signal - a.signal);
    const td = cl.reduce((s, x) => s + x.dlMbps, 0), tu = cl.reduce((s, x) => s + x.ulMbps, 0);
    const avg = Math.round(cl.reduce((s, x) => s + x.signal, 0) / cl.length);
    return { online: true, model: "A5-14 · 4×4 · 40MHz", portSpeedMbps: 1000, totalDlMbps: td, totalUlMbps: tu, avgSignal: avg, avgSnr: Math.max(0, avg + 94), noiseFloor: -94, freqLabel: "5640M", channelWidth: "40MHz", streams: "4×4", distanceLabel: "1.4 km", capMbps: 400, clients: cl, ports: [] };
  }

  // ==================== محرّك الفحص الفعلي (عبر الجسر المحلي أو مباشر) ====================
  async function probeDevice(dev, silent = false) {
    if (isDemoMode() && dev.id.startsWith("demo_")) {
      const st = tickDemoStatus(dev);
      liveMap.set(dev.id, st);
      applyDeviceUpdate(dev, st);
      return;
    }
    if (inFlight.has(dev.id)) return;
    inFlight.add(dev.id);
    if (!silent && !liveMap.has(dev.id)) {
      liveMap.set(dev.id, { online: false, loading: true, clients: [], ports: [] });
      renderList();
    }

    const bridge = getBridgeUrl();
    try {
      if (!bridge) throw new Error("أضف رابط بوابة الأجهزة السحابية (HTTPS) من زر ⚙ بالأعلى، أو فعّل المعاينة الحية.");
      const ctrl = new AbortController();
      const tmo = setTimeout(() => ctrl.abort(), 9000);
      const endpoint = /\/probe$/i.test(bridge) ? bridge : `${bridge}/probe`;
      const r = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: dev.id, type: dev.type, url: dev.url, username: dev.username, password: dev.password
        }),
        signal: ctrl.signal
      });
      clearTimeout(tmo);
      const st = await r.json();
      if (Array.isArray(st.ports)) {
        st.ports = st.ports.map((p) => ({ ...p, displayName: getCustomPortName(dev.id, p.id) }));
      }
      liveMap.set(dev.id, st);
      applyDeviceUpdate(dev, st);
    } catch (e) {
      const msg = (e && e.name === "AbortError")
        ? "انتهت مهلة الاتصال ببوابة الأجهزة"
        : (e && e.message && e.message.includes("بوابة الأجهزة")
            ? e.message
            : `تعذر الاتصال ببوابة الأجهزة (${bridge}) — تأكد من أن الرابط يبدأ بـ https:// ويعمل حالياً`);
      const st = { online: false, loading: false, error: msg, clients: [], ports: [] };
      liveMap.set(dev.id, st);
      applyDeviceUpdate(dev, st);
    } finally {
      inFlight.delete(dev.id);
    }
  }

  // ==================== بناء الواجهة + التحديث الموضعي بدون إعادة رسم DOM ====================
  function ringSvgHtml(pct, col, txt) {
    const dash = (Math.min(100, Math.max(0, pct)) * 1.634).toFixed(2);
    return `<svg class="dev-ring" viewBox="0 0 64 64"><circle cx="32" cy="32" r="26" fill="none" stroke="rgba(127,127,127,.22)" stroke-width="7"/><circle class="prog" cx="32" cy="32" r="26" fill="none" stroke="${col}" stroke-width="7" stroke-linecap="round" stroke-dasharray="${dash} 163.4" transform="rotate(-90 32 32)"/><text class="rv" x="32" y="38" text-anchor="middle">${esc(txt)}</text></svg>`;
  }

  function updateRingEl(svg, pct, col, txt) {
    if (!svg) return;
    const c = svg.querySelector("circle.prog");
    const t = svg.querySelector("text.rv");
    if (c) {
      c.setAttribute("stroke", col);
      c.setAttribute("stroke-dasharray", `${(Math.min(100, Math.max(0, pct)) * 1.634).toFixed(2)} 163.4`);
    }
    if (t) t.textContent = txt;
  }

  function barsHtml(sig) {
    const L = sigLvl(sig), col = sigCol(sig);
    let b = "";
    for (let j = 1; j <= 4; j++) b += `<u style="${j <= L ? "background:" + col : ""}"></u>`;
    return `<div class="dev-bars">${b}</div>`;
  }

  function updateBarsEl(wrap, sig) {
    if (!wrap) return;
    const L = sigLvl(sig), col = sigCol(sig);
    wrap.querySelectorAll("u").forEach((u, i) => { u.style.background = (i + 1) <= L ? col : "rgba(127,127,127,.3)"; });
  }

  function structuralSigFor(dev, st) {
    const isOpen = expandedMap.get(dev.id) === true;
    const isOn = !!(st && st.online);
    const cCnt = st && Array.isArray(st.clients) ? st.clients.length : -1;
    const pCnt = st && Array.isArray(st.ports) ? st.ports.length : -1;
    const err = isOn ? "" : (st && st.error ? st.error : "");
    return `${dev.type}|${isOn}|${isOpen}|${cCnt}|${pCnt}|${err}`;
  }

  function getActiveDeviceList() {
    const saved = loadDevices();
    return isDemoMode() && saved.length === 0 ? demoDevices : (isDemoMode() ? [...saved, ...demoDevices] : saved);
  }

  function updateSummaryCounts() {
    const all = getActiveDeviceList();
    const onCnt = all.filter((d) => liveMap.get(d.id)?.online === true).length;
    const offCnt = all.filter((d) => { const s = liveMap.get(d.id); return s && !s.loading && !s.online; }).length;
    const e1 = document.getElementById("devSumTotal");
    const e2 = document.getElementById("devSumOn");
    const e3 = document.getElementById("devSumOff");
    if (e1) e1.textContent = String(all.length);
    if (e2) e2.textContent = String(onCnt);
    if (e3) e3.textContent = String(offCnt);
  }

  function buildHeaderHtml(dev, st, clickable, modeTag) {
    let stTxt = "فحص", stCol = "var(--dev-mut)", stBg = "rgba(127,127,127,.16)";
    if (st && st.loading) { stTxt = "جارٍ..."; stCol = "var(--dev-acc)"; stBg = "rgba(93,184,240,.16)"; }
    else if (st && st.online) { stTxt = "متصل"; stCol = "var(--dev-ok)"; stBg = "rgba(110,231,160,.16)"; }
    else if (st) { stTxt = "مفصول"; stCol = "var(--dev-bad)"; stBg = "rgba(248,113,113,.16)"; }

    const modelLbl = (st && st.model) ? st.model : dev.type.toUpperCase();
    return `
      <div class="dev-tile dev-tn dev-w2 ${clickable ? "dev-tap" : ""}" data-role="hdr">
        <div class="dev-row">
          <canvas class="dev-thumb" data-role="thumb"></canvas>
          <div class="dev-nm">${esc(dev.name)}</div>
          <div class="dev-pill" style="background:${stBg};color:${stCol}"><span class="dev-dot" style="background:${stCol}"></span>${stTxt}</div>
          ${dev.id.startsWith("demo_") ? "" : `<button type="button" class="dev-btn-menu" data-role="menu" title="خيارات الجهاز">⋯</button>`}
        </div>
        <div class="dev-sub" data-role="sub">${esc(modelLbl)} · ${esc(dev.url)}</div>
        ${modeTag ? `<div class="dev-mtag">${esc(modeTag)}</div>` : ""}
      </div>`;
  }

  function buildMikroTikCard(dev, st) {
    const isOpen = expandedMap.get(dev.id) === true;
    const wrap = document.createElement("div");
    wrap.className = "dev-group" + (isOpen ? " dev-open" : "");

    let inner = buildHeaderHtml(dev, st, true, "");
    if (st && st.online) {
      const tVal = st.tempC > -100 ? st.tempC : 0;
      const tTxt = st.tempC > -100 ? `${st.tempC}°` : "—";
      const tCol = st.tempC > -100 ? tempCol(st.tempC) : "var(--dev-mut)";

      inner += `
        <div class="dev-tile"><div class="dev-lbl">المعالج</div><div data-role="cpuRing">${ringSvgHtml(st.cpuPct, pctCol(st.cpuPct), st.cpuPct + "%")}</div></div>
        <div class="dev-tile"><div class="dev-lbl">الذاكرة</div><div data-role="memRing">${ringSvgHtml(st.memPct, pctCol(st.memPct), st.memPct + "%")}</div></div>
        <div class="dev-tile"><div class="dev-lbl">الحرارة</div><div data-role="tempRing">${ringSvgHtml(tVal, tCol, tTxt)}</div></div>
        <div class="dev-tile dev-tb"><div class="dev-lbl">PPPoE</div><div class="dev-num" style="font-size:52px" data-role="ppp">${st.pppoeCount}</div><div class="dev-lbl">جلسة نشطة</div></div>
        <div class="dev-tile dev-tb"><div class="dev-lbl">⬇ إجمالي التنزيل</div><div class="dev-num" style="color:var(--dev-acc);font-size:34px"><span data-role="dl">${fmt1(st.totalDlMbps)}</span><small>Mbps</small></div></div>
        <div class="dev-tile dev-tg"><div class="dev-lbl">⬆ إجمالي الرفع</div><div class="dev-num" style="color:var(--dev-ok);font-size:34px"><span data-role="ul">${fmt1(st.totalUlMbps)}</span><small>Mbps</small></div></div>
        <div class="dev-tile dev-w2 dev-tap dev-hint" data-role="hint"><span>اضغط لعرض الطوبولوجيا والبورتات</span><span class="dev-ar">▾</span></div>`;

      if (isOpen && st.ports && st.ports.length) {
        inner += `
          <div class="dev-tile dev-w2">
            <div class="dev-row" style="margin-bottom:8px"><b style="font-size:19px">🗺 الطوبولوجيا الحية</b><span class="dev-lbl">Mbps</span></div>
            <canvas class="dev-topo-canvas" data-role="mtTopo"></canvas>
          </div>`;
        st.ports.forEach((p) => {
          const tint = !p.running ? "" : (p.speedMbps >= 1000 ? "dev-tg" : "dev-ty");
          const spHtml = !p.running ? '<span class="dev-sp n0">لا اتصال</span>' : (p.speedMbps >= 1000 ? '<span class="dev-sp g">1 Gbps</span>' : '<span class="dev-sp y">100 Mbps</span>');
          inner += `
            <div class="dev-tile dev-pt ${tint} ${p.running ? "" : "off"}" data-port-id="${esc(p.id)}">
              <div class="dev-row">
                <div class="dev-nm" style="font-size:19px">${esc(p.displayName)}</div>
                <button type="button" class="dev-pt-ed" data-rename-port="${esc(p.id)}" data-cur-name="${esc(p.displayName)}">✏️</button>
              </div>
              <div class="dev-row" style="margin-top:8px">${spHtml}<span class="dev-lbl" style="font-size:13px" dir="ltr">${esc(p.id)}</span></div>
              <div class="dev-rates" style="${p.running ? "" : "display:none"}">
                <span style="color:var(--dev-acc)" data-prx>⬇ ${fmt1(p.rxMbps)} Mbps</span>
                <span style="color:var(--dev-ok)" data-ptx>⬆ ${fmt1(p.txMbps)} Mbps</span>
              </div>
            </div>`;
        });
      }
    } else if (st && st.error) {
      inner += `<div class="dev-tile dev-w2" style="color:var(--dev-bad);font-size:14px">⚠ ${esc(st.error)}</div>`;
    }

    wrap.innerHTML = `<div class="dev-grid">${inner}</div>`;
    const thumb = wrap.querySelector('[data-role="thumb"]');
    renderThumbCanvas(thumb, st?.model || dev.name, dev.type);

    const toggle = () => { expandedMap.set(dev.id, !expandedMap.get(dev.id)); renderList(); };
    wrap.querySelector('[data-role="hdr"]')?.addEventListener("click", (e) => {
      if (e.target.closest('[data-role="menu"]')) return;
      toggle();
    });
    wrap.querySelector('[data-role="hint"]')?.addEventListener("click", toggle);
    wrap.querySelector('[data-role="menu"]')?.addEventListener("click", (e) => { e.stopPropagation(); openDeviceMenu(dev); });
    wrap.querySelectorAll("[data-rename-port]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        openRenamePortModal(dev, btn.getAttribute("data-rename-port"), btn.getAttribute("data-cur-name"));
      });
    });

    const topoCanvas = wrap.querySelector('[data-role="mtTopo"]');
    const topoCtrl = (topoCanvas && st && st.online && st.ports.length)
      ? createMikroTikTopoController(topoCanvas, dev.name, st.model, st.ports) : null;

    if (st && st.online) {
      const subEl = wrap.querySelector('[data-role="sub"]');
      const cpuSvg = wrap.querySelector('[data-role="cpuRing"] svg');
      const memSvg = wrap.querySelector('[data-role="memRing"] svg');
      const tempSvg = wrap.querySelector('[data-role="tempRing"] svg');
      const pppEl = wrap.querySelector('[data-role="ppp"]');
      const dlEl = wrap.querySelector('[data-role="dl"]');
      const ulEl = wrap.querySelector('[data-role="ul"]');

      activeSlots.set(dev.id, {
        sig: structuralSigFor(dev, st),
        update(ns) {
          if (subEl) subEl.textContent = `${ns.model || dev.type.toUpperCase()} · ${dev.url}`;
          updateRingEl(cpuSvg, ns.cpuPct, pctCol(ns.cpuPct), ns.cpuPct + "%");
          updateRingEl(memSvg, ns.memPct, pctCol(ns.memPct), ns.memPct + "%");
          const tv = ns.tempC > -100 ? ns.tempC : 0;
          updateRingEl(tempSvg, tv, ns.tempC > -100 ? tempCol(ns.tempC) : "var(--dev-mut)", ns.tempC > -100 ? `${ns.tempC}°` : "—");
          if (pppEl) pppEl.textContent = String(ns.pppoeCount);
          if (dlEl) dlEl.textContent = fmt1(ns.totalDlMbps);
          if (ulEl) ulEl.textContent = fmt1(ns.totalUlMbps);
          if (topoCtrl) topoCtrl.update(ns.model, ns.ports);
          (ns.ports || []).forEach((np) => {
            const tile = wrap.querySelector(`[data-port-id="${CSS.escape(np.id)}"]`);
            if (!tile) return;
            tile.classList.toggle("off", !np.running);
            const rBox = tile.querySelector(".dev-rates");
            if (rBox) rBox.style.display = np.running ? "flex" : "none";
            const rx = tile.querySelector("[data-prx]"), tx = tile.querySelector("[data-ptx]");
            if (rx) rx.textContent = `⬇ ${fmt1(np.rxMbps)} Mbps`;
            if (tx) tx.textContent = `⬆ ${fmt1(np.txMbps)} Mbps`;
          });
        }
      });
    }
    return wrap;
  }

  function buildP2pCard(dev, st) {
    const c = st.clients[0];
    const cap = Math.max(10, Number(st.capMbps || 200));
    const dlPct = Math.min(100, Math.round((c.dlMbps / cap) * 100));
    const ulPct = Math.min(100, Math.round((c.ulMbps / cap) * 100));
    const chips = [
      st.distanceLabel && st.distanceLabel !== "—" ? `📏 ${st.distanceLabel}` : "",
      st.portSpeedMbps >= 1000 ? "1G Port" : "100M Port",
      st.streams && st.streams !== "—" ? st.streams : "",
      st.channelWidth && st.channelWidth !== "—" ? st.channelWidth : ""
    ].filter(Boolean);

    const wrap = document.createElement("div");
    wrap.className = "dev-group";
    wrap.innerHTML = `<div class="dev-grid">
      ${buildHeaderHtml(dev, st, false, "⇄ رابط نقطة لنقطة · P2P")}
      <div class="dev-tile dev-w2">
        <div class="dev-row" style="margin-bottom:8px"><b style="font-size:19px">🗺 الطوبولوجيا الحية</b><span class="dev-lbl">Mbps</span></div>
        <canvas class="dev-topo-canvas" data-role="wTopo"></canvas>
      </div>
      <div class="dev-tile"><div class="dev-lbl">الإشارة · الرئيسي</div><div class="dev-num" style="color:${sigCol(c.signal)}"><span data-role="msig">${c.signal}</span><small>dBm</small></div></div>
      <div class="dev-tile"><div class="dev-lbl">الإشارة · البعيد</div><div class="dev-num" style="color:${sigCol(c.remoteSignal)}"><span data-role="rsig">${c.remoteSignal}</span><small>dBm</small></div></div>
      <div class="dev-tile dev-tb"><div class="dev-lbl">⬇ Download</div><div class="dev-num" style="color:var(--dev-acc);font-size:34px"><span data-role="dl">${fmt1(c.dlMbps)}</span><small>Mbps</small></div><div class="dev-bar"><i data-role="dlBar" style="width:${dlPct}%;background:var(--dev-acc)"></i></div></div>
      <div class="dev-tile dev-tg"><div class="dev-lbl">⬆ Upload</div><div class="dev-num" style="color:var(--dev-ok);font-size:34px"><span data-role="ul">${fmt1(c.ulMbps)}</span><small>Mbps</small></div><div class="dev-bar"><i data-role="ulBar" style="width:${ulPct}%;background:var(--dev-ok)"></i></div></div>
      <div class="dev-tile"><div class="dev-lbl">SNR</div><div class="dev-num"><span data-role="snr">${c.snr}</span><small>dB</small></div><div class="dev-lbl" style="direction:ltr;text-align:right;font-size:14px" data-role="noise">${st.noiseFloor} dBm</div></div>
      <div class="dev-tile"><div class="dev-lbl">التردد</div><div class="dev-num" style="font-size:33px" data-role="freq">${esc(st.freqLabel)}</div><div class="dev-lbl" style="direction:ltr;text-align:right;font-size:14px" data-role="bw">${esc(st.channelWidth)}</div></div>
      <div class="dev-tile dev-w2"><div class="dev-lbl">تفاصيل الرابط</div><div class="dev-hscroll" data-no-swipe><div class="dev-chips">${chips.map((x) => `<span class="dev-chip">${esc(x)}</span>`).join("")}</div></div></div>
    </div>`;

    renderThumbCanvas(wrap.querySelector('[data-role="thumb"]'), st.model || dev.name, dev.type);
    wrap.querySelector('[data-role="menu"]')?.addEventListener("click", (e) => { e.stopPropagation(); openDeviceMenu(dev); });

    const topoCtrl = createWirelessTopoController(wrap.querySelector('[data-role="wTopo"]'), dev.name, st.model, dev.type, cap, st.clients);
    const subEl = wrap.querySelector('[data-role="sub"]');
    const msigEl = wrap.querySelector('[data-role="msig"]');
    const rsigEl = wrap.querySelector('[data-role="rsig"]');
    const dlEl = wrap.querySelector('[data-role="dl"]');
    const ulEl = wrap.querySelector('[data-role="ul"]');
    const dlBar = wrap.querySelector('[data-role="dlBar"]');
    const ulBar = wrap.querySelector('[data-role="ulBar"]');
    const snrEl = wrap.querySelector('[data-role="snr"]');
    const noiseEl = wrap.querySelector('[data-role="noise"]');
    const freqEl = wrap.querySelector('[data-role="freq"]');
    const bwEl = wrap.querySelector('[data-role="bw"]');

    activeSlots.set(dev.id, {
      sig: structuralSigFor(dev, st),
      update(ns) {
        const nc = ns.clients && ns.clients[0];
        if (!nc) return;
        const ncap = Math.max(10, Number(ns.capMbps || 200));
        if (subEl) subEl.textContent = `${ns.model || dev.type.toUpperCase()} · ${dev.url}`;
        topoCtrl.update(ns.model, ncap, ns.clients);
        if (msigEl) { msigEl.textContent = String(nc.signal); msigEl.parentElement.style.color = sigCol(nc.signal); }
        if (rsigEl) { rsigEl.textContent = String(nc.remoteSignal); rsigEl.parentElement.style.color = sigCol(nc.remoteSignal); }
        if (dlEl) dlEl.textContent = fmt1(nc.dlMbps);
        if (ulEl) ulEl.textContent = fmt1(nc.ulMbps);
        if (dlBar) dlBar.style.width = `${Math.min(100, Math.round((nc.dlMbps / ncap) * 100))}%`;
        if (ulBar) ulBar.style.width = `${Math.min(100, Math.round((nc.ulMbps / ncap) * 100))}%`;
        if (snrEl) snrEl.textContent = String(nc.snr);
        if (noiseEl) noiseEl.textContent = `${ns.noiseFloor} dBm`;
        if (freqEl) freqEl.textContent = ns.freqLabel;
        if (bwEl) bwEl.textContent = ns.channelWidth;
      }
    });
    return wrap;
  }

  function buildApCard(dev, st) {
    if (st && st.online && st.clients && st.clients.length === 1) return buildP2pCard(dev, st);
    const isOpen = expandedMap.get(dev.id) === true;
    const isMim = dev.type === TYPE_MIM;
    const wrap = document.createElement("div");
    wrap.className = "dev-group" + (isOpen ? " dev-open" : "");

    let inner = buildHeaderHtml(dev, st, true, "");
    if (st && st.online) {
      const cap = Math.max(10, Number(st.capMbps || 150));
      const g1 = st.portSpeedMbps >= 1000;
      const dlPct = Math.min(100, Math.round((st.totalDlMbps / cap) * 100));
      const ulPct = Math.min(100, Math.round((st.totalUlMbps / cap) * 100));

      if (st.clients && st.clients.length > 0) {
        inner += `
          <div class="dev-tile dev-w2">
            <div class="dev-row" style="margin-bottom:8px"><b style="font-size:19px">🗺 الطوبولوجيا الحية</b><span class="dev-lbl">Mbps</span></div>
            <div class="${st.clients.length > 4 ? "dev-hscroll" : ""}" ${st.clients.length > 4 ? "data-no-swipe" : ""}><canvas class="dev-topo-canvas" data-role="wTopo"></canvas></div>
          </div>`;
      }
      inner += `
        <div class="dev-tile"><div class="dev-lbl">المتصلون</div><div class="dev-num" data-role="cnt">${st.clients.length}</div></div>
        <div class="dev-tile ${g1 ? "dev-tg" : "dev-ty"}"><div class="dev-lbl">البورت</div><div class="dev-num" style="color:${g1 ? "var(--dev-ok)" : "var(--dev-warn)"}" data-role="port">${g1 ? "1G" : "100M"}</div></div>
        <div class="dev-tile dev-tb"><div class="dev-lbl">⬇ Download</div><div class="dev-num" style="color:var(--dev-acc);font-size:34px"><span data-role="dl">${fmt1(st.totalDlMbps)}</span><small>Mbps</small></div><div class="dev-bar"><i data-role="dlBar" style="width:${dlPct}%;background:var(--dev-acc)"></i></div></div>
        <div class="dev-tile dev-tg"><div class="dev-lbl">⬆ Upload</div><div class="dev-num" style="color:var(--dev-ok);font-size:34px"><span data-role="ul">${fmt1(st.totalUlMbps)}</span><small>Mbps</small></div><div class="dev-bar"><i data-role="ulBar" style="width:${ulPct}%;background:var(--dev-ok)"></i></div></div>
        <div class="dev-tile"><div class="dev-lbl">متوسط الإشارة</div><div class="dev-num" style="color:${st.avgSignal ? sigCol(st.avgSignal) : "var(--dev-mut)"}"><span data-role="asig">${st.avgSignal || "—"}</span>${st.avgSignal ? "<small>dBm</small>" : ""}</div></div>
        <div class="dev-tile"><div class="dev-lbl">SNR</div><div class="dev-num"><span data-role="asnr">${st.avgSnr}</span><small>dB</small></div><div class="dev-lbl" style="direction:ltr;text-align:right;font-size:14px" data-role="subSnr">${st.noiseFloor} dBm · ${esc(st.freqLabel)}</div></div>
        <div class="dev-tile dev-w2 dev-tap dev-hint" data-role="hint"><span>اضغط لعرض المتصلين (الأقوى إشارة أولاً)</span><span class="dev-ar">▾</span></div>`;

      if (isOpen) {
        if (!st.clients.length) {
          inner += `<div class="dev-tile dev-w2" style="text-align:center;color:var(--dev-mut)">لا يوجد متصلون حالياً</div>`;
        } else {
          st.clients.forEach((c, idx) => {
            inner += `
              <div class="dev-tile dev-w2 dev-cl" data-cl-idx="${idx}">
                <div class="dev-rank">${idx + 1}</div>
                <canvas class="dev-thumb-sm" data-cl-thumb="${idx}"></canvas>
                <div class="dev-cn">
                  <div class="n" data-cl-name>${esc(c.name)}</div>
                  <div class="s"><span style="color:var(--dev-ok)" data-cl-u>⬆ ${fmt1(c.ulMbps)}</span><span style="color:var(--dev-acc)" data-cl-d>⬇ ${fmt1(c.dlMbps)}</span><span style="color:var(--dev-mut)">Mbps</span></div>
                </div>
                <div class="dev-sig">
                  <b style="color:${sigCol(c.signal)}" data-cl-sig>${c.signal} dBm</b>
                  ${isMim ? `<small data-cl-snr>SNR ${c.snr}</small>` : ""}
                  ${barsHtml(c.signal)}
                </div>
              </div>`;
          });
        }
      }
    } else if (st && st.error) {
      inner += `<div class="dev-tile dev-w2" style="color:var(--dev-bad);font-size:14px">⚠ ${esc(st.error)}</div>`;
    }

    wrap.innerHTML = `<div class="dev-grid">${inner}</div>`;
    renderThumbCanvas(wrap.querySelector('[data-role="thumb"]'), st?.model || dev.name, dev.type);
    if (isOpen && st && st.clients) {
      st.clients.forEach((c, i) => renderThumbCanvas(wrap.querySelector(`[data-cl-thumb="${i}"]`), c.remoteModel || "LiteBeam", dev.type));
    }

    const toggle = () => { expandedMap.set(dev.id, !expandedMap.get(dev.id)); renderList(); };
    wrap.querySelector('[data-role="hdr"]')?.addEventListener("click", (e) => {
      if (e.target.closest('[data-role="menu"]')) return;
      toggle();
    });
    wrap.querySelector('[data-role="hint"]')?.addEventListener("click", toggle);
    wrap.querySelector('[data-role="menu"]')?.addEventListener("click", (e) => { e.stopPropagation(); openDeviceMenu(dev); });

    const topoCanvas = wrap.querySelector('[data-role="wTopo"]');
    const topoCtrl = (topoCanvas && st && st.online && st.clients.length)
      ? createWirelessTopoController(topoCanvas, dev.name, st.model, dev.type, st.capMbps, st.clients) : null;

    if (st && st.online) {
      const subEl = wrap.querySelector('[data-role="sub"]');
      const cntEl = wrap.querySelector('[data-role="cnt"]');
      const dlEl = wrap.querySelector('[data-role="dl"]');
      const ulEl = wrap.querySelector('[data-role="ul"]');
      const dlBar = wrap.querySelector('[data-role="dlBar"]');
      const ulBar = wrap.querySelector('[data-role="ulBar"]');
      const asigEl = wrap.querySelector('[data-role="asig"]');
      const asnrEl = wrap.querySelector('[data-role="asnr"]');
      const subSnrEl = wrap.querySelector('[data-role="subSnr"]');

      activeSlots.set(dev.id, {
        sig: structuralSigFor(dev, st),
        update(ns) {
          const ncap = Math.max(10, Number(ns.capMbps || 150));
          if (subEl) subEl.textContent = `${ns.model || dev.type.toUpperCase()} · ${dev.url}`;
          if (topoCtrl) topoCtrl.update(ns.model, ncap, ns.clients);
          if (cntEl) cntEl.textContent = String(ns.clients.length);
          if (dlEl) dlEl.textContent = fmt1(ns.totalDlMbps);
          if (ulEl) ulEl.textContent = fmt1(ns.totalUlMbps);
          if (dlBar) dlBar.style.width = `${Math.min(100, Math.round((ns.totalDlMbps / ncap) * 100))}%`;
          if (ulBar) ulBar.style.width = `${Math.min(100, Math.round((ns.totalUlMbps / ncap) * 100))}%`;
          if (asigEl) { asigEl.textContent = ns.avgSignal ? String(ns.avgSignal) : "—"; asigEl.parentElement.style.color = ns.avgSignal ? sigCol(ns.avgSignal) : "var(--dev-mut)"; }
          if (asnrEl) asnrEl.textContent = String(ns.avgSnr);
          if (subSnrEl) subSnrEl.textContent = `${ns.noiseFloor} dBm · ${ns.freqLabel}`;
          (ns.clients || []).forEach((nc, i) => {
            const row = wrap.querySelector(`[data-cl-idx="${i}"]`);
            if (!row) return;
            const nEl = row.querySelector("[data-cl-name]"), uEl = row.querySelector("[data-cl-u]"), dEl = row.querySelector("[data-cl-d]");
            const sEl = row.querySelector("[data-cl-sig]"), snEl = row.querySelector("[data-cl-snr]");
            if (nEl) nEl.textContent = nc.name;
            if (uEl) uEl.textContent = `⬆ ${fmt1(nc.ulMbps)}`;
            if (dEl) dEl.textContent = `⬇ ${fmt1(nc.dlMbps)}`;
            if (sEl) { sEl.textContent = `${nc.signal} dBm`; sEl.style.color = sigCol(nc.signal); }
            if (snEl) snEl.textContent = `SNR ${nc.snr}`;
            updateBarsEl(row.querySelector(".dev-bars"), nc.signal);
          });
        }
      });
    }
    return wrap;
  }

  function applyDeviceUpdate(dev, st) {
    updateSummaryCounts();
    const slot = activeSlots.get(dev.id);
    if (slot && slot.sig === structuralSigFor(dev, st)) {
      slot.update(st);
    } else {
      renderList();
    }
  }

  function ensureShell() {
    injectStyles();
    const host = document.getElementById("bentoDevicesHost");
    if (!host) return null;
    if (host.querySelector("#devListBox")) return host;

    host.innerHTML = `
      <div class="dev-tile dev-tn" style="margin-bottom:10px">
        <div class="dev-row">
          <b style="font-size:24px;font-weight:800">📡 أجهزة الشبكة</b>
          <div style="display:flex;align-items:center;gap:6px">
            <button type="button" class="dev-btn-c" id="devBridgeBtn" title="إعدادات الجسر المحلي">⚙</button>
            <button type="button" class="dev-btn-c" id="devRefreshBtn" title="تحديث الكل">↻</button>
            <button type="button" class="dev-btn" id="devAddBtn">+ إضافة</button>
          </div>
        </div>
        <div class="dev-sub" style="text-align:right">MikroTik · UBNT (airOS 6/8) · Mimosa</div>
      </div>

      <div id="devDemoBanner" class="dev-banner" style="display:none">
        <span>✨ <b>وضع المعاينة الحية</b> مفعّل (بيانات تجريبية)</span>
        <button type="button" class="dev-btn" style="padding:5px 12px;font-size:13px" id="devDemoOffBtn">إيقاف</button>
      </div>

      <div class="dev-sum-grid">
        <div class="dev-tile dev-tb dev-sum-tot">
          <div class="dev-lbl">الإجمالي</div>
          <div class="dev-num" id="devSumTotal">0</div>
          <div class="dev-lbl">جهاز</div>
        </div>
        <div class="dev-tile dev-tg">
          <div class="dev-lbl">متصل</div>
          <div class="dev-num" style="color:var(--dev-ok)" id="devSumOn">0</div>
        </div>
        <div class="dev-tile">
          <div class="dev-lbl">غير متصل</div>
          <div class="dev-num" style="color:var(--dev-bad)" id="devSumOff">0</div>
        </div>
      </div>

      <div class="dev-tabs" id="devFilterTabs">
        <button type="button" class="dev-tab on" data-f="all">الكل</button>
        <button type="button" class="dev-tab" data-f="${TYPE_MT}">MikroTik</button>
        <button type="button" class="dev-tab" data-f="${TYPE_UBNT}">UBNT</button>
        <button type="button" class="dev-tab" data-f="${TYPE_MIM}">Mimosa</button>
      </div>
      <div id="devListBox"></div>`;

    host.querySelector("#devAddBtn").addEventListener("click", () => openAddEditModal(null));
    host.querySelector("#devRefreshBtn").addEventListener("click", () => refreshAll(false));
    host.querySelector("#devBridgeBtn").addEventListener("click", openBridgeSettingsModal);
    host.querySelector("#devDemoOffBtn").addEventListener("click", () => { setDemoMode(false); renderList(); refreshAll(false); });
    host.querySelectorAll("#devFilterTabs .dev-tab").forEach((b) => {
      b.addEventListener("click", () => {
        filterType = b.getAttribute("data-f") || "all";
        host.querySelectorAll("#devFilterTabs .dev-tab").forEach((x) => x.classList.toggle("on", x === b));
        renderList();
      });
    });
    return host;
  }

  function renderList() {
    const host = ensureShell();
    if (!host) return;
    const box = host.querySelector("#devListBox");
    const banner = host.querySelector("#devDemoBanner");
    if (banner) banner.style.display = isDemoMode() ? "flex" : "none";

    activeSlots.clear();
    activeCanvases.clear();
    box.innerHTML = "";
    updateSummaryCounts();

    const all = getActiveDeviceList();
    if (!all.length) {
      box.innerHTML = `
        <div class="dev-tile" style="text-align:center;padding:24px 16px">
          <div style="font-size:16px;font-weight:700;margin-bottom:6px">📡 لا توجد أجهزة مضافة بعد</div>
          <div class="dev-lbl" style="margin-bottom:14px">أضف MikroTik أو UBNT أو Mimosa، أو شغّل المعاينة الحية لاختبار الطوبولوجيا والتصميم.</div>
          <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">
            <button type="button" class="dev-btn" id="devEmptyAdd">+ إضافة جهاز</button>
            <button type="button" class="dev-btn" style="background:rgba(93,184,240,.18);color:var(--dev-acc)" id="devEmptyDemo">✨ معاينة حية</button>
          </div>
        </div>`;
      box.querySelector("#devEmptyAdd")?.addEventListener("click", () => openAddEditModal(null));
      box.querySelector("#devEmptyDemo")?.addEventListener("click", () => { setDemoMode(true); renderList(); refreshAll(false); });
      return;
    }

    const groups = [
      [TYPE_MT, "MikroTik", all.filter((d) => d.type === TYPE_MT)],
      [TYPE_UBNT, "UBNT", all.filter((d) => d.type === TYPE_UBNT)],
      [TYPE_MIM, "Mimosa", all.filter((d) => d.type === TYPE_MIM)]
    ];
    let rendered = 0;
    groups.forEach(([key, title, items]) => {
      if (filterType !== "all" && filterType !== key) return;
      if (!items.length) return;
      rendered++;
      if (filterType === "all") {
        const gh = document.createElement("div");
        gh.className = "dev-gh";
        gh.innerHTML = `<span>${title}</span><small>${items.length} أجهزة</small>`;
        box.appendChild(gh);
      }
      items.forEach((dev) => {
        const st = liveMap.get(dev.id) || null;
        box.appendChild(dev.type === TYPE_MT ? buildMikroTikCard(dev, st) : buildApCard(dev, st));
      });
    });

    if (!rendered) {
      box.innerHTML = `<div class="dev-tile" style="text-align:center;color:var(--dev-mut)">لا توجد أجهزة في هذا التصنيف</div>`;
    }
    ensureRafLoop();
  }

  function refreshAll(silent = false) {
    const all = getActiveDeviceList();
    if (!all.length) { renderList(); return; }
    all.forEach((d) => probeDevice(d, silent));
  }

  // ==================== النوافذ المنبثقة (إضافة/تعديل، قائمة الجهاز، تسمية البورت، الجسر) ====================
  function showModal(html, onBind) {
    const bg = document.createElement("div");
    bg.className = "dev-modal-bg";
    bg.innerHTML = `<div class="dev-modal">${html}</div>`;
    const close = () => bg.remove();
    bg.addEventListener("click", (e) => { if (e.target === bg) close(); });
    document.body.appendChild(bg);
    onBind(bg.querySelector(".dev-modal"), close);
  }

  function openAddEditModal(editing) {
    let selType = editing ? editing.type : TYPE_UBNT;
    showModal(`
      <b style="font-size:18px;display:block;margin-bottom:12px">${editing ? "تعديل بيانات الجهاز" : "إضافة جهاز شبكة جديد"}</b>
      <div class="dev-type-row">
        <button type="button" class="dev-type-btn" data-t="${TYPE_MT}">MikroTik</button>
        <button type="button" class="dev-type-btn" data-t="${TYPE_UBNT}">UBNT</button>
        <button type="button" class="dev-type-btn" data-t="${TYPE_MIM}">Mimosa</button>
      </div>
      <input id="dmName" placeholder="اسم الجهاز (مثال: SECTOR AC / mikrotik)" value="${esc(editing?.name || "")}">
      <input id="dmUrl" dir="ltr" placeholder="الرابط أو IP:المنفذ (مثال: 10.250.41.4:8447)" value="${esc(editing?.url || "")}">
      <input id="dmUser" dir="ltr" placeholder="اسم المستخدم" value="${esc(editing?.username || "")}">
      <input id="dmPass" type="password" dir="ltr" placeholder="كلمة المرور" value="${esc(editing?.password || "")}">
      <button type="button" class="dev-btn" style="width:100%;margin-top:4px" id="dmSave">${editing ? "حفظ التعديلات" : "حفظ وفحص الجهاز"}</button>
    `, (m, close) => {
      const syncType = () => {
        m.querySelectorAll(".dev-type-btn").forEach((b) => b.classList.toggle("on", b.getAttribute("data-t") === selType));
        const u = m.querySelector("#dmUser");
        if (!editing && !u.value) u.placeholder = selType === TYPE_MT ? "admin" : selType === TYPE_MIM ? "configure" : "ubnt";
      };
      m.querySelectorAll(".dev-type-btn").forEach((b) => b.addEventListener("click", () => { selType = b.getAttribute("data-t"); syncType(); }));
      syncType();
      m.querySelector("#dmSave").addEventListener("click", () => {
        const url = m.querySelector("#dmUrl").value.trim();
        if (!url) { alert("أدخل رابط أو IP الجهاز"); return; }
        const name = m.querySelector("#dmName").value.trim() || `جهاز ${selType.toUpperCase()}`;
        const user = m.querySelector("#dmUser").value.trim() || (selType === TYPE_MT ? "admin" : selType === TYPE_MIM ? "configure" : "ubnt");
        const pass = m.querySelector("#dmPass").value;
        const list = loadDevices();
        const item = { id: editing ? editing.id : ("d_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6)), name, type: selType, url, username: user, password: pass };
        const idx = list.findIndex((x) => x.id === item.id);
        if (idx >= 0) list[idx] = item; else list.unshift(item);
        saveDevices(list);
        close();
        renderList();
        probeDevice(item, false);
      });
    });
  }

  function openDeviceMenu(dev) {
    showModal(`
      <b style="font-size:18px;display:block;margin-bottom:12px">${esc(dev.name)}</b>
      <button type="button" class="dev-btn" style="width:100%;margin-bottom:8px;background:var(--dev-bg);color:var(--dev-tx);border:1px solid var(--dev-line)" id="mOpen">🌐 فتح لوحة الجهاز بالمتصفح</button>
      <button type="button" class="dev-btn" style="width:100%;margin-bottom:8px;background:rgba(93,184,240,.18);color:var(--dev-acc)" id="mEdit">✎ تعديل بيانات الجهاز</button>
      <button type="button" class="dev-btn" style="width:100%;background:rgba(248,113,113,.18);color:var(--dev-bad)" id="mDel">🗑 حذف الجهاز</button>
    `, (m, close) => {
      m.querySelector("#mOpen").addEventListener("click", () => {
        const u = /^https?:\/\//i.test(dev.url) ? dev.url : ((dev.type === TYPE_MT ? "http://" : "https://") + dev.url);
        window.open(u, "_blank", "noopener"); close();
      });
      m.querySelector("#mEdit").addEventListener("click", () => { close(); openAddEditModal(dev); });
      m.querySelector("#mDel").addEventListener("click", () => {
        saveDevices(loadDevices().filter((x) => x.id !== dev.id));
        liveMap.delete(dev.id);
        close();
        renderList();
      });
    });
  }

  function openRenamePortModal(dev, portId, curName) {
    showModal(`
      <b style="font-size:17px;display:block;margin-bottom:10px">تسمية البورت (${esc(portId)})</b>
      <input id="rpInp" value="${esc(curName)}">
      <button type="button" class="dev-btn" style="width:100%" id="rpSave">حفظ الاسم</button>
    `, (m, close) => {
      m.querySelector("#rpSave").addEventListener("click", () => {
        saveCustomPortName(dev.id, portId, m.querySelector("#rpInp").value);
        close();
        probeDevice(dev, true);
      });
    });
  }

  function openBridgeSettingsModal() {
    const cur = getBridgeUrl();
    const demo = isDemoMode();
    showModal(`
      <b style="font-size:18px;display:block;margin-bottom:8px">⚙ بوابة ربط الأجهزة (متوافقة مع الآيفون)</b>
      <div class="dev-lbl" style="font-size:13.5px;line-height:1.6;margin-bottom:10px">
        متصفح Safari على الآيفون يمنع الاتصال المباشر بعناوين الشبكة الداخلية (<span dir="ltr">10.x / 192.168.x</span>). للربط الحي من الآيفون أدخل رابط بوابة <b>HTTPS</b> الخاصة ببرجك (Cloudflare Tunnel أو Worker).
      </div>
      <label class="dev-lbl" style="display:block;margin-bottom:4px">رابط البوابة (HTTPS)</label>
      <input id="brUrl" type="url" dir="ltr" value="${esc(cur)}" placeholder="https://tower-bridge.example.com">
      <button type="button" class="dev-btn" style="width:100%;margin-bottom:8px" id="brSave">حفظ وتحديث الأجهزة</button>
      <button type="button" class="dev-btn" style="width:100%;background:rgba(93,184,240,.16);color:var(--dev-acc)" id="brDemo">${demo ? "إيقاف وضع المعاينة الحية" : "✨ تفعيل وضع المعاينة الحية (تجريبي)"}</button>
    `, (m, close) => {
      m.querySelector("#brSave").addEventListener("click", () => {
        setBridgeUrl(m.querySelector("#brUrl").value);
        close();
        refreshAll(false);
      });
      m.querySelector("#brDemo").addEventListener("click", () => {
        setDemoMode(!demo);
        close();
        renderList();
        refreshAll(false);
      });
    });
  }

  // ==================== دورة حياة التبويب (تحديث كل 2 ثانية + إيقاف عند المغادرة) ====================
  function startPolling() {
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(() => {
      if (isTabVisible && !document.hidden) refreshAll(true);
    }, 2000);
  }

  window.haronWebDevicesOnShow = function () {
    isTabVisible = true;
    ensureShell();
    renderList();
    refreshAll(false);
    startPolling();
    ensureRafLoop();
  };

  window.haronWebDevicesOnHide = function () {
    isTabVisible = false;
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
  };

  // إعادة رسم صور المصغرات عند تبديل الثيم داكن/فاتح
  new MutationObserver(() => {
    if (isTabVisible) {
      document.querySelectorAll("#bentoDevicesHost canvas.dev-thumb, #bentoDevicesHost canvas.dev-thumb-sm").forEach(() => renderList());
    }
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
})();
