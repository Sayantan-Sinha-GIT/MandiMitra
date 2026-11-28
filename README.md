# MandiMitra

*Transparent farmer-to-buyer produce marketplace with real-time bidding, explainable price intelligence, and transporter load pooling. Responsive web application + Flutter Android app.*

---

## Problem & Core Capabilities

Indian smallholders often sell to intermediaries without visibility into competing buyer bids, regional mandi price spreads, or shared transport capacity. MandiMitra connects all four marketplace participants in one auditable platform:

- **Flagship Bidding Engine (`packages/domain/src/bidding.ts`)**: Open auctions, fixed-price lots, and make-offer negotiations with server-authoritative clocks, minimum increments, automatic anti-sniping extensions, FPO/self-bid/IP-collusion checks, partial multi-winner quantity splits, and `<1s` SSE / Durable Object live updates.
- **Explainable Price Intelligence (`packages/domain/src/price-analytics.ts`)**: 7-day & 30-day moving averages, `P25–P75` interquartile spreads, seasonal monthly averages, Fair Price Range blending public mandi records with verified platform deals, threshold price alerts, and explicit `Data as of` attribution.
- **Transporter Load Pooling (`packages/domain/src/load-pooling.ts`)**: Corridor proximity, time-window overlap, capacity fit, and perishability/refrigeration matching with transparent `(weight × distance)` cost-splitting and per-quintal savings without paid routing APIs.
- **Off-Platform Deals & Privacy**: Dual-confirmed deal terms, masked exact pickup/phone numbers until deal confirmation, UPI/Bank/COD payment acknowledgment, pure-TypeScript `%PDF-1.4` deal invoices, deal chat templates, and dispute mediation.
- **BookMyShow-Grade Flutter Android App (`apps/mobile`)**: Material 3 dark/light themes, regional l10n catalog, and a persistent `SharedPreferences` offline action queue for low-connectivity rural areas.

---

## System Architecture

```mermaid
flowchart LR
  Web["Web App (React 19 + Vite + Tailwind v4 + GSAP)"] -->|REST + SSE| API
  Mobile["Flutter Android App (Offline Queue + CustomPainter)"] -->|REST| API
  API["Hono API (apps/api)"] --> Domain["@mandimitra/domain (Bidding, Pooling, Pricing, PDF)"]
  API -->|Production| CF["Cloudflare Workers + AuctionRoomDO + R2 + Cron"]
  API -->|Local Dev / Preview| Local["Node Server + Persistent PGlite Postgres"]
  CF --> Neon["Neon Serverless PostgreSQL"]
```

### Stack & Provider Reasoning
- **Backend & Cloud**: Hono + TypeScript runs identically on Cloudflare Workers (`< 140 KiB` gzipped bundle with `AuctionRoomDO` Durable Objects + R2 + Cron Triggers) and locally via Node + real PostgreSQL (`@electric-sql/pglite`).
- **Auth & Notifications**: Passwordless Email OTP/magic link via **Brevo**, **Google Sign-In** with email account linking, helper-assisted farmer onboarding with recorded consent, and **Firebase Cloud Messaging** device token registration.
- **Zero Paid APIs**: Uses `data.gov.in` Agmarknet open data (with documented reference fallback) and Haversine + `1.28x` Indian corridor road detour math.

---

## Quick Start (Local Full-Stack Preview)

```bash
# 1. Install dependencies
npm install

# 2. Build domain, web frontend, and API server
npm run build

# 3. Run full unit + integration + concurrency test suite
npm test

# 4. Start local preview server (http://localhost:8787)
npm run preview
```

### One-Command Demo Reset
```bash
npm run seed:reset
```

### Seeded Reviewer Demo Accounts (Synthetic `.demo` Data)
| Role | Email | Hub / District |
|---|---|---|
| Farmer / FPO Lead | `farmer@mandimitra.demo` | Lasalgaon, Nashik |
| Farmer Co-Loader | `farmer2@mandimitra.demo` | Pimpalgaon, Nashik |
| Buyer / Trader | `buyer@mandimitra.demo` | Vashi APMC, Navi Mumbai |
| Buyer 2 | `buyer2@mandimitra.demo` | Pune Market Yard |
| Transporter | `transporter@mandimitra.demo` | Nashik Fleet Hub |
| Admin | `admin@mandimitra.demo` | Operations Desk |

---

## Android APK & Flutter Commands

Download the compiled Android release APK directly from `/downloads/mandimitra-v1.apk` when running the server, or build from `apps/mobile`:
```bash
cd apps/mobile
flutter pub get
flutter analyze
flutter test
flutter build apk --release
```

---

## Documentation Index (`/docs/`)
- [DECISIONS.md](docs/DECISIONS.md) — Architecture & product decisions
- [SETUP_CHECKLIST.md](docs/SETUP_CHECKLIST.md) — Step-by-step free-tier setup for Neon, Cloudflare, Brevo, Google OAuth, FCM, and data.gov.in
- [BIDDING_RULES.md](docs/BIDDING_RULES.md) — Auction rules, anti-sniping & concurrency model
- [PRICE_METHODOLOGY.md](docs/PRICE_METHODOLOGY.md) — Agmarknet sourcing, freshness & fair price calculation
- [LOAD_POOLING.md](docs/LOAD_POOLING.md) — Corridor compatibility & weight × distance split math
- [API.md](docs/API.md) & [DATA_MODEL.md](docs/DATA_MODEL.md) — Endpoints and PostgreSQL schema
- [ENGINEERING_HIGHLIGHTS.md](docs/ENGINEERING_HIGHLIGHTS.md) & [DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md)
- [PRIVACY.md](docs/PRIVACY.md) — Data minimization & synthetic demo disclosure
