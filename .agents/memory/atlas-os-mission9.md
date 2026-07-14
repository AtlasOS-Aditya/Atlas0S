---
name: Atlas OS Mission 9 — Deployment Planner (MVP)
description: Deployment Planner engine, DB schema, routes, and UI for generating complete deployment plans
---

## What was built

A full Deployment Planner that combines AI Context + Provider Intelligence + Readiness answers to generate a complete deployment plan with provider recommendations, ordered steps, environment variables, cost estimates, and risk analysis.

## File layout

**DB schema:** `lib/db/src/schema/deployment-plan.ts` — 2 tables: `deployment_plans`, `deployment_plan_history`. Added `export * from "./deployment-plan"` to schema/index.ts.

**Backend:** `artifacts/api-server/src/deployment-planner/`
- `types.ts` — all types: ProviderRole (6), ProviderRecommendation, DeploymentStep, EnvVarItem, CostEstimate, CostBreakdownItem, RiskItem, ProjectSummary, DeploymentPlan, DeploymentPlanHistoryItem, AnswerMap
- `recommendation-engine.ts` — RecommendationEngine + singleton; generates recommendations for frontend/backend/database/storage/authentication/ai_provider; uses PROVIDER_KNOWLEDGE static data for pros/cons/tradeoffs; skips database and ai_provider if not applicable
- `step-builder.ts` — StepBuilder + singleton; generates ordered deployment steps based on recommendations + answers; 7-10 steps depending on services
- `risk-analyzer.ts` — RiskAnalyzer + singleton; generates risks across 5 categories (deployment, configuration, security, dependency, service); sorted by severity
- `cost-estimator.ts` — CostEstimator + singleton; uses PROVIDER_COSTS static data; computes total min/max + per-service breakdown + free tier info
- `env-var-analyzer.ts` — EnvVarAnalyzer + singleton; combines detected env vars from AIContext with provider-specific required vars from PROVIDER_ENV_VARS; detects missing vars
- `plan-exporter.ts` — PlanExporter + singleton; `toJSON(plan)` and `toMarkdown(plan)` — PDF is browser print
- `deployment-plan-repository.ts` — DeploymentPlanRepository + singleton; Drizzle CRUD for both tables; savePlan() upserts
- `deployment-plan-service.ts` — DeploymentPlanService + singleton (public façade); generate(), getLatestPlan(), getPlanById(), listPlans(), getHistory(), exportPlan()

**Routes:** `artifacts/api-server/src/routes/v1/deployment-plan.ts` — mounted at `/projects/:id` with `{ mergeParams: true }`:
- `GET /projects/:id/deployment-plan` — latest plan (or null)
- `POST /projects/:id/deployment-plan/generate` — generate new plan
- `GET /projects/:id/deployment-plan/history` — plans list + history log
- `GET /projects/:id/deployment-plan/:planId` — specific plan by ID
- `GET /projects/:id/deployment-plan/:planId/export?format=json|markdown` — export

Mounted in `routes/v1/index.ts` as named export: `import { deploymentPlanRouter } from "./deployment-plan"` (uses named export, not default).

**Frontend:** `artifacts/atlas-os/src/`
- `types/deployment-plan.ts` — all types + UI helpers (ROLE_LABELS, ROLE_COLORS, ROLE_BG, SEVERITY_COLORS, SEVERITY_BG, STEP_CATEGORY_COLORS)
- `hooks/use-deployment-plan.ts` — useLatestPlan, usePlanHistory, useGeneratePlan, useExportPlan
- `components/deployment-plan/PlanProjectSummary.tsx` — project summary with stack grid, frameworks, env vars, readiness score bar
- `components/deployment-plan/PlanProviderCard.tsx` — provider card with score bars, cost/time metrics, expandable pros/cons/tradeoffs/alternatives
- `components/deployment-plan/PlanChecklist.tsx` — interactive checklist with step toggle (client-side only, not persisted)
- `components/deployment-plan/PlanEnvVars.tsx` — env var table with user input for missing values; sensitive toggle reveal
- `components/deployment-plan/PlanCostEstimate.tsx` — cost breakdown with free tier info and scaling limits
- `components/deployment-plan/PlanRiskAnalysis.tsx` — risks grouped by severity with mitigation
- `components/deployment-plan/PlanExportButtons.tsx` — Markdown + JSON (API download) + PDF (window.print)
- `components/deployment-plan/DeploymentPlanDashboard.tsx` — main dashboard: 7 tabs (Overview/Providers/Checklist/Env Vars/Cost/Risks/History), stat cards, export buttons, disabled Deploy button
- `pages/deployment-plan.tsx` — page wrapper; fetches projects with `j.items ?? j.data` pattern

**Sidebar:** Added "Plan" nav item with `Map` icon at `/deployment-plan`

## Key design decisions

**Named export on route:** `deploymentPlanRouter` uses named export (`export const`) not default export — import must use `{ deploymentPlanRouter }`, not `import deploymentPlanRouter`.

**lib/db must be built before api-server typecheck:** When schema changes are made to lib/db, run `cd lib/db && npx tsc -p tsconfig.json` to emit declaration files, THEN run api-server typecheck. Otherwise TypeScript project references use stale `.d.ts` from dist/ and can't find new table names.

**AIContext actual types (not assumed):**
- `ctx.languages` is `Array<{name, percentage, fileCount}>` — use `.languages[0]?.name`, not `.languages[0]`
- `ctx.dependencies` is `{production: AIContextDependency[], development: AIContextDependency[], total: number, hasLockFile: boolean}` — NOT an array. Spread: `[...ctx.dependencies.production, ...ctx.dependencies.development]`
- `AIContextDatabase` has `name`, `confidence`, `hasORM`, `ormName` — NOT `type` or `orm`
- `AIContext` requires: `id`, `builtAt`, `intelligenceId`, `graphId`, `projectType`, `nodeCount`, `relationshipCount`, `issues`, `completenessScore`, `completenessScore` — don't forget when building a fallback context

**Export endpoint URL:** Export uses `planId` from the plan record, not the project ID. Frontend `useExportPlan` calls `/api/v1/projects/placeholder/deployment-plan/${planId}/export` — the `placeholder` segment is overridden by the actual project routing since the plan ID is globally unique.

**Plan status:** `draft` when readiness < 100, `ready` when readiness = 100, `exported` after any export action. Deploy button is always disabled — labeled "Deploy (Mission 10)".

**Confidence formula:** `Math.round(readinessScore * 0.5 + avgRecommendationConfidence * 0.5)` — blends readiness with provider selection confidence.
