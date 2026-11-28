# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Farmers and Farmer Producer Organizations (FPOs):** Agricultural producers across Indian districts listing graded harvests (produce lots), setting reserve prices, managing collective FPO member revenue shares, monitoring real-time competitive bids, and booking shared truck capacity to APMC markets.
- **Wholesale Buyers and Produce Traders:** Regional and export produce buyers benchmarking fair APMC market bands, participating in real-time anti-sniping auctions, accepting partial or split-lot allocations, confirming direct settlements, and downloading tax-ready PDF invoices.
- **Fleet Transporters:** Regional corridor vehicle operators (including cold-chain reefer trucks) publishing open route capacity, matching pooled small-farm loads, and updating pickup-to-delivery milestones.
- **Platform Moderators and Admins:** Operations leads overseeing KYC verification queues, mediating trade disputes, ingesting Agmarknet/reference mandi data, publishing market advisories, and auditing transaction ledgers.

## Product Purpose

MandiMitra connects Indian farmers, FPO collectives, wholesale buyers, and freight transporters on a unified produce exchange with server-authoritative auctions, transparent APMC price intelligence, and weight-by-distance pooled transport without middleman opacity.

## Positioning

- **Transactional Server-Clocked Auctions:** PostgreSQL row-locked bidding (`SELECT ... FOR UPDATE`), idempotency keys, anti-sniping extensions on late bids, and multi-winner partial fills replace informal phone negotiation.
- **Explainable Price Intelligence:** Transparent 7-day and 30-day simple moving averages, interquartile P25 to P75 fair price bands, and Data-as-of source attribution without black-box predictive claims.
- **Weight-by-Distance Pooled Freight:** Deterministic Haversine corridor geometry with a 1.28x road-detour factor lets smallholder harvests share single trucks and split freight costs proportionally.
- **Non-Escrow Commercial Clarity:** MandiMitra records commercial terms, counterparty confirmations, and PDF 1.4 invoices while settlements occur directly off-platform via agreed UPI, bank transfer, or cash on delivery.

## Operating Context

- Full-stack workspace built with React 19, Vite, Tailwind CSS v4, GSAP ScrollTrigger, Recharts, Hono REST + SSE APIs, PostgreSQL (`@neondatabase/serverless` / PGlite local parity), and a companion Flutter Android application (`.apk` built and served locally).
- Operates cleanly in both Dark and Light modes with full keyboard and mobile (`390px`) accessibility.

## Capabilities and Constraints

- 14+ web routes covering the open exchange floor (`/`), live auction catalog (`/auctions`), real-time SSE auction rooms (`/auctions/:id`), mandi price analytics (`/prices`), pooled corridor freight (`/logistics`), four dedicated role consoles (`/farmer`, `/buyer`, `/transporter`, `/admin`), deal rooms + PDF receipts (`/deals`, `/deals/:id`), notifications (`/notifications`), auth + KYC (`/auth`), and guided demo workflows (`/demo-guide`).
- Coarse location privacy hides exact pickup gate coordinates until deal terms are confirmed.
- Uses synthetic `.demo` accounts clearly marked for local demonstration alongside OTP and Google account flows.

## Evidence on Hand

- Seeded agricultural catalog, 90-day APMC price series, live auctions (`lst-onion-live`, `lst-tomato-snipe`), active corridor routes (`Nashik` to `Vashi APMC Mumbai`), six generated editorial photographs under `apps/web/public/images/`, and compiled Android APK at `apps/web/public/downloads/mandimitra-v1.apk`.
- No fabricated external customer testimonials, press quotes, or unverifiable scale claims.

## Product Principles

1. **Verifiable Fairness Over Hype:** Every price band, bid extension, and freight split exposes the exact math and timestamp behind the number.
2. **Immediate Discoverability:** Open auctions, price spreads, pooled logistics savings, and role entry points are visible right away without burying core mechanics.
3. **Resilient Operational Clarity:** From dawn field uploads to multi-bidder auction closes, interfaces keep density disciplined, numbers tabular, and every control functional.
