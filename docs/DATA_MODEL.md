# MandiMitra Data Model Overview

Migrations live in `database/migrations/` (`0001_core_users_auth.sql`, `0002_listings_bidding_deals.sql`, `0003_prices_logistics_admin.sql`) and run identically on Neon PostgreSQL and local PGlite.

## Entity Relationship Summary
- **Identity & Trust**: `users` -> `fpo_members` (member harvest shares), `auth_otp_tokens`, `sessions`, `device_tokens`, `notification_preferences`.
- **Marketplace & Bidding**: `crop_catalog` + `markets` -> `listings` (coarse `coarse_lat/lng`, `exact_pickup_address` gated behind deal confirmation) -> `bids` (unique `(listing_id, idempotency_key)`) -> `bid_audit_log` (append-only clock/bid events) -> `deals` -> `messages`, `ratings`, `disputes`.
- **Price Intelligence**: `mandi_prices` (`UNIQUE(crop_id, market_id, recorded_date)`), `price_ingestion_runs` (freshness tracking), `price_alerts`.
- **Logistics & Governance**: `transporter_routes`, `load_requests`, `transport_bookings` (with JSON milestone history and cost-split breakdown), `notifications`, `announcements`, `reports`, `admin_audit_logs`.
