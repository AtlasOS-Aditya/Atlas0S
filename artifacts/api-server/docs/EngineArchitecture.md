# Atlas OS — Engine Architecture

> Sprint 1.5 — Interfaces only; no implementations

## Overview

Engines are the orchestration layer that sits **above services** and **below routes**. While services handle individual operations (create a project, process a ZIP), engines coordinate complex cross-cutting workflows that may span multiple services, plugins, and external systems.

In Sprint 1 the `EngineRegistry` is registered but empty. Sprint 2+ populates it with concrete `*EngineImpl` classes.

---

## Design Principles

- **Engines never access the database directly** — they call services or repositories
- **Engines resolve plugins via `pluginRegistry`** — never import concrete providers
- **Engines emit domain events** — via `eventBus`, not by calling other engines
- **Engines are stateless** — all state lives in the DB or plugin backends
- **Engines are optional** — routes fall back gracefully when an engine is absent

---

## Engine Registry

```typescript
// src/core/engines/engine-registry.ts
engineRegistry.register("deployment", new DeploymentEngineImpl(...));
const engine = engineRegistry.get<IDeploymentEngine>("deployment");
if (!engine) {
  return res.status(503).json({ message: "Deployment engine not configured" });
}
```

---

## Engine Catalogue

### Project Engine (`IProjectEngine`)
**File:** `src/core/engines/interfaces/project-engine.ts`

Orchestrates the full project lifecycle beyond basic CRUD.

| Method | Sprint | Description |
|---|---|---|
| `onboard(projectId)` | 2 | Full onboarding pipeline: analyze → index → status |
| `reindex(projectId)` | 2 | Re-scan all files after a new upload |
| `purge(projectId)` | 2 | Delete storage, files, history, DB row atomically |

---

### Analysis Engine (`IAnalysisEngine`)
**File:** `src/core/engines/interfaces/analysis-engine.ts`

Detects project structure, languages, frameworks, and dependencies.

| Method | Sprint | Description |
|---|---|---|
| `analyze(projectId, path)` | 2 | Run all configured analyzers; return `AnalysisResult` |
| `hasAnalysis(projectId)` | 2 | Check if cached analysis exists |
| `invalidate(projectId)` | 2 | Clear stale analysis cache |

Uses: `IProjectAnalyzerPlugin`, `IFrameworkPlugin`

---

### Deployment Engine (`IDeploymentEngine`)
**File:** `src/core/engines/interfaces/deployment-engine.ts`

Full deployment lifecycle: build → push → health-check → rollback.

| Method | Sprint | Description |
|---|---|---|
| `deploy(projectId, target)` | 3 | Deploy to a provider; return `DeploymentStatus` |
| `getStatus(deploymentId)` | 3 | Poll deployment status |
| `rollback(deploymentId)` | 3 | Roll back to previous version |
| `teardown(deploymentId)` | 3 | Remove a live deployment |

Uses: `IDeploymentProviderPlugin`, `IHostingProviderPlugin`

---

### AI Engine (`IAIEngine`)
**File:** `src/core/engines/interfaces/ai-engine.ts`

Unified interface to AI/LLM capabilities regardless of provider.

| Method | Sprint | Description |
|---|---|---|
| `prompt(message, options)` | 2 | Send a prompt to the configured LLM |
| `suggestCode(projectId, ctx)` | 3 | Context-aware code completion |
| `isAvailable()` | 2 | Check if an AI provider is configured |

Uses: `IAIProviderPlugin`

---

### Cloud Engine (`ICloudEngine`)
**File:** `src/core/engines/interfaces/cloud-engine.ts`

Abstracts cloud infrastructure provisioning across providers.

| Method | Sprint | Description |
|---|---|---|
| `provision(type, config)` | 3 | Create a cloud resource |
| `listResources(projectId)` | 3 | List active resources |
| `terminate(resourceId)` | 3 | Destroy a resource |
| `estimateCost(projectId)` | 3 | Monthly cost estimate |

Uses: `IDatabaseProviderPlugin`, `IHostingProviderPlugin`

---

### Monitoring Engine (`IMonitoringEngine`)
**File:** `src/core/engines/interfaces/monitoring-engine.ts`

Collects metrics, surfaces errors, and aggregates system health.

| Method | Sprint | Description |
|---|---|---|
| `recordMetric(metric)` | 2 | Push a metric data point |
| `recordError(error, ctx)` | 2 | Track an application error |
| `healthSummary()` | 2 | Aggregate health across all subsystems |

Uses: `IMonitoringPlugin`, `EventBus` (subscribes to `PluginError`)

---

### Authentication Engine (`IAuthenticationEngine`)
**File:** `src/core/engines/interfaces/authentication-engine.ts`

Unified auth: token validation, permission checks, user management.

| Method | Sprint | Description |
|---|---|---|
| `authenticate(token)` | 2 | Validate token; return `AuthContext` |
| `authorize(userId, perm)` | 2 | RBAC permission check |
| `createUser(email, pw)` | 2 | Create a new user |
| `revokeToken(token)` | 2 | Invalidate an active session |

Uses: `IAuthProviderPlugin`

---

### Storage Engine (`IStorageEngine`)
**File:** `src/core/engines/interfaces/storage-engine.ts`

Unified file storage regardless of backend.

| Method | Sprint | Description |
|---|---|---|
| `upload(key, data)` | 2 | Store a file |
| `download(key)` | 2 | Retrieve a file |
| `delete(key)` | 2 | Remove a file |
| `list(prefix?)` | 2 | Enumerate objects |
| `getUrl(key)` | 2 | Resolve a public/signed URL |
| `getUsage(projectId)` | 2 | Bytes + count used by project |

Uses: `IStorageProviderPlugin`

---

### Framework Engine (`IFrameworkEngine`)
**File:** `src/core/engines/interfaces/framework-engine.ts`

Detects project frameworks to power analysis and build configuration.

| Method | Sprint | Description |
|---|---|---|
| `detect(path)` | 2 | All detected frameworks + confidence |
| `primary(path)` | 2 | Best-match framework |
| `supportedFrameworks()` | 2 | Static list of supported names |

Uses: `IFrameworkPlugin`

---

### Environment Engine (`IEnvironmentEngine`)
**File:** `src/core/engines/interfaces/environment-engine.ts`

Manages environment variables: detection, validation, secure delivery.

| Method | Sprint | Description |
|---|---|---|
| `detect(path)` | 2 | Scan project files for required env vars |
| `validate(projectId, vars)` | 2 | Check completeness |
| `resolve(projectId)` | 2 | Effective environment config |

---

## Sprint Roadmap

| Sprint | Milestone |
|---|---|
| 1 | All engine interfaces defined; registry empty |
| 2 | ProjectEngine, StorageEngine, MonitoringEngine, AuthEngine, AIEngine, FrameworkEngine, EnvironmentEngine implemented |
| 3 | DeploymentEngine, CloudEngine implemented |
