# MandiMitra Bidding Engine Rules Explainer

Implemented as an isolated, zero-I/O pure module in `packages/domain/src/bidding.ts` and executed inside serialized PostgreSQL `SELECT ... FOR UPDATE` transactions in `apps/api/src/routes/listings.ts`.

1. **Server-Authoritative Clock**: All closing comparisons use `Date.now()` / PostgreSQL `NOW()`. Client countdowns are purely visual.
2. **Sale Modes**:
   - `open_auction`: Bids must be `>= currentHighestBid + minIncrement` (or `>= 70%` of reserve price when opening the floor).
   - `fixed_price`: Immediate buy-now at `>= reservePrice`.
   - `make_offer`: Direct negotiation offers down to `50%` of asking price, enabling farmer counter-offers.
3. **Anti-Sniping Extension**: Any valid bid placed inside `antiSnipeWindowSec` (default `120s`) before closing automatically extends `closes_at` by `antiSnipeExtensionSec` (`180s`), capped at `maxExtensions` (`5`) and recorded in `bid_audit_log`.
4. **Fraud & Collusion Controls**:
   - Farmer self-bidding is blocked (`403 SELF_BID_FORBIDDEN`).
   - Registered FPO member user IDs linked to a collective lot are blocked from bidding on their own FPO pool (`403 FPO_COLLUSION_BLOCKED`).
   - Rapid cross-account bidding from the same hashed IP within 5 minutes is blocked (`400 COLLUSION_PING_PONG_DETECTED`).
5. **Bid Retraction**: Permitted once per listing per buyer only while `> 15 minutes` remain before auction close.
6. **Partial Quantity Multi-Winner Allocation**: `allocatePartialFills()` sorts eligible bids by `pricePerUnit DESC, createdAt ASC`, allocating full or partial quintals up to `availableQty` without ever overselling.
