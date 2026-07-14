---
name: Atlas OS Mission 6 — Workflow Engine
description: Architecture, constraints, and gotchas for the Workflow Engine orchestration subsystem
---

## What was built

Full workflow orchestration engine: Registry → Runner → Scheduler → Persistence → Plugin system → 10 templates → REST API → Workflow Dashboard.

## File layout

**DB schema:** `lib/db/src/schema/workflow.ts` — 4 tables: `workflow_definitions`, `workflow_runs`, `workflow_step_runs`, `workflow_history`

**Backend:** `artifacts/api-server/src/workflow-engine/`
- `types.ts` — all types: WorkflowStatus (9), StepStatus (7), StepType (10), WorkflowType (10), WorkflowContext, RunnerOptions, etc.
- `workflow-registry.ts` — WorkflowRegistry class + singleton; in-memory by id and type
- `workflow-repository.ts` — WorkflowRepository class + singleton; Drizzle CRUD for all 4 tables
- `workflow-runner.ts` — WorkflowRunner class + singleton; handles sequential/conditional/parallel, pause/resume/cancel, retry w/ exponential backoff, waiting state polling
- `workflow-builder.ts` — WorkflowBuilder fluent API; `.create().addStep().build()`
- `workflow-context.ts` — createWorkflowContext, mergeVariables, evaluateExpression (safe dot-path evaluator, no eval())
- `workflow-state.ts` — WorkflowState; legal transition table + isTerminal/isActive
- `workflow-validator.ts` — WorkflowValidator; definition + step validation
- `workflow-scheduler.ts` — WorkflowScheduler + singleton; triggerByType, triggerById, cancelProjectRuns
- `workflow-engine-service.ts` — WorkflowEngineService + singleton (public façade); loads 10 templates on init
- `steps/base-step.ts` — abstract BaseStep; initialize/execute/validate/rollback/retry/timeout/health
- `steps/step-factory.ts` — StepFactory.create(def); registerFactory() for plugins
- `steps/implementations/` — 10 step classes: action, condition, decision, input, approval, validation, notification, delay, retry, rollback
- `templates/index.ts` — 10 empty WorkflowDefinition objects (one per WorkflowType)
- `plugins/plugin-interface.ts` — 4 plugin interfaces: StepPlugin, TemplatePlugin, ActionPlugin, ContextEnrichmentPlugin + WorkflowPluginRegistry singleton

**Routes:** `artifacts/api-server/src/routes/v1/workflows.ts` — mounted at root `/api/v1` via `router.use("/", workflowsRouter)` in index.ts
- GET/POST `/workflow-definitions`, GET `/workflow-definitions/:defId`
- GET/POST `/workflow-runs`, GET/PATCH `/workflow-runs/:runId`, GET `/workflow-runs/:runId/history`
- GET/POST `/projects/:id/workflow-runs`

**Events added:** WorkflowStarted, WorkflowCompleted, WorkflowFailed, WorkflowCancelled, WorkflowPaused, WorkflowResumed, WorkflowStepCompleted, WorkflowStepFailed

**Frontend:** `artifacts/atlas-os/src/`
- `types/workflow.ts` — mirrors backend types
- `hooks/use-workflows.ts` — 7 hooks + 3 mutations
- `components/workflow/StepStatusBadge.tsx`, WorkflowRunCard.tsx, WorkflowGraph.tsx, WorkflowDashboard.tsx
- `pages/workflows.tsx` — route page
- Workflows nav item added to Sidebar (GitBranch icon)
- `/workflows` route registered in App.tsx

**Docs:** `docs/WorkflowEngine.md`, `WorkflowArchitecture.md`, `WorkflowSDK.md`, `WorkflowExamples.md`

## Key design decisions

**WorkflowGraph.tsx:** Must use `{ ReactFlow }` named import from `@xyflow/react`, not `import ReactFlow` (default). Using default import causes `TS2604: JSX element type 'ReactFlow' does not have any construct or call signatures`. Same pattern as GraphVisualization.tsx.

**Node labels:** Do not pass JSX as Node.data.label — use plain strings. JSX in node data causes TypeScript type inference issues with ReactFlow's generic Node type.

**Event publishing:** Atlas events are flat objects — all fields at top level. Do NOT use a `payload` wrapper. Wrong: `{ type: "WorkflowStarted", payload: { runId } }`. Right: `{ type: "WorkflowStarted", runId, timestamp }`.

**WorkflowValidator export:** Exported as `WorkflowValidator` (object/namespace), not `workflowValidator` (instance). Use `WorkflowValidator.validateDefinition(def)`.

**Waiting state (input/approval steps):** Steps signal waiting by returning `error: "WAITING:<key>"`. Runner polls `workflow_runs.variables[key]` every 2s until set. Inject via `PATCH /workflow-runs/:id { action: "provide-input", variables: { key: value } }`.

**Templates:** 10 templates ship with zero steps — all templates are empty by design (steps added mission-by-mission). Runs on empty templates complete immediately (0 steps = instant completion).

**Routes mounting:** Workflow router is mounted at root (`router.use("/", workflowsRouter)`) so it handles both `/workflow-*` and `/projects/:id/workflow-*` paths.

**lib/db rebuild:** After adding workflow.ts schema, `cd lib/db && npx tsc -p tsconfig.json` was run before api-server typecheck.
