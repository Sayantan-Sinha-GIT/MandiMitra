import { Hono } from 'hono';
import { z } from 'zod';
import {
  calculatePooledCostSplit,
  findBestPoolMatches,
  type LoadRequestModel,
  type TransporterRouteModel,
} from '@mandimitra/domain';
import { generateRandomToken } from '../lib/crypto.js';
import { requireAuth, type AppBindings } from '../middleware.js';
import { createNotification } from '../services/notify.js';

export const logisticsRoutes = new Hono<AppBindings>();

function mapRouteRow(r: Record<string, any>): TransporterRouteModel {
  return {
    id: r.id,
    transporterId: r.transporter_id,
    origin: { lat: Number(r.origin_lat), lng: Number(r.origin_lng), label: r.origin_name },
    destination: { lat: Number(r.destination_lat), lng: Number(r.destination_lng), label: r.destination_name },
    departureWindowStartMs: new Date(r.departure_start).getTime(),
    departureWindowEndMs: new Date(r.departure_end).getTime(),
    totalCapacityQuintals: Number(r.total_capacity_quintals),
    availableCapacityQuintals: Number(r.available_capacity_quintals),
    vehicleType: r.vehicle_type,
    refrigerated: Boolean(r.refrigerated),
    baseFeeInr: Number(r.base_fee_inr),
    ratePerKmInr: Number(r.rate_per_km_inr),
    stopFeeInr: Number(r.stop_fee_inr),
  };
}

function mapLoadRow(l: Record<string, any>): LoadRequestModel {
  return {
    id: l.id,
    requesterId: l.requester_id,
    cropName: l.crop_name || l.crop_id,
    perishable: Boolean(l.perishable),
    quantityQuintals: Number(l.quantity_quintals),
    pickup: { lat: Number(l.pickup_lat), lng: Number(l.pickup_lng), label: l.pickup_label },
    drop: { lat: Number(l.drop_lat), lng: Number(l.drop_lng), label: l.drop_label },
    readyFromMs: new Date(l.ready_from).getTime(),
    readyUntilMs: new Date(l.ready_until).getTime(),
  };
}

logisticsRoutes.get('/routes', async (c) => {
  const res = await c.get('db').query(
    `SELECT r.*, u.full_name AS transporter_name, u.verification_tier AS transporter_verified,
            u.rating_avg AS transporter_rating
     FROM transporter_routes r JOIN users u ON u.id = r.transporter_id
     ORDER BY r.departure_start ASC`
  );
  return c.json({ routes: res.rows });
});

logisticsRoutes.post('/routes', requireAuth(['transporter', 'admin']), async (c) => {
  const user = c.get('user')!;
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      originName: z.string().min(2).max(100),
      originLat: z.number().min(6).max(38),
      originLng: z.number().min(68).max(98),
      destinationName: z.string().min(2).max(100),
      destinationLat: z.number().min(6).max(38),
      destinationLng: z.number().min(68).max(98),
      departureHoursFromNow: z.number().min(1).max(240).default(4),
      windowHours: z.number().min(2).max(72).default(24),
      totalCapacityQuintals: z.number().positive().max(500),
      vehicleType: z.string().min(2).max(80),
      refrigerated: z.boolean().default(false),
      baseFeeInr: z.number().min(500).max(50000).default(4200),
      ratePerKmInr: z.number().min(10).max(200).default(32),
      stopFeeInr: z.number().min(0).max(5000).default(600),
    })
    .safeParse(body);

  if (!parsed.success) return c.json({ error: 'Invalid route payload.', issues: parsed.error.issues }, 400);

  const d = parsed.data;
  const id = `route-${generateRandomToken(8)}`;
  const start = new Date(Date.now() + d.departureHoursFromNow * 3600_000).toISOString();
  const end = new Date(Date.now() + (d.departureHoursFromNow + d.windowHours) * 3600_000).toISOString();

  await c.get('db').query(
    `INSERT INTO transporter_routes (
      id, transporter_id, origin_name, origin_lat, origin_lng, destination_name, destination_lat, destination_lng,
      departure_start, departure_end, total_capacity_quintals, available_capacity_quintals, vehicle_type,
      refrigerated, base_fee_inr, rate_per_km_inr, stop_fee_inr
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$11,$12,$13,$14,$15,$16)`,
    [
      id,
      user.sub,
      d.originName,
      d.originLat,
      d.originLng,
      d.destinationName,
      d.destinationLat,
      d.destinationLng,
      start,
      end,
      d.totalCapacityQuintals,
      d.vehicleType,
      d.refrigerated,
      d.baseFeeInr,
      d.ratePerKmInr,
      d.stopFeeInr,
    ]
  );
  return c.json({ id, status: 'open' }, 201);
});

logisticsRoutes.get('/loads', async (c) => {
  const res = await c.get('db').query(
    `SELECT l.*, c.name AS crop_name, u.full_name AS requester_name
     FROM load_requests l
     JOIN crop_catalog c ON c.id = l.crop_id
     JOIN users u ON u.id = l.requester_id
     ORDER BY l.created_at DESC`
  );
  return c.json({ loads: res.rows });
});

logisticsRoutes.post('/loads', requireAuth(['farmer', 'buyer', 'admin']), async (c) => {
  const user = c.get('user')!;
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      cropId: z.string().min(2),
      dealId: z.string().optional(),
      quantityQuintals: z.number().positive().max(500),
      perishable: z.boolean().default(false),
      pickupLabel: z.string().min(2).max(100),
      pickupLat: z.number().min(6).max(38),
      pickupLng: z.number().min(68).max(98),
      dropLabel: z.string().min(2).max(100),
      dropLat: z.number().min(6).max(38),
      dropLng: z.number().min(68).max(98),
      readyWindowHours: z.number().min(2).max(168).default(24),
    })
    .safeParse(body);

  if (!parsed.success) return c.json({ error: 'Invalid load request.', issues: parsed.error.issues }, 400);

  const d = parsed.data;
  const id = `load-${generateRandomToken(8)}`;
  const readyFrom = new Date(Date.now() + 3600_000).toISOString();
  const readyUntil = new Date(Date.now() + d.readyWindowHours * 3600_000).toISOString();

  await c.get('db').query(
    `INSERT INTO load_requests (
      id, requester_id, deal_id, crop_id, quantity_quintals, perishable,
      pickup_label, pickup_lat, pickup_lng, drop_label, drop_lat, drop_lng,
      ready_from, ready_until
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
    [
      id,
      user.sub,
      d.dealId ?? null,
      d.cropId,
      d.quantityQuintals,
      d.perishable,
      d.pickupLabel,
      d.pickupLat,
      d.pickupLng,
      d.dropLabel,
      d.dropLat,
      d.dropLng,
      readyFrom,
      readyUntil,
    ]
  );
  return c.json({ id, status: 'open' }, 201);
});

logisticsRoutes.get('/pool-matches', async (c) => {
  const db = c.get('db');
  const routesRes = await db.query<Record<string, any>>(
    `SELECT * FROM transporter_routes WHERE status = 'open' AND available_capacity_quintals > 0`
  );
  const loadsRes = await db.query<Record<string, any>>(
    `SELECT l.*, c.name AS crop_name FROM load_requests l JOIN crop_catalog c ON c.id = l.crop_id WHERE l.status = 'open'`
  );

  const routes = routesRes.rows.map(mapRouteRow);
  const loads = loadsRes.rows.map(mapLoadRow);
  const matches = findBestPoolMatches(routes, loads);
  return c.json({ matches });
});

logisticsRoutes.get('/bookings', requireAuth(), async (c) => {
  const user = c.get('user')!;
  const db = c.get('db');
  const res = await db.query<Record<string, any>>(
    `SELECT tb.*, r.origin_name, r.destination_name, r.vehicle_type, u.full_name AS transporter_name
     FROM transport_bookings tb
     JOIN transporter_routes r ON r.id = tb.route_id
     JOIN users u ON u.id = tb.transporter_id
     ORDER BY tb.created_at DESC`
  );
  // Filter to relevant parties unless admin
  const visible =
    user.role === 'admin'
      ? res.rows
      : res.rows.filter((b) => b.transporter_id === user.sub || String(b.breakdown_json).includes(user.sub));
  return c.json({ bookings: visible });
});

logisticsRoutes.post('/bookings', requireAuth(), async (c) => {
  const actor = c.get('user')!;
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      routeId: z.string().min(2),
      loadIds: z.array(z.string().min(2)).min(1).max(8),
    })
    .safeParse(body);

  if (!parsed.success) return c.json({ error: 'Route ID and at least one load ID are required.' }, 400);

  const db = c.get('db');
  const env = c.get('env');

  const txRes = await db.withTransaction(async (tx) => {
    const rRes = await tx.query<Record<string, any>>(`SELECT * FROM transporter_routes WHERE id = $1 FOR UPDATE`, [
      parsed.data.routeId,
    ]);
    const routeRow = rRes.rows[0];
    if (!routeRow) return { status: 404, payload: { error: 'Transporter route not found.' } };

    const lRes = await tx.query<Record<string, any>>(
      `SELECT l.*, c.name AS crop_name FROM load_requests l JOIN crop_catalog c ON c.id = l.crop_id
       WHERE l.id = ANY($1) AND l.status = 'open' FOR UPDATE`,
      [parsed.data.loadIds]
    );

    if (lRes.rows.length !== parsed.data.loadIds.length) {
      return { status: 400, payload: { error: 'One or more selected loads are not open for pooling.' } };
    }

    const pool = calculatePooledCostSplit(mapRouteRow(routeRow), lRes.rows.map(mapLoadRow));
    if (!pool.compatible) {
      return { status: 400, payload: { error: pool.rejectionReason || pool.explanation } };
    }

    const bookingId = `book-${generateRandomToken(8)}`;
    const milestones = [
      { status: 'requested', at: new Date().toISOString(), note: `Booked by ${actor.email} (${pool.loads.length} load(s) pooled)` },
    ];

    await tx.query(
      `INSERT INTO transport_bookings (
        id, route_id, transporter_id, is_pooled, load_ids_json, breakdown_json,
        total_cost_inr, total_savings_inr, status, milestones_json
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'requested',$9)`,
      [
        bookingId,
        routeRow.id,
        routeRow.transporter_id,
        pool.loads.length > 1,
        JSON.stringify(parsed.data.loadIds),
        JSON.stringify(pool),
        pool.totalPooledCostInr,
        pool.totalSavingsInr,
        JSON.stringify(milestones),
      ]
    );

    const nextCap = Math.max(0, Number(routeRow.available_capacity_quintals) - pool.totalQuantityQuintals);
    await tx.query(`UPDATE transporter_routes SET available_capacity_quintals = $2 WHERE id = $1`, [
      routeRow.id,
      nextCap,
    ]);
    await tx.query(`UPDATE load_requests SET status = $2 WHERE id = ANY($1)`, [
      parsed.data.loadIds,
      pool.loads.length > 1 ? 'pooled' : 'booked',
    ]);

    await createNotification(tx, {
      userId: routeRow.transporter_id,
      category: 'logistics',
      title: `New ${pool.loads.length > 1 ? 'pooled' : 'solo'} booking (${pool.totalQuantityQuintals} qtl)`,
      body: `Total freight ₹${pool.totalPooledCostInr.toLocaleString('en-IN')} across ${pool.pooledRouteKm} km.`,
      linkPath: '/transporter',
      env,
    });

    return { status: 201, payload: { ok: true, bookingId, pool } };
  });

  return c.json(txRes.payload, txRes.status as 201 | 400 | 404);
});

logisticsRoutes.patch('/bookings/:id/status', requireAuth(['transporter', 'farmer', 'buyer', 'admin']), async (c) => {
  const actor = c.get('user')!;
  const id = c.req.param('id');
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      status: z.enum(['quoted', 'accepted', 'picked_up', 'in_transit', 'delivered', 'cancelled']),
      note: z.string().max(200).default('Milestone updated'),
    })
    .safeParse(body);

  if (!parsed.success) return c.json({ error: 'Invalid status milestone.' }, 400);

  const db = c.get('db');
  const res = await db.query<{
    id: string;
    transporter_id: string;
    milestones_json: string;
    load_ids_json: string;
    breakdown_json: string;
  }>(`SELECT id, transporter_id, milestones_json, load_ids_json, breakdown_json FROM transport_bookings WHERE id = $1`, [id]);

  const b = res.rows[0];
  if (!b) return c.json({ error: 'Booking not found.' }, 404);
  if (b.transporter_id !== actor.sub && actor.role !== 'admin' && parsed.data.status !== 'delivered') {
    return c.json({ error: 'Only assigned transporter or admin can advance shipment milestones.' }, 403);
  }

  let milestones: Array<{ status: string; at: string; note: string }> = [];
  try {
    milestones = JSON.parse(b.milestones_json);
  } catch {
    milestones = [];
  }
  milestones.push({ status: parsed.data.status, at: new Date().toISOString(), note: parsed.data.note });

  await db.query(
    `UPDATE transport_bookings SET status = $2, milestones_json = $3, updated_at = NOW() WHERE id = $1`,
    [id, parsed.data.status, JSON.stringify(milestones)]
  );

  if (parsed.data.status === 'delivered') {
    try {
      const loadIds = JSON.parse(b.load_ids_json) as string[];
      if (loadIds.length > 0) {
        await db.query(`UPDATE load_requests SET status = 'completed' WHERE id = ANY($1)`, [loadIds]);
      }
      const breakdown = JSON.parse(b.breakdown_json) as { loads?: Array<{ requesterId: string }> };
      for (const l of breakdown.loads ?? []) {
        await createNotification(db, {
          userId: l.requesterId,
          category: 'logistics',
          title: 'Shipment marked Delivered',
          body: parsed.data.note,
          linkPath: '/logistics',
          env: c.get('env'),
        });
      }
    } catch {
      // ignore malformed historical json
    }
  }

  return c.json({ ok: true, status: parsed.data.status, milestones });
});
