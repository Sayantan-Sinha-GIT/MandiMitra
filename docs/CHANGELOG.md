# Changelog

## [1.0.0] - 2026-11-28
### Added
- Full-stack MandiMitra agricultural marketplace (Packages: `@mandimitra/domain`, API: `@mandimitra/api`, Web: `@mandimitra/web`, Mobile: Flutter Android).
- Pure production database initialization (`MIGRATION_0001..0004`) starting clean of synthetic users, lots, or deals while provisioning standardized APMC catalog, Agmarknet price baseline, and operational settings.
- Real Passwordless Brevo Email OTP + magic link verification with per-email/per-IP rate limits, priority quota reservation (80% digest deferral threshold), bounce/unsubscribe suppression webhook, and plain-text fallbacks.
- Real Firebase Google Sign-In (`mandimitra-prod-2026`) + automatic verified-email account linking + DPDP privacy controls (`POST /auth/logout-all`, `GET /auth/export`, `DELETE /auth/account`, `POST /auth/consent`).
- Buyer Demand Posts + Farmer Offer matching (`/api/v1/demands`) creating confirmed commercial deals with transparent commission computation (`commission_bps`).
- Razorpay Order + HMAC-SHA256 Webhook verification (`/api/v1/payments/orders`, `/webhook/razorpay`, idempotent `webhook_events`), release/refund audit trails, and fallback direct settlement transparency.
- Admin System Status & Free-Tier Telemetry dashboard (`/admin`), post-KYC verification document purging, Support Ticket endpoint (`/api/v1/support/tickets`), App Version gate, `security.txt`, `robots.txt`, `sitemap.xml`, and compliance pages (`/privacy`, `/terms`, `/refunds`, `/delete-account`, `/help`).
- Multilingual UI switcher supporting English, Hindi, and Bengali (`en` / `hi` / `bn`), dual Cloudflare Workers + Neon Postgres Staging & Production environments, load-test harness, and backup-restore drill.
