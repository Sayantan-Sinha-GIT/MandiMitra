import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle, FilePdf, PaperPlaneRight, ShieldWarning } from '@phosphor-icons/react';
import { useAuth } from '../context/AuthContext';
import { apiFetch, formatInr, loadStoredAuth } from '../lib/api';

export function DealsPage() {
  const { user } = useAuth();
  const [deals, setDeals] = useState<any[]>([]);

  useEffect(() => {
    if (user) {
      apiFetch<{ deals: any[] }>('/api/v1/deals').then((d) => setDeals(d.deals)).catch(() => {});
    }
  }, [user]);

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h1 className="font-display text-3xl font-bold text-[var(--text-primary)]">Produce Deals &amp; Invoices</h1>
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          Sign in as a Farmer or Buyer to inspect confirmed deals, download PDF invoices, and message counterparties.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link to="/auth?role=buyer" className="inline-flex min-h-[44px] items-center rounded-[2px] bg-[var(--accent)] px-5 text-sm font-bold text-[var(--accent-ink)]">Buyer Sign In</Link>
          <Link to="/auth?role=farmer" className="inline-flex min-h-[44px] items-center rounded-[2px] border border-[var(--border-strong)] px-5 text-sm font-semibold text-[var(--text-primary)]">Farmer Sign In</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="border-b border-[var(--border-strong)] pb-5">
        <h1 className="font-display text-3xl font-bold text-[var(--text-primary)]">My Produce Deals &amp; Receipts</h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Payments settle directly off-platform via agreed UPI, bank transfer, or cash on delivery. MandiMitra never holds escrow funds.
        </p>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
        {deals.map((d) => (
          <Link key={d.id} to={`/deals/${d.id}`} className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 transition-colors hover:border-[var(--accent)]">
            <div className="flex items-center justify-between">
              <span className="font-mono-num text-xs font-bold text-[var(--accent-bright)]">{d.invoice_number}</span>
              <span className="font-mono-num rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs font-semibold uppercase text-[var(--text-primary)]">{d.status}</span>
            </div>
            <h2 className="mt-2 font-display text-xl font-bold text-[var(--text-primary)]">{d.crop_name} / {d.variety}</h2>
            <p className="font-mono-num mt-1 text-sm text-[var(--text-muted)]">{d.quantity} {d.unit} @ {formatInr(d.price_per_unit)} = <strong className="text-[var(--text-primary)]">{formatInr(d.total_amount)}</strong></p>
            <p className="mt-2 text-xs text-[var(--text-muted)]">Farmer: {d.farmer_name} / Buyer: {d.buyer_name}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}

export function DealDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [data, setData] = useState<any>(null);
  const [msgBody, setMsgBody] = useState('');
  const [rateScore, setRateScore] = useState(5);
  const [rateComment, setRateComment] = useState('');
  const [dispOpen, setDispOpen] = useState(false);
  const [dispCategory, setDispCategory] = useState<'quality_mismatch' | 'short_quantity' | 'non_payment' | 'no_show'>('quality_mismatch');
  const [dispDesc, setDispDesc] = useState('');
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  const load = () => {
    if (!id) return;
    apiFetch(`/api/v1/deals/${id}`).then(setData).catch((e) => setError(e.message));
  };

  useEffect(() => {
    load();
  }, [id]);

  if (!data?.deal) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <p className="text-sm text-[var(--text-muted)]">{error || 'Loading deal room...'}</p>
      </div>
    );
  }

  const { deal, messages, disputes } = data;

  const handleConfirmTerms = async () => {
    await apiFetch(`/api/v1/deals/${deal.id}/confirm`, { method: 'POST', body: JSON.stringify({}) });
    setFeedback('Deal terms confirmed!');
    load();
  };

  const handleConfirmPayment = async () => {
    await apiFetch(`/api/v1/deals/${deal.id}/confirm-payment`, { method: 'POST' });
    setFeedback('Settlement confirmation recorded!');
    load();
  };

  const handleCreatePaymentOrder = async () => {
    setError('');
    try {
      const res = await apiFetch<any>('/api/v1/payments/orders', {
        method: 'POST',
        body: JSON.stringify({ dealId: deal.id }),
      });
      setFeedback(
        res.payment?.provider === 'razorpay'
          ? `Protected Razorpay order ${res.payment.provider_order_id} created (Commission ${formatInr(res.payment.commission_inr)}).`
          : `Direct settlement ledger ${res.payment?.id} recorded (Commission ${formatInr(res.payment?.commission_inr ?? 0)}).`
      );
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to initiate payment order');
    }
  };

  const handleDownloadPdf = async () => {
    const token = loadStoredAuth()?.accessToken;
    const res = await fetch(`/api/v1/deals/${deal.id}/invoice.pdf`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${deal.invoice_number}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgBody.trim()) return;
    await apiFetch(`/api/v1/deals/${deal.id}/messages`, {
      method: 'POST',
      body: JSON.stringify({ body: msgBody }),
    });
    setMsgBody('');
    load();
  };

  const handleRate = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch(`/api/v1/deals/${deal.id}/rate`, {
      method: 'POST',
      body: JSON.stringify({ score: rateScore, onTime: true, comment: rateComment }),
    });
    setFeedback('Counterparty rating saved!');
    load();
  };

  const handleRaiseDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/v1/disputes', {
      method: 'POST',
      body: JSON.stringify({ dealId: deal.id, category: dispCategory, description: dispDesc }),
    });
    setDispOpen(false);
    setDispDesc('');
    setFeedback('Dispute raised and sent to Admin mediation queue.');
    load();
  };

  const templates = [
    'Weighbridge ready: please share truck registration.',
    'UPI settlement initiated; please confirm receipt.',
    'Produce loaded and dispatch manifest signed.',
  ];

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <Link to="/deals" className="font-mono-num text-xs font-bold uppercase tracking-wider text-[var(--accent-bright)] hover:underline">
          Back to Deals
        </Link>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void handleDownloadPdf()} className="inline-flex min-h-[44px] items-center gap-2 rounded-[2px] bg-[var(--accent)] px-5 text-sm font-bold text-[var(--accent-ink)]">
            <FilePdf size={18} weight="bold" />
            Download PDF Invoice
          </button>
          <button type="button" onClick={() => setDispOpen(true)} className="inline-flex min-h-[44px] items-center gap-2 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--danger)]">
            <ShieldWarning size={18} />
            Raise Dispute
          </button>
        </div>
      </div>

      {feedback && (
        <div className="mb-4 flex items-center gap-2 rounded-[2px] border border-[var(--border-accent)] bg-[var(--bg-surface)] p-3 text-sm text-[var(--accent-bright)]">
          <CheckCircle size={18} weight="fill" />
          <span>{feedback}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-5">
          <div className="rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono-num text-sm font-bold text-[var(--accent-bright)]">{deal.invoice_number}</span>
              <span className="font-mono-num rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1 text-xs font-bold uppercase text-[var(--text-primary)]">{deal.status}</span>
            </div>
            <h1 className="mt-2 font-display text-2xl font-bold text-[var(--text-primary)]">{deal.crop_name} / {deal.variety}</h1>
            <p className="font-mono-num mt-1 text-sm text-[var(--text-muted)]">
              {deal.quantity} {deal.unit} @ {formatInr(deal.price_per_unit)} = <strong className="text-[var(--text-primary)]">{formatInr(deal.total_amount)}</strong> ({String(deal.payment_method).toUpperCase()})
            </p>
            <p className="mt-2 rounded-[2px] border border-[var(--border-accent)] bg-[var(--bg-elevated)] p-3 text-xs text-[var(--text-muted)]">
              Protection Mode: <strong className="uppercase text-[var(--text-primary)]">{String(deal.payment_protection_mode || 'direct_settlement').replace('_', ' ')}</strong> / Platform Fee: <strong className="font-mono-num text-[var(--text-primary)]">{formatInr(deal.commission_inr ?? 0)} ({((deal.commission_bps ?? 150) / 100).toFixed(2)}%)</strong>. Both parties confirm terms and settlement below.
            </p>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
              <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
                <p className="font-bold text-[var(--text-primary)]">Farmer: {deal.farmer_name}</p>
                <p className="font-mono-num mt-1 text-[var(--text-muted)]">Phone: {deal.farmer_phone}</p>
                <p className="mt-0.5 text-[var(--text-muted)]">Pickup: {deal.exact_pickup_address}</p>
              </div>
              <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
                <p className="font-bold text-[var(--text-primary)]">Buyer: {deal.buyer_name}</p>
                <p className="font-mono-num mt-1 text-[var(--text-muted)]">Phone: {deal.buyer_phone}</p>
                <p className="mt-0.5 text-[var(--text-muted)]">Contacts Shared: {deal.contact_shared ? 'Yes' : 'Pending confirmation'}</p>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap gap-3">
              <button type="button" onClick={() => void handleConfirmTerms()} className="min-h-[44px] rounded-[2px] bg-[var(--accent)] px-5 text-sm font-bold text-[var(--accent-ink)]">
                Confirm Deal Terms
              </button>
              <button type="button" onClick={() => void handleCreatePaymentOrder()} className="min-h-[44px] rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-5 text-sm font-semibold text-[var(--text-primary)]">
                Initiate Protected Order
              </button>
              <button type="button" onClick={() => void handleConfirmPayment()} className="min-h-[44px] rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-5 text-sm font-semibold text-[var(--text-primary)]">
                Confirm Settlement
              </button>
            </div>
          </div>

          <form onSubmit={handleRate} className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">Rate Counterparty</h2>
            <div className="flex flex-wrap gap-3">
              <select aria-label="Rating score" value={rateScore} onChange={(e) => setRateScore(Number(e.target.value))} className="min-h-[44px] rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]">
                {[5, 4, 3, 2, 1].map((s) => <option key={s} value={s}>{s} Stars</option>)}
              </select>
              <input value={rateComment} onChange={(e) => setRateComment(e.target.value)} placeholder="Quality & timeliness review..." className="min-h-[44px] flex-1 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]" />
              <button type="submit" className="min-h-[44px] rounded-[2px] bg-[var(--accent)] px-5 text-sm font-bold text-[var(--accent-ink)]">Submit Rating</button>
            </div>
          </form>
        </div>

        <div className="lg:col-span-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 flex flex-col justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">Deal Coordination Chat</h2>
            <div className="mt-3 max-h-80 space-y-2.5 overflow-y-auto pr-1">
              {messages.map((m: any) => (
                <div key={m.id} className={`rounded-[2px] p-3 text-sm ${m.sender_id === user?.id ? 'bg-[var(--accent)]/12 border border-[var(--border-accent)]' : 'bg-[var(--bg-elevated)] border border-[var(--border-subtle)]'}`}>
                  <div className="flex justify-between text-xs text-[var(--text-muted)]">
                    <span className="font-semibold text-[var(--text-primary)]">{m.sender_name} ({m.sender_role})</span>
                    <span className="font-mono-num">{new Date(m.created_at).toLocaleTimeString()}</span>
                  </div>
                  <p className="mt-1 text-[var(--text-primary)]">{m.body}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 space-y-2 border-t border-[var(--border-subtle)] pt-3">
            <div className="flex flex-wrap gap-1.5">
              {templates.map((t) => (
                <button key={t} type="button" onClick={() => setMsgBody(t)} className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                  {t.slice(0, 28)}...
                </button>
              ))}
            </div>
            <form onSubmit={handleSendMessage} className="flex gap-2">
              <input value={msgBody} onChange={(e) => setMsgBody(e.target.value)} placeholder="Write message..." className="min-h-[44px] flex-1 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]" />
              <button type="submit" aria-label="Send message" className="flex h-[44px] w-[44px] items-center justify-center rounded-[2px] bg-[var(--accent)] text-[var(--accent-ink)]">
                <PaperPlaneRight size={18} weight="bold" />
              </button>
            </form>
          </div>
        </div>
      </div>

      {disputes.length > 0 && (
        <div className="mt-6 rounded-[2px] border border-[var(--danger)]/50 bg-[var(--bg-surface)] p-5">
          <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">Disputes on This Deal ({disputes.length})</h3>
          {disputes.map((dp: any) => (
            <p key={dp.id} className="mt-2 text-sm text-[var(--text-muted)]">
              [{dp.status.toUpperCase()}] {dp.category}: {dp.description} {dp.admin_resolution ? `(Resolution: ${dp.admin_resolution})` : ''}
            </p>
          ))}
        </div>
      )}

      {dispOpen && (
        <div role="dialog" aria-modal="true" onClick={() => setDispOpen(false)} className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6">
            <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">Raise Deal Dispute</h2>
            <form onSubmit={handleRaiseDispute} className="mt-4 space-y-4">
              <div>
                <label htmlFor="dp-cat" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Category</label>
                <select id="dp-cat" value={dispCategory} onChange={(e) => setDispCategory(e.target.value as any)} className="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]">
                  <option value="quality_mismatch">Quality Mismatch</option>
                  <option value="short_quantity">Short Quantity</option>
                  <option value="non_payment">Non-Payment</option>
                  <option value="no_show">No-Show</option>
                </select>
              </div>
              <div>
                <label htmlFor="dp-desc" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Evidence &amp; Details</label>
                <textarea id="dp-desc" required minLength={8} rows={3} value={dispDesc} onChange={(e) => setDispDesc(e.target.value)} className="mt-1.5 w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-sm text-[var(--text-primary)]" />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setDispOpen(false)} className="min-h-[44px] rounded-[2px] border border-[var(--border-subtle)] px-4 text-sm text-[var(--text-primary)]">Cancel</button>
                <button type="submit" className="min-h-[44px] rounded-[2px] bg-[var(--danger)] px-5 text-sm font-bold text-white">Submit Dispute</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
