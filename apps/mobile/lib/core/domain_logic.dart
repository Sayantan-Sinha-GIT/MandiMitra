import 'dart:math' as math;

class PoolingSimulationResult {
  final double soloCostPerQtl;
  final double pooledCostPerQtl;
  final double savingsInr;
  final double savingsPct;
  final double utilizationPct;

  const PoolingSimulationResult({
    required this.soloCostPerQtl,
    required this.pooledCostPerQtl,
    required this.savingsInr,
    required this.savingsPct,
    required this.utilizationPct,
  });
}

class MobileDomainLogic {
  static const double detourFactor = 1.28;

  static double haversineKm(double lat1, double lng1, double lat2, double lng2) {
    const r = 6371.0;
    final dLat = (lat2 - lat1) * math.pi / 180.0;
    final dLng = (lng2 - lng1) * math.pi / 180.0;
    final a = math.sin(dLat / 2) * math.sin(dLat / 2) +
        math.cos(lat1 * math.pi / 180.0) *
            math.cos(lat2 * math.pi / 180.0) *
            math.sin(dLng / 2) *
            math.sin(dLng / 2);
    return 2 * r * math.asin(math.min(1.0, math.sqrt(a)));
  }

  static double minimumNextBid({
    required String saleMode,
    required double reservePrice,
    required double minIncrement,
    double? currentHighestBid,
  }) {
    if (saleMode == 'fixed_price') return reservePrice;
    if (saleMode == 'make_offer') return (reservePrice * 0.5).roundToDouble();
    if (currentHighestBid != null && currentHighestBid > 0) {
      return currentHighestBid + minIncrement;
    }
    return (reservePrice * 0.7).roundToDouble();
  }

  static PoolingSimulationResult simulateNashikToMumbaiPool({
    required double myLoadQtl,
    required double coLoadQtl,
    double routeKm = 188.0,
    double baseFee = 4500.0,
    double ratePerKm = 34.0,
    double stopFee = 650.0,
    double truckCap = 100.0,
  }) {
    final soloCost = baseFee + ratePerKm * routeKm;
    final pooledTripCost = baseFee + ratePerKm * (routeKm + 14.0) + stopFee;
    final totalQty = math.max(1.0, myLoadQtl + coLoadQtl);
    final myShare = myLoadQtl / totalQty;
    final myPooledCost = pooledTripCost * myShare;
    final soloPerQtl = soloCost / math.max(1.0, myLoadQtl);
    final pooledPerQtl = myPooledCost / math.max(1.0, myLoadQtl);
    final savings = math.max(0.0, soloCost - myPooledCost);
    final pct = soloCost > 0 ? (savings / soloCost) * 100.0 : 0.0;
    final util = math.min(100.0, (totalQty / truckCap) * 100.0);
    return PoolingSimulationResult(
      soloCostPerQtl: (soloPerQtl * 10).roundToDouble() / 10,
      pooledCostPerQtl: (pooledPerQtl * 10).roundToDouble() / 10,
      savingsInr: savings.roundToDouble(),
      savingsPct: (pct * 10).roundToDouble() / 10,
      utilizationPct: (util * 10).roundToDouble() / 10,
    );
  }
}
