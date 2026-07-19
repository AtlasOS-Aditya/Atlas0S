---
name: Atlas OS Single Source of Truth (Task #1)
description: SSoT changes — AIContext extended with outputDirectory/monorepoTool/primaryApp, plan-generator fixed, GitHub auto-use added, regression tests added.
---

# Single Source of Truth — Key Rules & Decisions

## AIContext extensions
- `AIContextBuild.outputDirectory: string | null` — always mapped from `report.build.outputDirectory`
- `AIContextArchitecture.monorepoTool: string | null` — mapped from `report.monorepo.tool`
- `AIContextArchitecture.primaryApp: string | null` — mapped from `report.monorepo.primaryApp`
- Any code constructing a mock `AIContext` must include these nullable fields or TypeScript will error

## Plan Generator — outputDirectory priority
`buildFrontend()` now checks `ctx.build.outputDirectory` FIRST (intelligence-detected), then falls back to `OUTPUT_DIR_MAP[frameworkName]`, then `UNKNOWN`. The OUTPUT_DIR_MAP maps `react → "build"` (CRA default; Vite projects have "dist" from intelligence so they never hit the map).

## Smart Questions — hasBackend fix
`hasBackend` requires `framework !== UNKNOWN` OR `(runtime !== UNKNOWN && startCommand !== UNKNOWN)`. Runtime alone (Node.js inferred from TypeScript) does NOT make a project a backend — pure frontend Vite apps would otherwise get spurious "Backend Start Command" and "Backend Port" questions.

**Why:** A React+Vite monorepo has `runtime = "Node.js"` (from TypeScript language detection) but no backend. Old logic fired 2 build_config questions every time.

## StructuredDeploymentPlan.missingFields
Added `missingFields: StructuredMissingField[]` to the plan type. `computeConfidenceAndMissing()` returns both `confidence` and the list. Each entry has `{ field, reason }` for user-facing display. Frontend does not surface this yet (see Task #2).

## GitHub auto-use in intelligence-service.ts
`buildContextFromGitHub(projectId)` checks for a linked GitHub repo via `repositoryService.listForProject()`, finds any stored `github` provider credential, then calls `getRepoTree` + `getFileContent` to build a `DetectionContext` without a ZIP. `_runAnalysis` tries this first, falls back to ZIP/DB.

**How to apply:** Credentials are global (not project-scoped in the schema). The function picks the first credential with `provider === "github"`. If multiple PATs exist for different orgs this may fail silently — fall back is automatic.

## Regression tests
`artifacts/api-server/src/intelligence/intelligence-pipeline.test.ts` — 26 tests covering React+Vite+pnpm monorepo and Express+Drizzle+npm. Run with `pnpm run test`. Tests assert no UNKNOWN in detected fields, no spurious smart questions, correct AIContext mapping.
