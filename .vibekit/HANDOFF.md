# MandiMitra Handoff

## Preview Server
- **Local Preview**: http://localhost:8787 (`apps/api/dist/local-server.js` daemon connected to live Neon Cloud Postgres `patient-waterfall-76179976` + freshly built `apps/web/dist`)
- **Stop Rule Respected**: Stopped cleanly at local preview (`READY FOR MY REVIEW`). No deployment or git push executed.

## Connected Providers & Optional Env Keys
- **Neon Cloud Postgres**: Connected (`neonPostgres: true`), migrations `0001..0003` and production baseline applied (`ENABLE_DEMO_ACCOUNTS=false`).
- **Firebase Authentication (`mandimitra-prod-2026`)**: Google OAuth enabled; `localhost` authorized; Web SDK + Android `apps/mobile/android/app/google-services.json` configured (`googleSignIn: true`).
- **Brevo Transactional Email**: Live verified sender (`brevoEmail: true`), verified OTP dispatch (`messageId` returned with HTTP 200).
- **Firebase Cloud Messaging (Web Push)**: Client VAPID key & `firebase-messaging-sw.js` live; optional `FCM_SERVICE_ACCOUNT_JSON` can be pasted into `.env.local` if full server-side HTTP v1 push fan-out is desired (`fcmPush: false` until set).
- **data.gov.in Agmarknet Live Sync**: Optional `DATA_GOV_API_KEY` can be set in `.env.local` if live Agmarknet sync beyond the seeded reference dataset is desired (`agmarknetLive: false` until set).

## Verification Summary
- `npm run typecheck && npm run build && npm test`: passed (`14/14` domain tests, `8/8` API tests)
- `node scripts/e2e-browser-smoke.mjs`: passed (`0` runtime errors)
- `node scripts/validation/visual-qa-audit.mjs`: passed (`56,147` assertions, `23` routes, `4` viewports, `162` screenshots; `Critical: 0 | High: 0 | Medium: 0 | Runtime Errors: 0`)
- `node scripts/validation/check-quality.mjs --mode preview --require-visual`: `QUALITY GATE: READY`
