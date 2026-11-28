import { Hono } from 'hono';
import { z } from 'zod';
import { generateRandomToken } from '../lib/crypto.js';
import { dispatchManagedEmail, verifyTurnstileToken } from '../lib/integrations.js';
import { requireAuth, type AppBindings } from '../middleware.js';

export const supportRoutes = new Hono<AppBindings>();

supportRoutes.get('/app-version', async (c) => {
  const db = c.get('db');
  const env = c.get('env');
  const res = await db
    .query<{ key: string; value_json: string }>(
      `SELECT key, value_json FROM platform_settings WHERE key IN ('min_app_version', 'apk_download_url')`
    )
    .catch(() => ({ rows: [] as Array<{ key: string; value_json: string }> }));

  const map = new Map(res.rows.map((r) => [r.key, JSON.parse(r.value_json)]));
  return c.json({
    latestVersion: '1.0.0',
    minSupportedVersion: String(map.get('min_app_version') || '1.0.0'),
    apkDownloadUrl:
      env.APK_DOWNLOAD_URL ||
      String(
        map.get('apk_download_url') ||
          'https://github.com/Sayantan-Sinha-GIT/MandiMitra/releases/download/v1.0.0/mandimitra-v1.apk'
      ),
  });
});

supportRoutes.post('/tickets', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      email: z.string().email(),
      category: z.enum(['support', 'bug', 'account_deletion', 'feedback']).default('support'),
      subject: z.string().min(3).max(140),
      message: z.string().min(6).max(2000),
      turnstileToken: z.string().optional(),
      diagnostics: z.record(z.unknown()).optional(),
    })
    .safeParse(body);

  if (!parsed.success) {
    return c.json({ error: 'Valid support ticket fields are required.', issues: parsed.error.issues }, 400);
  }

  const env = c.get('env');
  const ip = c.req.header('cf-connecting-ip') || '127.0.0.1';
  const okTurnstile = await verifyTurnstileToken(parsed.data.turnstileToken, ip, env);
  if (!okTurnstile) {
    return c.json({ error: 'Verification check failed. Please retry.' }, 400);
  }

  const db = c.get('db');
  const user = c.get('user');
  const id = `tkt-${generateRandomToken(8)}`;
  const cleanEmail = parsed.data.email.toLowerCase().trim();

  await db.query(
    `INSERT INTO support_tickets (id, user_id, email, category, subject, message, diagnostics_json)
     VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [
      id,
      user?.sub || null,
      cleanEmail,
      parsed.data.category,
      parsed.data.subject,
      parsed.data.message,
      JSON.stringify(parsed.data.diagnostics || {}),
    ]
  );

  // Send confirmation via Brevo if configured (non-blocking if quota reserved)
  await dispatchManagedEmail(db, env, {
    toEmail: cleanEmail,
    toName: cleanEmail.split('@')[0] || 'MandiMitra User',
    subject: `MandiMitra Request Received (${id})`,
    htmlContent: `<p>We received your ${parsed.data.category.replace('_', ' ')} request (<strong>${id}</strong>): ${parsed.data.subject}.</p>`,
    category: 'support',
    priority: 'normal',
  });

  return c.json({ ok: true, id, status: 'open' }, 201);
});

supportRoutes.get('/tickets', requireAuth(['admin']), async (c) => {
  const res = await c.get('db').query(`SELECT * FROM support_tickets ORDER BY created_at DESC LIMIT 80`);
  return c.json({ tickets: res.rows });
});
