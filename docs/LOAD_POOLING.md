# Transporter Load Pooling & Cost-Split Explainer

Implemented in `packages/domain/src/load-pooling.ts` using zero paid routing APIs.

## 1. Compatibility Gates
A candidate load request joins a transporter route only if:
1. **Corridor Proximity**: Both pickup and drop points lie within `<= 95 km` perpendicular distance of the origin->destination segment, moving in the forward corridor direction.
2. **Time Window Overlap**: `max(routeStart, loadReadyFrom) <= min(routeEnd, loadReadyUntil)`.
3. **Capacity Fit**: Sum of pooled load weights `<= availableCapacityQuintals`.
4. **Perishability Protection**: Perishable produce (e.g., Vine Tomato, Alphonso Mango) requires a refrigerated reefer OR same-day transit `<= 12 hours`.

## 2. Distance & Weight × Distance Cost Split
- Road distance is estimated via Haversine multiplied by an Indian highway detour factor of **`1.28x`** (`estimateRoadKm`).
- Total pooled trip cost = `baseFee + ratePerKm * pooledRouteKm + stopFee * (extraPickups)`.
- Each shipper's fair share is proportional to `(weight_i * soloKm_i) / sum(weight_j * soloKm_j)`.

## Example Savings (Nashik → Vashi APMC, ~188 km road)
- **Farmer A (22 qtl Lasalgaon Onions)**: Solo dispatch costs ~₹11,062 (₹502.8/qtl).
- **Farmer B (26 qtl Pimpalgaon Tomatoes)**: Solo dispatch costs ~₹10,620 (₹408.5/qtl).
- **Pooled on one 10T Reefer**: Total shared cost ~₹12,008 -> Farmer A pays ~₹5,642 (**₹256.5/qtl**, saving **49%**) and Farmer B pays ~₹6,366 (**₹244.8/qtl**, saving **40%**), cutting combined freight by **> ₹9,600** while raising truck utilization to **48%**.
