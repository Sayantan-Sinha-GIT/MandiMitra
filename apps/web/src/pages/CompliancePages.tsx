import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle, Lifebuoy, ShieldCheck, Trash, Warning } from '@phosphor-icons/react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';

function LegalShell({
  kicker,
  title,
  updated,
  children,
}: {
  kicker: string;
  title: string;
  updated: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="border-b border-[var(--border-strong)] pb-6">
        <p className="font-mono-num text-xs font-bold uppercase tracking-[0.12em] text-[var(--accent-bright)]">
          {kicker}
        </p>
        <h1 className="mt-2 font-display text-3xl font-bold text-[var(--text-primary)] md:text-4xl">{title}</h1>
        <p className="font-mono-num mt-2 text-xs text-[var(--text-muted)]">Effective Date: {updated} / Version v1.0</p>
      </div>
      <div className="mt-8 space-y-6 text-sm leading-relaxed text-[var(--text-secondary)]">{children}</div>
      <div className="mt-10 flex flex-wrap gap-3 border-t border-[var(--border-subtle)] pt-6 text-xs">
        <Link to="/privacy" className="min-h-[44px] inline-flex items-center border border-[var(--border-subtle)] px-4 font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]">Privacy Policy</Link>
        <Link to="/terms" className="min-h-[44px] inline-flex items-center border border-[var(--border-subtle)] px-4 font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]">Terms of Trade</Link>
        <Link to="/refunds" className="min-h-[44px] inline-flex items-center border border-[var(--border-subtle)] px-4 font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]">Refunds &amp; Disputes</Link>
        <Link to="/delete-account" className="min-h-[44px] inline-flex items-center border border-[var(--border-subtle)] px-4 font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]">Data Deletion</Link>
        <Link to="/help" className="min-h-[44px] inline-flex items-center border border-[var(--border-subtle)] px-4 font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]">Help &amp; Support</Link>
      </div>
    </div>
  );
}

export function PrivacyPolicyPage() {
  return (
    <LegalShell kicker="INDIA DPDP ACT 2023 COMPLIANCE" title="Privacy Notice &amp; Data Rights" updated="2026-11-28">
      <div className="rounded-[2px] border border-[var(--border-accent)] bg-[var(--bg-surface)] p-4 text-xs text-[var(--text-muted)]">
        Draft Standard Policy Disclosure: Prepared for platform transparency under India&apos;s Digital Personal Data Protection Act, 2023 (DPDP Act). Have legal counsel review before regulated scale launch.
      </div>
      <section className="space-y-2">
        <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">1. Purpose Limitation &amp; Minimal Collection</h2>
        <p>MandiMitra collects only the profile data required to operate live produce auctions, buyer demand matching, fair mandi price alerts, and pooled freight coordination: name, verified email or phone, coarse APMC district/village coordinates, role, and optional KYC reference notes.</p>
      </section>
      <section className="space-y-2">
        <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">2. Coarse Location Privacy &amp; Contact Gating</h2>
        <p>Exact farm pickup gates, phone numbers, and counterparty email addresses stay masked until both farmer and buyer confirm commercial deal terms. Verification document URLs are purged from user records upon completed moderator review.</p>
      </section>
      <section className="space-y-2">
        <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">3. Data Principal Rights (Access, Correction, Erasure)</h2>
        <p>Signed-in users may export all personal records as machine-readable JSON or trigger immediate account anonymization and session revocation from Account settings or the <Link to="/delete-account" className="font-semibold text-[var(--accent-bright)] underline">Public Deletion Request</Link> page. Grievance Officer contact: <span className="font-mono-num">srimantasutapa123@gmail.com</span>.</p>
      </section>
    </LegalShell>
  );
}

export function TermsPage() {
  return (
    <LegalShell kicker="MARKETPLACE RULES" title="Terms of Service &amp; Produce Quality Standards" updated="2026-11-28">
      <section className="space-y-2">
        <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">1. Accurate Commodity Grades &amp; Anti-Collusion</h2>
        <p>Sellers warrant lot grade, weight unit, harvest date, and non-prohibited agricultural status. Self-bidding, FPO-member bid inflation, and rapid cross-account ping-pong bidding are rejected automatically by server controls.</p>
      </section>
      <section className="space-y-2">
        <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">2. Anti-Sniping, Commission &amp; Settlement Mode</h2>
        <p>Bids submitted inside the closing anti-sniping window automatically extend auction close time. Applicable platform commission basis points and settlement mode (Razorpay Gateway or Direct Off-Platform UPI/NEFT) are displayed transparently prior to deal confirmation.</p>
      </section>
      <section className="space-y-2">
        <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">3. Prohibited Items &amp; APMC Alignment</h2>
        <p>Prohibited substances, hazardous agro-chemicals without license, and non-agricultural goods are barred. Participants remain responsible for applicable APMC mandi cess, GST, or inter-state e-Way bill obligations where required by law.</p>
      </section>
    </LegalShell>
  );
}

export function RefundsPolicyPage() {
  return (
    <LegalShell kicker="SETTLEMENT &amp; MEDIATION" title="Refund, Cancellation &amp; Dispute Policy" updated="2026-11-28">
      <section className="space-y-2">
        <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">1. Gateway-Protected vs Direct Off-Platform Deals</h2>
        <p>When Razorpay payment protection is active on a deal, buyer funds are captured against an idempotent order and released upon mutually confirmed delivery or moderator dispute resolution. When a deal settles via direct off-platform UPI/Bank Transfer/COD, MandiMitra records confirmations and invoices without holding custody of funds.</p>
      </section>
      <section className="space-y-2">
        <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">2. Short-Quantity &amp; Quality Mismatch Claims</h2>
        <p>Deal parties may open a dispute with weighbridge or lot inspection evidence within the pickup confirmation window. Moderators log immutable resolution outcomes affecting counterparty reputation and gateway refund actions where funds are held.</p>
      </section>
    </LegalShell>
  );
}

export function DeleteAccountPage() {
  const { user, logout } = useAuth();
  const [confirmPhrase, setConfirmPhrase] = useState('');
  const [email, setEmail] = useState('');
  const [reason, setReason] = useState('No longer need my MandiMitra account.');
  const [status, setStatus] = useState('');
  const [err, setErr] = useState('');

  const handleSelfDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setStatus('');
    try {
      await apiFetch('/api/v1/auth/account', {
        method: 'DELETE',
        body: JSON.stringify({ confirmPhrase }),
      });
      await logout();
      setStatus('Your MandiMitra account has been permanently anonymized, device tokens deleted, and all sessions revoked.');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Unable to delete account');
    }
  };

  const handlePublicRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setStatus('');
    try {
      const res = await apiFetch<{ id: string }>('/api/v1/support/tickets', {
        method: 'POST',
        body: JSON.stringify({
          email,
          category: 'account_deletion',
          subject: 'Public Data & Account Deletion Request',
          message: reason,
        }),
      });
      setStatus(`Deletion request ticket ${res.id} recorded and emailed for identity verification.`);
      setEmail('');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Unable to submit request');
    }
  };

  return (
    <LegalShell kicker="ACCOUNT ERASURE &amp; PLAY STORE COMPLIANCE" title="Request Account &amp; Data Deletion" updated="2026-11-28">
      {status && (
        <div className="flex items-center gap-2 rounded-[2px] border border-[var(--border-accent)] bg-[var(--bg-surface)] p-4 text-sm text-[var(--accent-bright)]">
          <CheckCircle size={18} weight="fill" />
          <span>{status}</span>
        </div>
      )}
      {err && (
        <div className="flex items-center gap-2 rounded-[2px] border border-[var(--danger)]/50 bg-[var(--danger)]/10 p-4 text-sm text-[var(--danger)]">
          <Warning size={18} weight="fill" />
          <span>{err}</span>
        </div>
      )}

      {user ? (
        <form onSubmit={handleSelfDelete} className="rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 space-y-4">
          <div className="flex items-center gap-2 text-[var(--danger)]">
            <Trash size={18} weight="bold" />
            <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">Immediate Self-Service Deletion ({user.email})</h2>
          </div>
          <p className="text-sm text-[var(--text-muted)]">
            Permanently redacts personal email, phone, location, Google link, push tokens, and active sessions while retaining anonymized tax/deal ledger compliance identifiers.
          </p>
          <label htmlFor="del-phrase" className="font-mono-num block text-xs font-bold uppercase text-[var(--text-muted)]">
            Type DELETE to confirm permanent erasure
          </label>
          <input
            id="del-phrase"
            required
            value={confirmPhrase}
            onChange={(e) => setConfirmPhrase(e.target.value)}
            placeholder="DELETE"
            className="min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
          />
          <button type="submit" className="min-h-[44px] rounded-[2px] bg-[var(--danger)] px-6 text-sm font-bold text-white">
            Permanently Delete Account
          </button>
        </form>
      ) : (
        <form onSubmit={handlePublicRequest} className="rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 space-y-4">
          <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">Submit Public Deletion Request (Not Signed In)</h2>
          <p className="text-sm text-[var(--text-muted)]">
            If you cannot sign in on web or Android, submit your registered email below or sign in at <Link to="/auth" className="text-[var(--accent-bright)] underline">/auth</Link> for instant one-click erasure.
          </p>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Registered email address"
            className="min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
          />
          <textarea
            required
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-sm text-[var(--text-primary)]"
          />
          <button type="submit" className="min-h-[44px] rounded-[2px] bg-[var(--accent)] px-6 text-sm font-bold text-[var(--accent-ink)]">
            Submit Deletion Request
          </button>
        </form>
      )}
    </LegalShell>
  );
}

export function HelpSupportPage() {
  const { user } = useAuth();
  const [email, setEmail] = useState(user?.email || '');
  const [category, setCategory] = useState<'support' | 'bug' | 'feedback'>('support');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [done, setDone] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setDone('');
    try {
      const res = await apiFetch<{ id: string }>('/api/v1/support/tickets', {
        method: 'POST',
        body: JSON.stringify({
          email: email || user?.email,
          category,
          subject,
          message,
          diagnostics: { path: window.location.pathname, ua: navigator.userAgent.slice(0, 120) },
        }),
      });
      setDone(`Support ticket ${res.id} logged and confirmation dispatched via Brevo.`);
      setSubject('');
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit support ticket');
    }
  };

  return (
    <LegalShell kicker="HELP CENTER &amp; DIAGNOSTICS" title="MandiMitra Help &amp; Report a Problem" updated="2026-11-28">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {[
          {
            q: 'How does anti-sniping protect auction sellers and buyers?',
            a: 'Any bid arriving in the closing window extends closes_at using the server clock only, never client device time, up to the configured max extensions.',
          },
          {
            q: 'When are exact pickup gates and phone numbers revealed?',
            a: 'Listings show coarse village/district locations publicly. Exact addresses and phone numbers unlock only after both buyer and farmer confirm deal terms.',
          },
          {
            q: 'How is shared corridor truck freight calculated?',
            a: 'Base stop fees split evenly, and remaining highway line-haul splits proportionally by quintals multiplied by kilometers hauled.',
          },
          {
            q: 'Where are official APMC rates sourced from?',
            a: 'MandiMitra displays explicit Data-as-of dates alongside 7d/30d moving averages and P25-P75 spreads, syncing with data.gov.in Agmarknet when API credentials are active.',
          },
        ].map((faq) => (
          <div key={faq.q} className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <h2 className="font-display text-base font-bold text-[var(--text-primary)]">{faq.q}</h2>
            <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">{faq.a}</p>
          </div>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Lifebuoy size={20} className="text-[var(--accent-bright)]" weight="bold" />
          <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">Contact Support / Report a Problem</h2>
        </div>
        {done && (
          <div className="flex items-center gap-2 rounded-[2px] border border-[var(--border-accent)] bg-[var(--bg-elevated)] p-3 text-xs text-[var(--accent-bright)]">
            <CheckCircle size={16} weight="fill" />
            <span>{done}</span>
          </div>
        )}
        {error && (
          <div className="flex items-center gap-2 rounded-[2px] border border-[var(--danger)]/50 bg-[var(--danger)]/10 p-3 text-xs text-[var(--danger)]">
            <ShieldCheck size={16} weight="fill" />
            <span>{error}</span>
          </div>
        )}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Your email address"
            className="min-h-[44px] rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
          />
          <select
            aria-label="Ticket category"
            value={category}
            onChange={(e) => setCategory(e.target.value as any)}
            className="min-h-[44px] rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
          >
            <option value="support">Account &amp; Trade Support</option>
            <option value="bug">Report a Technical Bug</option>
            <option value="feedback">Product Feedback</option>
          </select>
        </div>
        <input
          required
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          placeholder="Short summary..."
          className="min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
        />
        <textarea
          required
          rows={4}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Describe your question or issue. Non-sensitive route diagnostics attach automatically."
          className="w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-sm text-[var(--text-primary)]"
        />
        <button type="submit" className="min-h-[44px] rounded-[2px] bg-[var(--accent)] px-6 text-sm font-bold text-[var(--accent-ink)]">
          Send Support Request
        </button>
      </form>
    </LegalShell>
  );
}
