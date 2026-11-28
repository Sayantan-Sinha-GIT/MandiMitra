# MandiMitra Project State

- **Workflow Status**: READY FOR MY REVIEW
- **Last Updated**: 2026-11-28T15:10:00+05:30
- **Preview URL**: http://localhost:8787
- **Database**: Live Neon Cloud Postgres (`patient-waterfall-76179976`, `aws-ap-southeast-1`, Postgres 17)
- **Visual Direction**: Deccan Trading Floor / Architectural Commodity Exchange (Volcanic Obsidian `#0A0908` + Electric Vermilion `#FF572E` dark theme; Mineral Stone `#F4F1EA` + Iron-Oxide Vermilion `#B82E0F` light theme; `Bricolage Grotesque`, `Hanken Grotesk`, `Azeret Mono`)

## Completed Milestones
1. **Cloud Database Provisioned & Live**: Neon Cloud Postgres (`patient-waterfall-76179976`, `mandimitra`) migrated (`0001..0003`) and baseline-seeded via `npm run seed --workspace=apps/api`.
2. **Real Identity, Email & Push Providers Wired**:
   - **Firebase Auth Google Sign-In** (`mandimitra-prod-2026`): Web popup sign-in verified via `identitytoolkit.googleapis.com` / `tokeninfo`, automatic verified-email account linking, and Android `google-services.json` provisioned (`com.mandimitra.app`).
   - **Brevo Transactional Email**: Verified live sender & API delivery (`POST /api/v1/auth/otp/request` to owner inbox returned HTTP 200 `delivered: true` with real `messageId`) + deal summary notifications.
   - **Firebase Web Push (VAPID)**: Browser VAPID public key + service worker (`apps/web/public/firebase-messaging-sw.js`) active on `/notifications`; server-side FCM HTTP v1 RS256 OAuth2 signer implemented (`FCM_SERVICE_ACCOUNT_JSON` optional).
   - **Demo Chrome Removed**: Demo account quick-login cards and demo-reset chrome removed from `/auth`, header, footer, dashboards, and admin console; `/api/v1/auth/demo-login` returns HTTP `403` when `ENABLE_DEMO_ACCOUNTS=false`.
3. **Motion & Design Direction**: `Lenis` inertia smooth scroll + laser scroll progress (`SmoothScrollController.tsx`), theme-reactive 3D corridor topography canvas (`HeroTopographyCanvas.tsx`), GPU-composited `.cinema-sheen` / `.cinema-scanline` / `.ken-burns-active`, Sticky Split-Screen Director Stage, and 3D Freight Workbench.
4. **Verification Passed**:
   - Static hygiene (`STATIC_HYGIENE_CLEAN`) and Impeccable detector (`[]`)
   - `npm run typecheck && npm run build && npm test`: `14/14` domain tests + `8/8` API tests passed
   - `node scripts/e2e-browser-smoke.mjs`: exited 0 (`0` runtime errors, confirmed `demoGateStatus: 403`, real Google & Brevo UI, public market routes)
   - `node scripts/validation/visual-qa-audit.mjs`: `56,147` assertions across `23` routes, `4` viewports, `162` screenshots (`Critical: 0 | High: 0 | Medium: 0 | Runtime Errors: 0`)
   - Eyes-on `read_file` inspection of `home`, `auth`, and `mobile` captures across Dark, Light, scroll mid-fold, and `390x844` mobile
