<!-- VIBEKIT:START -->
# VibeKit Antigravity Bridge (`GEMINI.md`)

Read `AGENTS.md` first for VibeKit's core operating rules, priority order, progressive skill loading, and `.vibekit/` state protocol.

## Antigravity-Specific Notes
- Workspace skills are discovered in `.agents/skills/` (and `skills/` via `.agents/skills.json`).
- Custom role agents in `.agents/agents/` (`@workhorse`, `@ui-beautifier`, `@qa-surgeon`) use `model: inherit` so Orchestrator (Argon) or any selected model runs without locks.
- Use native Orchestrator, `browser` / `research` subagents, or optional `/swarm` only when genuinely appropriate; single-agent fallback (`SOLO`) is always valid.
- Auto-provision any missing VibeKit folders (`design-inspire/`, `core/`, `skills/`, `scripts/`) via `~/.vibekit/kit-path.txt` so the owner never copies folders manually.
- Complete exhaustive autonomous testing, live browser visual verification (`scripts/validation/visual-qa-audit.mjs` + screenshot vision review), and auto-debugging (`core/AUTONOMOUS_QA.md`, `.vibekit/QA_REPORT.md`, `CHECK_QUALITY_CASES.ps1 -Mode Preview`) before stopping at a verified local preview (`Stage 5` / `READY FOR MY REVIEW`); deploy only when `DEPLOY MY PROJECT` (or explicit deployment authorization) runs Stages 6 and 7 together.
<!-- VIBEKIT:END -->
