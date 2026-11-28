import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle, Plus, UploadSimple, UserPlus } from '@phosphor-icons/react';
import { useAuth } from '../context/AuthContext';
import { apiFetch, formatInr } from '../lib/api';

async function compressImageToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const maxDim = 1024;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas unavailable'));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function FarmerDashboardPage() {
  const { user } = useAuth();
  const [crops, setCrops] = useState<any[]>([]);
  const [myListings, setMyListings] = useState<any[]>([]);
  const [deals, setDeals] = useState<any[]>([]);
  const [demands, setDemands] = useState<any[]>([]);
  const [offerPrices, setOfferPrices] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  const [cropId, setCropId] = useState('crop-onion');
  const [variety, setVariety] = useState('Bhima Red Grade A');
  const [grade, setGrade] = useState('A');
  const [quantity, setQuantity] = useState('40');
  const [reservePrice, setReservePrice] = useState('2550');
  const [minIncrement, setMinIncrement] = useState('50');
  const [saleMode, setSaleMode] = useState<'open_auction' | 'fixed_price' | 'make_offer'>('open_auction');
  const [village, setVillage] = useState('Lasalgaon');
  const [district, setDistrict] = useState('Nashik');
  const [stateName, setStateName] = useState('Maharashtra');
  const [exactAddr, setExactAddr] = useState('Gate 2, Sahyadri Grading Yard');
  const [uploadedPhotoUrl, setUploadedPhotoUrl] = useState('');

  const [helperOpen, setHelperOpen] = useState(false);
  const [hName, setHName] = useState('');
  const [hPhone, setHPhone] = useState('');
  const [hVillage, setHVillage] = useState('Niphad');
  const [hCrops, setHCrops] = useState('Red Onion, Tomato');
  const [hConsentNote, setHConsentNote] = useState('Verbal + signed paper FPO slip #204 verified');

  const loadData = () => {
    apiFetch<{ crops: any[] }>('/api/v1/catalog/crops').then((d) => setCrops(d.crops)).catch(() => {});
    apiFetch<{ demands: any[] }>('/api/v1/demands').then((d) => setDemands(d.demands)).catch(() => {});
    apiFetch<{ listings: any[] }>('/api/v1/listings?status=')
      .then((d) => {
        if (user) {
          setMyListings(d.listings.filter((l) => l.farmer_id === user.id || user.role === 'admin'));
        }
      })
      .catch(() => {});
    if (user) {
      apiFetch<{ deals: any[] }>('/api/v1/deals').then((d) => setDeals(d.deals)).catch(() => {});
    }
  };

  const handleOfferOnDemand = async (d: any) => {
    setError('');
    setFeedback('');
    try {
      const price = Number(offerPrices[d.id] || d.target_price);
      await apiFetch(`/api/v1/demands/${d.id}/offers`, {
        method: 'POST',
        body: JSON.stringify({
          pricePerUnit: price,
          quantity: Number(d.quantity),
          pickupDistrict: district || 'Nashik',
          note: `Supply ready from ${village}, ${district}`,
        }),
      });
      setFeedback(`Supply offer submitted at ₹${price}/qtl for buyer demand!`);
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit supply offer');
    }
  };

  useEffect(() => {
    loadData();
  }, [user]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const dataUrl = await compressImageToBase64(file);
      const up = await apiFetch<{ signedUrl: string }>('/api/v1/uploads', {
        method: 'POST',
        body: JSON.stringify({ mimeType: 'image/jpeg', base64Data: dataUrl }),
      });
      setUploadedPhotoUrl(up.signedUrl);
      setFeedback('Photo compressed & uploaded with signed URL!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    }
  };

  const handleCreateListing = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setFeedback('');
    try {
      const res = await apiFetch<{ id: string }>('/api/v1/listings', {
        method: 'POST',
        body: JSON.stringify({
          cropId,
          variety,
          grade,
          quantity: Number(quantity),
          harvestDate: new Date().toISOString().slice(0, 10),
          pickupVillage: village,
          pickupDistrict: district,
          pickupState: stateName,
          exactPickupAddress: exactAddr,
          photos: uploadedPhotoUrl ? [uploadedPhotoUrl] : undefined,
          saleMode,
          reservePrice: Number(reservePrice),
          minIncrement: Number(minIncrement),
          durationHours: 24,
        }),
      });
      setFeedback(`Produce listing ${res.id} is now LIVE!`);
      setUploadedPhotoUrl('');
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create listing');
    }
  };

  const handleHelperSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/api/v1/auth/helper-onboard', {
        method: 'POST',
        body: JSON.stringify({
          fullName: hName,
          phone: hPhone,
          villageOrHub: hVillage,
          district,
          state: stateName,
          cropsGrown: hCrops,
          sharePct: 15,
          consentConfirmed: true,
          consentNote: hConsentNote,
        }),
      });
      setHelperOpen(false);
      setHName('');
      setHPhone('');
      setFeedback('Assisted farmer registered with recorded FPO consent!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Helper onboarding failed');
    }
  };

  if (!user || (user.role !== 'farmer' && user.role !== 'admin')) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h1 className="font-display text-3xl font-bold text-[var(--text-primary)]">Farmer &amp; FPO Console</h1>
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          Sign in as a Farmer / FPO lead to publish produce lots, review incoming bids, and manage pooled member shares.
        </p>
        <Link
          to="/auth?role=farmer"
          className="mt-6 inline-flex min-h-[46px] items-center rounded-[2px] bg-[var(--accent)] px-6 text-sm font-bold text-[var(--accent-ink)]"
        >
          Sign In as Farmer / FPO
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-strong)] pb-5">
        <div>
          <h1 className="font-display text-3xl font-bold text-[var(--text-primary)]">
            Farmer &amp; FPO Console: {user.full_name}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            {user.district}, {user.state} / Verification: <span className="font-mono-num uppercase font-semibold text-[var(--accent-bright)]">{user.verification_tier}</span> / {user.rating_avg ?? 4.9}★
          </p>
        </div>
        <button
          type="button"
          onClick={() => setHelperOpen((v) => !v)}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 text-sm font-semibold text-[var(--accent-bright)] hover:border-[var(--accent)]"
        >
          <UserPlus size={18} />
          Helper-Assisted Farmer Onboarding
        </button>
      </div>

      {feedback && (
        <div className="mt-4 flex items-center gap-2 rounded-[2px] border border-[var(--border-accent)] bg-[var(--bg-surface)] p-3 text-sm text-[var(--accent-bright)]">
          <CheckCircle size={18} weight="fill" />
          <span>{feedback}</span>
        </div>
      )}
      {error && (
        <div className="mt-4 rounded-[2px] border border-[var(--danger)]/50 bg-[var(--danger)]/10 p-3 text-sm text-[var(--danger)]">
          {error}
        </div>
      )}

      {helperOpen && (
        <form onSubmit={handleHelperSubmit} className="mt-5 grid grid-cols-1 gap-3 rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 md:grid-cols-3">
          <div className="md:col-span-3">
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">Onboard Fellow Grower (FPO / Field Agent)</h2>
          </div>
          <div>
            <label htmlFor="hf-name" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Farmer Full Name</label>
            <input id="hf-name" required value={hName} onChange={(e) => setHName(e.target.value)} className="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]" />
          </div>
          <div>
            <label htmlFor="hf-phone" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Phone Number</label>
            <input id="hf-phone" required value={hPhone} onChange={(e) => setHPhone(e.target.value)} placeholder="+91-98..." className="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]" />
          </div>
          <div>
            <label htmlFor="hf-village" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Village / Hub</label>
            <input id="hf-village" required value={hVillage} onChange={(e) => setHVillage(e.target.value)} className="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]" />
          </div>
          <div>
            <label htmlFor="hf-crops" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Crops Grown</label>
            <input id="hf-crops" required value={hCrops} onChange={(e) => setHCrops(e.target.value)} className="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]" />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="hf-consent" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Explicit Consent Record</label>
            <input id="hf-consent" required value={hConsentNote} onChange={(e) => setHConsentNote(e.target.value)} className="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]" />
          </div>
          <div className="md:col-span-3 flex justify-end gap-2">
            <button type="button" onClick={() => setHelperOpen(false)} className="min-h-[44px] rounded-[2px] border border-[var(--border-subtle)] px-5 text-sm text-[var(--text-primary)]">Cancel</button>
            <button type="submit" className="min-h-[44px] rounded-[2px] bg-[var(--accent)] px-6 text-sm font-bold text-[var(--accent-ink)]">Register Grower</button>
          </div>
        </form>
      )}

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form onSubmit={handleCreateListing} className="lg:col-span-5 space-y-4 rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6">
          <div className="flex items-center gap-2">
            <Plus size={18} className="text-[var(--accent-bright)]" weight="bold" />
            <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">Publish Produce Lot</h2>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="f-crop" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Crop</label>
              <select id="f-crop" value={cropId} onChange={(e) => setCropId(e.target.value)} className="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]">
                {crops.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="f-mode" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Sale Mode</label>
              <select id="f-mode" value={saleMode} onChange={(e) => setSaleMode(e.target.value as any)} className="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]">
                <option value="open_auction">Open Auction</option>
                <option value="fixed_price">Fixed Price</option>
                <option value="make_offer">Make an Offer</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="f-variety" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Variety</label>
              <input id="f-variety" required value={variety} onChange={(e) => setVariety(e.target.value)} className="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]" />
            </div>
            <div>
              <label htmlFor="f-grade" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Quality Grade</label>
              <input id="f-grade" required value={grade} onChange={(e) => setGrade(e.target.value)} className="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]" />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="f-qty" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Qty (qtl)</label>
              <input id="f-qty" type="number" required min={1} value={quantity} onChange={(e) => setQuantity(e.target.value)} className="font-mono-num mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]" />
            </div>
            <div>
              <label htmlFor="f-reserve" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Reserve ₹/qtl</label>
              <input id="f-reserve" type="number" required min={1} value={reservePrice} onChange={(e) => setReservePrice(e.target.value)} className="font-mono-num mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]" />
            </div>
            <div>
              <label htmlFor="f-inc" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Increment ₹</label>
              <input id="f-inc" type="number" required min={0} value={minIncrement} onChange={(e) => setMinIncrement(e.target.value)} className="font-mono-num mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]" />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="f-village" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Village</label>
              <input id="f-village" required value={village} onChange={(e) => setVillage(e.target.value)} className="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]" />
            </div>
            <div>
              <label htmlFor="f-dist" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">District</label>
              <input id="f-dist" required value={district} onChange={(e) => setDistrict(e.target.value)} className="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]" />
            </div>
            <div>
              <label htmlFor="f-state" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">State</label>
              <input id="f-state" required value={stateName} onChange={(e) => setStateName(e.target.value)} className="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]" />
            </div>
          </div>

          <div>
            <label htmlFor="f-addr" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Exact Pickup Gate (Revealed After Deal)</label>
            <input id="f-addr" required value={exactAddr} onChange={(e) => setExactAddr(e.target.value)} className="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]" />
          </div>

          <div>
            <label htmlFor="f-photo" className="flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-[2px] border border-dashed border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 text-xs font-semibold text-[var(--accent-bright)]">
              <UploadSimple size={16} />
              <span>{uploadedPhotoUrl ? 'Photo Uploaded (Signed URL Ready)' : 'Attach Produce Photo (Auto-Compressed for Rural Upload)'}</span>
              <input id="f-photo" type="file" accept="image/*" onChange={handlePhotoUpload} className="sr-only" />
            </label>
          </div>

          <button type="submit" className="min-h-[46px] w-full rounded-[2px] bg-[var(--accent)] px-6 text-sm font-bold text-[var(--accent-ink)]">
            Publish Live Produce Lot
          </button>
        </form>

        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">My Produce Lots ({myListings.length})</h2>
            <div className="mt-3 border-y border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]">
              {myListings.map((l) => (
                <div key={l.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                  <div>
                    <p className="font-semibold text-[var(--text-primary)]">{l.crop_name} / {l.variety}</p>
                    <p className="font-mono-num text-xs text-[var(--text-muted)]">
                      {l.available_qty}/{l.quantity} {l.unit} / {l.bid_count} bids / High: {formatInr(l.current_highest_bid ?? l.reserve_price)}
                    </p>
                  </div>
                  <Link
                    to={`/auctions/${l.id}`}
                    className="inline-flex min-h-[40px] items-center rounded-[2px] bg-[var(--accent)] px-4 text-xs font-bold uppercase tracking-wider text-[var(--accent-ink)]"
                  >
                    Manage / Accept Bids
                  </Link>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">Open Buyer Demand Board ({demands.length})</h2>
            <div className="mt-3 border-y border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]">
              {demands.length === 0 ? (
                <p className="py-3 text-xs text-[var(--text-muted)]">No open buyer demand posts currently active.</p>
              ) : (
                demands.map((dm) => (
                  <div key={dm.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                    <div>
                      <p className="font-semibold text-[var(--text-primary)]">{dm.crop_name} ({dm.quantity} {dm.unit})</p>
                      <p className="font-mono-num text-xs text-[var(--text-muted)]">
                        {dm.delivery_district}, {dm.delivery_state} / Target {formatInr(dm.target_price)}/qtl / By {dm.needed_by}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        aria-label={`Offer rate for ${dm.crop_name}`}
                        value={offerPrices[dm.id] ?? String(dm.target_price)}
                        onChange={(e) => setOfferPrices((p) => ({ ...p, [dm.id]: e.target.value }))}
                        className="font-mono-num min-h-[40px] w-24 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-xs text-[var(--text-primary)]"
                      />
                      <button type="button" onClick={() => void handleOfferOnDemand(dm)} className="min-h-[40px] rounded-[2px] bg-[var(--accent)] px-3.5 text-xs font-bold uppercase tracking-wider text-[var(--accent-ink)]">
                        Send Offer
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">Recent Deals ({deals.length})</h2>
            <div className="mt-3 border-y border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]">
              {deals.map((d) => (
                <div key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                  <div>
                    <p className="font-semibold text-[var(--text-primary)]">{d.invoice_number} / {d.crop_name}</p>
                    <p className="font-mono-num text-xs text-[var(--text-muted)]">
                      {d.quantity} {d.unit} @ {formatInr(d.price_per_unit)} = {formatInr(d.total_amount)} / {d.status}
                    </p>
                  </div>
                  <Link
                    to={`/deals/${d.id}`}
                    className="inline-flex min-h-[40px] items-center rounded-[2px] border border-[var(--border-strong)] px-4 text-xs font-bold uppercase tracking-wider text-[var(--accent-bright)]"
                  >
                    Open Deal Room
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
