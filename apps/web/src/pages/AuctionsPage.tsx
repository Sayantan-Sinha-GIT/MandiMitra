import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MagnifyingGlass, SealCheck, SlidersHorizontal } from '@phosphor-icons/react';
import { CountdownBadge } from '../components/CountdownBadge';
import { apiFetch, formatInr } from '../lib/api';

export function AuctionsPage() {
  const [listings, setListings] = useState<any[]>([]);
  const [crops, setCrops] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [cropId, setCropId] = useState('');
  const [saleMode, setSaleMode] = useState('');
  const [status, setStatus] = useState('live');
  const [sort, setSort] = useState('closing_soon');

  useEffect(() => {
    apiFetch<{ crops: any[] }>('/api/v1/catalog/crops').then((d) => setCrops(d.crops)).catch(() => {});
  }, []);

  const fetchListings = () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (cropId) params.set('cropId', cropId);
    if (saleMode) params.set('saleMode', saleMode);
    if (status) params.set('status', status);
    if (sort) params.set('sort', sort);
    apiFetch<{ listings: any[] }>(`/api/v1/listings?${params.toString()}`)
      .then((d) => setListings(d.listings))
      .catch(() => setListings([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchListings();
  }, [cropId, saleMode, status, sort]);

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 border-b border-[var(--border-strong)] pb-5 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold text-[var(--text-primary)] lg:text-4xl">
            Produce Marketplace &amp; Live Auctions
          </h1>
          <p className="mt-1.5 text-sm text-[var(--text-muted)]">
            Browse open auctions, fixed-price lots, and direct-offer produce across verified Indian districts.
          </p>
        </div>
        <Link
          to="/farmer"
          className="inline-flex min-h-[44px] items-center justify-center rounded-[2px] bg-[var(--accent)] px-5 text-sm font-bold text-[var(--accent-ink)] hover:opacity-90"
        >
          List Harvest Produce
        </Link>
      </div>

      {/* Filters */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          fetchListings();
        }}
        className="mt-6 grid grid-cols-1 gap-3 rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 md:grid-cols-12"
      >
        <div className="md:col-span-4">
          <label htmlFor="search-q" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Search crop, variety, or district
          </label>
          <div className="mt-1.5 flex items-center gap-2 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3">
            <MagnifyingGlass size={16} className="text-[var(--text-muted)]" />
            <input
              id="search-q"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="e.g. Nashik, Onion, Alphonso..."
              className="min-h-[42px] w-full bg-transparent text-sm text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
            />
          </div>
        </div>

        <div className="md:col-span-2">
          <label htmlFor="filter-crop" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Crop
          </label>
          <select
            id="filter-crop"
            value={cropId}
            onChange={(e) => setCropId(e.target.value)}
            className="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
          >
            <option value="">All crops</option>
            {crops.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <label htmlFor="filter-mode" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Sale Mode
          </label>
          <select
            id="filter-mode"
            value={saleMode}
            onChange={(e) => setSaleMode(e.target.value)}
            className="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
          >
            <option value="">All modes</option>
            <option value="open_auction">Open Auction</option>
            <option value="fixed_price">Fixed Price</option>
            <option value="make_offer">Make an Offer</option>
          </select>
        </div>

        <div className="md:col-span-2">
          <label htmlFor="filter-status" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Status
          </label>
          <select
            id="filter-status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
          >
            <option value="live">Live Only</option>
            <option value="">Live &amp; Sold</option>
            <option value="sold">Sold</option>
            <option value="bidding_closed">Closed</option>
          </select>
        </div>

        <div className="md:col-span-2 flex items-end gap-2">
          <div className="flex-1">
            <label htmlFor="filter-sort" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Sort
            </label>
            <select
              id="filter-sort"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 text-sm text-[var(--text-primary)]"
            >
              <option value="closing_soon">Closing Soon</option>
              <option value="highest_price">Highest Price</option>
              <option value="most_bids">Most Bids</option>
              <option value="newest">Newest</option>
            </select>
          </div>
          <button
            type="submit"
            aria-label="Apply search filters"
            className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-[2px] bg-[var(--accent)] text-[var(--accent-ink)]"
          >
            <SlidersHorizontal size={18} weight="bold" />
          </button>
        </div>
      </form>

      {/* Results */}
      {loading ? (
        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-80 animate-pulse rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]" />
          ))}
        </div>
      ) : listings.length === 0 ? (
        <div className="mt-8 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center">
          <p className="font-display text-xl font-bold text-[var(--text-primary)]">No produce lots match these filters</p>
          <p className="mt-1 text-sm text-[var(--text-muted)]">Reset filters to see all live regional harvests.</p>
          <button
            type="button"
            onClick={() => {
              setQ('');
              setCropId('');
              setSaleMode('');
              setStatus('live');
            }}
            className="mt-4 min-h-[44px] rounded-[2px] bg-[var(--accent)] px-6 text-sm font-bold text-[var(--accent-ink)]"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {listings.map((item) => (
            <Link
              key={item.id}
              to={`/auctions/${item.id}`}
              className="group flex flex-col overflow-hidden rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-colors hover:border-[var(--accent)]"
            >
              <div className="relative aspect-[16/10] w-full overflow-hidden bg-[var(--bg-elevated)]">
                <img
                  src={item.photos[0] || '/images/crop-onions.jpg'}
                  alt={item.crop_name}
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <div aria-hidden="true" className="cinema-sheen pointer-events-none absolute inset-y-0 left-0 w-1/3" />
              </div>

              <div className="flex items-center justify-between gap-2 border-y border-[var(--border-subtle)] bg-[var(--bg-band)] px-4 py-2.5">
                <CountdownBadge closesAt={item.closes_at} status={item.status} />
                <span className="font-mono-num text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  {item.sale_mode === 'open_auction'
                    ? 'Open Auction'
                    : item.sale_mode === 'fixed_price'
                      ? 'Fixed Price'
                      : 'Make Offer'}
                </span>
              </div>

              <div className="flex flex-1 flex-col justify-between p-5">
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                    <span>{item.pickup_village}, {item.pickup_district}</span>
                    <span className="flex items-center gap-1 font-medium text-[var(--accent-bright)]">
                      {item.farmer_verified_tier === 'verified' && <SealCheck size={14} weight="fill" />}
                      {item.farmer_name}
                    </span>
                  </div>
                  <h2 className="mt-1.5 font-display text-xl font-bold text-[var(--text-primary)]">
                    {item.crop_name} / {item.variety}
                  </h2>
                  <p className="mt-1 text-sm text-[var(--text-muted)]">
                    Grade {item.grade} / {item.available_qty} of {item.quantity} {item.unit} remaining
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[var(--border-subtle)] pt-3.5">
                  <div>
                    <span className="font-mono-num block text-xs uppercase tracking-wider text-[var(--text-muted)]">
                      {item.current_highest_bid ? 'Highest Bid' : 'Reserve / Price'}
                    </span>
                    <span className="font-mono-num text-xl font-bold text-[var(--accent-bright)]">
                      {formatInr(item.current_highest_bid ?? item.reserve_price)}
                      <span className="text-xs font-normal text-[var(--text-muted)]">/{item.unit}</span>
                    </span>
                  </div>
                  <span className="rounded-[2px] bg-[var(--accent)] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[var(--accent-ink)]">
                    {item.status === 'live' ? 'Place Bid' : 'View Lot'}
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
