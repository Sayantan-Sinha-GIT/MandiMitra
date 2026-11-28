import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  CheckCircle,
  EnvelopeSimple,
  GoogleLogo,
  ShieldCheck,
  Trash,
  Warning,
} from '@phosphor-icons/react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { signInWithGooglePopup } from '../lib/firebase';

export function AuthPage() {
  const { user, authConfig, setSession, switchRole, refreshUser, logout } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const initialRoleParam = searchParams.get('role');
  const [email, setEmail] = useState(searchParams.get('email') || '');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<'farmer' | 'buyer' | 'transporter'>(
    initialRoleParam === 'farmer' || initialRoleParam === 'transporter' ? initialRoleParam : 'buyer'
  );
  const [district, setDistrict] = useState('Nashik');
  const [stateName, setStateName] = useState('Maharashtra');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [devOtpHint, setDevOtpHint] = useState('');
  const [kycNote, setKycNote] = useState('Aadhaar / APMC License Reference');
  const [sessions, setSessions] = useState<any[]>([]);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Editable profile fields when signed in
  const [profName, setProfName] = useState('');
  const [profPhone, setProfPhone] = useState('');
  const [profVillage, setProfVillage] = useState('');
  const [profDistrict, setProfDistrict] = useState('');
  const [profState, setProfState] = useState('');

  useEffect(() => {
    if (user) {
      setProfName(user.full_name || '');
      setProfPhone(user.phone || '');
      setProfVillage(user.village_or_hub || '');
      setProfDistrict(user.district || '');
      setProfState(user.state || '');
      apiFetch<{ sessions: any[] }>('/api/v1/auth/sessions')
        .then((d) => setSessions(d.sessions))
        .catch(() => {});
    }
  }, [user]);

  // Handle Brevo Magic Link callback cleanly on mount
  useEffect(() => {
    const magic = searchParams.get('magic');
    const qEmail = searchParams.get('email');
    if (magic && qEmail && !user) {
      setSubmitting(true);
      apiFetch<any>('/api/v1/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({ email: qEmail, magicToken: magic, role }),
      })
        .then((res) => {
          setSession(res.accessToken, res.refreshToken, res.user);
          navigate(`/${res.user.role}`, { replace: true });
        })
        .catch((err) => setError(err instanceof Error ? err.message : 'Magic link expired or invalid'))
        .finally(() => setSubmitting(false));
    }
  }, [searchParams, user, setSession, navigate, role]);

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setFeedback('');
    setSubmitting(true);
    try {
      const res = await apiFetch<any>('/api/v1/auth/otp/request', {
        method: 'POST',
        body: JSON.stringify({ email, fullName: fullName || undefined, role }),
      });
      setOtpSent(true);
      if (res.devOtpPreview) setDevOtpHint(res.devOtpPreview);
      setFeedback(
        res.delivered
          ? `Verification code sent via Brevo to ${email}. Check your inbox or click the sign-in link.`
          : `Verification code prepared (${res.provider}).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send verification code');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiFetch<any>('/api/v1/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({
          email,
          code: otpCode,
          role,
          fullName: fullName || undefined,
          district,
          state: stateName,
        }),
      });
      setSession(res.accessToken, res.refreshToken, res.user);
      navigate(`/${res.user.role}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid verification code');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setFeedback('');
    setSubmitting(true);
    try {
      const { idToken } = await signInWithGooglePopup();
      const res = await apiFetch<any>('/api/v1/auth/google', {
        method: 'POST',
        body: JSON.stringify({ idToken, role }),
      });
      setSession(res.accessToken, res.refreshToken, res.user);
      navigate(`/${res.user.role}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In could not be completed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setFeedback('');
    try {
      await apiFetch('/api/v1/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: profName,
          phone: profPhone,
          villageOrHub: profVillage,
          district: profDistrict,
          state: profState,
        }),
      });
      await refreshUser();
      setFeedback('Account profile updated cleanly!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile');
    }
  };

  const handleSwitchRole = async (targetRole: 'farmer' | 'buyer' | 'transporter' | 'admin') => {
    setError('');
    setFeedback('');
    try {
      const u = await switchRole(targetRole);
      setFeedback(`Active role switched to ${u.role}.`);
      navigate(`/${u.role}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Role switch not authorized');
    }
  };

  const handleSubmitKyc = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/api/v1/auth/verification/submit', {
        method: 'POST',
        body: JSON.stringify({ documentReference: kycNote }),
      });
      setFeedback('Verification document submitted to Admin KYC queue!');
      await refreshUser();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit KYC');
    }
  };

  const handleRevokeSession = async (sid: string) => {
    await apiFetch(`/api/v1/auth/sessions/${sid}`, { method: 'DELETE' });
    setSessions((prev) => prev.filter((s) => s.id !== sid));
  };

  const handleLogoutAll = async () => {
    await apiFetch('/api/v1/auth/logout-all', { method: 'POST' });
    await logout();
  };

  const handleExportData = async () => {
    const data = await apiFetch('/api/v1/auth/export');
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mandimitra-data-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setFeedback('DPDP personal data archive downloaded.');
  };

  const providers = authConfig?.providers;

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:col-span-6 space-y-6">
          <div className="rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6">
            <h1 className="font-display text-3xl font-bold text-[var(--text-primary)]">
              {user ? `Account: ${user.full_name}` : 'Sign In to MandiMitra'}
            </h1>
            <p className="mt-1.5 text-sm text-[var(--text-muted)]">
              {user
                ? 'Manage your verified mandi identity, location details, active devices, and role workspace.'
                : 'Authenticate via real Google Sign-In or passwordless email verification via Brevo.'}
            </p>

            {feedback && (
              <div className="mt-4 flex items-center gap-2 rounded-[2px] border border-[var(--border-accent)] bg-[var(--bg-elevated)] p-3 text-sm text-[var(--accent-bright)]">
                <CheckCircle size={18} weight="fill" className="shrink-0" />
                <span>{feedback}</span>
              </div>
            )}
            {error && (
              <div className="mt-4 flex items-center gap-2 rounded-[2px] border border-[var(--danger)]/50 bg-[var(--danger)]/10 p-3 text-sm text-[var(--danger)]">
                <Warning size={18} weight="fill" className="shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {!user ? (
              <div className="mt-5 space-y-5">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleGoogleSignIn()}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-6 text-sm font-bold text-[var(--text-primary)] hover:border-[var(--accent)] disabled:opacity-60"
                >
                  <GoogleLogo size={18} weight="bold" className="text-[var(--accent-bright)]" />
                  <span>{submitting ? 'Authenticating...' : 'Continue with Google'}</span>
                </button>

                <div className="flex items-center gap-3 text-xs uppercase tracking-wider text-[var(--text-muted)]">
                  <span className="h-[1px] flex-1 bg-[var(--border-subtle)]" />
                  <span className="font-mono-num">Or Email OTP via Brevo</span>
                  <span className="h-[1px] flex-1 bg-[var(--border-subtle)]" />
                </div>

                <form onSubmit={otpSent ? handleVerifyOtp : handleRequestOtp} className="space-y-3.5">
                  <div>
                    <label htmlFor="auth-email" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Email Address
                    </label>
                    <input
                      id="auth-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@domain.com"
                      className="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
                    />
                  </div>
                  {!otpSent && (
                    <>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label htmlFor="auth-name" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                            Full Name
                          </label>
                          <input
                            id="auth-name"
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            placeholder="Your full name"
                            className="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
                          />
                        </div>
                        <div>
                          <label htmlFor="auth-role" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                            Account Role
                          </label>
                          <select
                            id="auth-role"
                            value={role}
                            onChange={(e) => setRole(e.target.value as any)}
                            className="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
                          >
                            <option value="farmer">Farmer / FPO</option>
                            <option value="buyer">Buyer / Trader</option>
                            <option value="transporter">Transporter</option>
                          </select>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="auth-dist" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                            District / APMC
                          </label>
                          <input
                            id="auth-dist"
                            value={district}
                            onChange={(e) => setDistrict(e.target.value)}
                            className="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
                          />
                        </div>
                        <div>
                          <label htmlFor="auth-state" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                            State
                          </label>
                          <input
                            id="auth-state"
                            value={stateName}
                            onChange={(e) => setStateName(e.target.value)}
                            className="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
                          />
                        </div>
                      </div>
                    </>
                  )}

                  {otpSent && (
                    <div>
                      <label htmlFor="auth-otp" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        6-Digit Verification Code
                      </label>
                      <input
                        id="auth-otp"
                        required
                        maxLength={6}
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value)}
                        placeholder="Enter 6-digit code from email"
                        className="font-mono-num mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
                      />
                      {devOtpHint && (
                        <p className="mt-1.5 text-xs text-[var(--accent-bright)]">
                          Test OTP Preview: <strong className="font-mono-num">{devOtpHint}</strong>
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setOtpSent(false);
                          setOtpCode('');
                        }}
                        className="mt-2 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:underline"
                      >
                        Change email address
                      </button>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[2px] bg-[var(--accent)] px-6 text-sm font-bold text-[var(--accent-ink)] disabled:opacity-60"
                  >
                    <EnvelopeSimple size={18} weight="bold" />
                    <span>{otpSent ? 'Verify Code & Sign In' : 'Send Email OTP via Brevo'}</span>
                  </button>
                </form>
              </div>
            ) : (
              <div className="mt-5 space-y-6">
                <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 text-sm">
                  <p className="font-semibold text-[var(--text-primary)]">{user.email} ({user.role})</p>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    Tier: {user.verification_tier} / Status: {user.verification_status} / {user.district}, {user.state}
                  </p>
                </div>

                {/* Role Switcher */}
                <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
                  <p className="font-mono-num text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Switch Active Console Role
                  </p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {(['farmer', 'buyer', 'transporter', ...(user.adminCapable ? (['admin'] as const) : [])] as const).map(
                      (r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => void handleSwitchRole(r)}
                          className={`min-h-[40px] rounded-[2px] border px-3 text-xs font-bold uppercase tracking-wider ${
                            user.role === r
                              ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--accent)]'
                          }`}
                        >
                          {r}
                        </button>
                      )
                    )}
                  </div>
                </div>

                {/* Profile Editor */}
                <form onSubmit={handleSaveProfile} className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
                  <p className="font-mono-num text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Profile &amp; Regional Details
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="p-name" className="block text-xs text-[var(--text-muted)]">Full Name</label>
                      <input id="p-name" value={profName} onChange={(e) => setProfName(e.target.value)} className="mt-1 min-h-[42px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]" />
                    </div>
                    <div>
                      <label htmlFor="p-phone" className="block text-xs text-[var(--text-muted)]">Phone</label>
                      <input id="p-phone" value={profPhone} onChange={(e) => setProfPhone(e.target.value)} placeholder="+91..." className="mt-1 min-h-[42px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]" />
                    </div>
                    <div>
                      <label htmlFor="p-village" className="block text-xs text-[var(--text-muted)]">Village / Yard</label>
                      <input id="p-village" value={profVillage} onChange={(e) => setProfVillage(e.target.value)} className="mt-1 min-h-[42px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]" />
                    </div>
                    <div>
                      <label htmlFor="p-dist" className="block text-xs text-[var(--text-muted)]">District</label>
                      <input id="p-dist" value={profDistrict} onChange={(e) => setProfDistrict(e.target.value)} className="mt-1 min-h-[42px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]" />
                    </div>
                  </div>
                  <button type="submit" className="min-h-[42px] rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 text-xs font-bold uppercase tracking-wider text-[var(--text-primary)] hover:border-[var(--accent)]">
                    Save Profile
                  </button>
                </form>

                {/* KYC Submission */}
                <form onSubmit={handleSubmitKyc} className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
                  <label htmlFor="kyc-ref" className="flex items-center gap-2 text-xs font-semibold text-[var(--text-muted)]">
                    <ShieldCheck size={16} className="text-[var(--accent-bright)]" />
                    Submit / Update KYC Document Reference
                  </label>
                  <input
                    id="kyc-ref"
                    required
                    value={kycNote}
                    onChange={(e) => setKycNote(e.target.value)}
                    className="min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button type="submit" className="min-h-[44px] rounded-[2px] bg-[var(--accent)] px-5 text-sm font-bold text-[var(--accent-ink)]">
                      Submit for Verification
                    </button>
                    <button type="button" onClick={() => void logout()} className="min-h-[44px] rounded-[2px] border border-[var(--border-subtle)] px-5 text-sm font-semibold text-[var(--text-primary)]">
                      Sign Out
                    </button>
                    <button type="button" onClick={() => void handleLogoutAll()} className="min-h-[44px] rounded-[2px] border border-[var(--border-subtle)] px-4 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                      Sign Out Everywhere
                    </button>
                  </div>
                </form>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
                  <button type="button" onClick={() => void handleExportData()} className="min-h-[44px] rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 text-xs font-bold uppercase tracking-wider text-[var(--text-primary)] hover:border-[var(--accent)]">
                    Export My Data (JSON)
                  </button>
                  <Link to="/delete-account" className="min-h-[44px] inline-flex items-center rounded-[2px] border border-[var(--danger)]/50 px-4 text-xs font-bold uppercase tracking-wider text-[var(--danger)]">
                    Delete Account
                  </Link>
                </div>

                <div>
                  <h2 className="font-display text-base font-bold text-[var(--text-primary)]">Active Sessions ({sessions.length})</h2>
                  <div className="mt-2 border-y border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]">
                    {sessions.map((s) => (
                      <div key={s.id} className="flex items-center justify-between px-3 py-2 text-xs">
                        <span className="text-[var(--text-primary)]">{s.device_label} {s.is_current ? '(Current)' : ''}</span>
                        <button type="button" aria-label={`Revoke session ${s.id}`} onClick={() => void handleRevokeSession(s.id)} className="flex h-9 w-9 items-center justify-center rounded-[2px] text-[var(--danger)]">
                          <Trash size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Connected Production Infrastructure & Onboarding Guide */}
        <div className="lg:col-span-6 space-y-6">
          <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
            <h2 className="font-display text-2xl font-bold text-[var(--text-primary)]">
              Live Exchange Security &amp; Providers
            </h2>
            <p className="mt-1.5 text-sm text-[var(--text-muted)]">
              Accounts link automatically when verified emails match across Google Identity and Brevo OTP sessions.
            </p>

            <div className="mt-5 border-y border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]">
              {[
                {
                  label: 'Cloud Persistence',
                  detail: providers?.neonPostgres ? 'Neon PostgreSQL (AWS ap-southeast-1)' : 'Local PGlite PostgreSQL',
                  active: Boolean(providers?.neonPostgres),
                },
                {
                  label: 'Email OTP & Receipts',
                  detail: providers?.brevoEmail ? 'Brevo Transactional SMTP API Active' : 'Local Email Preview Mode',
                  active: Boolean(providers?.brevoEmail),
                },
                {
                  label: 'Google Sign-In',
                  detail: providers?.googleSignIn ? 'Firebase Authentication (Google OAuth)' : 'Not configured',
                  active: Boolean(providers?.googleSignIn),
                },
                {
                  label: 'Web Push Alerts',
                  detail: authConfig?.firebaseConfig?.vapidKey ? 'Firebase Cloud Messaging Ready' : 'In-App Notifications Active',
                  active: Boolean(authConfig?.firebaseConfig?.vapidKey),
                },
                {
                  label: 'Commercial Settlement',
                  detail: 'Non-Escrow Direct UPI, NEFT, or COD Confirmation Ledger',
                  active: true,
                },
              ].map((item) => (
                <div key={item.label} className="flex items-center justify-between gap-4 py-3.5">
                  <div>
                    <p className="font-display text-sm font-bold text-[var(--text-primary)]">{item.label}</p>
                    <p className="text-xs text-[var(--text-muted)]">{item.detail}</p>
                  </div>
                  <span
                    className={`font-mono-num rounded-[2px] border px-2.5 py-1 text-xs font-semibold uppercase ${
                      item.active
                        ? 'border-[var(--border-accent)] bg-[var(--bg-elevated)] text-[var(--accent-bright)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]'
                    }`}
                  >
                    {item.active ? 'Live' : 'Standby'}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {[
                { r: 'farmer' as const, t: 'Farmer / FPO', d: 'List produce lots and split collective shares' },
                { r: 'buyer' as const, t: 'Buyer / Trader', d: 'Bid live with fair price bands and PDF invoices' },
                { r: 'transporter' as const, t: 'Transporter', d: 'Post highway trucks and match pooled loads' },
              ].map((card) => (
                <button
                  key={card.r}
                  type="button"
                  onClick={() => setRole(card.r)}
                  className={`rounded-[2px] border p-3.5 text-left transition-colors ${
                    role === card.r
                      ? 'border-[var(--accent)] bg-[var(--bg-elevated)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-band)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <p className="font-mono-num text-xs font-bold uppercase text-[var(--accent-bright)]">{card.t}</p>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">{card.d}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
