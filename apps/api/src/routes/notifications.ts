import { Hono } from 'hono';
import { z } from 'zod';
import { generateRandomToken } from '../lib/crypto.js';
import { requireAuth, type AppBindings } from '../middleware.js';

export const notificationRoutes = new Hono<AppBindings>();

notificationRoutes.get('/', requireAuth(), async (c) => {
  const user = c.get('user')!;
  const res = await c.get('db').query(
    `SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 60`,
    [user.sub]
  );
  const unreadCount = res.rows.filter((r: any) => !r.read_at).length;
  return c.json({ notifications: res.rows, unreadCount });
});

notificationRoutes.post('/:id/read', requireAuth(), async (c) => {
  const user = c.get('user')!;
  const id = c.req.param('id');
  await c.get('db').query(`UPDATE notifications SET read_at = NOW() WHERE id = $1 AND user_id = $2`, [id, user.sub]);
  return c.json({ ok: true });
});

notificationRoutes.post('/read-all', requireAuth(), async (c) => {
  const user = c.get('user')!;
  await c.get('db').query(`UPDATE notifications SET read_at = NOW() WHERE user_id = $1 AND read_at IS NULL`, [user.sub]);
  return c.json({ ok: true });
});

notificationRoutes.get('/preferences', requireAuth(), async (c) => {
  const user = c.get('user')!;
  const res = await c.get('db').query(`SELECT * FROM notification_preferences WHERE user_id = $1`, [user.sub]);
  const devs = await c.get('db').query(
    `SELECT id, platform, last_seen_at, created_at FROM device_tokens WHERE user_id = $1`,
    [user.sub]
  );
  return c.json({ preferences: res.rows[0] || null, devices: devs.rows });
});

notificationRoutes.patch('/preferences', requireAuth(), async (c) => {
  const user = c.get('user')!;
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      push_bids: z.boolean().optional(),
      push_deals: z.boolean().optional(),
      push_logistics: z.boolean().optional(),
      push_price_alerts: z.boolean().optional(),
      email_deal_summary: z.boolean().optional(),
      email_weekly_digest: z.boolean().optional(),
    })
    .safeParse(body);
  if (!parsed.success) return c.json({ error: 'Invalid preferences.' }, 400);

  const d = parsed.data;
  await c.get('db').query(
    `UPDATE notification_preferences SET
       push_bids = COALESCE($2, push_bids),
       push_deals = COALESCE($3, push_deals),
       push_logistics = COALESCE($4, push_logistics),
       push_price_alerts = COALESCE($5, push_price_alerts),
       email_deal_summary = COALESCE($6, email_deal_summary),
       email_weekly_digest = COALESCE($7, email_weekly_digest),
       updated_at = NOW()
     WHERE user_id = $1`,
    [
      user.sub,
      d.push_bids ?? null,
      d.push_deals ?? null,
      d.push_logistics ?? null,
      d.push_price_alerts ?? null,
      d.email_deal_summary ?? null,
      d.email_weekly_digest ?? null,
    ]
  );
  return c.json({ ok: true });
});

notificationRoutes.post('/devices', requireAuth(), async (c) => {
  const user = c.get('user')!;
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      token: z.string().min(8).max(500),
      platform: z.enum(['android', 'web']),
    })
    .safeParse(body);
  if (!parsed.success) return c.json({ error: 'Valid FCM device token required.' }, 400);

  const id = `dev-${generateRandomToken(8)}`;
  await c.get('db').query(
    `INSERT INTO device_tokens (id, user_id, token, platform) VALUES ($1,$2,$3,$4)
     ON CONFLICT (token) DO UPDATE SET user_id = EXCLUDED.user_id, last_seen_at = NOW()`,
    [id, user.sub, parsed.data.token, parsed.data.platform]
  );
  return c.json({ ok: true, id }, 201);
});

notificationRoutes.delete('/devices/:id', requireAuth(), async (c) => {
  const user = c.get('user')!;
  const id = c.req.param('id');
  await c.get('db').query(`DELETE FROM device_tokens WHERE id = $1 AND user_id = $2`, [id, user.sub]);
  return c.json({ ok: true });
});
