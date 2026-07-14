# Atlas OS — Plugin System

> Sprint 1.5

## Overview

The Atlas OS plugin system is a first-class architectural primitive. Every external provider — storage, AI, deployment, authentication, git, monitoring — is a plugin. The core platform depends **only on interfaces**, never on concrete implementations.

This means:
- Providers are swappable without touching business logic
- New providers can be added without modifying existing code
- Plugins are independently testable
- The platform degrades gracefully when a plugin is unconfigured

---

## Architecture

```
PluginLoader
  │  register(type, plugin) ────► PluginRegistry  (type:providerId key)
  │  initializeAll()         ────► plugin.initialize(context)
  │  disposeAll()            ────► plugin.dispose()
  │
  │  Emits: PluginRegistered, PluginLoaded, PluginDisposed, PluginError
  ▼
EventBus  (publish/subscribe, type-safe)

PluginContext  (injected into each plugin)
  ├── logger     (scoped to plugin name)
  ├── eventBus   (publish + subscribe)
  └── config     (NODE_ENV, uploadsDir, platformName)
```

---

## Plugin Interface (`IPlugin`)

Every plugin must implement `IPlugin` from `src/plugins/interfaces/plugin.ts`:

```typescript
interface IPlugin {
  readonly name: string;          // Human-readable display name
  readonly version: string;       // Semver string, e.g. "1.0.0"
  readonly providerId: string;    // Registry key, e.g. "local", "s3", "openai"
  readonly metadata: PluginMetadata;

  register(context: PluginContext): void | Promise<void>;
  initialize(context: PluginContext): void | Promise<void>;
  health(): Promise<PluginHealthResult>;
  version_(): string;
  dispose(): void | Promise<void>;
}
```

Domain-specific interfaces **extend** `IPlugin`:

```typescript
interface IStorageProviderPlugin extends IPlugin {
  isConfigured(): Promise<boolean>;
  upload(...): Promise<StorageObject>;
  download(...): Promise<Buffer>;
  delete(...): Promise<void>;
  list(...): Promise<StorageObject[]>;
  getUrl(...): Promise<string>;
}
```

---

## Plugin Lifecycle

```
Registration               Initialization            Shutdown
     │                          │                       │
pluginLoader.register()    pluginLoader.initializeAll() pluginLoader.disposeAll()
     │                          │                       │
     ├─ pluginRegistry.register()   ├─ plugin.initialize(ctx)  ├─ plugin.dispose()
     ├─ plugin.register(ctx)        ├─ registry.setStatus("ready")  │
     └─ emit PluginRegistered       └─ emit PluginLoaded       └─ emit PluginDisposed
```

### Status Flow

```
registered → initializing → ready
                         ↘ error
                         ready → disposed
```

---

## Plugin Metadata (`PluginMetadata`)

Each plugin declares descriptive metadata:

```typescript
interface PluginMetadata {
  id: string;                       // "local-storage"
  name: string;                     // "Local Storage"
  version: string;                  // "1.0.0"
  description: string;
  author?: string;
  homepage?: string;
  category: string;                 // maps to PluginType
  capabilities?: PluginCapability[];
  dependencies?: PluginDependency[];
  requiredConfig?: string[];        // env vars that must be set
  optionalConfig?: string[];
  tags?: string[];
}
```

---

## Plugin Context (`PluginContext`)

Injected into `register()` and `initialize()`. Gives plugins controlled access to platform services without tight coupling:

```typescript
interface PluginContext {
  logger: Logger;          // Pino logger scoped to plugin name
  eventBus: EventBus;     // Publish domain events or subscribe
  config: {
    nodeEnv: string;
    uploadsDir: string;
    platformName?: string;
  };
}
```

---

## Plugin Registry (`PluginRegistry`)

The registry is a typed map keyed by `type:providerId`. It provides:

| Method | Description |
|---|---|
| `register(type, plugin)` | Add a plugin |
| `get<T>(type, providerId?)` | Resolve first or specific plugin |
| `list(type)` | All plugins of a type |
| `has(type, providerId?)` | Presence check |
| `unregister(type, providerId)` | Remove |
| `setStatus(type, providerId, status)` | Update lifecycle status |
| `getStatus(type, providerId)` | Query current status |
| `listAll()` | Diagnostics — all registered keys + statuses |

---

## Plugin Loader (`PluginLoader`)

Orchestrates the full plugin lifecycle:

| Method | Description |
|---|---|
| `register(type, plugin)` | Register + call `plugin.register()` + emit `PluginRegistered` |
| `initializeAll()` | Call `plugin.initialize()` in registration order, emit `PluginLoaded` |
| `disposeAll()` | Call `plugin.dispose()` in reverse order, emit `PluginDisposed` |
| `discover(dir)` | Sprint 2+: dynamic plugin discovery from filesystem |
| `list()` | All registrations in load order |
| `count` | Number of registered plugins |

---

## Plugin Types

| Type | Interface | Description |
|---|---|---|
| `storage` | `IStorageProviderPlugin` | File upload/download/list |
| `ai` | `IAIProviderPlugin` | LLM completions |
| `auth` | `IAuthProviderPlugin` | Token verification, user management |
| `deployment` | `IDeploymentProviderPlugin` | Deploy to cloud targets |
| `framework` | `IFrameworkPlugin` | Detect project frameworks |
| `git` | `IGitProviderPlugin` | GitHub / GitLab / Bitbucket |
| `monitoring` | `IMonitoringPlugin` | Metrics, error tracking |
| `database` | `IDatabaseProviderPlugin` | Managed DB provisioning |
| `analyzer` | `IProjectAnalyzerPlugin` | Project structure analysis |
| `hosting` | `IHostingProviderPlugin` | Static hosting / CDN |

---

## Sprint 1 Implementations

| Plugin | Type | Status |
|---|---|---|
| `LocalStoragePlugin` | `storage` | ✅ Active (registered at startup) |

---

## Adding a New Plugin (Sprint 2+)

1. Create `src/plugins/implementations/s3-storage-plugin.ts`
2. Implement `IStorageProviderPlugin` (and optionally `IPlugin` lifecycle)
3. Set `providerId = "s3"`
4. In `src/index.ts`, add:
   ```typescript
   pluginLoader.register("storage", new S3StoragePlugin());
   ```
5. Existing code that calls `pluginRegistry.get("storage")` automatically resolves the new plugin (if registered before `localStoragePlugin`)

No other files need to change.

---

## Plugin Discovery (Sprint 2+)

`pluginLoader.discover(dir)` is stubbed and returns an empty array. Sprint 2+ will:
1. Scan `dir` for `*.plugin.ts` / `*.plugin.js` files
2. Dynamically `import()` each module
3. Validate the export implements `IPlugin`
4. Auto-register with the registry
