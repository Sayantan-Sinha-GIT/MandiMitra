import { Link } from 'react-router-dom';
import { BrandMark } from './BrandMark';

export function Footer() {
  return (
    <footer className="border-t-2 border-[var(--border-strong)] bg-[var(--bg-surface)]">
      <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          <div className="md:col-span-6 space-y-3">
            <div className="flex items-center gap-3">
              <BrandMark className="h-8 w-8" />
              <div>
                <span className="font-display text-xl font-bold text-[var(--text-primary)]">MandiMitra</span>
                <p className="font-mono-num text-xs uppercase tracking-[0.12em] text-[var(--text-muted)]">
                  Deccan Produce Exchange
                </p>
              </div>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-[var(--text-muted)]">
              Transparent farmer-to-buyer produce auctions, explainable APMC mandi price intelligence, and weight-by-distance pooled freight across India.
            </p>
            <p className="rounded-[2px] border border-[var(--border-accent)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-muted)]">
              Non-Escrow Notice: MandiMitra records commercial terms, counterparty confirmations, and receipts while funds settle directly off-platform.
            </p>
            <div className="mt-4 flex flex-wrap gap-4 text-xs text-[var(--text-muted)]">
              <Link to="/privacy" className="hover:text-[var(--text-primary)] hover:underline">Privacy (DPDP)</Link>
              <Link to="/terms" className="hover:text-[var(--text-primary)] hover:underline">Terms of Trade</Link>
              <Link to="/refunds" className="hover:text-[var(--text-primary)] hover:underline">Refunds &amp; Disputes</Link>
              <Link to="/delete-account" className="hover:text-[var(--text-primary)] hover:underline">Data Deletion</Link>
              <Link to="/help" className="hover:text-[var(--text-primary)] hover:underline">Help &amp; Support</Link>
            </div>
          </div>

          <div className="md:col-span-3">
            <h3 className="font-mono-num text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
              Marketplace Floors
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-[var(--text-muted)]">
              <li><Link to="/auctions" className="hover:text-[var(--text-primary)] hover:underline">Live Produce Auctions</Link></li>
              <li><Link to="/prices" className="hover:text-[var(--text-primary)] hover:underline">Mandi Price Intelligence</Link></li>
              <li><Link to="/logistics" className="hover:text-[var(--text-primary)] hover:underline">Load Pooling &amp; Freight</Link></li>
              <li><Link to="/deals" className="hover:text-[var(--text-primary)] hover:underline">Deals &amp; PDF Receipts</Link></li>
            </ul>
          </div>

          <div className="md:col-span-3">
            <h3 className="font-mono-num text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
              Consoles &amp; Mobile
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-[var(--text-muted)]">
              <li><Link to="/farmer" className="hover:text-[var(--text-primary)] hover:underline">Farmer / FPO Console</Link></li>
              <li><Link to="/buyer" className="hover:text-[var(--text-primary)] hover:underline">Buyer Demands &amp; Desk</Link></li>
              <li><Link to="/transporter" className="hover:text-[var(--text-primary)] hover:underline">Transporter Fleet</Link></li>
              <li><Link to="/admin" className="hover:text-[var(--text-primary)] hover:underline">System Status &amp; Admin</Link></li>
              <li><Link to="/mobile" className="hover:text-[var(--text-primary)] hover:underline">Android App &amp; APK</Link></li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-3 border-t border-[var(--border-subtle)] pt-6 text-xs text-[var(--text-muted)] sm:flex-row sm:items-center sm:justify-between">
          <span>MandiMitra Agricultural Produce Exchange: Neon Postgres, Cloudflare Workers &amp; Flutter Android</span>
          <span className="font-mono-num uppercase tracking-wider">Direct APMC Ledger / Brevo + Firebase Verified</span>
        </div>
      </div>
    </footer>
  );
}
