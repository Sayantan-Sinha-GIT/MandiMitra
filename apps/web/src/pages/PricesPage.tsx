import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BellRinging, Trash } from '@phosphor-icons/react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { apiFetch, formatInr } from '../lib/api';

export function PricesPage() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const axisTickColor = theme === 'dark' ? '#9E9689' : '#575047';
  const gridStroke = theme === 'dark' ? 'rgba(245,242,235,0.10)' : 'rgba(18,16,14,0.10)';
  const modalStroke = theme === 'dark' ? '#FF572E' : '#B82E0F';
  const modalFill = theme === 'dark' ? 'rgba(255,87,46,0.22)' : 'rgba(184,46,15,0.18)';
  const maxStroke = theme === 'dark' ? '#F2B830' : '#8A5600';
  const maxFill = theme === 'dark' ? 'rgba(242,184,48,0.10)' : 'rgba(138,86,0,0.08)';
  const minStroke = theme === 'dark' ? '#45D09E' : '#0F6E4A';
  const tooltipStyle =
    theme === 'dark'
      ? { backgroundColor: '#13110F', border: '1px solid rgba(255,87,46,0.45)', borderRadius: '2px', color: '#F5F2EB' }
      : { backgroundColor: '#FBF9F4', border: '1px solid rgba(184,46,15,0.45)', borderRadius: '2px', color: '#12100E' };

  const [crops, setCrops] = useState<any[]>([]);
  const [markets, setMarkets] = useState<any[]>([]);
  const [cropId, setCropId] = useState('crop-onion');
  const [marketId, setMarketId] = useState('');
  const [trendData, setTrendData] = useState<any>(null);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [alertDir, setAlertDir] = useState<'above' | 'below'>('above');
  const [alertMarketId, setAlertMarketId] = useState('mkt-lasalgaon');
  const [alertPrice, setAlertPrice] = useState('2600');
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    apiFetch<{ crops: any[] }>('/api/v1/catalog/crops').then((d) => setCrops(d.crops)).catch(() => {});
    apiFetch<{ markets: any[] }>('/api/v1/catalog/markets').then((d) => setMarkets(d.markets)).catch(() => {});
  }, []);

  const loadTrends = () => {
    const q = new URLSearchParams({ cropId });
    if (marketId) q.set('marketId', marketId);
    apiFetch(`/api/v1/prices/trends?${q.toString()}`).then(setTrendData).catch(() => {});
  };

  const loadAlerts = () => {
    if (!user) return;
    apiFetch<{ alerts: any[] }>('/api/v1/prices/alerts').then((d) => setAlerts(d.alerts)).catch(() => {});
  };

  useEffect(() => {
    loadTrends();
  }, [cropId, marketId]);

  useEffect(() => {
    loadAlerts();
  }, [user]);

  const handleCreateAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/v1/prices/alerts', {
        method: 'POST',
        body: JSON.stringify({
          cropId,
          marketId: alertMarketId,
          direction: alertDir,
          thresholdPrice: Number(alertPrice),
        }),
      });
      setStatusMsg('Price alert saved!');
      loadAlerts();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to save alert');
    }
  };

  const handleDeleteAlert = async (id: string) => {
    await apiFetch(`/api/v1/prices/alerts/${id}`, { method: 'DELETE' });
    loadAlerts();
  };

  const summary = trendData?.summary;

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-3 border-b border-[var(--border-strong)] pb-5 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold text-[var(--text-primary)] lg:text-4xl">
            Mandi Price Intelligence
          </h1>
          <p className="mt-1.5 text-sm text-[var(--text-muted)]">
            Explainable moving averages, percentile spreads, and fair price ranges with zero predictive black-box claims.
          </p>
        </div>
        {summary && (
          <div className="font-mono-num inline-flex items-center gap-2 rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold">
            <span className={`h-2 w-2 ${summary.isStale ? 'bg-[var(--signal)]' : 'bg-[var(--positive)]'}`} />
            <span className="text-[var(--text-primary)]">
              Data as of {summary.latestDate || 'N/A'} ({summary.sourceLabel})
            </span>
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="mt-6 grid grid-cols-1 gap-4 rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 sm:grid-cols-2">
        <div>
          <label htmlFor="price-crop" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Commodity
          </label>
          <select
            id="price-crop"
            value={cropId}
            onChange={(e) => setCropId(e.target.value)}
            className="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
          >
            {crops.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="price-market" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            APMC Market Scope
          </label>
          <select
            id="price-market"
            value={marketId}
            onChange={(e) => setMarketId(e.target.value)}
            className="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
          >
            <option value="">All Tracked Markets</option>
            {markets.map((m) => (
              <option key={m.id} value={m.id}>{m.name} ({m.state})</option>
            ))}
          </select>
        </div>
      </div>

      {/* Summary KPIs */}
      {summary && (
        <div className="mt-6 grid grid-cols-2 border border-[var(--border-strong)] bg-[var(--bg-surface)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)] lg:grid-cols-4">
          <div className="p-4">
            <p className="font-mono-num text-xs uppercase tracking-wider text-[var(--text-muted)]">Latest Modal Rate</p>
            <p className="font-mono-num mt-1 text-2xl font-bold text-[var(--accent-bright)]">
              {formatInr(summary.latestModalPrice)}/qtl
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              7d trend: {summary.change7dPct > 0 ? `+${summary.change7dPct}%` : `${summary.change7dPct}%`} ({summary.trendDirection})
            </p>
          </div>
          <div className="p-4">
            <p className="font-mono-num text-xs uppercase tracking-wider text-[var(--text-muted)]">7-Day / 30-Day SMA</p>
            <p className="font-mono-num mt-1 text-2xl font-bold text-[var(--text-primary)]">
              {formatInr(summary.sma7)} / {formatInr(summary.sma30)}
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">{summary.sampleCount} APMC records analyzed</p>
          </div>
          <div className="p-4">
            <p className="font-mono-num text-xs uppercase tracking-wider text-[var(--text-muted)]">Fair Range (P25 to P75)</p>
            <p className="font-mono-num mt-1 text-2xl font-bold text-[var(--text-primary)]">
              {formatInr(summary.fairPriceRange.low)} to {formatInr(summary.fairPriceRange.high)}
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">Midpoint {formatInr(summary.fairPriceRange.mid)}</p>
          </div>
          <div className="p-4">
            <p className="font-mono-num text-xs uppercase tracking-wider text-[var(--text-muted)]">Current Day Spread</p>
            <p className="font-mono-num mt-1 text-2xl font-bold text-[var(--text-primary)]">
              {summary.currentSpread.spreadPct}%
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              {formatInr(summary.currentSpread.min)} to {formatInr(summary.currentSpread.max)}
            </p>
          </div>
        </div>
      )}

      {/* Charts */}
      <motion.div
        initial={{ y: 18, scale: 0.985 }}
        animate={{ y: 0, scale: 1 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12"
      >
        <div className="lg:col-span-8 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">90-Day Modal Price &amp; Spread Band</h2>
          <div className="mt-4 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData?.series || []}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="date" tick={{ fill: axisTickColor, fontSize: 12 }} minTickGap={24} />
                <YAxis tick={{ fill: axisTickColor, fontSize: 12 }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Area type="monotone" dataKey="maxPrice" stroke={maxStroke} fill={maxFill} name="Max ₹/qtl" />
                <Area type="monotone" dataKey="modalPrice" stroke={modalStroke} fill={modalFill} name="Modal ₹/qtl" />
                <Area type="monotone" dataKey="minPrice" stroke={minStroke} fill="transparent" name="Min ₹/qtl" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          {summary && <p className="mt-3 text-xs text-[var(--text-muted)]">{summary.fairPriceRange.methodology}</p>}
        </div>

        <div className="lg:col-span-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">Monthly Seasonal Average</h2>
          <div className="mt-4 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary?.seasonalAverages || []}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="month" tick={{ fill: axisTickColor, fontSize: 12 }} />
                <YAxis tick={{ fill: axisTickColor, fontSize: 12 }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="avgModal" fill={modalStroke} radius={[2, 2, 0, 0]} name="Avg Modal ₹/qtl" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </motion.div>

      {/* Price Alerts */}
      <div className="mt-6 rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BellRinging size={20} className="text-[var(--accent-bright)]" />
            <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">Threshold Price Alerts</h2>
          </div>
          {!user && (
            <Link
              to="/auth?role=farmer"
              className="inline-flex min-h-[44px] items-center rounded-[2px] bg-[var(--accent)] px-5 text-sm font-bold text-[var(--accent-ink)]"
            >
              Sign In to Manage Price Alerts
            </Link>
          )}
        </div>

        {user && (
          <>
            <form onSubmit={handleCreateAlert} className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-4">
              <div>
                <label htmlFor="alert-mkt" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Market</label>
                <select
                  id="alert-mkt"
                  value={alertMarketId}
                  onChange={(e) => setAlertMarketId(e.target.value)}
                  className="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
                >
                  {markets.map((m) => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="alert-dir" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Condition</label>
                <select
                  id="alert-dir"
                  value={alertDir}
                  onChange={(e) => setAlertDir(e.target.value as any)}
                  className="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
                >
                  <option value="above">Crosses Above</option>
                  <option value="below">Drops Below</option>
                </select>
              </div>
              <div>
                <label htmlFor="alert-price" className="font-mono-num block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Target (₹/qtl)</label>
                <input
                  id="alert-price"
                  type="number"
                  required
                  min={100}
                  value={alertPrice}
                  onChange={(e) => setAlertPrice(e.target.value)}
                  className="font-mono-num mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  className="min-h-[44px] w-full rounded-[2px] bg-[var(--accent)] px-5 text-sm font-bold text-[var(--accent-ink)]"
                >
                  Create Price Alert
                </button>
              </div>
            </form>
            {statusMsg && <p className="mt-2 text-xs font-semibold text-[var(--accent-bright)]">{statusMsg}</p>}

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {alerts.map((a) => (
                <div key={a.id} className="flex items-center justify-between rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
                  <div>
                    <p className="text-sm font-semibold text-[var(--text-primary)]">{a.crop_name} / {a.market_name}</p>
                    <p className="font-mono-num text-xs text-[var(--accent-bright)]">
                      Alert {a.direction} {formatInr(a.threshold_price)}/qtl
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete alert ${a.id}`}
                    onClick={() => void handleDeleteAlert(a.id)}
                    className="flex h-10 w-10 items-center justify-center rounded-[2px] text-[var(--danger)] hover:bg-[var(--bg-surface)]"
                  >
                    <Trash size={16} />
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
