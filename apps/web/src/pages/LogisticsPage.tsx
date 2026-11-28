import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle, Plus, Truck } from '@phosphor-icons/react';
import { useAuth } from '../context/AuthContext';
import { apiFetch, formatInr } from '../lib/api';

export function LogisticsPage() {
  const { user } = useAuth();
  const [routes, setRoutes] = useState<any[]>([]);
  const [loads, setLoads] = useState<any[]>([]);
  const [matches, setMatches] = useState<any[]>([]);
  const [crops, setCrops] = useState<any[]>([]);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  const [newCropId, setNewCropId] = useState('crop-onion');
  const [newQty, setNewQty] = useState('18');
  const [pickupLabel, setPickupLabel] = useState('Lasalgaon Hub');
  const [dropLabel, setDropLabel] = useState('Vashi APMC Mumbai');

  const refresh = () => {
    apiFetch<{ routes: any[] }>('/api/v1/logistics/routes').then((d) => setRoutes(d.routes)).catch(() => {});
    apiFetch<{ loads: any[] }>('/api/v1/logistics/loads').then((d) => setLoads(d.loads)).catch(() => {});
    apiFetch<{ matches: any[] }>('/api/v1/logistics/pool-matches').then((d) => setMatches(d.matches)).catch(() => {});
  };

  useEffect(() => {
    refresh();
    apiFetch<{ crops: any[] }>('/api/v1/catalog/crops').then((d) => setCrops(d.crops)).catch(() => {});
  }, []);

  const handleBookPool = async (routeId: string, loadIds: string[]) => {
    setError('');
    setFeedback('');
    try {
      const res = await apiFetch<any>('/api/v1/logistics/bookings', {
        method: 'POST',
        body: JSON.stringify({ routeId, loadIds }),
      });
      setFeedback(`Pooled booking confirmed (${res.bookingId})! Saved ${formatInr(res.pool.totalSavingsInr)} total.`);
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create pooled booking');
    }
  };

  const handlePostLoad = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/api/v1/logistics/loads', {
        method: 'POST',
        body: JSON.stringify({
          cropId: newCropId,
          quantityQuintals: Number(newQty),
          perishable: newCropId === 'crop-tomato' || newCropId === 'crop-mango',
          pickupLabel,
          pickupLat: 20.145,
          pickupLng: 74.24,
          dropLabel,
          dropLat: 19.076,
          dropLng: 72.999,
        }),
      });
      setFeedback('Load request posted and matched against live corridor routes!');
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in as Farmer or Buyer to post a load request');
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 gap-6 rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 lg:grid-cols-12">
        <div className="lg:col-span-7 flex flex-col justify-center space-y-4">
          <h1 className="font-display text-3xl font-bold text-[var(--text-primary)] lg:text-4xl">
            Transporter Load Pooling &amp; Corridor Matcher
          </h1>
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
            Combine multiple small harvests onto one highway truck based on corridor proximity, perishability compatibility, and deterministic weight by distance cost sharing.
          </p>
          {!user && (
            <div>
              <Link
                to="/auth?role=farmer"
                className="inline-flex min-h-[44px] items-center rounded-[2px] bg-[var(--accent)] px-5 text-sm font-bold text-[var(--accent-ink)]"
              >
                Sign In to Book Pooled Transport
              </Link>
            </div>
          )}
        </div>
        <div className="relative lg:col-span-5 overflow-hidden rounded-[2px] border border-[var(--border-subtle)] aspect-[16/9]">
          <img src="/images/logistics-corridor.jpg" alt="Pooled produce logistics depot" className="ken-burns-active h-full w-full object-cover" />
          <div aria-hidden="true" className="cinema-sheen pointer-events-none absolute inset-y-0 left-0 w-1/3" />
        </div>
      </div>

      {feedback && (
        <div className="mt-5 flex items-center gap-2 rounded-[2px] border border-[var(--border-accent)] bg-[var(--bg-surface)] p-4 text-sm text-[var(--accent-bright)]">
          <CheckCircle size={18} weight="fill" />
          <span>{feedback}</span>
        </div>
      )}
      {error && (
        <div className="mt-5 rounded-[2px] border border-[var(--danger)]/50 bg-[var(--danger)]/10 p-4 text-sm text-[var(--danger)]">
          {error}
        </div>
      )}

      <section className="mt-8">
        <h2 className="font-display text-2xl font-bold text-[var(--text-primary)]">Recommended Load Pools</h2>
        <div className="mt-4 space-y-4">
          {matches.length === 0 ? (
            <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-sm text-[var(--text-muted)]">
              All currently open loads have been booked or no overlapping corridor loads are pending. Post a new load request below to test matching!
            </div>
          ) : (
            matches.map((m) => (
              <div key={m.routeId} className="rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="font-mono-num inline-block rounded-[2px] bg-[var(--accent)] px-3 py-1 text-xs font-bold uppercase tracking-wider text-[var(--accent-ink)]">
                      Saves {m.averageSavingsPct}% ({formatInr(m.totalSavingsInr)} total)
                    </span>
                    <p className="mt-2 text-sm text-[var(--text-secondary)]">{m.explanation}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleBookPool(m.routeId, m.loads.map((l: any) => l.loadId))}
                    className="min-h-[44px] rounded-[2px] bg-[var(--accent)] px-6 text-sm font-bold text-[var(--accent-ink)]"
                  >
                    Book Pooled Dispatch ({m.totalQuantityQuintals} qtl)
                  </button>
                </div>

                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="font-mono-num border-b border-[var(--border-strong)] text-xs uppercase tracking-wider text-[var(--text-muted)]">
                        <th className="py-2.5 pr-4">Crop &amp; Load</th>
                        <th className="py-2.5 pr-4">Weight</th>
                        <th className="py-2.5 pr-4">Solo Cost / qtl</th>
                        <th className="py-2.5 pr-4">Pooled Cost / qtl</th>
                        <th className="py-2.5">Savings</th>
                      </tr>
                    </thead>
                    <tbody>
                      {m.loads.map((l: any) => (
                        <tr key={l.loadId} className="border-b border-[var(--border-subtle)] last:border-0">
                          <td className="py-3 pr-4 font-semibold text-[var(--text-primary)]">{l.cropName}</td>
                          <td className="font-mono-num py-3 pr-4">{l.quantityQuintals} qtl</td>
                          <td className="font-mono-num py-3 pr-4 text-[var(--text-muted)]">{formatInr(l.soloCostPerQuintal)}</td>
                          <td className="font-mono-num py-3 pr-4 font-bold text-[var(--accent-bright)]">{formatInr(l.pooledCostPerQuintal)}</td>
                          <td className="font-mono-num py-3 font-semibold text-[var(--accent-bright)]">-{l.savingsPct}% ({formatInr(l.savingsInr)})</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form onSubmit={handlePostLoad} className="lg:col-span-5 space-y-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
          <div className="flex items-center gap-2">
            <Plus size={18} className="text-[var(--accent-bright)]" weight="bold" />
            <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">Post New Load Request</h2>
          </div>
          <div>
            <label htmlFor="load-crop" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Commodity</label>
            <select
              id="load-crop"
              value={newCropId}
              onChange={(e) => setNewCropId(e.target.value)}
              className="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
            >
              {crops.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="load-qty" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Weight (Quintals)</label>
            <input
              id="load-qty"
              type="number"
              required
              min={1}
              max={200}
              value={newQty}
              onChange={(e) => setNewQty(e.target.value)}
              className="font-mono-num mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="load-pickup" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Pickup Hub</label>
              <input
                id="load-pickup"
                type="text"
                required
                value={pickupLabel}
                onChange={(e) => setPickupLabel(e.target.value)}
                className="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
              />
            </div>
            <div>
              <label htmlFor="load-drop" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Drop Destination</label>
              <input
                id="load-drop"
                type="text"
                required
                value={dropLabel}
                onChange={(e) => setDropLabel(e.target.value)}
                className="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
              />
            </div>
          </div>
          <button
            type="submit"
            className="min-h-[46px] w-full rounded-[2px] bg-[var(--accent)] px-6 text-sm font-bold text-[var(--accent-ink)]"
          >
            Submit Load for Corridor Matching
          </button>
        </form>

        <div className="lg:col-span-7 space-y-5">
          <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">Active Transporter Routes &amp; Open Loads</h2>
          <div className="border-y border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] bg-[var(--bg-surface)]">
            {routes.map((r) => (
              <div key={r.id} className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Truck size={18} className="text-[var(--accent-bright)]" />
                    <span className="font-display text-base font-bold text-[var(--text-primary)]">
                      {r.origin_name} to {r.destination_name}
                    </span>
                  </div>
                  <span className="font-mono-num rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1 text-xs font-semibold text-[var(--accent-bright)]">
                    {r.available_capacity_quintals} / {r.total_capacity_quintals} qtl free
                  </span>
                </div>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  {r.vehicle_type} / {r.refrigerated ? 'Refrigerated Cold-Chain' : 'Dry Covered'} / Base {formatInr(r.base_fee_inr)} + {formatInr(r.rate_per_km_inr)}/km / {r.transporter_name}
                </p>
              </div>
            ))}
          </div>

          <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">Load Requests ({loads.length})</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {loads.map((l) => (
              <div key={l.id} className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 text-xs">
                <div className="flex justify-between font-semibold text-[var(--text-primary)]">
                  <span>{l.crop_name} ({l.quantity_quintals} qtl)</span>
                  <span className="font-mono-num uppercase text-[var(--accent-bright)]">{l.status}</span>
                </div>
                <p className="mt-1 text-[var(--text-muted)]">{l.pickup_label} to {l.drop_label}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
