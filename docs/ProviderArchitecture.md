# Provider Intelligence Engine Architecture

## Design Patterns

| Pattern            | Used In                                      |
|--------------------|----------------------------------------------|
| Registry Pattern   | ProviderRegistry — in-memory O(1) lookup     |
| Repository Pattern | ProviderRepository — Drizzle ORM CRUD        |
| Strategy Pattern   | ProviderCompatibilityEngine, ComparisonEngine |
| Factory Pattern    | ProviderManager.register() for custom providers |
| Plugin Pattern     | ProviderPluginRegistry — 4 extension points  |
| Façade Pattern     | ProviderEngineService — single public API     |
| Singleton          | providerEngineService, providerRegistry, etc. |

## Initialization Flow

```
server startup
  └─ providerEngineService.initialize()
       └─ providerManager.seed()
            └─ BUILT_IN_PROVIDERS.forEach(upsert into DB)
                 └─ 34 providers persisted / updated
```

## Data Flow: Compatibility Score

```
POST /providers/compatibility { type, profile }
  └─ providerEngineService.scoreCompatibility(type, profile)
       └─ providerManager.listByType(type)     → candidates[]
       └─ providerCompatibilityEngine.scoreAll(candidates, profile)
            └─ per provider:
                 ├─ frameworkScore × 0.30
                 ├─ languageScore  × 0.20
                 ├─ regionScore    × 0.15
                 ├─ pricingScore   × 0.20
                 └─ limitsScore    × 0.15
            └─ sorted by recommendationScore DESC
```

## Data Flow: Comparison

```
POST /providers/compare { providerIds: ["vercel", "netlify"] }
  └─ providerEngineService.compare(ids)
       └─ providerComparisonEngine.compare(providers)
            ├─ 9 dimensions scored + normalized
            ├─ pros/cons from knownAdvantages/knownLimitations
            ├─ tradeoffs from structural differences
            ├─ estimatedCost from pricing tiers
            └─ overallScores = avg across 9 dimensions
```

## Data Flow: Discovery

```
POST /providers/discover { frameworks, dependencies, budget }
  └─ providerEngineService.buildProfile(body)
       └─ auto-detect hasAuth, hasStorage, hasAI, hasQueue, hasCache from deps
  └─ providerDiscovery.discover(profile)
       └─ detectRequiredTypes → ["hosting", "auth", "ai"]
       └─ per type: scoreAll → sorted → recommendations[type] = top id
```

## Plugin Extension Points

```typescript
type PluginKind = "metadata" | "health" | "pricing" | "capability";

// Metadata Enricher — patches provider metadata
interface MetadataEnricherPlugin {
  enrich(current: ProviderMetadata): Promise<Partial<ProviderMetadata>>;
}

// Health Checker — live health from provider API (future)
interface HealthCheckPlugin {
  checkHealth(): Promise<ProviderHealthStatus>;
}

// Pricing Plugin — live pricing from provider API (future)
interface PricingPlugin {
  fetchCurrentPricing(): Promise<ProviderMetadata["pricing"]>;
}

// Capability Plugin — live capability data (future)
interface CapabilityPlugin {
  fetchCapabilities(): Promise<CapabilityData[]>;
}
```

## Frontend Architecture

```
ProvidersPage
  └─ ProviderDashboard
       ├─ StatCards (total, free tier, types, plugins)
       ├─ Tabs: Providers | Comparison
       │    ├─ Search + Type filters (All/Hosting/Database/Storage/Auth/AI)
       │    ├─ Free-tier filter
       │    ├─ Compare toolbar (select 2–4, click Compare)
       │    └─ ProviderCard grid
       └─ Detail panel (right)
            └─ ProviderDetail
                 └─ Tabs: Overview | Pricing | Limits | Integration
```

## Key Decisions

1. **No external API calls** — health and pricing are metadata-driven. Real live data requires provider plugins.
2. **Upsert on startup** — built-in providers are synced to DB every boot. Changes in code propagate automatically.
3. **Scoring is deterministic** — all scoring algorithms are pure functions with no randomness.
4. **Registry is in-memory first** — O(1) reads, DB is for persistence and audit trail.
5. **Plugin registry is runtime-only** — plugins registered in code; no DB storage of plugin config.
