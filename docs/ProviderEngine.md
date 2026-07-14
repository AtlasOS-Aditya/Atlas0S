# Provider Intelligence Engine

## Overview

The Provider Intelligence Engine is a knowledge base and scoring system for every hosting, database, storage, auth, AI, and infrastructure provider. It becomes the single source of truth that the Deployment Planner and AI Decision Engine use instead of hardcoded rules.

## Architecture

```
ProviderEngineService (public façade)
├── ProviderRegistry         — in-memory, loaded at startup with 35+ providers
├── ProviderManager          — business logic: seed, list, update, register
├── ProviderRepository       — Drizzle ORM: providers, capabilities, compatibility, recommendations, version_history
├── ProviderCapabilityEngine — extracts structured capability records; CapabilityReport
├── ProviderCompatibilityEngine — multi-dimensional scoring (framework/language/region/pricing/limits)
├── ProviderComparisonEngine — side-by-side analysis (pros/cons/tradeoffs/dimensions)
├── ProviderDiscovery        — auto-detect required provider types from project profile
├── ProviderVersionManager   — change tracking + version history
├── ProviderHealthInterface  — health status from metadata (no external calls)
└── ProviderPluginRegistry   — 4 plugin types: metadata, health, pricing, capability
```

## Provider Types (12)

| Type       | Count | Examples                                |
|------------|-------|-----------------------------------------|
| hosting    | 10    | Vercel, Netlify, Render, Railway, Fly.io |
| database   | 6     | Neon, Supabase, MongoDB Atlas, Turso     |
| storage    | 5     | Cloudinary, AWS S3, Cloudflare R2        |
| auth       | 5     | Clerk, Supabase Auth, Firebase Auth, JWT |
| ai         | 8     | OpenAI, Gemini, Claude, Groq, Ollama     |
| git        | 0     | (future)                                |
| container  | 0     | (future)                                |
| cdn        | 0     | (future)                                |
| monitoring | 0     | (future)                                |
| email      | 0     | (future)                                |
| queue      | 0     | (future)                                |
| cache      | 0     | (future)                                |

Total: 34 built-in providers

## Knowledge Model

Every provider captures:

- **Identity**: id, slug, type, name, description, website, status, tags
- **Compatibility**: supportedFrameworks, supportedLanguages, supportedDatabases, regions
- **Architecture**: scalingModel (serverless/container/vm/edge/managed/self-hosted/hybrid)
- **Integration**: envVarPatterns, secretsSupport
- **Limits**: storageGb, bandwidthGb, buildMinutes, memoryMb, cpuCores, execTimeoutSec, requestTimeoutSec
- **Features**: customDomainsSupport, sslSupport, monitoringBuiltin, freeTierAvailable
- **Intelligence**: knownLimitations[], knownAdvantages[], pricing (tiers with costs/features/limits)
- **Versioning**: version counter, updatedAt

## REST API

| Method | Path                      | Description                              |
|--------|---------------------------|------------------------------------------|
| GET    | `/api/v1/providers`       | List all (filter: type, freeTier, search, tag) |
| GET    | `/api/v1/providers/stats` | Registry stats (count by type, plugins)  |
| GET    | `/api/v1/providers/health`| Health report (all or by type)           |
| GET    | `/api/v1/providers/:id`   | Single provider + capabilities           |
| POST   | `/api/v1/providers/compare`       | Compare 2–4 providers                |
| POST   | `/api/v1/providers/recommend`     | Recommend for a project profile       |
| POST   | `/api/v1/providers/compatibility` | Score providers vs project profile   |
| POST   | `/api/v1/providers/discover`      | Auto-discover needs from dependencies |
