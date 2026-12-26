# HARON NET PRO — Web & iOS PWA (`HARON-NET-SAS4-WEB`)

## HARON NET Ecosystem Context (5 Repositories)
- **`haron-worker`** (Backend): Cloudflare Workers (`v2.6-p1`) + D1 (9 relational tables + `kv_store` Dual-Write) + R2 (`haron-net-assets`, daily backups & blobs) + KV (edge cache) + FCM/WebPush/WhatsApp.
- **`HARON_NET_SAS4`** (Agent Android App — HARON NET PRO): Kotlin app built via GitHub Actions.
- **`HARON-NET-SAS4-WEB`** (Agent Web / iOS PWA): Static JS/HTML hosted on GitHub Pages.
- **`HARON_NET`** (Subscriber Android App): Kotlin/Compose app built via GitHub Actions.
- **`haron_net_site`** (Landing Site + Subscriber Web Portal `sub/`): Static site hosted on GitHub Pages.

## Global Non-Negotiable Rules
1. **Token Efficiency:** Never read huge files in full. Use search/grep and open only the exact targeted file or line range.
2. **Backwards Compatibility:** Production has active agents and thousands of subscribers; never break existing API contracts with `haron-worker` (`https://haron-sas4-lic.haronmardin.workers.dev`).
3. **Security:** Never hardcode secrets, tokens, or `ADMIN_SECRET`. Owner admin access remains portable across devices (gated by `ADMIN_SECRET` + standard device biometric/PIN; do NOT bind owner access to single-device hardware-only keys).
4. **Approval Gate:** Summarize diffs and verification results before any `git commit` or `git push`.


## Architecture & Key Files
- **`index.html` & `manifest.json`:** Main RTL PWA shell and script loader (uses `?v=` query cache-busters).
- **`version.json`, `web_pwa_updater.js`, `bump_web_version.py`:** Smart PWA auto-updater banner (especially for iOS Safari) + lightweight web error telemetry (`platform: "web"` → `/api/telemetry/crash`).
- **`push-sw.js`:** Push-only Service Worker — **ZERO CACHING** by design. Never add fetch caching here.
- **`web_debts_sync.js`:** Offline-first LWW debt engine (`/api/debts/sync`) with `online` + `visibilitychange` reconnect flush and smart IQD thousands input (`HaronSmartAmount`).
- **`web_atomic_cache.js` & `web_portal_isolation.js`:** Atomic dashboard snapshot cache & generation guard matching Android behavior.
- **`web_export_engine.js` & `web_pro_suite.js`:** Arabic CSV/Excel export & printable PDF reports.
- **`license.js`, `app.js`, `details.js`, `ftth.js`, `earthlink.js`, `ram_radius.js`, `web_profile_sync.js`, `web_push_client.js`, `web_auto_switches.js`:** Core portal clients, licensing, encrypted sync, and push.

## Verification Rules
1. Run `node --check <modified_file.js>` on every edited JS file.
2. Whenever modifying JS/CSS loaded by `index.html`, update its `?v=` query string and run `python3 bump_web_version.py` so installed iOS/Web PWAs receive the update banner immediately.
