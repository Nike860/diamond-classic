# Diamond Classic — PROJECT_PLAN.md

> **AI Workflow Rules:**
> - **Source of Truth:** Always read this file before proposing or editing code.
> - **Scope:** Only modify files required for the active task under `Current Milestone`. Do not refactor unrelated screens or simulation loops unless asked.
> - **Safety:** Preserve existing state/save schemas and UI orientation/layout behavior.

## 1. Architecture & Core Specs
- **Repo:** `diamond-classic` (TypeScript / React `.tsx`, currently flat in the repo root).
- **League Structure:** 30 teams, 2 leagues, 6 divisions.
- **Season Loop:** 162-game regular season, All-Star Game, playoffs, and mid-season draft.
- **Core Modules Visible:** `App.tsx`, `GameDayView.tsx`, `GameDayStadiumLayer.tsx`, `DashboardViews.tsx`, `DashboardModals.tsx`, `FranchiseViews.tsx`, `DraftView.tsx`, `GMContractOffersPanel.tsx`, `BackgroundMusic.tsx`.
- **Target / Platform:** Exported from Google Play Playground to GitHub.

## 2. Current Milestone
- **Active Goal:** Confirm all export/config files are present and map simulation vs. UI state flow.
- **Files Involved:** `App.tsx`, `GameDayView.tsx`, `DashboardViews.tsx`
- **Constraints:** Keep mobile UI readable without overlapping elements; do not break recent uploads.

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
- Verify whether `package.json`, `tsconfig.json`, and entry/build scripts are present below the fold in the root directory.

## 6. Session Handoff Log
- **2026-12-20:** GitHub upload — Re-uploaded `diamond-classic` `.tsx` files (`fa8b386`) — Add `PROJECT_PLAN.md` and run OpenCode `plan` audit.
