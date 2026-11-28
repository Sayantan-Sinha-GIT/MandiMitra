import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { AnimatePresence, motion } from 'motion/react';
import {
  AndroidLogo,
  ArrowRight,
  ArrowUpRight,
  ChartLineUp,
  CheckCircle,
  Gavel,
  ShieldCheck,
  Truck,
  UsersThree,
} from '@phosphor-icons/react';
import {
  calculatePooledCostSplit,
  type LoadRequestModel,
  type TransporterRouteModel,
} from '@mandimitra/domain';
import { CountdownBadge } from '../components/CountdownBadge';
import { HeroTopographyCanvas } from '../components/HeroTopographyCanvas';
import { useAuth } from '../context/AuthContext';
import { apiFetch, formatInr } from '../lib/api';

gsap.registerPlugin(ScrollTrigger);

interface ListingSummary {
  id: string;
  crop_name: string;
  variety: string;
  grade: string;
  quantity: number;
  available_qty: number;
  unit: string;
  pickup_district: string;
  pickup_state: string;
  sale_mode: string;
  reserve_price: number;
  current_highest_bid: number | null;
  status: string;
  closes_at: string;
  bid_count: number;
  farmer_name: string;
  farmer_verified_tier: string;
  photos: string[];
}

export function HomePage() {
  const { user } = useAuth();
  const pageRef = useRef<HTMLDivElement | null>(null);
  const heroFrameRef = useRef<HTMLDivElement | null>(null);
  const directorSectionRef = useRef<HTMLElement | null>(null);

  const [listings, setListings] = useState<ListingSummary[]>([]);
  const [announcements, setAnnouncements] = useState<
    Array<{ id: string; title: string; body: string; severity: string }>
  >([]);
  const [spotlightId, setSpotlightId] = useState<string>('');
  const [activeChapter, setActiveChapter] = useState<number>(0);
  const [activeRole, setActiveRole] = useState<'farmer' | 'buyer' | 'transporter' | 'admin'>('farmer');
  const [myLoadQtl, setMyLoadQtl] = useState(22);
  const [coLoadQtl, setCoLoadQtl] = useState(26);

  useEffect(() => {
    apiFetch<{ listings: ListingSummary[] }>('/api/v1/listings?status=live')
      .then((d) => {
        const sliced = d.listings.slice(0, 4);
        setListings(sliced);
        if (sliced[0]) setSpotlightId(sliced[0].id);
      })
      .catch(() => {});
    apiFetch<{ announcements: Array<{ id: string; title: string; body: string; severity: string }> }>(
      '/api/v1/announcements'
    )
      .then((d) => setAnnouncements(d.announcements))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const pageEl = pageRef.current;
    if (!pageEl) return;

    const mm = gsap.matchMedia();

    // Movement 1-6: Core Motion Choreography (opacity always stays 1)
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      // 1A. Hero curtain entrance + vermilion laser rule
      gsap.fromTo(
        '.hero-reveal-line',
        { clipPath: 'inset(0% 0% 35% 0%)', y: 26 },
        { clipPath: 'inset(0% 0% 0% 0%)', y: 0, duration: 0.8, stagger: 0.08, ease: 'power4.out' }
      );
      gsap.fromTo(
        '.hero-accent-rule',
        { scaleX: 0 },
        { scaleX: 1, duration: 0.9, ease: 'power3.out' }
      );

      // 1B. Hero scroll divergence & 3D push-in
      gsap.to('.hero-left-col', {
        y: -36,
        scale: 0.975,
        ease: 'none',
        scrollTrigger: {
          trigger: '.hero-section',
          start: 'top top',
          end: 'bottom top',
          scrub: 0.5,
        },
      });
      gsap.to('.hero-photo-parallax', {
        yPercent: -6,
        scale: 1.12,
        ease: 'none',
        scrollTrigger: {
          trigger: '.hero-section',
          start: 'top top',
          end: 'bottom top',
          scrub: 0.5,
        },
      });
      gsap.fromTo(
        '.hero-cinema-frame',
        { transformPerspective: 1200, rotateY: -2.5, rotateX: 1.5 },
        {
          rotateY: 1,
          rotateX: -2.5,
          y: -18,
          ease: 'none',
          scrollTrigger: {
            trigger: '.hero-section',
            start: 'top top',
            end: 'bottom top',
            scrub: 0.6,
          },
        }
      );

      // 2. Opposing Dual-Track Scroll-Velocity Ribbon
      gsap.fromTo(
        '.kinetic-track-left',
        { xPercent: 0 },
        {
          xPercent: -18,
          ease: 'none',
          scrollTrigger: {
            trigger: '.kinetic-ribbon',
            start: 'top bottom',
            end: 'bottom top',
            scrub: 0.35,
          },
        }
      );
      gsap.fromTo(
        '.kinetic-track-right',
        { xPercent: -15 },
        {
          xPercent: 4,
          ease: 'none',
          scrollTrigger: {
            trigger: '.kinetic-ribbon',
            start: 'top bottom',
            end: 'bottom top',
            scrub: 0.35,
          },
        }
      );

      // 3. Band 2: 3D Perspective Rise + Shutter Reveal on Spotlight Stage
      gsap.fromTo(
        '.spotlight-stage',
        { transformPerspective: 1400, rotateX: 8, scale: 0.93, y: 36 },
        {
          rotateX: 0,
          scale: 1,
          y: 0,
          ease: 'none',
          scrollTrigger: {
            trigger: '.broadsheet-section',
            start: 'top 90%',
            end: 'top 35%',
            scrub: 0.55,
          },
        }
      );

      // 5. Band 4: 3D Perspective Workbench Tilt-Out
      gsap.fromTo(
        '.pooling-workbench',
        { transformPerspective: 1400, rotateX: 7, scale: 0.94, y: 34 },
        {
          rotateX: 0,
          scale: 1,
          y: 0,
          ease: 'none',
          scrollTrigger: {
            trigger: '.pooling-workbench',
            start: 'top 92%',
            end: 'top 40%',
            scrub: 0.6,
          },
        }
      );

      // 6. Band 5: Staggered Switchboard Row Sweep
      gsap.fromTo(
        '.switchboard-row',
        { x: -28 },
        {
          x: 0,
          stagger: 0.08,
          ease: 'none',
          scrollTrigger: {
            trigger: '.switchboard-section',
            start: 'top 88%',
            end: 'top 42%',
            scrub: 0.55,
          },
        }
      );
    });

    // Movement 1C & Movement 4 Desktop-Only Interactive/Sticky Director Stage
    mm.add('(min-width: 1024px) and (pointer: fine) and (prefers-reduced-motion: no-preference)', () => {
      const frame = heroFrameRef.current;
      let cleanPointer: (() => void) | undefined;

      if (frame) {
        const rotY = gsap.quickTo(frame, 'rotateY', { duration: 0.45, ease: 'power3.out' });
        const rotX = gsap.quickTo(frame, 'rotateX', { duration: 0.45, ease: 'power3.out' });
        gsap.set(frame, { transformPerspective: 1200 });

        const onMove = (e: PointerEvent) => {
          const r = frame.getBoundingClientRect();
          const nx = ((e.clientX - r.left) / Math.max(1, r.width) - 0.5) * 2;
          const ny = ((e.clientY - r.top) / Math.max(1, r.height) - 0.5) * 2;
          rotY(nx * 3.5);
          rotX(-ny * 3.0);
        };
        const onLeave = () => {
          rotY(0);
          rotX(0);
        };
        frame.addEventListener('pointermove', onMove, { passive: true });
        frame.addEventListener('pointerleave', onLeave);
        cleanPointer = () => {
          frame.removeEventListener('pointermove', onMove);
          frame.removeEventListener('pointerleave', onLeave);
        };
      }

      // Movement 4: Scrubbed Sticky Split-Screen Cinema Director Stage
      const beats = gsap.utils.toArray<HTMLElement>('.director-beat');
      beats.forEach((beat, idx) => {
        ScrollTrigger.create({
          trigger: beat,
          start: 'top 56%',
          end: 'bottom 44%',
          onEnter: () => setActiveChapter(idx),
          onEnterBack: () => setActiveChapter(idx),
        });

        if (idx > 0) {
          const layer = `.director-layer-${idx}`;
          const img = `.director-img-${idx}`;
          gsap.fromTo(
            layer,
            { clipPath: 'inset(100% 0% 0% 0%)' },
            {
              clipPath: 'inset(0% 0% 0% 0%)',
              ease: 'none',
              scrollTrigger: {
                trigger: beat,
                start: 'top 80%',
                end: 'top 25%',
                scrub: 0.5,
              },
            }
          );
          gsap.fromTo(
            img,
            { scale: 1.18 },
            {
              scale: 1.02,
              ease: 'none',
              scrollTrigger: {
                trigger: beat,
                start: 'top 85%',
                end: 'bottom 20%',
                scrub: 0.55,
              },
            }
          );
        }
      });

      return () => {
        if (cleanPointer) cleanPointer();
      };
    });

    return () => mm.revert();
  }, [listings.length]);

  const livePoolingDemo = useMemo(() => {
    const now = Date.now();
    const route: TransporterRouteModel = {
      id: 'sim-route',
      transporterId: 'tr-1',
      origin: { lat: 20.0059, lng: 73.79, label: 'Nashik Hub' },
      destination: { lat: 19.076, lng: 72.999, label: 'Vashi APMC Mumbai' },
      departureWindowStartMs: now,
      departureWindowEndMs: now + 24 * 3600_000,
      totalCapacityQuintals: 100,
      availableCapacityQuintals: 100,
      vehicleType: '10T Refrigerated Reefer',
      refrigerated: true,
      baseFeeInr: 4500,
      ratePerKmInr: 34,
      stopFeeInr: 650,
    };
    const loads: LoadRequestModel[] = [
      {
        id: 'sim-a',
        requesterId: 'farmer-a',
        cropName: 'Red Onion',
        perishable: false,
        quantityQuintals: myLoadQtl,
        pickup: { lat: 20.145, lng: 74.24, label: 'Lasalgaon' },
        drop: { lat: 19.076, lng: 72.999, label: 'Vashi APMC' },
        readyFromMs: now,
        readyUntilMs: now + 12 * 3600_000,
      },
      {
        id: 'sim-b',
        requesterId: 'farmer-b',
        cropName: 'Vine Tomato',
        perishable: true,
        quantityQuintals: coLoadQtl,
        pickup: { lat: 20.167, lng: 73.987, label: 'Pimpalgaon' },
        drop: { lat: 19.076, lng: 72.999, label: 'Vashi APMC' },
        readyFromMs: now,
        readyUntilMs: now + 12 * 3600_000,
      },
    ];
    return calculatePooledCostSplit(route, loads);
  }, [myLoadQtl, coLoadQtl]);

  const getRoleTarget = (role: 'farmer' | 'buyer' | 'transporter' | 'admin') => {
    if (user && (user.role === role || user.role === 'admin')) {
      return `/${role}`;
    }
    return `/auth?role=${role}`;
  };

  const tickerFeed = useMemo(() => {
    if (listings.length > 0) {
      return listings.map((l) => ({
        id: l.id,
        label: `${l.pickup_district.toUpperCase()} / ${l.crop_name.toUpperCase()} (${l.variety})`,
        rate: formatInr(l.current_highest_bid ?? l.reserve_price),
        unit: l.unit,
        bids: l.bid_count,
      }));
    }
    return [
      { id: 'apmc-onion', label: 'LASALGAON APMC / RED ONION BENCHMARK', rate: 'Live Trends', unit: 'qtl', bids: 0 },
      { id: 'apmc-tomato', label: 'PIMPALGAON APMC / VINE TOMATO BENCHMARK', rate: 'Live Trends', unit: 'qtl', bids: 0 },
      { id: 'apmc-mango', label: 'RATNAGIRI APMC / ALPHONSO MANGO BENCHMARK', rate: 'Live Trends', unit: 'qtl', bids: 0 },
      { id: 'apmc-paddy', label: 'KHANNA APMC / BASMATI PADDY BENCHMARK', rate: 'Live Trends', unit: 'qtl', bids: 0 },
    ];
  }, [listings]);

  const spotlight = listings.find((l) => l.id === spotlightId) || listings[0] || null;

  const cinemaChapters = [
    {
      tag: 'AUCTION ENGINE',
      title: 'Direct Farm-to-Buyer Auctions',
      subtitle:
        'Farmers publish graded produce lots with explicit reserve prices, FPO collective member shares, and multi-mode competitive bidding.',
      metric: 'OPEN AUCTION / FIXED PRICE / MAKE OFFER',
      image: '/images/crop-onions.jpg',
      ctaTo: '/auctions',
      ctaLabel: 'Browse Live Floor',
    },
    {
      tag: 'ANTI-SNIPING LOCKS',
      title: 'Atomic Split Fills Under Load',
      subtitle:
        'PostgreSQL SELECT FOR UPDATE row locks prevent double-wins, extend closing clocks on final-minute bids, and allocate partial fills cleanly.',
      metric: 'SUB-SECOND SSE PUSH / AUDIT LOGGED',
      image: '/images/crop-tomatoes.jpg',
      ctaTo: '/auctions',
      ctaLabel: 'Open Auction Rooms',
    },
    {
      tag: 'PRICE INTELLIGENCE',
      title: 'Explainable Fair Price Bands',
      subtitle:
        '7-day and 30-day moving averages paired with P25 to P75 interquartile spreads and explicit Data-as-of APMC attribution.',
      metric: 'ZERO BLACK-BOX CLAIMS / PRICE ALERTS',
      image: '/images/crop-mangoes.jpg',
      ctaTo: '/prices',
      ctaLabel: 'Inspect Mandi Trends',
    },
    {
      tag: 'FREIGHT CORRIDORS',
      title: 'Weight by Distance Load Pooling',
      subtitle:
        'Small farm harvests share partially full highway reefers, dividing base and route cost strictly by quintal-kilometers.',
      metric: '1.28X CORRIDOR MATH / UP TO 44% SAVED',
      image: '/images/logistics-corridor.jpg',
      ctaTo: '/logistics',
      ctaLabel: 'Open Load Pooler',
    },
  ];

  const activeEngine = cinemaChapters[activeChapter] || cinemaChapters[0]!;

  const roleCards = [
    {
      role: 'farmer' as const,
      title: 'Farmer / FPO Lead',
      subtitle: 'DIRECT HARVEST LISTINGS & FPO SPLITS',
      cta: 'Farmer Console',
      desc: 'Publish graded harvest lots, manage collective FPO revenue shares, accept or split partial bids, and schedule shared truck pickups.',
      icon: UsersThree,
      img: '/images/crop-onions.jpg',
    },
    {
      role: 'buyer' as const,
      title: 'Buyer / Trader',
      subtitle: 'LIVE SSE AUCTIONS & FAIR PRICE BANDS',
      cta: 'Buyer Desk',
      desc: 'Benchmark APMC fair price bands, bid live over SSE with anti-sniping visibility, confirm UPI or bank settlement, and export PDF invoices.',
      icon: Gavel,
      img: '/images/crop-tomatoes.jpg',
    },
    {
      role: 'transporter' as const,
      title: 'Transporter Fleet',
      subtitle: 'CORRIDOR CAPACITY & POOLED HAULS',
      cta: 'Transporter Desk',
      desc: 'Publish corridor capacity, accept matched multi-farm pooled runs, and advance pickup-to-delivery milestones in real time.',
      icon: Truck,
      img: '/images/logistics-corridor.jpg',
    },
    {
      role: 'admin' as const,
      title: 'Admin / Operations',
      subtitle: 'KYC GOVERNANCE & AGMARKNET SYNC',
      cta: 'Operations Desk',
      desc: 'Review farmer and buyer KYC queues, mediate transaction disputes, sync Agmarknet rate ingestion, and audit immutable logs.',
      icon: CheckCircle,
      img: '/images/crop-grains.jpg',
    },
  ];

  const activeRoleCard = roleCards.find((r) => r.role === activeRole) || roleCards[0]!;

  return (
    <div ref={pageRef} className="relative">
      {/* LIVE COMMODITY TICKER TAPE */}
      <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-band)] overflow-hidden">
        <div className="flex w-max animate-ticker py-2">
          {[...tickerFeed, ...tickerFeed].map((item, idx) => (
            <div
              key={`${item.id}-${idx}`}
              className="font-mono-num flex shrink-0 items-center gap-3 border-r border-[var(--border-subtle)] px-5 text-xs text-[var(--text-secondary)]"
            >
              <span className="h-1.5 w-1.5 bg-[var(--accent)]" />
              <span>{item.label}</span>
              <span className="font-bold text-[var(--text-primary)]">
                {item.rate}/{item.unit}
              </span>
              <span className="text-[var(--text-muted)]">({item.bids} bids)</span>
            </div>
          ))}
        </div>
      </div>

      {/* HERO EXCHANGE STAGE */}
      <section className="hero-section relative overflow-hidden border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
        <HeroTopographyCanvas />

        <div className="relative mx-auto max-w-[1440px] px-4 pt-8 pb-8 sm:px-6 lg:px-8 lg:pt-12 lg:pb-10">
          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-10">
            <div className="hero-left-col lg:col-span-6 space-y-6">
              <div className="hero-accent-rule h-[3px] w-24 origin-left bg-[var(--accent)]" />

              <h1 className="hero-reveal-line font-display text-[38px] font-extrabold leading-[1.02] tracking-[-0.03em] text-[var(--text-primary)] sm:text-[48px] xl:text-[58px]">
                Direct Harvest Auctions. Fair Mandi Rates.
              </h1>

              <p className="hero-reveal-line max-w-xl text-base leading-relaxed text-[var(--text-secondary)] sm:text-[17px]">
                List graded farm lots directly from village yards, run real-time anti-sniping auctions, benchmark APMC fair price bands, and pool half-empty highway trucks.
              </p>

              <div className="hero-reveal-line flex flex-wrap items-center gap-3 pt-1">
                <Link
                  to="/auctions"
                  className="inline-flex min-h-[48px] items-center gap-2.5 rounded-[2px] bg-[var(--accent)] px-6 text-sm font-bold text-[var(--accent-ink)] transition-opacity hover:opacity-90"
                >
                  <span>Explore Live Auctions</span>
                  <ArrowRight size={18} weight="bold" />
                </Link>
                <Link
                  to="/logistics"
                  className="inline-flex min-h-[48px] items-center gap-2.5 rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-6 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent)]"
                >
                  <Truck size={18} weight="bold" />
                  <span>Calculate Pooled Freight</span>
                </Link>
              </div>

              <div className="grid grid-cols-3 border-y border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 divide-x divide-[var(--border-subtle)]">
                <div className="p-3.5 sm:p-4">
                  <p className="font-mono-num text-xs uppercase tracking-wider text-[var(--text-muted)]">
                    Active Floor
                  </p>
                  <p className="font-mono-num mt-1 text-xl font-bold text-[var(--text-primary)] sm:text-2xl">
                    {listings.length} {listings.length === 1 ? 'Lot' : 'Lots'}
                  </p>
                </div>
                <div className="p-3.5 sm:p-4">
                  <p className="font-mono-num text-xs uppercase tracking-wider text-[var(--text-muted)]">
                    Bidding Lock
                  </p>
                  <p className="font-mono-num mt-1 text-xl font-bold text-[var(--accent-bright)] sm:text-2xl">
                    SSE Live
                  </p>
                </div>
                <div className="p-3.5 sm:p-4">
                  <p className="font-mono-num text-xs uppercase tracking-wider text-[var(--text-muted)]">
                    Freight Savings
                  </p>
                  <p className="font-mono-num mt-1 text-xl font-bold text-[var(--text-primary)] sm:text-2xl">
                    Up to 44%
                  </p>
                </div>
              </div>
            </div>

            {/* Right Living Cinema Frame + Pointer 3D Tilt + Telemetry Footer */}
            <div className="lg:col-span-6">
              <div
                ref={heroFrameRef}
                className="hero-cinema-frame overflow-hidden rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-surface)]"
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-[var(--bg-elevated)]">
                  <img
                    src="/images/hero-mandi-dawn.jpg"
                    alt="Indian wholesale agricultural produce sorting crates at dawn"
                    className="hero-photo-parallax ken-burns-active h-full w-full object-cover"
                  />
                  <div
                    aria-hidden="true"
                    className="cinema-sheen pointer-events-none absolute inset-y-0 left-0 w-1/3"
                  />
                  <div
                    aria-hidden="true"
                    className="cinema-scanline pointer-events-none absolute inset-x-0 top-0"
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:grid-cols-12 sm:items-center">
                  <div className="sm:col-span-7">
                    <p className="font-mono-num text-xs font-semibold uppercase tracking-wider text-[var(--accent-bright)]">
                      {listings[0] ? 'LIVE EXCHANGE LOT' : 'APMC TRADING CORRIDOR / OPEN FLOOR'}
                    </p>
                    <p className="mt-1 font-display text-lg font-bold text-[var(--text-primary)]">
                      {listings[0]
                        ? `${listings[0].crop_name} (${listings[0].variety})`
                        : 'Publish First Harvest Lot or Buyer Demand'}
                    </p>
                    <p className="text-xs text-[var(--text-muted)]">
                      {listings[0]
                        ? `${listings[0].available_qty} ${listings[0].unit} available / ${listings[0].pickup_district}, ${listings[0].pickup_state}`
                        : 'Self-service Farmer, Buyer & Transporter onboarding active'}
                    </p>
                  </div>
                  <div className="sm:col-span-5 flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-4">
                    <div>
                      <p className="font-mono-num text-xs uppercase tracking-wider text-[var(--text-muted)]">
                        {listings[0] ? 'High Bid' : 'Platform Mode'}
                      </p>
                      <p className="font-mono-num text-xl font-bold text-[var(--accent-bright)]">
                        {listings[0] ? (
                          <>
                            {formatInr(listings[0].current_highest_bid ?? listings[0].reserve_price)}
                            <span className="text-xs font-normal text-[var(--text-muted)]">/qtl</span>
                          </>
                        ) : (
                          'Live 24/7'
                        )}
                      </p>
                    </div>
                    <Link
                      to={listings[0] ? `/auctions/${listings[0].id}` : '/farmer'}
                      className="inline-flex min-h-[44px] items-center justify-center rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3.5 text-xs font-bold uppercase tracking-wider text-[var(--text-primary)] hover:border-[var(--accent)]"
                    >
                      {listings[0] ? 'Room' : 'List Lot'}
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Immediate 4-Capability Architectural Index Strip */}
          <div className="mt-8 grid grid-cols-2 border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)] lg:grid-cols-4">
            {[
              {
                to: '/auctions',
                icon: Gavel,
                title: 'Live Bidding',
                meta: 'Anti-snipe SSE rooms',
              },
              {
                to: '/prices',
                icon: ChartLineUp,
                title: 'Fair Prices',
                meta: 'SMA & P25-P75 bands',
              },
              {
                to: '/logistics',
                icon: Truck,
                title: 'Load Pooling',
                meta: 'Weight x distance math',
              },
              {
                to: '/demo-guide',
                icon: ShieldCheck,
                title: 'Android APK',
                meta: 'Offline queue mobile app',
              },
            ].map((cap) => {
              const Icon = cap.icon;
              return (
                <Link
                  key={cap.to}
                  to={cap.to}
                  className="group relative flex min-h-[68px] items-center justify-between gap-3 p-4 transition-colors hover:bg-[var(--bg-elevated)]"
                >
                  <span className="absolute inset-x-0 top-0 h-[2px] origin-left scale-x-0 bg-[var(--accent)] transition-transform duration-300 group-hover:scale-x-100" />
                  <div className="flex items-center gap-3">
                    <Icon size={22} weight="duotone" className="shrink-0 text-[var(--accent-bright)]" />
                    <div>
                      <p className="font-display text-sm font-bold text-[var(--text-primary)]">
                        {cap.title}
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">{cap.meta}</p>
                    </div>
                  </div>
                  <ArrowUpRight
                    size={16}
                    className="shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--accent-bright)]"
                  />
                </Link>
              );
            })}
          </div>

          {announcements.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-sm">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-mono-num bg-[var(--signal)] px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider text-[var(--signal-ink)]">
                  MARKET ADVISORY
                </span>
                <span className="font-semibold text-[var(--text-primary)]">{announcements[0]!.title}:</span>
                <span className="text-[var(--text-muted)]">{announcements[0]!.body}</span>
              </div>
              <Link
                to="/auctions"
                className="font-mono-num inline-flex min-h-[36px] items-center text-xs font-bold uppercase tracking-wider text-[var(--accent-bright)] hover:underline whitespace-nowrap"
              >
                Browse Live Floor
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* MOVEMENT 2: OPPOSING DUAL-TRACK SCROLL-SCRUBBED KINETIC RIBBON */}
      <div
        aria-hidden="true"
        className="kinetic-ribbon overflow-hidden border-b border-[var(--border-strong)] bg-[var(--bg-band)] py-5"
      >
        <div className="kinetic-track-left flex w-max items-center gap-8 whitespace-nowrap font-display text-2xl font-extrabold uppercase tracking-tight lg:text-4xl">
          <span>LASALGAON ONION</span>
          <span className="outline-display">PIMPALGAON TOMATO</span>
          <span>RATNAGIRI ALPHONSO</span>
          <span className="outline-display">GUNTUR TEJA CHILLI</span>
          <span>KHANNA BASMATI</span>
          <span className="outline-display">VASHI APMC CORRIDOR</span>
          <span>LASALGAON ONION</span>
          <span className="outline-display">PIMPALGAON TOMATO</span>
        </div>
        <div className="kinetic-track-right mt-2 flex w-max items-center gap-8 whitespace-nowrap font-mono-num text-xs font-semibold uppercase tracking-[0.16em] text-[var(--accent-bright)]">
          <span>SERVER-CLOCKED ANTI-SNIPING LOCKS</span>
          <span className="text-[var(--signal)]">WEIGHT X DISTANCE CORRIDOR POOLING</span>
          <span>P25 TO P75 FAIR PRICE BANDS</span>
          <span className="text-[var(--text-secondary)]">ATOMIC MULTI-WINNER SPLIT ALLOCATION</span>
          <span>SERVER-CLOCKED ANTI-SNIPING LOCKS</span>
          <span className="text-[var(--signal)]">WEIGHT X DISTANCE CORRIDOR POOLING</span>
        </div>
      </div>

      {/* BAND 2 (MOVEMENT 3): ASYMMETRIC LIVE AUCTION BROADSHEET */}
      <section className="broadsheet-section py-12 lg:py-16">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-4 border-b border-[var(--border-strong)] pb-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="font-display text-3xl font-bold text-[var(--text-primary)] lg:text-4xl">
                Active Harvest Auction Floor
              </h2>
              <p className="mt-1.5 text-sm text-[var(--text-muted)]">
                Real-time server-clocked auctions with verified FPO lots, reserve transparency, and atomic partial fills.
              </p>
            </div>
            <Link
              to="/auctions"
              className="inline-flex min-h-[44px] items-center gap-2 self-start rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 text-xs font-bold uppercase tracking-wider text-[var(--text-primary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent-bright)]"
            >
              <span>View All Produce Lots</span>
              <ArrowRight size={16} />
            </Link>
          </div>

          {spotlight && (
            <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
              <div className="spotlight-stage lg:col-span-7">
                <div className="overflow-hidden rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-surface)]">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-band)] px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <CountdownBadge closesAt={spotlight.closes_at} status={spotlight.status} />
                      <span className="font-mono-num text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                        Grade {spotlight.grade}
                      </span>
                    </div>
                    <span className="font-mono-num text-xs text-[var(--text-muted)]">
                      {spotlight.bid_count} competitive bids
                    </span>
                  </div>

                  <div className="relative aspect-[16/10] w-full overflow-hidden bg-[var(--bg-elevated)]">
                    <AnimatePresence mode="wait">
                      <motion.img
                        key={spotlight.id}
                        src={spotlight.photos[0] || '/images/crop-onions.jpg'}
                        alt={`${spotlight.crop_name} ${spotlight.variety}`}
                        initial={{ clipPath: 'inset(0% 100% 0% 0%)', scale: 1.09 }}
                        animate={{ clipPath: 'inset(0% 0% 0% 0%)', scale: 1 }}
                        exit={{ clipPath: 'inset(0% 0% 0% 100%)', scale: 1.05 }}
                        transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                        className="ken-burns-active h-full w-full object-cover"
                      />
                    </AnimatePresence>
                    <div
                      aria-hidden="true"
                      className="cinema-sheen pointer-events-none absolute inset-y-0 left-0 w-1/3"
                    />
                  </div>

                  <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                      <p className="font-mono-num text-xs uppercase tracking-wider text-[var(--text-muted)]">
                        {spotlight.pickup_district}, {spotlight.pickup_state} / {spotlight.farmer_name}
                      </p>
                      <h3 className="mt-1 font-display text-2xl font-bold text-[var(--text-primary)]">
                        {spotlight.crop_name} / {spotlight.variety}
                      </h3>
                      <p className="mt-1 text-sm text-[var(--text-secondary)]">
                        {spotlight.available_qty} of {spotlight.quantity} {spotlight.unit} available for settlement
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
                      <div className="sm:text-right">
                        <span className="font-mono-num block text-xs uppercase tracking-wider text-[var(--text-muted)]">
                          {spotlight.current_highest_bid ? 'Current High' : 'Reserve Rate'}
                        </span>
                        <span className="font-mono-num text-2xl font-bold text-[var(--accent-bright)]">
                          {formatInr(spotlight.current_highest_bid ?? spotlight.reserve_price)}
                          <span className="text-xs font-normal text-[var(--text-muted)]">/{spotlight.unit}</span>
                        </span>
                      </div>
                      <Link
                        to={`/auctions/${spotlight.id}`}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-[2px] bg-[var(--accent)] px-5 text-sm font-bold text-[var(--accent-ink)] hover:opacity-90"
                      >
                        <span>Enter Auction Room</span>
                        <ArrowRight size={16} weight="bold" />
                      </Link>
                    </div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 flex flex-col justify-between">
                <div className="border-y border-[var(--border-strong)] divide-y divide-[var(--border-subtle)] bg-[var(--bg-surface)]">
                  {listings.map((item) => {
                    const selected = item.id === spotlight.id;
                    return (
                      <div
                        key={item.id}
                        className={`flex flex-col gap-3 p-4 transition-colors sm:flex-row sm:items-center sm:justify-between ${
                          selected
                            ? 'ring-1 ring-inset ring-[var(--accent)] bg-[var(--bg-elevated)]'
                            : 'hover:bg-[var(--bg-elevated)]/60'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSpotlightId(item.id)}
                          className="flex min-h-[44px] flex-1 items-center gap-3 text-left"
                        >
                          <img
                            src={item.photos[0] || '/images/crop-onions.jpg'}
                            alt={item.crop_name}
                            className="h-14 w-16 shrink-0 rounded-[2px] object-cover border border-[var(--border-subtle)]"
                          />
                          <div>
                            <div className="flex items-center gap-2">
                              {selected && <span className="h-2 w-2 shrink-0 bg-[var(--accent)]" />}
                              <p className="font-display text-base font-bold text-[var(--text-primary)]">
                                {item.crop_name}
                              </p>
                            </div>
                            <p className="text-xs text-[var(--text-muted)]">
                              {item.variety} / {item.pickup_district}
                            </p>
                            <div className="mt-1">
                              <CountdownBadge closesAt={item.closes_at} status={item.status} />
                            </div>
                          </div>
                        </button>

                        <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end">
                          <div className="sm:text-right">
                            <p className="font-mono-num text-base font-bold text-[var(--accent-bright)]">
                              {formatInr(item.current_highest_bid ?? item.reserve_price)}
                              <span className="text-xs font-normal text-[var(--text-muted)]">/{item.unit}</span>
                            </p>
                            <p className="font-mono-num text-xs text-[var(--text-muted)]">
                              {item.available_qty} {item.unit} / {item.bid_count} bids
                            </p>
                          </div>
                          <Link
                            to={`/auctions/${item.id}`}
                            className="font-mono-num inline-flex min-h-[40px] items-center rounded-[2px] border border-[var(--border-strong)] px-3 text-xs font-bold uppercase tracking-wider text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent-bright)]"
                          >
                            Bid
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-4 border border-[var(--border-subtle)] bg-[var(--bg-band)] p-4 text-xs leading-relaxed text-[var(--text-muted)]">
                  Coarse village and district coordinates remain masked until Farmer acceptance confirms commercial deal terms.
                </div>
              </div>
            </div>
          )}

          {!spotlight && (
            <div className="mt-8 grid grid-cols-1 gap-6 rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-8 space-y-2">
                <p className="font-mono-num text-xs font-bold uppercase tracking-wider text-[var(--accent-bright)]">
                  PRODUCTION EXCHANGE READY / ZERO SYNTHETIC LOTS
                </p>
                <h3 className="font-display text-2xl font-bold text-[var(--text-primary)]">
                  No active produce auctions right now. Start trading in minutes.
                </h3>
                <p className="text-sm text-[var(--text-muted)]">
                  Verified Farmers &amp; FPO leads can publish graded lots directly from the Farmer Console, while Wholesale Buyers can post open commodity demand requests or inspect APMC Fair Price Bands.
                </p>
              </div>
              <div className="lg:col-span-4 flex flex-wrap gap-3 lg:justify-end">
                <Link to="/farmer" className="inline-flex min-h-[44px] items-center rounded-[2px] bg-[var(--accent)] px-5 text-sm font-bold text-[var(--accent-ink)]">
                  List Produce Lot
                </Link>
                <Link to="/buyer" className="inline-flex min-h-[44px] items-center rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-5 text-sm font-semibold text-[var(--text-primary)]">
                  Post Buyer Demand
                </Link>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* BAND 3 (MOVEMENT 4): STICKY SPLIT-SCREEN CINEMA DIRECTOR STAGE */}
      <section
        ref={directorSectionRef}
        className="border-y border-[var(--border-subtle)] bg-[var(--bg-band)] py-14 lg:py-20"
      >
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-3 border-b border-[var(--border-strong)] pb-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="font-display text-3xl font-bold text-[var(--text-primary)] lg:text-4xl">
                Four Engines Working Together
              </h2>
              <p className="mt-1.5 text-sm text-[var(--text-muted)]">
                Scroll through each marketplace engine to inspect how PostgreSQL locks, telemetry, and routing interlock in real time.
              </p>
            </div>
            <div className="hidden lg:flex items-center gap-2 font-mono-num text-xs font-semibold uppercase tracking-wider text-[var(--accent-bright)]">
              <span>Active Engine {activeChapter + 1} / 4</span>
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
            {/* Left 5 Columns: Scrolling Story Beats */}
            <div className="lg:col-span-5 space-y-6">
              {cinemaChapters.map((ch, idx) => {
                const isActive = activeChapter === idx;
                return (
                  <article
                    key={ch.tag}
                    className={`director-beat rounded-[2px] border p-6 transition-all duration-300 lg:min-h-[340px] flex flex-col justify-between ${
                      isActive
                        ? 'border-[var(--accent)] bg-[var(--bg-surface)] scale-[1.01]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                    }`}
                  >
                    <div className="space-y-3">
                      {/* Inline mobile/tablet photo (< 1024px) */}
                      <div className="mb-4 aspect-[16/10] w-full overflow-hidden rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] lg:hidden">
                        <img src={ch.image} alt={ch.title} className="h-full w-full object-cover" />
                      </div>

                      <p className="font-mono-num text-xs font-semibold uppercase tracking-wider text-[var(--accent-bright)]">
                        {ch.metric}
                      </p>
                      <h3 className="font-display text-2xl font-bold text-[var(--text-primary)]">
                        {ch.title}
                      </h3>
                      <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                        {ch.subtitle}
                      </p>
                    </div>

                    <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
                      <Link
                        to={ch.ctaTo}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-[2px] bg-[var(--accent)] px-5 text-sm font-bold text-[var(--accent-ink)] hover:opacity-90"
                      >
                        <span>{ch.ctaLabel}</span>
                        <ArrowRight size={16} weight="bold" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => setActiveChapter(idx)}
                        className="hidden lg:inline-flex font-mono-num min-h-[40px] items-center rounded-[2px] border border-[var(--border-strong)] px-3 text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)] hover:border-[var(--accent)]"
                      >
                        Preview Stage
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Right 7 Columns: Solid Opaque Sticky Cinema Director Stage */}
            <div
              className="hidden lg:block lg:col-span-7 lg:sticky lg:top-8 overflow-hidden rounded-[2px] border border-[var(--border-strong)]"
              style={{ backgroundColor: 'var(--bg-surface)', opacity: 1 }}
            >
              <div className="relative h-[470px] xl:h-[510px] w-full overflow-hidden bg-[var(--bg-elevated)]">
                {cinemaChapters.map((ch, idx) => (
                  <div
                    key={ch.tag}
                    className={`director-layer-${idx} absolute inset-0 overflow-hidden`}
                    style={{
                      zIndex: idx + 1,
                      clipPath:
                        idx === 0 || idx <= activeChapter
                          ? 'inset(0% 0% 0% 0%)'
                          : 'inset(100% 0% 0% 0%)',
                    }}
                  >
                    <img
                      src={ch.image}
                      alt={ch.title}
                      className={`director-img-${idx} h-full w-full object-cover ken-burns-active`}
                    />
                  </div>
                ))}
                <div
                  aria-hidden="true"
                  className="cinema-sheen pointer-events-none absolute inset-y-0 left-0 z-20 w-1/3"
                />
                <div
                  aria-hidden="true"
                  className="cinema-scanline pointer-events-none absolute inset-x-0 top-0 z-20"
                />
              </div>

              <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
                <div className="grid grid-cols-4 gap-2 pb-4">
                  {cinemaChapters.map((ch, idx) => (
                    <button
                      key={ch.tag}
                      type="button"
                      aria-label={`Inspect ${ch.title}`}
                      onClick={() => setActiveChapter(idx)}
                      className="flex min-h-[36px] flex-col justify-center gap-1.5 text-left"
                    >
                      <span
                        className={`block h-[3px] w-full transition-colors ${
                          idx <= activeChapter ? 'bg-[var(--accent)]' : 'bg-[var(--border-subtle)]'
                        }`}
                      />
                      <span className="font-mono-num text-xs font-semibold uppercase text-[var(--text-muted)]">
                        {ch.tag.split(' ')[0]}
                      </span>
                    </button>
                  ))}
                </div>

                <div className="flex items-center justify-between gap-4 border-t border-[var(--border-subtle)] pt-4">
                  <div>
                    <p className="font-mono-num text-xs font-semibold uppercase tracking-wider text-[var(--accent-bright)]">
                      {activeEngine.metric}
                    </p>
                    <p className="mt-1 font-display text-xl font-bold text-[var(--text-primary)]">
                      {activeEngine.title}
                    </p>
                  </div>
                  <Link
                    to={activeEngine.ctaTo}
                    className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 text-xs font-bold uppercase tracking-wider text-[var(--text-primary)] hover:border-[var(--accent)]"
                  >
                    <span>{activeEngine.ctaLabel}</span>
                    <ArrowRight size={14} weight="bold" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* BAND 4 (MOVEMENT 5): 3D PERSPECTIVE WORKBENCH + ROLLING TRUCK CARGO SCHEMATIC */}
      <section className="py-12 lg:py-16">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
          <div className="pooling-workbench grid grid-cols-1 gap-8 border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 lg:grid-cols-12 lg:p-8">
            <div className="lg:col-span-5 space-y-5">
              <div>
                <h2 className="font-display text-3xl font-bold text-[var(--text-primary)]">
                  Watch Pooled Freight Cut Quintal Costs
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
                  Adjust two small Nashik to Vashi APMC harvests sharing one 10T refrigerated truck. Cost splits proportionally by weight by distance using Haversine corridor geometry.
                </p>
              </div>

              <div className="space-y-4 border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
                <div>
                  <div className="flex justify-between text-sm font-semibold">
                    <label htmlFor="sim-load-a" className="text-[var(--text-primary)]">
                      Farmer A (Lasalgaon Onions)
                    </label>
                    <span className="font-mono-num text-[var(--accent-bright)]">{myLoadQtl} qtl</span>
                  </div>
                  <input
                    id="sim-load-a"
                    type="range"
                    min={8}
                    max={45}
                    value={myLoadQtl}
                    onChange={(e) => setMyLoadQtl(Number(e.target.value))}
                    className="mt-1 min-h-[44px] w-full cursor-pointer py-2 accent-[var(--accent)]"
                  />
                </div>
                <div className="border-t border-[var(--border-subtle)] pt-3">
                  <div className="flex justify-between text-sm font-semibold">
                    <label htmlFor="sim-load-b" className="text-[var(--text-primary)]">
                      Farmer B (Pimpalgaon Tomatoes)
                    </label>
                    <span className="font-mono-num text-[var(--signal)]">{coLoadQtl} qtl</span>
                  </div>
                  <input
                    id="sim-load-b"
                    type="range"
                    min={8}
                    max={45}
                    value={coLoadQtl}
                    onChange={(e) => setCoLoadQtl(Number(e.target.value))}
                    className="mt-1 min-h-[44px] w-full cursor-pointer py-2 accent-[var(--accent)]"
                  />
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 flex flex-col justify-between gap-6">
              <div className="border border-[var(--border-subtle)] bg-[var(--bg-band)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-mono-num font-bold uppercase tracking-wider text-[var(--text-primary)]">
                    10T Reefer Truck Deck Allocation (100 Quintal Capacity)
                  </span>
                  <span className="font-mono-num text-[var(--text-muted)]">
                    {livePoolingDemo.totalQuantityQuintals} / 100 qtl filled
                  </span>
                </div>

                {/* Spring-animated Cargo Bays */}
                <div className="mt-3 flex h-12 w-full overflow-hidden border border-[var(--border-strong)] bg-[var(--bg-canvas)]">
                  <motion.div
                    animate={{ width: `${myLoadQtl}%` }}
                    transition={{ type: 'spring', stiffness: 210, damping: 24 }}
                    className="flex items-center justify-center bg-[var(--accent)] px-2 font-mono-num text-xs font-bold text-[var(--accent-ink)]"
                  >
                    A: {myLoadQtl}q
                  </motion.div>
                  <motion.div
                    animate={{ width: `${coLoadQtl}%` }}
                    transition={{ type: 'spring', stiffness: 210, damping: 24 }}
                    className="flex items-center justify-center bg-[var(--signal)] px-2 font-mono-num text-xs font-bold text-[var(--signal-ink)]"
                  >
                    B: {coLoadQtl}q
                  </motion.div>
                  <div className="cargo-hatch flex flex-1 items-center justify-center px-2 font-mono-num text-xs text-[var(--text-muted)]">
                    {Math.max(0, 100 - myLoadQtl - coLoadQtl)}q open
                  </div>
                </div>

                {/* Rolling Highway Corridor Road Strip */}
                <div className="relative mt-2 h-3 w-full overflow-hidden border-y border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
                  <div className="highway-dashes h-[2px] mt-[4px] opacity-65" />
                </div>

                <div className="mt-2 flex justify-between font-mono-num text-xs text-[var(--text-muted)]">
                  <span>0 QTL</span>
                  <span>25 QTL</span>
                  <span>50 QTL</span>
                  <span>75 QTL</span>
                  <span>100 QTL</span>
                </div>
              </div>

              <div className="grid grid-cols-1 border border-[var(--border-subtle)] bg-[var(--bg-elevated)] divide-y sm:grid-cols-3 sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)]">
                <div className="p-4">
                  <p className="font-mono-num text-xs uppercase tracking-wider text-[var(--text-muted)]">
                    Deck Utilization
                  </p>
                  <p className="font-mono-num mt-1.5 text-2xl font-bold text-[var(--text-primary)]">
                    {livePoolingDemo.utilizationPct}%
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">Shared cold corridor</p>
                </div>
                <div className="p-4">
                  <p className="font-mono-num text-xs uppercase tracking-wider text-[var(--text-muted)]">
                    Combined Savings
                  </p>
                  <p className="font-mono-num mt-1.5 text-2xl font-bold text-[var(--accent-bright)]">
                    {formatInr(livePoolingDemo.totalSavingsInr)}
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">
                    {livePoolingDemo.averageSavingsPct}% below solo dispatch
                  </p>
                </div>
                <div className="p-4">
                  <p className="font-mono-num text-xs uppercase tracking-wider text-[var(--text-muted)]">
                    Farmer A Rate / Qtl
                  </p>
                  <p className="font-mono-num mt-1.5 text-2xl font-bold text-[var(--text-primary)]">
                    {formatInr(livePoolingDemo.loads[0]?.pooledCostPerQuintal)}
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">
                    vs {formatInr(livePoolingDemo.loads[0]?.soloCostPerQuintal)} solo
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border-subtle)] pt-4">
                <p className="max-w-lg text-xs leading-relaxed text-[var(--text-muted)]">
                  {livePoolingDemo.explanation}
                </p>
                <Link
                  to="/logistics"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-[2px] bg-[var(--accent)] px-6 text-sm font-bold text-[var(--accent-ink)] hover:opacity-90"
                >
                  <span>Pool Real Open Loads</span>
                  <ArrowRight size={16} weight="bold" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* BAND 5 (MOVEMENT 6): STAGGERED SWITCHBOARD + CURTAIN-WIPE STAGE */}
      <section className="switchboard-section border-t border-[var(--border-subtle)] bg-[var(--bg-band)] py-12 lg:py-16">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <h2 className="font-display text-3xl font-bold text-[var(--text-primary)] lg:text-4xl">
              Four Role Consoles in One Exchange
            </h2>
            <p className="mt-2 text-sm text-[var(--text-muted)]">
              Sign in with Google or Brevo Email OTP to access dedicated consoles for harvest selling, competitive bidding, pooled transport, or exchange operations.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="lg:col-span-5 border-y border-[var(--border-strong)] divide-y divide-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
              {roleCards.map((card) => {
                const Icon = card.icon;
                const isActive = activeRole === card.role;
                return (
                  <div
                    key={card.role}
                    className={`switchboard-row flex flex-col gap-3 p-5 transition-colors sm:flex-row sm:items-center sm:justify-between ${
                      isActive
                        ? 'ring-1 ring-inset ring-[var(--accent)] bg-[var(--bg-elevated)]'
                        : 'hover:bg-[var(--bg-elevated)]/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveRole(card.role)}
                      onMouseEnter={() => setActiveRole(card.role)}
                      className="flex min-h-[44px] flex-1 items-start gap-3 text-left"
                    >
                      <Icon size={22} weight="duotone" className="mt-0.5 shrink-0 text-[var(--accent-bright)]" />
                      <div>
                        <div className="flex items-center gap-2">
                          {isActive && <span className="h-2 w-2 shrink-0 bg-[var(--accent)]" />}
                          <p className="font-display text-lg font-bold text-[var(--text-primary)]">
                            {card.title}
                          </p>
                        </div>
                        <p className="font-mono-num text-xs text-[var(--text-muted)]">{card.subtitle}</p>
                      </div>
                    </button>

                    <Link
                      to={getRoleTarget(card.role)}
                      className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-[2px] bg-[var(--accent)] px-4 text-xs font-bold uppercase tracking-wider text-[var(--accent-ink)] hover:opacity-90"
                    >
                      <span>{card.cta}</span>
                      <ArrowRight size={14} weight="bold" />
                    </Link>
                  </div>
                );
              })}
            </div>

            <div className="lg:col-span-7 overflow-hidden rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-surface)]">
              <div className="relative aspect-[16/9] w-full overflow-hidden bg-[var(--bg-elevated)]">
                <AnimatePresence mode="wait">
                  <motion.img
                    key={activeRoleCard.role}
                    src={activeRoleCard.img}
                    alt={activeRoleCard.title}
                    initial={{ clipPath: 'inset(0% 100% 0% 0%)', scale: 1.08 }}
                    animate={{ clipPath: 'inset(0% 0% 0% 0%)', scale: 1 }}
                    exit={{ clipPath: 'inset(0% 0% 0% 100%)', scale: 1.05 }}
                    transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                    className="ken-burns-active h-full w-full object-cover"
                  />
                </AnimatePresence>
                <div
                  aria-hidden="true"
                  className="cinema-sheen pointer-events-none absolute inset-y-0 left-0 w-1/3"
                />
              </div>

              <div className="flex flex-col gap-4 border-t border-[var(--border-subtle)] p-6 sm:flex-row sm:items-end sm:justify-between">
                <div className="max-w-lg">
                  <p className="font-mono-num text-xs font-semibold uppercase tracking-wider text-[var(--accent-bright)]">
                    {activeRoleCard.subtitle}
                  </p>
                  <h3 className="mt-1 font-display text-2xl font-bold text-[var(--text-primary)]">
                    {activeRoleCard.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                    {activeRoleCard.desc}
                  </p>
                </div>
                <Link
                  to={getRoleTarget(activeRoleCard.role)}
                  className="inline-flex min-h-[46px] shrink-0 items-center gap-2 rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-5 text-sm font-bold text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent-bright)]"
                >
                  <span>Open Workspace</span>
                  <ArrowRight size={16} weight="bold" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* BAND 6: ANDROID APK & ARCHITECTURE BROADSHEET STRIP */}
      <section className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] py-10">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-6 px-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl font-bold text-[var(--text-primary)]">
              Field-Ready Flutter Android Companion (APK v1.0)
            </h2>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              Compiled release APK featuring offline bid/action queueing, live APMC trend charts, and pooled cost previews for rural field workflows.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <a
              href="/downloads/mandimitra-v1.apk"
              download
              className="inline-flex min-h-[46px] items-center gap-2 rounded-[2px] bg-[var(--accent)] px-6 text-sm font-bold text-[var(--accent-ink)] hover:opacity-90"
            >
              <AndroidLogo size={18} weight="fill" />
              <span>Download Android APK</span>
            </a>
            <Link
              to="/mobile"
              className="inline-flex min-h-[46px] items-center gap-2 rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-5 text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]"
            >
              <span>Android App &amp; Architecture</span>
              <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
