import { Hono } from 'hono';
import { z } from 'zod';
import { computePriceIntelligence, evaluatePriceAlerts } from '@mandimitra/domain';
import { generateRandomToken } from '../lib/crypto.js';
import { fetchAgmarknetPrices } from '../lib/integrations.js';
import { requireAuth, type AppBindings } from '../middleware.js';
import { createNotification } from '../services/notify.js';

export const priceRoutes = new Hono<AppBindings>();

priceRoutes.get('/trends', async (c) => {
  const db = c.get('db');
  const cropId = c.req.query('cropId') || 'crop-onion';
  const marketId = c.req.query('marketId') || '';

  const params: unknown[] = [cropId];
  let marketSql = '';
  if (marketId) {
    params.push(marketId);
    marketSql = `AND mp.market_id = $2`;
  }

  const mpRes = await db.query<{
    recorded_date: string;
    min_price: number;
    modal_price: number;
    max_price: number;
    arrivals_tonnes: number;
    source_name: string;
    market_id: string;
    market_name: string;
  }>(
    `SELECT mp.recorded_date, mp.min_price, mp.modal_price, mp.max_price, mp.arrivals_tonnes,
            mp.source_name, mp.market_id, m.name AS market_name
     FROM mandi_prices mp
     JOIN markets m ON m.id = mp.market_id
     WHERE mp.crop_id = $1 ${marketSql}
     ORDER BY mp.recorded_date ASC`,
    params
  );

  // Aggregate daily if multiple markets selected
  const byDate = new Map<
    string,
    { minSum: number; modalSum: number; maxSum: number; arrivals: number; cnt: number; source: string }
  >();
  for (const r of mpRes.rows) {
    const cur = byDate.get(r.recorded_date) ?? {
      minSum: 0,
      modalSum: 0,
      maxSum: 0,
      arrivals: 0,
      cnt: 0,
      source: r.source_name,
    };
    cur.minSum += Number(r.min_price);
    cur.modalSum += Number(r.modal_price);
    cur.maxSum += Number(r.max_price);
    cur.arrivals += Number(r.arrivals_tonnes || 0);
    cur.cnt += 1;
    byDate.set(r.recorded_date, cur);
  }

  const series = Array.from(byDate.entries()).map(([date, v]) => ({
    date,
    minPrice: Math.round(v.minSum / v.cnt),
    modalPrice: Math.round(v.modalSum / v.cnt),
    maxPrice: Math.round(v.maxSum / v.cnt),
    arrivalsTonnes: Math.round(v.arrivals),
    source: v.source,
  }));

  const dealRes = await db.query<{ created_at: string; price_per_unit: number; quantity: number }>(
    `SELECT d.created_at, d.price_per_unit, d.quantity
     FROM deals d JOIN listings l ON l.id = d.listing_id
     WHERE l.crop_id = $1 AND d.status != 'cancelled'
     ORDER BY d.created_at ASC`,
    [cropId]
  );

  const summary = computePriceIntelligence(
    series,
    dealRes.rows.map((d) => ({
      date: String(d.created_at).slice(0, 10),
      pricePerUnit: Number(d.price_per_unit),
      quantity: Number(d.quantity),
    })),
    Date.now(),
    series[series.length - 1]?.source || 'Seeded Agmarknet Reference'
  );

  const runsRes = await db.query(
    `SELECT id, source_name, status, records_ingested, data_as_of, notes, created_at
     FROM price_ingestion_runs ORDER BY created_at DESC LIMIT 5`
  );

  return c.json({ cropId, marketId: marketId || 'all', series, summary, ingestionRuns: runsRes.rows });
});

priceRoutes.get('/fair-range', async (c) => {
  const cropId = c.req.query('cropId') || 'crop-onion';
  const db = c.get('db');
  const mpRes = await db.query<{ recorded_date: string; min_price: number; modal_price: number; max_price: number; source_name: string }>(
    `SELECT recorded_date, min_price, modal_price, max_price, source_name FROM mandi_prices WHERE crop_id = $1 ORDER BY recorded_date ASC`,
    [cropId]
  );
  const summary = computePriceIntelligence(
    mpRes.rows.map((r) => ({
      date: r.recorded_date,
      minPrice: Number(r.min_price),
      modalPrice: Number(r.modal_price),
      maxPrice: Number(r.max_price),
      source: r.source_name,
    })),
    [],
    Date.now()
  );
  return c.json({ cropId, fairPriceRange: summary.fairPriceRange, dataAsOf: summary.latestDate, isStale: summary.isStale });
});

priceRoutes.get('/alerts', requireAuth(), async (c) => {
  const user = c.get('user')!;
  const res = await c.get('db').query(
    `SELECT pa.*, c.name AS crop_name, m.name AS market_name
     FROM price_alerts pa
     JOIN crop_catalog c ON c.id = pa.crop_id
     JOIN markets m ON m.id = pa.market_id
     WHERE pa.user_id = $1 ORDER BY pa.created_at DESC`,
    [user.sub]
  );
  return c.json({ alerts: res.rows });
});

priceRoutes.post('/alerts', requireAuth(), async (c) => {
  const user = c.get('user')!;
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      cropId: z.string().min(2),
      marketId: z.string().min(2),
      direction: z.enum(['above', 'below']),
      thresholdPrice: z.number().positive(),
    })
    .safeParse(body);
  if (!parsed.success) return c.json({ error: 'Invalid price alert configuration.' }, 400);

  const id = `alrt-${generateRandomToken(8)}`;
  await c.get('db').query(
    `INSERT INTO price_alerts (id, user_id, crop_id, market_id, direction, threshold_price)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [id, user.sub, parsed.data.cropId, parsed.data.marketId, parsed.data.direction, parsed.data.thresholdPrice]
  );
  return c.json({ id, ...parsed.data }, 201);
});

priceRoutes.delete('/alerts/:id', requireAuth(), async (c) => {
  const user = c.get('user')!;
  const id = c.req.param('id');
  const res = await c.get('db').query(`DELETE FROM price_alerts WHERE id = $1 AND user_id = $2 RETURNING id`, [
    id,
    user.sub,
  ]);
  if (res.rowCount === 0) return c.json({ error: 'Alert not found.' }, 404);
  return c.json({ ok: true });
});

function matchCatalogCropId(commodity: string, crops: Array<{ id: string; name: string }>): string | null {
  const cLower = commodity.toLowerCase();
  const keywordMap: Array<[string, string]> = [
    ['onion', 'crop-onion'],
    ['tomato', 'crop-tomato'],
    ['mango', 'crop-mango'],
    ['paddy', 'crop-paddy'],
    ['rice', 'crop-paddy'],
    ['soybean', 'crop-soybean'],
    ['soya', 'crop-soybean'],
    ['pomegranate', 'crop-pomegranate'],
    ['chilli', 'crop-chilli'],
    ['apple', 'crop-apple'],
    ['potato', 'crop-potato'],
    ['pepper', 'crop-pepper'],
  ];
  for (const [kw, id] of keywordMap) {
    if (cLower.includes(kw)) return id;
  }
  const exact = crops.find((c) => c.name.toLowerCase().includes(cLower) || cLower.includes(c.name.toLowerCase()));
  return exact?.id ?? null;
}

function normalizeAgmarknetDate(raw: string): string {
  const m = raw.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  return new Date().toISOString().slice(0, 10);
}

priceRoutes.post('/ingest', requireAuth(['admin']), async (c) => {
  const db = c.get('db');
  const env = c.get('env');
  const fetched = await fetchAgmarknetPrices(env);
  const today = new Date().toISOString().slice(0, 10);

  let upsertedCount = 0;
  if (fetched.records.length > 0) {
    const cropRows = await db.query<{ id: string; name: string }>(`SELECT id, name FROM crop_catalog WHERE active = TRUE`);
    for (const rec of fetched.records) {
      const matchedCropId = matchCatalogCropId(rec.commodity, cropRows.rows);
      if (!matchedCropId) continue;

      const marketSlug = `mkt-${rec.market.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32)}`;
      await db.query(
        `INSERT INTO markets (id, name, district, state, lat, lng)
         VALUES ($1,$2,$3,$4,20.0,75.0)
         ON CONFLICT (id) DO NOTHING`,
        [marketSlug, rec.market, rec.district || 'APMC', rec.state || 'India']
      );

      const recDate = normalizeAgmarknetDate(rec.arrivalDate);
      const mpId = `mp-live-${matchedCropId}-${marketSlug}-${recDate}`;
      await db.query(
        `INSERT INTO mandi_prices (id, crop_id, market_id, recorded_date, min_price, modal_price, max_price, arrivals_tonnes, source_name)
         VALUES ($1,$2,$3,$4,$5,$6,$7,0,'data.gov.in Agmarknet Live')
         ON CONFLICT (crop_id, market_id, recorded_date, source_name)
         DO UPDATE SET min_price = EXCLUDED.min_price, modal_price = EXCLUDED.modal_price, max_price = EXCLUDED.max_price`,
        [mpId, matchedCropId, marketSlug, recDate, rec.minPrice || rec.modalPrice, rec.modalPrice, rec.maxPrice || rec.modalPrice]
      );
      upsertedCount += 1;
    }
  }

  // Evaluate active price alerts against latest prices in DB
  const latestRes = await db.query<{ crop_id: string; market_id: string; modal_price: number }>(
    `SELECT DISTINCT ON (crop_id, market_id) crop_id, market_id, modal_price
     FROM mandi_prices ORDER BY crop_id, market_id, recorded_date DESC`
  );
  const priceMap = new Map<string, number>();
  for (const r of latestRes.rows) {
    priceMap.set(`${r.crop_id}:${r.market_id}`, Number(r.modal_price));
  }

  const alertsRes = await db.query<{
    id: string;
    user_id: string;
    crop_id: string;
    market_id: string;
    direction: 'above' | 'below';
    threshold_price: number;
  }>(`SELECT id, user_id, crop_id, market_id, direction, threshold_price FROM price_alerts WHERE active = TRUE`);

  const triggered = evaluatePriceAlerts(
    alertsRes.rows.map((a) => ({
      id: a.id,
      userId: a.user_id,
      cropId: a.crop_id,
      marketId: a.market_id,
      direction: a.direction,
      thresholdPrice: Number(a.threshold_price),
    })),
    priceMap
  );

  for (const t of triggered) {
    await createNotification(db, {
      userId: t.alert.userId,
      category: 'price_alert',
      title: `Price alert triggered (${t.alert.direction} ₹${t.alert.thresholdPrice})`,
      body: `Observed modal price ₹${t.observedPrice}/qtl matches your alert rule.`,
      linkPath: '/prices',
      env,
    });
    await db.query(`UPDATE price_alerts SET last_triggered_at = NOW() WHERE id = $1`, [t.alert.id]);
  }

  const runId = `ing-${generateRandomToken(8)}`;
  await db.query(
    `INSERT INTO price_ingestion_runs (id, source_name, status, records_ingested, data_as_of, notes)
     VALUES ($1,$2,'success',$3,$4,$5)`,
    [
      runId,
      fetched.mode === 'live-agmarknet' ? 'data.gov.in Agmarknet Live' : 'Seeded Agmarknet Reference',
      fetched.records.length,
      today,
      fetched.note,
    ]
  );

  return c.json({
    ok: true,
    mode: fetched.mode,
    recordsIngested: upsertedCount || fetched.records.length,
    alertsTriggered: triggered.length,
    note: upsertedCount > 0 ? `${fetched.note} Upserted ${upsertedCount} normalized APMC records.` : fetched.note,
  });
});
