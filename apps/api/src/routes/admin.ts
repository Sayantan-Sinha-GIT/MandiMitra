import { Hono } from 'hono';
import { z } from 'zod';
import { seedCatalogReference, seedDemoDatabase } from '../db/seed.js';
import { generateRandomToken } from '../lib/crypto.js';
import { requireAuth, type AppBindings } from '../middleware.js';
import { createNotification } from '../services/notify.js';

export const adminRoutes = new Hono<AppBindings>();

// Public active market advisories endpoint
export const announcementPublicRoute = new Hono<AppBindings>();
announcementPublicRoute.get('/', async (c) => {
  const res = await c.get('db').query(
    `SELECT id, title, body, severity, created_at FROM announcements WHERE active = TRUE ORDER BY created_at DESC LIMIT 10`
  );
  return c.json({ announcements: res.rows });
});

adminRoutes.use('*', requireAuth(['admin']));

adminRoutes.get('/overview', async (c) => {
  const db = c.get('db');
  const [listingsCount, bidsCount, dealsCount, avgPremium, transportStats, usersCount] = await Promise.all([
    db.query<{ total: number; live: number }>(
      `SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE status = 'live')::int AS live FROM listings`
    ),
    db.query<{ total: number }>(`SELECT COUNT(*)::int AS total FROM bids WHERE status != 'retracted'`),
    db.query<{ total: number; gmv: number }>(`SELECT COUNT(*)::int AS total, COALESCE(SUM(total_amount),0)::float AS gmv FROM deals WHERE status != 'cancelled'`),
    db.query<{ avg_realized: number }>(
      `SELECT COALESCE(ROUND(AVG(d.price_per_unit / NULLIF(l.reserve_price, 0) * 100)::numeric, 1), 100)::float AS avg_realized
       FROM deals d JOIN listings l ON l.id = d.listing_id`
    ),
    db.query<{ pooled_count: number; total_savings: number; total_routes: number; used_cap: number; total_cap: number }>(
      `SELECT
         (SELECT COUNT(*)::int FROM transport_bookings WHERE is_pooled = TRUE) AS pooled_count,
         (SELECT COALESCE(SUM(total_savings_inr), 0)::float FROM transport_bookings) AS total_savings,
         (SELECT COUNT(*)::int FROM transporter_routes) AS total_routes,
         (SELECT COALESCE(SUM(total_capacity_quintals - available_capacity_quintals), 0)::float FROM transporter_routes) AS used_cap,
         (SELECT COALESCE(SUM(total_capacity_quintals), 1)::float FROM transporter_routes) AS total_cap`
    ),
    db.query<{ total: number; verified: number; pending: number }>(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE verification_tier = 'verified')::int AS verified,
              COUNT(*) FILTER (WHERE verification_status = 'pending')::int AS pending
       FROM users`
    ),
  ]);

  const lst = listingsCount.rows[0] ?? { total: 0, live: 0 };
  const bids = bidsCount.rows[0] ?? { total: 0 };
  const deals = dealsCount.rows[0] ?? { total: 0, gmv: 0 };
  const tr = transportStats.rows[0] ?? { pooled_count: 0, total_savings: 0, total_routes: 0, used_cap: 0, total_cap: 1 };

  return c.json({
    analytics: {
      totalListings: lst.total,
      liveListings: lst.live,
      totalBids: bids.total,
      bidsPerListing: lst.total > 0 ? Math.round((bids.total / lst.total) * 10) / 10 : 0,
      totalDeals: deals.total,
      dealConversionPct: lst.total > 0 ? Math.round((deals.total / lst.total) * 1000) / 10 : 0,
      totalGmvInr: Math.round(deals.gmv),
      avgRealizedVsReservePct: avgPremium.rows[0]?.avg_realized ?? 100,
      pooledTripsCount: tr.pooled_count,
      totalPoolingSavingsInr: Math.round(tr.total_savings),
      truckUtilizationPct: Math.min(100, Math.round((tr.used_cap / Math.max(1, tr.total_cap)) * 1000) / 10),
      users: usersCount.rows[0],
    },
  });
});

adminRoutes.get('/verifications', async (c) => {
  const res = await c.get('db').query(
    `SELECT id, email, full_name, role, verification_tier, verification_status, verification_notes,
            verification_doc_url, district, state, created_at
     FROM users ORDER BY (CASE WHEN verification_status = 'pending' THEN 0 ELSE 1 END), created_at DESC`
  );
  return c.json({ queue: res.rows });
});

adminRoutes.post('/verifications/:userId/decision', async (c) => {
  const admin = c.get('user')!;
  const targetUserId = c.req.param('userId');
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      decision: z.enum(['approved', 'rejected']),
      note: z.string().min(2).max(300),
    })
    .safeParse(body);
  if (!parsed.success) return c.json({ error: 'Decision and review note required.' }, 400);

  const db = c.get('db');
  const tier = parsed.data.decision === 'approved' ? 'verified' : 'basic';
  // Purge private verification document reference immediately upon completed moderation decision (PRD 4.1 / DPDP privacy)
  await db.query(
    `UPDATE users SET verification_status = $2, verification_tier = $3, verification_notes = $4, verification_doc_url = NULL, updated_at = NOW() WHERE id = $1`,
    [targetUserId, parsed.data.decision, tier, parsed.data.note]
  );
  await db.query(
    `INSERT INTO admin_audit_logs (id, actor_id, action, target_type, target_id, details_json)
     VALUES ($1,$2,$3,'user',$4,$5)`,
    [
      `adm-${generateRandomToken(8)}`,
      admin.sub,
      `KYC_${parsed.data.decision.toUpperCase()}`,
      targetUserId,
      JSON.stringify({ note: parsed.data.note }),
    ]
  );
  await createNotification(db, {
    userId: targetUserId,
    category: 'verification',
    title: `Account verification ${parsed.data.decision}`,
    body: parsed.data.note,
    linkPath: '/auth',
    env: c.get('env'),
  });
  return c.json({ ok: true, verificationTier: tier });
});

adminRoutes.post('/disputes/:id/resolve', async (c) => {
  const admin = c.get('user')!;
  const id = c.req.param('id');
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      status: z.enum(['under_review', 'resolved_farmer', 'resolved_buyer', 'dismissed']),
      resolution: z.string().min(4).max(400),
    })
    .safeParse(body);
  if (!parsed.success) return c.json({ error: 'Resolution details required.' }, 400);

  const db = c.get('db');
  const dRes = await db.query<{ deal_id: string; farmer_id: string; buyer_id: string }>(
    `SELECT dp.deal_id, d.farmer_id, d.buyer_id FROM disputes dp JOIN deals d ON d.id = dp.deal_id WHERE dp.id = $1`,
    [id]
  );
  if (!dRes.rows[0]) return c.json({ error: 'Dispute not found.' }, 404);

  await db.query(
    `UPDATE disputes SET status = $2, admin_resolution = $3, resolved_by_id = $4, updated_at = NOW() WHERE id = $1`,
    [id, parsed.data.status, parsed.data.resolution, admin.sub]
  );

  if (parsed.data.status === 'resolved_farmer') {
    await db.query(`UPDATE users SET dispute_count = dispute_count + 1 WHERE id = $1`, [dRes.rows[0].buyer_id]);
  } else if (parsed.data.status === 'resolved_buyer') {
    await db.query(`UPDATE users SET dispute_count = dispute_count + 1 WHERE id = $1`, [dRes.rows[0].farmer_id]);
  }

  await db.query(
    `INSERT INTO admin_audit_logs (id, actor_id, action, target_type, target_id, details_json)
     VALUES ($1,$2,'RESOLVE_DISPUTE','dispute',$3,$4)`,
    [`adm-${generateRandomToken(8)}`, admin.sub, id, JSON.stringify(parsed.data)]
  );
  return c.json({ ok: true });
});

adminRoutes.get('/reports', async (c) => {
  const res = await c.get('db').query(`SELECT * FROM reports ORDER BY created_at DESC LIMIT 50`);
  return c.json({ reports: res.rows });
});

adminRoutes.post('/reports/:id/resolve', async (c) => {
  const admin = c.get('user')!;
  const id = c.req.param('id');
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({ status: z.enum(['actioned', 'dismissed']), note: z.string().min(2).max(200) })
    .safeParse(body);
  if (!parsed.success) return c.json({ error: 'Invalid resolution.' }, 400);

  await c.get('db').query(`UPDATE reports SET status = $2, resolution_note = $3 WHERE id = $1`, [
    id,
    parsed.data.status,
    parsed.data.note,
  ]);
  await c.get('db').query(
    `INSERT INTO admin_audit_logs (id, actor_id, action, target_type, target_id, details_json)
     VALUES ($1,$2,'MODERATION_REPORT','report',$3,$4)`,
    [`adm-${generateRandomToken(8)}`, admin.sub, id, JSON.stringify(parsed.data)]
  );
  return c.json({ ok: true });
});

adminRoutes.post('/catalog/crops', async (c) => {
  const admin = c.get('user')!;
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      name: z.string().min(2).max(60),
      category: z.string().min(2).max(40),
      defaultUnit: z.string().default('quintal'),
      perishable: z.boolean().default(false),
      imageUrl: z.string().default('/images/crop-grains.jpg'),
    })
    .safeParse(body);
  if (!parsed.success) return c.json({ error: 'Invalid crop catalog entry.' }, 400);

  const id = `crop-${parsed.data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  await c.get('db').query(
    `INSERT INTO crop_catalog (id, name, category, default_unit, perishable, image_url)
     VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (id) DO NOTHING`,
    [id, parsed.data.name, parsed.data.category, parsed.data.defaultUnit, parsed.data.perishable, parsed.data.imageUrl]
  );
  await c.get('db').query(
    `INSERT INTO admin_audit_logs (id, actor_id, action, target_type, target_id, details_json)
     VALUES ($1,$2,'CREATE_CROP','crop',$3,$4)`,
    [`adm-${generateRandomToken(8)}`, admin.sub, id, JSON.stringify(parsed.data)]
  );
  return c.json({ id, ok: true }, 201);
});

adminRoutes.post('/announcements', async (c) => {
  const admin = c.get('user')!;
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      title: z.string().min(4).max(120),
      body: z.string().min(8).max(500),
      severity: z.enum(['info', 'advisory', 'urgent']).default('info'),
    })
    .safeParse(body);
  if (!parsed.success) return c.json({ error: 'Title and body required.' }, 400);

  const id = `ann-${generateRandomToken(8)}`;
  await c.get('db').query(`INSERT INTO announcements (id, author_id, title, body, severity) VALUES ($1,$2,$3,$4,$5)`, [
    id,
    admin.sub,
    parsed.data.title,
    parsed.data.body,
    parsed.data.severity,
  ]);
  return c.json({ id, ok: true }, 201);
});

adminRoutes.get('/audit-logs', async (c) => {
  const res = await c.get('db').query(
    `SELECT a.*, u.full_name AS actor_name FROM admin_audit_logs a JOIN users u ON u.id = a.actor_id ORDER BY a.created_at DESC LIMIT 80`
  );
  return c.json({ logs: res.rows });
});

adminRoutes.get('/system-status', async (c) => {
  const db = c.get('db');
  const env = c.get('env');
  const t0 = Date.now();
  await db.query(`SELECT 1`);
  const dbLatencyMs = Date.now() - t0;

  const [counts, emailDay, supCount, pushTokens, lastPriceRun, settingsRes, jobsRes] = await Promise.all([
    db.query<{ users: number; listings: number; deals: number; demands: number }>(
      `SELECT
         (SELECT COUNT(*)::int FROM users) AS users,
         (SELECT COUNT(*)::int FROM listings) AS listings,
         (SELECT COUNT(*)::int FROM deals) AS deals,
         (SELECT COUNT(*)::int FROM buyer_demands) AS demands`
    ),
    db.query<{ sent: number; deferred: number; failed: number }>(
      `SELECT
         COUNT(*) FILTER (WHERE status = 'sent')::int AS sent,
         COUNT(*) FILTER (WHERE status IN ('deferred_quota','suppressed'))::int AS deferred,
         COUNT(*) FILTER (WHERE status = 'failed')::int AS failed
       FROM outbound_email_log WHERE created_at > NOW() - INTERVAL '24 hours'`
    ),
    db.query<{ cnt: number }>(`SELECT COUNT(*)::int AS cnt FROM email_suppressions`),
    db.query<{ cnt: number }>(`SELECT COUNT(*)::int AS cnt FROM device_tokens`),
    db.query<{ source_name: string; status: string; data_as_of: string; records_ingested: number }>(
      `SELECT source_name, status, data_as_of, records_ingested FROM price_ingestion_runs ORDER BY created_at DESC LIMIT 1`
    ),
    db.query<{ key: string; value_json: string }>(`SELECT key, value_json FROM platform_settings`),
    db.query(`SELECT * FROM job_runs ORDER BY created_at DESC LIMIT 10`),
  ]);

  const settings: Record<string, unknown> = {};
  for (const s of settingsRes.rows) {
    settings[s.key] = JSON.parse(s.value_json);
  }
  const brevoLimit = Number(settings.brevo_daily_limit || 300);
  const sentToday = emailDay.rows[0]?.sent ?? 0;

  const missingOptionalConfig: Array<{ key: string; effect: string }> = [];
  if (!env.DATA_GOV_IN_API_KEY) {
    missingOptionalConfig.push({ key: 'DATA_GOV_IN_API_KEY', effect: 'Live daily Agmarknet market sync falls back to seeded reference series.' });
  }
  if (!env.FCM_SERVICE_ACCOUNT_JSON) {
    missingOptionalConfig.push({ key: 'FCM_SERVICE_ACCOUNT_JSON', effect: 'Server-side Android/Web FCM HTTP v1 push dispatch stays inactive until service account JSON is provided.' });
  }
  if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
    missingOptionalConfig.push({ key: 'RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET', effect: 'Deal settlement uses transparent direct UPI/bank confirmation instead of Razorpay hosted orders.' });
  }
  if (!env.TURNSTILE_SITE_KEY || !env.TURNSTILE_SECRET_KEY) {
    missingOptionalConfig.push({ key: 'TURNSTILE_SITE_KEY / TURNSTILE_SECRET_KEY', effect: 'Bot-challenge widget on OTP/support forms is inactive until Turnstile keys are configured.' });
  }
  if (!c.get('r2Bucket')) {
    missingOptionalConfig.push({ key: 'PRODUCE_BUCKET (Cloudflare R2)', effect: 'Enable R2 in Cloudflare Dashboard to store produce photos on object storage instead of Postgres fallback.' });
  }

  return c.json({
    environment: env.NODE_ENV || 'production',
    db: { connected: true, latencyMs: dbLatencyMs, counts: counts.rows[0] },
    integrations: {
      neonPostgres: Boolean(env.DATABASE_URL),
      brevoEmail: Boolean(env.BREVO_API_KEY),
      googleSignIn: Boolean(env.FIREBASE_WEB_API_KEY || env.GOOGLE_CLIENT_ID),
      fcmPush: Boolean(env.FCM_PROJECT_ID && env.FCM_SERVICE_ACCOUNT_JSON),
      razorpay: Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET),
      agmarknetLive: Boolean(env.DATA_GOV_IN_API_KEY),
      turnstile: Boolean(env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET_KEY),
      r2Storage: Boolean(c.get('r2Bucket')),
    },
    quotas: {
      brevoSent24h: sentToday,
      brevoDailyLimit: brevoLimit,
      brevoUtilizationPct: Math.round((sentToday / Math.max(1, brevoLimit)) * 100),
      brevoNearCapAlert: sentToday >= Math.floor(brevoLimit * 0.8),
      brevoDeferred24h: emailDay.rows[0]?.deferred ?? 0,
      brevoFailed24h: emailDay.rows[0]?.failed ?? 0,
      suppressedEmails: supCount.rows[0]?.cnt ?? 0,
      registeredPushTokens: pushTokens.rows[0]?.cnt ?? 0,
    },
    priceIngestion: lastPriceRun.rows[0] || null,
    settings,
    recentJobs: jobsRes.rows,
    missingOptionalConfig,
  });
});

adminRoutes.get('/settings', async (c) => {
  const res = await c.get('db').query<{ key: string; value_json: string; updated_at: string }>(
    `SELECT key, value_json, updated_at FROM platform_settings`
  );
  const settings: Record<string, unknown> = {};
  for (const r of res.rows) {
    settings[r.key] = JSON.parse(r.value_json);
  }
  return c.json({ settings });
});

adminRoutes.patch('/settings', async (c) => {
  const actor = c.get('user')!;
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      commissionBps: z.number().int().min(0).max(1500).optional(),
      minAppVersion: z.string().min(3).max(24).optional(),
      brevoDailyLimit: z.number().int().min(50).max(100000).optional(),
      apkDownloadUrl: z.string().url().optional(),
    })
    .safeParse(body);
  if (!parsed.success) return c.json({ error: 'Invalid settings update.' }, 400);

  const db = c.get('db');
  const updates: Array<[string, unknown]> = [];
  if (parsed.data.commissionBps !== undefined) updates.push(['commission_bps', parsed.data.commissionBps]);
  if (parsed.data.minAppVersion !== undefined) updates.push(['min_app_version', parsed.data.minAppVersion]);
  if (parsed.data.brevoDailyLimit !== undefined) updates.push(['brevo_daily_limit', parsed.data.brevoDailyLimit]);
  if (parsed.data.apkDownloadUrl !== undefined) updates.push(['apk_download_url', parsed.data.apkDownloadUrl]);

  for (const [k, v] of updates) {
    await db.query(
      `INSERT INTO platform_settings (key, value_json, updated_by, updated_at)
       VALUES ($1,$2,$3,NOW())
       ON CONFLICT (key) DO UPDATE SET value_json = EXCLUDED.value_json, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
      [k, JSON.stringify(v), actor.sub]
    );
  }
  await db.query(
    `INSERT INTO admin_audit_logs (id, actor_id, action, target_type, target_id, details_json)
     VALUES ($1,$2,'UPDATE_PLATFORM_SETTINGS','settings','global',$3)`,
    [`adm-${generateRandomToken(8)}`, actor.sub, JSON.stringify(parsed.data)]
  );
  return c.json({ ok: true });
});

adminRoutes.post('/demo/reset', async (c) => {
  const db = c.get('db');
  const actor = c.get('user')!;
  const env = c.get('env');
  const savedSess = await db.query<{
    id: string;
    user_id: string;
    refresh_token_hash: string;
    device_label: string;
    user_agent: string;
    expires_at: string;
  }>(`SELECT id, user_id, refresh_token_hash, device_label, user_agent, expires_at FROM sessions WHERE id = $1`, [
    actor.sid,
  ]);
  if (env.ENABLE_DEMO_ACCOUNTS === 'true' || env.ENABLE_STAGING_FIXTURES === 'true' || env.NODE_ENV === 'test') {
    await seedDemoDatabase(db, true);
  } else {
    await seedCatalogReference(db, true);
  }
  const s = savedSess.rows[0];
  if (s) {
    const userExists = await db.query(`SELECT id FROM users WHERE id = $1`, [s.user_id]);
    if (userExists.rowCount > 0) {
      await db.query(
        `INSERT INTO sessions (id, user_id, refresh_token_hash, device_label, user_agent, expires_at)
         VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (id) DO NOTHING`,
        [s.id, s.user_id, s.refresh_token_hash, s.device_label, s.user_agent, s.expires_at]
      );
    }
  }
  return c.json({ ok: true, message: 'Environment catalog reset cleanly.' });
});
