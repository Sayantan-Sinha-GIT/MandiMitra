import { Link } from 'react-router-dom';
import { AndroidLogo, ArrowRight, CheckCircle, Cpu, Database, Gavel, Truck } from '@phosphor-icons/react';
import { useAuth } from '../context/AuthContext';

export function DemoGuidePage() {
  const { authConfig } = useAuth();
  const apkUrl =
    authConfig?.apkDownloadUrl ||
    'https://github.com/Sayantan-Sinha-GIT/MandiMitra/releases/download/v1.0.0/mandimitra-v1.apk';

  const steps = [
    {
      num: 'STEP 01',
      title: 'Publish Produce from the Grading Yard',
      desc: 'Sign in as a Farmer or FPO lead to publish graded onion, tomato, or grain lots with reserve transparency and coarse district privacy.',
      to: '/farmer',
      cta: 'Open Farmer Console',
    },
    {
      num: 'STEP 02',
      title: 'Bid Live with Server Anti-Sniping Locks',
      desc: 'Open any closing auction room to place competitive bids over live SSE streams with atomic concurrency locks and automatic late-bid extensions.',
      to: '/auctions',
      cta: 'Open Live Auctions',
    },
    {
      num: 'STEP 03',
      title: 'Close Deals & Export PDF Receipts',
      desc: 'Accept full or split allocations, confirm direct UPI or NEFT settlement, unlock exact pickup gates, and download a PDF 1.4 invoice.',
      to: '/deals',
      cta: 'Open Deal Room',
    },
    {
      num: 'STEP 04',
      title: 'Pool Harvest Loads onto One Corridor Truck',
      desc: 'Use Load Pooling to combine compatible harvests on the Nashik to Vashi APMC corridor and split truck freight strictly by weight by distance.',
      to: '/logistics',
      cta: 'Open Load Pooler',
    },
  ];

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 lg:p-10">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <h1 className="font-display text-3xl font-bold text-[var(--text-primary)] md:text-4xl">
              MandiMitra Android App &amp; Exchange Workflows
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
              Install the compiled Flutter Android companion app with offline action queueing or explore each real-time exchange engine below.
            </p>
          </div>
          <a
            href={apkUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[2px] bg-[var(--accent)] px-6 text-sm font-bold text-[var(--accent-ink)] whitespace-nowrap hover:opacity-90"
          >
            <AndroidLogo size={20} weight="fill" />
            <span>Download Android APK (v1.0)</span>
          </a>
        </div>
      </div>

      <div className="mt-8 grid grid-cols-1 border border-[var(--border-strong)] bg-[var(--bg-surface)] divide-y md:grid-cols-2 md:divide-y-0 md:divide-x divide-[var(--border-subtle)]">
        {steps.map((s) => (
          <div key={s.num} className="flex flex-col justify-between border-b border-[var(--border-subtle)] p-6">
            <div>
              <span className="font-mono-num text-xs font-bold uppercase tracking-wider text-[var(--accent-bright)]">
                {s.num}
              </span>
              <h2 className="mt-2 font-display text-xl font-bold text-[var(--text-primary)]">{s.title}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">{s.desc}</p>
            </div>
            <div className="mt-5">
              <Link
                to={s.to}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-5 text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent-bright)]"
              >
                <span>{s.cta}</span>
                <ArrowRight size={16} />
              </Link>
            </div>
          </div>
        ))}
      </div>

      <section className="mt-10 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 lg:p-8">
        <h2 className="font-display text-2xl font-bold text-[var(--text-primary)]">Engineering Architecture</h2>
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: Gavel, title: 'Transactional Bidding', text: 'PostgreSQL SELECT ... FOR UPDATE row locks, idempotency keys, anti-sniping extensions, and partial multi-winner allocation.' },
            { icon: Database, title: 'Neon Cloud Postgres', text: 'Runs verified SQL migrations on Neon Serverless PostgreSQL with transactional deal, bid, and audit tables.' },
            { icon: Truck, title: 'Explainable Load Pooling', text: 'Zero paid routing APIs: Haversine + 1.28x corridor detour factor, perishability checks, and weight by distance cost split.' },
            { icon: Cpu, title: 'Brevo, Firebase & Flutter', text: 'Passwordless Brevo OTP + receipts, Firebase Google Sign-In, FCM push, and Flutter offline action queue.' },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
                <Icon size={22} className="text-[var(--accent-bright)]" weight="duotone" />
                <h3 className="mt-2 font-display text-base font-bold text-[var(--text-primary)]">{item.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">{item.text}</p>
              </div>
            );
          })}
        </div>
        <div className="mt-5 flex items-center gap-2 text-xs text-[var(--text-muted)]">
          <CheckCircle size={16} className="text-[var(--positive)]" weight="fill" />
          <span>Technical documentation (API, DATA_MODEL, BIDDING_RULES, LOAD_POOLING) is included in /docs/.</span>
        </div>
      </section>
    </div>
  );
}
