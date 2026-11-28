import { Hono } from 'hono';
import { z } from 'zod';
import { generateRandomToken, hmacSignHex } from '../lib/crypto.js';
import { requireAuth, type AppBindings } from '../middleware.js';
import { createNotification } from '../services/notify.js';

export const paymentRoutes = new Hono<AppBindings>();

function timingSafeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

paymentRoutes.get('/deal/:dealId', requireAuth(), async (c) => {
  const user = c.get('user')!;
  const dealId = c.req.param('dealId');
  const db = c.get('db');

  const dRes = await db.query<{
    id: string;
    farmer_id: string;
    buyer_id: string;
    total_amount: number;
    commission_bps: number;
    commission_inr: number;
    payment_protection_mode: string;
  }>(
    `SELECT id, farmer_id, buyer_id, total_amount, commission_bps, commission_inr, payment_protection_mode
     FROM deals WHERE id = $1`,
    [dealId]
  );
  const deal = dRes.rows[0];
  if (!deal) return c.json({ error: 'Deal not found.' }, 404);
  if (deal.farmer_id !== user.sub && deal.buyer_id !== user.sub && user.role !== 'admin') {
    return c.json({ error: 'Forbidden.' }, 403);
  }

  const pRes = await db.query(`SELECT * FROM payments WHERE deal_id = $1 ORDER BY created_at DESC`, [dealId]);
  const env = c.get('env');
  return c.json({
    dealSummary: deal,
    payments: pRes.rows,
    gatewayConfigured: Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET),
    keyId: env.RAZORPAY_KEY_ID || null,
  });
});

paymentRoutes.post('/orders', requireAuth(['buyer', 'admin']), async (c) => {
  const actor = c.get('user')!;
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      dealId: z.string().min(3),
      idempotencyKey: z.string().min(6).max(80).optional(),
    })
    .safeParse(body);
  if (!parsed.success) return c.json({ error: 'dealId is required.' }, 400);

  const db = c.get('db');
  const env = c.get('env');
  const idemKey =
    c.req.header('idempotency-key') || parsed.data.idempotencyKey || `pay-${parsed.data.dealId}-${generateRandomToken(6)}`;

  const existing = await db.query(`SELECT * FROM payments WHERE idempotency_key = $1 LIMIT 1`, [idemKey]);
  if (existing.rows[0]) {
    return c.json({ ok: true, idempotentReplay: true, payment: existing.rows[0], keyId: env.RAZORPAY_KEY_ID || null });
  }

  const dRes = await db.query<{
    id: string;
    farmer_id: string;
    buyer_id: string;
    total_amount: number;
    invoice_number: string;
    commission_bps: number;
    commission_inr: number;
  }>(`SELECT id, farmer_id, buyer_id, total_amount, invoice_number, commission_bps, commission_inr FROM deals WHERE id = $1`, [
    parsed.data.dealId,
  ]);
  const deal = dRes.rows[0];
  if (!deal) return c.json({ error: 'Deal not found.' }, 404);
  if (deal.buyer_id !== actor.sub && actor.role !== 'admin') {
    return c.json({ error: 'Only the deal buyer or admin can initiate payment.' }, 403);
  }

  const amountInr = Number(deal.total_amount);
  const commissionBps = Number(deal.commission_bps || 150);
  const commissionInr = Number(deal.commission_inr || Math.round(((amountInr * commissionBps) / 10000) * 100) / 100);
  const netPayoutInr = Math.round((amountInr - commissionInr) * 100) / 100;

  let provider: 'razorpay' | 'direct' = 'direct';
  let protectionMode: 'razorpay_route' | 'razorpay_order' | 'direct_settlement' = 'direct_settlement';
  let providerOrderId: string | null = null;

  if (env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET) {
    const authToken = btoa(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`);
    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        authorization: `Basic ${authToken}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        amount: Math.round(amountInr * 100),
        currency: 'INR',
        receipt: deal.invoice_number,
        notes: { dealId: deal.id, commissionInr: String(commissionInr) },
      }),
    });
    if (!rzpRes.ok) {
      const errTxt = await rzpRes.text().catch(() => '');
      return c.json({ error: `Razorpay order creation failed: ${errTxt.slice(0, 180)}` }, 502);
    }
    const rzpJson = (await rzpRes.json()) as { id: string };
    provider = 'razorpay';
    protectionMode = 'razorpay_order';
    providerOrderId = rzpJson.id;
  }

  const payId = `pay-${generateRandomToken(8)}`;
  await db.query(
    `INSERT INTO payments (
      id, deal_id, payer_id, payee_id, provider, protection_mode, provider_order_id,
      amount_inr, commission_bps, commission_inr, net_payout_inr, status, hold_status, idempotency_key
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'created',$12,$13)`,
    [
      payId,
      deal.id,
      deal.buyer_id,
      deal.farmer_id,
      provider,
      protectionMode,
      providerOrderId,
      amountInr,
      commissionBps,
      commissionInr,
      netPayoutInr,
      provider === 'razorpay' ? 'held' : 'none',
      idemKey,
    ]
  );

  await db.query(`UPDATE deals SET payment_protection_mode = $2 WHERE id = $1`, [deal.id, protectionMode]);

  const saved = await db.query(`SELECT * FROM payments WHERE id = $1`, [payId]);
  return c.json({ ok: true, payment: saved.rows[0], keyId: env.RAZORPAY_KEY_ID || null }, 201);
});

paymentRoutes.post('/webhook/razorpay', async (c) => {
  const env = c.get('env');
  const db = c.get('db');
  if (!env.RAZORPAY_WEBHOOK_SECRET) {
    return c.json({ error: 'RAZORPAY_WEBHOOK_SECRET is not configured.' }, 503);
  }
  const rawBody = await c.req.text();
  const signature = c.req.header('x-razorpay-signature') || '';
  const expected = await hmacSignHex(env.RAZORPAY_WEBHOOK_SECRET, rawBody);
  if (!signature || !timingSafeHexEqual(signature.toLowerCase(), expected.toLowerCase())) {
    return c.json({ error: 'Invalid Razorpay webhook signature.' }, 401);
  }

  const payload = JSON.parse(rawBody) as {
    event?: string;
    payload?: { payment?: { entity?: { id?: string; order_id?: string } } };
  };
  const eventType = payload.event || 'unknown';
  const rzpPaymentId = payload.payload?.payment?.entity?.id || '';
  const rzpOrderId = payload.payload?.payment?.entity?.order_id || '';
  const eventId = c.req.header('x-razorpay-event-id') || `${eventType}:${rzpPaymentId || rzpOrderId}`;

  const dup = await db.query(`SELECT id FROM webhook_events WHERE provider = 'razorpay' AND event_id = $1`, [eventId]);
  if (dup.rowCount > 0) {
    return c.json({ ok: true, idempotentReplay: true });
  }

  await db.query(
    `INSERT INTO webhook_events (id, provider, event_id, event_type, payload_json) VALUES ($1,'razorpay',$2,$3,$4)`,
    [`whk-${generateRandomToken(8)}`, eventId, eventType, rawBody.slice(0, 4000)]
  );

  if (rzpOrderId && (eventType === 'payment.captured' || eventType === 'order.paid')) {
    const pRes = await db.query<{ id: string; deal_id: string; payee_id: string }>(
      `UPDATE payments SET status = 'captured', provider_payment_id = COALESCE($2, provider_payment_id), hold_status = 'held', updated_at = NOW()
       WHERE provider_order_id = $1 RETURNING id, deal_id, payee_id`,
      [rzpOrderId, rzpPaymentId || null]
    );
    const p = pRes.rows[0];
    if (p) {
      await db.query(`UPDATE deals SET payment_buyer_confirmed = TRUE, updated_at = NOW() WHERE id = $1`, [p.deal_id]);
      await createNotification(db, {
        userId: p.payee_id,
        category: 'deal',
        title: 'Protected gateway payment captured',
        body: `Payment captured on deal ${p.deal_id}. Confirm delivery/receipt to settle.`,
        linkPath: `/deals/${p.deal_id}`,
        env,
      });
    }
  }

  return c.json({ ok: true });
});

paymentRoutes.post('/webhook/brevo', async (c) => {
  const db = c.get('db');
  const rawBody = await c.req.text();
  const payload = JSON.parse(rawBody || '{}') as {
    event?: string;
    email?: string;
    'message-id'?: string;
  };
  const ev = (payload.event || '').toLowerCase();
  const email = (payload.email || '').toLowerCase().trim();
  const eventId = `${ev}:${email}:${payload['message-id'] || Date.now()}`;

  await db.query(
    `INSERT INTO webhook_events (id, provider, event_id, event_type, payload_json)
     VALUES ($1,'brevo',$2,$3,$4) ON CONFLICT (provider, event_id) DO NOTHING`,
    [`whk-${generateRandomToken(8)}`, eventId, ev || 'unknown', rawBody.slice(0, 2000)]
  );

  if (email && ['hard_bounce', 'spam', 'unsubscribed'].includes(ev)) {
    await db.query(
      `INSERT INTO email_suppressions (email, reason) VALUES ($1,$2)
       ON CONFLICT (email) DO UPDATE SET reason = EXCLUDED.reason`,
      [email, ev]
    );
  }
  return c.json({ ok: true });
});

paymentRoutes.post('/:id/release', requireAuth(), async (c) => {
  const actor = c.get('user')!;
  const id = c.req.param('id');
  const db = c.get('db');
  const pRes = await db.query<any>(`SELECT * FROM payments WHERE id = $1`, [id]);
  const p = pRes.rows[0];
  if (!p) return c.json({ error: 'Payment record not found.' }, 404);
  if (p.payer_id !== actor.sub && actor.role !== 'admin') {
    return c.json({ error: 'Only buyer/payer or admin can release funds.' }, 403);
  }
  await db.query(`UPDATE payments SET status = 'released', hold_status = 'released', updated_at = NOW() WHERE id = $1`, [id]);
  await db.query(
    `UPDATE deals SET payment_buyer_confirmed = TRUE, payment_farmer_confirmed = TRUE, status = 'completed', updated_at = NOW() WHERE id = $1`,
    [p.deal_id]
  );
  return c.json({ ok: true, status: 'released' });
});

paymentRoutes.post('/:id/refund', requireAuth(['admin']), async (c) => {
  const actor = c.get('user')!;
  const id = c.req.param('id');
  const db = c.get('db');
  const pRes = await db.query<any>(`SELECT * FROM payments WHERE id = $1`, [id]);
  if (!pRes.rows[0]) return c.json({ error: 'Payment record not found.' }, 404);
  await db.query(`UPDATE payments SET status = 'refunded', hold_status = 'refunded', updated_at = NOW() WHERE id = $1`, [id]);
  await db.query(
    `INSERT INTO admin_audit_logs (id, actor_id, action, target_type, target_id, details_json)
     VALUES ($1,$2,'PAYMENT_REFUND','payment',$3,'{"source":"admin_mediation"}')`,
    [`adm-${generateRandomToken(8)}`, actor.sub, id]
  );
  return c.json({ ok: true, status: 'refunded' });
});
