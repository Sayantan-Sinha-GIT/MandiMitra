import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, BellRinging, Check } from '@phosphor-icons/react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { requestBrowserPushToken } from '../lib/firebase';

export function NotificationsPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<any[]>([]);
  const [prefs, setPrefs] = useState<any>(null);
  const [devices, setDevices] = useState<any[]>([]);
  const [fcmToken, setFcmToken] = useState('');
  const [pushFeedback, setPushFeedback] = useState('');
  const [pushError, setPushError] = useState('');

  const load = () => {
    if (!user) return;
    apiFetch<{ notifications: any[] }>('/api/v1/notifications').then((d) => setItems(d.notifications)).catch(() => {});
    apiFetch<{ preferences: any; devices: any[] }>('/api/v1/notifications/preferences')
      .then((d) => {
        setPrefs(d.preferences);
        setDevices(d.devices);
      })
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, [user]);

  const handleReadAll = async () => {
    await apiFetch('/api/v1/notifications/read-all', { method: 'POST' });
    load();
  };

  const handleTogglePref = async (key: string, value: boolean) => {
    await apiFetch('/api/v1/notifications/preferences', {
      method: 'PATCH',
      body: JSON.stringify({ [key]: value }),
    });
    load();
  };

  const handleEnableWebPush = async () => {
    setPushError('');
    setPushFeedback('');
    try {
      const token = await requestBrowserPushToken();
      await apiFetch('/api/v1/notifications/devices', {
        method: 'POST',
        body: JSON.stringify({ token, platform: 'web' }),
      });
      setPushFeedback('Browser Firebase Cloud Messaging token registered cleanly!');
      load();
    } catch (err) {
      setPushError(err instanceof Error ? err.message : 'Unable to register browser push');
    }
  };

  const handleRegisterDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fcmToken.trim()) return;
    await apiFetch('/api/v1/notifications/devices', {
      method: 'POST',
      body: JSON.stringify({ token: fcmToken.trim(), platform: 'web' }),
    });
    setFcmToken('');
    setPushFeedback('Device token registered!');
    load();
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h1 className="font-display text-3xl font-bold text-[var(--text-primary)]">Notification Center</h1>
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          Sign in to view live bid alerts, shipment milestones, and Brevo/FCM notification preferences.
        </p>
        <Link
          to="/auth"
          className="mt-6 inline-flex min-h-[46px] items-center rounded-[2px] bg-[var(--accent)] px-6 text-sm font-bold text-[var(--accent-ink)]"
        >
          Sign In to Continue
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-strong)] pb-5">
        <h1 className="font-display text-3xl font-bold text-[var(--text-primary)]">Notifications &amp; Alert Preferences</h1>
        <button type="button" onClick={() => void handleReadAll()} className="inline-flex min-h-[44px] items-center gap-2 rounded-[2px] bg-[var(--accent)] px-5 text-sm font-bold text-[var(--accent-ink)]">
          <Check size={16} weight="bold" />
          Mark All Read
        </button>
      </div>

      {pushFeedback && (
        <div className="mt-4 rounded-[2px] border border-[var(--border-accent)] bg-[var(--bg-surface)] p-3 text-sm text-[var(--accent-bright)]">
          {pushFeedback}
        </div>
      )}
      {pushError && (
        <div className="mt-4 rounded-[2px] border border-[var(--danger)]/50 bg-[var(--danger)]/10 p-3 text-sm text-[var(--danger)]">
          {pushError}
        </div>
      )}

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 border-y border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] bg-[var(--bg-surface)]">
          {items.map((n) => (
            <Link key={n.id} to={n.link_path || '/'} className={`block p-4 transition-colors ${n.read_at ? 'bg-[var(--bg-surface)]' : 'ring-1 ring-inset ring-[var(--accent)] bg-[var(--bg-elevated)]'}`}>
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span className="font-mono-num flex items-center gap-1.5 font-bold uppercase text-[var(--accent-bright)]">
                  <Bell size={14} weight="fill" />
                  {n.category}
                </span>
                <span className="font-mono-num">{new Date(n.created_at).toLocaleString()}</span>
              </div>
              <p className="mt-1 font-semibold text-[var(--text-primary)]">{n.title}</p>
              <p className="mt-0.5 text-sm text-[var(--text-muted)]">{n.body}</p>
            </Link>
          ))}
        </div>

        <div className="lg:col-span-5 space-y-5">
          {prefs && (
            <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">Push (FCM) &amp; Email (Brevo) Channels</h2>
              {([
                ['push_bids', 'FCM Push: New Bids & Outbid Alerts'],
                ['push_deals', 'FCM Push: Deal Confirmations'],
                ['push_logistics', 'FCM Push: Load Pooling & Shipments'],
                ['push_price_alerts', 'FCM Push: Mandi Price Thresholds'],
                ['email_deal_summary', 'Brevo Email: Deal Summary Receipts'],
                ['email_weekly_digest', 'Brevo Email: Weekly Mandi Digest'],
              ] as const).map(([key, label]) => (
                <label key={key} className="flex min-h-[40px] items-center justify-between gap-3 text-sm text-[var(--text-primary)]">
                  <span>{label}</span>
                  <input type="checkbox" checked={Boolean(prefs[key])} onChange={(e) => void handleTogglePref(key, e.target.checked)} className="h-5 w-5 accent-[var(--accent)]" />
                </label>
              ))}
            </div>
          )}

          <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">Registered Push Devices ({devices.length})</h2>
            <button
              type="button"
              onClick={() => void handleEnableWebPush()}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[2px] bg-[var(--accent)] px-5 text-sm font-bold text-[var(--accent-ink)]"
            >
              <BellRinging size={18} weight="bold" />
              <span>Enable Browser Web Push (FCM)</span>
            </button>
            <form onSubmit={handleRegisterDevice} className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
              <input value={fcmToken} onChange={(e) => setFcmToken(e.target.value)} placeholder="Or paste Android FCM token..." className="min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]" />
              <button type="submit" className="min-h-[42px] rounded-[2px] border border-[var(--border-strong)] px-4 text-xs font-bold uppercase tracking-wider text-[var(--accent-bright)]">Register Device Token</button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
