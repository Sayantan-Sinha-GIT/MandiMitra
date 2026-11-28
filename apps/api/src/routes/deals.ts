import { Hono } from 'hono';
import { z } from 'zod';
import { generateDealInvoicePdf } from '@mandimitra/domain';
import { generateRandomToken } from '../lib/crypto.js';
import { dispatchManagedEmail } from '../lib/integrations.js';
import { requireAuth, type AppBindings } from '../middleware.js';
import { createNotification } from '../services/notify.js';

export const dealRoutes = new Hono<AppBindings>();

dealRoutes.get('/', requireAuth(), async (c) => {
  const user = c.get('user')!;
  const db = c.get('db');
  const whereSql = user.role === 'admin' ? '' : `WHERE d.farmer_id = $1 OR d.buyer_id = $1`;
  const params = user.role === 'admin' ? [] : [user.sub];

  const res = await db.query(
    `SELECT d.*, l.variety, l.grade, l.pickup_district, l.pickup_state, c.name AS crop_name, c.image_url AS crop_image_url,
            f.full_name AS farmer_name, b.full_name AS buyer_name
     FROM deals d
     JOIN listings l ON l.id = d.listing_id
     JOIN crop_catalog c ON c.id = l.crop_id
     JOIN users f ON f.id = d.farmer_id
     JOIN users b ON b.id = d.buyer_id
     ${whereSql}
     ORDER BY d.created_at DESC`,
    params
  );

  return c.json({ deals: res.rows });
});

dealRoutes.get('/:id', requireAuth(), async (c) => {
  const user = c.get('user')!;
  const id = c.req.param('id');
  const db = c.get('db');

  const res = await db.query<Record<string, any>>(
    `SELECT d.*, l.variety, l.grade, l.pickup_village, l.pickup_district, l.pickup_state, l.exact_pickup_address,
            c.name AS crop_name, c.image_url AS crop_image_url,
            f.full_name AS farmer_name, f.phone AS farmer_phone, f.email AS farmer_email, f.rating_avg AS farmer_rating,
            b.full_name AS buyer_name, b.phone AS buyer_phone, b.email AS buyer_email, b.rating_avg AS buyer_rating
     FROM deals d
     JOIN listings l ON l.id = d.listing_id
     JOIN crop_catalog c ON c.id = l.crop_id
     JOIN users f ON f.id = d.farmer_id
     JOIN users b ON b.id = d.buyer_id
     WHERE d.id = $1`,
    [id]
  );

  const deal = res.rows[0];
  if (!deal) return c.json({ error: 'Deal not found.' }, 404);
  if (deal.farmer_id !== user.sub && deal.buyer_id !== user.sub && user.role !== 'admin') {
    return c.json({ error: 'Forbidden: you are not a party to this deal.' }, 403);
  }

  // Privacy rule: reveal counterparty phone & exact pickup address only after contact_shared is true (both confirmed)
  if (!deal.contact_shared && user.role !== 'admin') {
    if (user.sub !== deal.farmer_id) {
      deal.farmer_phone = 'Hidden until both parties confirm deal';
      deal.farmer_email = 'Hidden until deal confirmed';
      deal.exact_pickup_address = `${deal.pickup_village}, ${deal.pickup_district} (Exact gate shared upon confirmation)`;
    }
    if (user.sub !== deal.buyer_id) {
      deal.buyer_phone = 'Hidden until both parties confirm deal';
      deal.buyer_email = 'Hidden until deal confirmed';
    }
  }

  const msgs = await db.query(
    `SELECT m.*, u.full_name AS sender_name, u.role AS sender_role
     FROM messages m JOIN users u ON u.id = m.sender_id
     WHERE m.deal_id = $1 ORDER BY m.created_at ASC`,
    [id]
  );
  const ratings = await db.query(`SELECT * FROM ratings WHERE deal_id = $1`, [id]);
  const disputes = await db.query(`SELECT * FROM disputes WHERE deal_id = $1 ORDER BY created_at DESC`, [id]);

  return c.json({ deal, messages: msgs.rows, ratings: ratings.rows, disputes: disputes.rows });
});

dealRoutes.post('/:id/confirm', requireAuth(), async (c) => {
  const user = c.get('user')!;
  const id = c.req.param('id');
  const body = await c.req.json().catch(() => ({}));
  const parsed = z
    .object({
      paymentMethod: z.enum(['upi', 'bank_transfer', 'cod']).optional(),
      pickupWindow: z.string().max(120).optional(),
    })
    .safeParse(body);
  if (!parsed.success) return c.json({ error: 'Invalid deal confirmation input.' }, 400);

  const db = c.get('db');
  const env = c.get('env');
  const res = await db.query<Record<string, any>>(`SELECT * FROM deals WHERE id = $1`, [id]);
  const deal = res.rows[0];
  if (!deal) return c.json({ error: 'Deal not found.' }, 404);
  if (deal.farmer_id !== user.sub && deal.buyer_id !== user.sub && user.role !== 'admin') {
    return c.json({ error: 'Forbidden.' }, 403);
  }

  const farmerConfirmed = deal.farmer_confirmed || user.sub === deal.farmer_id;
  const buyerConfirmed = deal.buyer_confirmed || user.sub === deal.buyer_id;
  const bothConfirmed = Boolean(farmerConfirmed && buyerConfirmed);
  const nextStatus = bothConfirmed && deal.status === 'pending_confirmation' ? 'confirmed' : deal.status;

  await db.query(
    `UPDATE deals SET
       farmer_confirmed = $2,
       buyer_confirmed = $3,
       contact_shared = $4,
       status = $5,
       payment_method = COALESCE($6, payment_method),
       pickup_window = COALESCE($7, pickup_window),
       updated_at = NOW()
     WHERE id = $1`,
    [
      id,
      farmerConfirmed,
      buyerConfirmed,
      bothConfirmed,
      nextStatus,
      parsed.data.paymentMethod ?? null,
      parsed.data.pickupWindow ?? null,
    ]
  );

  const counterpartyId = user.sub === deal.farmer_id ? deal.buyer_id : deal.farmer_id;
  await createNotification(db, {
    userId: counterpartyId,
    category: 'deal',
    title: bothConfirmed ? 'Deal confirmed — contacts unlocked' : 'Counterparty confirmed deal terms',
    body: `Deal ${deal.invoice_number} updated (${nextStatus}).`,
    linkPath: `/deals/${id}`,
    env,
  });

  if (bothConfirmed) {
    const parties = await db.query<{ email: string; full_name: string; email_deal_summary: boolean }>(
      `SELECT u.email, u.full_name, COALESCE(np.email_deal_summary, TRUE) AS email_deal_summary
       FROM users u
       LEFT JOIN notification_preferences np ON np.user_id = u.id
       WHERE u.id IN ($1,$2)`,
      [deal.farmer_id, deal.buyer_id]
    );
    for (const p of parties.rows) {
      if (!p.email_deal_summary || p.email.endsWith('.demo')) continue;
      await dispatchManagedEmail(db, env, {
        toEmail: p.email,
        toName: p.full_name,
        subject: `MandiMitra Deal Confirmed: ${deal.invoice_number}`,
        htmlContent: `<p>Both parties confirmed deal <strong>${deal.invoice_number}</strong> for ${deal.quantity} ${deal.unit} at ₹${deal.price_per_unit}/${deal.unit} (Total ₹${deal.total_amount}). Protection mode: ${deal.payment_protection_mode || 'direct_settlement'}.</p>`,
        category: 'transactional',
        priority: 'normal',
      });
    }
  }

  return c.json({ ok: true, status: nextStatus, contactShared: bothConfirmed });
});

dealRoutes.post('/:id/confirm-payment', requireAuth(), async (c) => {
  const user = c.get('user')!;
  const id = c.req.param('id');
  const db = c.get('db');
  const res = await db.query<Record<string, any>>(`SELECT * FROM deals WHERE id = $1`, [id]);
  const deal = res.rows[0];
  if (!deal) return c.json({ error: 'Deal not found.' }, 404);
  if (deal.farmer_id !== user.sub && deal.buyer_id !== user.sub && user.role !== 'admin') {
    return c.json({ error: 'Forbidden.' }, 403);
  }

  const pFarmer = deal.payment_farmer_confirmed || user.sub === deal.farmer_id;
  const pBuyer = deal.payment_buyer_confirmed || user.sub === deal.buyer_id;
  const nextStatus = pFarmer && pBuyer ? 'completed' : deal.status;

  await db.query(
    `UPDATE deals SET payment_farmer_confirmed = $2, payment_buyer_confirmed = $3, status = $4, updated_at = NOW() WHERE id = $1`,
    [id, pFarmer, pBuyer, nextStatus]
  );
  if (pFarmer && pBuyer && deal.status !== 'completed') {
    await db.query(`UPDATE users SET completed_deals_count = completed_deals_count + 1 WHERE id IN ($1,$2)`, [
      deal.farmer_id,
      deal.buyer_id,
    ]);
  }
  return c.json({ ok: true, paymentFarmerConfirmed: pFarmer, paymentBuyerConfirmed: pBuyer, status: nextStatus });
});

dealRoutes.get('/:id/invoice.pdf', requireAuth(), async (c) => {
  const user = c.get('user')!;
  const id = c.req.param('id');
  const res = await c.get('db').query<Record<string, any>>(
    `SELECT d.*, l.variety, l.grade, l.pickup_village, l.pickup_district, l.pickup_state,
            c.name AS crop_name, f.full_name AS farmer_name, b.full_name AS buyer_name,
            b.district AS buyer_district, b.state AS buyer_state
     FROM deals d
     JOIN listings l ON l.id = d.listing_id
     JOIN crop_catalog c ON c.id = l.crop_id
     JOIN users f ON f.id = d.farmer_id
     JOIN users b ON b.id = d.buyer_id
     WHERE d.id = $1`,
    [id]
  );
  const d = res.rows[0];
  if (!d) return c.json({ error: 'Deal not found.' }, 404);
  if (d.farmer_id !== user.sub && d.buyer_id !== user.sub && user.role !== 'admin') {
    return c.json({ error: 'Forbidden.' }, 403);
  }

  const pdfBytes = generateDealInvoicePdf({
    invoiceNumber: d.invoice_number,
    dealId: d.id,
    createdAtIso: new Date(d.created_at).toISOString(),
    cropName: d.crop_name,
    variety: d.variety,
    grade: d.grade,
    quantity: Number(d.quantity),
    unit: d.unit,
    pricePerUnit: Number(d.price_per_unit),
    totalAmount: Number(d.total_amount),
    commissionBps: Number(d.commission_bps ?? 150),
    commissionInr: Number(d.commission_inr ?? 0),
    paymentProtectionMode: d.payment_protection_mode || 'direct_settlement',
    paymentMethod: d.payment_method,
    pickupWindow: d.pickup_window,
    farmerName: d.farmer_name,
    farmerLocation: `${d.pickup_district}, ${d.pickup_state}`,
    buyerName: d.buyer_name,
    buyerLocation: `${d.buyer_district || 'APMC Hub'}, ${d.buyer_state || 'India'}`,
    farmerConfirmed: Boolean(d.farmer_confirmed),
    buyerConfirmed: Boolean(d.buyer_confirmed),
    paymentFarmerConfirmed: Boolean(d.payment_farmer_confirmed),
    paymentBuyerConfirmed: Boolean(d.payment_buyer_confirmed),
  });

  return new Response(pdfBytes.slice().buffer, {
    headers: {
      'content-type': 'application/pdf',
      'content-disposition': `attachment; filename="${d.invoice_number}.pdf"`,
    },
  });
});

dealRoutes.get('/:id/messages', requireAuth(), async (c) => {
  const user = c.get('user')!;
  const id = c.req.param('id');
  const db = c.get('db');
  const deal = await db.query<{ farmer_id: string; buyer_id: string }>(
    `SELECT farmer_id, buyer_id FROM deals WHERE id = $1`,
    [id]
  );
  if (!deal.rows[0]) return c.json({ error: 'Deal not found.' }, 404);
  if (deal.rows[0].farmer_id !== user.sub && deal.rows[0].buyer_id !== user.sub && user.role !== 'admin') {
    return c.json({ error: 'Forbidden.' }, 403);
  }

  const msgs = await db.query(
    `SELECT m.*, u.full_name AS sender_name, u.role AS sender_role
     FROM messages m JOIN users u ON u.id = m.sender_id WHERE m.deal_id = $1 ORDER BY m.created_at ASC`,
    [id]
  );
  return c.json({ messages: msgs.rows });
});

dealRoutes.post('/:id/messages', requireAuth(), async (c) => {
  const user = c.get('user')!;
  const id = c.req.param('id');
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      body: z.string().min(1).max(600),
      templateKey: z.string().max(40).default(''),
    })
    .safeParse(body);
  if (!parsed.success) return c.json({ error: 'Message body is required.' }, 400);

  const db = c.get('db');
  const deal = await db.query<{ farmer_id: string; buyer_id: string; contact_shared: boolean }>(
    `SELECT farmer_id, buyer_id, contact_shared FROM deals WHERE id = $1`,
    [id]
  );
  if (!deal.rows[0]) return c.json({ error: 'Deal not found.' }, 404);
  if (deal.rows[0].farmer_id !== user.sub && deal.rows[0].buyer_id !== user.sub && user.role !== 'admin') {
    return c.json({ error: 'Forbidden.' }, 403);
  }

  const msgId = `msg-${generateRandomToken(8)}`;
  await db.query(`INSERT INTO messages (id, deal_id, sender_id, body, template_key) VALUES ($1,$2,$3,$4,$5)`, [
    msgId,
    id,
    user.sub,
    parsed.data.body,
    parsed.data.templateKey,
  ]);
  return c.json({ id: msgId, ok: true }, 201);
});

dealRoutes.post('/:id/rate', requireAuth(), async (c) => {
  const user = c.get('user')!;
  const id = c.req.param('id');
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      score: z.number().int().min(1).max(5),
      onTime: z.boolean().default(true),
      comment: z.string().max(300).default(''),
    })
    .safeParse(body);
  if (!parsed.success) return c.json({ error: 'Valid rating (1-5) required.' }, 400);

  const db = c.get('db');
  const deal = await db.query<{ farmer_id: string; buyer_id: string }>(
    `SELECT farmer_id, buyer_id FROM deals WHERE id = $1`,
    [id]
  );
  if (!deal.rows[0]) return c.json({ error: 'Deal not found.' }, 404);
  if (deal.rows[0].farmer_id !== user.sub && deal.rows[0].buyer_id !== user.sub) {
    return c.json({ error: 'Only deal parties can rate counterparties.' }, 403);
  }
  const toUserId = user.sub === deal.rows[0].farmer_id ? deal.rows[0].buyer_id : deal.rows[0].farmer_id;

  await db.query(
    `INSERT INTO ratings (id, deal_id, from_user_id, to_user_id, score, on_time, comment)
     VALUES ($1,$2,$3,$4,$5,$6,$7)
     ON CONFLICT (deal_id, from_user_id) DO UPDATE SET score = EXCLUDED.score, on_time = EXCLUDED.on_time, comment = EXCLUDED.comment`,
    [`rat-${generateRandomToken(8)}`, id, user.sub, toUserId, parsed.data.score, parsed.data.onTime, parsed.data.comment]
  );

  const avgRes = await db.query<{ avg_score: number; ontime_pct: number }>(
    `SELECT ROUND(AVG(score)::numeric, 2)::float AS avg_score,
            ROUND(AVG(CASE WHEN on_time THEN 100 ELSE 0 END)::numeric, 1)::float AS ontime_pct
     FROM ratings WHERE to_user_id = $1`,
    [toUserId]
  );
  if (avgRes.rows[0]) {
    await db.query(`UPDATE users SET rating_avg = $2, on_time_delivery_pct = $3 WHERE id = $1`, [
      toUserId,
      avgRes.rows[0].avg_score,
      avgRes.rows[0].ontime_pct,
    ]);
  }
  return c.json({ ok: true });
});

export const disputeRoutes = new Hono<AppBindings>();

disputeRoutes.get('/', requireAuth(), async (c) => {
  const user = c.get('user')!;
  const db = c.get('db');
  const where = user.role === 'admin' ? '' : `WHERE dp.raised_by_id = $1 OR d.farmer_id = $1 OR d.buyer_id = $1`;
  const params = user.role === 'admin' ? [] : [user.sub];
  const res = await db.query(
    `SELECT dp.*, d.invoice_number, d.total_amount, u.full_name AS raised_by_name
     FROM disputes dp
     JOIN deals d ON d.id = dp.deal_id
     JOIN users u ON u.id = dp.raised_by_id
     ${where}
     ORDER BY dp.created_at DESC`,
    params
  );
  return c.json({ disputes: res.rows });
});

disputeRoutes.post('/', requireAuth(), async (c) => {
  const user = c.get('user')!;
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      dealId: z.string().min(2),
      category: z.enum(['quality_mismatch', 'short_quantity', 'non_payment', 'no_show']),
      description: z.string().min(8).max(800),
      evidenceUrls: z.array(z.string()).max(5).default([]),
    })
    .safeParse(body);
  if (!parsed.success) return c.json({ error: 'Valid dispute category and description required.' }, 400);

  const db = c.get('db');
  const deal = await db.query<{ farmer_id: string; buyer_id: string }>(
    `SELECT farmer_id, buyer_id FROM deals WHERE id = $1`,
    [parsed.data.dealId]
  );
  if (!deal.rows[0]) return c.json({ error: 'Deal not found.' }, 404);
  if (deal.rows[0].farmer_id !== user.sub && deal.rows[0].buyer_id !== user.sub && user.role !== 'admin') {
    return c.json({ error: 'Forbidden.' }, 403);
  }

  const dispId = `disp-${generateRandomToken(8)}`;
  await db.query(
    `INSERT INTO disputes (id, deal_id, raised_by_id, category, description, evidence_urls_json, status)
     VALUES ($1,$2,$3,$4,$5,$6,'open')`,
    [dispId, parsed.data.dealId, user.sub, parsed.data.category, parsed.data.description, JSON.stringify(parsed.data.evidenceUrls)]
  );
  await db.query(`UPDATE deals SET status = 'disputed', updated_at = NOW() WHERE id = $1`, [parsed.data.dealId]);
  return c.json({ id: dispId, status: 'open' }, 201);
});
