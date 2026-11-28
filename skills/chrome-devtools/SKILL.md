---
name: chrome-devtools
description: Use Chrome DevTools MCP for live browser inspection, screenshots across desktop and mobile viewports, console/network error diagnosis, DOM/style inspection, and running browser-layout-probe.js.
---

# Chrome DevTools MCP Verification

Use when `chrome-devtools` MCP tools (`new_page`, `list_pages`, `navigate_page`, `resize_page`, `take_screenshot`, `take_snapshot`, `evaluate_script`, `list_console_messages`, `list_network_requests`, `click`, `fill`) are available.

## Procedure
1. **Open Target**: Call `list_pages` or `new_page` to obtain `pageId`, then `navigate_page` to the local preview URL and `wait_for` key content.
2. **Test Multi-Viewport & Multi-Fold Proportions**:
   - `resize_page` across desktop (`1440x900`, `1920x1080`), tablet (`768x1024`), and mobile (`390x844`).
   - Scroll across folds (`0%`, `25%`, `50%`, `75%`, `100%`) and test theme toggle + `prefers-reduced-motion` if supported.
   - Call `take_screenshot` on key pages/folds/viewports and inspect every screenshot visually for overlap, clipping, contrast, sticky bleed-through, empty hero voids, 3D framing, or comically oversized headings.
3. **Inspect Console & Network**:
   - Call `list_console_messages` and `list_network_requests` to assert **0 runtime JS errors**, **0 hydration mismatches**, **0 404 assets**, and **0 failed API calls**.
4. **Run Upgraded Layout Probe & Interactive Smoke Checks**:
   - Pass `skills/reference-ui-analysis/references/browser-layout-probe.js` into `evaluate_script` at each viewport/fold and assert `summary.critical === 0 && summary.high === 0` (overflow, text overlap, header occlusion, broken media/canvas, stuck invisible content, contrast, touch targets, dead hash links, placeholder leaks).
   - Use `take_snapshot` + `click`/`fill` to exercise real user controls and confirm state changes persist across reloads.
5. **Auto-Debug Loop**: Fix every defect, re-run the probe + screenshots, update `.vibekit/QA_REPORT.md` (`core/AUTONOMOUS_QA.md`), and repeat until clean.
