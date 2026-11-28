---
name: browser-verification
description: Visually and interactively verify a rendered web application across desktop (1440px-1920px), tablet (768px), and mobile (390px) viewports using the best available browser tool or honest manual fallback. Use in Stages 4-6 and UI/UX audits.
---

# Browser & Visual Verification

Follow `core/QUALITY_STANDARD.md`, `core/AUTONOMOUS_QA.md`, and `core/UI_UX_PREFERENCES.md` (§7 Finish & Visual Quality Bar).

## 1. Tool Selection (Best Available First — Never Skip Without Genuine Sandbox Block)
1. **`node scripts/validation/visual-qa-audit.mjs --url <local-url>` + Playwright**: Primary automated engine crawling discovered routes across `1440x900`, `1920x1080`, `768x1024`, and `390x844`, scroll folds `0%..100%`, Dark/Light themes, reduced-motion, safe interactive controls, console/page/network errors, `browser-layout-probe.js`, screenshots (`.qa/screenshots/`), and `.vibekit/QA_REPORT.md`. If Playwright isn't installed in the project and browser binaries can run locally, install/run it rather than skipping visual QA.
2. **Chrome DevTools MCP** (`skills/chrome-devtools/SKILL.md`): Fast DOM probes (`browser-layout-probe.js`), console/network inspection, multi-viewport resizing, scroll-fold screenshots, and interactive clicks/fills.
3. **Antigravity `browser` Subagent**: Delegate multi-step live user journeys and visual review when active.
4. **Strict Sandbox Fallback Only**: Never invent visual inspection results! Only if the environment genuinely blocks all browser tools, run `node scripts/validation/visual-qa-audit.mjs --url <local-url> --http-only`, perform static CSS/JSX/DOM/responsive review + unit/DOM tests, disclose the exact browser-tool limitation in `.vibekit/QA_REPORT.md`, and give the owner concise visual checks.

## 2. Visual, Interactive & Eyes-On Inspection Matrix
Check every primary route/screen across:
- **Viewports**: `1440x900` & `1920x1080` (Desktop), `768x1024` (Tablet), `390x844` (Mobile).
- **Scroll Folds**: `0%`, `25%`, `50%`, `75%`, `100%` (catching sticky bleed-through, stuck `opacity: 0` scroll animations, empty hero voids, large vertical gaps).
- **Themes & Accessibility**: Dark and Light modes (if themeable), `prefers-reduced-motion: reduce`, WCAG AA contrast, `>= 44px` mobile touch targets.
- **Media, 3D & Interactive States**: Zero broken images/videos/SVGs, zero zero-size `<canvas>` / missing 3D parts, working tabs/accordions/modals (`Escape` + backdrop close), form validation, empty/loading/error states, and zero console/page/network errors.
- **Mandatory Eyes-On Screenshot Vision Review**: Open and inspect captured screenshots directly (`read_file` / visual review) against `UI-UX Preferences.txt` and `core/UI_UX_PREFERENCES.md`.
- **Auto-Debug Convergence**: Loop Test -> Diagnose -> Fix -> Retest -> Re-screenshot until **0 critical/high defects** remain, then record clean pass in `.vibekit/QA_REPORT.md`.
