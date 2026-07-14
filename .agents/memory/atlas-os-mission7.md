---
name: Atlas OS Mission 7 — Provider Intelligence Engine
description: Architecture, provider list, constraints, and gotchas for the Provider Intelligence Engine
---

## What was built

Full provider knowledge base + scoring engine: Registry → Repository → Compatibility → Comparison → Discovery → Dashboard.

## File layout

**DB schema:** `lib/db/src/schema/provider.ts` — 5 tables: `providers`, `provider_capabilities`, `provider_compatibility`, `provider_recommendations`, `provider_version_history`. Added `export * from "./provider"` to schema/index.ts.

**Backend:** `artifacts/api-server/src/provider-engine/`
- `types.ts` — all types: ProviderType (12), ProviderStatus (4), ScalingModel (7), ProviderMetadata, CompatibilityScore, ComparisonResult, ProjectProfile, etc.
- `provider-metadata.ts` — 34 built-in provider definitions (BUILT_IN_PROVIDERS, PROVIDERS_BY_ID, PROVIDERS_BY_TYPE)
- `provider-registry.ts` — ProviderRegistry + singleton; in-memory, pre-loaded with BUILT_IN_PROVIDERS; supports filter, search, list, register, update
- `provider-repository.ts` — ProviderRepository + singleton; Drizzle CRUD for all 5 tables; upsert uses onConflictDoUpdate
- `provider-manager.ts` — ProviderManager + singleton; seed(), list(), search(), register() custom providers
- `provider-capability-engine.ts` — ProviderCapabilityEngine + singleton; extractCapabilities(), reportForProject()
- `provider-compatibility-engine.ts` — ProviderCompatibilityEngine + singleton; score(), scoreAll() — 5 weighted dimensions
- `provider-comparison-engine.ts` — ProviderComparisonEngine + singleton; compare() — 9 dimensions, pros/cons/tradeoffs
- `provider-discovery.ts` — ProviderDiscovery + singleton; discover(), buildProfile() — auto-detect from dependencies
- `provider-version-manager.ts` — ProviderVersionManager + singleton; update() with diff + history
- `provider-health-interface.ts` — ProviderHealthInterface + singleton; statusFromMetadata() — no external calls
- `plugins/plugin-interface.ts` — ProviderPluginRegistry + singleton; 4 plugin kinds: metadata, health, pricing, capability
- `provider-engine-service.ts` — ProviderEngineService + singleton (public façade); initialize() seeds 34 providers on startup

**Routes:** `artifacts/api-server/src/routes/v1/providers.ts` — mounted at root `/` via `router.use("/", providersRouter)`
- GET `/providers` (filter: type, freeTier, search, tag)
- GET `/providers/stats`
- GET `/providers/health`
- GET `/providers/:id` (+ capabilities)
- POST `/providers/compare`
- POST `/providers/recommend`
- POST `/providers/compatibility`
- POST `/providers/discover`

**Frontend:** `artifacts/atlas-os/src/`
- `types/provider.ts` — mirrors backend types + UI helpers (PROVIDER_TYPE_ICONS, STATUS_COLORS, SCALING_LABELS)
- `hooks/use-providers.ts` — useProviders, useProvider, useProviderStats, useProviderHealth, useCompareProviders, useRecommendProviders, useCompatibilityScore, useDiscoverProviders
- `components/provider/ProviderCard.tsx` — card with type badge, scaling model, cost label, feature pills
- `components/provider/ProviderDetail.tsx` — 4-tab detail panel (Overview/Pricing/Limits/Integration)
- `components/provider/ProviderComparison.tsx` — dimension score bars, overall scores, pros/cons/tradeoffs
- `components/provider/ProviderDashboard.tsx` — main dashboard with stat cards, search, type filters, compare flow, detail panel
- `pages/providers.tsx` — route page
- Providers nav item added to Sidebar (Cpu icon) at `/providers`
- `/providers` route registered in App.tsx

**Docs:** `docs/ProviderEngine.md`, `CompatibilityEngine.md`, `ProviderSDK.md`, `ProviderArchitecture.md`

## 34 Built-in Providers

**Hosting (10):** Vercel, Netlify, Render, Railway, Fly.io, Cloudflare Pages, DigitalOcean App Platform, AWS Amplify, Azure Static Apps, Google Cloud Run

**Database (6):** Neon, Supabase, MongoDB Atlas, PlanetScale, Turso, Railway PostgreSQL

**Storage (5):** Cloudinary, AWS S3, Cloudflare R2, Supabase Storage, Firebase Storage

**Auth (5):** Clerk, Supabase Auth, Firebase Auth, JWT (DIY), Better Auth

**AI (8):** OpenAI, Gemini, Claude (Anthropic), Groq, OpenRouter, Ollama, DeepSeek, Together AI

## Key design decisions

**Registry is pre-loaded at module import time:** BUILT_IN_PROVIDERS registered into ProviderRegistry via the static Map constructor in provider-registry.ts. No async needed for reads.

**Upsert on startup:** All 34 providers are upserted to DB via `providerEngineService.initialize()` called in index.ts after pluginLoader.initializeAll(). Log: `"ProviderManager: built-in providers seeded" count: 34`.

**providerEngineService initialization order:** Must be after pluginLoader.initializeAll() — it's currently placed there correctly.

**Routing:** Provider router mounted at root (`router.use("/", providersRouter)`) — same pattern as workflow router. Order in index.ts matters: workflows first, then providers.

**No external API calls:** Health and pricing are purely metadata-driven. Live provider API integration lives in plugins (future).

**Stats show "5 Provider Types"** even though 12 types are defined — because only 5 types (hosting, database, storage, auth, ai) have providers registered. The others (git, container, cdn, etc.) are empty and excluded from the count.

**Comparison flow (UI):** Click any card while compareList is empty → shows detail panel. Once any card is in compareList (via "Add to compare" or any click while compareList > 0) → clicks toggle selection. 2–4 providers → Compare button runs comparison → switches to Comparison tab.
