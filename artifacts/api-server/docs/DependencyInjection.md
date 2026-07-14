# Atlas OS — Dependency Injection

> Sprint 2 — Infrastructure

## Overview

Atlas OS uses a lightweight typed DI container (`DIContainer`) to bind and resolve all services, repositories, and core infrastructure. This enforces:

- No direct instantiation of services outside `index.ts`
- Testability (swap bindings in tests)
- Clear ownership of object lifetimes

---

## Container API

```typescript
import { container, TOKENS } from "@/core/container/di-container";

// Bind a singleton
container.bindSingleton(TOKENS.ProjectService, () =>
  new ProjectService(
    container.resolve(TOKENS.ProjectRepository),
    eventBus,
  )
);

// Bind a transient (new instance every resolve)
container.bindTransient(TOKENS.SomeService, () => new SomeService());

// Bind a scoped (one instance per Scope)
container.bindScoped(TOKENS.RequestContext, () => new RequestContext());

// Bind a pre-built value
container.bindValue(TOKENS.EventBus, eventBus);

// Bind a named factory
container.bindFactory("uuid", () => randomUUID());

// Resolve
const svc = container.resolve<ProjectService>(TOKENS.ProjectService);

// Resolve with a scope
const scope = container.createScope();
const ctx = container.resolve<RequestContext>(TOKENS.RequestContext, scope);
scope.dispose(); // cleans up scope instances

// Resolve lazily
const lazy = container.resolveLazy<ProjectService>(TOKENS.ProjectService);
lazy.value; // resolved on first access

// Named factory
const id = container.createFactory<string>("uuid");

// Diagnostics
container.listBindings();   // [{ token, lifetime }, ...]
container.listFactories();  // ["uuid", ...]
container.has(TOKENS.ProjectService); // true
```

---

## Lifetimes

| Lifetime | Behaviour | When to use |
|---|---|---|
| `singleton` | One instance for the application lifetime | Services, repositories, registries |
| `transient` | New instance on every `resolve()` call | Stateless helpers, value objects |
| `scoped` | One instance per `Scope`; falls back to transient if no scope provided | Per-request objects (auth context, logger) |
| `value` | Pre-built instance, treated as singleton | Already-created objects (eventBus, pluginRegistry) |

---

## TOKENS

Well-known symbols prevent accidental name collisions:

```typescript
export const TOKENS = {
  // Services
  ProjectService:   Symbol("ProjectService"),
  UploadService:    Symbol("UploadService"),
  DashboardService: Symbol("DashboardService"),
  // Repositories
  ProjectRepository:        Symbol("ProjectRepository"),
  ProjectHistoryRepository: Symbol("ProjectHistoryRepository"),
  ProjectFilesRepository:   Symbol("ProjectFilesRepository"),
  SystemSettingsRepository: Symbol("SystemSettingsRepository"),
  // Core
  EventBus:           Symbol("EventBus"),
  PluginRegistry:     Symbol("PluginRegistry"),
  PluginLoader:       Symbol("PluginLoader"),
  EngineRegistry:     Symbol("EngineRegistry"),
  HealthRegistry:     Symbol("HealthRegistry"),
  JobQueue:           Symbol("JobQueue"),
  JobScheduler:       Symbol("JobScheduler"),
  ConfigLoader:       Symbol("ConfigLoader"),
  ConfigRegistry:     Symbol("ConfigRegistry"),
  EnvironmentManager: Symbol("EnvironmentManager"),
} as const;
```

---

## Lazy<T>

`Lazy<T>` is a wrapper that defers resolution until `.value` is first accessed:

```typescript
const lazy = container.resolveLazy<ExpensiveService>(TOKENS.ExpensiveService);
// Not yet resolved...

// Later, when actually needed:
const result = lazy.value.doWork(); // resolved now, cached for subsequent calls
```

---

## Scoped Resolution (per-request)

```typescript
// In middleware
app.use((req, res, next) => {
  const scope = container.createScope();
  res.locals.scope = scope;
  res.on("finish", () => scope.dispose());
  next();
});

// In route handler
const ctx = container.resolve<RequestContext>(TOKENS.RequestContext, res.locals.scope);
```

---

## Sprint 2+ Migration Plan

Sprint 1 services are created directly with `new`. Sprint 2 will:

1. Bind all services and repositories in `src/index.ts` using the container
2. Route handlers resolve services via `container.resolve(TOKENS.ProjectService)`
3. Scoped bindings replace per-request manual context creation
