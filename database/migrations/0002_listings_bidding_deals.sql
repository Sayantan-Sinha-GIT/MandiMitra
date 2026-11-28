-- 0002_listings_bidding_deals.sql
-- Crops, APMC markets, produce listings, real-time bidding, audit trail, deals, chat, ratings, disputes, signed uploads

CREATE TABLE IF NOT EXISTS crop_catalog (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL,
  default_unit TEXT NOT NULL DEFAULT 'quintal',
  grades_json TEXT NOT NULL DEFAULT '["A","B","FAQ"]',
  perishable BOOLEAN NOT NULL DEFAULT FALSE,
  image_url TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS markets (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  district TEXT NOT NULL,
  state TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS uploaded_files (
  id TEXT PRIMARY KEY,
  uploader_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  storage_key TEXT NOT NULL,
  data_base64 TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS listings (
  id TEXT PRIMARY KEY,
  farmer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  crop_id TEXT NOT NULL REFERENCES crop_catalog(id),
  variety TEXT NOT NULL,
  grade TEXT NOT NULL,
  quantity DOUBLE PRECISION NOT NULL CHECK (quantity > 0),
  available_qty DOUBLE PRECISION NOT NULL CHECK (available_qty >= 0),
  unit TEXT NOT NULL DEFAULT 'quintal',
  harvest_date TEXT NOT NULL,
  pickup_village TEXT NOT NULL,
  pickup_district TEXT NOT NULL,
  pickup_state TEXT NOT NULL,
  coarse_lat DOUBLE PRECISION NOT NULL,
  coarse_lng DOUBLE PRECISION NOT NULL,
  exact_pickup_address TEXT NOT NULL DEFAULT '',
  photos_json TEXT NOT NULL DEFAULT '[]',
  sale_mode TEXT NOT NULL CHECK (sale_mode IN ('open_auction', 'fixed_price', 'make_offer')),
  reserve_price DOUBLE PRECISION NOT NULL CHECK (reserve_price > 0),
  min_increment DOUBLE PRECISION NOT NULL DEFAULT 25 CHECK (min_increment >= 0),
  current_highest_bid DOUBLE PRECISION,
  highest_bidder_id TEXT REFERENCES users(id),
  anonymize_bids BOOLEAN NOT NULL DEFAULT TRUE,
  status TEXT NOT NULL DEFAULT 'live' CHECK (status IN ('draft', 'live', 'bidding_closed', 'sold', 'expired', 'cancelled')),
  closes_at TIMESTAMPTZ NOT NULL,
  anti_snipe_window_sec INTEGER NOT NULL DEFAULT 120,
  anti_snipe_extension_sec INTEGER NOT NULL DEFAULT 180,
  extension_count INTEGER NOT NULL DEFAULT 0,
  max_extensions INTEGER NOT NULL DEFAULT 5,
  fpo_pool_shares_json TEXT DEFAULT '[]',
  description TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_listings_status_crop ON listings(status, crop_id, closes_at);
CREATE INDEX IF NOT EXISTS idx_listings_geo ON listings(coarse_lat, coarse_lng);

CREATE TABLE IF NOT EXISTS bids (
  id TEXT PRIMARY KEY,
  listing_id TEXT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  buyer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  price_per_unit DOUBLE PRECISION NOT NULL CHECK (price_per_unit > 0),
  quantity DOUBLE PRECISION NOT NULL CHECK (quantity > 0),
  pickup_terms TEXT NOT NULL DEFAULT 'Farm gate pickup within 48h',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'outbid', 'accepted', 'partially_accepted', 'rejected', 'retracted', 'countered')),
  counter_price DOUBLE PRECISION,
  counter_note TEXT DEFAULT '',
  idempotency_key TEXT,
  ip_hash TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(listing_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_bids_listing_rank ON bids(listing_id, price_per_unit DESC, created_at ASC);

CREATE TABLE IF NOT EXISTS bid_audit_log (
  id TEXT PRIMARY KEY,
  listing_id TEXT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  bid_id TEXT,
  actor_id TEXT NOT NULL REFERENCES users(id),
  event_type TEXT NOT NULL,
  payload_json TEXT NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS deals (
  id TEXT PRIMARY KEY,
  listing_id TEXT NOT NULL REFERENCES listings(id),
  bid_id TEXT REFERENCES bids(id),
  farmer_id TEXT NOT NULL REFERENCES users(id),
  buyer_id TEXT NOT NULL REFERENCES users(id),
  quantity DOUBLE PRECISION NOT NULL CHECK (quantity > 0),
  unit TEXT NOT NULL,
  price_per_unit DOUBLE PRECISION NOT NULL CHECK (price_per_unit > 0),
  total_amount DOUBLE PRECISION NOT NULL CHECK (total_amount > 0),
  pickup_window TEXT NOT NULL DEFAULT 'Within 48 hours of confirmation',
  payment_method TEXT NOT NULL DEFAULT 'upi' CHECK (payment_method IN ('upi', 'bank_transfer', 'cod')),
  status TEXT NOT NULL DEFAULT 'pending_confirmation' CHECK (status IN ('pending_confirmation', 'confirmed', 'completed', 'disputed', 'cancelled')),
  farmer_confirmed BOOLEAN NOT NULL DEFAULT TRUE,
  buyer_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  payment_farmer_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  payment_buyer_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  contact_shared BOOLEAN NOT NULL DEFAULT FALSE,
  invoice_number TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_deals_parties ON deals(farmer_id, buyer_id, status);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  deal_id TEXT NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES users(id),
  body TEXT NOT NULL,
  template_key TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ratings (
  id TEXT PRIMARY KEY,
  deal_id TEXT NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  from_user_id TEXT NOT NULL REFERENCES users(id),
  to_user_id TEXT NOT NULL REFERENCES users(id),
  score INTEGER NOT NULL CHECK (score BETWEEN 1 AND 5),
  on_time BOOLEAN NOT NULL DEFAULT TRUE,
  comment TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(deal_id, from_user_id)
);

CREATE TABLE IF NOT EXISTS disputes (
  id TEXT PRIMARY KEY,
  deal_id TEXT NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  raised_by_id TEXT NOT NULL REFERENCES users(id),
  category TEXT NOT NULL CHECK (category IN ('quality_mismatch', 'short_quantity', 'non_payment', 'no_show')),
  description TEXT NOT NULL,
  evidence_urls_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'under_review', 'resolved_farmer', 'resolved_buyer', 'dismissed')),
  admin_resolution TEXT DEFAULT '',
  resolved_by_id TEXT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
