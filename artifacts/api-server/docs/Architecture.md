# Atlas OS — Architecture Overview

> Sprint 1.5 — Architecture Refinement

## Summary

Atlas OS is an enterprise SaaS platform foundation for project management and ZIP-based deployment. The backend is built on **Node.js + Express + TypeScript**, backed by **PostgreSQL via Drizzle ORM**, and designed to support a rich ecosystem of pluggable providers for storage, AI, deployment, authentication, and more.

The architecture is intentionally layered: no layer bypasses the one below it, and the core platform never imports concrete provider implementations — only their interfaces.

---

## Layer Diagram

```
┌─────────────────────────────────────────────────────────┐
│                      HTTP Clients                        │
└──────────────────────────┬──────────────────────────────┘
                           │
┌──────────────────────────▼──────────────────────────────┐
│                  Express Routes (/api/v1)                 │
│  projects · dashboard · platform · settings · health     │
└──────────────────────────┬──────────────────────────────┘
                           │
┌──────────────────────────▼──────────────────────────────┐
│                       Services                           │
│       ProjectService · UploadService · DashboardService  │
│         (emit domain events via EventBus)                │
└────────────┬──────────────────────────┬─────────────────┘
             │                          │
┌────────────▼────────┐   ┌────────────▼────────────────┐
│    Repositories     │   │       Plugin Registry         │
│  project · files    │   │  storage · ai · auth · ...   │
│  history · settings │   │  (resolved via pluginRegistry)│
└────────────┬────────┘   └────────────┬────────────────-┘
             │                          │
┌────────────▼────────┐   ┌────────────▼────────────────┐
│  PostgreSQL (Drizzle)│   │  Plugin Implementations       │
│  lib/db + lib/db/   │   │  LocalStoragePlugin (Sprint 1)│
│  schema/            │   │  S3Plugin · OpenAIPlugin …    │
└─────────────────────┘   └─────────────────────────────┘
```

---

## Core Subsystems

### 1. HTTP Layer (`src/routes/`)
- Express router mounted at `/api`
- Versioned at `/api/v1` — allows future `/api/v2` without breaking clients
- Route files delegate to services; they do not contain business logic
- Health check at `/api/health` is un-versioned

### 2. Service Layer (`src/services/`)
- Contains all business logic
- Services emit **domain events** via the `EventBus` after state-changing operations
- Services interact with repositories (not DB directly) and the plugin registry (not concrete plugins)
- Three services in Sprint 1: `ProjectService`, `UploadService`, `DashboardService`

### 3. Repository Layer (`src/repositories/`)
- All database access is encapsulated here
- Every repository implements the `IRepository<T>` base interface from `src/core/repositories/base-repository.ts`
- Enables future database provider swapping without touching services

### 4. Plugin System (`src/plugins/`)
- See `PluginSystem.md` for full details
- All plugins are registered at startup via `PluginLoader`
- Services resolve plugins via `pluginRegistry.get()`, never by direct import

### 5. Event Bus (`src/core/events/`)
- Typed publish/subscribe bus (`EventBus`)
- Events defined in `events.ts` as a closed union (`AtlasEventMap`)
- Publishers are services; subscribers can be added anywhere without modifying the publisher

### 6. Engine Registry (`src/core/engines/`)
- 10 engine interfaces defined for Sprint 2+
- `EngineRegistry` is empty in Sprint 1 — populated by concrete implementations later
- Engines orchestrate cross-cutting workflows (deploy, analyze, authenticate)

### 7. DI Container (`src/core/container/`)
- Lightweight typed container for binding and resolving services
- Well-known tokens defined in `TOKENS` constant
- Sprint 1 uses singleton module exports; Sprint 2+ migrates to container resolution

---

## Security

| Concern | Implementation |
|---|---|
| HTTP headers | `helmet` — configures 12 security headers |
| Rate limiting | `express-rate-limit` — 200 req/min global, 10 uploads/min |
| Input validation | `zod` schemas on all incoming request bodies |
| Path traversal | `LocalStoragePlugin` rejects paths that escape `baseDir` |
| Error leakage | Central error handler strips stack traces in production |

---

## Request Lifecycle

```
Request → Helmet → RateLimiter → PinoHttp → CORS → BodyParser
        → Router → Middleware (validate) → Service → Repository
        → DB Query → Response + EventBus.publish(event)
```

---

## Key Design Decisions

| Decision | Rationale |
|---|---|
| Plugin registry over direct imports | Services can swap providers without code changes |
| Event bus for domain events | Subscribers added without modifying publishers |
| Zod for validation | Type-safe, schema-first — same schemas used in frontend via `lib/api-zod` |
| Drizzle ORM | SQL-first, no magic, easy to migrate |
| Repository pattern | Isolates data access from business logic |
| Versioned routes | API stability across sprints |
