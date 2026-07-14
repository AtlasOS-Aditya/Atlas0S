# Atlas OS — Rule Engine

## Purpose

The Rule Engine is a pure, deterministic evaluator of `Rule` objects against an `AIContext`. It is the core reasoning mechanism of the Decision Engine — no ML, no LLM, no external calls.

## Architecture

```
AIContext + Rule[] + DecisionType
         ↓
RuleEngine.evaluate()
         ↓
RuleEngineResult {
  matchedRules: RuleMatch[],
  confidence: number (0–1),
  signals: string[]
}
```

## Rule Structure

```typescript
interface Rule {
  id: string;
  name: string;
  description: string;
  decisionType: DecisionType;
  priority: "critical" | "high" | "medium" | "low";
  weight: number;            // 0–1, contribution to confidence
  conditions: RuleCondition[];
  conditionMode: "all" | "any"; // AND vs OR
  tags: string[];
  allowOverride: boolean;    // Can AI providers override?
}
```

## Condition Operators

| Operator | Description |
|----------|-------------|
| `exists` / `not_exists` | Field is present/absent |
| `equals` / `not_equals` | Strict equality |
| `greater_than` / `less_than` | Numeric comparison |
| `contains` / `not_contains` | String or array containment |
| `in` / `not_in` | Value membership in array |

Field paths use dot notation into AIContext (e.g., `"health.architectureScore"`, `"build.startCommand"`).

## Confidence Calculation

```
totalWeight = sum of all rule weights for the decision type
weightedScore = sum of weights for matched rules
confidence = min(1, weightedScore / totalWeight)
```

## Rule Registry (all-rules.ts)

**46 rules across 10 decision types:**

| Type | Rules | Total Weight |
|------|-------|-------------|
| deployment | 5 | 1.00 |
| security | 4 | 1.00 |
| architecture | 5 | 1.00 |
| database | 4 | 1.00 |
| hosting | 4 | 1.00 |
| cost | 4 | 1.00 |
| performance | 4 | 1.00 |
| scalability | 4 | 1.00 |
| monitoring | 3 | 1.00 |
| migration | 4 | 1.00 |

## Extension Points

- Add rules to `ALL_RULES` in `all-rules.ts` — no engine changes needed.
- Rules with `allowOverride: true` can be suppressed or adjusted by future `AIProviderPlugin` implementations.
- Inject custom rule sets by calling `ruleEngine.evaluate(ctx, customRules, type)`.
- Implement `ReasoningProvider.score()` to replace confidence calculation for specific decision types.
