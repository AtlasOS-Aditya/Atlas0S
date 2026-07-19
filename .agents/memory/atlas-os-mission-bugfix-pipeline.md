---
name: Atlas OS — Intelligence Pipeline Bug Fixes (Private Beta Hardening)
description: Root causes and fixes for BUG-001 through BUG-013 in the repository intelligence pipeline.
---

## Root causes

### BUG-001 — Vue false positive on React+Vite projects
`FRAMEWORK_RULES` in `framework-detector.ts` had `vite.config.ts` in the Vue rule's `files` array.
Any project using Vite (React, Svelte, Solid, etc.) also has `vite.config.ts` → Vue was detected before React.
**Fix:** Removed `vite.config.ts` from Vue's files list (kept `vue.config.js`). Added a separate Vite rule BEFORE the Vue rule so Vite is correctly identified as a build tool, not a UI framework signal.

### BUG-002/003/004 — Build/start/dev commands and output dir missing in monorepos
`build-analyzer.ts` only read `ctx.rootPackageJson.scripts`. In a pnpm workspace, the root `package.json` only has orchestration scripts (`turbo build`, `pnpm -r run build`), not real deployment commands.
**Fix:** Rewrote build-analyzer to detect "orchestration" scripts via regex, then fall back to scanning all `ctx.packageJsons` for the best frontend package using a scoring function (frontend dep signals + real build script). Added `detectOutputDir()` that reads `vite.config` content for `outDir` and falls back to framework-specific defaults (`.next`, `dist`, `build`, etc.). Added `outputDirectory: string | null` to `BuildResult` in `types.ts`.

### BUG-005 — No primary deployable app selection in monorepos
`monorepo-analyzer.ts` enumerated packages but never selected the "primary" deployable app.
Also missed depth-3 package.json files (inside `apps/web/`, `packages/frontend/`, etc.).
**Fix:** Added `scorePrimary()` (same logic as build-analyzer's frontend scorer), added `primaryApp: string | null` to `MonorepoResult`. Added depth-3 package.json enumeration to the `packages` list.

### BUG-010 — Zero dependencies reported for pnpm workspace roots
`dependency-analyzer.ts` read only `ctx.rootPackageJson.{dependencies, devDependencies}`. Workspace roots have neither — only devDeps for tooling, and internal `workspace:*` refs.
**Fix:** Rewrote to aggregate across ALL `ctx.packageJsons`, deduplicating by name and skipping `workspace:*` version strings.

### BUG-006/README — False "add build script" and "add README" recommendations
`health-scorer.ts` recommended adding a build script whenever `report.build.buildCommand` was null (which was always null before BUG-002 fix). Also penalized for missing README even when `replit.md` exists.
**Fix:** BUG-006 is fixed automatically by the build-analyzer fix. README check now also accepts `replit.md` and `README.txt`.

### BUG-012 — Auth penalizes deployment readiness for non-auth apps
`readiness-analyzer.ts` `buildSecurityCategory()` marked the auth check as "warning" severity, placing it in `warnings` and penalizing the weighted score even for apps that simply don't need auth.
**Fix:** Changed both auth-related items to "optional" severity → they appear in `improvements`, not `warnings`, and don't penalize the deployment readiness score.

### BUG-013 — File tree prioritizes .git and node_modules above source dirs
`FileTreeNode` in `project-detail.tsx` rendered children in DB order with no sorting.
**Fix:** Added `sortNodes()`: directories before files; `INTERNAL_DIRS` (.git, node_modules, .nx, .turbo, etc.) and hidden (`.`-prefixed) items last; `SOURCE_DIRS` (src, app, apps, packages, etc.) first; alphabetical otherwise. Applied to both root nodes and all child node lists.

## Key decisions

- `isOrchestration()` regex covers turbo, nx run-many, lerna run, pnpm -r/-recursive/--filter, yarn workspaces run. Expand if new tools are added.
- `FRONTEND_DEP_SIGNALS` in both build-analyzer and monorepo-analyzer must stay in sync.
- `outputDirectory` is now a required field of `BuildResult` (not optional) — all construction points must set it.
- `primaryApp` is set to `pkg.name` (from package.json name field), not the directory path.

**Why:** Workspace roots always have a `workspaces` field — excluding them from scoring correctly isolates child packages.
