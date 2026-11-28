import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Bell, List, Moon, SignOut, Sun, X } from '@phosphor-icons/react';
import { useAuth } from '../context/AuthContext';
import { useLocale } from '../context/LocaleContext';
import { useTheme } from '../context/ThemeContext';
import { apiFetch } from '../lib/api';
import { BrandMark } from './BrandMark';

export function Navbar() {
  const { user, logout } = useAuth();
  const { locale, setLocale, t } = useLocale();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!user) {
      setUnreadCount(0);
      return;
    }
    apiFetch<{ unreadCount: number }>('/api/v1/notifications')
      .then((d) => setUnreadCount(d.unreadCount))
      .catch(() => {});
  }, [user, location.pathname]);

  const roleHome =
    user?.role === 'farmer'
      ? '/farmer'
      : user?.role === 'buyer'
        ? '/buyer'
        : user?.role === 'transporter'
          ? '/transporter'
          : user?.role === 'admin'
            ? '/admin'
            : '/auth';

  const navItems = [
    { to: '/auctions', label: t.nav.auctions },
    { to: '/prices', label: t.nav.prices },
    { to: '/logistics', label: t.nav.logistics },
    { to: '/deals', label: t.nav.deals },
    { to: '/mobile', label: t.nav.mobile },
  ];

  const cycleLocale = () => {
    setLocale(locale === 'en' ? 'hi' : locale === 'hi' ? 'bn' : 'en');
  };

  return (
    <header className="relative z-40 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
      <div className="h-[2px] w-full bg-[var(--accent)]" />
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-2 px-3 sm:px-5 lg:px-8">
        <Link
          to="/"
          className="flex shrink-0 items-center gap-2.5 text-[var(--text-primary)] whitespace-nowrap"
        >
          <BrandMark className="h-8 w-8" />
          <div className="flex flex-col leading-none">
            <span className="font-display text-lg font-bold tracking-tight">MandiMitra</span>
            <span className="font-mono-num hidden sm:block text-xs uppercase tracking-[0.1em] text-[var(--text-muted)]">
              APMC Exchange
            </span>
          </div>
        </Link>

        <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-6">
          {navItems.map((item) => {
            const active =
              location.pathname.startsWith(item.to) ||
              (item.to === '/mobile' && location.pathname.startsWith('/demo-guide'));
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`relative flex h-16 items-center whitespace-nowrap text-sm font-medium transition-colors ${
                  active
                    ? 'text-[var(--text-primary)] font-semibold'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span>{item.label}</span>
                {active && (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--accent)]" />
                )}
              </Link>
            );
          })}
          {user && (
            <Link
              to={roleHome}
              className={`relative flex h-16 items-center whitespace-nowrap text-sm font-semibold transition-colors ${
                location.pathname === roleHome
                  ? 'text-[var(--accent-bright)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--accent-bright)]'
              }`}
            >
              <span>{user.role.charAt(0).toUpperCase() + user.role.slice(1)} Console</span>
              {location.pathname === roleHome && (
                <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--accent)]" />
              )}
            </Link>
          )}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            id="locale-toggle"
            type="button"
            onClick={cycleLocale}
            aria-label={`Switch language (${locale.toUpperCase()})`}
            title="Switch Language: English / Hindi / Bengali"
            className="font-mono-num hidden sm:flex h-11 min-w-[44px] shrink-0 items-center justify-center rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-bold uppercase text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
          >
            {locale.toUpperCase()}
          </button>
          <button
            id="theme-toggle"
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
          >
            {theme === 'dark' ? <Sun size={18} weight="bold" /> : <Moon size={18} weight="bold" />}
          </button>

          {user ? (
            <>
              <Link
                to="/notifications"
                aria-label="Notifications"
                className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
              >
                <Bell size={18} weight="bold" />
                {unreadCount > 0 && (
                  <span className="font-mono-num absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-[2px] bg-[var(--signal)] px-1 text-xs font-bold text-[var(--signal-ink)]">
                    {unreadCount}
                  </span>
                )}
              </Link>
              <Link
                to="/auth"
                className="hidden sm:flex h-11 items-center gap-2 whitespace-nowrap rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-sm font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
              >
                <span className="h-2 w-2 bg-[var(--accent)]" />
                <span>{user.full_name.split(' ')[0]}</span>
              </Link>
              <button
                type="button"
                onClick={() => void logout()}
                aria-label="Sign out"
                title="Sign out"
                className="hidden sm:flex h-11 w-11 items-center justify-center rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              >
                <SignOut size={18} />
              </button>
            </>
          ) : (
            <Link
              to="/auth"
              className="flex h-11 shrink-0 items-center whitespace-nowrap rounded-[2px] bg-[var(--accent)] px-4 text-xs sm:text-sm font-bold text-[var(--accent-ink)] transition-opacity hover:opacity-90"
            >
              Sign In
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="flex lg:hidden h-11 w-11 shrink-0 items-center justify-center rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
          >
            {mobileOpen ? <X size={20} /> : <List size={20} />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="lg:hidden border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-4">
          <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
            {navItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="flex min-h-[44px] items-center justify-between py-2.5 text-sm font-semibold text-[var(--text-primary)]"
              >
                <span>{item.label}</span>
              </Link>
            ))}
            {user && (
              <Link
                to={roleHome}
                className="flex min-h-[44px] items-center justify-between py-2.5 text-sm font-bold text-[var(--accent-bright)]"
              >
                <span>Open {user.role} Console</span>
              </Link>
            )}
          </div>

          {!user && (
            <div className="mt-4 grid grid-cols-2 gap-2">
              <Link
                to="/auth?role=farmer"
                className="flex min-h-[44px] items-center justify-center rounded-[2px] bg-[var(--accent)] px-3 text-xs font-bold uppercase tracking-wider text-[var(--accent-ink)]"
              >
                Sell Produce
              </Link>
              <Link
                to="/auth?role=buyer"
                className="flex min-h-[44px] items-center justify-center rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]"
              >
                Buy &amp; Bid
              </Link>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
