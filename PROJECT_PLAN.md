# Diamond Classic — PROJECT_PLAN.md

> **AI Workflow Rules:**
> - **Source of Truth:** Always read this file before proposing or editing code.
> - **Scope:** Only modify files required for the active task under `Current Milestone`. Do not refactor unrelated screens or simulation loops unless asked.
> - **Safety:** Preserve existing state/save schemas and UI orientation/layout behavior.

## 1. Architecture & Core Specs
- **Repo:** `diamond-classic` (TypeScript / React `.tsx`).
- **Entry & Orchestrator:** `index.tsx` mounts `App.tsx` (central state owner, no router; tab/viewMode-driven).
- **Simulation Engines (root):** `baseballEngine.ts`, `baseballTypes.ts`, `constants.ts`, `liveGameEngine.ts`, `defenseEngine.ts`, `franchiseEngine.ts`, `draftAndMinorsEngine.ts`, `tradeEngine.ts`, `dilemmaEngine.ts`, `aiManagerEngine.ts`, `leagueWireEngine.ts`, `gmCareerEngine.ts`, `historyAndRecordsEngine.ts`, `staffEngine.ts`, `rosterLegality.ts`.
- **Core UI Views:** `GameDayView.tsx`, `GameDayStadiumLayer.tsx`, `DashboardViews.tsx`, `DashboardModals.tsx`, `FranchiseViews.tsx`, `DraftView.tsx`, `GMContractOffersPanel.tsx`, `ClubhouseHubView.tsx`, `SeasonSelectorView.tsx`, `HistoryView.tsx`, `LeagueWireView.tsx`, `BackgroundMusic.tsx`, `lazyViews.tsx`.
## 2. Current Milestone
- **Active Goal:** Restore missing project scaffold (`package.json`, `index.html`, `vite.config.ts`) and align `./components/` import paths so the repo builds cleanly locally.
- **Files Involved:** `App.tsx`, `lazyViews.tsx`, `tsconfig.json` (plus moving UI files into `components/` OR updating imports).
- **Constraints:** Do not alter any game logic or simulation engines while fixing the build structure.

## 3. Backlog (Next Up)
- [ ] Run initial codebase audit with OpenCode (`plan` mode) to verify entry point and missing config files
- [ ] Verify 162-game simulation speed and catch any edge-case freezes/NaN stats
- [ ] Review pitcher relief hook & carryover fatigue logic
- [ ] Check mid-season draft, minor league promotion, and GM contract transitions

## 4. AI Role Handoffs
- **Gemini (Web):** High-level architecture, new mechanics specs, and updating this plan.
- **Claude Sonnet (Web):** Deep logic reviews, math/simulation balancing, and isolated bug fixes.
- **OpenCode (`plan` → `build`):** Reading the repo, making multi-file edits, running tests, and committing changes.

## 5. Known Bugs / Tech Debt
- Missing `package.json`, lockfile, `vite.config.*`, and `index.html` in repo root.
- Import mismatch: `App.tsx` imports `./components/...`, but `.tsx` files are currently flat in the repo root.

## 6. Session Handoff Log
- **2026-12-20:** GitHub upload — Re-uploaded `diamond-classic` `.tsx` files (`fa8b386`) — Add `PROJECT_PLAN.md` and run OpenCode `plan` audit.