# Compatibility Engine

## Overview

The Compatibility Engine scores how well a provider matches a project profile across 5 weighted dimensions.

## Scoring Dimensions

| Dimension       | Weight | Measures                                     |
|-----------------|--------|----------------------------------------------|
| Framework Match | 30%    | Overlap between project frameworks and provider's supported list |
| Language Match  | 20%    | Overlap between project languages and provider's supported list  |
| Region Coverage | 15%    | Number of regions and presence of preferred region              |
| Pricing Fit     | 20%    | Alignment between project budget and provider tiers             |
| Capability Limits | 15%  | Memory, timeout, storage thresholds                            |

## Output Scores

| Score                | Range   | Meaning                                   |
|----------------------|---------|-------------------------------------------|
| compatibilityScore   | 0–100   | Weighted match across all 5 dimensions    |
| deploymentConfidence | 0–100   | Adjusted for known limitations and advantages |
| riskScore            | 0–100   | Lower = safer (factors in beta status, limitation count) |
| recommendationScore  | 0–100   | Composite: 50% compat + 30% confidence + 20% (100-risk) |

## Project Profile

```typescript
interface ProjectProfile {
  projectId?:  string;
  frameworks:  string[];   // e.g. ["Next.js", "Express"]
  languages:   string[];   // e.g. ["TypeScript"]
  databases:   string[];   // e.g. ["PostgreSQL"]
  hasAuth:     boolean;
  hasStorage:  boolean;
  hasAI:       boolean;
  hasQueue:    boolean;
  hasCache:    boolean;
  budget?:     "free" | "low" | "medium" | "high" | "enterprise";
  region?:     string;     // e.g. "eu-west-1"
}
```

## Example

```typescript
const scores = providerEngineService.scoreCompatibility("hosting", {
  frameworks: ["Next.js"],
  languages: ["TypeScript"],
  databases: [],
  hasAuth: false, hasStorage: false, hasAI: false, hasQueue: false, hasCache: false,
  budget: "free",
});
// Returns ranked array of CompatibilityScore objects
// Vercel → 92/100 (excellent Next.js support + free tier)
// Netlify → 81/100 (good support, fewer regions)
// ...
```

## Comparison Engine

Compares 2–4 providers across 9 dimensions:

1. Pricing (free tier + tier count + usage-based)
2. Framework Support (count of supported frameworks)
3. Region Coverage (count × 10, normalized)
4. Scaling (serverless=90, edge=95, container=80, ...)
5. Developer Experience (domains, SSL, monitoring, advantages - limitations)
6. Free Tier (100 if yes, 0 if no)
7. Monitoring (100 if built-in, 30 otherwise)
8. Custom Domains (100 if yes, 0 if no)
9. Limitations (100 - count × 15, min 0)

Each dimension is normalized to 0–100, then averaged for overall score.
