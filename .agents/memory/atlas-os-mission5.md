---
name: Atlas OS Mission 5 — AI Context & Decision Engine
description: Architecture, constraints, and gotchas for the AI Engine subsystem (rule-based, no LLM)
---

## What was built

Full AI reasoning infrastructure: Context Engine → Rule Engine → Decision Engine → Recommendation Engine → Explanation Engine → Decision Dashboard. No external LLM calls.

## File layout

**Backend:** `artifacts/api-server/src/ai-engine/`
- `types.ts` — AIContext, Decision, Recommendation, Explanation, Rule, RuleEngineResult, DecisionResult, DecisionType (10 types)
- `plugins/interfaces.ts` — AIProviderPlugin, DecisionProvider, ContextProvider, ReasoningProvider (interfaces only, no implementations)
- `context/context-builder.ts` — assembles AIContext from IntelligenceReport + KnowledgeGraph; ContextBuilder class + singleton
- `context/context-cache.ts` — in-memory TTL (1h); ContextCache class + contextCache singleton
- `context/context-validator.ts` — 0-100 completeness score; used to weight decision confidence
- `context/context-serializer.ts` — JSON/YAML/Markdown export
- `context/context-versioning.ts` — monotonic version per project (mirrors graph versioning)
- `context/context-repository.ts` — DB CRUD for project_ai_context + project_decision tables
- `rules/rule-engine.ts` — dot-path field resolver + condition evaluator + weighted confidence
- `rules/all-rules.ts` — 46 rules across 10 decision types; pure data (no logic)
- `decision/decision-engine.ts` — orchestrates Rule→Recommendation→Explanation; produces one Decision per type
- `decision/recommendation-engine.ts` — 29 condition-gated templates; filters by AIContext state
- `decision/explanation-engine.ts` — WHY/HOW/TRADEOFFS/RISKS/ALTERNATIVES per type; MANDATORY on every decision
- `ai-engine-service.ts` — public façade; fire-and-forget async build; auto-runs decision pipeline post-build

**DB tables:** `project_ai_context`, `project_decision` (lib/db/src/schema/project-ai-context.ts)

**Routes:** `artifacts/api-server/src/routes/v1/ai-engine.ts` — mounted at `/projects/:id/ai-engine`
- GET `/context`, POST `/context/build` (202), GET `/context/status`
- GET `/decisions`, POST `/decisions/analyze`
- GET `/recommendations`, GET `/explanations`, GET `/history`

**Events added:** AIContextBuildStarted, AIContextBuildCompleted, AIContextBuildFailed, AIAnalysisCompleted

**Auto-trigger chain:** ZipExtracted → Intelligence → AnalysisCompleted → Graph → GraphBuildCompleted → AIContextBuild (fully automatic end-to-end)

**Frontend:** `artifacts/atlas-os/src/components/ai-engine/`
- `ConfidenceBadge.tsx` — green/amber/red threshold badge
- `DecisionCard.tsx` — per-decision accordion (recommendations, explanation, rule signals)
- `ContextSummaryCard.tsx` — completeness/deployment progress bars, security and build summary
- `DecisionDashboard.tsx` — state machine (none/building/failed/ready), 4 stat cards, inner tabs (Overview, Decisions, Recommendations, Explanations), Rebuild/Export toolbar

**Project detail:** "Decisions" tab added after "Knowledge Graph"

## Key design decisions

**Confidence weighting:** `adjustedConfidence = ruleResult.confidence × (completenessScore / 100)`. Low-data projects get lower confidence even if all rules match.

**DecisionStatus thresholds:** completenessScore < 30 → insufficient_data; adjustedConfidence ≥ 0.6 → confident; else → uncertain.

**Explanation is mandatory:** DecisionEngine always calls ExplanationEngine; no decision is returned without WHY/HOW/TRADEOFFS/RISKS/ALTERNATIVES.

**req.body guard:** `(req.body ?? {})` pattern used for all POST routes (same as graph routes).

**Rule dot-path resolver:** `rules/rule-engine.ts` uses a simple dot-path `field.subfield` resolver. Array access like `databases[0].hasORM` will resolve to undefined if array is empty (condition evaluates false — safe).

**AI Provider plugin readiness:** `plugins/interfaces.ts` defines all four interfaces. Mission 6 implements AIProviderPlugin to enrich decisions without changing DecisionEngine.

**lib/db rebuild:** Same constraint as M3/M4 — after adding project-ai-context.ts schema, `cd lib/db && npx tsc -p tsconfig.json` required before api-server typecheck.
