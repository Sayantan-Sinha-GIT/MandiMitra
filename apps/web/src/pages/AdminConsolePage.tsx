import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowsClockwise, CheckCircle, Megaphone, ShieldCheck } from '@phosphor-icons/react';
import { useAuth } from '../context/AuthContext';
import { apiFetch, formatInr } from '../lib/api';

export function AdminConsolePage() {
  const { user, authConfig } = useAuth();
  const [overview, setOverview] = useState<any>(null);
  const [sysStatus, setSysStatus] = useState<any>(null);
  const [queue, setQueue] = useState<any[]>([]);
  const [disputes, setDisputes] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [tickets, setTickets] = useState<any[]>([]);
  const [commissionBps, setCommissionBps] = useState('150');
  const [minAppVersion, setMinAppVersion] = useState('1.0.0');
  const [feedback, setFeedback] = useState('');
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');

  const loadAll = () => {
    if (!user || user.role !== 'admin') return;
    apiFetch<any>('/api/v1/admin/overview').then((d) => setOverview(d.analytics)).catch(() => {});
    apiFetch<any>('/api/v1/admin/system-status').then((d) => {
      setSysStatus(d);
      if (d.settings?.commission_bps !== undefined) setCommissionBps(String(d.settings.commission_bps));
      if (d.settings?.min_app_version) setMinAppVersion(String(d.settings.min_app_version));
    }).catch(() => {});
    apiFetch<any>('/api/v1/admin/verifications').then((d) => setQueue(d.queue)).catch(() => {});
    apiFetch<any>('/api/v1/disputes').then((d) => setDisputes(d.disputes)).catch(() => {});
    apiFetch<any>('/api/v1/admin/audit-logs').then((d) => setLogs(d.logs)).catch(() => {});
    apiFetch<any>('/api/v1/support/tickets').then((d) => setTickets(d.tickets)).catch(() => {});
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/v1/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify({
        commissionBps: Number(commissionBps),
        minAppVersion,
      }),
    });
    setFeedback('Platform commission & app version policy updated!');
    loadAll();
  };

  useEffect(() => {
    loadAll();
  }, [user]);

  const handleKyc = async (userId: string, decision: 'approved' | 'rejected') => {
    await apiFetch(`/api/v1/admin/verifications/${userId}/decision`, {
      method: 'POST',
      body: JSON.stringify({ decision, note: `Reviewed via Admin Console (${decision})` }),
    });
    setFeedback(`KYC ${decision} for ${userId}`);
    loadAll();
  };

  const handleResolveDispute = async (id: string, status: 'resolved_farmer' | 'resolved_buyer') => {
    await apiFetch(`/api/v1/admin/disputes/${id}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ status, resolution: `Mediated outcome: ${status.replace('_', ' ')}` }),
    });
    setFeedback(`Dispute ${id} resolved!`);
    loadAll();
  };

  const handleIngestPrices = async () => {
    const res = await apiFetch<any>('/api/v1/prices/ingest', { method: 'POST' });
    setFeedback(res.note || 'Price ingestion completed');
    loadAll();
  };

  const handleResetDemo = async () => {
    await apiFetch('/api/v1/admin/demo/reset', { method: 'POST' });
    setFeedback('Demo environment reset to pristine initial state!');
    loadAll();
  };

  const handlePostAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/v1/admin/announcements', {
      method: 'POST',
      body: JSON.stringify({ title: annTitle, body: annBody, severity: 'advisory' }),
    });
    setAnnTitle('');
    setAnnBody('');
    setFeedback('Market advisory published!');
  };

  if (!user || user.role !== 'admin') {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h1 className="font-display text-3xl font-bold text-[var(--text-primary)]">Admin &amp; Operations Console</h1>
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          Sign in as Admin to review KYC submissions, mediate disputes, inspect platform analytics, and view audit logs.
        </p>
        <Link
          to="/auth"
          className="mt-6 inline-flex min-h-[46px] items-center rounded-[2px] bg-[var(--accent)] px-6 text-sm font-bold text-[var(--accent-ink)]"
        >
          Sign In as Authorized Admin
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-strong)] pb-5">
        <div>
          <h1 className="font-display text-3xl font-bold text-[var(--text-primary)]">Admin Analytics &amp; Governance</h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">KYC verification, dispute mediation, price ingestion, and immutable audit trail.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void handleIngestPrices()} className="inline-flex min-h-[44px] items-center gap-2 rounded-[2px] bg-[var(--accent)] px-5 text-sm font-bold text-[var(--accent-ink)]">
            <ArrowsClockwise size={16} weight="bold" />
            Sync Live Agmarknet Prices
          </button>
          {authConfig?.providers?.demoModeEnabled && (
            <button type="button" onClick={() => void handleResetDemo()} className="min-h-[44px] rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 text-sm font-semibold text-[var(--text-primary)]">
              Reset Environment
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div className="mt-4 flex items-center gap-2 rounded-[2px] border border-[var(--border-accent)] bg-[var(--bg-surface)] p-3 text-sm text-[var(--accent-bright)]">
          <CheckCircle size={18} weight="fill" />
          <span>{feedback}</span>
        </div>
      )}

      {overview && (
        <div className="mt-6 grid grid-cols-2 border border-[var(--border-strong)] bg-[var(--bg-surface)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)] lg:grid-cols-6">
          <div className="p-4">
            <p className="font-mono-num text-xs uppercase tracking-wider text-[var(--text-muted)]">Listings / Live</p>
            <p className="font-mono-num mt-1 text-2xl font-bold text-[var(--text-primary)]">{overview.totalListings} / {overview.liveListings}</p>
          </div>
          <div className="p-4">
            <p className="font-mono-num text-xs uppercase tracking-wider text-[var(--text-muted)]">Bids / Listing</p>
            <p className="font-mono-num mt-1 text-2xl font-bold text-[var(--accent-bright)]">{overview.bidsPerListing}</p>
          </div>
          <div className="p-4">
            <p className="font-mono-num text-xs uppercase tracking-wider text-[var(--text-muted)]">Conversion</p>
            <p className="font-mono-num mt-1 text-2xl font-bold text-[var(--text-primary)]">{overview.dealConversionPct}%</p>
          </div>
          <div className="p-4">
            <p className="font-mono-num text-xs uppercase tracking-wider text-[var(--text-muted)]">vs Reserve</p>
            <p className="font-mono-num mt-1 text-2xl font-bold text-[var(--accent-bright)]">{overview.avgRealizedVsReservePct}%</p>
          </div>
          <div className="p-4">
            <p className="font-mono-num text-xs uppercase tracking-wider text-[var(--text-muted)]">Pooled Savings</p>
            <p className="font-mono-num mt-1 text-2xl font-bold text-[var(--accent-bright)]">{formatInr(overview.totalPoolingSavingsInr)}</p>
          </div>
          <div className="p-4">
            <p className="font-mono-num text-xs uppercase tracking-wider text-[var(--text-muted)]">Total GMV</p>
            <p className="font-mono-num mt-1 text-2xl font-bold text-[var(--text-primary)]">{formatInr(overview.totalGmvInr)}</p>
          </div>
        </div>
      )}

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-6 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div className="flex items-center gap-2">
            <ShieldCheck size={20} className="text-[var(--accent-bright)]" />
            <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">Verification Queue</h2>
          </div>
          <div className="mt-3 border-y border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]">
            {queue.map((u) => (
              <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <p className="text-sm font-semibold text-[var(--text-primary)]">{u.full_name} ({u.role})</p>
                  <p className="text-xs text-[var(--text-muted)]">{u.district} / Status: {u.verification_status} / {u.verification_notes}</p>
                </div>
                {u.verification_status !== 'approved' && (
                  <div className="flex gap-2">
                    <button type="button" onClick={() => void handleKyc(u.id, 'approved')} className="min-h-[40px] rounded-[2px] bg-[var(--accent)] px-3.5 text-xs font-bold text-[var(--accent-ink)]">Approve</button>
                    <button type="button" onClick={() => void handleKyc(u.id, 'rejected')} className="min-h-[40px] rounded-[2px] border border-[var(--danger)]/50 px-3.5 text-xs font-bold text-[var(--danger)]">Reject</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6 space-y-6">
          <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">Disputes Mediation ({disputes.length})</h2>
            <div className="mt-3 border-y border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]">
              {disputes.map((d) => (
                <div key={d.id} className="py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[var(--text-primary)]">{d.invoice_number} / {d.category}</span>
                    <span className="font-mono-num text-xs uppercase font-bold text-[var(--signal)]">{d.status}</span>
                  </div>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">{d.description}</p>
                  {d.status === 'open' && (
                    <div className="mt-2 flex gap-2">
                      <button type="button" onClick={() => void handleResolveDispute(d.id, 'resolved_farmer')} className="min-h-[40px] rounded-[2px] bg-[var(--accent)] px-3.5 text-xs font-bold text-[var(--accent-ink)]">Rule for Farmer</button>
                      <button type="button" onClick={() => void handleResolveDispute(d.id, 'resolved_buyer')} className="min-h-[40px] rounded-[2px] border border-[var(--border-strong)] px-3.5 text-xs font-bold text-[var(--text-primary)]">Rule for Buyer</button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <form onSubmit={handlePostAnnouncement} className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Megaphone size={18} className="text-[var(--accent-bright)]" />
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">Publish Market Advisory</h2>
            </div>
            <input required placeholder="Advisory title..." value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} className="min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]" />
            <textarea required rows={2} placeholder="Details for mandi participants..." value={annBody} onChange={(e) => setAnnBody(e.target.value)} className="w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-sm text-[var(--text-primary)]" />
            <button type="submit" className="min-h-[44px] rounded-[2px] bg-[var(--accent)] px-5 text-sm font-bold text-[var(--accent-ink)]">Broadcast Advisory</button>
          </form>
        </div>
      </div>

      {sysStatus && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8 rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
                System Health &amp; Free-Tier Telemetry ({sysStatus.environment})
              </h2>
              <span className="font-mono-num text-xs text-[var(--text-muted)]">
                DB Latency: {sysStatus.db?.latencyMs}ms / Brevo 24h: {sysStatus.quotas?.brevoSent24h}/{sysStatus.quotas?.brevoDailyLimit} ({sysStatus.quotas?.brevoUtilizationPct}%)
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
              {Object.entries(sysStatus.integrations || {}).map(([name, ok]) => (
                <div key={name} className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 flex items-center justify-between">
                  <span className="font-mono-num uppercase text-[var(--text-secondary)]">{name}</span>
                  <span className={`font-mono-num font-bold uppercase ${ok ? 'text-[var(--positive)]' : 'text-[var(--signal)]'}`}>
                    {ok ? 'LIVE' : 'STANDBY'}
                  </span>
                </div>
              ))}
            </div>
            {Array.isArray(sysStatus.missingOptionalConfig) && sysStatus.missingOptionalConfig.length > 0 && (
              <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 text-xs space-y-1">
                <p className="font-mono-num font-bold uppercase text-[var(--signal)]">Optional Production Upgrades Ready by Env Config:</p>
                {sysStatus.missingOptionalConfig.map((m: any) => (
                  <p key={m.key} className="text-[var(--text-muted)]"><strong className="font-mono-num text-[var(--text-primary)]">{m.key}:</strong> {m.effect}</p>
                ))}
              </div>
            )}
          </div>

          <form onSubmit={handleSaveSettings} className="lg:col-span-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">Platform Settings ({tickets.length} Support Tickets)</h2>
            <div>
              <label htmlFor="cfg-bps" className="font-mono-num block text-xs text-[var(--text-muted)]">Commission Basis Points (150 = 1.50%)</label>
              <input id="cfg-bps" type="number" min={0} max={1500} value={commissionBps} onChange={(e) => setCommissionBps(e.target.value)} className="font-mono-num mt-1 min-h-[42px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]" />
            </div>
            <div>
              <label htmlFor="cfg-ver" className="font-mono-num block text-xs text-[var(--text-muted)]">Min Supported App Version</label>
              <input id="cfg-ver" value={minAppVersion} onChange={(e) => setMinAppVersion(e.target.value)} className="font-mono-num mt-1 min-h-[42px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]" />
            </div>
            <button type="submit" className="min-h-[44px] w-full rounded-[2px] bg-[var(--accent)] px-4 text-xs font-bold uppercase tracking-wider text-[var(--accent-ink)]">
              Save Platform Policy
            </button>
          </form>
        </div>
      )}

      <div className="mt-6 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">Admin Audit Log ({logs.length})</h2>
        <div className="mt-3 border-y border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]">
          {logs.slice(0, 12).map((l) => (
            <div key={l.id} className="flex flex-wrap items-center justify-between px-2 py-2.5 text-xs">
              <span className="font-mono-num font-semibold text-[var(--text-primary)]">{l.action} / {l.target_type} ({l.target_id})</span>
              <span className="font-mono-num text-[var(--text-muted)]">{l.actor_name} / {new Date(l.created_at).toLocaleString()}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
