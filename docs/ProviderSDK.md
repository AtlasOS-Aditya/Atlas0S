# Provider SDK

## Using the Provider Engine Service

All provider operations go through the singleton `providerEngineService`.

```typescript
import { providerEngineService } from "./provider-engine/provider-engine-service";
```

## List and Search

```typescript
// All providers
const all = providerEngineService.listProviders();

// Filter by type
const hosting = providerEngineService.listProviders({ type: "hosting" });

// Free tier only
const free = providerEngineService.listProviders({ freeTierOnly: true });

// Search
const results = providerEngineService.search("postgres");

// By type (sorted alphabetically)
const dbProviders = providerEngineService.getByType("database");
```

## Get a Provider

```typescript
// By id or slug (both work)
const vercel = providerEngineService.getProvider("vercel");
const neon   = providerEngineService.getProvider("neon");
```

## Compatibility Scoring

```typescript
const profile = {
  frameworks: ["Next.js", "Express"],
  languages:  ["TypeScript"],
  databases:  ["PostgreSQL"],
  hasAuth: true, hasStorage: false, hasAI: false, hasQueue: false, hasCache: false,
  budget: "low",
  region: "eu-west-1",
};

// Score all hosting providers
const scores = providerEngineService.scoreCompatibility("hosting", profile);

// Score a single provider
const score = providerEngineService.scoreProvider("vercel", profile);

// Persist scores to DB
await providerEngineService.saveCompatibilityScores(scores, "project-123");
```

## Comparison

```typescript
const comparison = providerEngineService.compare(["vercel", "netlify", "render"]);
// comparison.recommendation → winning provider id
// comparison.overallScores → { vercel: 82, netlify: 74, render: 71 }
// comparison.pros, .cons, .tradeoffs, .estimatedCost
```

## Recommendation

```typescript
const rec = providerEngineService.recommend("database", profile, 3);
// rec.topPick → ProviderMetadata
// rec.rankings → ranked array with score + reasoning
// rec.reasoning → human-readable explanation
```

## Auto-Discovery

```typescript
const profile = providerEngineService.buildProfile({
  frameworks:   ["Next.js"],
  languages:    ["TypeScript"],
  dependencies: ["openai", "multer", "clerk"],  // auto-detects hasAI, hasStorage, hasAuth
  budget:       "low",
});

const discovery = providerEngineService.discover(profile);
// discovery.detectedTypes → ["hosting", "ai", "storage", "auth"]
// discovery.byType.hosting → ranked hosting providers
// discovery.recommendations.hosting → "vercel"
```

## Writing a Provider Plugin

```typescript
import { providerPluginRegistry } from "./provider-engine/plugins/plugin-interface";

const myPlugin = {
  pluginId:   "my-vercel-enricher",
  providerId: "vercel",
  version:    "1.0.0",
  async enrich(current) {
    return {
      knownAdvantages: [...current.knownAdvantages, "My custom advantage"],
    };
  },
};

providerPluginRegistry.register("metadata", myPlugin);
// Automatically applied on next enrichProvider() call
```

## DB Schema

| Table                     | Description                              |
|---------------------------|------------------------------------------|
| `providers`               | All provider metadata (upserted on boot) |
| `provider_capabilities`   | Structured capability records per provider |
| `provider_compatibility`  | Scored project ↔ provider compatibility  |
| `provider_recommendations`| Saved recommendation results             |
| `provider_version_history`| Every change to provider metadata        |
