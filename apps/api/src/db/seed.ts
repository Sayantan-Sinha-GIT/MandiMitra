import type { DbClient } from './types.js';

export async function seedDemoDatabase(db: DbClient, forceReset = false): Promise<{ seeded: boolean }> {
  if (forceReset) {
    await db.query(`
      TRUNCATE TABLE
        admin_audit_logs, reports, announcements, notifications,
        transport_bookings, load_requests, transporter_routes,
        price_alerts, price_ingestion_runs, mandi_prices,
        disputes, ratings, messages, deals, bid_audit_log, bids,
        listings, uploaded_files, markets, crop_catalog,
        notification_preferences, device_tokens, sessions, auth_otp_tokens, fpo_members, users
      RESTART IDENTITY CASCADE
    `);
  }

  const existing = await db.query<{ cnt: string }>('SELECT COUNT(*)::text AS cnt FROM users');
  if (Number(existing.rows[0]?.cnt ?? '0') > 0) {
    return { seeded: false };
  }

  const now = Date.now();
  const iso = (offsetMs: number) => new Date(now + offsetMs).toISOString();
  const dayIso = (daysAgo: number) => new Date(now - daysAgo * 86400_000).toISOString().slice(0, 10);

  // 1. Demo Users (clearly synthetic demo accounts across all 4 roles)
  const users = [
    [
      'usr-farmer-1',
      'farmer@mandimitra.demo',
      '+91-9820000101',
      'Rameshwar Patil',
      'farmer',
      'verified',
      'approved',
      'Verified FPO registration & Aadhaar Kisan Passbook',
      'Lasalgaon Hub',
      'Nashik',
      'Maharashtra',
      20.145,
      74.24,
      'FPO Collective (42 growers)',
      'Red Onion, Vine Tomato, Pomegranate',
      '',
      0,
      true,
      'Sahyadri Nashik Onion FPO',
      4.9,
      28,
      98.5,
      0,
    ],
    [
      'usr-farmer-2',
      'farmer2@mandimitra.demo',
      '+91-9820000102',
      'Kavita Shinde',
      'farmer',
      'verified',
      'approved',
      'Verified land record 7/12 extract',
      'Pimpalgaon Baswant',
      'Nashik',
      'Maharashtra',
      20.167,
      73.987,
      'Individual Grower',
      'Vine Tomato, Red Onion',
      '',
      0,
      false,
      '',
      4.8,
      14,
      96.0,
      0,
    ],
    [
      'usr-farmer-pending',
      'suresh.pending@mandimitra.demo',
      '+91-9820000103',
      'Suresh Choudhary',
      'farmer',
      'basic',
      'pending',
      'Uploaded Mandi License & Bank Passbook for Admin KYC review',
      'Sanwer',
      'Indore',
      'Madhya Pradesh',
      22.971,
      75.826,
      'Individual Grower',
      'Soybean, Agra Potato',
      '',
      0,
      false,
      '',
      4.6,
      3,
      100.0,
      0,
    ],
    [
      'usr-buyer-1',
      'buyer@mandimitra.demo',
      '+91-9820000201',
      'Priya Deshmukh',
      'buyer',
      'verified',
      'approved',
      'APMC Trading License MH-VASHI-4910 verified',
      'Vashi APMC Yard',
      'Navi Mumbai',
      'Maharashtra',
      19.076,
      72.999,
      'Wholesale Aggregator & Retail Supply',
      '',
      '',
      0,
      false,
      '',
      4.9,
      41,
      99.0,
      0,
    ],
    [
      'usr-buyer-2',
      'buyer2@mandimitra.demo',
      '+91-9820000202',
      'Vikram Rathore',
      'buyer',
      'verified',
      'approved',
      'GSTIN & FSSAI Export License verified',
      'Market Yard Gultekdi',
      'Pune',
      'Maharashtra',
      18.493,
      73.869,
      'Inter-State Bulk Trader',
      '',
      '',
      0,
      false,
      '',
      4.7,
      19,
      95.5,
      1,
    ],
    [
      'usr-transporter-1',
      'transporter@mandimitra.demo',
      '+91-9820000301',
      'Harpreet Singh',
      'transporter',
      'verified',
      'approved',
      'Commercial Permit, RC & Cold-Chain Inspection verified',
      'Adgaon Transport Nagar',
      'Nashik',
      'Maharashtra',
      20.025,
      73.844,
      'Regional Agri-Freight Fleet',
      '',
      '10T Refrigerated Reefer, 8T Tata LPT',
      100,
      false,
      '',
      4.9,
      54,
      97.8,
      0,
    ],
    [
      'usr-admin-1',
      'admin@mandimitra.demo',
      '+91-9820000401',
      'Meera Nair',
      'admin',
      'verified',
      'approved',
      'Platform Operations Lead',
      'Operations Desk',
      'Bengaluru',
      'Karnataka',
      12.9716,
      77.5946,
      'MandiMitra Moderation & Analytics',
      '',
      '',
      0,
      false,
      '',
      5.0,
      0,
      100.0,
      0,
    ],
  ];

  for (const u of users) {
    await db.query(
      `INSERT INTO users (
        id, email, phone, full_name, role, verification_tier, verification_status,
        verification_notes, village_or_hub, district, state, coarse_lat, coarse_lng,
        business_type, crops_grown, vehicle_types, capacity_quintals, is_fpo, fpo_name,
        rating_avg, completed_deals_count, on_time_delivery_pct, dispute_count, is_demo
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,TRUE)`,
      u
    );
    await db.query(`INSERT INTO notification_preferences (user_id) VALUES ($1)`, [u[0]]);
  }

  // FPO Member shares for usr-farmer-1
  await db.query(
    `INSERT INTO fpo_members (id, fpo_user_id, member_user_id, member_name, village, share_pct) VALUES
     ('fpo-m1', 'usr-farmer-1', NULL, 'Rameshwar Patil', 'Lasalgaon', 45),
     ('fpo-m2', 'usr-farmer-1', NULL, 'Dattatray Pawar', 'Niphad', 30),
     ('fpo-m3', 'usr-farmer-1', NULL, 'Sunita Jadhav', 'Vinchur', 25)`
  );

  // 2. Crop Catalog (10 standardized crops)
  const crops = [
    ['crop-onion', 'Red Onion', 'Vegetables', 'quintal', '["A","B","Export"]', false, '/images/crop-onions.jpg'],
    ['crop-tomato', 'Vine Tomato', 'Vegetables', 'quintal', '["A","B","Processing"]', true, '/images/crop-tomatoes.jpg'],
    ['crop-mango', 'Alphonso Mango', 'Fruits', 'quintal', '["GI-A1","A","B"]', true, '/images/crop-mangoes.jpg'],
    ['crop-paddy', 'Basmati Paddy', 'Grains', 'quintal', '["1121-A","Sharbati","FAQ"]', false, '/images/crop-grains.jpg'],
    ['crop-soybean', 'Soybean', 'Oilseeds', 'quintal', '["Yellow-A","FAQ"]', false, '/images/crop-grains.jpg'],
    ['crop-pomegranate', 'Bhagwa Pomegranate', 'Fruits', 'quintal', '["Export-A","A","B"]', true, '/images/crop-mangoes.jpg'],
    ['crop-chilli', 'Guntur Chilli', 'Spices', 'quintal', '["Teja-A","Sannam","FAQ"]', false, '/images/crop-tomatoes.jpg'],
    ['crop-apple', 'Himachali Apple', 'Fruits', 'quintal', '["Royal-A","Red-A","B"]', true, '/images/crop-mangoes.jpg'],
    ['crop-potato', 'Agra Potato', 'Vegetables', 'quintal', '["Chipsona-A","FAQ"]', false, '/images/crop-onions.jpg'],
    ['crop-pepper', 'Malabar Pepper', 'Spices', 'quintal', '["TGSEB","MG1","FAQ"]', false, '/images/crop-grains.jpg'],
  ];

  for (const c of crops) {
    await db.query(
      `INSERT INTO crop_catalog (id, name, category, default_unit, grades_json, perishable, image_url)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      c
    );
  }

  // 3. APMC Markets
  const markets = [
    ['mkt-lasalgaon', 'Lasalgaon APMC', 'Nashik', 'Maharashtra', 20.145, 74.24],
    ['mkt-vashi', 'Vashi APMC Mumbai', 'Navi Mumbai', 'Maharashtra', 19.076, 72.999],
    ['mkt-pune', 'Gultekdi Market Yard', 'Pune', 'Maharashtra', 18.493, 73.869],
    ['mkt-indore', 'Devi Ahilya Mandi', 'Indore', 'Madhya Pradesh', 22.7196, 75.8577],
    ['mkt-azadpur', 'Azadpur Mandi', 'North Delhi', 'Delhi', 28.7076, 77.1774],
    ['mkt-guntur', 'Guntur Mirchi Yard', 'Guntur', 'Andhra Pradesh', 16.3067, 80.4365],
    ['mkt-ratnagiri', 'Ratnagiri Mango Hub', 'Ratnagiri', 'Maharashtra', 16.9902, 73.312],
    ['mkt-ludhiana', 'Khanna Grain Mandi', 'Ludhiana', 'Punjab', 30.7071, 76.222],
  ];

  for (const m of markets) {
    await db.query(`INSERT INTO markets (id, name, district, state, lat, lng) VALUES ($1,$2,$3,$4,$5,$6)`, m);
  }

  // 4. Listings at varied stages (live auctions, closing soon anti-sniping demo, fixed price, make offer, sold, draft)
  const listings = [
    [
      'lst-onion-live',
      'usr-farmer-1',
      'crop-onion',
      'Bhima Super Nashik Red',
      'A',
      85,
      85,
      'quintal',
      dayIso(2),
      'Lasalgaon',
      'Nashik',
      'Maharashtra',
      20.145,
      74.24,
      'Plot 14, Sahyadri FPO Grading Shed, Lasalgaon-Chandwad Rd',
      JSON.stringify(['/images/crop-onions.jpg']),
      'open_auction',
      2450,
      50,
      2600,
      'usr-buyer-1',
      true,
      'live',
      iso(4 * 3600_000),
      120,
      180,
      0,
      5,
      JSON.stringify([
        { memberName: 'Rameshwar Patil', sharePct: 45 },
        { memberName: 'Dattatray Pawar', sharePct: 30 },
        { memberName: 'Sunita Jadhav', sharePct: 25 },
      ]),
      'Dry cured, double-sorted 55mm+ bulb size, <11% moisture, packed in 50kg breathable Leno mesh bags. Ready for pooled pickup.',
    ],
    [
      'lst-tomato-snipe',
      'usr-farmer-2',
      'crop-tomato',
      'Abhinav Hybrid Vine',
      'A',
      48,
      48,
      'quintal',
      dayIso(0),
      'Pimpalgaon Baswant',
      'Nashik',
      'Maharashtra',
      20.167,
      73.987,
      'Survey 88, Pimpalgaon Cold Packhouse',
      JSON.stringify(['/images/crop-tomatoes.jpg']),
      'open_auction',
      2900,
      50,
      3050,
      'usr-buyer-2',
      true,
      'live',
      iso(10 * 60_000), // Closing in 10 min with 15 min anti-snipe window so reviewers & E2E reliably trigger extension
      900,
      180,
      0,
      5,
      '[]',
      'Morning-picked firm red vine tomatoes, 25kg vented plastic crates, pre-cooled for Vashi or Pune delivery.',
    ],
    [
      'lst-mango-fixed',
      'usr-farmer-1',
      'crop-mango',
      'Devgad Alphonso',
      'GI-A1',
      30,
      30,
      'quintal',
      dayIso(1),
      'Ratnagiri',
      'Ratnagiri',
      'Maharashtra',
      16.9902,
      73.312,
      'Orchard Shed 4, Devgad Coastal Road',
      JSON.stringify(['/images/crop-mangoes.jpg']),
      'fixed_price',
      6800,
      0,
      null,
      null,
      false,
      'live',
      iso(48 * 3600_000),
      120,
      180,
      0,
      3,
      '[]',
      'Carbide-free paddy-straw ripened Devgad Alphonso lots, 240g-280g uniform fruit grade.',
    ],
    [
      'lst-soybean-offer',
      'usr-farmer-pending',
      'crop-soybean',
      'JS-9560 Yellow',
      'Yellow-A',
      120,
      120,
      'quintal',
      dayIso(5),
      'Sanwer',
      'Indore',
      'Madhya Pradesh',
      22.971,
      75.826,
      'Sanwer Grain Godown No. 2',
      JSON.stringify(['/images/crop-grains.jpg']),
      'make_offer',
      4650,
      50,
      4550,
      'usr-buyer-2',
      false,
      'live',
      iso(36 * 3600_000),
      120,
      180,
      0,
      4,
      '[]',
      'Machine-cleaned 9.5% moisture soybean harvest; open to direct counter-offers for partial or full 120 qtl pickup.',
    ],
    [
      'lst-paddy-live',
      'usr-farmer-1',
      'crop-paddy',
      'Pusa 1121 Basmati',
      '1121-A',
      95,
      95,
      'quintal',
      dayIso(4),
      'Khanna',
      'Ludhiana',
      'Punjab',
      30.7071,
      76.222,
      'Khanna Cooperative Yard B',
      JSON.stringify(['/images/crop-grains.jpg']),
      'open_auction',
      3850,
      50,
      3950,
      'usr-buyer-1',
      true,
      'live',
      iso(14 * 3600_000),
      120,
      180,
      0,
      5,
      '[]',
      'Extra-long slender grain Basmati paddy lot, 13.5% moisture, lab sample certificate attached.',
    ],
    [
      'lst-chilli-live',
      'usr-farmer-2',
      'crop-chilli',
      'Guntur S17 Teja',
      'Teja-A',
      40,
      40,
      'quintal',
      dayIso(3),
      'Lam Farm Belt',
      'Guntur',
      'Andhra Pradesh',
      16.3067,
      80.4365,
      'Guntur Cold Storage Bay 9',
      JSON.stringify(['/images/crop-tomatoes.jpg']),
      'open_auction',
      14200,
      100,
      14500,
      'usr-buyer-1',
      true,
      'live',
      iso(22 * 3600_000),
      120,
      180,
      0,
      5,
      '[]',
      'Stemless high-pungency Teja dry chillies stored in temperature-controlled bay.',
    ],
    [
      'lst-onion-sold',
      'usr-farmer-1',
      'crop-onion',
      'N-53 Kharif Red',
      'A',
      50,
      0,
      'quintal',
      dayIso(6),
      'Lasalgaon',
      'Nashik',
      'Maharashtra',
      20.145,
      74.24,
      'Plot 14, Sahyadri FPO Grading Shed',
      JSON.stringify(['/images/crop-onions.jpg']),
      'open_auction',
      2400,
      50,
      2680,
      'usr-buyer-1',
      true,
      'sold',
      iso(-12 * 3600_000),
      120,
      180,
      1,
      5,
      '[]',
      'Closed auction settled with FreshLink Produce Traders.',
    ],
    [
      'lst-potato-draft',
      'usr-farmer-pending',
      'crop-potato',
      'Chipsona-3',
      'Chipsona-A',
      60,
      60,
      'quintal',
      dayIso(1),
      'Sanwer',
      'Indore',
      'Madhya Pradesh',
      22.971,
      75.826,
      'Sanwer Packhouse',
      JSON.stringify(['/images/crop-onions.jpg']),
      'open_auction',
      1650,
      25,
      null,
      null,
      true,
      'draft',
      iso(72 * 3600_000),
      120,
      180,
      0,
      5,
      '[]',
      'High-dry-matter processing grade potato lot awaiting harvest moisture check.',
    ],
  ];

  for (const l of listings) {
    await db.query(
      `INSERT INTO listings (
        id, farmer_id, crop_id, variety, grade, quantity, available_qty, unit,
        harvest_date, pickup_village, pickup_district, pickup_state, coarse_lat, coarse_lng,
        exact_pickup_address, photos_json, sale_mode, reserve_price, min_increment,
        current_highest_bid, highest_bidder_id, anonymize_bids, status, closes_at,
        anti_snipe_window_sec, anti_snipe_extension_sec, extension_count, max_extensions,
        fpo_pool_shares_json, description
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30)`,
      l
    );
  }

  // 5. Bids + Audit Trail
  const bids = [
    ['bid-101', 'lst-onion-live', 'usr-buyer-2', 2500, 40, 'Pickup within 36h', 'outbid', null, '', iso(-50 * 60_000)],
    ['bid-102', 'lst-onion-live', 'usr-buyer-1', 2600, 50, 'Vashi Reefer Dispatch', 'active', null, '', iso(-20 * 60_000)],
    ['bid-103', 'lst-tomato-snipe', 'usr-buyer-1', 2950, 24, 'Immediate crate swap', 'outbid', null, '', iso(-12 * 60_000)],
    ['bid-104', 'lst-tomato-snipe', 'usr-buyer-2', 3050, 30, 'Cold van pickup tonight', 'active', null, '', iso(-4 * 60_000)],
    ['bid-105', 'lst-soybean-offer', 'usr-buyer-2', 4550, 60, 'Self-arranged tipper truck', 'active', null, '', iso(-90 * 60_000)],
    ['bid-106', 'lst-paddy-live', 'usr-buyer-1', 3950, 60, 'Gunny bags provided', 'active', null, '', iso(-45 * 60_000)],
    ['bid-107', 'lst-chilli-live', 'usr-buyer-1', 14500, 40, 'Full lot pickup', 'active', null, '', iso(-35 * 60_000)],
    ['bid-108', 'lst-onion-sold', 'usr-buyer-1', 2680, 50, 'Vashi APMC Delivery', 'accepted', null, '', iso(-14 * 3600_000)],
  ];
  for (const b of bids) {
    await db.query(
      `INSERT INTO bids (id, listing_id, buyer_id, price_per_unit, quantity, pickup_terms, status, counter_price, counter_note, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      b
    );
    await db.query(
      `INSERT INTO bid_audit_log (id, listing_id, bid_id, actor_id, event_type, payload_json, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [`aud-${b[0]}`, b[1], b[0], b[2], 'BID_PLACED', JSON.stringify({ pricePerUnit: b[3], quantity: b[4] }), b[9]]
    );
  }

  // 6. Seeded Deals, Messages, Ratings, and Dispute
  await db.query(
    `INSERT INTO deals (
      id, listing_id, bid_id, farmer_id, buyer_id, quantity, unit, price_per_unit, total_amount,
      pickup_window, payment_method, status, farmer_confirmed, buyer_confirmed,
      payment_farmer_confirmed, payment_buyer_confirmed, contact_shared, invoice_number, created_at
    ) VALUES
     ('deal-demo-1', 'lst-onion-sold', 'bid-108', 'usr-farmer-1', 'usr-buyer-1', 50, 'quintal', 2680, 134000,
      '29 Nov 2026, 06:00-11:00 IST', 'upi', 'confirmed', TRUE, TRUE, FALSE, TRUE, TRUE, 'INV-MM-2026-0108', $1),
     ('deal-demo-dispute', 'lst-onion-sold', 'bid-108', 'usr-farmer-2', 'usr-buyer-2', 20, 'quintal', 2550, 51000,
      '24 Nov 2026, 08:00-13:00 IST', 'bank_transfer', 'disputed', TRUE, TRUE, FALSE, FALSE, TRUE, 'INV-MM-2026-0094', $2)`,
    [iso(-10 * 3600_000), iso(-96 * 3600_000)]
  );

  await db.query(
    `INSERT INTO messages (id, deal_id, sender_id, body, template_key, created_at) VALUES
     ('msg-1', 'deal-demo-1', 'usr-farmer-1', 'Weighbridge calibration complete. 100 mesh bags stacked at bay 4.', 'weighbridge_ready', $1),
     ('msg-2', 'deal-demo-1', 'usr-buyer-1', 'Booked pooled transport with Kisan Express for tomorrow 06:30 IST.', 'pickup_scheduled', $2)`,
    [iso(-8 * 3600_000), iso(-6 * 3600_000)]
  );

  await db.query(
    `INSERT INTO disputes (id, deal_id, raised_by_id, category, description, evidence_urls_json, status, created_at)
     VALUES ('disp-1', 'deal-demo-dispute', 'usr-buyer-2', 'short_quantity',
             'Weighbridge slip at destination recorded 18.6 qtl vs 20 qtl agreed on manifest.',
             $1, 'open', $2)`,
    [JSON.stringify(['/images/crop-onions.jpg']), iso(-24 * 3600_000)]
  );

  // 7. 6-month (180-day) synthetic Agmarknet price history across crops & APMCs
  const cropBasePrices: Array<[string, string, number, number]> = [
    ['crop-onion', 'mkt-lasalgaon', 2380, 0.14],
    ['crop-onion', 'mkt-vashi', 2650, 0.12],
    ['crop-tomato', 'mkt-lasalgaon', 2720, 0.22],
    ['crop-tomato', 'mkt-pune', 2940, 0.19],
    ['crop-mango', 'mkt-ratnagiri', 6400, 0.15],
    ['crop-paddy', 'mkt-ludhiana', 3780, 0.08],
    ['crop-soybean', 'mkt-indore', 4520, 0.09],
    ['crop-chilli', 'mkt-guntur', 13900, 0.11],
  ];

  for (const [cropId, marketId, base, vol] of cropBasePrices) {
    for (let d = 90; d >= 0; d--) {
      const seasonal = Math.sin((90 - d) / 14) * base * vol * 0.65;
      const trend = ((90 - d) / 90) * base * 0.08;
      const micro = (((d * 17 + cropId.length * 31) % 19) - 9) * (base * 0.005);
      const modal = Math.round(base + seasonal + trend + micro);
      const min = Math.round(modal * 0.91);
      const max = Math.round(modal * 1.09);
      await db.query(
        `INSERT INTO mandi_prices (id, crop_id, market_id, recorded_date, min_price, modal_price, max_price, arrivals_tonnes, source_name)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [
          `mp-${cropId}-${marketId}-${d}`,
          cropId,
          marketId,
          dayIso(d),
          min,
          modal,
          max,
          Math.round(85 + ((d * 13) % 120)),
          'Seeded Agmarknet Reference',
        ]
      );
    }
  }

  await db.query(
    `INSERT INTO price_ingestion_runs (id, source_name, status, records_ingested, data_as_of, notes)
     VALUES ('ing-seed-1', 'Seeded Agmarknet Reference', 'success', $1, $2, 'Initial 90-day multi-APMC reference dataset seeded cleanly with explicit Data-as-of labeling.')`,
    [cropBasePrices.length * 91, dayIso(0)]
  );

  // Price alerts
  await db.query(
    `INSERT INTO price_alerts (id, user_id, crop_id, market_id, direction, threshold_price) VALUES
     ('alrt-1', 'usr-farmer-1', 'crop-onion', 'mkt-lasalgaon', 'above', 2550),
     ('alrt-2', 'usr-buyer-1', 'crop-tomato', 'mkt-pune', 'below', 2850)`
  );

  // 8. Transporter Routes & Open Small Farmer Loads ready for Load Pooling Demo!
  await db.query(
    `INSERT INTO transporter_routes (
      id, transporter_id, origin_name, origin_lat, origin_lng, destination_name, destination_lat, destination_lng,
      departure_start, departure_end, total_capacity_quintals, available_capacity_quintals, vehicle_type,
      refrigerated, base_fee_inr, rate_per_km_inr, stop_fee_inr, status
    ) VALUES
     ('route-nashik-vashi', 'usr-transporter-1', 'Nashik Adgaon Hub', 20.0059, 73.79, 'Vashi APMC Mumbai', 19.076, 72.999,
      $1, $2, 100, 100, '10T Refrigerated Reefer', TRUE, 4500, 34, 650, 'open'),
     ('route-pune-vashi', 'usr-transporter-1', 'Pune Market Yard', 18.493, 73.869, 'Vashi APMC Mumbai', 19.076, 72.999,
      $1, $3, 80, 80, '8T Tata LPT Covered', FALSE, 3800, 30, 550, 'open'),
     ('route-indore-bhopal', 'usr-transporter-1', 'Indore Devi Ahilya Hub', 22.7196, 75.8577, 'Bhopal Karond Mandi', 23.2599, 77.4126,
      $1, $3, 90, 90, '9T Insulated Carrier', FALSE, 4000, 31, 600, 'open')`,
    [iso(2 * 3600_000), iso(24 * 3600_000), iso(36 * 3600_000)]
  );

  await db.query(
    `INSERT INTO load_requests (
      id, requester_id, deal_id, crop_id, quantity_quintals, perishable,
      pickup_label, pickup_lat, pickup_lng, drop_label, drop_lat, drop_lng,
      ready_from, ready_until, status
    ) VALUES
     ('load-lasalgaon-onion', 'usr-farmer-1', 'deal-demo-1', 'crop-onion', 22, FALSE,
      'Lasalgaon FPO Shed', 20.145, 74.24, 'Vashi APMC Mumbai', 19.076, 72.999, $1, $2, 'open'),
     ('load-pimpalgaon-tomato', 'usr-farmer-2', NULL, 'crop-tomato', 26, TRUE,
      'Pimpalgaon Packhouse', 20.167, 73.987, 'Vashi APMC Mumbai', 19.076, 72.999, $1, $2, 'open'),
     ('load-pune-mango', 'usr-buyer-2', NULL, 'crop-mango', 18, TRUE,
      'Pune Market Yard', 18.493, 73.869, 'Vashi APMC Mumbai', 19.076, 72.999, $1, $2, 'open')`,
    [iso(3 * 3600_000), iso(22 * 3600_000)]
  );

  // One historical completed pooled booking for analytics & transporter console
  await db.query(
    `INSERT INTO transport_bookings (
      id, route_id, transporter_id, is_pooled, load_ids_json, breakdown_json,
      total_cost_inr, total_savings_inr, status, milestones_json
    ) VALUES (
      'book-demo-hist', 'route-nashik-vashi', 'usr-transporter-1', TRUE,
      '["load-lasalgaon-onion"]',
      '{"note":"Historical completed pooled trip sample","utilizationPct":74}',
      11850, 5620, 'delivered',
      $1
    )`,
    [
      JSON.stringify([
        { status: 'requested', at: iso(-48 * 3600_000), note: 'Pooled dispatch requested' },
        { status: 'accepted', at: iso(-45 * 3600_000), note: 'Confirmed by Harpreet Singh' },
        { status: 'picked_up', at: iso(-38 * 3600_000), note: 'Loaded at Lasalgaon & Pimpalgaon' },
        { status: 'delivered', at: iso(-30 * 3600_000), note: 'Delivered at Vashi APMC Gate 3' },
      ]),
    ]
  );

  // 9. Notifications, Announcements & Audit Log
  await db.query(
    `INSERT INTO notifications (id, user_id, category, title, body, link_path) VALUES
     ('notif-1', 'usr-farmer-1', 'bid', 'New highest bid ₹2,600/qtl on Red Onion', 'Verified buyer FreshLink bid ₹2,600/qtl for 50 qtl.', '/auctions/lst-onion-live'),
     ('notif-2', 'usr-buyer-1', 'price_alert', 'Price threshold reached in Lasalgaon APMC', 'Red Onion modal price crossed ₹2,550/qtl.', '/prices'),
     ('notif-3', 'usr-transporter-1', 'logistics', '2 compatible loads ready to pool on Nashik → Vashi', '48 quintals waiting along NH-160 corridor.', '/logistics'),
     ('notif-4', 'usr-admin-1', 'moderation', 'Pending KYC review & open dispute', '1 farmer KYC submission and 1 short-quantity dispute require review.', '/admin')`
  );

  await db.query(
    `INSERT INTO announcements (id, author_id, title, body, severity) VALUES
     ('ann-1', 'usr-admin-1', 'Lasalgaon & Vashi APMC Sunday Maintenance Window', 'Gate weighbridges undergo calibration 02:00-04:00 IST Sunday; digital auctions remain open 24/7.', 'advisory'),
     ('ann-2', 'usr-admin-1', 'Zero-Commission Pooled Freight Trial Active', 'Transporters and FPOs split fuel costs transparently by weight x distance with zero platform surcharge.', 'info')`
  );

  await db.query(
    `INSERT INTO admin_audit_logs (id, actor_id, action, target_type, target_id, details_json)
     VALUES ('adm-log-1', 'usr-admin-1', 'SEED_DEMO_ENV', 'system', 'mandimitra', '{"note":"Initialized clearly synthetic multi-role demo data"}')`
  );

  return { seeded: true };
}

/**
 * Seeds ONLY standardized crops, APMC markets, public benchmark price history,
 * and default operational settings so production starts completely free of synthetic
 * users, listings, bids, deals, or notifications.
 */
export async function seedCatalogReference(db: DbClient, forceReset = false): Promise<{ seeded: boolean }> {
  if (forceReset) {
    await db.query(`
      TRUNCATE TABLE
        job_runs, support_tickets, consent_logs, email_suppressions, outbound_email_log,
        platform_settings, webhook_events, payments, demand_offers, buyer_demands,
        admin_audit_logs, reports, announcements, notifications,
        transport_bookings, load_requests, transporter_routes,
        price_alerts, price_ingestion_runs, mandi_prices,
        disputes, ratings, messages, deals, bid_audit_log, bids,
        listings, uploaded_files, markets, crop_catalog,
        notification_preferences, device_tokens, sessions, auth_otp_tokens, fpo_members, users
      RESTART IDENTITY CASCADE
    `);
  }

  // Always ensure default platform_settings exist idempotently
  const defaultSettings: Array<[string, unknown]> = [
    ['commission_bps', 150],
    ['min_app_version', '1.0.0'],
    ['brevo_daily_limit', 300],
    [
      'apk_download_url',
      'https://github.com/Sayantan-Sinha-GIT/MandiMitra/releases/download/v1.0.0/mandimitra-v1.apk',
    ],
  ];
  for (const [k, v] of defaultSettings) {
    await db.query(
      `INSERT INTO platform_settings (key, value_json, updated_by)
       VALUES ($1,$2,'system') ON CONFLICT (key) DO NOTHING`,
      [k, JSON.stringify(v)]
    );
  }

  const existing = await db.query<{ cnt: string }>('SELECT COUNT(*)::text AS cnt FROM crop_catalog');
  if (Number(existing.rows[0]?.cnt ?? '0') > 0) {
    return { seeded: false };
  }

  const now = Date.now();
  const dayIso = (daysAgo: number) => new Date(now - daysAgo * 86400_000).toISOString().slice(0, 10);

  const crops: Array<[string, string, string, string, string, boolean, string]> = [
    ['crop-onion', 'Red Onion', 'Vegetables', 'quintal', '["A","B","Export"]', false, '/images/crop-onions.jpg'],
    ['crop-tomato', 'Vine Tomato', 'Vegetables', 'quintal', '["A","B","Processing"]', true, '/images/crop-tomatoes.jpg'],
    ['crop-mango', 'Alphonso Mango', 'Fruits', 'quintal', '["GI-A1","A","B"]', true, '/images/crop-mangoes.jpg'],
    ['crop-paddy', 'Basmati Paddy', 'Grains', 'quintal', '["1121-A","Sharbati","FAQ"]', false, '/images/crop-grains.jpg'],
    ['crop-soybean', 'Soybean', 'Oilseeds', 'quintal', '["Yellow-A","FAQ"]', false, '/images/crop-grains.jpg'],
    ['crop-pomegranate', 'Bhagwa Pomegranate', 'Fruits', 'quintal', '["Export-A","A","B"]', true, '/images/crop-mangoes.jpg'],
    ['crop-chilli', 'Guntur Chilli', 'Spices', 'quintal', '["Teja-A","Sannam","FAQ"]', false, '/images/crop-tomatoes.jpg'],
    ['crop-apple', 'Himachali Apple', 'Fruits', 'quintal', '["Royal-A","Red-A","B"]', true, '/images/crop-mangoes.jpg'],
    ['crop-potato', 'Agra Potato', 'Vegetables', 'quintal', '["Chipsona-A","FAQ"]', false, '/images/crop-onions.jpg'],
    ['crop-pepper', 'Malabar Pepper', 'Spices', 'quintal', '["TGSEB","MG1","FAQ"]', false, '/images/crop-grains.jpg'],
  ];

  for (const c of crops) {
    await db.query(
      `INSERT INTO crop_catalog (id, name, category, default_unit, grades_json, perishable, image_url)
       VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (id) DO NOTHING`,
      c
    );
  }

  const markets: Array<[string, string, string, string, number, number]> = [
    ['mkt-lasalgaon', 'Lasalgaon APMC', 'Nashik', 'Maharashtra', 20.145, 74.24],
    ['mkt-vashi', 'Vashi APMC Mumbai', 'Navi Mumbai', 'Maharashtra', 19.076, 72.999],
    ['mkt-pune', 'Gultekdi Market Yard', 'Pune', 'Maharashtra', 18.493, 73.869],
    ['mkt-indore', 'Devi Ahilya Mandi', 'Indore', 'Madhya Pradesh', 22.7196, 75.8577],
    ['mkt-azadpur', 'Azadpur Mandi', 'North Delhi', 'Delhi', 28.7076, 77.1774],
    ['mkt-guntur', 'Guntur Mirchi Yard', 'Guntur', 'Andhra Pradesh', 16.3067, 80.4365],
    ['mkt-ratnagiri', 'Ratnagiri Mango Hub', 'Ratnagiri', 'Maharashtra', 16.9902, 73.312],
    ['mkt-ludhiana', 'Khanna Grain Mandi', 'Ludhiana', 'Punjab', 30.7071, 76.222],
  ];

  for (const m of markets) {
    await db.query(
      `INSERT INTO markets (id, name, district, state, lat, lng) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (id) DO NOTHING`,
      m
    );
  }

  const cropBasePrices: Array<[string, string, number, number]> = [
    ['crop-onion', 'mkt-lasalgaon', 2380, 0.14],
    ['crop-onion', 'mkt-vashi', 2650, 0.12],
    ['crop-tomato', 'mkt-lasalgaon', 2720, 0.22],
    ['crop-tomato', 'mkt-pune', 2940, 0.19],
    ['crop-mango', 'mkt-ratnagiri', 6400, 0.15],
    ['crop-paddy', 'mkt-ludhiana', 3780, 0.08],
    ['crop-soybean', 'mkt-indore', 4520, 0.09],
    ['crop-chilli', 'mkt-guntur', 13900, 0.11],
  ];

  for (const [cropId, marketId, base, vol] of cropBasePrices) {
    for (let d = 90; d >= 0; d--) {
      const seasonal = Math.sin((90 - d) / 14) * base * vol * 0.65;
      const trend = ((90 - d) / 90) * base * 0.08;
      const micro = (((d * 17 + cropId.length * 31) % 19) - 9) * (base * 0.005);
      const modal = Math.round(base + seasonal + trend + micro);
      const min = Math.round(modal * 0.91);
      const max = Math.round(modal * 1.09);
      await db.query(
        `INSERT INTO mandi_prices (id, crop_id, market_id, recorded_date, min_price, modal_price, max_price, arrivals_tonnes, source_name)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         ON CONFLICT (crop_id, market_id, recorded_date) DO NOTHING`,
        [
          `mp-${cropId}-${marketId}-${d}`,
          cropId,
          marketId,
          dayIso(d),
          min,
          modal,
          max,
          Math.round(85 + ((d * 13) % 120)),
          'Seeded Agmarknet Reference',
        ]
      );
    }
  }

  await db.query(
    `INSERT INTO price_ingestion_runs (id, source_name, status, records_ingested, data_as_of, notes)
     VALUES ('ing-seed-ref', 'Seeded Agmarknet Reference', 'success', $1, $2, 'Initial APMC reference price series loaded cleanly with zero synthetic users or deals.')
     ON CONFLICT (id) DO NOTHING`,
    [cropBasePrices.length * 91, dayIso(0)]
  );

  return { seeded: true };
}

/**
 * Compatibility alias: non-staging production baseline only initializes standardized catalog & APMC rates.
 */
export async function seedProductionBaseline(db: DbClient, forceReset = false): Promise<{ seeded: boolean }> {
  return seedCatalogReference(db, forceReset);
}
