# MandiMitra Project State

- **Workflow Status**: DEPLOYED
- **Last Updated**: 2026-11-28T19:00:00+05:30
- **Production URL**: https://mandimitra.srimantasutapa123.workers.dev
- **Staging URL**: https://mandimitra-staging.srimantasutapa123.workers.dev
- **GitHub Repo**: https://github.com/Sayantan-Sinha-GIT/MandiMitra
- **Release APK**: https://github.com/Sayantan-Sinha-GIT/MandiMitra/releases/tag/v1.0.0
- **Visual Direction**: Deccan Trading Floor / Architectural Commodity Exchange (Dark `#0A0908` / `#FF572E`, Light `#F4F1EA` / `#B82E0F`)

## Live Deployed Architecture
1. **Production Environment (`mandimitra`)**: Connected to Neon Postgres `main` branch (`br-weathered-cell-bire2s1l`, pure catalog start: `0` fake users/listings/deals, `10` standardized crops, `8` APMC hubs, `platform_settings` configured), Brevo SMTP email API, Firebase Google Sign-In (`mandimitra-prod-2026` with live Workers domains authorized), Web Push VAPID config, DPDP privacy/export/deletion flows, and Cloudflare SQLite Durable Objects (`AuctionRoomDO`) + Edge `ASSETS` (`148.46 KiB` gzipped Worker).
2. **Staging Environment (`mandimitra-staging`)**: Connected to isolated Neon Postgres `staging` branch (`br-shy-glitter-biostvz1`) with staging test fixtures (`7` users, `8` listings, `2` deals) for pre-release testing.
3. **Verifications Completed**:
   - `@mandimitra/domain`: `14/14` passed
   - `@mandimitra/api`: `9/9` passed (concurrency, HMAC webhooks, bounce suppression, DPDP erasure, pure catalog start)
   - `scripts/restore-drill.mjs`: passed (`RESTORE_DRILL_PASSED`)
   - `scripts/load-test.mjs`: passed (`400` requests, `130.5 req/s`, `p50: 92.1ms`, `p95: 289.3ms`, `0` errors)
   - `scripts/e2e-browser-smoke.mjs`: passed against both localhost and live Production HTTPS
   - `scripts/validation/visual-qa-audit.mjs`: passed cleanly (`73,078` assertions across `27` routes locally + live Production verification)
   - `scripts/validation/check-quality.mjs --mode release --require-visual`: `QUALITY GATE: READY`
