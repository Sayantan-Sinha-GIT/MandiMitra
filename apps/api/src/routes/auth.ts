import { Hono } from 'hono';
import { z } from 'zod';
import {
  generateRandomToken,
  generateSixDigitOtp,
  sha256Hex,
  signAccessToken,
} from '../lib/crypto.js';
import { isAdminEmail, dispatchManagedEmail, verifyGoogleIdToken, verifyTurnstileToken } from '../lib/integrations.js';
import { getAuthSecret, requireAuth, type AppBindings } from '../middleware.js';

export const authRoutes = new Hono<AppBindings>();

async function issueSessionTokens(
  c: any,
  user: { id: string; email: string; role: 'farmer' | 'buyer' | 'transporter' | 'admin' },
  deviceLabel = 'Web Browser'
) {
  const db = c.get('db');
  const secret = getAuthSecret(c.get('env'));
  const sessionId = `sess-${generateRandomToken(10)}`;
  const refreshToken = generateRandomToken(32);
  const refreshHash = await sha256Hex(refreshToken);
  const expiresAt = new Date(Date.now() + 30 * 86400_000).toISOString();
  const ua = c.req.header('user-agent') || 'MandiMitra Client';

  await db.query(
    `INSERT INTO sessions (id, user_id, refresh_token_hash, device_label, user_agent, expires_at)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [sessionId, user.id, refreshHash, deviceLabel, ua.slice(0, 180), expiresAt]
  );

  const accessToken = await signAccessToken(
    { sub: user.id, role: user.role, email: user.email, sid: sessionId },
    secret,
    3600
  );
  return { accessToken, refreshToken, sessionId };
}

// Public non-secret runtime provider configuration for Web & Flutter clients
authRoutes.get('/config', async (c) => {
  const env = c.get('env');
  const db = c.get('db');
  const hasFirebaseWeb = Boolean(env.FIREBASE_WEB_API_KEY && env.FIREBASE_PROJECT_ID && env.FIREBASE_APP_ID);
  const sRes = await db
    .query<{ value_json: string }>(`SELECT value_json FROM platform_settings WHERE key = 'apk_download_url'`)
    .catch(() => ({ rows: [] as Array<{ value_json: string }> }));
  const apkUrl =
    env.APK_DOWNLOAD_URL ||
    (sRes.rows[0]?.value_json ? String(JSON.parse(sRes.rows[0].value_json)) : '') ||
    'https://github.com/Sayantan-Sinha-GIT/MandiMitra/releases/download/v1.0.0/mandimitra-v1.apk';

  return c.json({
    googleClientId: env.GOOGLE_CLIENT_ID || null,
    turnstileSiteKey: env.TURNSTILE_SITE_KEY || null,
    apkDownloadUrl: apkUrl,
    firebaseConfig: hasFirebaseWeb
      ? {
          apiKey: env.FIREBASE_WEB_API_KEY,
          authDomain: env.FIREBASE_AUTH_DOMAIN,
          projectId: env.FIREBASE_PROJECT_ID,
          storageBucket: env.FIREBASE_STORAGE_BUCKET,
          messagingSenderId: env.FIREBASE_MESSAGING_SENDER_ID,
          appId: env.FIREBASE_APP_ID,
          vapidKey: env.FIREBASE_VAPID_KEY || null,
        }
      : null,
    providers: {
      neonPostgres: Boolean(env.DATABASE_URL),
      brevoEmail: Boolean(env.BREVO_API_KEY),
      googleSignIn: Boolean(hasFirebaseWeb || env.GOOGLE_CLIENT_ID),
      fcmPush: Boolean(env.FCM_PROJECT_ID && env.FCM_SERVICE_ACCOUNT_JSON),
      agmarknetLive: Boolean(env.DATA_GOV_IN_API_KEY),
      razorpayEnabled: Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET),
      turnstileEnabled: Boolean(env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET_KEY),
      r2Storage: Boolean(c.get('r2Bucket')),
      stagingFixturesEnabled: env.ENABLE_STAGING_FIXTURES === 'true',
      demoModeEnabled: env.ENABLE_DEMO_ACCOUNTS === 'true',
    },
  });
});

authRoutes.post('/otp/request', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      email: z.string().email(),
      role: z.enum(['farmer', 'buyer', 'transporter']).optional(),
      fullName: z.string().min(2).max(80).optional(),
      turnstileToken: z.string().optional(),
    })
    .safeParse(body);

  if (!parsed.success) {
    return c.json({ error: 'Valid email address is required.', issues: parsed.error.issues }, 400);
  }

  const db = c.get('db');
  const env = c.get('env');
  const email = parsed.data.email.toLowerCase().trim();
  const clientIp = c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for') || '127.0.0.1';

  const turnstileOk = await verifyTurnstileToken(parsed.data.turnstileToken, clientIp, env);
  if (!turnstileOk) {
    return c.json({ error: 'Verification challenge failed. Please retry.' }, 400);
  }

  // Rate limit: max 5 OTP requests in 10 minutes per email and max 20 per IP
  const [recentEmail, recentIp] = await Promise.all([
    db.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM auth_otp_tokens WHERE email = $1 AND created_at > NOW() - INTERVAL '10 minutes'`,
      [email]
    ),
    db.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM auth_otp_tokens WHERE created_ip = $1 AND created_at > NOW() - INTERVAL '10 minutes'`,
      [clientIp]
    ),
  ]);
  if (Number(recentEmail.rows[0]?.cnt ?? '0') >= 5 || Number(recentIp.rows[0]?.cnt ?? '0') >= 20) {
    return c.json({ error: 'Too many OTP requests. Please wait a few minutes before retrying.' }, 429);
  }

  const otp = generateSixDigitOtp();
  const magicToken = generateRandomToken(24);
  const otpHash = await sha256Hex(otp);
  const magicHash = await sha256Hex(magicToken);
  const tokenId = `otp-${generateRandomToken(8)}`;
  const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString();

  await db.query(
    `INSERT INTO auth_otp_tokens (id, email, code_hash, magic_token_hash, expires_at, created_ip)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [tokenId, email, otpHash, magicHash, expiresAt, clientIp]
  );

  const origin = (env.APP_ORIGIN || 'https://mandimitra.workers.dev').replace(/\/$/, '');
  const magicLink = `${origin}/auth?magic=${encodeURIComponent(magicToken)}&email=${encodeURIComponent(email)}`;
  const mailResult = await dispatchManagedEmail(db, env, {
    toEmail: email,
    toName: parsed.data.fullName || email.split('@')[0] || 'MandiMitra Member',
    subject: `MandiMitra Verification Code: ${otp}`,
    textContent: `Your MandiMitra verification code is ${otp} (expires in 10 minutes). Or sign in directly: ${magicLink}`,
    htmlContent: `
      <div style="font-family:system-ui,sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e5e2da;">
        <h2 style="margin:0 0 12px;color:#12100E;">MandiMitra Verification Code</h2>
        <p style="color:#332E29;font-size:15px;line-height:1.5;">Use this 6-digit verification code to sign in (expires in 10 minutes):</p>
        <div style="margin:18px 0;padding:14px 18px;background:#F4F1EA;border-left:4px solid #B82E0F;font-size:28px;font-weight:700;letter-spacing:6px;color:#12100E;">${otp}</div>
        <p style="color:#332E29;font-size:14px;">Or open your direct sign-in link:</p>
        <p><a href="${magicLink}" style="display:inline-block;padding:10px 18px;background:#B82E0F;color:#FFFFFF;text-decoration:none;font-weight:700;">Sign In to MandiMitra</a></p>
      </div>
    `,
    category: 'auth',
    priority: 'auth',
  });

  if (env.BREVO_API_KEY && !mailResult.delivered) {
    return c.json(
      {
        error: mailResult.error || 'Brevo failed to deliver the verification email.',
        provider: 'brevo',
      },
      502
    );
  }

  const exposeTestCode = env.NODE_ENV === 'test' || !env.BREVO_API_KEY;
  return c.json({
    ok: true,
    provider: mailResult.provider,
    delivered: mailResult.delivered,
    messageId: mailResult.messageId,
    expiresInSec: 600,
    ...(exposeTestCode ? { devOtpPreview: otp, devMagicTokenPreview: magicToken } : {}),
  });
});

authRoutes.post('/otp/verify', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      email: z.string().email(),
      code: z.string().min(6).max(6).optional(),
      magicToken: z.string().min(10).optional(),
      role: z.enum(['farmer', 'buyer', 'transporter']).optional(),
      fullName: z.string().min(2).max(80).optional(),
      district: z.string().max(80).optional(),
      state: z.string().max(80).optional(),
      deviceLabel: z.string().max(60).optional(),
    })
    .refine((d) => Boolean(d.code || d.magicToken), { message: 'OTP code or magic token is required.' })
    .safeParse(body);

  if (!parsed.success) {
    return c.json({ error: 'Invalid verification payload.', issues: parsed.error.issues }, 400);
  }

  const db = c.get('db');
  const env = c.get('env');
  const email = parsed.data.email.toLowerCase().trim();

  const tokenRes = await db.query<{
    id: string;
    code_hash: string;
    magic_token_hash: string;
    attempts: number;
    max_attempts: number;
    expires_at: string;
    consumed_at: string | null;
  }>(
    `SELECT id, code_hash, magic_token_hash, attempts, max_attempts, expires_at, consumed_at
     FROM auth_otp_tokens
     WHERE email = $1 AND consumed_at IS NULL
     ORDER BY created_at DESC LIMIT 1`,
    [email]
  );

  const rec = tokenRes.rows[0];
  if (!rec) {
    return c.json({ error: 'No active OTP found for this email. Request a new code.' }, 400);
  }
  if (new Date(rec.expires_at).getTime() < Date.now()) {
    return c.json({ error: 'OTP has expired. Request a new code.' }, 400);
  }
  if (rec.attempts >= rec.max_attempts) {
    return c.json({ error: 'Maximum verification attempts exceeded. Request a new code.' }, 429);
  }

  const submittedHash = parsed.data.code
    ? await sha256Hex(parsed.data.code.trim())
    : await sha256Hex((parsed.data.magicToken || '').trim());

  const matches = parsed.data.code ? submittedHash === rec.code_hash : submittedHash === rec.magic_token_hash;
  if (!matches) {
    await db.query(`UPDATE auth_otp_tokens SET attempts = attempts + 1 WHERE id = $1`, [rec.id]);
    return c.json({ error: 'Incorrect verification code.' }, 401);
  }

  await db.query(`UPDATE auth_otp_tokens SET consumed_at = NOW() WHERE id = $1`, [rec.id]);

  let userRes = await db.query<{
    id: string;
    email: string;
    full_name: string;
    role: 'farmer' | 'buyer' | 'transporter' | 'admin';
    verification_tier: string;
    verification_status: string;
    district: string;
    state: string;
  }>(
    `SELECT id, email, full_name, role, verification_tier, verification_status, district, state
     FROM users WHERE email = $1`,
    [email]
  );

  const ownerAdmin = isAdminEmail(email, env);
  let user = userRes.rows[0];
  if (!user) {
    const newId = `usr-${generateRandomToken(8)}`;
    const role: 'farmer' | 'buyer' | 'transporter' | 'admin' = ownerAdmin
      ? 'admin'
      : parsed.data.role || 'buyer';
    const fullName = parsed.data.fullName || email.split('@')[0] || 'MandiMitra User';
    const tier = ownerAdmin ? 'verified' : 'basic';
    const vStatus = ownerAdmin ? 'approved' : 'unsubmitted';
    await db.query(
      `INSERT INTO users (id, email, full_name, role, verification_tier, verification_status, district, state)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [newId, email, fullName, role, tier, vStatus, parsed.data.district || 'Nashik', parsed.data.state || 'Maharashtra']
    );
    await db.query(`INSERT INTO notification_preferences (user_id) VALUES ($1)`, [newId]);
    user = {
      id: newId,
      email,
      full_name: fullName,
      role,
      verification_tier: tier,
      verification_status: vStatus,
      district: parsed.data.district || 'Nashik',
      state: parsed.data.state || 'Maharashtra',
    };
  }

  const tokens = await issueSessionTokens(c, user, parsed.data.deviceLabel || 'Web Browser');
  return c.json({ user: { ...user, adminCapable: ownerAdmin || user.role === 'admin' }, ...tokens });
});

authRoutes.post('/google', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      idToken: z.string().min(6),
      role: z.enum(['farmer', 'buyer', 'transporter']).optional(),
      deviceLabel: z.string().max(60).optional(),
    })
    .safeParse(body);

  if (!parsed.success) {
    return c.json({ error: 'Google ID token is required.' }, 400);
  }

  const env = c.get('env');
  const profile = await verifyGoogleIdToken(parsed.data.idToken, env);
  if (!profile) {
    return c.json({ error: 'Unable to verify Google identity token.' }, 401);
  }

  const db = c.get('db');
  const existing = await db.query<{
    id: string;
    email: string;
    full_name: string;
    role: 'farmer' | 'buyer' | 'transporter' | 'admin';
    google_sub: string | null;
    verification_tier: string;
    verification_status: string;
    district: string;
    state: string;
  }>(
    `SELECT id, email, full_name, role, google_sub, verification_tier, verification_status, district, state
     FROM users WHERE google_sub = $1 OR email = $2 LIMIT 1`,
    [profile.sub, profile.email]
  );

  const ownerAdmin = isAdminEmail(profile.email, env);
  let user = existing.rows[0];
  let accountLinked = false;
  if (user) {
    if (!user.google_sub) {
      await db.query(`UPDATE users SET google_sub = $1, updated_at = NOW() WHERE id = $2`, [profile.sub, user.id]);
      accountLinked = true;
    }
  } else {
    const newId = `usr-${generateRandomToken(8)}`;
    const role: 'farmer' | 'buyer' | 'transporter' | 'admin' = ownerAdmin
      ? 'admin'
      : parsed.data.role || 'buyer';
    const tier = ownerAdmin ? 'verified' : 'basic';
    const vStatus = ownerAdmin ? 'approved' : 'unsubmitted';
    await db.query(
      `INSERT INTO users (id, email, full_name, role, google_sub, verification_tier, verification_status)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [newId, profile.email, profile.name, role, profile.sub, tier, vStatus]
    );
    await db.query(`INSERT INTO notification_preferences (user_id) VALUES ($1)`, [newId]);
    user = {
      id: newId,
      email: profile.email,
      full_name: profile.name,
      role,
      google_sub: profile.sub,
      verification_tier: tier,
      verification_status: vStatus,
      district: 'Nashik',
      state: 'Maharashtra',
    };
  }

  const tokens = await issueSessionTokens(c, user, parsed.data.deviceLabel || 'Google Sign-In');
  return c.json({
    user: { ...user, adminCapable: ownerAdmin || user.role === 'admin' },
    accountLinked,
    ...tokens,
  });
});

// Switch active marketplace role (any non-admin role for normal users; all 4 roles for owner/ADMIN_EMAILS)
authRoutes.post('/role', requireAuth(), async (c) => {
  const actor = c.get('user')!;
  const env = c.get('env');
  const db = c.get('db');
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({ role: z.enum(['farmer', 'buyer', 'transporter', 'admin']) })
    .safeParse(body);

  if (!parsed.success) {
    return c.json({ error: 'Valid role required.' }, 400);
  }

  const ownerAdmin = isAdminEmail(actor.email, env) || actor.role === 'admin';
  if (parsed.data.role === 'admin' && !ownerAdmin) {
    return c.json({ error: 'Admin role requires explicit owner authorization.' }, 403);
  }

  await db.query(`UPDATE users SET role = $2, updated_at = NOW() WHERE id = $1`, [actor.sub, parsed.data.role]);
  const updated = await db.query<any>(
    `SELECT id, email, phone, full_name, role, verification_tier, verification_status, verification_notes,
            village_or_hub, district, state, coarse_lat, coarse_lng, business_type, crops_grown,
            vehicle_types, capacity_quintals, is_fpo, fpo_name, rating_avg, completed_deals_count,
            on_time_delivery_pct, dispute_count, helper_consent_recorded, created_at
     FROM users WHERE id = $1`,
    [actor.sub]
  );

  const user = updated.rows[0];
  const tokens = await issueSessionTokens(c, user, `Role Switch (${parsed.data.role})`);
  return c.json({
    user: { ...user, adminCapable: ownerAdmin },
    ...tokens,
  });
});

// Demo endpoint gated strictly to test harnesses or explicit ENABLE_DEMO_ACCOUNTS=true
authRoutes.post('/demo-login', async (c) => {
  const env = c.get('env');
  if (env.NODE_ENV !== 'test' && env.ENABLE_DEMO_ACCOUNTS !== 'true') {
    return c.json(
      { error: 'Demo accounts are disabled in live product mode. Sign in with Email OTP or Google.' },
      403
    );
  }

  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      email: z.string().email().optional(),
      role: z.enum(['farmer', 'buyer', 'transporter', 'admin']).optional(),
    })
    .safeParse(body);

  if (!parsed.success) {
    return c.json({ error: 'Invalid demo login request.' }, 400);
  }

  const db = c.get('db');
  const targetEmail =
    parsed.data.email?.toLowerCase() ||
    (parsed.data.role ? `${parsed.data.role}@mandimitra.demo` : 'farmer@mandimitra.demo');

  const res = await db.query<{
    id: string;
    email: string;
    full_name: string;
    role: 'farmer' | 'buyer' | 'transporter' | 'admin';
    verification_tier: string;
    verification_status: string;
    district: string;
    state: string;
    is_demo: boolean;
  }>(
    `SELECT id, email, full_name, role, verification_tier, verification_status, district, state, is_demo
     FROM users WHERE email = $1 AND is_demo = TRUE LIMIT 1`,
    [targetEmail]
  );

  const user = res.rows[0];
  if (!user) {
    return c.json({ error: 'Demo account not found.' }, 404);
  }

  const tokens = await issueSessionTokens(c, user, 'Test Console');
  return c.json({ user, ...tokens });
});

authRoutes.post('/refresh', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = z.object({ refreshToken: z.string().min(10) }).safeParse(body);
  if (!parsed.success) return c.json({ error: 'Refresh token required.' }, 400);

  const db = c.get('db');
  const hash = await sha256Hex(parsed.data.refreshToken);
  const sessRes = await db.query<{
    id: string;
    user_id: string;
    email: string;
    role: 'farmer' | 'buyer' | 'transporter' | 'admin';
    expires_at: string;
  }>(
    `SELECT s.id, s.user_id, u.email, u.role, s.expires_at
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.refresh_token_hash = $1 AND s.revoked_at IS NULL`,
    [hash]
  );
  const sess = sessRes.rows[0];
  if (!sess || new Date(sess.expires_at).getTime() < Date.now()) {
    return c.json({ error: 'Session expired or revoked.' }, 401);
  }

  const nextRefresh = generateRandomToken(32);
  const nextHash = await sha256Hex(nextRefresh);
  await db.query(`UPDATE sessions SET refresh_token_hash = $1, last_active_at = NOW() WHERE id = $2`, [
    nextHash,
    sess.id,
  ]);

  const accessToken = await signAccessToken(
    { sub: sess.user_id, role: sess.role, email: sess.email, sid: sess.id },
    getAuthSecret(c.get('env')),
    3600
  );
  return c.json({ accessToken, refreshToken: nextRefresh, sessionId: sess.id });
});

authRoutes.post('/logout', requireAuth(), async (c) => {
  const user = c.get('user')!;
  await c.get('db').query(`UPDATE sessions SET revoked_at = NOW() WHERE id = $1`, [user.sid]);
  return c.json({ ok: true });
});

authRoutes.post('/logout-all', requireAuth(), async (c) => {
  const user = c.get('user')!;
  await c.get('db').query(`UPDATE sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`, [user.sub]);
  return c.json({ ok: true });
});

authRoutes.post('/consent', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      policyType: z.enum(['privacy', 'terms', 'marketing']),
      policyVersion: z.string().min(1).max(32),
      email: z.string().email().optional(),
    })
    .safeParse(body);
  if (!parsed.success) return c.json({ error: 'Valid consent details required.' }, 400);

  const user = c.get('user');
  const ipHash = await sha256Hex(c.req.header('cf-connecting-ip') || '127.0.0.1');
  const id = `cns-${generateRandomToken(8)}`;
  await c.get('db').query(
    `INSERT INTO consent_logs (id, user_id, email, policy_type, policy_version, ip_hash) VALUES ($1,$2,$3,$4,$5,$6)`,
    [id, user?.sub || null, parsed.data.email || user?.email || '', parsed.data.policyType, parsed.data.policyVersion, ipHash.slice(0, 24)]
  );
  return c.json({ ok: true, id }, 201);
});

authRoutes.get('/export', requireAuth(), async (c) => {
  const user = c.get('user')!;
  const db = c.get('db');
  const [profile, listings, bids, deals, demands, alerts, consents, tickets] = await Promise.all([
    db.query(`SELECT id, email, phone, full_name, role, verification_tier, village_or_hub, district, state, business_type, crops_grown, created_at FROM users WHERE id = $1`, [user.sub]),
    db.query(`SELECT * FROM listings WHERE farmer_id = $1`, [user.sub]),
    db.query(`SELECT * FROM bids WHERE buyer_id = $1`, [user.sub]),
    db.query(`SELECT * FROM deals WHERE farmer_id = $1 OR buyer_id = $1`, [user.sub]),
    db.query(`SELECT * FROM buyer_demands WHERE buyer_id = $1`, [user.sub]),
    db.query(`SELECT * FROM price_alerts WHERE user_id = $1`, [user.sub]),
    db.query(`SELECT * FROM consent_logs WHERE user_id = $1`, [user.sub]),
    db.query(`SELECT * FROM support_tickets WHERE user_id = $1`, [user.sub]),
  ]);

  return c.json({
    exportedAtIso: new Date().toISOString(),
    profile: profile.rows[0] || null,
    listings: listings.rows,
    bids: bids.rows,
    deals: deals.rows,
    demands: demands.rows,
    priceAlerts: alerts.rows,
    consents: consents.rows,
    supportTickets: tickets.rows,
  });
});

authRoutes.delete('/account', requireAuth(), async (c) => {
  const user = c.get('user')!;
  const body = await c.req.json().catch(() => null);
  const parsed = z.object({ confirmPhrase: z.literal('DELETE') }).safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Type DELETE in confirmPhrase to permanently delete your account.' }, 400);
  }

  const db = c.get('db');
  const env = c.get('env');
  const anonEmail = `deleted-${user.sub}@redacted.mandimitra.in`;

  await db.query(`UPDATE sessions SET revoked_at = NOW() WHERE user_id = $1`, [user.sub]);
  await db.query(`DELETE FROM device_tokens WHERE user_id = $1`, [user.sub]);
  await db.query(`DELETE FROM price_alerts WHERE user_id = $1`, [user.sub]);
  await db.query(
    `UPDATE users SET
       email = $2,
       phone = NULL,
       full_name = 'Deleted User',
       google_sub = NULL,
       verification_doc_url = NULL,
       verification_notes = 'Account anonymized per DPDP deletion request',
       village_or_hub = 'Redacted',
       updated_at = NOW()
     WHERE id = $1`,
    [user.sub, anonEmail]
  );

  await dispatchManagedEmail(db, env, {
    toEmail: user.email,
    toName: 'MandiMitra User',
    subject: 'MandiMitra Account Deletion Confirmation',
    htmlContent: `<p>Your MandiMitra profile, device tokens, and active sessions have been revoked and personal fields redacted per India DPDP Act 2023.</p>`,
    category: 'auth',
    priority: 'auth',
  });

  return c.json({ ok: true, status: 'deleted' });
});

authRoutes.get('/sessions', requireAuth(), async (c) => {
  const user = c.get('user')!;
  const res = await c.get('db').query(
    `SELECT id, device_label, user_agent, last_active_at, created_at, (id = $2) AS is_current
     FROM sessions WHERE user_id = $1 AND revoked_at IS NULL ORDER BY last_active_at DESC`,
    [user.sub, user.sid]
  );
  return c.json({ sessions: res.rows });
});

authRoutes.delete('/sessions/:id', requireAuth(), async (c) => {
  const user = c.get('user')!;
  const sid = c.req.param('id');
  const res = await c.get('db').query(
    `UPDATE sessions SET revoked_at = NOW() WHERE id = $1 AND user_id = $2 RETURNING id`,
    [sid, user.sub]
  );
  if (res.rowCount === 0) return c.json({ error: 'Session not found.' }, 404);
  return c.json({ ok: true });
});

authRoutes.get('/me', requireAuth(), async (c) => {
  const user = c.get('user')!;
  const db = c.get('db');
  const env = c.get('env');
  const res = await db.query<any>(
    `SELECT id, email, phone, full_name, role, verification_tier, verification_status, verification_notes,
            village_or_hub, district, state, coarse_lat, coarse_lng, business_type, crops_grown,
            vehicle_types, capacity_quintals, is_fpo, fpo_name, rating_avg, completed_deals_count,
            on_time_delivery_pct, dispute_count, helper_consent_recorded, created_at
     FROM users WHERE id = $1`,
    [user.sub]
  );
  if (!res.rows[0]) return c.json({ error: 'User not found.' }, 404);
  const fpoMembers = await db.query(
    `SELECT id, member_name, village, share_pct FROM fpo_members WHERE fpo_user_id = $1`,
    [user.sub]
  );
  return c.json({
    user: {
      ...res.rows[0],
      adminCapable: isAdminEmail(res.rows[0].email, env) || res.rows[0].role === 'admin',
    },
    fpoMembers: fpoMembers.rows,
  });
});

authRoutes.patch('/profile', requireAuth(), async (c) => {
  const user = c.get('user')!;
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      fullName: z.string().min(2).max(80).optional(),
      phone: z.string().max(24).optional(),
      villageOrHub: z.string().max(100).optional(),
      district: z.string().max(80).optional(),
      state: z.string().max(80).optional(),
      businessType: z.string().max(100).optional(),
      cropsGrown: z.string().max(160).optional(),
      vehicleTypes: z.string().max(120).optional(),
      capacityQuintals: z.number().min(0).max(500).optional(),
      isFpo: z.boolean().optional(),
      fpoName: z.string().max(100).optional(),
    })
    .safeParse(body);

  if (!parsed.success) return c.json({ error: 'Invalid profile update.', issues: parsed.error.issues }, 400);

  const d = parsed.data;
  await c.get('db').query(
    `UPDATE users SET
       full_name = COALESCE($2, full_name),
       phone = COALESCE($3, phone),
       village_or_hub = COALESCE($4, village_or_hub),
       district = COALESCE($5, district),
       state = COALESCE($6, state),
       business_type = COALESCE($7, business_type),
       crops_grown = COALESCE($8, crops_grown),
       vehicle_types = COALESCE($9, vehicle_types),
       capacity_quintals = COALESCE($10, capacity_quintals),
       is_fpo = COALESCE($11, is_fpo),
       fpo_name = COALESCE($12, fpo_name),
       updated_at = NOW()
     WHERE id = $1`,
    [
      user.sub,
      d.fullName ?? null,
      d.phone ?? null,
      d.villageOrHub ?? null,
      d.district ?? null,
      d.state ?? null,
      d.businessType ?? null,
      d.cropsGrown ?? null,
      d.vehicleTypes ?? null,
      d.capacityQuintals ?? null,
      d.isFpo ?? null,
      d.fpoName ?? null,
    ]
  );
  return c.json({ ok: true });
});

authRoutes.post('/verification/submit', requireAuth(), async (c) => {
  const user = c.get('user')!;
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      documentReference: z.string().min(4).max(300),
      docUrl: z.string().max(400).optional(),
    })
    .safeParse(body);
  if (!parsed.success) return c.json({ error: 'Document details required.' }, 400);

  await c.get('db').query(
    `UPDATE users SET verification_status = 'pending', verification_notes = $2, verification_doc_url = $3, updated_at = NOW()
     WHERE id = $1`,
    [user.sub, parsed.data.documentReference, parsed.data.docUrl || null]
  );
  return c.json({ ok: true, status: 'pending' });
});

authRoutes.post('/helper-onboard', requireAuth(['farmer', 'admin']), async (c) => {
  const helper = c.get('user')!;
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      fullName: z.string().min(2).max(80),
      email: z.string().email().optional(),
      phone: z.string().min(6).max(20),
      villageOrHub: z.string().min(2).max(80),
      district: z.string().min(2).max(80),
      state: z.string().min(2).max(80),
      cropsGrown: z.string().min(2).max(160),
      sharePct: z.number().min(1).max(100).optional(),
      consentConfirmed: z.literal(true),
      consentNote: z.string().min(5).max(240),
    })
    .safeParse(body);

  if (!parsed.success) {
    return c.json({ error: 'Valid farmer details and explicit consent confirmation are required.', issues: parsed.error.issues }, 400);
  }

  const db = c.get('db');
  const d = parsed.data;
  const newId = `usr-assisted-${generateRandomToken(6)}`;
  const synthEmail = (d.email || `${d.phone.replace(/\D/g, '')}@assisted.mandimitra.in`).toLowerCase();

  const dup = await db.query(`SELECT id FROM users WHERE email = $1`, [synthEmail]);
  if (dup.rowCount > 0) {
    return c.json({ error: 'A farmer account with that email/phone identifier already exists.' }, 409);
  }

  await db.query(
    `INSERT INTO users (
      id, email, phone, full_name, role, verification_tier, verification_status,
      village_or_hub, district, state, crops_grown, onboarded_by_user_id,
      helper_consent_recorded, helper_consent_note
    ) VALUES ($1,$2,$3,$4,'farmer','basic','pending',$5,$6,$7,$8,$9,TRUE,$10)`,
    [
      newId,
      synthEmail,
      d.phone,
      d.fullName,
      d.villageOrHub,
      d.district,
      d.state,
      d.cropsGrown,
      helper.sub,
      d.consentNote,
    ]
  );

  await db.query(`INSERT INTO notification_preferences (user_id) VALUES ($1)`, [newId]);

  if (d.sharePct) {
    await db.query(
      `INSERT INTO fpo_members (id, fpo_user_id, member_user_id, member_name, village, share_pct)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [`fpo-${generateRandomToken(6)}`, helper.sub, newId, d.fullName, d.villageOrHub, d.sharePct]
    );
  }

  return c.json(
    {
      ok: true,
      farmer: {
        id: newId,
        email: synthEmail,
        fullName: d.fullName,
        district: d.district,
        onboardedBy: helper.sub,
        consentRecorded: true,
      },
    },
    201
  );
});
