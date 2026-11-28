-- 0003_prices_logistics_admin.sql
-- Price intelligence, ingestion freshness, price alerts, transporter routes, load pooling, notifications, admin audit logs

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
