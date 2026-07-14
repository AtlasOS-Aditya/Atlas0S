---
name: Atlas OS Mission 3 — Project Intelligence Engine
description: Architecture, constraints, and gotchas for the intelligence analysis subsystem
---

## What was built

Project Intelligence Engine: on every ZIP upload, analysis is auto-triggered, runs async, and stores a JSON report in `project_intelligence` DB table. Frontend Intelligence tab polls for results.

## File layout

All backend intelligence code lives under `artifacts/api-server/src/intelligence/`:
- `types.ts` — all shared types including `DetectionContext`, `IntelligenceReport`, `ProjectIntelligenceStatus`
- `scanner/project-scanner.ts` — structural analysis from DB file records
- `detectors/` — one file per detection category (framework, language, package-manager, database, orm, auth, storage, ai-provider)
- `analyzers/` — env, build, dependency, monorepo, health-scorer
- `report-generator.ts` — assembles full report from all detectors/analyzers
- `intelligence-service.ts` — async orchestrator (triggerAnalysis → runs in background)

DB table: `project_intelligence` in `lib/db/src/schema/project-intelligence.ts`
Repository: `artifacts/api-server/src/repositories/intelligence-repository.ts`
Routes: `artifacts/api-server/src/routes/v1/intelligence.ts` (mounted at `/projects/:id/intelligence` with mergeParams)

## Key design decisions

**Async pattern**: `POST /projects/:id/intelligence/analyze` returns 202 immediately with `analysisId`. Analysis runs in background via `Promise.catch()`. Frontend polls every 2s via `refetchInterval` in React Query.

**Why:** Zip reading + detection can take time for large projects; blocking the HTTP response would cause timeouts and poor UX.

**Auto-trigger**: ZipExtracted event → intelligence service auto-triggers. Subscribed in `src/index.ts`.

**Content loading**: Downloads the stored ZIP from localStoragePlugin, uses AdmZip to extract key files (package.json, .env, docker-compose, etc.) into a `contentMap`. Only ~30 key filenames are extracted — not all files. Handles root-folder prefix detection.

**DetectionContext**: Shared by all detectors. Contains `filePaths`, `fileNames`, `extensions` (Map), `contentMap`, `packageJsons[]`, `rootPackageJson`, `allDependencyNames`.

**No codegen for intelligence routes**: Frontend uses raw `fetch` + custom hooks in `src/hooks/use-intelligence.ts` instead of regenerating the Orval client. This avoids touching the codegen pipeline. Types are manually kept in sync at `artifacts/atlas-os/src/types/intelligence.ts`.

## DB migration constraint

After adding new tables to `lib/db/src/schema/`, you MUST:
1. Run `pnpm --filter @workspace/db run push-force` to migrate the DB
2. Run `cd lib/db && npx tsc -p tsconfig.json` to rebuild declaration files
3. Only then run `pnpm --filter @workspace/api-server run typecheck` — otherwise TS2305 "module has no exported member" errors appear

**Why:** `lib/db` is a composite TypeScript project. Its `.d.ts` files in `dist/` are what `api-server` reads — the source isn't read directly. Stale `.tsbuildinfo` cache can also cause false errors; delete `lib/db/tsconfig.tsbuildinfo` if needed.

## Progress component extension

Added `indicatorClassName` prop to `artifacts/atlas-os/src/components/ui/progress.tsx` so IntelligencePanel can color score bars by value. The interface is exported as `ProgressProps`.

## Intelligence route mounting

Routes are mounted with `mergeParams: true` to access `:id` from the parent route:
```typescript
// In v1/index.ts:
router.use("/projects/:id/intelligence", intelligenceRouter);
// In v1/intelligence.ts:
const router = Router({ mergeParams: true });
```

## Events added

Three new events in `events.ts` + `AtlasEventMap`: `AnalysisStarted`, `AnalysisCompleted` (includes durationMs, healthScore), `AnalysisFailed`.
