---
name: Atlas OS Mission 2 Infrastructure
description: New subsystems added in Mission 2 and key decisions/constraints for each
---

## New subsystems (all under artifacts/api-server/src/core/)

- **events/**: `AtlasEvent` base now has `EventMetadata` (correlationId, source, version). EventBus gained `publishAsync()` + priority ordering (critical>high>normal>low). New events: ZipUploaded, PluginFailed, AnalysisRequested, DeploymentRequested.
- **container/**: DIContainer extended with `bindScoped`, `resolveLazy<T>()` → `Lazy<T>`, `bindFactory`/`createFactory`, `createScope()`. TOKENS map expanded with all core singletons.
- **providers/**: 9 provider interfaces (hosting, database, storage, git, ai, auth, notification, cloud, framework). Each has `metadata/connect/disconnect/health/configuration`. No implementations — Sprint 2/3.
- **jobs/**: JobQueue (in-memory, priority-sorted, dead-letter), JobWorker (abstract base, poll loop, exponential backoff), JobScheduler (cron-style, */N interval parsed). Singleton exports: `jobQueue`, `jobScheduler`.
- **config/**: AtlasConfigSchema (Zod, 5 sub-schemas), configLoader (cached, reads only process.env), configRegistry (plugin namespace map), environmentManager (profile detection + requireSecret). Entry: `src/core/config/index.ts`.
- **health/**: IHealthCheck interface, HealthRegistry (parallel check runner, category filter), ProcessLivenessCheck + MemoryHealthCheck built-in. Singletons registered at startup in index.ts.
- **api/**: `ok()`/`err()` response envelopes, `parsePagination()`/`buildPaginationMeta()`, `requestIdMiddleware` (injects X-Request-Id + X-Correlation-Id into res.locals).
- **engines/**: Two new engines added — NotificationEngine and DatabaseEngine. All 12 engine interfaces now have `initialize/shutdown/health/configuration` lifecycle methods.
- **lib/correlation.ts**: `correlatedLogger(correlationId)` and `namedLogger(name)` for child Pino loggers.

## Plugin interface change
`IPlugin` gained `dependencies(): PluginDependencyRef[]`. `LocalStoragePlugin` implements it (returns `[]`). Any new plugin must implement this.

## Error system
`error-handler.ts` replaced with full class hierarchy: `AtlasError` base + `ValidationError, NotFoundError, UnauthorizedError, ForbiddenError, ConflictError, InfrastructureError, PluginError, ProviderError, UnknownError`. `ErrorCodes` const enum. Error handler now returns `{ success: false, error: { code, message, details }, requestId, timestamp }`.

## Routes
- `requestIdMiddleware` added to `app.ts` — MUST be first middleware (before helmet)
- Health router now mounted in BOTH `routes/index.ts` (for `/api/healthz`) AND `routes/v1/index.ts` (for `/api/v1/health`, `/api/v1/health/live`, `/api/v1/health/ready`)

## TSC gotchas
- JSDoc block comments containing `*/` in string literals break TS — use plain-text description instead
- `Job.scheduledAt` must be mutable (not readonly) — it's updated when a job is re-queued after failure
- `express-serve-static-core` augmentation not available — use `res.locals.requestId as string` inline cast instead
- `IPlugin` cast in plugin-loader must go through `unknown` first: `plugin as unknown as PluginInstance`

## Documentation
5 new docs in artifacts/api-server/docs/: EventSystem.md, ProviderSDK.md, DependencyInjection.md, Configuration.md, PluginArchitecture.md (replaces PluginSystem.md)
