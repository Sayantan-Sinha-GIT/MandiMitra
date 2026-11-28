import type { DbClient } from './types.js';

export const MIGRATION_0001 = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  phone TEXT,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('farmer', 'buyer', 'transporter', 'admin')),
  verification_tier TEXT NOT NULL DEFAULT 'basic' CHECK (verification_tier IN ('basic', 'verified')),
  verification_status TEXT NOT NULL DEFAULT 'unsubmitted' CHECK (verification_status IN ('unsubmitted', 'pending', 'approved', 'rejected')),
  verification_notes TEXT DEFAULT '',
  verification_doc_url TEXT,
  village_or_hub TEXT NOT NULL DEFAULT '',
  district TEXT NOT NULL DEFAULT '',
  state TEXT NOT NULL DEFAULT '',
  coarse_lat DOUBLE PRECISION NOT NULL DEFAULT 20.0,
  coarse_lng DOUBLE PRECISION NOT NULL DEFAULT 73.8,
  business_type TEXT DEFAULT '',
  crops_grown TEXT DEFAULT '',
  vehicle_types TEXT DEFAULT '',
  capacity_quintals DOUBLE PRECISION DEFAULT 0,
  is_fpo BOOLEAN NOT NULL DEFAULT FALSE,
  fpo_name TEXT DEFAULT '',
  google_sub TEXT UNIQUE,
  onboarded_by_user_id TEXT REFERENCES users(id),
  helper_consent_recorded BOOLEAN NOT NULL DEFAULT FALSE,
  helper_consent_note TEXT DEFAULT '',
  rating_avg DOUBLE PRECISION NOT NULL DEFAULT 5.0,
  completed_deals_count INTEGER NOT NULL DEFAULT 0,
  on_time_delivery_pct DOUBLE PRECISION NOT NULL DEFAULT 100.0,
  dispute_count INTEGER NOT NULL DEFAULT 0,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS fpo_members (
  id TEXT PRIMARY KEY,
  fpo_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  member_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  member_name TEXT NOT NULL,
  village TEXT NOT NULL,
  share_pct DOUBLE PRECISION NOT NULL CHECK (share_pct > 0 AND share_pct <= 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS auth_otp_tokens (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  magic_token_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_ip TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_otp_email_created ON auth_otp_tokens(email, created_at DESC);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  refresh_token_hash TEXT NOT NULL UNIQUE,
  device_label TEXT NOT NULL DEFAULT 'Web Browser',
  user_agent TEXT DEFAULT '',
  revoked_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL,
  last_active_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id, revoked_at);

CREATE TABLE IF NOT EXISTS device_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  platform TEXT NOT NULL CHECK (platform IN ('android', 'web')),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notification_preferences (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  push_bids BOOLEAN NOT NULL DEFAULT TRUE,
  push_deals BOOLEAN NOT NULL DEFAULT TRUE,
  push_logistics BOOLEAN NOT NULL DEFAULT TRUE,
  push_price_alerts BOOLEAN NOT NULL DEFAULT TRUE,
  email_deal_summary BOOLEAN NOT NULL DEFAULT TRUE,
  email_weekly_digest BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
`;

export const MIGRATION_0002 = `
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
`;

export const MIGRATION_0003 = `
CREATE TABLE IF NOT EXISTS mandi_prices (
  id TEXT PRIMARY KEY,
  crop_id TEXT NOT NULL REFERENCES crop_catalog(id),
  market_id TEXT NOT NULL REFERENCES markets(id),
  recorded_date TEXT NOT NULL,
  min_price DOUBLE PRECISION NOT NULL,
  modal_price DOUBLE PRECISION NOT NULL,
  max_price DOUBLE PRECISION NOT NULL,
  arrivals_tonnes DOUBLE PRECISION DEFAULT 0,
  source_name TEXT NOT NULL DEFAULT 'Seeded Agmarknet Reference',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(crop_id, market_id, recorded_date)
);

CREATE INDEX IF NOT EXISTS idx_mandi_prices_lookup ON mandi_prices(crop_id, market_id, recorded_date DESC);

CREATE TABLE IF NOT EXISTS price_ingestion_runs (
  id TEXT PRIMARY KEY,
  source_name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('success', 'partial', 'failed')),
  records_ingested INTEGER NOT NULL DEFAULT 0,
  data_as_of TEXT NOT NULL,
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS price_alerts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  crop_id TEXT NOT NULL REFERENCES crop_catalog(id),
  market_id TEXT NOT NULL REFERENCES markets(id),
  direction TEXT NOT NULL CHECK (direction IN ('above', 'below')),
  threshold_price DOUBLE PRECISION NOT NULL CHECK (threshold_price > 0),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  last_triggered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS transporter_routes (
  id TEXT PRIMARY KEY,
  transporter_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  origin_name TEXT NOT NULL,
  origin_lat DOUBLE PRECISION NOT NULL,
  origin_lng DOUBLE PRECISION NOT NULL,
  destination_name TEXT NOT NULL,
  destination_lat DOUBLE PRECISION NOT NULL,
  destination_lng DOUBLE PRECISION NOT NULL,
  departure_start TIMESTAMPTZ NOT NULL,
  departure_end TIMESTAMPTZ NOT NULL,
  total_capacity_quintals DOUBLE PRECISION NOT NULL CHECK (total_capacity_quintals > 0),
  available_capacity_quintals DOUBLE PRECISION NOT NULL CHECK (available_capacity_quintals >= 0),
  vehicle_type TEXT NOT NULL,
  refrigerated BOOLEAN NOT NULL DEFAULT FALSE,
  base_fee_inr DOUBLE PRECISION NOT NULL DEFAULT 4200,
  rate_per_km_inr DOUBLE PRECISION NOT NULL DEFAULT 32,
  stop_fee_inr DOUBLE PRECISION NOT NULL DEFAULT 600,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_transit', 'completed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS load_requests (
  id TEXT PRIMARY KEY,
  requester_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  deal_id TEXT REFERENCES deals(id),
  crop_id TEXT NOT NULL REFERENCES crop_catalog(id),
  quantity_quintals DOUBLE PRECISION NOT NULL CHECK (quantity_quintals > 0),
  perishable BOOLEAN NOT NULL DEFAULT FALSE,
  pickup_label TEXT NOT NULL,
  pickup_lat DOUBLE PRECISION NOT NULL,
  pickup_lng DOUBLE PRECISION NOT NULL,
  drop_label TEXT NOT NULL,
  drop_lat DOUBLE PRECISION NOT NULL,
  drop_lng DOUBLE PRECISION NOT NULL,
  ready_from TIMESTAMPTZ NOT NULL,
  ready_until TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'pooled', 'booked', 'completed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS transport_bookings (
  id TEXT PRIMARY KEY,
  route_id TEXT NOT NULL REFERENCES transporter_routes(id),
  transporter_id TEXT NOT NULL REFERENCES users(id),
  is_pooled BOOLEAN NOT NULL DEFAULT FALSE,
  load_ids_json TEXT NOT NULL,
  breakdown_json TEXT NOT NULL,
  total_cost_inr DOUBLE PRECISION NOT NULL,
  total_savings_inr DOUBLE PRECISION NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'quoted', 'accepted', 'picked_up', 'in_transit', 'delivered', 'cancelled')),
  milestones_json TEXT NOT NULL DEFAULT '[]',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  link_path TEXT DEFAULT '/',
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, read_at, created_at DESC);

CREATE TABLE IF NOT EXISTS announcements (
  id TEXT PRIMARY KEY,
  author_id TEXT NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'advisory', 'urgent')),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  reporter_id TEXT NOT NULL REFERENCES users(id),
  target_type TEXT NOT NULL CHECK (target_type IN ('listing', 'user', 'message')),
  target_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'actioned', 'dismissed')),
  resolution_note TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT NOT NULL REFERENCES users(id),
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  details_json TEXT NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
`;

export const MIGRATION_0004 = `
ALTER TABLE deals ADD COLUMN IF NOT EXISTS commission_bps INTEGER NOT NULL DEFAULT 150;
ALTER TABLE deals ADD COLUMN IF NOT EXISTS commission_inr DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE deals ADD COLUMN IF NOT EXISTS payment_protection_mode TEXT NOT NULL DEFAULT 'direct_settlement';

CREATE TABLE IF NOT EXISTS buyer_demands (
  id TEXT PRIMARY KEY,
  buyer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  crop_id TEXT NOT NULL REFERENCES crop_catalog(id),
  variety_pref TEXT DEFAULT 'Any standard grade',
  grade TEXT NOT NULL DEFAULT 'A',
  quantity DOUBLE PRECISION NOT NULL CHECK (quantity > 0),
  unit TEXT NOT NULL DEFAULT 'quintal',
  target_price DOUBLE PRECISION NOT NULL CHECK (target_price > 0),
  delivery_district TEXT NOT NULL,
  delivery_state TEXT NOT NULL,
  needed_by TEXT NOT NULL,
  notes TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'fulfilled', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_buyer_demands_status ON buyer_demands(status, crop_id, created_at DESC);

CREATE TABLE IF NOT EXISTS demand_offers (
  id TEXT PRIMARY KEY,
  demand_id TEXT NOT NULL REFERENCES buyer_demands(id) ON DELETE CASCADE,
  farmer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  price_per_unit DOUBLE PRECISION NOT NULL CHECK (price_per_unit > 0),
  quantity DOUBLE PRECISION NOT NULL CHECK (quantity > 0),
  pickup_district TEXT NOT NULL,
  note TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  deal_id TEXT NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  payer_id TEXT NOT NULL REFERENCES users(id),
  payee_id TEXT NOT NULL REFERENCES users(id),
  provider TEXT NOT NULL DEFAULT 'direct' CHECK (provider IN ('razorpay', 'direct')),
  protection_mode TEXT NOT NULL DEFAULT 'direct_settlement' CHECK (protection_mode IN ('razorpay_route', 'razorpay_order', 'direct_settlement')),
  provider_order_id TEXT,
  provider_payment_id TEXT,
  amount_inr DOUBLE PRECISION NOT NULL CHECK (amount_inr > 0),
  commission_bps INTEGER NOT NULL DEFAULT 150,
  commission_inr DOUBLE PRECISION NOT NULL DEFAULT 0,
  net_payout_inr DOUBLE PRECISION NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'authorized', 'captured', 'released', 'refunded', 'failed')),
  hold_status TEXT NOT NULL DEFAULT 'none' CHECK (hold_status IN ('none', 'held', 'released', 'refunded')),
  idempotency_key TEXT UNIQUE,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payments_deal ON payments(deal_id, created_at DESC);

CREATE TABLE IF NOT EXISTS webhook_events (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  event_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  payload_json TEXT NOT NULL DEFAULT '{}',
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(provider, event_id)
);

CREATE TABLE IF NOT EXISTS platform_settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS outbound_email_log (
  id TEXT PRIMARY KEY,
  to_email TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'transactional',
  priority TEXT NOT NULL DEFAULT 'normal',
  status TEXT NOT NULL DEFAULT 'queued',
  provider_message_id TEXT DEFAULT '',
  error_note TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_email_log_day ON outbound_email_log(created_at DESC, status);

CREATE TABLE IF NOT EXISTS email_suppressions (
  email TEXT PRIMARY KEY,
  reason TEXT NOT NULL CHECK (reason IN ('hard_bounce', 'spam', 'unsubscribed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS consent_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  email TEXT DEFAULT '',
  policy_type TEXT NOT NULL,
  policy_version TEXT NOT NULL,
  ip_hash TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS support_tickets (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  email TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('support', 'bug', 'account_deletion', 'feedback')),
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  diagnostics_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS job_runs (
  id TEXT PRIMARY KEY,
  job_name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('success', 'partial', 'failed')),
  summary TEXT NOT NULL DEFAULT '',
  duration_ms INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
`;

export async function runMigrations(db: DbClient): Promise<void> {
  const statements = [MIGRATION_0001, MIGRATION_0002, MIGRATION_0003, MIGRATION_0004]
    .join('\n')
    .split(/;\s*\r?\n/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && !s.startsWith('--'));

  for (const stmt of statements) {
    await db.query(stmt);
  }
}
