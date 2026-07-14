# Atlas OS — AI Architecture

## Overview

Mission 5 delivers the AI Context Engine and Decision Engine for Atlas OS. The design is **provider-agnostic**, **fully deterministic**, and **extensible** — all reasoning is rule-based today, with well-defined plugin interfaces for future LLM/ML integration.

## High-Level Data Flow

```
ZIP Upload
    ↓
Intelligence Analysis (Mission 3)
    ↓  [event: AnalysisCompleted]
Knowledge Graph Build (Mission 4)
    ↓  [event: GraphBuildCompleted]
AI Context Build  ◄─── AUTO-TRIGGERED
    ↓
Decision Analysis (runs automatically after context build)
    ↓
Persisted Decisions + Recommendations + Explanations
```

## Component Map

```
artifacts/api-server/src/ai-engine/
├── types.ts                         # All AI Engine types
├── ai-engine-service.ts             # Public façade (singleton)
├── plugins/
│   └── interfaces.ts                # Extension interfaces (AIProviderPlugin, etc.)
├── context/
│   ├── context-builder.ts           # IntelligenceReport → AIContext
│   ├── context-validator.ts         # Completeness scoring
│   ├── context-cache.ts             # In-memory TTL cache
│   ├── context-repository.ts        # Drizzle persistence
│   ├── context-versioning.ts        # Monotonic version management
│   └── context-serializer.ts        # JSON / YAML / Markdown export
├── rules/
│   ├── rule-engine.ts               # Pure rule evaluator
│   └── all-rules.ts                 # 46 baseline rules × 10 decision types
└── decision/
    ├── decision-engine.ts           # Pipeline orchestrator
    ├── recommendation-engine.ts     # 29 actionable recommendation templates
    └── explanation-engine.ts        # WHY/HOW/TRADEOFFS/RISKS/ALTERNATIVES
```

## Database Schema

Two new tables (Drizzle + PostgreSQL):

| Table | Purpose |
|-------|---------|
| `project_ai_context` | Versioned AIContext snapshots (JSONB) |
| `project_decision` | Decision records per context (JSONB) |

## REST API

Base path: `/api/v1/projects/:id/ai-engine`

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/context` | Latest ready AIContext |
| `POST` | `/context/build` | Trigger async context build (202) |
| `GET` | `/context/status` | Build status polling |
| `GET` | `/decisions` | All persisted decisions |
| `POST` | `/decisions/analyze` | Re-run decision pipeline |
| `GET` | `/recommendations` | All recommendations (flat) |
| `GET` | `/explanations` | All explanations by decision type |
| `GET` | `/history` | Context + decision version history |

## Events

| Event | Trigger |
|-------|---------|
| `AIContextBuildStarted` | Build begins |
| `AIContextBuildCompleted` | Context ready, decisions saved |
| `AIContextBuildFailed` | Build error |
| `AIAnalysisCompleted` | Manual re-analysis complete |

## Design Principles

1. **No external LLM calls** — Mission 5 is purely rule-based. LLM enrichment is a future extension.
2. **Completeness-weighted confidence** — Rule confidence × (completenessScore/100) prevents overconfidence on sparse data.
3. **Every decision has an explanation** — `ExplanationEngine` is mandatory; no decision is returned without WHY/HOW/RISKS.
4. **Immutable contexts** — Once built and cached, an AIContext is never mutated; rebuilds create new versioned records.
5. **Pluggable** — `AIProviderPlugin`, `DecisionProvider`, `ContextProvider`, and `ReasoningProvider` interfaces are ready for future providers.

## Future Extension: Adding an LLM Provider

1. Implement `AIProviderPlugin` from `plugins/interfaces.ts`.
2. Call `enrichDecision(context, decision)` after the rule pipeline in `DecisionEngine`.
3. Call `generateExplanation(context, type, ruleResult)` and merge with rule-based explanation.
4. The rule-based result remains the fallback — LLM results are additive only.
