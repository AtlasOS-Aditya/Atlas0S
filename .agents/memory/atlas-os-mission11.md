---
name: Atlas OS Mission 11 — One-Click Deployment (MVP)
description: Async deployment pipeline for Vercel (frontend), Render (backend), Neon (database)
---

## What was built

Fire-and-forget deployment pipeline: HTTP handler creates a DB record and returns immediately; orchestrator runs async and writes status/logs to DB; frontend polls every 2s while active.

## DB schema (2 new tables)

- `lib/db/src/schema/deployment-runs.ts` — `deployment_runs` table: id, projectId, planId (nullable), status, triggeredAt, completedAt, updatedAt, errorMessage, frontendUrl, backendUrl, databaseUrl, frontendProvider, backendProvider, databaseProvider, metadata (jsonb)
- same file — `deployment_run_logs` table: id, runId, step, provider, level (info|success|warning|error), message, timestamp
- Exported from `lib/db/src/schema/index.ts`

## Backend layout

`artifacts/api-server/src/deployment-engine/`
- `types.ts` — DeploymentRunStatus, DeploymentLogLevel, DeploymentRun, DeploymentLog, StartDeploymentInput, ProviderDeployResult
- `deployment-run-repository.ts` — DeploymentRunRepository singleton; `setStatus(id, status, extra?)` accepts optional extra fields (urls, providers, completedAt)
- `deployment-log-repository.ts` — DeploymentLogRepository singleton; `append(runId, step, level, message, provider?)`
- `vercel-deployer.ts` — `vercelDeployer.deploy(opts)`: verifies token via `/v2/user`, creates project via `POST /v9/projects` (handles 409 conflict gracefully), triggers deployment via `POST /v13/deployments`, returns `{ success, url, message, logs }`
- `render-deployer.ts` — `renderDeployer.deploy(opts)`: verifies token via `/v1/owners?limit=1`, creates web service via `POST /v1/services`, returns `{ success, url, message, logs }`
- `neon-connector.ts` — `neonConnector.connect(opts)`: verifies token via `/api/v2/projects?limit=10`, records primary project connection string, returns `{ success, url, message, logs }`
- `deployment-orchestrator.ts` — `deploymentOrchestrator.run(runId, projectId, planId)`: full pipeline with status transitions and per-step DB logging; credentials found by searching credentials table by provider (prefers `valid`, falls back to `untested`)
- `deployment-service.ts` — `deploymentService.start(input)`: creates run, fires orchestrator without await, returns queued run immediately; also `cancel(id)`, `retry(id)` (creates new run)

## REST routes (mounted at `/api/v1/deployments`)

```
POST   /deployments/start         { projectId, planId? } → 201 queued run
GET    /deployments               ?projectId= (optional) → list runs
GET    /deployments/:id           → single run
GET    /deployments/:id/logs      → log array (ordered by timestamp)
POST   /deployments/:id/cancel    → update status to cancelled
POST   /deployments/:id/retry     → start fresh run with same project/plan
```

Mounted in `artifacts/api-server/src/routes/v1/index.ts` BEFORE credentials router.

## Frontend layout

- `src/types/deployment-run.ts` — all types + STATUS_LABELS/COLORS/BG, LOG_LEVEL_COLORS/PREFIXES, isTerminalStatus()
- `src/hooks/use-deployment-runs.ts` — useDeploymentRuns, useDeploymentRun (polls 2s when active=true), useDeploymentLogs (polls 2s when active), useStartDeployment, useCancelDeployment, useRetryDeployment
- `src/components/deployment-run/DeploymentStatusCard.tsx` — progress bar pipeline visualization, error display, live URLs, timing, cancel/retry buttons
- `src/components/deployment-run/DeploymentLogsPanel.tsx` — fixed-height scrollable log terminal; auto-scrolls when isLive; columns: timestamp | STEP | Provider | prefix+message
- `src/components/deployment-run/DeploymentSummary.tsx` — shown after terminal status; frontend/backend/database URL rows, stats grid, timestamps
- `src/pages/deployment-run.tsx` — uses `useListProjects` from `@workspace/api-client-react` (NOT a custom hook); project picker dropdown + Deploy Now button in header; left sidebar run history list; right panel splits status+summary / logs

## Route & nav

- Frontend route `/deploy` → `DeploymentRunPage`
- Sidebar: "Deploy" (Play icon) added BEFORE Repositories item

## Key constraints

- **No `useProjects` hook exists** — use `useListProjects` from `@workspace/api-client-react` with `{ limit: 50, status: "all" }` params; response is `{ items: Project[] }`
- **Credential lookup by provider** — orchestrator queries `credentials` table directly with `eq(credentials.provider, providerName)`; prefers `valid` status, falls back to `untested`; if all 3 providers missing → fails immediately
- **Partial success counts as completed** — if at least one of frontend/backend/database succeeded, status is `completed` (not `failed`)
- **Vercel 409 on duplicate project name** is handled gracefully (fetches existing project instead of erroring)
- **lib/db build rule** — after schema changes, always `cd lib/db && npx tsc -p tsconfig.json` before api-server typecheck; then `npx drizzle-kit push --force` to migrate
- **5 pre-existing TypeScript errors** in atlas-os (`buttonVariants` in shadcn components, `query` param in project-detail.tsx) — do not fix; they predate Mission 11
