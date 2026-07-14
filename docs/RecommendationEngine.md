# Atlas OS — Recommendation Engine

## Purpose

The Recommendation Engine converts rule-engine signals into actionable, prioritized, self-contained recommendations. Each recommendation is generated only when a condition is true for the given `AIContext` — no recommendations are generated unconditionally.

## Architecture

```
AIContext + DecisionType + RuleEngineResult
         ↓
RecommendationEngine.generate()
         ↓
Recommendation[] (filtered by condition, sorted by priority)
```

## Recommendation Structure

```typescript
interface Recommendation {
  id: string;                    // UUID per recommendation
  title: string;                 // Short action title
  description: string;           // Detailed action description
  reason: string;                // Why this is recommended
  confidenceScore: number;       // 0–1, derived from rule confidence
  priority: "critical" | "high" | "medium" | "low";
  impact: "high" | "medium" | "low";
  estimatedEffort: "low" | "medium" | "high" | "very_high";
  decisionType: DecisionType;
  tags: string[];
}
```

## Template-based Generation

Recommendations are generated from a `RecTemplate` registry keyed by `DecisionType`. Each template defines:
- `condition(ctx: AIContext) => boolean` — when to trigger
- `title`, `description`, `reason` — recommendation content
- `priority`, `impact`, `estimatedEffort` — classification metadata
- `tags` — for filtering and grouping

## Confidence Score Derivation

```
confidenceScore = min(1, ruleConfidence + 0.1 × priorityBoost)
```

Where `priorityBoost` = 1.0 (critical), 0.8 (high), 0.5 (medium/low).

## Coverage by Decision Type

| Type | Templates |
|------|-----------|
| deployment | 5 |
| security | 4 |
| architecture | 4 |
| database | 2 |
| hosting | 2 |
| cost | 3 |
| performance | 2 |
| scalability | 2 |
| monitoring | 3 |
| migration | 2 |

**Total: 29 recommendation templates**

## Extension Points

- Add templates to `TEMPLATES[decisionType]` in `recommendation-engine.ts`.
- Implement `ReasoningProvider.recommend()` to replace or supplement template-based generation.
- Future `AIProviderPlugin.enrichDecision()` can append LLM-generated recommendations to the template results.
