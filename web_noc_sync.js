// HARON NET PRO — Lightweight NOC Summary Sync & Home Card
// Fetches GET /api/noc/summary with 5-min local cache, silent error handling,
// conditional home summary card, and HARON AI context integration.
(function () {
  "use strict";

  const WORKER = "https://haron-sas4-lic.haronmardin.workers.dev";
  const ENDPOINT = WORKER + "/api/noc/summary";
  const CACHE_KEY = "haron_noc_summary_cache_v1";
  const CACHE_TTL_MS = 5 * 60 * 1000;

  let inFlight = null;

  async function getAgentToken() {
    try {
      if (typeof window.haronGetCloudIdentity === "function") {
        const id = await window.haronGetCloudIdentity();
        if (id && id.token) return String(id.token).trim();
      }
    } catch (_) {}
    try {
      const ls = window.localStorage;
      let tok = ls.getItem("lic_cloud_token") || ls.getItem("cloud_token") || "";
      if (!tok && window.Sas4License && typeof window.Sas4License.getStatus === "function") {
        const st = window.Sas4License.getStatus();
        if (st && st.token) tok = st.token;
      }
      return String(tok || "").trim();
    } catch (_) {
      return "";
    }
  }

  function readCacheRaw() {
    try {
      const raw = window.localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return null;
      return parsed;
    } catch (_) {
      return null;
    }
  }

  function writeCache(summary) {
    try {
      window.localStorage.setItem(
        CACHE_KEY,
        JSON.stringify({ fetchedAt: Date.now(), data: summary })
      );
    } catch (_) {}
  }

  function extractSummary(payload) {
    if (!payload || typeof payload !== "object") return null;
    if (payload.ok === false) return null;

    const s =
      payload.summary && typeof payload.summary === "object"
        ? payload.summary
        : payload.data && typeof payload.data === "object"
          ? payload.data
          : payload;

    if (!s || typeof s !== "object") return null;

    const hasSignal =
      s.healthScore !== undefined ||
      s.score !== undefined ||
      s.health !== undefined ||
      s.towerHealth !== undefined ||
      s.conflictsCount !== undefined ||
      s.criticalAlerts !== undefined ||
      s.alertsCount !== undefined ||
      s.totalDevices !== undefined ||
      s.deviceCount !== undefined ||
      Array.isArray(s.conflicts) ||
      Array.isArray(s.frequencyConflicts) ||
      Array.isArray(s.noisySectors) ||
      Array.isArray(s.sectors) ||
      Array.isArray(s.alerts) ||
      Array.isArray(s.critical) ||
      Array.isArray(s.issues) ||
      Array.isArray(s.topIssues) ||
      Boolean(s.updatedAt || s.syncedAt || s.generatedAt || s.timestamp || s.summaryText);

    return hasSignal ? s : null;
  }

  function pickNum(...vals) {
    for (const v of vals) {
      if (v === undefined || v === null || v === "") continue;
      const n = Number(v);
      if (Number.isFinite(n)) return n;
    }
    return null;
  }

  function getHealthScore(s) {
    if (!s) return null;
    const raw = pickNum(
      s.healthScore,
      s.towerHealth,
      s.score,
      typeof s.health === "number" ? s.health : s.health?.score
    );
    if (raw === null) return null;
    return Math.max(0, Math.min(100, Math.round(raw)));
  }

  function getConflictsCount(s) {
    if (!s) return 0;
    const explicit = pickNum(
      s.conflictsCount,
      s.conflictCount,
      s.freqConflictsCount,
      s.frequencyConflictsCount
    );
    if (explicit !== null) return Math.max(0, Math.round(explicit));
    let count = 0;
    if (Array.isArray(s.frequencyConflicts)) count += s.frequencyConflicts.length;
    else if (Array.isArray(s.conflicts)) count += s.conflicts.length;
    return count;
  }

  function getCriticalCount(s) {
    if (!s) return 0;
    const explicit = pickNum(
      s.criticalAlerts,
      s.criticalCount,
      s.alertsCount,
      s.criticalIssuesCount
    );
    if (explicit !== null) return Math.max(0, Math.round(explicit));
    if (Array.isArray(s.critical)) return s.critical.length;
    if (Array.isArray(s.alerts)) {
      return s.alerts.filter((a) => {
        if (!a || typeof a !== "object") return false;
        const sev = String(a.severity || a.level || "").toLowerCase();
        return !sev || sev === "critical" || sev === "high" || sev === "error" || sev === "danger";
      }).length;
    }
    return 0;
  }

  function parseTimestamp(val) {
    if (!val) return null;
    if (typeof val === "number") {
      return val < 1e12 ? val * 1000 : val;
    }
    const n = Number(val);
    if (Number.isFinite(n) && n > 0) {
      return n < 1e12 ? n * 1000 : n;
    }
    const d = Date.parse(String(val));
    return Number.isFinite(d) ? d : null;
  }

  function formatSyncTime(tsMs) {
    if (!tsMs) return "—";
    const diffMin = Math.floor((Date.now() - tsMs) / 60000);
    if (diffMin < 1) return "الآن";
    if (diffMin < 60) return `منذ ${diffMin} د`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `منذ ${diffHr} س`;
    try {
      return new Date(tsMs).toLocaleString("ar-IQ", {
        month: "numeric",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch (_) {
      return new Date(tsMs).toLocaleDateString();
    }
  }

  function summarizeList(arr, maxItems) {
    if (!Array.isArray(arr) || !arr.length) return "";
    return arr
      .slice(0, maxItems)
      .map((item) => {
        if (typeof item === "string") return item.trim();
        if (!item || typeof item !== "object") return "";
        const name = item.name || item.sector || item.device || item.tower || item.host || item.ip || item.title || "";
        const detail =
          item.reason ||
          item.issue ||
          item.message ||
          item.detail ||
          (item.noise !== undefined ? `noise=${item.noise}` : "") ||
          (item.freq !== undefined ? `freq=${item.freq}` : "") ||
          (item.frequency !== undefined ? `freq=${item.frequency}` : "") ||
          (item.ccq !== undefined ? `ccq=${item.ccq}` : "") ||
          (item.signal !== undefined ? `sig=${item.signal}` : "");
        return [name, detail].filter(Boolean).join(": ");
      })
      .filter(Boolean)
      .join(" | ");
  }

  function getCached() {
    const c = readCacheRaw();
    return c && c.data ? c.data : null;
  }

  function getContextText() {
    const s = getCached();
    if (!s) return "";

    const lines = [];
    const score = getHealthScore(s);
    const conflicts = getConflictsCount(s);
    const critical = getCriticalCount(s);
    const tsMs = parseTimestamp(s.updatedAt || s.syncedAt || s.generatedAt || s.timestamp);

    const headerParts = [];
    if (score !== null) headerParts.push(`درجة صحة الأبراج=${score}%`);
    if (conflicts > 0 || s.conflictsCount !== undefined || Array.isArray(s.conflicts) || Array.isArray(s.frequencyConflicts)) {
      headerParts.push(`تعارضات التردد=${conflicts}`);
    }
    if (critical > 0 || s.criticalAlerts !== undefined || Array.isArray(s.alerts)) {
      headerParts.push(`التنبيهات الحرجة=${critical}`);
    }
    const devTotal = pickNum(s.totalDevices, s.deviceCount, s.devicesTotal);
    const devOnline = pickNum(s.onlineDevices, s.devicesOnline);
    const devOffline = pickNum(s.offlineDevices, s.devicesOffline);
    if (devTotal !== null) headerParts.push(`الأجهزة=${devTotal}`);
    if (devOnline !== null) headerParts.push(`متصلة=${devOnline}`);
    if (devOffline !== null) headerParts.push(`مفصولة=${devOffline}`);
    if (tsMs) headerParts.push(`آخر مزامنة=${formatSyncTime(tsMs)}`);

    if (headerParts.length) {
      lines.push(`ملخص حالة الأبراج وNOC المرفوع: ${headerParts.join("، ")}.`);
    }

    const noisyText = summarizeList(s.noisySectors || s.noiseIssues, 6);
    if (noisyText) lines.push(`سكترات بها نويز/تشويش: ${noisyText}`);

    const conflictText = summarizeList(s.frequencyConflicts || s.conflicts, 6);
    if (conflictText) lines.push(`تعارضات الترددات: ${conflictText}`);

    const sectorText = summarizeList(s.sectors, 8);
    if (sectorText && !noisyText && !conflictText) lines.push(`ملخص السكترات: ${sectorText}`);

    const issuesText = summarizeList(s.topIssues || s.issues || s.alerts || s.critical, 8);
    if (issuesText) lines.push(`أبرز مشاكل وتنبيهات الأجهزة: ${issuesText}`);

    if (typeof s.summaryText === "string" && s.summaryText.trim()) {
      lines.push(`ملاحظات NOC: ${s.summaryText.trim().slice(0, 600)}`);
    }

    return lines.join("\n");
  }

  function renderCard() {
    const card = document.getElementById("bentoNocHomeCard");
    if (!card) return;
    const s = getCached();
    if (!s) {
      card.style.display = "none";
      return;
    }

    const score = getHealthScore(s);
    const conflicts = getConflictsCount(s);
    const critical = getCriticalCount(s);
    const issueTotal = conflicts + critical;
    const tsMs = parseTimestamp(s.updatedAt || s.syncedAt || s.generatedAt || s.timestamp);

    const scoreEl = document.getElementById("bentoNocScore");
    const alertsEl = document.getElementById("bentoNocAlerts");
    const timeEl = document.getElementById("bentoNocSyncTime");
    const badgeEl = document.getElementById("bentoNocBadge");

    if (scoreEl) {
      scoreEl.textContent = score !== null ? `${score}%` : "جاهز";
      if (score !== null) {
        scoreEl.style.color =
          score >= 80
            ? "var(--m-green,#22C55E)"
            : score >= 55
              ? "var(--m-amber,#F59E0B)"
              : "var(--m-red,#EF4444)";
      } else {
        scoreEl.style.color = "var(--m-sky,#38BDF8)";
      }
    }

    if (badgeEl) {
      if (score !== null) {
        badgeEl.style.borderColor =
          score >= 80
            ? "rgba(34,197,94,0.38)"
            : score >= 55
              ? "rgba(245,158,11,0.42)"
              : "rgba(239,68,68,0.42)";
        badgeEl.style.background =
          score >= 80
            ? "rgba(34,197,94,0.12)"
            : score >= 55
              ? "rgba(245,158,11,0.14)"
              : "rgba(239,68,68,0.14)";
      }
    }

    if (alertsEl) {
      if (conflicts > 0 && critical > 0) {
        alertsEl.textContent = `${conflicts} تعارض · ${critical} حرج`;
        alertsEl.style.color = "var(--m-red,#EF4444)";
      } else if (conflicts > 0) {
        alertsEl.textContent = `${conflicts} تعارض تردد`;
        alertsEl.style.color = "var(--m-amber,#F59E0B)";
      } else if (critical > 0) {
        alertsEl.textContent = `${critical} تنبيه حرج`;
        alertsEl.style.color = "var(--m-red,#EF4444)";
      } else {
        alertsEl.textContent = issueTotal === 0 ? "لا توجد تنبيهات حرجة" : `${issueTotal} تنبيه`;
        alertsEl.style.color = "var(--m-green,#22C55E)";
      }
    }

    if (timeEl) {
      timeEl.textContent = tsMs ? `آخر مزامنة: ${formatSyncTime(tsMs)}` : "ملخص NOC متاح";
    }

    card.style.display = "flex";
  }

  async function fetchSummary(opts) {
    const force = Boolean(opts && opts.force);
    const cached = readCacheRaw();
    if (!force && cached && cached.fetchedAt && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
      renderCard();
      return cached.data || null;
    }

    if (inFlight) return inFlight;

    inFlight = (async () => {
      try {
        if (typeof navigator !== "undefined" && navigator.onLine === false) {
          return cached ? cached.data : null;
        }
        if (typeof window.haronIsLicenseAllowed === "function" && !(await window.haronIsLicenseAllowed())) {
          return null;
        }
        const token = await getAgentToken();
        if (!token) return cached ? cached.data : null;

        const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
        const timer = ctrl ? setTimeout(() => ctrl.abort(), 8000) : null;

        const res = await fetch(ENDPOINT, {
          method: "GET",
          headers: { Authorization: "Bearer " + token },
          cache: "no-store",
          signal: ctrl ? ctrl.signal : undefined,
        }).finally(() => {
          if (timer) clearTimeout(timer);
        });

        if (!res.ok) return cached ? cached.data : null;
        const json = await res.json().catch(() => null);
        const summary = extractSummary(json);

        if (summary) {
          writeCache(summary);
          renderCard();
          try {
            window.dispatchEvent(new CustomEvent("haron:noc-updated", { detail: summary }));
          } catch (_) {}
          return summary;
        }
        return cached ? cached.data : null;
      } catch (_) {
        // Silent ignore by design — never disrupt UI on network/server failure.
        return cached ? cached.data : null;
      } finally {
        inFlight = null;
      }
    })();

    return inFlight;
  }

  window.HaronNocSync = {
    getCached,
    getContextText,
    fetchSummary,
    renderCard,
  };

  function boot() {
    renderCard();
    setTimeout(() => fetchSummary({ force: false }), 1800);

    window.addEventListener("online", () => {
      setTimeout(() => fetchSummary({ force: false }), 1200);
    });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        fetchSummary({ force: false });
      }
    });
    setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchSummary({ force: false });
      }
    }, CACHE_TTL_MS);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
