export type UserRole = 'farmer' | 'buyer' | 'transporter' | 'admin';

export type VerificationTier = 'basic' | 'verified';

export type SaleMode = 'open_auction' | 'fixed_price' | 'make_offer';

export type ListingStatus = 'draft' | 'live' | 'bidding_closed' | 'sold' | 'expired' | 'cancelled';

export type BidStatus = 'active' | 'outbid' | 'accepted' | 'partially_accepted' | 'rejected' | 'retracted' | 'countered';

export type PaymentMethod = 'upi' | 'bank_transfer' | 'cod';

export type BookingStatus = 'requested' | 'quoted' | 'accepted' | 'picked_up' | 'in_transit' | 'delivered' | 'cancelled';

export interface GeoPoint {
  lat: number;
  lng: number;
  label?: string;
}

export interface AuctionSnapshot {
  listingId: string;
  farmerId: string;
  saleMode: SaleMode;
  status: ListingStatus;
  quantity: number;
  availableQty: number;
  unit: string;
  reservePrice: number;
  minIncrement: number;
  currentHighestBid: number | null;
  highestBidderId: string | null;
  closesAtMs: number;
  antiSnipeWindowSec: number;
  antiSnipeExtensionSec: number;
  extensionCount: number;
  maxExtensions: number;
  fpoMemberUserIds?: string[];
  recentBidBuyerIps?: Array<{ buyerId: string; ipHash: string; timestampMs: number }>;
}

export interface BidPlacementInput {
  bidId: string;
  buyerId: string;
  pricePerUnit: number;
  quantity: number;
  pickupTerms: string;
  ipHash?: string;
}

export interface BidEvaluationResult {
  accepted: boolean;
  reasonCode?:
    | 'LISTING_NOT_LIVE'
    | 'AUCTION_CLOSED'
    | 'SELF_BID_FORBIDDEN'
    | 'FPO_COLLUSION_BLOCKED'
    | 'INVALID_QUANTITY'
    | 'EXCEEDS_AVAILABLE_QTY'
    | 'BELOW_MIN_INCREMENT'
    | 'COLLUSION_PING_PONG_DETECTED';
  message: string;
  reserveMet: boolean;
  extended: boolean;
  newClosesAtMs: number;
  newExtensionCount: number;
  newHighestBid: number;
}

export interface BidRecordForAllocation {
  id: string;
  buyerId: string;
  pricePerUnit: number;
  quantity: number;
  createdAtMs: number;
  status: BidStatus;
}

export interface PartialAllocation {
  bidId: string;
  buyerId: string;
  requestedQty: number;
  allocatedQty: number;
  pricePerUnit: number;
  totalAmount: number;
  isPartial: boolean;
}

export interface AllocationPlan {
  allocations: PartialAllocation[];
  totalAllocatedQty: number;
  remainingQty: number;
  weightedAvgPrice: number;
  totalValue: number;
}

export interface TransporterRouteModel {
  id: string;
  transporterId: string;
  origin: GeoPoint;
  destination: GeoPoint;
  departureWindowStartMs: number;
  departureWindowEndMs: number;
  totalCapacityQuintals: number;
  availableCapacityQuintals: number;
  vehicleType: string;
  refrigerated: boolean;
  baseFeeInr: number;
  ratePerKmInr: number;
  stopFeeInr: number;
}

export interface LoadRequestModel {
  id: string;
  requesterId: string;
  cropName: string;
  perishable: boolean;
  quantityQuintals: number;
  pickup: GeoPoint;
  drop: GeoPoint;
  readyFromMs: number;
  readyUntilMs: number;
}

export interface PooledLoadShare {
  loadId: string;
  requesterId: string;
  cropName: string;
  quantityQuintals: number;
  estimatedSoloKm: number;
  soloCostInr: number;
  soloCostPerQuintal: number;
  pooledCostInr: number;
  pooledCostPerQuintal: number;
  savingsInr: number;
  savingsPct: number;
  weightDistanceShare: number;
}

export interface PoolMatchResult {
  routeId: string;
  compatible: boolean;
  rejectionReason?: string;
  loads: PooledLoadShare[];
  totalQuantityQuintals: number;
  utilizationPct: number;
  pooledRouteKm: number;
  totalPooledCostInr: number;
  totalSoloCostInr: number;
  totalSavingsInr: number;
  averageSavingsPct: number;
  explanation: string;
}

export interface MandiPricePoint {
  date: string; // YYYY-MM-DD
  minPrice: number;
  modalPrice: number;
  maxPrice: number;
  source: string;
}

export interface PlatformDealPricePoint {
  date: string;
  pricePerUnit: number;
  quantity: number;
}

export interface PriceIntelligenceSummary {
  sampleCount: number;
  dealCount: number;
  latestDate: string | null;
  dataAsOfIso: string | null;
  ageHours: number | null;
  isStale: boolean;
  sourceLabel: string;
  latestModalPrice: number;
  sma7: number;
  sma30: number;
  percentiles: {
    p25: number;
    p50: number;
    p75: number;
    p90: number;
  };
  currentSpread: {
    min: number;
    max: number;
    spreadPct: number;
  };
  fairPriceRange: {
    low: number;
    mid: number;
    high: number;
    methodology: string;
  };
  seasonalAverages: Array<{ month: string; avgModal: number; samples: number }>;
  trendDirection: 'rising' | 'falling' | 'steady';
  change7dPct: number;
}

export interface DealInvoiceInput {
  invoiceNumber: string;
  dealId: string;
  createdAtIso: string;
  cropName: string;
  variety: string;
  grade: string;
  quantity: number;
  unit: string;
  pricePerUnit: number;
  totalAmount: number;
  commissionBps?: number;
  commissionInr?: number;
  paymentProtectionMode?: string;
  paymentMethod: PaymentMethod;
  pickupWindow: string;
  farmerName: string;
  farmerLocation: string;
  buyerName: string;
  buyerLocation: string;
  farmerConfirmed: boolean;
  buyerConfirmed: boolean;
  paymentFarmerConfirmed: boolean;
  paymentBuyerConfirmed: boolean;
}
