import type {
  AllocationPlan,
  AuctionSnapshot,
  BidEvaluationResult,
  BidPlacementInput,
  BidRecordForAllocation,
  PartialAllocation,
} from './types.js';

export function validateAndEvaluateBid(
  auction: AuctionSnapshot,
  input: BidPlacementInput,
  serverNowMs: number
): BidEvaluationResult {
  if (auction.status !== 'live') {
    return {
      accepted: false,
      reasonCode: 'LISTING_NOT_LIVE',
      message: `Listing is currently ${auction.status} and cannot accept bids.`,
      reserveMet: false,
      extended: false,
      newClosesAtMs: auction.closesAtMs,
      newExtensionCount: auction.extensionCount,
      newHighestBid: auction.currentHighestBid ?? 0,
    };
  }

  if (auction.saleMode === 'open_auction' && serverNowMs >= auction.closesAtMs) {
    return {
      accepted: false,
      reasonCode: 'AUCTION_CLOSED',
      message: 'This auction has already closed according to the server clock.',
      reserveMet: false,
      extended: false,
      newClosesAtMs: auction.closesAtMs,
      newExtensionCount: auction.extensionCount,
      newHighestBid: auction.currentHighestBid ?? 0,
    };
  }

  if (input.buyerId === auction.farmerId) {
    return {
      accepted: false,
      reasonCode: 'SELF_BID_FORBIDDEN',
      message: 'Farmers cannot place bids on their own produce listings.',
      reserveMet: false,
      extended: false,
      newClosesAtMs: auction.closesAtMs,
      newExtensionCount: auction.extensionCount,
      newHighestBid: auction.currentHighestBid ?? 0,
    };
  }

  if (auction.fpoMemberUserIds?.includes(input.buyerId)) {
    return {
      accepted: false,
      reasonCode: 'FPO_COLLUSION_BLOCKED',
      message: 'Members of the listing FPO pool cannot bid on their own collective lot.',
      reserveMet: false,
      extended: false,
      newClosesAtMs: auction.closesAtMs,
      newExtensionCount: auction.extensionCount,
      newHighestBid: auction.currentHighestBid ?? 0,
    };
  }

  if (!Number.isFinite(input.quantity) || input.quantity <= 0) {
    return {
      accepted: false,
      reasonCode: 'INVALID_QUANTITY',
      message: 'Bid quantity must be greater than zero.',
      reserveMet: false,
      extended: false,
      newClosesAtMs: auction.closesAtMs,
      newExtensionCount: auction.extensionCount,
      newHighestBid: auction.currentHighestBid ?? 0,
    };
  }

  if (input.quantity > auction.availableQty) {
    return {
      accepted: false,
      reasonCode: 'EXCEEDS_AVAILABLE_QTY',
      message: `Requested quantity (${input.quantity} ${auction.unit}) exceeds available stock (${auction.availableQty} ${auction.unit}).`,
      reserveMet: false,
      extended: false,
      newClosesAtMs: auction.closesAtMs,
      newExtensionCount: auction.extensionCount,
      newHighestBid: auction.currentHighestBid ?? 0,
    };
  }

  if (input.ipHash && auction.recentBidBuyerIps) {
    const windowStart = serverNowMs - 5 * 60 * 1000;
    const otherSameIpRecent = auction.recentBidBuyerIps.filter(
      (r) => r.ipHash === input.ipHash && r.buyerId !== input.buyerId && r.timestampMs >= windowStart
    );
    if (otherSameIpRecent.length >= 2) {
      return {
        accepted: false,
        reasonCode: 'COLLUSION_PING_PONG_DETECTED',
        message: 'Suspicious rapid cross-account bidding from the same network was flagged and blocked.',
        reserveMet: false,
        extended: false,
        newClosesAtMs: auction.closesAtMs,
        newExtensionCount: auction.extensionCount,
        newHighestBid: auction.currentHighestBid ?? 0,
      };
    }
  }

  // Price validation per sale mode
  if (auction.saleMode === 'open_auction') {
    const minAllowed =
      auction.currentHighestBid !== null && auction.currentHighestBid > 0
        ? auction.currentHighestBid + auction.minIncrement
        : Math.max(1, Math.round(auction.reservePrice * 0.7));

    if (input.pricePerUnit < minAllowed) {
      return {
        accepted: false,
        reasonCode: 'BELOW_MIN_INCREMENT',
        message:
          auction.currentHighestBid !== null
            ? `Bid must be at least ₹${minAllowed} (current high ₹${auction.currentHighestBid} + ₹${auction.minIncrement} min increment).`
            : `Opening bid must be at least ₹${minAllowed} per ${auction.unit}.`,
        reserveMet: false,
        extended: false,
        newClosesAtMs: auction.closesAtMs,
        newExtensionCount: auction.extensionCount,
        newHighestBid: auction.currentHighestBid ?? 0,
      };
    }
  } else if (auction.saleMode === 'fixed_price') {
    if (input.pricePerUnit < auction.reservePrice) {
      return {
        accepted: false,
        reasonCode: 'BELOW_MIN_INCREMENT',
        message: `Fixed-price purchase requires at least the listed price of ₹${auction.reservePrice}/${auction.unit}.`,
        reserveMet: false,
        extended: false,
        newClosesAtMs: auction.closesAtMs,
        newExtensionCount: auction.extensionCount,
        newHighestBid: auction.currentHighestBid ?? 0,
      };
    }
  } else {
    // make_offer allows offers >= 50% of reserve price
    const floorOffer = Math.max(1, Math.round(auction.reservePrice * 0.5));
    if (input.pricePerUnit < floorOffer) {
      return {
        accepted: false,
        reasonCode: 'BELOW_MIN_INCREMENT',
        message: `Offer must be at least ₹${floorOffer}/${auction.unit} (50% of asking price).`,
        reserveMet: false,
        extended: false,
        newClosesAtMs: auction.closesAtMs,
        newExtensionCount: auction.extensionCount,
        newHighestBid: auction.currentHighestBid ?? 0,
      };
    }
  }

  // Anti-sniping check
  let extended = false;
  let newClosesAtMs = auction.closesAtMs;
  let newExtensionCount = auction.extensionCount;
  if (auction.saleMode === 'open_auction') {
    const remainingMs = auction.closesAtMs - serverNowMs;
    if (
      remainingMs <= auction.antiSnipeWindowSec * 1000 &&
      auction.extensionCount < auction.maxExtensions
    ) {
      extended = true;
      newClosesAtMs = auction.closesAtMs + auction.antiSnipeExtensionSec * 1000;
      newExtensionCount = auction.extensionCount + 1;
    }
  }

  const newHighestBid = Math.max(auction.currentHighestBid ?? 0, input.pricePerUnit);
  const reserveMet = input.pricePerUnit >= auction.reservePrice;

  return {
    accepted: true,
    message: extended
      ? `Bid accepted! Anti-sniping extended closing time by ${auction.antiSnipeExtensionSec}s.`
      : 'Bid accepted and recorded.',
    reserveMet,
    extended,
    newClosesAtMs,
    newExtensionCount,
    newHighestBid,
  };
}

export function canRetractBid(
  bidStatus: string,
  closesAtMs: number,
  serverNowMs: number,
  userRetractionsOnListing: number
): { allowed: boolean; reason?: string } {
  if (bidStatus !== 'active' && bidStatus !== 'outbid') {
    return { allowed: false, reason: `Cannot retract a bid with status "${bidStatus}".` };
  }
  if (userRetractionsOnListing >= 1) {
    return { allowed: false, reason: 'Maximum 1 bid retraction per listing is permitted.' };
  }
  const minBeforeCloseMs = 15 * 60 * 1000;
  if (closesAtMs - serverNowMs < minBeforeCloseMs) {
    return { allowed: false, reason: 'Bids cannot be retracted within 15 minutes of auction close.' };
  }
  return { allowed: true };
}

export function allocatePartialFills(
  bids: BidRecordForAllocation[],
  availableQty: number,
  reservePrice: number,
  selectedBidIds?: string[]
): AllocationPlan {
  const eligible = bids
    .filter((b) => {
      if (b.status !== 'active' && b.status !== 'outbid' && b.status !== 'countered') return false;
      if (selectedBidIds && selectedBidIds.length > 0 && !selectedBidIds.includes(b.id)) return false;
      return b.pricePerUnit >= reservePrice || (selectedBidIds && selectedBidIds.includes(b.id));
    })
    .sort((a, b) => {
      if (b.pricePerUnit !== a.pricePerUnit) return b.pricePerUnit - a.pricePerUnit;
      return a.createdAtMs - b.createdAtMs;
    });

  let remaining = Math.max(0, availableQty);
  const allocations: PartialAllocation[] = [];
  let totalValue = 0;
  let totalAllocatedQty = 0;

  for (const bid of eligible) {
    if (remaining <= 0) break;
    const allocatedQty = Math.min(remaining, bid.quantity);
    if (allocatedQty <= 0) continue;
    const totalAmount = Math.round(allocatedQty * bid.pricePerUnit * 100) / 100;
    allocations.push({
      bidId: bid.id,
      buyerId: bid.buyerId,
      requestedQty: bid.quantity,
      allocatedQty,
      pricePerUnit: bid.pricePerUnit,
      totalAmount,
      isPartial: allocatedQty < bid.quantity,
    });
    remaining = Math.round((remaining - allocatedQty) * 100) / 100;
    totalAllocatedQty = Math.round((totalAllocatedQty + allocatedQty) * 100) / 100;
    totalValue = Math.round((totalValue + totalAmount) * 100) / 100;
  }

  return {
    allocations,
    totalAllocatedQty,
    remainingQty: remaining,
    weightedAvgPrice: totalAllocatedQty > 0 ? Math.round((totalValue / totalAllocatedQty) * 100) / 100 : 0,
    totalValue,
  };
}
