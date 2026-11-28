# MandiMitra Operational Runbooks, Load Test & Restore Drill

## 1. Incident Runbooks
- **Brevo Daily Quota >= 80% (`brevoNearCapAlert: true`)**: Digest emails defer automatically (`deferred_quota` in `outbound_email_log`) while OTP verification emails remain active. Verify sender domain SPF/DKIM/DMARC in Brevo dashboard or increase daily plan if sustained >300 signups/day.
- **Agmarknet API Unavailable (`data.gov.in`)**: `/api/v1/prices/ingest` logs `partial` run cleanly and preserves existing verified APMC history alongside explicit `Data-as-of` badge—never displaying stale prices as live.
- **Dead Push Tokens (`UNREGISTERED` / `NOT_FOUND`)**: `apps/api/src/services/notify.ts` automatically deletes stale `device_tokens` rows during FCM v1 dispatch.
- **Auction Clock Integrity**: `AuctionRoomDO` + Cloudflare 5-minute Cron (`scheduled()` logged in `job_runs`) close expired auctions using server UTC timestamps (`NOW()`).

## 2. Database Backup & Restore Verification Drill
Executed via `node scripts/restore-drill.mjs`:
- Verified schema migrations `0001..0004`, JSON logical snapshot export (`crop_catalog`, `markets`, `users`, `buyer_demands`, `platform_settings`), `TRUNCATE ... CASCADE`, clean snapshot restore, and strict row integrity assertions (`EXIT 0`).

## 3. Concurrency & Load Test Budget
Executed via `node scripts/load-test.mjs` (`CONCURRENCY=20`, `TOTAL_REQUESTS=400` across `/health`, `/api/v1/catalog/crops`, `/api/v1/listings`, `/api/v1/prices/trends`, `/api/v1/demands`):
- Observed local/Neon benchmark: `3.06s` total, `130.5 req/s`, `p50: 92.1ms`, `p95: 289.3ms`, `p99: 514.8ms`, `0` HTTP 5xx errors, `0` HTTP 4xx errors.
