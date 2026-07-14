# Atlas OS — Plugin Architecture

> Sprint 2 — Full Plugin Lifecycle

## Overview

The Atlas OS plugin system is the extensibility backbone of the platform. Every external provider — storage, AI, authentication, deployment, git, monitoring — is a plugin. The core platform depends **only on interfaces**, never on concrete implementations.

This document supersedes the earlier `PluginSystem.md` and adds the full Mission 2 lifecycle.

---

## Architecture Diagram

```
index.ts (startup)
  │
  ├─ healthRegistry.register(...)          ← Health checks
  │
  └─ pluginLoader.register("storage", localStoragePlugin)
       │
       ├─ plugin.register(context)         ← Lightweight setup, no I/O
       ├─ pluginRegistry.register(type, plugin)
       └─ eventBus.publish(PluginRegistered)
  │
  ├─ pluginLoader.initializeAll()
  │    ├─ plugin.initialize(context)       ← Acquire resources
  │    ├─ pluginRegistry.setStatus("ready")
  │    └─ eventBus.publish(PluginLoaded)
  │
  └─ (on SIGTERM/SIGINT)
       pluginLoader.disposeAll()
         ├─ plugin.dispose()               ← Release resources
         └─ eventBus.publish(PluginDisposed)
```

---

## IPlugin Interface

```typescript
interface IPlugin {
  readonly name:       string;
  readonly version:    string;
  readonly providerId: string;
  readonly metadata:   PluginMetadata;

  register(ctx: PluginContext):    void | Promise<void>;
  initialize(ctx: PluginContext):  void | Promise<void>;
  health():                        Promise<PluginHealthResult>;
  version_():                      string;
  dependencies():                  PluginDependencyRef[];
  dispose():                       void | Promise<void>;
}
```

### `dependencies()` — Sprint 2

Each plugin declares its dependency graph:

```typescript
dependencies(): PluginDependencyRef[] {
  return [
    { type: "auth", required: true },                // Any auth plugin
    { type: "storage", providerId: "s3", required: false }, // Optional S3 specifically
  ];
}
```

The `PluginLoader` validates these at startup and logs warnings for unmet optional dependencies and errors for unmet required ones.

---

## Plugin Context

Injected into `register()` and `initialize()`. Gives plugins controlled access to platform services:

```typescript
interface PluginContext {
  logger: Logger;       // Pino logger scoped to plugin name
  eventBus: EventBus;  // Publish domain events or subscribe
  config: {
    nodeEnv: string;
    uploadsDir: string;
    platformName?: string;
  };
}
```

---

## Plugin Metadata

```typescript
interface PluginMetadata {
  id: string;
  name: string;
  version: string;
  description: string;
  author?: string;
  homepage?: string;
  category: string;
  capabilities?: PluginCapability[];
  dependencies?: PluginDependency[];
  requiredConfig?: string[];
  optionalConfig?: string[];
  tags?: string[];
}
```

---

## Plugin Registry

```typescript
pluginRegistry.register(type, plugin);
pluginRegistry.get<IStorageProviderPlugin>("storage");
pluginRegistry.get<IStorageProviderPlugin>("storage", "s3"); // specific provider
pluginRegistry.list("storage");         // all storage plugins
pluginRegistry.has("ai");               // boolean
pluginRegistry.setStatus("storage", "local", "ready");
pluginRegistry.getStatus("storage", "local");
pluginRegistry.listAll();               // diagnostics
```

---

## Plugin Types

| Type | Interface | Implementation (Sprint 1) |
|---|---|---|
| `storage` | `IStorageProviderPlugin` | `LocalStoragePlugin` ✅ |
| `ai` | `IAIProviderPlugin` | — Sprint 2+ |
| `auth` | `IAuthProviderPlugin` | — Sprint 2+ |
| `deployment` | `IDeploymentProviderPlugin` | — Sprint 3+ |
| `framework` | `IFrameworkPlugin` | — Sprint 2+ |
| `git` | `IGitProviderPlugin` | — Sprint 3+ |
| `monitoring` | `IMonitoringPlugin` | — Sprint 2+ |
| `database` | `IDatabaseProviderPlugin` | — Sprint 3+ |
| `analyzer` | `IProjectAnalyzerPlugin` | — Sprint 2+ |
| `hosting` | `IHostingProviderPlugin` | — Sprint 3+ |

---

## Status Flow

```
registered → initializing → ready
                         ↘ error
            ready → disposed
```

---

## Adding a Plugin (4 Steps)

1. Create `src/plugins/implementations/<name>.ts` implementing `IPlugin` + domain interface
2. Set `providerId` (e.g. `"s3"`)
3. Register in `src/index.ts`: `pluginLoader.register("storage", new S3Plugin())`
4. Done — `pluginRegistry.get("storage")` automatically resolves the new plugin

No other code changes needed.

---

## Plugin Discovery (Sprint 2+)

`pluginLoader.discover(dir)` is currently a stub returning `[]`. Sprint 2+ implementation:

1. Scan `dir` for `*.plugin.{ts,js}` files
2. `import()` each module dynamically
3. Validate the export implements `IPlugin` (duck-type check)
4. Auto-register with the loader
