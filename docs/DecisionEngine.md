# Atlas OS — Decision Engine

## Purpose

The Decision Engine orchestrates the full decision pipeline for a project. Given an `AIContext`, it produces one `Decision` per decision type — each containing a confidence score, status, recommendations, and a mandatory explanation.

**No external LLM calls. Fully deterministic and testable.**

## Architecture

```
AIContext
    ↓
DecisionEngine.analyze(ctx, contextId)
    │
    ├─ for each DecisionType:
    │       RuleEngine.evaluate()        → RuleEngineResult (confidence, signals)
    │       adjustedConfidence = ruleConfidence × (completenessScore / 100)
    │       RecommendationEngine.generate()  → Recommendation[]
    │       ExplanationEngine.explain()      → Explanation (WHY/HOW/TRADEOFFS/RISKS/ALTERNATIVES)
    │       → Decision
    │
    └─ → DecisionResult (all decisions, overallConfidence, criticalCount, highCount)
```

## Decision Types

Ten decision types are evaluated per context:

| Type | Description |
|------|-------------|
| `deployment` | Deployment readiness and prerequisites |
| `hosting` | Hosting platform suitability |
| `database` | Database setup, ORM, and migration readiness |
| `security` | Auth, secrets, and dependency security |
| `architecture` | Project structure and organization |
| `cost` | Estimated cost drivers and optimization |
| `performance` | Performance characteristics and bottlenecks |
| `scalability` | Horizontal/vertical scaling readiness |
| `monitoring` | Observability and error tracking |
| `migration` | Schema and dependency migration safety |

## Decision Status

| Status | Condition |
|--------|-----------|
| `confident` | adjustedConfidence ≥ 0.6 |
| `uncertain` | completenessScore ≥ 30, confidence < 0.6 |
| `insufficient_data` | completenessScore < 30 |

## Confidence Calculation

```
adjustedConfidence = ruleEngineConfidence × (completenessScore / 100)
```

This ensures that incomplete contexts always produce lower confidence, preventing false positives.

## API

| Method | Returns |
|--------|---------|
| `decisionEngine.analyze(ctx, contextId)` | `Promise<DecisionResult>` |
| `decisionEngine.analyzeType(ctx, contextId, type)` | `Decision` |

## Key Files

| File | Responsibility |
|------|----------------|
| `decision-engine.ts` | Orchestrates the full pipeline |
| `recommendation-engine.ts` | Generates actionable recommendations |
| `explanation-engine.ts` | Generates WHY/HOW/TRADEOFFS/RISKS/ALTERNATIVES |

## Extension Points

- **`DecisionProvider` interface** (`plugins/interfaces.ts`): Replace the rule-based strategy with ML models or external APIs per decision type.
- **`ReasoningProvider` interface**: Plug in alternative scoring strategies.
- **`AIProviderPlugin` interface**: Enrich decisions with LLM-generated insight (never replaces rule-based result).
