import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle, Truck } from '@phosphor-icons/react';
import { useAuth } from '../context/AuthContext';
import { apiFetch, formatInr } from '../lib/api';

export function TransporterConsolePage() {
  const { user } = useAuth();
  const [routes, setRoutes] = useState<any[]>([]);
  const [bookings, setBookings] = useState<any[]>([]);
  const [feedback, setFeedback] = useState('');

  const [originName, setOriginName] = useState('Nashik Adgaon Hub');
  const [destinationName, setDestinationName] = useState('Vashi APMC Mumbai');
  const [capacity, setCapacity] = useState('90');
  const [vehicleType, setVehicleType] = useState('9T Refrigerated Van');
  const [refrigerated, setRefrigerated] = useState(true);

  const load = () => {
    apiFetch<{ routes: any[] }>('/api/v1/logistics/routes').then((d) => setRoutes(d.routes)).catch(() => {});
    if (user) {
      apiFetch<{ bookings: any[] }>('/api/v1/logistics/bookings').then((d) => setBookings(d.bookings)).catch(() => {});
    }
  };

  useEffect(() => {
    load();
  }, [user]);

  const handleCreateRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/v1/logistics/routes', {
      method: 'POST',
      body: JSON.stringify({
        originName,
        originLat: 20.0059,
        originLng: 73.79,
        destinationName,
        destinationLat: 19.076,
        destinationLng: 72.999,
        totalCapacityQuintals: Number(capacity),
        vehicleType,
        refrigerated,
      }),
    });
    setFeedback('New corridor route published to pool matcher!');
    load();
  };

  const handleMilestone = async (bookingId: string, status: string) => {
    await apiFetch(`/api/v1/logistics/bookings/${bookingId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, note: `Updated to ${status} by transporter` }),
    });
    setFeedback(`Booking ${bookingId} marked ${status}!`);
    load();
  };

  if (!user || (user.role !== 'transporter' && user.role !== 'admin')) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h1 className="font-display text-3xl font-bold text-[var(--text-primary)]">Transporter Fleet Console</h1>
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          Sign in as a Transporter to post corridor capacity and manage pooled shipment milestones.
        </p>
        <Link
          to="/auth?role=transporter"
          className="mt-6 inline-flex min-h-[46px] items-center rounded-[2px] bg-[var(--accent)] px-6 text-sm font-bold text-[var(--accent-ink)]"
        >
          Sign In as Transporter
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="border-b border-[var(--border-strong)] pb-5">
        <h1 className="font-display text-3xl font-bold text-[var(--text-primary)]">
          Transporter Fleet Console: {user.full_name}
        </h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          {user.vehicle_types || 'Regional Fleet'} / On-Time Score {user.on_time_delivery_pct ?? 97.8}%
        </p>
      </div>

      {feedback && (
        <div className="mt-4 flex items-center gap-2 rounded-[2px] border border-[var(--border-accent)] bg-[var(--bg-surface)] p-3 text-sm text-[var(--accent-bright)]">
          <CheckCircle size={18} weight="fill" />
          <span>{feedback}</span>
        </div>
      )}

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form onSubmit={handleCreateRoute} className="lg:col-span-4 space-y-4 rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5">
          <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">Post Corridor Route</h2>
          <div>
            <label htmlFor="tr-orig" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Origin Hub</label>
            <input id="tr-orig" required value={originName} onChange={(e) => setOriginName(e.target.value)} className="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]" />
          </div>
          <div>
            <label htmlFor="tr-dest" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Destination APMC</label>
            <input id="tr-dest" required value={destinationName} onChange={(e) => setDestinationName(e.target.value)} className="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="tr-cap" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Capacity (qtl)</label>
              <input id="tr-cap" type="number" required value={capacity} onChange={(e) => setCapacity(e.target.value)} className="font-mono-num mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]" />
            </div>
            <div>
              <label htmlFor="tr-veh" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Vehicle</label>
              <input id="tr-veh" required value={vehicleType} onChange={(e) => setVehicleType(e.target.value)} className="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]" />
            </div>
          </div>
          <label className="flex min-h-[44px] items-center gap-2 text-sm text-[var(--text-primary)]">
            <input type="checkbox" checked={refrigerated} onChange={(e) => setRefrigerated(e.target.checked)} className="h-5 w-5 accent-[var(--accent)]" />
            Refrigerated Cold-Chain Vehicle
          </label>
          <button type="submit" className="min-h-[46px] w-full rounded-[2px] bg-[var(--accent)] px-6 text-sm font-bold text-[var(--accent-ink)]">
            Publish Route
          </button>
        </form>

        <div className="lg:col-span-8 space-y-6">
          <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">Bookings &amp; Shipment Milestones ({bookings.length})</h2>
            <div className="mt-4 border-y border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]">
              {bookings.map((b) => (
                <div key={b.id} className="py-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-[var(--text-primary)]">{b.origin_name} to {b.destination_name}</p>
                      <p className="font-mono-num text-xs text-[var(--text-muted)]">
                        {b.is_pooled ? 'Pooled Run' : 'Single Run'} / Freight {formatInr(b.total_cost_inr)} / Saved {formatInr(b.total_savings_inr)} / Status: <strong className="text-[var(--accent-bright)] uppercase">{b.status}</strong>
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {b.status === 'requested' && (
                        <button type="button" onClick={() => void handleMilestone(b.id, 'accepted')} className="min-h-[40px] rounded-[2px] bg-[var(--accent)] px-4 text-xs font-bold text-[var(--accent-ink)]">Accept</button>
                      )}
                      {b.status === 'accepted' && (
                        <button type="button" onClick={() => void handleMilestone(b.id, 'picked_up')} className="min-h-[40px] rounded-[2px] bg-[var(--accent)] px-4 text-xs font-bold text-[var(--accent-ink)]">Mark Picked Up</button>
                      )}
                      {b.status === 'picked_up' && (
                        <button type="button" onClick={() => void handleMilestone(b.id, 'in_transit')} className="min-h-[40px] rounded-[2px] bg-[var(--accent)] px-4 text-xs font-bold text-[var(--accent-ink)]">In Transit</button>
                      )}
                      {(b.status === 'in_transit' || b.status === 'picked_up') && (
                        <button type="button" onClick={() => void handleMilestone(b.id, 'delivered')} className="min-h-[40px] rounded-[2px] bg-[var(--accent)] px-4 text-xs font-bold text-[var(--accent-ink)]">Mark Delivered</button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">Active Fleet Routes ({routes.length})</h2>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {routes.map((r) => (
                <div key={r.id} className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 text-xs">
                  <div className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                    <Truck size={16} className="text-[var(--accent-bright)]" />
                    <span>{r.origin_name} to {r.destination_name}</span>
                  </div>
                  <p className="font-mono-num mt-1 text-[var(--text-muted)]">{r.available_capacity_quintals}/{r.total_capacity_quintals} qtl open / {r.vehicle_type}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
