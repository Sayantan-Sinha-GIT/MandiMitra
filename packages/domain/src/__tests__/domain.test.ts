import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  allocatePartialFills,
  calculatePooledCostSplit,
  canRetractBid,
  computePriceIntelligence,
  estimateRoadKm,
  evaluatePriceAlerts,
  findBestPoolMatches,
  generateDealInvoicePdf,
  getStrings,
  haversineKm,
  validateAndEvaluateBid,
  type AuctionSnapshot,
  type LoadRequestModel,
  type TransporterRouteModel,
} from '../index.js';

function makeAuction(overrides: Partial<AuctionSnapshot> = {}): AuctionSnapshot {
  const now = 1_700_000_000_000;
  return {
    listingId: 'lst-1',
    farmerId: 'farmer-1',
    saleMode: 'open_auction',
    status: 'live',
    quantity: 100,
    availableQty: 100,
    unit: 'quintal',
    reservePrice: 2400,
    minIncrement: 50,
    currentHighestBid: 2300,
    highestBidderId: 'buyer-a',
    closesAtMs: now + 30 * 60 * 1000,
    antiSnipeWindowSec: 120,
    antiSnipeExtensionSec: 180,
    extensionCount: 0,
    maxExtensions: 5,
    ...overrides,
  };
}

describe('Bidding Engine', () => {
  it('accepts a valid bid above current high + min increment and detects reserve met', () => {
    const now = 1_700_000_000_000;
    const res = validateAndEvaluateBid(
      makeAuction(),
      { bidId: 'b1', buyerId: 'buyer-b', pricePerUnit: 2400, quantity: 40, pickupTerms: 'Farm gate' },
      now
    );
    assert.equal(res.accepted, true);
    assert.equal(res.reserveMet, true);
    assert.equal(res.extended, false);
    assert.equal(res.newHighestBid, 2400);
  });

  it('rejects bid below minimum increment', () => {
    const now = 1_700_000_000_000;
    const res = validateAndEvaluateBid(
      makeAuction(),
      { bidId: 'b2', buyerId: 'buyer-b', pricePerUnit: 2320, quantity: 20, pickupTerms: 'Farm gate' },
      now
    );
    assert.equal(res.accepted, false);
    assert.equal(res.reasonCode, 'BELOW_MIN_INCREMENT');
  });

  it('prevents farmer self-bidding and FPO member collusion', () => {
    const now = 1_700_000_000_000;
    const selfRes = validateAndEvaluateBid(
      makeAuction(),
      { bidId: 'b3', buyerId: 'farmer-1', pricePerUnit: 2600, quantity: 10, pickupTerms: 'Self' },
      now
    );
    assert.equal(selfRes.accepted, false);
    assert.equal(selfRes.reasonCode, 'SELF_BID_FORBIDDEN');

    const fpoRes = validateAndEvaluateBid(
      makeAuction({ fpoMemberUserIds: ['fpo-mem-1'] }),
      { bidId: 'b4', buyerId: 'fpo-mem-1', pricePerUnit: 2600, quantity: 10, pickupTerms: 'FPO' },
      now
    );
    assert.equal(fpoRes.accepted, false);
    assert.equal(fpoRes.reasonCode, 'FPO_COLLUSION_BLOCKED');
  });

  it('blocks rapid cross-account same-IP ping-pong collusion', () => {
    const now = 1_700_000_000_000;
    const res = validateAndEvaluateBid(
      makeAuction({
        recentBidBuyerIps: [
          { buyerId: 'buyer-x', ipHash: 'ip-same', timestampMs: now - 30_000 },
          { buyerId: 'buyer-y', ipHash: 'ip-same', timestampMs: now - 10_000 },
        ],
      }),
      {
        bidId: 'b5',
        buyerId: 'buyer-z',
        pricePerUnit: 2500,
        quantity: 20,
        pickupTerms: 'Farm gate',
        ipHash: 'ip-same',
      },
      now
    );
    assert.equal(res.accepted, false);
    assert.equal(res.reasonCode, 'COLLUSION_PING_PONG_DETECTED');
  });

  it('triggers anti-sniping extension near close up to maxExtensions', () => {
    const now = 1_700_000_000_000;
    const auction = makeAuction({ closesAtMs: now + 45_000, extensionCount: 0, maxExtensions: 2 });
    const ext1 = validateAndEvaluateBid(
      auction,
      { bidId: 'b6', buyerId: 'buyer-b', pricePerUnit: 2400, quantity: 50, pickupTerms: 'APMC' },
      now
    );
    assert.equal(ext1.accepted, true);
    assert.equal(ext1.extended, true);
    assert.equal(ext1.newExtensionCount, 1);
    assert.equal(ext1.newClosesAtMs, auction.closesAtMs + 180_000);

    const capped = validateAndEvaluateBid(
      makeAuction({ closesAtMs: now + 30_000, extensionCount: 2, maxExtensions: 2 }),
      { bidId: 'b7', buyerId: 'buyer-b', pricePerUnit: 2450, quantity: 50, pickupTerms: 'APMC' },
      now
    );
    assert.equal(capped.accepted, true);
    assert.equal(capped.extended, false);
  });

  it('rejects expired auction bids using server clock and enforces quantity limits', () => {
    const now = 1_700_000_000_000;
    const closed = validateAndEvaluateBid(
      makeAuction({ closesAtMs: now - 1000 }),
      { bidId: 'b8', buyerId: 'buyer-b', pricePerUnit: 2500, quantity: 20, pickupTerms: 'APMC' },
      now
    );
    assert.equal(closed.accepted, false);
    assert.equal(closed.reasonCode, 'AUCTION_CLOSED');

    const overQty = validateAndEvaluateBid(
      makeAuction({ availableQty: 30 }),
      { bidId: 'b9', buyerId: 'buyer-b', pricePerUnit: 2500, quantity: 40, pickupTerms: 'APMC' },
      now
    );
    assert.equal(overQty.accepted, false);
    assert.equal(overQty.reasonCode, 'EXCEEDS_AVAILABLE_QTY');
  });

  it('enforces bid retraction window and max 1 retraction per listing', () => {
    const now = 1_700_000_000_000;
    assert.equal(canRetractBid('active', now + 30 * 60 * 1000, now, 0).allowed, true);
    assert.equal(canRetractBid('active', now + 5 * 60 * 1000, now, 0).allowed, false);
    assert.equal(canRetractBid('active', now + 30 * 60 * 1000, now, 1).allowed, false);
  });

  it('allocates partial quantities fairly by price DESC then timestamp ASC without overselling', () => {
    const plan = allocatePartialFills(
      [
        { id: 'b1', buyerId: 'u1', pricePerUnit: 2600, quantity: 45, createdAtMs: 200, status: 'active' },
        { id: 'b2', buyerId: 'u2', pricePerUnit: 2600, quantity: 40, createdAtMs: 100, status: 'active' },
        { id: 'b3', buyerId: 'u3', pricePerUnit: 2450, quantity: 50, createdAtMs: 50, status: 'outbid' },
        { id: 'b4', buyerId: 'u4', pricePerUnit: 2100, quantity: 50, createdAtMs: 10, status: 'outbid' },
      ],
      100,
      2400
    );
    assert.equal(plan.totalAllocatedQty, 100);
    assert.equal(plan.remainingQty, 0);
    assert.equal(plan.allocations.length, 3);
    // u2 tied at 2600 with earlier timestamp goes first
    assert.equal(plan.allocations[0]?.bidId, 'b2');
    assert.equal(plan.allocations[0]?.allocatedQty, 40);
    assert.equal(plan.allocations[1]?.bidId, 'b1');
    assert.equal(plan.allocations[1]?.allocatedQty, 45);
    assert.equal(plan.allocations[2]?.bidId, 'b3');
    assert.equal(plan.allocations[2]?.allocatedQty, 15);
    assert.equal(plan.allocations[2]?.isPartial, true);
  });
});

describe('Load Pooling & Cost Split Engine', () => {
  const now = 1_700_000_000_000;
  const route: TransporterRouteModel = {
    id: 'route-nashik-mumbai',
    transporterId: 'tr-1',
    origin: { lat: 20.0059, lng: 73.79, label: 'Nashik' },
    destination: { lat: 19.076, lng: 72.999, label: 'Vashi Mumbai' },
    departureWindowStartMs: now,
    departureWindowEndMs: now + 24 * 3600 * 1000,
    totalCapacityQuintals: 100,
    availableCapacityQuintals: 100,
    vehicleType: 'Reefer 10T',
    refrigerated: true,
    baseFeeInr: 4500,
    ratePerKmInr: 34,
    stopFeeInr: 650,
  };

  const loads: LoadRequestModel[] = [
    {
      id: 'load-1',
      requesterId: 'farmer-1',
      cropName: 'Red Onion',
      perishable: false,
      quantityQuintals: 25,
      pickup: { lat: 20.145, lng: 74.24, label: 'Lasalgaon' },
      drop: { lat: 19.076, lng: 72.999, label: 'Vashi APMC' },
      readyFromMs: now,
      readyUntilMs: now + 12 * 3600 * 1000,
    },
    {
      id: 'load-2',
      requesterId: 'farmer-2',
      cropName: 'Vine Tomato',
      perishable: true,
      quantityQuintals: 30,
      pickup: { lat: 20.167, lng: 73.987, label: 'Pimpalgaon' },
      drop: { lat: 19.076, lng: 72.999, label: 'Vashi APMC' },
      readyFromMs: now,
      readyUntilMs: now + 12 * 3600 * 1000,
    },
  ];

  it('computes Haversine and road detour km cleanly', () => {
    const air = haversineKm(route.origin, route.destination);
    const road = estimateRoadKm(route.origin, route.destination);
    assert.ok(air > 120 && air < 160);
    assert.ok(road > air * 1.2);
  });

  it('pools compatible corridor loads and demonstrates clear savings per quintal', () => {
    const pool = calculatePooledCostSplit(route, loads);
    assert.equal(pool.compatible, true);
    assert.equal(pool.loads.length, 2);
    assert.equal(pool.totalQuantityQuintals, 55);
    assert.ok(pool.totalSavingsInr > 4000, `Expected >4000 savings, got ${pool.totalSavingsInr}`);
    assert.ok(pool.averageSavingsPct > 25, `Expected >25% savings, got ${pool.averageSavingsPct}`);
    for (const share of pool.loads) {
      assert.ok(share.pooledCostPerQuintal < share.soloCostPerQuintal);
    }
  });

  it('rejects overloaded capacity, opposite direction, and unrefrigerated long perishable hauls', () => {
    const heavy = { ...loads[0]!, quantityQuintals: 120 };
    const resHeavy = calculatePooledCostSplit(route, [heavy]);
    assert.equal(resHeavy.compatible, false);

    const reverse = {
      ...loads[0]!,
      pickup: route.destination,
      drop: route.origin,
    };
    const resRev = calculatePooledCostSplit(route, [reverse]);
    assert.equal(resRev.compatible, false);

    const longDryRoute: TransporterRouteModel = {
      ...route,
      origin: { lat: 22.7196, lng: 75.8577, label: 'Indore' },
      destination: { lat: 19.076, lng: 72.999, label: 'Mumbai' },
      refrigerated: false,
    };
    const perishableIndore = {
      ...loads[1]!,
      pickup: longDryRoute.origin,
      drop: longDryRoute.destination,
    };
    const resCold = calculatePooledCostSplit(longDryRoute, [perishableIndore]);
    assert.equal(resCold.compatible, false);
  });

  it('matches best pools across multiple routes', () => {
    const matches = findBestPoolMatches([route], loads);
    assert.equal(matches.length, 1);
    assert.equal(matches[0]?.loads.length, 2);
  });
});

describe('Price Intelligence, PDF Invoice & i18n', () => {
  it('computes SMA, percentiles, fair range, freshness, and triggers price alerts', () => {
    const now = Date.parse('2026-11-28T10:00:00.000Z');
    const history = Array.from({ length: 30 }, (_, i) => {
      const day = String(i + 1).padStart(2, '0');
      const base = 2200 + i * 20;
      return {
        date: `2026-11-${day}`,
        minPrice: base - 150,
        modalPrice: base,
        maxPrice: base + 180,
        source: 'Agmarknet',
      };
    });
    const summary = computePriceIntelligence(
      history,
      [{ date: '2026-11-27', pricePerUnit: 2780, quantity: 40 }],
      now
    );
    assert.equal(summary.sampleCount, 30);
    assert.equal(summary.isStale, false);
    assert.equal(summary.trendDirection, 'rising');
    assert.ok(summary.fairPriceRange.low < summary.fairPriceRange.mid);
    assert.ok(summary.fairPriceRange.mid < summary.fairPriceRange.high);

    const alerts = evaluatePriceAlerts(
      [
        { id: 'a1', userId: 'u1', cropId: 'onion', marketId: 'nashik', direction: 'above', thresholdPrice: 2700 },
        { id: 'a2', userId: 'u2', cropId: 'onion', marketId: 'nashik', direction: 'below', thresholdPrice: 2000 },
      ],
      new Map([['onion:nashik', 2780]])
    );
    assert.equal(alerts.length, 1);
    assert.equal(alerts[0]?.alert.id, 'a1');
  });

  it('generates a valid PDF-1.4 invoice binary and resolves externalized strings', () => {
    const bytes = generateDealInvoicePdf({
      invoiceNumber: 'INV-MM-2026-001',
      dealId: 'deal-1',
      createdAtIso: '2026-11-28T10:00:00.000Z',
      cropName: 'Red Onion',
      variety: 'Bhima Super',
      grade: 'A',
      quantity: 45,
      unit: 'quintal',
      pricePerUnit: 2650,
      totalAmount: 119250,
      paymentMethod: 'upi',
      pickupWindow: '29 Nov 2026, 06:00-11:00 IST',
      farmerName: 'Rameshwar Patil',
      farmerLocation: 'Lasalgaon, Nashik',
      buyerName: 'Priya Deshmukh',
      buyerLocation: 'Vashi, Navi Mumbai',
      farmerConfirmed: true,
      buyerConfirmed: true,
      paymentFarmerConfirmed: false,
      paymentBuyerConfirmed: true,
    });
    const text = new TextDecoder().decode(bytes);
    assert.ok(text.startsWith('%PDF-1.4'));
    assert.ok(text.includes('INV-MM-2026-001'));
    assert.ok(text.includes('%%EOF'));
    assert.equal(getStrings('en').appName, 'MandiMitra');
  });
});
