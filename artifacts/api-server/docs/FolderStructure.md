# Atlas OS — Folder Structure

> Sprint 1.5

## Monorepo Root

```
workspace/
├── artifacts/
│   ├── api-server/          # Express REST API (this doc)
│   └── atlas-os/            # React + Vite frontend
├── lib/
│   ├── api-client-react/    # Orval-generated React Query hooks
│   ├── api-spec/            # OpenAPI spec + Orval codegen config
│   ├── api-zod/             # Orval-generated Zod validation schemas
│   └── db/                  # Drizzle ORM schema + migrations
├── .agents/memory/          # Agent persistent memory
└── pnpm-workspace.yaml
```

---

## API Server (`artifacts/api-server/src/`)

```
src/
│
├── index.ts                 # Entry point — registers plugins, starts server,
│                            # wires graceful shutdown
│
├── app.ts                   # Express app factory — middleware stack only,
│                            # no business logic
│
├── lib/
│   └── logger.ts            # Pino logger singleton
│
├── core/                    # Platform-level infrastructure (no business logic)
│   │
│   ├── events/
│   │   ├── event-bus.ts     # EventBus class + singleton `eventBus`
│   │   └── events.ts        # Typed event definitions (AtlasEventMap)
│   │
│   ├── container/
│   │   └── di-container.ts  # DI container + TOKENS map
│   │
│   ├── engines/
│   │   ├── engine-registry.ts            # EngineRegistry singleton
│   │   └── interfaces/
│   │       ├── project-engine.ts
│   │       ├── analysis-engine.ts
│   │       ├── deployment-engine.ts
│   │       ├── ai-engine.ts
│   │       ├── cloud-engine.ts
│   │       ├── monitoring-engine.ts
│   │       ├── authentication-engine.ts
│   │       ├── storage-engine.ts
│   │       ├── framework-engine.ts
│   │       └── environment-engine.ts
│   │
│   └── repositories/
│       └── base-repository.ts   # IRepository<T>, PaginatedResult, IRepositoryHealth
│
├── plugins/                 # Plugin system
│   │
│   ├── interfaces/
│   │   ├── plugin.ts                      # Base IPlugin lifecycle interface
│   │   ├── storage-provider-plugin.ts
│   │   ├── ai-provider-plugin.ts
│   │   ├── auth-provider-plugin.ts
│   │   ├── deployment-provider-plugin.ts
│   │   ├── framework-plugin.ts
│   │   ├── git-provider-plugin.ts
│   │   ├── hosting-provider-plugin.ts
│   │   ├── monitoring-plugin.ts
│   │   ├── database-provider-plugin.ts
│   │   └── project-analyzer-plugin.ts
│   │
│   ├── metadata/
│   │   └── plugin-metadata.ts    # PluginMetadata type
│   │
│   ├── context/
│   │   └── plugin-context.ts     # PluginContext + createPluginContext()
│   │
│   ├── loader/
│   │   └── plugin-loader.ts      # PluginLoader — register, initialize, dispose
│   │
│   ├── registry.ts               # PluginRegistry singleton
│   │
│   └── implementations/
│       └── local-storage-plugin.ts   # Sprint 1 storage (filesystem)
│
├── middleware/
│   ├── error-handler.ts     # Central error handler + createAppError()
│   ├── security.ts          # Helmet, rate limiters
│   └── validate.ts          # Zod request body/query validation middleware
│
├── repositories/            # Data access layer (Drizzle)
│   ├── project-repository.ts
│   ├── project-files-repository.ts
│   ├── project-history-repository.ts
│   └── system-settings-repository.ts
│
├── services/                # Business logic layer
│   ├── project-service.ts   # CRUD, archive/unarchive + events
│   ├── upload-service.ts    # ZIP processing, file indexing + events
│   └── dashboard-service.ts # Stats aggregation, activity feed
│
└── routes/
    ├── health.ts            # GET /api/health
    ├── index.ts             # Root router → health + /v1
    └── v1/
        ├── index.ts         # /api/v1 router
        ├── projects.ts      # Projects CRUD + files + history + upload
        ├── dashboard.ts     # Stats + activity
        ├── platform.ts      # Platform status
        └── settings.ts      # System settings
```

---

## Shared Libraries (`lib/`)

```
lib/
├── api-spec/
│   ├── openapi.yaml         # Master API specification
│   └── orval.config.ts      # Codegen config → api-client-react + api-zod
│
├── api-client-react/
│   └── src/
│       ├── index.ts         # Barrel (import from here only)
│       ├── custom-fetch.ts  # Axios/fetch wrapper
│       └── generated/
│           ├── api.ts       # React Query hooks (useListProjects, etc.)
│           └── api.schemas.ts  # TypeScript types
│
├── api-zod/
│   └── src/
│       ├── index.ts         # Barrel
│       └── generated/
│           └── api.ts       # Zod schemas
│
└── db/
    └── src/
        ├── index.ts         # Drizzle db client
        └── schema/
            ├── index.ts
            ├── projects.ts
            ├── project-files.ts
            ├── project-history.ts
            └── system-settings.ts
```

---

## Naming Conventions

| Pattern | Example |
|---|---|
| Plugin interfaces | `I{Domain}Plugin` → `IStorageProviderPlugin` |
| Engine interfaces | `I{Domain}Engine` → `IDeploymentEngine` |
| Singletons (plugins) | `{Name}Plugin` → `localStoragePlugin` |
| Singletons (services) | `{name}Service` → `projectService` |
| Singletons (core) | camelCase noun → `eventBus`, `pluginRegistry`, `container` |
| Event types | PascalCase noun phrase → `ProjectCreated`, `ZipExtracted` |
| DI tokens | TOKENS.{PascalCase} → `TOKENS.ProjectService` |
