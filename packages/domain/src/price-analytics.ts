import type { MandiPricePoint, PlatformDealPricePoint, PriceIntelligenceSummary } from './types.js';

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0] ?? 0;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  const weight = idx - lo;
  const loVal = sorted[lo] ?? 0;
  const hiVal = sorted[hi] ?? loVal;
  return Math.round(loVal + (hiVal - loVal) * weight);
}

function simpleMovingAverage(values: number[], windowSize: number): number {
  if (values.length === 0) return 0;
  const slice = values.slice(-windowSize);
  const sum = slice.reduce((acc, v) => acc + v, 0);
  return Math.round(sum / slice.length);
}

export function computePriceIntelligence(
  mandiRecords: MandiPricePoint[],
  dealRecords: PlatformDealPricePoint[],
  nowMs: number,
  sourceLabel = 'Agmarknet / data.gov.in Reference'
): PriceIntelligenceSummary {
  const sorted = [...mandiRecords].sort((a, b) => a.date.localeCompare(b.date));
  const modals = sorted.map((r) => r.modalPrice);
  const latest = sorted[sorted.length - 1] ?? null;

  const latestDate = latest ? latest.date : null;
  const dataAsOfMs = latestDate ? Date.parse(`${latestDate}T12:00:00.000Z`) : null;
  const ageHours = dataAsOfMs !== null ? Math.max(0, Math.round(((nowMs - dataAsOfMs) / 3600000) * 10) / 10) : null;
  const isStale = ageHours === null ? true : ageHours > 48;

  const sma7 = simpleMovingAverage(modals, 7);
  const sma30 = simpleMovingAverage(modals, 30);

  const recent30 = modals.slice(-30);
  const sortedRecent = [...recent30].sort((a, b) => a - b);
  const p25 = percentile(sortedRecent, 0.25);
  const p50 = percentile(sortedRecent, 0.5);
  const p75 = percentile(sortedRecent, 0.75);
  const p90 = percentile(sortedRecent, 0.9);

  // Combine platform verified deal prices (35% weight when available) with public mandi P25-P75
  const recentDeals = dealRecords.slice(-15);
  const totalDealQty = recentDeals.reduce((s, d) => s + Math.max(1, d.quantity), 0);
  const weightedDealAvg =
    recentDeals.length > 0
      ? Math.round(
          recentDeals.reduce((s, d) => s + d.pricePerUnit * Math.max(1, d.quantity), 0) /
            Math.max(1, totalDealQty)
        )
      : p50;

  const hasDeals = recentDeals.length > 0 && sortedRecent.length > 0;
  const fairMid = hasDeals ? Math.round(p50 * 0.65 + weightedDealAvg * 0.35) : p50 || weightedDealAvg;
  const spreadRadius = Math.max(80, Math.round((p75 - p25) / 2) || Math.round(fairMid * 0.08));
  const fairLow = Math.max(100, fairMid - spreadRadius);
  const fairHigh = fairMid + spreadRadius;

  const currentSpreadMin = latest ? latest.minPrice : fairLow;
  const currentSpreadMax = latest ? latest.maxPrice : fairHigh;
  const spreadPct =
    currentSpreadMin > 0
      ? Math.round(((currentSpreadMax - currentSpreadMin) / currentSpreadMin) * 1000) / 10
      : 0;

  // Seasonal monthly breakdown
  const byMonth = new Map<string, { sum: number; count: number }>();
  for (const r of sorted) {
    const month = r.date.slice(0, 7);
    const cur = byMonth.get(month) ?? { sum: 0, count: 0 };
    cur.sum += r.modalPrice;
    cur.count += 1;
    byMonth.set(month, cur);
  }
  const seasonalAverages = Array.from(byMonth.entries()).map(([month, v]) => ({
    month,
    avgModal: Math.round(v.sum / v.count),
    samples: v.count,
  }));

  const prev7Avg =
    modals.length > 14
      ? simpleMovingAverage(modals.slice(0, -7), 7)
      : modals.length > 0
        ? modals[0] ?? sma7
        : 0;
  const change7dPct = prev7Avg > 0 ? Math.round(((sma7 - prev7Avg) / prev7Avg) * 1000) / 10 : 0;
  const trendDirection: 'rising' | 'falling' | 'steady' =
    change7dPct > 2 ? 'rising' : change7dPct < -2 ? 'falling' : 'steady';

  const methodology = hasDeals
    ? `Calculated from the 30-day APMC modal interquartile band (P25 ₹${p25}–P75 ₹${p75}, 65% weight) blended with ${recentDeals.length} recent verified MandiMitra deals (weighted avg ₹${weightedDealAvg}, 35% weight). No predictive AI is claimed.`
    : `Calculated from the 30-day APMC modal interquartile range (P25 ₹${p25} to P75 ₹${p75}) using simple moving averages. No predictive AI is claimed.`;

  return {
    sampleCount: sorted.length,
    dealCount: dealRecords.length,
    latestDate,
    dataAsOfIso: latestDate ? `${latestDate}T12:00:00.000Z` : null,
    ageHours,
    isStale,
    sourceLabel,
    latestModalPrice: latest ? latest.modalPrice : weightedDealAvg,
    sma7,
    sma30,
    percentiles: { p25, p50, p75, p90 },
    currentSpread: {
      min: currentSpreadMin,
      max: currentSpreadMax,
      spreadPct,
    },
    fairPriceRange: {
      low: fairLow,
      mid: fairMid,
      high: fairHigh,
      methodology,
    },
    seasonalAverages,
    trendDirection,
    change7dPct,
  };
}

export interface PriceAlertRule {
  id: string;
  userId: string;
  cropId: string;
  marketId: string;
  direction: 'above' | 'below';
  thresholdPrice: number;
}

export function evaluatePriceAlerts(
  alerts: PriceAlertRule[],
  latestPricesByKey: Map<string, number>
): Array<{ alert: PriceAlertRule; observedPrice: number }> {
  const triggered: Array<{ alert: PriceAlertRule; observedPrice: number }> = [];
  for (const alert of alerts) {
    const key = `${alert.cropId}:${alert.marketId}`;
    const observed = latestPricesByKey.get(key) ?? latestPricesByKey.get(`${alert.cropId}:*`);
    if (observed === undefined) continue;
    if (
      (alert.direction === 'above' && observed >= alert.thresholdPrice) ||
      (alert.direction === 'below' && observed <= alert.thresholdPrice)
    ) {
      triggered.push({ alert, observedPrice: observed });
    }
  }
  return triggered;
}
