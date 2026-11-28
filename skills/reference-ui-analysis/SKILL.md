---
name: reference-ui-analysis
description: Evaluate an existing UI, my-design/home.html prototype, or design-inspire assets, decide what to preserve vs. overhaul, and run automated DOM/layout probes. Use when building from a design reference or auditing an existing frontend.
---

# Reference UI Evaluation & Layout Analysis

## 1. Evaluating Supplied References
- **`my-design/home.html` (or similar approved prototype)**:
  - Inspect layout structure, typography, CSS tokens, themes, motion choreography, and responsive rules.
  - Determine if the owner requested close fidelity (`SPECIAL CASE 3`) or creative elevation. If close fidelity leaves responsive defects, accessibility gaps, or missing app states, fix those defects while preserving the core visual identity. If ambiguity between strict pixel matching vs. creative redesign materially changes the product, ask concisely.
- **`design-inspire/` media (auto-provisioned, zero manual copying)**:
  - VibeKit installers automatically copy `design-inspire/` into the project when missing (while preserving custom user inspiration files). Use strictly for craft/mood/motion ambition—never copy text, branding, or fixed layouts verbatim.
- **Existing Codebase UI (`IMPROVE UI/UX` Redesign)**:
  - Read `UI-UX Preferences.txt` and `core/UI_UX_PREFERENCES.md` first (mandatory unless the PRD explicitly mentions a simplistic UI/UX).
  - Diagnose specific visual failures first (empty hero, blank gaps, motionless backgrounds, flat generic cards, weak hierarchy, hidden capabilities behind toggles, subtle/missing scroll motion, downgraded 2D instead of real 3D, weak contrast, clipped mobile layout, overlapping text, or comically oversized headings) before refactoring. Preserve working business logic and routes.

## 2. Automated DOM, Media, Contrast & Layout Probe
Run `node scripts/validation/visual-qa-audit.mjs --url <local-url>` or execute `references/browser-layout-probe.js` inside Chrome DevTools MCP / Playwright to capture machine-readable evidence (`summary.critical`, `summary.high`, `summary.checksExecuted`) of:
- Horizontal overflow (`horizontal_overflow` with offending element selectors).
- Broken or distorted media & 3D (`broken_image`, `distorted_image`, `broken_video`, `empty_svg`, `empty_canvas`).
- Overlapping text (`text_overlap`), header occlusion (`header_occludes_content`), sticky transparent bleed-through (`sticky_transparent_bleed`), clipped or offscreen controls (`clipped_control`, `offscreen_control`), and small mobile touch targets (`small_touch_target`).
- Collapsed/missing/duplicate headings (`collapsed_heading`, `missing_h1`, `multiple_h1`), oversized/tiny typography (`oversized_typography`, `tiny_typography`), empty hero voids (`empty_hero_void`), and large vertical gaps (`large_vertical_void`).
- Stuck `opacity: 0` scroll sections (`stuck_invisible_content`), WCAG AA contrast failures (`low_contrast_text`), dead links (`dead_hash_link`, `invalid_link`, `missing_anchor`), unlabeled controls (`unlabeled_control`), placeholder leaks (`placeholder_copy`), `hidden_focusable`, and `modal_focus_outside`.

Fix every genuine critical/high finding, inspect screenshots directly (`core/AUTONOMOUS_QA.md`), and re-run verification until `summary.critical === 0 && summary.high === 0`.
