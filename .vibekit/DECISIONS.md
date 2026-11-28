# Project Architecture & Design Decisions

Record major stack, provider, security, and visual direction choices here. Synced with `docs/DECISIONS.md`.

## 1. Monorepo & Shared Business Logic (`DEC-01`)
- **Decision**: npm workspaces monorepo (`packages/domain`, `apps/api`, `apps/web`) plus `apps/mobile` (Flutter) and `database/migrations`.
- **Reasoning**: Isolates pure bidding, load-pooling cost-split, price analytics, and PDF invoice generation in `packages/domain` so both the backend API, automated test suite, and frontend live calculators run identical math without duplication.

## 2. Backend Runtime & Database Parity (`DEC-02`)
- **Decision**: Hono TypeScript API supporting two entrypoints over one shared route handler (`apps/api/src/app.ts`):
  1. **Cloudflare Workers** (`src/worker.ts`) using `@neondatabase/serverless` (HTTP + request-scoped WebSocket transactions), `AuctionRoomDO` Durable Objects for real-time bidding rooms, R2 bucket for signed produce photos, and Cron Triggers for auction closing/alerts/re-matching.
  2. **Local Full-Stack Server** (`src/local-server.ts`) using `@electric-sql/pglite` (real PostgreSQL persisted in `.data/mandimitra-pg/`) with serialized mutex transactions when `DATABASE_URL` is absent, plus serving `apps/web/dist` and `/downloads/mandimitra-v1.apk` on `http://localhost:8787`.
- **Reasoning**: Gives reviewers a zero-setup, real PostgreSQL transactional environment locally while keeping the exact same SQL migrations and Hono codebase deployable to Cloudflare Workers + Neon free tiers (`< 3 MiB` gzipped worker bundle by keeping `pglite` and `node:fs` strictly outside `worker.ts`).

## 3. Real-Time Bidding Architecture (`DEC-03`)
- **Decision**: Server-Sent Events (SSE) stream (`/api/v1/auctions/:id/stream`) backed by an in-memory `EventHub` locally and `AuctionRoomDO` Durable Object in Cloudflare Workers, paired with server-authoritative PostgreSQL `SELECT ... FOR UPDATE` row locks and idempotency keys.
- **Reasoning**: SSE works over standard HTTP/2 on Cloudflare Workers free tier, handles auto-reconnect natively in browsers, propagates bid and anti-sniping extension events in `< 1s`, and prevents client clocks or concurrent bids from ever corrupting auction state.

## 4. Authentication & Helper-Assisted Farmer Onboarding (`DEC-04`)
- **Decision**: Passwordless Email OTP + magic link via Brevo HTTP v3 API (`POST /v3/smtp/email`), Google Sign-In ID-token verification with automatic email linking, HMAC-SHA256 signed JWT access tokens + rotating refresh tokens stored in `sessions`, plus **Helper-Assisted Onboarding** where verified FPO leads/field agents register farmers with explicit recorded consent flags and audit trails.
- **Reasoning**: Avoids password fatigue for farmers, works within Brevo's free tier, supports local verification via a dev OTP preview badge (never returned in production), and directly addresses low-end phone / limited-email rural onboarding without paid SMS OTP gateways.

## 5. Geospatial Distance & Load Pooling (`DEC-05`)
- **Decision**: Use indexed `(coarse_lat, coarse_lng)` columns with standard SQL Haversine bounding queries + `1.28x` Indian road-corridor detour multiplier (`estimateRoadKm`) using free OpenStreetMap/district coordinates.
- **Reasoning**: Zero dependency on paid routing APIs (Google Maps Distance Matrix / Mapbox), works identically on Neon and PGlite without requiring PostGIS extensions, and produces transparent, explainable weight × distance cost-splits.

## 6. Price Data Sourcing & Freshness (`DEC-06`)
- **Decision**: Ingestion pipeline fetches live `data.gov.in` Agmarknet wholesale records when `DATA_GOV_IN_API_KEY` is configured and gracefully runs a documented synthetic Agmarknet reference pipeline otherwise, tagging every chart and Fair Price Range with `dataAsOf`, `sourceLabel`, and an explicit stale warning if `> 48h`.
- **Reasoning**: Satisfies PRD Section 4.4 strictly—never presents seeded/stale data as live.

## 7. Visual Direction (`DEC-07`)
- **Decision**: Because `MandiMitra_PRD.md` marks UI/UX out of scope and delegates to VibeKit preferences, full `UI-UX Preferences.txt` and `core/UI_UX_PREFERENCES.md` apply: **Monsoon Obsidian & Harvest Emerald** flagship editorial aesthetic (`Outfit` display, `Plus Jakarta Sans` UI, `JetBrains Mono` live tabular figures), living Canvas trade-corridor topography, GSAP ScrollTrigger depth + opaque sticky story chapters, live interactive pooling calculator, crisp `1440px-1920px` proportions, Dark & Light themes, and BookMyShow-grade Flutter mobile UX.
