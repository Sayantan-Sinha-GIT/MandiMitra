import type {
  GeoPoint,
  LoadRequestModel,
  PoolMatchResult,
  PooledLoadShare,
  TransporterRouteModel,
} from './types.js';

const EARTH_RADIUS_KM = 6371;
/**
 * Free OSM / district-centroid road-network detour factor across Indian NH/SH corridors.
 * Documented in docs/LOAD_POOLING.md so zero paid routing APIs are required.
 */
export const INDIAN_CORRIDOR_DETOUR_FACTOR = 1.28;
export const MAX_CORRIDOR_DETOUR_KM = 95;

export function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function estimateRoadKm(a: GeoPoint, b: GeoPoint): number {
  return Math.max(12, Math.round(haversineKm(a, b) * INDIAN_CORRIDOR_DETOUR_FACTOR * 10) / 10);
}

/**
 * Shortest distance (km) from point P to segment AB in approximate equirectangular projection.
 */
export function pointToCorridorKm(p: GeoPoint, a: GeoPoint, b: GeoPoint): number {
  const latScale = 111.32;
  const meanLatRad = toRad((a.lat + b.lat) / 2);
  const lngScale = 111.32 * Math.cos(meanLatRad);

  const ax = a.lng * lngScale;
  const ay = a.lat * latScale;
  const bx = b.lng * lngScale;
  const by = b.lat * latScale;
  const px = p.lng * lngScale;
  const py = p.lat * latScale;

  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 0.001) return Math.hypot(px - ax, py - ay);

  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  const projX = ax + t * dx;
  const projY = ay + t * dy;
  return Math.hypot(px - projX, py - projY);
}

export function corridorProgress(p: GeoPoint, a: GeoPoint, b: GeoPoint): number {
  const latScale = 111.32;
  const meanLatRad = toRad((a.lat + b.lat) / 2);
  const lngScale = 111.32 * Math.cos(meanLatRad);
  const dx = (b.lng - a.lng) * lngScale;
  const dy = (b.lat - a.lat) * latScale;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 0.001) return 0;
  return (((p.lng - a.lng) * lngScale) * dx + ((p.lat - a.lat) * latScale) * dy) / lenSq;
}

export function checkLoadCompatibility(
  route: TransporterRouteModel,
  load: LoadRequestModel
): { compatible: boolean; reason?: string } {
  if (load.quantityQuintals <= 0) {
    return { compatible: false, reason: 'Load weight must be positive.' };
  }
  if (load.quantityQuintals > route.availableCapacityQuintals) {
    return {
      compatible: false,
      reason: `Load (${load.quantityQuintals} qtl) exceeds remaining capacity (${route.availableCapacityQuintals} qtl).`,
    };
  }

  // Time window overlap check
  const overlapStart = Math.max(route.departureWindowStartMs, load.readyFromMs);
  const overlapEnd = Math.min(route.departureWindowEndMs, load.readyUntilMs);
  if (overlapStart > overlapEnd) {
    return { compatible: false, reason: 'Pickup availability window does not overlap transporter departure.' };
  }

  // Perishability compatibility
  const estimatedTransitHours = estimateRoadKm(route.origin, route.destination) / 42;
  if (load.perishable && !route.refrigerated && estimatedTransitHours > 12) {
    return {
      compatible: false,
      reason: 'Perishable produce requires a refrigerated reefer or <= 12h same-day transit.',
    };
  }

  // Corridor proximity and forward direction check
  const pickupDist = pointToCorridorKm(load.pickup, route.origin, route.destination);
  const dropDist = pointToCorridorKm(load.drop, route.origin, route.destination);
  if (pickupDist > MAX_CORRIDOR_DETOUR_KM || dropDist > MAX_CORRIDOR_DETOUR_KM) {
    return {
      compatible: false,
      reason: `Pickup/drop corridor detour exceeds ${MAX_CORRIDOR_DETOUR_KM} km limit (${Math.round(Math.max(pickupDist, dropDist))} km).`,
    };
  }

  const pProg = corridorProgress(load.pickup, route.origin, route.destination);
  const dProg = corridorProgress(load.drop, route.origin, route.destination);
  if (dProg <= pProg - 0.05) {
    return { compatible: false, reason: 'Load drop location is in the opposite direction of route flow.' };
  }

  return { compatible: true };
}

export function calculatePooledCostSplit(
  route: TransporterRouteModel,
  loads: LoadRequestModel[]
): PoolMatchResult {
  if (loads.length === 0) {
    return {
      routeId: route.id,
      compatible: false,
      rejectionReason: 'At least one load is required to compute a pool.',
      loads: [],
      totalQuantityQuintals: 0,
      utilizationPct: 0,
      pooledRouteKm: estimateRoadKm(route.origin, route.destination),
      totalPooledCostInr: 0,
      totalSoloCostInr: 0,
      totalSavingsInr: 0,
      averageSavingsPct: 0,
      explanation: 'No loads selected.',
    };
  }

  let totalQty = 0;
  for (const l of loads) {
    const chk = checkLoadCompatibility(route, l);
    if (!chk.compatible) {
      return {
        routeId: route.id,
        compatible: false,
        rejectionReason: chk.reason,
        loads: [],
        totalQuantityQuintals: 0,
        utilizationPct: 0,
        pooledRouteKm: estimateRoadKm(route.origin, route.destination),
        totalPooledCostInr: 0,
        totalSoloCostInr: 0,
        totalSavingsInr: 0,
        averageSavingsPct: 0,
        explanation: chk.reason ?? 'Incompatible load combination.',
      };
    }
    totalQty += l.quantityQuintals;
  }

  if (totalQty > route.availableCapacityQuintals) {
    return {
      routeId: route.id,
      compatible: false,
      rejectionReason: `Combined load weight (${totalQty} qtl) exceeds vehicle capacity (${route.availableCapacityQuintals} qtl).`,
      loads: [],
      totalQuantityQuintals: totalQty,
      utilizationPct: 0,
      pooledRouteKm: estimateRoadKm(route.origin, route.destination),
      totalPooledCostInr: 0,
      totalSoloCostInr: 0,
      totalSavingsInr: 0,
      averageSavingsPct: 0,
      explanation: 'Combined weight exceeds vehicle capacity.',
    };
  }

  const baseCorridorKm = estimateRoadKm(route.origin, route.destination);
  const detourSumKm = loads.reduce(
    (acc, l) =>
      acc +
      Math.round(
        (pointToCorridorKm(l.pickup, route.origin, route.destination) +
          pointToCorridorKm(l.drop, route.origin, route.destination)) *
          0.45
      ),
    0
  );
  const pooledRouteKm = Math.round((baseCorridorKm + detourSumKm) * 10) / 10;

  // Pooled trip total: one shared truck run + multi-stop handling fee for extra pickups
  const totalPooledCostInr = Math.round(
    route.baseFeeInr + route.ratePerKmInr * pooledRouteKm + route.stopFeeInr * Math.max(0, loads.length - 1)
  );

  const loadMetrics = loads.map((l) => {
    const soloKm = estimateRoadKm(l.pickup, l.drop);
    // Solo booking must pay a full dedicated smaller/standard dispatch base + km rate
    const soloCostInr = Math.round(route.baseFeeInr + route.ratePerKmInr * soloKm);
    const weightDistance = Math.max(1, l.quantityQuintals * soloKm);
    return { load: l, soloKm, soloCostInr, weightDistance };
  });

  const sumWeightDistance = loadMetrics.reduce((s, m) => s + m.weightDistance, 0);

  const pooledShares: PooledLoadShare[] = loadMetrics.map((m) => {
    const share = m.weightDistance / sumWeightDistance;
    const pooledCostInr = Math.round(totalPooledCostInr * share);
    const soloPerQtl = Math.round((m.soloCostInr / m.load.quantityQuintals) * 100) / 100;
    const pooledPerQtl = Math.round((pooledCostInr / m.load.quantityQuintals) * 100) / 100;
    const savingsInr = Math.max(0, m.soloCostInr - pooledCostInr);
    const savingsPct = m.soloCostInr > 0 ? Math.round((savingsInr / m.soloCostInr) * 1000) / 10 : 0;
    return {
      loadId: m.load.id,
      requesterId: m.load.requesterId,
      cropName: m.load.cropName,
      quantityQuintals: m.load.quantityQuintals,
      estimatedSoloKm: m.soloKm,
      soloCostInr: m.soloCostInr,
      soloCostPerQuintal: soloPerQtl,
      pooledCostInr,
      pooledCostPerQuintal: pooledPerQtl,
      savingsInr,
      savingsPct,
      weightDistanceShare: Math.round(share * 1000) / 1000,
    };
  });

  const totalSoloCostInr = pooledShares.reduce((s, x) => s + x.soloCostInr, 0);
  const totalSavingsInr = Math.max(0, totalSoloCostInr - totalPooledCostInr);
  const averageSavingsPct =
    totalSoloCostInr > 0 ? Math.round((totalSavingsInr / totalSoloCostInr) * 1000) / 10 : 0;
  const utilizationPct = Math.min(
    100,
    Math.round((totalQty / Math.max(1, route.totalCapacityQuintals)) * 1000) / 10
  );

  const explanation = `Pooled ${loads.length} load(s) (${totalQty} qtl total, ${utilizationPct}% truck fill) across ${pooledRouteKm} km. Shared truck cost ₹${totalPooledCostInr.toLocaleString('en-IN')} is split strictly by (weight × distance), saving ₹${totalSavingsInr.toLocaleString('en-IN')} (${averageSavingsPct}%) vs solo bookings.`;

  return {
    routeId: route.id,
    compatible: true,
    loads: pooledShares,
    totalQuantityQuintals: Math.round(totalQty * 100) / 100,
    utilizationPct,
    pooledRouteKm,
    totalPooledCostInr,
    totalSoloCostInr,
    totalSavingsInr,
    averageSavingsPct,
    explanation,
  };
}

export function findBestPoolMatches(
  routes: TransporterRouteModel[],
  loads: LoadRequestModel[]
): PoolMatchResult[] {
  const results: PoolMatchResult[] = [];

  for (const route of routes) {
    if (route.availableCapacityQuintals <= 0) continue;
    const compatibleLoads = loads.filter((l) => checkLoadCompatibility(route, l).compatible);
    if (compatibleLoads.length === 0) continue;

    // Greedy pack compatible loads up to remaining vehicle capacity
    const packed: LoadRequestModel[] = [];
    let remainingCap = route.availableCapacityQuintals;
    const sorted = [...compatibleLoads].sort((a, b) => b.quantityQuintals - a.quantityQuintals);
    for (const l of sorted) {
      if (l.quantityQuintals <= remainingCap) {
        packed.push(l);
        remainingCap -= l.quantityQuintals;
      }
    }
    if (packed.length > 0) {
      const pool = calculatePooledCostSplit(route, packed);
      if (pool.compatible) {
        results.push(pool);
      }
    }
  }

  return results.sort((a, b) => b.totalSavingsInr - a.totalSavingsInr);
}
