import { Hono } from 'hono';
import { z } from 'zod';
import { generateRandomToken } from '../lib/crypto.js';
import { requireAuth, type AppBindings } from '../middleware.js';
import { createNotification } from '../services/notify.js';

export const demandRoutes = new Hono<AppBindings>();

demandRoutes.get('/', async (c) => {
  const db = c.get('db');
  const cropId = c.req.query('cropId');
  const status = c.req.query('status') || 'open';
  const params: unknown[] = [status];
  let whereSql = `WHERE d.status = $1`;
  if (cropId) {
    params.push(cropId);
    whereSql += ` AND d.crop_id = $${params.length}`;
  }
  const res = await db.query(
    `SELECT d.*, c.name AS crop_name, c.image_url AS crop_image_url,
            u.full_name AS buyer_name, u.verification_tier AS buyer_verified_tier,
            (SELECT COUNT(*)::int FROM demand_offers o WHERE o.demand_id = d.id AND o.status = 'pending') AS pending_offers_count
     FROM buyer_demands d
     JOIN crop_catalog c ON c.id = d.crop_id
     JOIN users u ON u.id = d.buyer_id
     ${whereSql}
     ORDER BY d.created_at DESC LIMIT 80`,
    params
  );

  const demands = res.rows;
  if (demands.length > 0) {
    const viewer = c.get('user');
    const demandIds = demands.map((d) => d.id);
    const offersRes = await db.query<any>(
      `SELECT o.*, u.full_name AS farmer_name, u.verification_tier AS farmer_tier
       FROM demand_offers o
       JOIN users u ON u.id = o.farmer_id
       WHERE o.demand_id = ANY($1)
       ORDER BY o.price_per_unit ASC, o.created_at ASC`,
      [demandIds]
    );
    const byDemand = new Map<string, any[]>();
    for (const o of offersRes.rows) {
      const parent = demands.find((d) => d.id === o.demand_id);
      const canView =
        viewer && (viewer.role === 'admin' || viewer.sub === parent?.buyer_id || viewer.sub === o.farmer_id);
      if (!canView) continue;
      const list = byDemand.get(o.demand_id) || [];
      list.push(o);
      byDemand.set(o.demand_id, list);
    }
    for (const d of demands) {
      d.offers = byDemand.get(String(d.id)) || [];
    }
  }

  return c.json({ demands });
});

demandRoutes.post('/', requireAuth(['buyer', 'admin']), async (c) => {
  const buyer = c.get('user')!;
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      cropId: z.string().min(2),
      varietyPref: z.string().max(80).default('Any standard grade'),
      grade: z.string().min(1).max(30).default('A'),
      quantity: z.number().positive().max(25000),
      unit: z.string().default('quintal'),
      targetPrice: z.number().positive(),
      deliveryDistrict: z.string().min(2).max(80),
      deliveryState: z.string().min(2).max(80),
      neededBy: z.string().min(4).max(40),
      notes: z.string().max(400).default(''),
    })
    .safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Valid buyer demand details required.', issues: parsed.error.issues }, 400);
  }

  const d = parsed.data;
  const id = `dem-${generateRandomToken(8)}`;
  await c.get('db').query(
    `INSERT INTO buyer_demands (
      id, buyer_id, crop_id, variety_pref, grade, quantity, unit, target_price,
      delivery_district, delivery_state, needed_by, notes, status
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'open')`,
    [
      id,
      buyer.sub,
      d.cropId,
      d.varietyPref,
      d.grade,
      d.quantity,
      d.unit,
      d.targetPrice,
      d.deliveryDistrict,
      d.deliveryState,
      d.neededBy,
      d.notes,
    ]
  );
  return c.json({ ok: true, id }, 201);
});

demandRoutes.post('/:id/offers', requireAuth(['farmer', 'admin']), async (c) => {
  const farmer = c.get('user')!;
  const demandId = c.req.param('id');
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      pricePerUnit: z.number().positive(),
      quantity: z.number().positive(),
      pickupDistrict: z.string().min(2).max(80),
      note: z.string().max(300).default(''),
    })
    .safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Valid farmer offer required.', issues: parsed.error.issues }, 400);
  }

  const db = c.get('db');
  const dRes = await db.query<{ buyer_id: string; status: string; variety_pref: string }>(
    `SELECT buyer_id, status, variety_pref FROM buyer_demands WHERE id = $1`,
    [demandId]
  );
  const demand = dRes.rows[0];
  if (!demand) return c.json({ error: 'Demand post not found.' }, 404);
  if (demand.status !== 'open') return c.json({ error: 'This demand post is no longer open.' }, 400);
  if (demand.buyer_id === farmer.sub) return c.json({ error: 'Cannot submit offer on your own demand.' }, 403);

  const offerId = `dofr-${generateRandomToken(8)}`;
  await db.query(
    `INSERT INTO demand_offers (id, demand_id, farmer_id, price_per_unit, quantity, pickup_district, note)
     VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [
      offerId,
      demandId,
      farmer.sub,
      parsed.data.pricePerUnit,
      parsed.data.quantity,
      parsed.data.pickupDistrict,
      parsed.data.note,
    ]
  );

  await createNotification(db, {
    userId: demand.buyer_id,
    category: 'bid',
    title: `New farmer supply offer: ₹${parsed.data.pricePerUnit}/qtl`,
    body: `Offer of ${parsed.data.quantity} quintal from ${parsed.data.pickupDistrict}.`,
    linkPath: '/buyer',
    env: c.get('env'),
  });

  return c.json({ ok: true, id: offerId }, 201);
});

demandRoutes.post('/:id/offers/:offerId/accept', requireAuth(['buyer', 'admin']), async (c) => {
  const actor = c.get('user')!;
  const demandId = c.req.param('id');
  const offerId = c.req.param('offerId');
  const db = c.get('db');
  const env = c.get('env');

  const dRes = await db.query<any>(`SELECT * FROM buyer_demands WHERE id = $1`, [demandId]);
  const demand = dRes.rows[0];
  if (!demand) return c.json({ error: 'Demand post not found.' }, 404);
  if (demand.buyer_id !== actor.sub && actor.role !== 'admin') {
    return c.json({ error: 'Forbidden.' }, 403);
  }
  if (demand.status !== 'open') return c.json({ error: 'Demand already fulfilled or closed.' }, 400);

  const oRes = await db.query<any>(`SELECT * FROM demand_offers WHERE id = $1 AND demand_id = $2`, [offerId, demandId]);
  const offer = oRes.rows[0];
  if (!offer) return c.json({ error: 'Supply offer not found.' }, 404);

  const settingRes = await db
    .query<{ value_json: string }>(`SELECT value_json FROM platform_settings WHERE key = 'commission_bps'`)
    .catch(() => ({ rows: [] as Array<{ value_json: string }> }));
  const commissionBps = Number(JSON.parse(settingRes.rows[0]?.value_json || '150')) || 150;
  const totalAmount = Math.round(Number(offer.price_per_unit) * Number(offer.quantity) * 100) / 100;
  const commissionInr = Math.round(((totalAmount * commissionBps) / 10000) * 100) / 100;
  const protectionMode = env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET ? 'razorpay_order' : 'direct_settlement';

  // Materialize a backing sold listing for consistent deal ledger & PDF generation
  const listingId = `lst-dem-${generateRandomToken(6)}`;
  const dealId = `deal-${generateRandomToken(8)}`;
  const invoiceNumber = `INV-MM-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

  await db.query(
    `INSERT INTO listings (
      id, farmer_id, crop_id, variety, grade, quantity, available_qty, unit, harvest_date,
      pickup_village, pickup_district, pickup_state, coarse_lat, coarse_lng, exact_pickup_address,
      sale_mode, reserve_price, min_increment, current_highest_bid, highest_bidder_id, status, closes_at, description
    ) VALUES ($1,$2,$3,$4,$5,$6,0,$7,$8,$9,$10,$11,20.0,73.8,'Shared upon confirmation','fixed_price',$12,0,$12,$13,'sold',NOW(),$14)`,
    [
      listingId,
      offer.farmer_id,
      demand.crop_id,
      demand.variety_pref || 'Standard Lot',
      demand.grade || 'A',
      offer.quantity,
      demand.unit || 'quintal',
      new Date().toISOString().slice(0, 10),
      offer.pickup_district,
      offer.pickup_district,
      demand.delivery_state,
      offer.price_per_unit,
      demand.buyer_id,
      offer.note || `Created from buyer demand ${demandId}`,
    ]
  );

  await db.query(
    `INSERT INTO deals (
      id, listing_id, farmer_id, buyer_id, quantity, unit, price_per_unit, total_amount,
      commission_bps, commission_inr, payment_protection_mode,
      pickup_window, payment_method, status, farmer_confirmed, buyer_confirmed, contact_shared, invoice_number
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'upi','pending_confirmation',FALSE,TRUE,FALSE,$13)`,
    [
      dealId,
      listingId,
      offer.farmer_id,
      demand.buyer_id,
      offer.quantity,
      demand.unit || 'quintal',
      offer.price_per_unit,
      totalAmount,
      commissionBps,
      commissionInr,
      protectionMode,
      `Needed by ${demand.needed_by}`,
      invoiceNumber,
    ]
  );

  await db.query(`UPDATE demand_offers SET status = 'accepted' WHERE id = $1`, [offerId]);
  await db.query(`UPDATE buyer_demands SET status = 'fulfilled', updated_at = NOW() WHERE id = $1`, [demandId]);

  await createNotification(db, {
    userId: offer.farmer_id,
    category: 'deal',
    title: `Supply offer accepted (${invoiceNumber})`,
    body: `Buyer accepted your offer at ₹${offer.price_per_unit}/${demand.unit}. Confirm terms to unlock contact.`,
    linkPath: `/deals/${dealId}`,
    env,
  });

  return c.json({ ok: true, dealId, invoiceNumber });
});

demandRoutes.delete('/:id', requireAuth(), async (c) => {
  const actor = c.get('user')!;
  const id = c.req.param('id');
  const db = c.get('db');
  const dRes = await db.query<{ buyer_id: string }>(`SELECT buyer_id FROM buyer_demands WHERE id = $1`, [id]);
  if (!dRes.rows[0]) return c.json({ error: 'Demand not found.' }, 404);
  if (dRes.rows[0].buyer_id !== actor.sub && actor.role !== 'admin') {
    return c.json({ error: 'Forbidden.' }, 403);
  }
  await db.query(`UPDATE buyer_demands SET status = 'cancelled', updated_at = NOW() WHERE id = $1`, [id]);
  return c.json({ ok: true });
});
