import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CheckCircle, ClockCountdown, Flag, SealCheck, Warning } from '@phosphor-icons/react';
import { CountdownBadge } from '../components/CountdownBadge';
import { useAuth } from '../context/AuthContext';
import { apiFetch, formatInr } from '../lib/api';

export function AuctionRoomPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [liveStatus, setLiveStatus] = useState<'connecting' | 'connected'>('connecting');

  const [bidPrice, setBidPrice] = useState('');
  const [bidQty, setBidQty] = useState('');
  const [pickupTerms, setPickupTerms] = useState('Farm gate pickup within 48h');
  const [submitting, setSubmitting] = useState(false);

  const [selectedBidIds, setSelectedBidIds] = useState<string[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<'upi' | 'bank_transfer' | 'cod'>('upi');
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');

  const loadDetail = useCallback(async () => {
    if (!id) return;
    try {
      const res = await apiFetch<any>(`/api/v1/listings/${id}`);
      setData(res);
      const lst = res.listing;
      const suggested =
        lst.sale_mode === 'open_auction'
          ? lst.current_highest_bid
            ? Number(lst.current_highest_bid) + Number(lst.min_increment)
            : Number(lst.reserve_price)
          : Number(lst.reserve_price);
      setBidPrice((prev) => prev || String(suggested));
      setBidQty((prev) => prev || String(Math.min(25, Number(lst.available_qty) || 10)));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load listing');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  // Real-time SSE stream subscription
  useEffect(() => {
    if (!id) return;
    const es = new EventSource(`/api/v1/auctions/${id}/stream`);
    es.addEventListener('connected', () => setLiveStatus('connected'));
    const onRefresh = () => {
      void loadDetail();
    };
    es.addEventListener('bid_placed', onRefresh);
    es.addEventListener('auction_extended', onRefresh);
    es.addEventListener('bid_accepted', onRefresh);
    es.addEventListener('auction_closed', onRefresh);
    return () => {
      es.close();
    };
  }, [id, loadDetail]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setReportOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (loading) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-10 sm:px-6 lg:px-8">
        <div className="h-96 animate-pulse rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]" />
      </div>
    );
  }

  if (!data?.listing) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-16 text-center">
        <h1 className="font-display text-2xl font-bold text-[var(--text-primary)]">{error || 'Listing not found'}</h1>
        <Link
          to="/auctions"
          className="mt-4 inline-flex min-h-[44px] items-center rounded-[2px] bg-[var(--accent)] px-6 text-sm font-bold text-[var(--accent-ink)]"
        >
          Back to Auctions
        </Link>
      </div>
    );
  }

  const { listing, bids, auditTrail, priceIntelligence } = data;
  const isOwner = user && (user.id === listing.farmer_id || user.role === 'admin');
  const fair = priceIntelligence?.fairPriceRange;
  let fpoShares: Array<{ memberName: string; sharePct: number }> = [];
  try {
    fpoShares = JSON.parse(listing.fpo_pool_shares_json || '[]');
  } catch {
    fpoShares = [];
  }

  const handlePlaceBid = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setFeedback('');
    setSubmitting(true);
    try {
      const res = await apiFetch<any>(`/api/v1/listings/${listing.id}/bids`, {
        method: 'POST',
        body: JSON.stringify({
          pricePerUnit: Number(bidPrice),
          quantity: Number(bidQty),
          pickupTerms,
          idempotencyKey: `web-${listing.id}-${Date.now()}`,
        }),
      });
      setFeedback(res.evaluation?.message || 'Bid placed!');
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bid rejected');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAcceptSelected = async () => {
    setError('');
    setSubmitting(true);
    try {
      const res = await apiFetch<any>(`/api/v1/listings/${listing.id}/accept`, {
        method: 'POST',
        body: JSON.stringify({
          bidIds: selectedBidIds.length > 0 ? selectedBidIds : undefined,
          paymentMethod,
        }),
      });
      setFeedback(`Created ${res.deals.length} deal(s)! Opening Deal Room...`);
      await loadDetail();
      if (res.deals[0]?.id) {
        setTimeout(() => navigate(`/deals/${res.deals[0].id}`), 800);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to accept bids');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetract = async (bidId: string) => {
    setError('');
    try {
      await apiFetch(`/api/v1/listings/bids/${bidId}/retract`, { method: 'POST' });
      setFeedback('Bid retracted cleanly.');
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cannot retract bid');
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch(`/api/v1/listings/${listing.id}/report`, {
        method: 'POST',
        body: JSON.stringify({ reason: reportReason }),
      });
      setReportOpen(false);
      setReportReason('');
      setFeedback('Report submitted to moderation queue.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in to submit report');
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <Link to="/auctions" className="font-mono-num text-xs font-bold uppercase tracking-wider text-[var(--accent-bright)] hover:underline">
          Back to Produce Auctions
        </Link>
        <div className="flex items-center gap-2">
          <span className="font-mono-num inline-flex min-h-[40px] items-center gap-2 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-secondary)]">
            <span className={`h-2 w-2 ${liveStatus === 'connected' ? 'bg-[var(--positive)]' : 'bg-[var(--signal)]'}`} />
            {liveStatus === 'connected' ? 'SSE Stream Live' : 'Connecting Stream...'}
          </span>
          <button
            type="button"
            onClick={() => setReportOpen(true)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            <Flag size={14} />
            Report Lot
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Lot visual, Fair Price, Audit Trail */}
        <div className="lg:col-span-7 space-y-6">
          <div className="overflow-hidden rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-surface)]">
            {/* Status header bar docked outside photo */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-band)] px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <CountdownBadge closesAt={listing.closes_at} status={listing.status} />
                {listing.extension_count > 0 && (
                  <span className="font-mono-num inline-flex items-center gap-1 rounded-[2px] bg-[var(--signal)] px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-[var(--signal-ink)]">
                    <ClockCountdown size={13} weight="bold" />
                    Extended {listing.extension_count}x Anti-Snipe
                  </span>
                )}
              </div>
              <span className="font-mono-num text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Lot ID: {listing.id}
              </span>
            </div>

            <div className="relative aspect-[16/9] w-full overflow-hidden bg-[var(--bg-elevated)]">
              <img src={listing.photos[0]} alt={listing.crop_name} className="ken-burns-active h-full w-full object-cover" />
              <div aria-hidden="true" className="cinema-sheen pointer-events-none absolute inset-y-0 left-0 w-1/3" />
            </div>

            <div className="p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                <span>
                  {listing.pickup_village}, {listing.pickup_district}, {listing.pickup_state} (Coarse privacy zone)
                </span>
                <span className="flex items-center gap-1 font-semibold text-[var(--accent-bright)]">
                  {listing.farmer_verified_tier === 'verified' && <SealCheck size={16} weight="fill" />}
                  {listing.farmer_name} / {listing.farmer_rating}★ ({listing.farmer_deals_count} deals)
                </span>
              </div>

              <h1 className="mt-2 font-display text-3xl font-bold text-[var(--text-primary)]">
                {listing.crop_name} / {listing.variety}
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">{listing.description}</p>

              <div className="mt-5 grid grid-cols-2 border border-[var(--border-subtle)] bg-[var(--bg-elevated)] divide-y sm:grid-cols-4 sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)]">
                <div className="p-3.5">
                  <span className="font-mono-num text-xs uppercase text-[var(--text-muted)]">Available</span>
                  <p className="font-mono-num mt-1 text-base font-bold text-[var(--text-primary)]">
                    {listing.available_qty} / {listing.quantity} {listing.unit}
                  </p>
                </div>
                <div className="p-3.5">
                  <span className="font-mono-num text-xs uppercase text-[var(--text-muted)]">Reserve / Ask</span>
                  <p className="font-mono-num mt-1 text-base font-bold text-[var(--text-primary)]">
                    {formatInr(listing.reserve_price)}
                  </p>
                </div>
                <div className="p-3.5">
                  <span className="font-mono-num text-xs uppercase text-[var(--text-muted)]">Min Increment</span>
                  <p className="font-mono-num mt-1 text-base font-bold text-[var(--text-primary)]">
                    {formatInr(listing.min_increment)}
                  </p>
                </div>
                <div className="p-3.5">
                  <span className="font-mono-num text-xs uppercase text-[var(--text-muted)]">Grade</span>
                  <p className="font-mono-num mt-1 text-base font-bold text-[var(--text-primary)]">{listing.grade}</p>
                </div>
              </div>

              {fpoShares.length > 0 && (
                <div className="mt-4 border border-[var(--border-subtle)] bg-[var(--bg-band)] p-4">
                  <p className="font-mono-num text-xs font-bold uppercase tracking-wider text-[var(--accent-bright)]">
                    FPO Collective Member Shares ({listing.farmer_fpo_name || 'Pooled Farmers'})
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {fpoShares.map((s) => (
                      <span
                        key={s.memberName}
                        className="font-mono-num rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 text-xs text-[var(--text-primary)]"
                      >
                        {s.memberName}: {s.sharePct}%
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {fair && (
            <div className="rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                  Explainable Fair Price Band
                </h2>
                <span className="font-mono-num text-xs text-[var(--text-muted)]">
                  Data as of {priceIntelligence.latestDate || 'Reference'} / {priceIntelligence.sourceLabel}
                </span>
              </div>
              <div className="mt-4 grid grid-cols-3 border border-[var(--border-subtle)] bg-[var(--bg-elevated)] divide-x divide-[var(--border-subtle)] text-center">
                <div className="p-3">
                  <span className="font-mono-num text-xs uppercase text-[var(--text-muted)]">Fair Low (P25)</span>
                  <p className="font-mono-num mt-1 text-lg font-bold text-[var(--text-primary)]">{formatInr(fair.low)}</p>
                </div>
                <div className="bg-[var(--bg-band)] p-3">
                  <span className="font-mono-num text-xs uppercase text-[var(--accent-bright)]">Fair Midpoint</span>
                  <p className="font-mono-num mt-1 text-lg font-bold text-[var(--accent-bright)]">{formatInr(fair.mid)}</p>
                </div>
                <div className="p-3">
                  <span className="font-mono-num text-xs uppercase text-[var(--text-muted)]">Fair High (P75)</span>
                  <p className="font-mono-num mt-1 text-lg font-bold text-[var(--text-primary)]">{formatInr(fair.high)}</p>
                </div>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-[var(--text-muted)]">{fair.methodology}</p>
            </div>
          )}

          <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
              Immutable Bid &amp; Clock Audit Trail
            </h2>
            <div className="mt-3 border-y border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]">
              {auditTrail.slice(0, 8).map((ev: any) => (
                <div key={ev.id} className="flex items-center justify-between px-3 py-2.5 text-xs">
                  <span className="font-mono-num font-semibold text-[var(--text-primary)]">{ev.event_type}</span>
                  <span className="font-mono-num text-[var(--text-muted)]">
                    {new Date(ev.created_at).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Bidding Action Panel + Bid Ladder */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6">
            <div className="flex items-start justify-between border-b border-[var(--border-subtle)] pb-4">
              <div>
                <span className="font-mono-num text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {listing.current_highest_bid ? 'Current Leading Bid' : 'Starting / Reserve Price'}
                </span>
                <p className="font-mono-num mt-1 text-3xl font-bold text-[var(--accent-bright)]">
                  {formatInr(listing.current_highest_bid ?? listing.reserve_price)}
                  <span className="text-sm font-normal text-[var(--text-muted)]">/{listing.unit}</span>
                </p>
              </div>
              <span className="font-mono-num rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs font-semibold uppercase text-[var(--text-primary)]">
                {listing.sale_mode.replace('_', ' ')}
              </span>
            </div>

            {feedback && (
              <div className="mt-4 flex items-center gap-2 rounded-[2px] border border-[var(--border-accent)] bg-[var(--bg-elevated)] p-3 text-sm text-[var(--accent-bright)]">
                <CheckCircle size={18} weight="fill" />
                <span>{feedback}</span>
              </div>
            )}
            {error && (
              <div className="mt-4 flex items-center gap-2 rounded-[2px] border border-[var(--danger)]/50 bg-[var(--danger)]/10 p-3 text-sm text-[var(--danger)]">
                <Warning size={18} weight="fill" />
                <span>{error}</span>
              </div>
            )}

            {!user ? (
              <div className="mt-5 space-y-3 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
                <p className="text-sm font-semibold text-[var(--text-primary)]">Sign in as a Buyer or Farmer to place or accept bids</p>
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    to="/auth?role=buyer"
                    className="inline-flex min-h-[44px] items-center justify-center rounded-[2px] bg-[var(--accent)] px-4 text-sm font-bold text-[var(--accent-ink)]"
                  >
                    Sign In to Bid
                  </Link>
                  <Link
                    to="/auth?role=farmer"
                    className="inline-flex min-h-[44px] items-center justify-center rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--text-primary)]"
                  >
                    Farmer Sign In
                  </Link>
                </div>
              </div>
            ) : isOwner ? (
              <div className="mt-5 space-y-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  Farmer / Admin Bid Acceptance ({selectedBidIds.length ? `${selectedBidIds.length} selected` : 'Auto-best allocation'})
                </p>
                <div>
                  <label htmlFor="deal-pay-method" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Agreed Off-Platform Payment Method
                  </label>
                  <select
                    id="deal-pay-method"
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as any)}
                    className="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
                  >
                    <option value="upi">UPI Direct</option>
                    <option value="bank_transfer">Bank Transfer (NEFT/IMPS)</option>
                    <option value="cod">Cash on Delivery</option>
                  </select>
                </div>
                <button
                  type="button"
                  disabled={submitting || listing.status !== 'live'}
                  onClick={() => void handleAcceptSelected()}
                  className="min-h-[46px] w-full rounded-[2px] bg-[var(--accent)] px-5 text-sm font-bold text-[var(--accent-ink)] disabled:opacity-50"
                >
                  {submitting ? 'Creating Deal...' : 'Accept Bid(s) & Create Deal'}
                </button>
              </div>
            ) : user.role === 'buyer' ? (
              <form onSubmit={handlePlaceBid} className="mt-5 space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="bid-price" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Bid Rate (₹/{listing.unit})
                    </label>
                    <input
                      id="bid-price"
                      type="number"
                      required
                      min={1}
                      value={bidPrice}
                      onChange={(e) => setBidPrice(e.target.value)}
                      className="font-mono-num mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
                    />
                  </div>
                  <div>
                    <label htmlFor="bid-qty" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Quantity ({listing.unit})
                    </label>
                    <input
                      id="bid-qty"
                      type="number"
                      required
                      min={1}
                      max={listing.available_qty}
                      value={bidQty}
                      onChange={(e) => setBidQty(e.target.value)}
                      className="font-mono-num mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="bid-terms" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Pickup Terms
                  </label>
                  <input
                    id="bid-terms"
                    type="text"
                    required
                    value={pickupTerms}
                    onChange={(e) => setPickupTerms(e.target.value)}
                    className="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
                  />
                </div>
                <p className="text-xs text-[var(--text-muted)]">
                  Anti-sniping: bids in the final {listing.anti_snipe_window_sec}s extend closing by {listing.anti_snipe_extension_sec}s.
                </p>
                <button
                  type="submit"
                  disabled={submitting || listing.status !== 'live'}
                  className="min-h-[46px] w-full rounded-[2px] bg-[var(--accent)] px-6 text-sm font-bold text-[var(--accent-ink)] disabled:opacity-50"
                >
                  {submitting
                    ? 'Submitting Bid...'
                    : listing.sale_mode === 'fixed_price'
                      ? 'Buy Now at Fixed Price'
                      : listing.sale_mode === 'make_offer'
                        ? 'Submit Offer'
                        : 'Place Competitive Bid'}
                </button>
              </form>
            ) : (
              <p className="mt-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs text-[var(--text-muted)]">
                Signed in as {user.role}. Switch to a Buyer or Farmer account to place or accept bids.
              </p>
            )}
          </div>

          <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
              Live Bid Ladder ({bids.length})
            </h2>
            <div className="mt-3 border-y border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]">
              {bids.length === 0 ? (
                <p className="py-4 text-sm text-[var(--text-muted)]">No bids placed yet. Open the floor!</p>
              ) : (
                bids.map((b: any) => {
                  const isMine = user && b.buyer_id === user.id;
                  const checked = selectedBidIds.includes(b.id);
                  return (
                    <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                      <div className="flex items-center gap-3">
                        {isOwner && (b.status === 'active' || b.status === 'outbid') && (
                          <input
                            type="checkbox"
                            aria-label={`Select bid ${b.id}`}
                            checked={checked}
                            onChange={() =>
                              setSelectedBidIds((prev) =>
                                prev.includes(b.id) ? prev.filter((x) => x !== b.id) : [...prev, b.id]
                              )
                            }
                            className="h-5 w-5 accent-[var(--accent)]"
                          />
                        )}
                        <div>
                          <p className="text-sm font-semibold text-[var(--text-primary)]">
                            {b.buyer_name} {isMine && '(You)'}
                          </p>
                          <p className="text-xs text-[var(--text-muted)]">
                            {b.quantity} {listing.unit} / {b.pickup_terms}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="font-mono-num text-base font-bold text-[var(--accent-bright)]">
                          {formatInr(b.price_per_unit)}/{listing.unit}
                        </p>
                        <div className="flex items-center justify-end gap-2">
                          <span className="font-mono-num text-xs uppercase text-[var(--text-muted)]">{b.status}</span>
                          {isMine && (b.status === 'active' || b.status === 'outbid') && (
                            <button
                              type="button"
                              onClick={() => void handleRetract(b.id)}
                              className="text-xs font-semibold text-[var(--danger)] hover:underline"
                            >
                              Retract
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>

      {reportOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="report-dialog-title"
          onClick={() => setReportOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 shadow-2xl"
          >
            <h2 id="report-dialog-title" className="font-display text-xl font-bold text-[var(--text-primary)]">
              Report Listing Concern
            </h2>
            <form onSubmit={handleSubmitReport} className="mt-4 space-y-4">
              <div>
                <label htmlFor="report-reason" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Reason for moderation review
                </label>
                <textarea
                  id="report-reason"
                  required
                  minLength={5}
                  rows={3}
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  className="mt-1.5 w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReportOpen(false)}
                  className="min-h-[44px] rounded-[2px] border border-[var(--border-subtle)] px-5 text-sm font-semibold text-[var(--text-primary)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] rounded-[2px] bg-[var(--accent)] px-5 text-sm font-bold text-[var(--accent-ink)]"
                >
                  Submit Report
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
