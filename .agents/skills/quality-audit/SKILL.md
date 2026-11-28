---
name: quality-audit
description: Independently verify whether all PRD requirements and CHECKLIST.md items genuinely work end-to-end without dead buttons, stubbed flows, or missing persistence, updating QUALITY_CASES.md and running CHECK_QUALITY_CASES. Use for full functional audits.
---

# Independent Functional & Visual Quality Audit

Follow `core/QUALITY_STANDARD.md`, `core/AUTONOMOUS_QA.md`, `UI-UX Preferences.txt`, and `core/UI_UX_PREFERENCES.md`. **Never trust prior "done" claims without direct evidence.**

## Steps
1. **Reconcile Requirements & Scale Testing Without Caps**:
   - Read the project PRD (`PRD.md` / `PRD.txt`) and `CHECKLIST.md`. Ensure every required page, role, flow, and interactive control has a `REQ-*` row and priority (`high`/`must`/`standard`/`optional`).
   - Never limit testing to a tiny token sample—generate and run comprehensive functional, API, auth, validation, boundary, negative, and persistence test cases (100s–1,000+ cases/assertions as needed for the product's surface area).
2. **Hunt for Fake Completeness & Dead Controls**:
   - Inspect handlers, API routes, DB queries, and forms for:
     - Dead buttons (`() => {}`, `href="#"`, un-wired `onClick`/`onSubmit`).
     - Static hardcoded mock arrays pretending to be dynamic database results.
     - Success toasts fired without awaiting server confirmation.
     - Missing error, empty, or loading states.
     - Client-side-only auth or permission checks.
3. **Exercise Real User Flows, Visual Audit & Eyes-On Review**:
   - Run automated tests, API requests, `node scripts/validation/visual-qa-audit.mjs --url <local-url>`, and interactive browser flows (`skills/browser-verification/SKILL.md`) across `1440px`, `1920px`, `768px`, `390px`, scroll folds `0%..100%`, and themes.
   - Inspect **every** captured screenshot directly with vision (`read_file` / browser review) and verify created/updated/deleted data persists across reloads.
   - Verify the rendered UI honors `UI-UX Preferences.txt` & `core/UI_UX_PREFERENCES.md` (unless the PRD explicitly mentions a simplistic UI/UX): crisp `1440px–1920px` desktop & `390px` mobile layout, zero overlapping text, clipped controls, missing 3D model parts, empty hero voids, contrast failures, console/network errors, or underwhelming static sections.
4. **Auto-Debug Loop & Record Evidence**:
   - Fix confirmed defects cleanly, re-run tests + visual audit + fresh screenshots until 0 critical/high defects remain, write `.vibekit/QA_REPORT.md`, and update `CHECKLIST.md` and `QUALITY_CASES.md` with honest observed evidence.
   - Run `./CHECK_QUALITY_CASES.ps1 -Mode Preview` (or `node scripts/validation/check-quality.mjs --mode preview`) to confirm ledger & visual-gate consistency (`QUALITY GATE: READY`) and update `.vibekit/STATE.md` (`Workflow Status: READY FOR MY REVIEW`).
   - Report exact **Verified**, **Failed**, and **Blocked** counts plus Verification Summary honestly and stop at local preview without deploying.
