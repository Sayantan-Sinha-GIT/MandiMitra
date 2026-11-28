import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiFetch, formatInr } from '../lib/api';

export function BuyerDashboardPage() {
  const { user } = useAuth();
  const [listings, setListings] = useState<any[]>([]);
  const [deals, setDeals] = useState<any[]>([]);
  const [crops, setCrops] = useState<any[]>([]);
  const [demands, setDemands] = useState<any[]>([]);
  const [cropId, setCropId] = useState('crop-onion');
  const [qty, setQty] = useState('50');
  const [targetPrice, setTargetPrice] = useState('2500');
  const [neededBy, setNeededBy] = useState(() => new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10));
  const [district, setDistrict] = useState('Navi Mumbai');
  const [stateName, setStateName] = useState('Maharashtra');
  const [notes, setNotes] = useState('');
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  const refresh = () => {
    apiFetch<{ listings: any[] }>('/api/v1/listings?status=live').then((d) => setListings(d.listings)).catch(() => {});
    apiFetch<{ crops: any[] }>('/api/v1/catalog/crops').then((d) => setCrops(d.crops)).catch(() => {});
    apiFetch<{ demands: any[] }>('/api/v1/demands').then((d) => setDemands(d.demands)).catch(() => {});
    if (user) {
      apiFetch<{ deals: any[] }>('/api/v1/deals').then((d) => setDeals(d.deals)).catch(() => {});
    }
  };

  useEffect(() => {
    refresh();
  }, [user]);

  const handlePostDemand = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setFeedback('');
    try {
      await apiFetch('/api/v1/demands', {
        method: 'POST',
        body: JSON.stringify({
          cropId,
          quantity: Number(qty),
          targetPrice: Number(targetPrice),
          deliveryDistrict: district,
          deliveryState: stateName,
          neededBy,
          notes,
        }),
      });
      setNotes('');
      setFeedback('Buyer demand published for verified farmers!');
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to post demand');
    }
  };

  const handleAcceptOffer = async (demandId: string, offerId: string) => {
    setError('');
    try {
      const res = await apiFetch<{ invoiceNumber: string }>(`/api/v1/demands/${demandId}/offers/${offerId}/accept`, {
        method: 'POST',
      });
      setFeedback(`Offer accepted! Deal ${res.invoiceNumber} created.`);
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to accept offer');
    }
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h1 className="font-display text-3xl font-bold text-[var(--text-primary)]">Buyer &amp; Trader Desk</h1>
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          Sign in as a verified buyer to bid on live auctions, track deals, and arrange pooled transport.
        </p>
        <Link
          to="/auth?role=buyer"
          className="mt-6 inline-flex min-h-[46px] items-center rounded-[2px] bg-[var(--accent)] px-6 text-sm font-bold text-[var(--accent-ink)]"
        >
          Sign In as Buyer / Trader
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-strong)] pb-5">
        <div>
          <h1 className="font-display text-3xl font-bold text-[var(--text-primary)]">Buyer Desk: {user.full_name}</h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            {user.business_type || 'Wholesale Produce Buyer'} / {user.district}, {user.state}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/auctions" className="inline-flex min-h-[44px] items-center rounded-[2px] bg-[var(--accent)] px-5 text-sm font-bold text-[var(--accent-ink)]">
            Browse Auctions
          </Link>
          <Link to="/logistics" className="inline-flex min-h-[44px] items-center rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 text-sm font-semibold text-[var(--text-primary)]">
            Schedule Pooled Pickup
          </Link>
        </div>
      </div>

      {feedback && (
        <div className="mt-4 rounded-[2px] border border-[var(--border-accent)] bg-[var(--bg-surface)] p-3 text-sm text-[var(--accent-bright)]">
          {feedback}
        </div>
      )}
      {error && (
        <div className="mt-4 rounded-[2px] border border-[var(--danger)]/50 bg-[var(--danger)]/10 p-3 text-sm text-[var(--danger)]">
          {error}
        </div>
      )}

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">Live Lots Open for Bidding ({listings.length})</h2>
            <div className="mt-4 border-y border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]">
              {listings.length === 0 ? (
                <p className="py-4 text-xs text-[var(--text-muted)]">No open harvest lots at this moment. Post a Buyer Demand below so verified farmers can submit supply offers.</p>
              ) : (
                listings.map((l) => (
                  <div key={l.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                    <div>
                      <p className="font-semibold text-[var(--text-primary)]">{l.crop_name} / {l.variety}</p>
                      <p className="font-mono-num text-xs text-[var(--text-muted)]">
                        {l.pickup_district} / {l.available_qty} {l.unit} / High {formatInr(l.current_highest_bid ?? l.reserve_price)}
                      </p>
                    </div>
                    <Link to={`/auctions/${l.id}`} className="inline-flex min-h-[40px] items-center rounded-[2px] bg-[var(--accent)] px-4 text-xs font-bold uppercase tracking-wider text-[var(--accent-ink)]">
                      Bid Now
                    </Link>
                  </div>
                ))
              )}
            </div>
          </div>

          <form onSubmit={handlePostDemand} className="rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 space-y-3">
            <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">Post Buyer Demand Request</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <select aria-label="Demand crop" value={cropId} onChange={(e) => setCropId(e.target.value)} className="min-h-[44px] rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]">
                {crops.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <input type="number" min={1} required value={qty} onChange={(e) => setQty(e.target.value)} placeholder="Qty (qtl)" className="font-mono-num min-h-[44px] rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]" />
              <input type="number" min={100} required value={targetPrice} onChange={(e) => setTargetPrice(e.target.value)} placeholder="Target ₹/qtl" className="font-mono-num min-h-[44px] rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]" />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input required value={district} onChange={(e) => setDistrict(e.target.value)} placeholder="Delivery District" className="min-h-[44px] rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]" />
              <input required value={stateName} onChange={(e) => setStateName(e.target.value)} placeholder="State" className="min-h-[44px] rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]" />
              <input type="date" required value={neededBy} onChange={(e) => setNeededBy(e.target.value)} className="font-mono-num min-h-[44px] rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]" />
            </div>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Quality & packaging preferences..." className="min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]" />
            <button type="submit" className="min-h-[44px] rounded-[2px] bg-[var(--accent)] px-6 text-sm font-bold text-[var(--accent-ink)]">
              Publish Buyer Demand
            </button>
          </form>
        </div>

        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">Won &amp; Active Deals ({deals.length})</h2>
            <div className="mt-4 border-y border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]">
              {deals.map((d) => (
                <div key={d.id} className="flex items-center justify-between py-3.5">
                  <div>
                    <p className="font-mono-num text-sm font-bold text-[var(--text-primary)]">{d.invoice_number}</p>
                    <p className="text-xs text-[var(--text-muted)]">{d.crop_name} / {formatInr(d.total_amount)} / {d.status}</p>
                  </div>
                  <Link to={`/deals/${d.id}`} className="inline-flex min-h-[40px] items-center rounded-[2px] border border-[var(--border-strong)] px-4 text-xs font-bold uppercase tracking-wider text-[var(--accent-bright)]">
                    Open
                  </Link>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">Open Demands &amp; Offers ({demands.length})</h2>
            <div className="mt-4 border-y border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]">
              {demands.map((dm) => (
                <div key={dm.id} className="py-3.5 space-y-2">
                  <div className="flex justify-between">
                    <p className="font-semibold text-[var(--text-primary)]">{dm.crop_name} ({dm.quantity} {dm.unit})</p>
                    <span className="font-mono-num text-xs font-bold text-[var(--accent-bright)]">{formatInr(dm.target_price)}/qtl</span>
                  </div>
                  <p className="text-xs text-[var(--text-muted)]">{dm.delivery_district} / Needed {dm.needed_by} / {dm.pending_offers_count} offers</p>
                  {(dm.offers || []).filter((o: any) => o.status === 'pending').map((o: any) => (
                    <div key={o.id} className="flex items-center justify-between gap-2 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 text-xs">
                      <span>{o.farmer_name}: {formatInr(o.price_per_unit)}/qtl ({o.quantity} qtl)</span>
                      {dm.buyer_id === user.id && (
                        <button type="button" onClick={() => void handleAcceptOffer(dm.id, o.id)} className="min-h-[36px] rounded-[2px] bg-[var(--accent)] px-3 font-bold text-[var(--accent-ink)]">
                          Accept
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
