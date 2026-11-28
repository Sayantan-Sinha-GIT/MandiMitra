-- 0001_core_users_auth.sql
-- Core identity, passwordless OTP, Google OAuth linking, sessions, FPO pools, and FCM notification tokens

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
