import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { z } from 'zod';
import {
  allocatePartialFills,
  canRetractBid,
  computePriceIntelligence,
  haversineKm,
  validateAndEvaluateBid,
  type AuctionSnapshot,
} from '@mandimitra/domain';
import { generateRandomToken, sha256Hex, signUploadUrl, verifyUploadSignature } from '../lib/crypto.js';
import { getAuthSecret, requireAuth, type AppBindings } from '../middleware.js';
import { createNotification } from '../services/notify.js';

export const listingRoutes = new Hono<AppBindings>();

function parsePhotos(raw: string): string[] {
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export const catalogAndUploadRoutes = new Hono<AppBindings>();

catalogAndUploadRoutes.get('/catalog/crops', async (c) => {
  const res = await c.get('db').query(`SELECT * FROM crop_catalog WHERE active = TRUE ORDER BY name ASC`);
  return c.json({ crops: res.rows });
});

catalogAndUploadRoutes.get('/catalog/markets', async (c) => {
  const res = await c.get('db').query(`SELECT * FROM markets ORDER BY name ASC`);
  return c.json({ markets: res.rows });
});

catalogAndUploadRoutes.post('/uploads', requireAuth(), async (c) => {
  const user = c.get('user')!;
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
      base64Data: z.string().min(16),
    })
    .safeParse(body);

  if (!parsed.success) {
    return c.json({ error: 'Valid JPEG, PNG, or WebP image payload required.' }, 400);
  }

  const rawB64 = parsed.data.base64Data.replace(/^data:image\/\w+;base64,/, '');
  let bytes: Uint8Array;
  try {
    const bin = atob(rawB64);
    bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  } catch {
    return c.json({ error: 'Malformed base64 image data.' }, 400);
  }

  if (bytes.length > 5 * 1024 * 1024) {
    return c.json({ error: 'File exceeds 5 MB upload limit.' }, 413);
  }

  // Magic-byte validation
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isPng = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  const isWebp =
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46;

  if (!isJpeg && !isPng && !isWebp) {
    return c.json({ error: 'Uploaded binary failed image magic-byte inspection.' }, 400);
  }

  const fileId = `img-${generateRandomToken(10)}`;
  const storageKey = `produce/${user.sub}/${fileId}`;
  const bucket = c.get('r2Bucket');
  if (bucket) {
    await bucket.put(storageKey, bytes, { httpMetadata: { contentType: parsed.data.mimeType } });
    await c.get('db').query(
      `INSERT INTO uploaded_files (id, uploader_id, mime_type, size_bytes, storage_key, data_base64)
       VALUES ($1,$2,$3,$4,$5,NULL)`,
      [fileId, user.sub, parsed.data.mimeType, bytes.length, storageKey]
    );
  } else {
    await c.get('db').query(
      `INSERT INTO uploaded_files (id, uploader_id, mime_type, size_bytes, storage_key, data_base64)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [fileId, user.sub, parsed.data.mimeType, bytes.length, storageKey, rawB64]
    );
  }

  const signedUrl = await signUploadUrl(fileId, getAuthSecret(c.get('env')));
  return c.json({ fileId, signedUrl, sizeBytes: bytes.length }, 201);
});

catalogAndUploadRoutes.get('/uploads/:id', async (c) => {
  const fileId = c.req.param('id');
  const exp = c.req.query('exp') || '';
  const sig = c.req.query('sig') || '';
  const ok = await verifyUploadSignature(fileId, exp, sig, getAuthSecret(c.get('env')));
  if (!ok) return c.json({ error: 'Invalid or expired signed upload URL.' }, 403);

  const res = await c.get('db').query<{ mime_type: string; storage_key: string; data_base64: string | null }>(
    `SELECT mime_type, storage_key, data_base64 FROM uploaded_files WHERE id = $1`,
    [fileId]
  );
  const file = res.rows[0];
  if (!file) return c.json({ error: 'File not found.' }, 404);

  const bucket = c.get('r2Bucket');
  if (bucket && !file.data_base64) {
    const obj = await bucket.get(file.storage_key);
    if (!obj) return c.json({ error: 'Object missing in R2.' }, 404);
    const buf = await obj.arrayBuffer();
    return new Response(buf, {
      headers: {
        'content-type': file.mime_type,
        'cache-control': 'private, max-age=3600',
        'x-content-type-options': 'nosniff',
      },
    });
  }

  if (!file.data_base64) return c.json({ error: 'File content unavailable.' }, 404);
  const bin = atob(file.data_base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Response(bytes, {
    headers: {
      'content-type': file.mime_type,
      'cache-control': 'private, max-age=3600',
      'x-content-type-options': 'nosniff',
    },
  });
});

listingRoutes.get('/', async (c) => {
  const db = c.get('db');
  const cropId = c.req.query('cropId') || '';
  const saleMode = c.req.query('saleMode') || '';
  const status = c.req.query('status') || '';
  const state = c.req.query('state') || '';
  const q = (c.req.query('q') || '').trim().toLowerCase();
  const nearLat = Number(c.req.query('lat'));
  const nearLng = Number(c.req.query('lng'));
  const radiusKm = Number(c.req.query('radiusKm')) || 250;
  const sort = c.req.query('sort') || 'closing_soon';

  // Server-clock expiry sweep keeps live listing status accurate on Cloudflare Free Tier
  await db
    .query(
      `UPDATE listings SET status = 'bidding_closed', updated_at = NOW()
       WHERE status = 'live' AND sale_mode = 'open_auction' AND closes_at <= NOW()`
    )
    .catch(() => {});

  const conds: string[] = [];
  const params: unknown[] = [];
  if (cropId) {
    params.push(cropId);
    conds.push(`l.crop_id = $${params.length}`);
  }
  if (saleMode) {
    params.push(saleMode);
    conds.push(`l.sale_mode = $${params.length}`);
  }
  if (status) {
    params.push(status);
    conds.push(`l.status = $${params.length}`);
  } else {
    conds.push(`l.status IN ('live', 'bidding_closed', 'sold')`);
  }
  if (state) {
    params.push(state);
    conds.push(`LOWER(l.pickup_state) = LOWER($${params.length})`);
  }
  if (q) {
    params.push(`%${q}%`);
    conds.push(
      `(LOWER(c.name) LIKE $${params.length} OR LOWER(l.variety) LIKE $${params.length} OR LOWER(l.pickup_district) LIKE $${params.length})`
    );
  }

  const whereSql = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const res = await db.query<Record<string, any>>(
    `SELECT l.id, l.farmer_id, l.crop_id, c.name AS crop_name, c.category AS crop_category,
            c.perishable, c.image_url AS crop_image_url, l.variety, l.grade, l.quantity, l.available_qty,
            l.unit, l.harvest_date, l.pickup_village, l.pickup_district, l.pickup_state,
            l.coarse_lat, l.coarse_lng, l.photos_json, l.sale_mode, l.reserve_price, l.min_increment,
            l.current_highest_bid, l.anonymize_bids, l.status, l.closes_at, l.extension_count,
            l.fpo_pool_shares_json, l.description, l.created_at,
            u.full_name AS farmer_name, u.verification_tier AS farmer_verified_tier,
            u.rating_avg AS farmer_rating, u.is_fpo AS farmer_is_fpo, u.fpo_name AS farmer_fpo_name,
            (SELECT COUNT(*)::int FROM bids b WHERE b.listing_id = l.id AND b.status != 'retracted') AS bid_count
     FROM listings l
     JOIN crop_catalog c ON c.id = l.crop_id
     JOIN users u ON u.id = l.farmer_id
     ${whereSql}
     ORDER BY l.closes_at ASC`,
    params
  );

  let rows: Array<Record<string, any>> = res.rows.map((r) => {
    const photos = parsePhotos(r.photos_json);
    const distanceKm =
      Number.isFinite(nearLat) && Number.isFinite(nearLng) && c.req.query('lat')
        ? Math.round(haversineKm({ lat: nearLat, lng: nearLng }, { lat: r.coarse_lat, lng: r.coarse_lng }))
        : null;
    // Note: exact_pickup_address & farmer phone are deliberately excluded for coarse privacy!
    return {
      ...r,
      photos: photos.length ? photos : [r.crop_image_url],
      distanceKm,
    };
  });

  if (Number.isFinite(nearLat) && Number.isFinite(nearLng) && c.req.query('lat')) {
    rows = rows.filter((r) => (r.distanceKm ?? 0) <= radiusKm);
  }

  const sortedRows = [...rows];
  if (sort === 'highest_price') {
    sortedRows.sort((a, b) => (b.current_highest_bid || b.reserve_price) - (a.current_highest_bid || a.reserve_price));
  } else if (sort === 'most_bids') {
    sortedRows.sort((a, b) => b.bid_count - a.bid_count);
  } else if (sort === 'newest') {
    sortedRows.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  }

  return c.json({ listings: sortedRows, serverNowIso: new Date().toISOString() });
});

listingRoutes.get('/:id', async (c) => {
  const id = c.req.param('id');
  const db = c.get('db');
  const viewer = c.get('user');

  const res = await db.query<Record<string, any>>(
    `SELECT l.*, c.name AS crop_name, c.category AS crop_category, c.perishable, c.image_url AS crop_image_url,
            u.full_name AS farmer_name, u.verification_tier AS farmer_verified_tier,
            u.rating_avg AS farmer_rating, u.completed_deals_count AS farmer_deals_count,
            u.is_fpo AS farmer_is_fpo, u.fpo_name AS farmer_fpo_name
     FROM listings l
     JOIN crop_catalog c ON c.id = l.crop_id
     JOIN users u ON u.id = l.farmer_id
     WHERE l.id = $1`,
    [id]
  );

  const listing = res.rows[0];
  if (!listing) return c.json({ error: 'Listing not found.' }, 404);

  const isOwnerOrAdmin = viewer && (viewer.sub === listing.farmer_id || viewer.role === 'admin');
  if (!isOwnerOrAdmin) {
    delete listing.exact_pickup_address;
  }

  const bidsRes = await db.query<Record<string, any>>(
    `SELECT b.id, b.buyer_id, b.price_per_unit, b.quantity, b.pickup_terms, b.status,
            b.counter_price, b.counter_note, b.created_at,
            u.full_name AS buyer_name, u.verification_tier AS buyer_tier, u.district AS buyer_district
     FROM bids b JOIN users u ON u.id = b.buyer_id
     WHERE b.listing_id = $1
     ORDER BY b.price_per_unit DESC, b.created_at ASC`,
    [id]
  );

  const bids = bidsRes.rows.map((b, idx) => {
    const canSeeIdentity =
      !listing.anonymize_bids || isOwnerOrAdmin || (viewer && viewer.sub === b.buyer_id);
    return {
      ...b,
      buyer_name: canSeeIdentity ? b.buyer_name : `Verified Bidder #${idx + 1}`,
      buyer_id: canSeeIdentity ? b.buyer_id : `anon-${idx + 1}`,
    };
  });

  const auditRes = await db.query(
    `SELECT id, event_type, payload_json, created_at FROM bid_audit_log WHERE listing_id = $1 ORDER BY created_at DESC LIMIT 30`,
    [id]
  );

  // Fair price range context for this crop
  const mpRes = await db.query<{ recorded_date: string; min_price: number; modal_price: number; max_price: number; source_name: string }>(
    `SELECT recorded_date, min_price, modal_price, max_price, source_name
     FROM mandi_prices WHERE crop_id = $1 ORDER BY recorded_date DESC LIMIT 60`,
    [listing.crop_id]
  );
  const dealPricesRes = await db.query<{ created_at: string; price_per_unit: number; quantity: number }>(
    `SELECT d.created_at, d.price_per_unit, d.quantity
     FROM deals d JOIN listings dl ON dl.id = d.listing_id
     WHERE dl.crop_id = $1 AND d.status != 'cancelled'
     ORDER BY d.created_at DESC LIMIT 15`,
    [listing.crop_id]
  );
  const priceIntel = computePriceIntelligence(
    mpRes.rows.map((m) => ({
      date: m.recorded_date,
      minPrice: m.min_price,
      modalPrice: m.modal_price,
      maxPrice: m.max_price,
      source: m.source_name,
    })),
    dealPricesRes.rows.map((d) => ({
      date: String(d.created_at).slice(0, 10),
      pricePerUnit: d.price_per_unit,
      quantity: d.quantity,
    })),
    Date.now()
  );

  const photos = parsePhotos(listing.photos_json);
  return c.json({
    listing: { ...listing, photos: photos.length ? photos : [listing.crop_image_url] },
    bids,
    auditTrail: auditRes.rows,
    priceIntelligence: priceIntel,
    serverNowIso: new Date().toISOString(),
  });
});

listingRoutes.post('/', requireAuth(['farmer', 'admin']), async (c) => {
  const user = c.get('user')!;
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      cropId: z.string().min(2),
      variety: z.string().min(2).max(80),
      grade: z.string().min(1).max(30),
      quantity: z.number().positive().max(10000),
      unit: z.string().default('quintal'),
      harvestDate: z.string().min(4).max(30),
      pickupVillage: z.string().min(2).max(80),
      pickupDistrict: z.string().min(2).max(80),
      pickupState: z.string().min(2).max(80),
      coarseLat: z.number().min(6).max(38).optional(),
      coarseLng: z.number().min(68).max(98).optional(),
      exactPickupAddress: z.string().min(4).max(200),
      photos: z.array(z.string()).max(6).optional(),
      saleMode: z.enum(['open_auction', 'fixed_price', 'make_offer']),
      reservePrice: z.number().positive().max(500000),
      minIncrement: z.number().min(0).max(50000).default(25),
      durationHours: z.number().min(0.05).max(336).default(24),
      anonymizeBids: z.boolean().default(true),
      status: z.enum(['draft', 'live']).default('live'),
      description: z.string().max(600).default(''),
    })
    .safeParse(body);

  if (!parsed.success) {
    return c.json({ error: 'Invalid produce listing input.', issues: parsed.error.issues }, 400);
  }

  const db = c.get('db');
  const d = parsed.data;
  const cropRes = await db.query<{ id: string; image_url: string }>(`SELECT id, image_url FROM crop_catalog WHERE id = $1`, [
    d.cropId,
  ]);
  if (!cropRes.rows[0]) return c.json({ error: 'Selected crop does not exist in catalog.' }, 400);

  const id = `lst-${generateRandomToken(8)}`;
  const closesAt = new Date(Date.now() + d.durationHours * 3600_000).toISOString();
  const photos = d.photos && d.photos.length > 0 ? d.photos : [cropRes.rows[0].image_url];

  await db.query(
    `INSERT INTO listings (
      id, farmer_id, crop_id, variety, grade, quantity, available_qty, unit,
      harvest_date, pickup_village, pickup_district, pickup_state, coarse_lat, coarse_lng,
      exact_pickup_address, photos_json, sale_mode, reserve_price, min_increment,
      anonymize_bids, status, closes_at, description
    ) VALUES ($1,$2,$3,$4,$5,$6,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22)`,
    [
      id,
      user.sub,
      d.cropId,
      d.variety,
      d.grade,
      d.quantity,
      d.unit,
      d.harvestDate,
      d.pickupVillage,
      d.pickupDistrict,
      d.pickupState,
      d.coarseLat ?? 20.05,
      d.coarseLng ?? 73.85,
      d.exactPickupAddress,
      JSON.stringify(photos),
      d.saleMode,
      d.reservePrice,
      d.minIncrement,
      d.anonymizeBids,
      d.status,
      closesAt,
      d.description,
    ]
  );

  return c.json({ id, status: d.status, closesAt }, 201);
});

listingRoutes.post('/:id/status', requireAuth(['farmer', 'admin']), async (c) => {
  const user = c.get('user')!;
  const id = c.req.param('id');
  const body = await c.req.json().catch(() => null);
  const parsed = z.object({ status: z.enum(['live', 'bidding_closed', 'cancelled']) }).safeParse(body);
  if (!parsed.success) return c.json({ error: 'Invalid lifecycle transition.' }, 400);

  const db = c.get('db');
  const existing = await db.query<{ farmer_id: string }>(`SELECT farmer_id FROM listings WHERE id = $1`, [id]);
  if (!existing.rows[0]) return c.json({ error: 'Listing not found.' }, 404);
  if (existing.rows[0].farmer_id !== user.sub && user.role !== 'admin') {
    return c.json({ error: 'Forbidden: only the owner or admin can update listing status.' }, 403);
  }

  await db.query(`UPDATE listings SET status = $2, updated_at = NOW() WHERE id = $1`, [id, parsed.data.status]);
  return c.json({ ok: true, status: parsed.data.status });
});

listingRoutes.post('/:id/bids', requireAuth(['buyer', 'admin']), async (c) => {
  const buyer = c.get('user')!;
  const listingId = c.req.param('id') || '';
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      pricePerUnit: z.number().positive().max(1_000_000),
      quantity: z.number().positive().max(50_000),
      pickupTerms: z.string().min(3).max(200).default('Farm gate pickup within 48h'),
      idempotencyKey: z.string().max(100).optional(),
    })
    .safeParse(body);

  if (!parsed.success) {
    return c.json({ error: 'Invalid bid payload.', issues: parsed.error.issues }, 400);
  }

  const db = c.get('db');
  const env = c.get('env');
  const realtime = c.get('realtime');
  const ipHash = await sha256Hex(c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for') || '127.0.0.1');
  const idemKey = parsed.data.idempotencyKey || c.req.header('idempotency-key') || null;

  const txResult = await db.withTransaction(async (tx) => {
    if (idemKey) {
      const dupBid = await tx.query<{ id: string; price_per_unit: number; quantity: number; status: string }>(
        `SELECT id, price_per_unit, quantity, status FROM bids WHERE listing_id = $1 AND idempotency_key = $2`,
        [listingId, idemKey]
      );
      if (dupBid.rows[0]) {
        return { idempotentReplay: true, status: 200, payload: { ok: true, bid: dupBid.rows[0], idempotentReplay: true } };
      }
    }

    const lstRes = await tx.query<Record<string, any>>(
      `SELECT * FROM listings WHERE id = $1 FOR UPDATE`,
      [listingId]
    );
    const lst = lstRes.rows[0];
    if (!lst) {
      return { status: 404, payload: { error: 'Listing not found.' } };
    }

    const fpoMembersRes = await tx.query<{ member_user_id: string | null }>(
      `SELECT member_user_id FROM fpo_members WHERE fpo_user_id = $1 AND member_user_id IS NOT NULL`,
      [lst.farmer_id]
    );
    const recentBidsRes = await tx.query<{ buyer_id: string; ip_hash: string; created_at: string }>(
      `SELECT buyer_id, ip_hash, created_at FROM bids WHERE listing_id = $1 AND created_at > NOW() - INTERVAL '5 minutes'`,
      [listingId]
    );

    const snapshot: AuctionSnapshot = {
      listingId: lst.id,
      farmerId: lst.farmer_id,
      saleMode: lst.sale_mode,
      status: lst.status,
      quantity: Number(lst.quantity),
      availableQty: Number(lst.available_qty),
      unit: lst.unit,
      reservePrice: Number(lst.reserve_price),
      minIncrement: Number(lst.min_increment),
      currentHighestBid: lst.current_highest_bid !== null ? Number(lst.current_highest_bid) : null,
      highestBidderId: lst.highest_bidder_id,
      closesAtMs: new Date(lst.closes_at).getTime(),
      antiSnipeWindowSec: Number(lst.anti_snipe_window_sec),
      antiSnipeExtensionSec: Number(lst.anti_snipe_extension_sec),
      extensionCount: Number(lst.extension_count),
      maxExtensions: Number(lst.max_extensions),
      fpoMemberUserIds: fpoMembersRes.rows.map((r) => r.member_user_id!).filter(Boolean),
      recentBidBuyerIps: recentBidsRes.rows.map((b) => ({
        buyerId: b.buyer_id,
        ipHash: b.ip_hash,
        timestampMs: new Date(b.created_at).getTime(),
      })),
    };

    const serverNowMs = Date.now();
    const bidId = `bid-${generateRandomToken(8)}`;
    const evalRes = validateAndEvaluateBid(
      snapshot,
      {
        bidId,
        buyerId: buyer.sub,
        pricePerUnit: parsed.data.pricePerUnit,
        quantity: parsed.data.quantity,
        pickupTerms: parsed.data.pickupTerms,
        ipHash,
      },
      serverNowMs
    );

    if (!evalRes.accepted) {
      return {
        status: evalRes.reasonCode === 'SELF_BID_FORBIDDEN' || evalRes.reasonCode === 'FPO_COLLUSION_BLOCKED' ? 403 : 400,
        payload: { error: evalRes.message, reasonCode: evalRes.reasonCode },
      };
    }

    // Mark previous active lower bids as outbid
    await tx.query(
      `UPDATE bids SET status = 'outbid', updated_at = NOW()
       WHERE listing_id = $1 AND status = 'active' AND price_per_unit < $2`,
      [listingId, parsed.data.pricePerUnit]
    );

    await tx.query(
      `INSERT INTO bids (id, listing_id, buyer_id, price_per_unit, quantity, pickup_terms, status, idempotency_key, ip_hash)
       VALUES ($1,$2,$3,$4,$5,$6,'active',$7,$8)`,
      [
        bidId,
        listingId,
        buyer.sub,
        parsed.data.pricePerUnit,
        parsed.data.quantity,
        parsed.data.pickupTerms,
        idemKey,
        ipHash,
      ]
    );

    const nextClosesIso = new Date(evalRes.newClosesAtMs).toISOString();
    await tx.query(
      `UPDATE listings SET
         current_highest_bid = $2,
         highest_bidder_id = CASE WHEN $2 >= COALESCE(current_highest_bid, 0) THEN $3 ELSE highest_bidder_id END,
         closes_at = $4,
         extension_count = $5,
         updated_at = NOW()
       WHERE id = $1`,
      [listingId, evalRes.newHighestBid, buyer.sub, nextClosesIso, evalRes.newExtensionCount]
    );

    await tx.query(
      `INSERT INTO bid_audit_log (id, listing_id, bid_id, actor_id, event_type, payload_json)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [
        `aud-${generateRandomToken(8)}`,
        listingId,
        bidId,
        buyer.sub,
        evalRes.extended ? 'BID_PLACED_ANTI_SNIPE_EXTENDED' : 'BID_PLACED',
        JSON.stringify({
          pricePerUnit: parsed.data.pricePerUnit,
          quantity: parsed.data.quantity,
          extended: evalRes.extended,
          newClosesAt: nextClosesIso,
        }),
      ]
    );

    await createNotification(tx, {
      userId: lst.farmer_id,
      category: 'bid',
      title: `New ₹${parsed.data.pricePerUnit}/${lst.unit} bid received`,
      body: `Bid placed for ${parsed.data.quantity} ${lst.unit} on ${lst.variety}.`,
      linkPath: `/auctions/${listingId}`,
      env,
    });

    if (lst.highest_bidder_id && lst.highest_bidder_id !== buyer.sub) {
      await createNotification(tx, {
        userId: lst.highest_bidder_id,
        category: 'outbid',
        title: `You were outbid on ${lst.variety}`,
        body: `New high bid is ₹${evalRes.newHighestBid}/${lst.unit}.`,
        linkPath: `/auctions/${listingId}`,
        env,
      });
    }

    return {
      status: 201,
      event: {
        type: evalRes.extended ? ('auction_extended' as const) : ('bid_placed' as const),
        listingId,
        timestampIso: new Date().toISOString(),
        payload: {
          bidId,
          pricePerUnit: parsed.data.pricePerUnit,
          quantity: parsed.data.quantity,
          newHighestBid: evalRes.newHighestBid,
          extended: evalRes.extended,
          closesAt: nextClosesIso,
          extensionCount: evalRes.newExtensionCount,
        },
      },
      payload: {
        ok: true,
        bid: {
          id: bidId,
          listingId,
          pricePerUnit: parsed.data.pricePerUnit,
          quantity: parsed.data.quantity,
          status: 'active',
        },
        evaluation: evalRes,
        closesAt: nextClosesIso,
      },
    };
  });

  if ('event' in txResult && txResult.event) {
    await realtime.publishAuctionEvent(txResult.event);
  }
  return c.json(txResult.payload, txResult.status as 200 | 201 | 400 | 403 | 404);
});

listingRoutes.post('/:id/accept', requireAuth(['farmer', 'admin']), async (c) => {
  const actor = c.get('user')!;
  const listingId = c.req.param('id') || '';
  const body = await c.req.json().catch(() => ({}));
  const parsed = z
    .object({
      bidIds: z.array(z.string()).optional(),
      paymentMethod: z.enum(['upi', 'bank_transfer', 'cod']).default('upi'),
      pickupWindow: z.string().min(4).max(120).default('Within 48 hours of deal confirmation'),
    })
    .safeParse(body);

  if (!parsed.success) return c.json({ error: 'Invalid accept request.' }, 400);

  const db = c.get('db');
  const env = c.get('env');
  const realtime = c.get('realtime');

  const txOut = await db.withTransaction(async (tx) => {
    const lstRes = await tx.query<Record<string, any>>(`SELECT * FROM listings WHERE id = $1 FOR UPDATE`, [listingId]);
    const lst = lstRes.rows[0];
    if (!lst) return { status: 404, payload: { error: 'Listing not found.' } };
    if (lst.farmer_id !== actor.sub && actor.role !== 'admin') {
      return { status: 403, payload: { error: 'Only the listing farmer or admin can accept bids.' } };
    }
    if (lst.status !== 'live' && lst.status !== 'bidding_closed') {
      return { status: 400, payload: { error: `Listing is already ${lst.status}.` } };
    }

    const bidsRes = await tx.query<{
      id: string;
      buyer_id: string;
      price_per_unit: number;
      quantity: number;
      created_at: string;
      status: any;
    }>(`SELECT id, buyer_id, price_per_unit, quantity, created_at, status FROM bids WHERE listing_id = $1`, [listingId]);

    const plan = allocatePartialFills(
      bidsRes.rows.map((b) => ({
        id: b.id,
        buyerId: b.buyer_id,
        pricePerUnit: Number(b.price_per_unit),
        quantity: Number(b.quantity),
        createdAtMs: new Date(b.created_at).getTime(),
        status: b.status,
      })),
      Number(lst.available_qty),
      parsed.data.bidIds && parsed.data.bidIds.length > 0 ? 0 : Number(lst.reserve_price),
      parsed.data.bidIds
    );

    if (plan.allocations.length === 0) {
      return {
        status: 400,
        payload: { error: 'No eligible bids meet reserve price or selected criteria.' },
      };
    }

    const settingRes = await tx
      .query<{ value_json: string }>(`SELECT value_json FROM platform_settings WHERE key = 'commission_bps'`)
      .catch(() => ({ rows: [] as Array<{ value_json: string }> }));
    const commissionBps = Number(JSON.parse(settingRes.rows[0]?.value_json || '150')) || 150;
    const protectionMode = env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET ? 'razorpay_order' : 'direct_settlement';

    const createdDeals: Array<{ id: string; buyerId: string; quantity: number; pricePerUnit: number; totalAmount: number }> = [];

    for (const alloc of plan.allocations) {
      const dealId = `deal-${generateRandomToken(8)}`;
      const invNo = `INV-MM-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}-${generateRandomToken(2).toUpperCase()}`;
      const commissionInr = Math.round(((alloc.totalAmount * commissionBps) / 10000) * 100) / 100;
      await tx.query(
        `UPDATE bids SET status = $2, updated_at = NOW() WHERE id = $1`,
        [alloc.bidId, alloc.isPartial ? 'partially_accepted' : 'accepted']
      );
      await tx.query(
        `INSERT INTO deals (
          id, listing_id, bid_id, farmer_id, buyer_id, quantity, unit, price_per_unit,
          total_amount, commission_bps, commission_inr, payment_protection_mode,
          pickup_window, payment_method, status, farmer_confirmed, buyer_confirmed,
          contact_shared, invoice_number
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'pending_confirmation',TRUE,FALSE,FALSE,$15)`,
        [
          dealId,
          listingId,
          alloc.bidId,
          lst.farmer_id,
          alloc.buyerId,
          alloc.allocatedQty,
          lst.unit,
          alloc.pricePerUnit,
          alloc.totalAmount,
          commissionBps,
          commissionInr,
          protectionMode,
          parsed.data.pickupWindow,
          parsed.data.paymentMethod,
          invNo,
        ]
      );
      await createNotification(tx, {
        userId: alloc.buyerId,
        category: 'deal',
        title: `Your bid was accepted for ${alloc.allocatedQty} ${lst.unit}!`,
        body: `Confirm deal terms & arrange transport for ${lst.variety} at ₹${alloc.pricePerUnit}/${lst.unit}.`,
        linkPath: `/deals/${dealId}`,
        env,
      });
      createdDeals.push({
        id: dealId,
        buyerId: alloc.buyerId,
        quantity: alloc.allocatedQty,
        pricePerUnit: alloc.pricePerUnit,
        totalAmount: alloc.totalAmount,
      });
    }

    const nextStatus = plan.remainingQty <= 0 ? 'sold' : 'live';
    await tx.query(
      `UPDATE listings SET available_qty = $2, status = $3, updated_at = NOW() WHERE id = $1`,
      [listingId, plan.remainingQty, nextStatus]
    );

    await tx.query(
      `INSERT INTO bid_audit_log (id, listing_id, actor_id, event_type, payload_json)
       VALUES ($1,$2,$3,'DEALS_ACCEPTED',$4)`,
      [`aud-${generateRandomToken(8)}`, listingId, actor.sub, JSON.stringify({ plan, createdDeals })]
    );

    return {
      status: 201,
      nextStatus,
      payload: { ok: true, allocationPlan: plan, deals: createdDeals, listingStatus: nextStatus },
    };
  });

  if (txOut.status === 201) {
    await realtime.publishAuctionEvent({
      type: 'bid_accepted',
      listingId,
      timestampIso: new Date().toISOString(),
      payload: txOut.payload,
    });
  }

  return c.json(txOut.payload, txOut.status as 201 | 400 | 403 | 404);
});

listingRoutes.post('/bids/:bidId/retract', requireAuth(['buyer', 'admin']), async (c) => {
  const user = c.get('user')!;
  const bidId = c.req.param('bidId');
  const db = c.get('db');

  const res = await db.query<{
    id: string;
    listing_id: string;
    buyer_id: string;
    status: string;
    closes_at: string;
  }>(
    `SELECT b.id, b.listing_id, b.buyer_id, b.status, l.closes_at
     FROM bids b JOIN listings l ON l.id = b.listing_id WHERE b.id = $1`,
    [bidId]
  );
  const row = res.rows[0];
  if (!row) return c.json({ error: 'Bid not found.' }, 404);
  if (row.buyer_id !== user.sub && user.role !== 'admin') return c.json({ error: 'Forbidden.' }, 403);

  const countRes = await db.query<{ cnt: string }>(
    `SELECT COUNT(*)::text AS cnt FROM bids WHERE listing_id = $1 AND buyer_id = $2 AND status = 'retracted'`,
    [row.listing_id, row.buyer_id]
  );
  const check = canRetractBid(
    row.status,
    new Date(row.closes_at).getTime(),
    Date.now(),
    Number(countRes.rows[0]?.cnt ?? '0')
  );
  if (!check.allowed) return c.json({ error: check.reason }, 400);

  await db.query(`UPDATE bids SET status = 'retracted', updated_at = NOW() WHERE id = $1`, [bidId]);
  const topRes = await db.query<{ price_per_unit: number; buyer_id: string }>(
    `SELECT price_per_unit, buyer_id FROM bids WHERE listing_id = $1 AND status IN ('active','outbid') ORDER BY price_per_unit DESC, created_at ASC LIMIT 1`,
    [row.listing_id]
  );
  const nextTop = topRes.rows[0];
  await db.query(
    `UPDATE listings SET current_highest_bid = $2, highest_bidder_id = $3, updated_at = NOW() WHERE id = $1`,
    [row.listing_id, nextTop ? nextTop.price_per_unit : null, nextTop ? nextTop.buyer_id : null]
  );
  if (nextTop) {
    await db.query(
      `UPDATE bids SET status = 'active' WHERE listing_id = $1 AND buyer_id = $2 AND price_per_unit = $3 AND status = 'outbid'`,
      [row.listing_id, nextTop.buyer_id, nextTop.price_per_unit]
    );
  }
  await db.query(
    `INSERT INTO bid_audit_log (id, listing_id, bid_id, actor_id, event_type, payload_json)
     VALUES ($1,$2,$3,$4,'BID_RETRACTED','{}')`,
    [`aud-${generateRandomToken(8)}`, row.listing_id, bidId, user.sub]
  );
  return c.json({ ok: true });
});

listingRoutes.post('/bids/:bidId/counter', requireAuth(['farmer', 'admin']), async (c) => {
  const user = c.get('user')!;
  const bidId = c.req.param('bidId');
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      counterPrice: z.number().positive(),
      note: z.string().min(2).max(200),
    })
    .safeParse(body);
  if (!parsed.success) return c.json({ error: 'Valid counter price and note required.' }, 400);

  const db = c.get('db');
  const res = await db.query<{ id: string; listing_id: string; buyer_id: string; farmer_id: string }>(
    `SELECT b.id, b.listing_id, b.buyer_id, l.farmer_id FROM bids b JOIN listings l ON l.id = b.listing_id WHERE b.id = $1`,
    [bidId]
  );
  const row = res.rows[0];
  if (!row) return c.json({ error: 'Bid not found.' }, 404);
  if (row.farmer_id !== user.sub && user.role !== 'admin') return c.json({ error: 'Forbidden.' }, 403);

  await db.query(
    `UPDATE bids SET status = 'countered', counter_price = $2, counter_note = $3, updated_at = NOW() WHERE id = $1`,
    [bidId, parsed.data.counterPrice, parsed.data.note]
  );
  await createNotification(db, {
    userId: row.buyer_id,
    category: 'bid',
    title: `Farmer countered at ₹${parsed.data.counterPrice}`,
    body: parsed.data.note,
    linkPath: `/auctions/${row.listing_id}`,
    env: c.get('env'),
  });
  return c.json({ ok: true });
});

listingRoutes.post('/:id/report', requireAuth(), async (c) => {
  const user = c.get('user')!;
  const listingId = c.req.param('id');
  const body = await c.req.json().catch(() => null);
  const parsed = z.object({ reason: z.string().min(5).max(300) }).safeParse(body);
  if (!parsed.success) return c.json({ error: 'Please explain the reason for reporting.' }, 400);

  await c.get('db').query(
    `INSERT INTO reports (id, reporter_id, target_type, target_id, reason) VALUES ($1,$2,'listing',$3,$4)`,
    [`rep-${generateRandomToken(8)}`, user.sub, listingId, parsed.data.reason]
  );
  return c.json({ ok: true }, 201);
});

export const auctionStreamRoute = new Hono<AppBindings>();

auctionStreamRoute.get('/:id/stream', async (c) => {
  const listingId = c.req.param('id');
  const realtime = c.get('realtime');

  return streamSSE(c, async (stream) => {
    await stream.writeSSE({
      event: 'connected',
      data: JSON.stringify({ listingId, serverNowIso: new Date().toISOString() }),
    });

    const unsubscribe = realtime.subscribeAuction(listingId, (evt) => {
      void stream.writeSSE({
        event: evt.type,
        data: JSON.stringify(evt),
      });
    });

    const keepAlive = setInterval(() => {
      void stream.writeSSE({
        event: 'heartbeat',
        data: JSON.stringify({ serverNowIso: new Date().toISOString() }),
      });
    }, 15000);

    stream.onAbort(() => {
      clearInterval(keepAlive);
      unsubscribe();
    });

    // Keep SSE stream open cleanly until client disconnects
    await new Promise<void>((resolve) => {
      stream.onAbort(() => resolve());
    });
  });
});
