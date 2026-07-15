---
name: Atlas OS Mission 12A.1 — Deployment Plan Generator (Backend)
description: New StructuredDeploymentPlan domain model, generator, service method, and route added to existing deployment-planner module.
---

## LB-002 — Automatic First Vercel Deployment
- **`types.ts`**: added `DeploymentMeta { projectId?, deploymentId?, deploymentUrl?, deploymentStatus? }`; `ProviderDeployResult` extended with `deploymentMeta?: DeploymentMeta`
- **`vercel-deployer.ts`** — three changes:
  1. **Trigger fix**: removed `repoId` from `POST /v13/deployments` gitSource — Vercel resolves the repo from the project's linked `gitRepository`; previously sent `"owner/repo"` string (invalid, Vercel needs numeric ID)
  2. **Existing project (409) env upsert**: new private `upsertEnvVars()` calls `POST /v9/projects/{projectId}/env` for each payload env var; 400/409 responses treated as non-errors (var already present)
  3. **Rich metadata**: `deploymentMeta` now returns `projectId`, `deploymentId`, `deploymentUrl`, `deploymentStatus`; trigger failure sets status to `"trigger_failed"` without failing the run
- **`vercel-deployer.test.ts`**: 10 new vitest tests (53 total across both test files); mock pattern uses `vi.stubGlobal("fetch", vi.fn())` + `mockResolvedValueOnce` chains

## LB-001 — Smart Deployment Target Selector
- **New file**: `deployment-engine/deployment-target-selector.ts` — pure deterministic rule engine, no DB/API calls
- **Class**: `DeploymentTargetSelector` with `select(payload) → DeploymentTargetResult` and `getVercelFrameworkSlug(name) → string | undefined`
- **Types added to `types.ts`**: `TargetDecision` (provider, reason, confidence, serviceType?, frameworkSlug?), `DeploymentTargetResult` (frontend|backend|database|selectionSummary)
- **Integration point**: orchestrator calls selector after payload extraction, before STEP 2; uses `targetResult.frontend.frameworkSlug` for Vercel (fixes Blocker #2 — was passing display name "Next.js" not slug "nextjs"), `targetResult.backend.serviceType` for Render (fixes Blocker #4 — was always "web_service")
- **Render deployer**: `serviceType?: "web_service" | "static_site"` + `outputDirectory?` added; `static_site` uses `serviceDetails: { buildCommand, outputDir, pullRequestPreviewsEnabled }`
- **Sentinel handling**: `signal()` helper in selector — "UNKNOWN", "DETECTED", "N/A", "" all treated as absent (same convention as orchestrator's `isSentinel()`)
- **Test coverage**: 43 tests in `deployment-target-selector.test.ts`, vitest added to api-server devDeps; `pnpm test` added to scripts
- **Provider rules summary**: Next.js/Remix/Nuxt/SvelteKit → Vercel; Gatsby/Astro → Netlify; React/Vue/Angular/Vite/Svelte → Vercel; Node.js/Python/Deno → Render; Go/Rust → Railway; PostgreSQL/Neon → Neon; MySQL → PlanetScale; MongoDB → Atlas; Redis → Upstash; SQLite → none; ORM signals → low-confidence fallback

## Sprint Task 2 — Provider Payload Consumption
- **3 files only** — `vercel-deployer.ts`, `render-deployer.ts`, `deployment-orchestrator.ts`
- **Sentinel filter**: `isSentinel()` helper in orchestrator rejects `"UNKNOWN"`, `"DETECTED"`, `"N/A"` before passing to providers; both deployers only receive real values
- **Vercel**: `VercelDeployOptions` extended with `buildCommand?`, `outputDirectory?`, `envVars?`; project creation body now injects `environmentVariables` array (target: production+preview+development, type: plain)
- **Render**: `RenderDeployOptions` extended with `buildCommand?`, `envVars?`; hardcoded `"npm install && npm run build"` replaced with `opts.buildCommand ?? "npm install && npm run build"`; `envVars` injected as `[{key,value}]` array on service body
- **Orchestrator**: extracts `payloadFrontendBuildCmd`, `payloadFrontendOutputDir`, `payloadFrontendFramework`, `payloadBackendStartCmd`, `payloadEnvVars` after payload logging; forwards into deployer calls; `payload === undefined` → all `resolved()` return `undefined` → deployers use existing defaults (fully backward compatible)

## Sprint Task 1 — Deployment Payload Bridge
- **Wiring only** — no new services, engines, or deployers; 7 files touched (including 1 pre-existing bug fix)
- **`DeploymentPayloadInput`** added to `deployment-engine/types.ts` — backend mirror of the frontend `DeploymentPayload`; `StartDeploymentInput.payload?` extended
- **Route** `deployment-runs.ts` extracts `payload` from POST body and forwards to service
- **Service** `deployment-service.ts` stores payload in `run.metadata` and forwards to orchestrator
- **Orchestrator** `deployment-orchestrator.ts` — `run()` accepts `payload?`; logs status/providers/confidence after validate step; provider calls UNCHANGED
- **Hook** `use-deployment-runs.ts` — `StartDeploymentVariables` interface exported; `payload?: DeploymentPayload` added to mutation type
- **Deploy page** `deployment-run.tsx` — fetches `useStructuredPlan` + `useSmartQuestions` for selected project; computes `deploymentPayload` with `generateDeploymentPayload(plan, questions, {})`; passes to `startMutation.mutateAsync`
- **Bug fixed**: `deployment-plan-service.ts` line 258 — `"env_vars"` → `"environment"` (correct `QuestionCategory` value)

**Key constraint:** answers are `{}` on the deploy page (Smart Question answers live in StructuredPlanView state, different page). Detected plan values are forwarded; UNKNOWN fields stay UNKNOWN. Next sprint should wire plan-specific answers or persist them.

## M-012A.4 Deployment Payload Generator
- **Pure frontend** — no new backend route. Payload is assembled client-side from plan + answers.
- **New type** `DeploymentPayload` (+ `DeploymentPayloadStatus`) appended to `types/deployment-plan.ts`
- **New lib** `src/lib/deployment-payload-generator.ts` — `generateDeploymentPayload(plan, questions, answers)` pure function; `TITLE_TO_FIELD` map links question titles to plan fields; missingRequirements = required unanswered questions
- **New component** `DeploymentPayloadPanel.tsx` — READY/INCOMPLETE badge, progress %, missing requirements list, JSON preview in ScrollArea; receives `payload + totalQuestions + answeredQuestions` props
- **Modified** `SmartQuestionsPanel.tsx` — made controlled: removed internal `answers` state, added `answers` + `onAnswerChange` props
- **Modified** `StructuredPlanView.tsx` — answer state lifted into `PlanContent`; `useSmartQuestions` called once and shared; `useMemo` for payload; both panels wired

**Key mapping:** question `title` → plan field (e.g. "Frontend Build Command" → `frontend.buildCommand`; env_vars category → `environment[title]`)
**Status logic:** READY if `questions.filter(q.required && !answers[q.id]).length === 0`

## M-012A.3 Smart Questions Engine
- **New engine** `deployment-planner/smart-questions-engine.ts` — `SmartQuestionsEngine.derive(plan)` returns `SmartQuestion[]` from a `StructuredDeploymentPlan`; never asks for known values
- **New service method** `DeploymentPlanService.getSmartQuestions(projectId)` — calls `generateStructured` then `derive`
- **New route** `GET /deployment-plan/smart-questions` — declared before `/:planId` wildcard to avoid shadowing
- **New frontend type** `SmartQuestion` + `SMART_QUESTION_CATEGORY_LABELS` appended to `types/deployment-plan.ts`
- **New hook** `use-smart-questions.ts` — `useSmartQuestions(projectId)` GET query, 60s stale
- **New component** `SmartQuestionsPanel.tsx` — local `useState` for answers (no persistence), progress bar, "Deployment Ready" badge, grouped by category
- **Modified** `StructuredPlanView.tsx` — renders `SmartQuestionsPanel` at bottom using `plan.projectId`

**Question derivation rules:** missing env vars → password/text; build_config gaps only if frontend/backend detected; database only if provider UNKNOWN AND recommendation exists; port is optional (required: false)

## M-012A.2 UI additions
- **New types** appended to `src/types/deployment-plan.ts`: full `StructuredDeploymentPlan` mirror of the backend model
- **New hook** `src/hooks/use-structured-plan.ts`: `useStructuredPlan(projectId)` — useQuery wrapping POST, 60s stale, auto-generates on tab open; `useRefreshStructuredPlan` for manual invalidation
- **New component** `src/components/deployment-plan/StructuredPlanView.tsx`: read-only rendering of all 8 plan sections; UNKNOWN → italic "Unknown"
- **Modified** `src/pages/project-detail.tsx`: added "DEPLOY PLAN" tab (trigger + content) between Decisions and File Tree

## What was built (M-012A.1)
- **New types** in `deployment-planner/types.ts`: `StructuredDeploymentPlan`, `StructuredFrontend`, `StructuredBackend`, `StructuredDatabase`, `StructuredEnvironment`, `StructuredSequenceStep`, `StructuredProviderRecommendations`, `StructuredProviderOption`, `StructuredSummary`, `DetectedOrUnknown`
- **New generator** `deployment-planner/plan-generator.ts` — `PlanGenerator` class, exported as `planGenerator`
- **New service method** `DeploymentPlanService.generateStructured(projectId)` — reads AIContext + readiness + provider recs, delegates to planGenerator
- **New route** `POST /api/v1/projects/:id/deployment-plan/structured` in `routes/v1/deployment-plan.ts`

## Key design decisions
**Why:** Mission spec required a focused 8-section domain model (Project/Frontend/Backend/Database/Environment/DeploymentSequence/ProviderRecommendations/Confidence/Summary) separate from the M-009 full plan.

**Rule:** Uses "UNKNOWN" (literal string) for any field that cannot be detected from existing analysis — never invents values.

**How to apply:** The generator reuses `recommendationEngine.generate()` (filters to frontend/backend/database roles), `aiEngineService.getContext()`, and `deploymentReadinessService.analyze()`. Does NOT re-run repository analysis.

## Confidence formula
- 60% weight on readiness score (0–100)
- 40% weight on field completeness (frontend fw, backend fw, database detected, build/start command, package manager)

## Output directory inference
- Maps framework name substring → default output dir (next→.next, vite→dist, react→build, angular→dist, nuxt→.output, etc.)
- Falls back to UNKNOWN

## Migration tool detection
- Scans `ctx.dependencies.production + development` for known substrings (prisma, drizzle-kit, typeorm, sequelize-cli, knex, alembic, flyway, liquibase, django, db-migrate)
- Falls back to UNKNOWN
