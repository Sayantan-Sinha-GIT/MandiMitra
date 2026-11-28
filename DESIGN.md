# Design: MandiMitra (Deccan Trading Floor)

## Visual World

**Deccan Trading Floor / Architectural Commodity Exchange.** Inspired by dawn APMC wholesale produce yards, stenciled timber crate vermilion marks, iron market ledgers, and high-contrast Swiss agricultural broadsheets. Rejects generic dark-green SaaS pill cards, eyebrow tags, section numbers, and photo badge clutter.

## Tokens & Contrast

### Dark Theme (`:root, html.dark` — Volcanic Obsidian + Electric Vermilion + Raw Saffron)
- `--bg-canvas`: `#0A0908`
- `--bg-surface`: `#13110F`
- `--bg-elevated`: `#1C1916`
- `--bg-band`: `#100E0C`
- `--text-primary`: `#F5F2EB`
- `--text-secondary`: `#C9C2B6`
- `--text-muted`: `#9E9689`
- `--accent`: `#FF572E` (`--accent-ink: #0A0908`, contrast `6.29:1`)
- `--accent-bright`: `#FF7854`
- `--signal`: `#F2B830` (`--signal-ink: #120E06`)
- `--positive`: `#45D09E`
- `--danger`: `#FF7070`
- `--border-subtle`: `rgba(245, 242, 235, 0.14)`
- `--border-strong`: `rgba(245, 242, 235, 0.28)`

### Light Theme (`html.light` — Mineral Stone Broadsheet + Iron-Oxide Vermilion + Ochre)
- `--bg-canvas`: `#F4F1EA`
- `--bg-surface`: `#FBF9F4`
- `--bg-elevated`: `#EAE5DB`
- `--bg-band`: `#EFECE3`
- `--text-primary`: `#12100E`
- `--text-secondary`: `#332E29`
- `--text-muted`: `#575047`
- `--accent`: `#B82E0F` (`--accent-ink: #FFFFFF`, contrast `6.25:1`)
- `--accent-bright`: `#B82E0F`
- `--signal`: `#8A5600` (`--signal-ink: #FFFFFF`)
- `--positive`: `#0F6E4A`
- `--danger`: `#B42318`
- `--border-subtle`: `rgba(18, 16, 14, 0.14)`
- `--border-strong`: `rgba(18, 16, 14, 0.30)`

## Typography

- **Display (`h1–h4`, `.font-display`):** `Bricolage Grotesque` (`600`, `700`, `800`), `-0.025em` tracking.
- **Body:** `Hanken Grotesk` (`400`, `500`, `600`, `700`).
- **Tabular Telemetry & Ledgers (`.font-mono-num`):** `Azeret Mono` (`400`, `500`, `600`, `700`) with `font-variant-numeric: tabular-nums`.

## Geometry, Motion & Rules

- **Framing:** Architectural `rounded-[2px]` boxes and controls paired with crisp `1px` structural hairlines (`divide-x` / `divide-y`). Zero `rounded-full` pill buttons or overlaid tags over imagery.
- **Copy Discipline:** Zero em-dashes or en-dashes, zero eyebrow pills above headings, zero section numbers.
- **Cinema Motion Choreography:**
  - `SmoothScrollController`: Desktop Lenis smooth inertia scroll synced with `gsap.ticker` + `ScrollTrigger`, paired with fixed top vermilion laser progress rail (`scaleX: 0 -> 1`).
  - `HeroTopographyCanvas`: 3D projected perspective corridor terrain reacting to cursor depth & scroll pitch, curved Bezier freight beams with tapered comet pulses, expanding APMC radar beacons, and drifting ambient motes.
  - **6 Scroll & Interactive Movements**:
    1. Hero curtain clip reveal + vermilion rule sweep + desktop pointer 3D tilt (`gsap.quickTo`) + scroll parallax divergence + `.ken-burns-active` + `.cinema-sheen` & `.cinema-scanline`.
    2. Opposing dual-track scroll-scrubbed kinetic typography ribbon (`xPercent` left vs right) with `.outline-display` hollow display lettering.
    3. 3D perspective tilt-out (`perspective: 1400`, `rotateX`) on the Auction Broadsheet + `AnimatePresence` shutter-wipe lot switching.
    4. Sticky Split-Screen Cinema Director Stage (`lg:sticky` solid opaque right media viewport) with continuous `ScrollTrigger` vertical curtain wipes, opposing zoom, and reactive step rails.
    5. 3D perspective Freight Workbench + spring-animated `motion.div` 10T reefer cargo bays + animated rolling `.highway-dashes` road strip.
    6. Staggered kinetic 4-Role Switchboard + horizontal curtain-wipe stage transitions.
  - Zero `opacity: 0` traps on scroll sections and full `prefers-reduced-motion: reduce` support.
