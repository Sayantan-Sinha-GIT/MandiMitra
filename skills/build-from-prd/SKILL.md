---
name: build-from-prd
description: Build a complete working application from PRD.md, PRD.txt, or another clearly identifiable PRD across auto-setup, planning, architecture, implementation, design refinement, and local verification, stopping at a local preview without deploying. Use when starting a project from a PRD.
---

# Build Application from PRD (`BUILDING` -> `READY FOR MY REVIEW`)

Follow `core/RULES.md`, `core/WORKFLOW.md`, `core/QUALITY_STANDARD.md`, `core/AUTONOMOUS_QA.md`, `core/SECURITY.md`, `UI-UX Preferences.txt`, and `core/UI_UX_PREFERENCES.md`.

## Steps
1. **Zero Manual Folders & Auto-Setup (`Stage 0`)**:
   - The owner never manually copies `design-inspire/`, `UI-UX Preferences.txt`, `core/`, `skills/`, `.agents/`, or `scripts/`. If ANY of `AGENTS.md`, `core/WORKFLOW.md`, `core/AUTONOMOUS_QA.md`, `UI-UX Preferences.txt`, `design-inspire/`, `skills/build-from-prd/SKILL.md`, or `scripts/validation/visual-qa-audit.mjs` is missing from the target workspace, locate the kit via `~/.vibekit/kit-path.txt` (or standard kit folders) and run project-local installation automatically without asking the owner to run setup scripts manually.
   - Locate and read the entire PRD (`PRD.md`, `PRD.txt`, or any clearly identifiable PRD file), `.vibekit/STATE.md` (if present), and existing repo manifests (`core/STACK_DETECTION.md`).
   - Check `my-design/` (supplied design reference) and the auto-provisioned `design-inspire/` (optional visual mood only).
   - Never overwrite existing working code if resuming or upgrading; reconcile state first.
2. **Plan Requirements (`Stage 1`)**:
   - Extract all roles, flows, screens, data models, integrations, and constraints into `CHECKLIST.md` (`REQ-01`, `REQ-02`, ... with `high`/`must`/`standard`/`optional` priority).
   - Initialize `.vibekit/STATE.md` (`Workflow Status: BUILDING`) and `.vibekit/DECISIONS.md` (`core/STATE_PROTOCOL.md`).
   - Resolve routine technical decisions independently with `(default)`; ask the owner only about materially blocking choices or paid dependencies.
3. **Architect & Select Design Direction (`Stage 2`)**:
   - Choose a lean, reliable stack honoring the PRD and free tiers where unspecified.
   - Establish visual identity from `UI-UX Preferences.txt` and `core/UI_UX_PREFERENCES.md` (mandatory unless the PRD explicitly mentions a simplistic UI/UX), honoring PRD functional specifics, `my-design/`, and `skills/frontend-design/SKILL.md`.
4. **Implement Core Vertical Slices (`Stage 3`)**:
   - Build frontend, state, backend routes, validation, auth, persistence, and provider wiring (`skills/provider-onboarding/SKILL.md`).
   - Wire 100% of interactive controls—zero dead buttons, fake handlers, or undisclosed stubs.
5. **Refine Design, Exhaustive Autonomous QA & Auto-Debug Loop (`Stages 4–5`)**:
   - Follow `core/AUTONOMOUS_QA.md` without artificial test-count caps (scale to 100s–1,000+ cases/assertions as needed):
     - Run static checks (`lint`, `typecheck`, local compilation/production build) and comprehensive functional, API, auth, validation, negative/boundary, and persistence tests.
     - Start the detected local preview server and execute `node scripts/validation/visual-qa-audit.mjs --url <local-url>` (plus Chrome DevTools MCP / Playwright / `browser` subagent as needed, `skills/browser-verification/SKILL.md`) across `1440x900`, `1920x1080`, `768x1024`, and `390x844`, scroll folds `0%..100%`, Dark & Light modes, and `prefers-reduced-motion: reduce`.
     - Inspect **every** captured screenshot directly with vision (`read_file` / visual review) against `UI-UX Preferences.txt` and `core/UI_UX_PREFERENCES.md`.
     - Loop autonomously (**Test -> Diagnose -> Fix -> Retest**) until 0 critical/high functional, runtime (`console.error`/`pageerror`/`4xx`/`5xx`), or visual defects remain.
   - Write `.vibekit/QA_REPORT.md` (`Status: PASSED`), update `QUALITY_CASES.md` and `CHECKLIST.md` with real observed evidence, and verify `CHECK_QUALITY_CASES.ps1 -Mode Preview` (`node scripts/validation/check-quality.mjs --mode preview`) reports `QUALITY GATE: READY`.
   - Ensure the local preview server is running with the final verified code, and update `.vibekit/STATE.md` (`Workflow Status: READY FOR MY REVIEW`) and `.vibekit/HANDOFF.md`.
6. **Stop at Local Preview (`CRITICAL STOP RULE`)**:
   - Do **not** deploy, publish, or push to a live/deployment-triggering branch, or run the final release deployment stage.
   - Never invent a preview URL or falsely claim completion. If blocked (e.g., missing external key), state the exact blocker clearly.
   - Share a concise Verification Summary (total tests/assertions passed, routes/viewports/screenshots inspected, debug cycles resolved, 0 critical/high defects open) and ask the owner to review the local preview and explain that when satisfied they can paste `DEPLOY MY PROJECT` from `START_HERE.txt`.
