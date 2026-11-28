# Autonomous Pre-Preview QA, Visual Verification & Auto-Debug Protocol

> **Zero-Tolerance Rule:** Never stop at `READY FOR MY REVIEW` with untested features, uninspected visuals, console/network errors, broken images/3D, dead controls, or unresolved defects. Code on disk is **not** proof that an application works or looks right.

---

## 1. Core Principles

1. **Test Everything Before the Owner Sees It**: Every build (`BUILD MY PROJECT`), overhaul, feature addition, or UI/UX improvement must pass exhaustive automated functional, runtime, and visual browser verification—including autonomous bug diagnosis, repair, and re-verification—before stopping at `READY FOR MY REVIEW`.
2. **No Artificial Cap on Testing (Scale to 100s–1,000+ Cases/Assertions as Needed)**: Do not stop after 3–5 superficial smoke checks. Scale the test suite, route crawl, interactive control sweep, and multi-viewport/multi-fold DOM assertions to match the application's real surface area—even if that means executing hundreds or 1,000+ test cases and assertions across every route, role, form, state, viewport, and scroll fold.
3. **Eyes-On Visual Proof Is Mandatory for UI/Web Apps**: Passing a build or unit test does not verify layout, contrast, imagery, motion, or 3D framing. Capture rendered screenshots across viewports, scroll folds, and themes and inspect every screenshot directly with vision against `UI-UX Preferences.txt` and `core/UI_UX_PREFERENCES.md`.
4. **Autonomous Convergence Loop**: Test -> Diagnose -> Fix -> Retest. Any code edit invalidates earlier results; re-run affected tests, regression checks, fresh visual audits, and fresh screenshots after the final edit.

---

## 2. The 5 Mandatory Verification Layers

### Layer 1 — Static & Local Build Gate
- Run stack-appropriate typechecks (`tsc --noEmit`, `mypy`, `cargo check`, etc.), linters, schema/migration validation, and a **local compilation / production build** (e.g., `npm run build`) to catch SSR/CSR mismatches, missing imports, invalid routes, and bundle issues early. *(Remember: local test builds are allowed; never deploy or push to a live branch.)*

### Layer 2 — Exhaustive Functional, API, Auth, Validation & Persistence Matrix
Verify every `REQ-*` in `CHECKLIST.md` with unit, integration, API, and end-to-end checks:
- **Happy paths** across all user roles and primary journeys.
- **Negative, boundary & invalid input cases**: empty fields, malformed payloads, extreme lengths, duplicate keys, invalid dates/numbers, missing required params.
- **UI states**: loading, empty/zero-result, inline error recovery, and success feedback.
- **Security & authorization**: unauthenticated access (`401`), cross-user / IDOR attempts (`403`), server-side validation (`400`/`422`), and RLS isolation where applicable.
- **Persistence**: confirm created, edited, and deleted records survive full page reloads and server restarts.

### Layer 3 — Full Route & Interactive Control Crawl (Zero Dead Controls)
- Visit every route/page in the app (including dynamic/detail pages, auth gates, settings, 404).
- Exercise every navigation link, button, tab, accordion, dropdown, filter/search/sort control, theme toggle, drawer, modal (open -> interact -> `Escape` -> backdrop close), and form submission.
- Verify **0 dead controls** (`href="#"` no-ops, empty `onClick`, un-wired forms, or fake success toasts).

### Layer 4 — Automated Multi-Viewport × Multi-Fold × Multi-Theme Visual & DOM Audit
Run `node scripts/validation/visual-qa-audit.mjs --url <local-url>` (and/or `skills/reference-ui-analysis/references/browser-layout-probe.js` via Chrome DevTools MCP, Playwright, or Antigravity `browser` subagent) across:
- **Viewports**: Desktop (`1440x900` and `1920x1080`), Tablet (`768x1024`), and Mobile (`390x844`).
- **Scroll Folds**: `0%`, `25%`, `50%`, `75%`, and `100%` per route/viewport.
- **Themes & Accessibility**: Dark and Light modes (if themeable) and `prefers-reduced-motion: reduce`.

Assert **zero** occurrences of:
- Uncaught JS `pageerror`s, `console.error`s, or React/Next hydration mismatches.
- Failed network requests (`4xx`/`5xx`) or missing assets (`404` fonts, CSS, JS, images, media).
- Broken/distorted `<img>`s, broken `<video>`s, empty `<svg>`s, or zero-size `<canvas>` / 3D containers.
- Horizontal overflow (`scrollWidth > clientWidth`) on any viewport.
- Overlapping text/elements, header/navbar occluding hero headings or CTAs, or sticky-stack transparent bleed-through.
- Clipped buttons/labels/headings, offscreen controls, or collapsed narrow headings.
- Sections stuck at `opacity: 0` after scrolling into view or under `prefers-reduced-motion: reduce`.
- WCAG AA contrast failures (`< 4.5:1` normal text, `< 3.0:1` large text).
- Empty hero voids, giant blank vertical scroll gaps, comically oversized desktop typography, or undersized mobile touch targets (`< 40px` / `44px`).
- Placeholder leaks (`Lorem ipsum`, `TODO:`, `TBD`, `Coming soon` on required flows, `[object Object]`, `undefined`, `NaN`).

### Layer 5 — Mandatory Eyes-On Screenshot Vision Review
- Capture screenshots under `.qa/screenshots/` (or via Chrome DevTools MCP / `browser` subagent) for key routes across Desktop (`1440x900`), Mobile (`390x844`), scroll folds (`0%`, `50%`, full page), and alternate theme (if supported).
- Open and inspect **every** screenshot directly with vision (`read_file` or browser review) to catch visual defects DOM probes cannot see: awkward framing, uninspired/generic layout, clipped 3D models, messy spacing, jarring color clashes, frozen-looking sections, or weak visual hierarchy against `UI-UX Preferences.txt` and `core/UI_UX_PREFERENCES.md`.

---

## 3. Browser Tool Priority & Honest Fallback
1. **`scripts/validation/visual-qa-audit.mjs` + Playwright** (or install locally in project/npx if Node/Playwright is available for full multi-viewport × multi-fold automation and screenshots).
2. **Chrome DevTools MCP** (`skills/chrome-devtools/SKILL.md`: `navigate_page`, `resize_page`, `take_screenshot`, `evaluate_script` with `browser-layout-probe.js`, `list_console_messages`, `list_network_requests`, `click`, `fill`).
3. **Antigravity `browser` Subagent** for multi-step interactive journeys and visual verification.
4. **Strict Sandbox Fallback Only**: Do **not** excuse skipping live browser verification when Chrome DevTools MCP, `browser` subagent, or Playwright is usable. Only if the execution sandbox genuinely lacks all browser automation capabilities, run `node scripts/validation/visual-qa-audit.mjs --url <local-url> --http-only` alongside full unit/DOM/API tests, record the exact environment constraint in `.vibekit/QA_REPORT.md` and `QUALITY_CASES.md`, and give the owner concise visual checks to verify.

---

## 4. Autonomous Test -> Diagnose -> Fix -> Retest Convergence Loop
1. Run Layers 1–5 against the running local app.
2. Log every failure (failing test, console/network error, layout probe finding, or screenshot defect).
3. Fix root causes cleanly (never suppress errors, skip assertions, or swap real logic for mocks).
4. **Re-run** affected checks, full regression tests, `visual-qa-audit.mjs`, and fresh screenshot inspection after edits.
5. Repeat autonomously until **Open Critical Defects: 0** and **Open High Defects: 0**.
   - If the same root cause fails **3 distinct fix attempts**, pause patching symptoms, re-read server/browser logs, DOM structure, and state flow from scratch, and re-architect the broken slice cleanly (or call `enter_plan_mode` if running under Antigravity Orchestrator).

---

## 5. Required Pre-Preview Artifact: `.vibekit/QA_REPORT.md`
Before setting `Workflow Status: READY FOR MY REVIEW`, write `.vibekit/QA_REPORT.md` (and verify `CHECK_QUALITY_CASES.ps1 -Mode Preview` / `node scripts/validation/check-quality.mjs --mode preview` passes `QUALITY GATE: READY`):

```markdown
# Autonomous Pre-Preview QA Report

- **Status**: PASSED
- **Last Verified**: YYYY-MM-DD HH:MM
- **Mode**: full-browser (or http-only if browser sandbox unavailable)
- **Total Test Cases / Assertions Executed**: <integer>
- **Routes Verified**: <count & list>
- **Viewports & Themes Verified**: 1440x900, 1920x1080, 768x1024, 390x844 (Dark & Light, Reduced Motion)
- **Screenshots Visually Reviewed**: <count & paths>
- **Console/Page/Network Errors**: 0
- **Open Critical Defects**: 0
- **Open High Defects**: 0
- **Debug Cycles Completed (Defects Found & Auto-Fixed)**: <count & concise summary>

## Verification Summary
- Layer 1 (Static & Build): <commands & outcome>
- Layer 2 (Functional / API / Auth / Persistence): <test suites & counts>
- Layer 3 (Interactive Control Sweep): <controls exercised, 0 dead controls>
- Layer 4 (Multi-Viewport & Multi-Fold DOM/Layout Audit): <probe & audit summary>
- Layer 5 (Eyes-On Screenshot Review): <visual observations across desktop, mobile, folds, themes>
```
