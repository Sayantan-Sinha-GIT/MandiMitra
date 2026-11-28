# MandiMitra REST & Real-Time API Reference

Base URL: `http://localhost:8787` (local) or your deployed Cloudflare Worker origin.

## Health & Catalog
- `GET /health` — DB connectivity, uptime, latest price ingestion date & source.
- `GET /api/v1/catalog/crops` — Active standardized crops, units, quality grades, perishability flags.
- `GET /api/v1/catalog/markets` — Tracked APMC markets with coordinates.
- `GET /api/v1/announcements` — Active admin market advisories.

## Authentication & Profiles
- `POST /api/v1/auth/otp/request` — Request 6-digit email OTP + magic link (rate limited: 3 per 10m).
- `POST /api/v1/auth/otp/verify` — Verify OTP or magic token (max 5 attempts, 10m expiry) -> issues JWT + rotating refresh token.
- `POST /api/v1/auth/google` — Verify Google ID token & auto-link matching email accounts.
- `POST /api/v1/auth/demo-login` — One-click login for seeded `.demo` reviewer accounts.
- `POST /api/v1/auth/refresh`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/sessions`, `DELETE /api/v1/auth/sessions/:id`.
- `GET /api/v1/auth/me`, `PATCH /api/v1/auth/profile`, `POST /api/v1/auth/verification/submit`.
- `POST /api/v1/auth/helper-onboard` — FPO/admin assisted farmer registration with recorded consent.

## Listings, Uploads & Real-Time Bidding
- `POST /api/v1/uploads` & `GET /api/v1/uploads/:id?exp=...&sig=...` — Magic-byte validated produce image upload (5 MB max) & HMAC-signed retrieval.
- `GET /api/v1/listings` — Filter by `cropId`, `saleMode`, `status`, `state`, `q`, `lat/lng/radiusKm`, `sort` (returns coarse location only).
- `GET /api/v1/listings/:id` — Detailed lot view, Fair Price Band, bid ladder (anonymized per listing rules), and audit trail.
- `POST /api/v1/listings` — Create listing (`farmer`/`admin`).
- `POST /api/v1/listings/:id/bids` — Transactional bid placement (`SELECT ... FOR UPDATE`, idempotency key, anti-sniping extension, SSE push).
- `POST /api/v1/listings/bids/:bidId/retract`, `POST /api/v1/listings/bids/:bidId/counter`.
- `POST /api/v1/listings/:id/accept` — Accept winning bid(s) with single or multi-winner partial quantity allocation -> creates deals.
- `GET /api/v1/auctions/:id/stream` — Real-time Server-Sent Events (SSE) stream (`bid_placed`, `auction_extended`, `bid_accepted`).

## Price Intelligence, Load Pooling, Deals & Admin
- `GET /api/v1/prices/trends`, `GET /api/v1/prices/fair-range`, `GET/POST/DELETE /api/v1/prices/alerts`, `POST /api/v1/prices/ingest`.
- `GET/POST /api/v1/logistics/routes`, `GET/POST /api/v1/logistics/loads`, `GET /api/v1/logistics/pool-matches`, `POST /api/v1/logistics/bookings`, `PATCH /api/v1/logistics/bookings/:id/status`.
- `GET /api/v1/deals`, `GET /api/v1/deals/:id`, `POST /api/v1/deals/:id/confirm`, `POST /api/v1/deals/:id/confirm-payment`, `GET /api/v1/deals/:id/invoice.pdf`, `GET/POST /api/v1/deals/:id/messages`, `POST /api/v1/deals/:id/rate`.
- `GET/POST /api/v1/disputes`, `GET/POST /api/v1/notifications/*`, `GET/POST /api/v1/admin/*`.
