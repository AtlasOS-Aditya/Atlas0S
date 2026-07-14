# Atlas OS — Provider SDK

> Sprint 2 — Infrastructure

## Overview

Providers are the outermost integration layer in Atlas OS. They wrap external services (cloud platforms, AI APIs, databases, git hosts) behind a uniform interface. The core platform **never** imports a concrete provider — only its interface.

Provider interfaces live in `src/core/providers/`. Implementations live in `src/plugins/implementations/` and are registered through the Plugin Registry.

---

## Base Interface (`IProvider`)

All providers extend `IProvider`:

```typescript
interface IProvider {
  metadata(): ProviderMetadata;      // Descriptive info
  connect(): Promise<void>;          // Establish connection
  disconnect(): Promise<void>;       // Release connection
  health(): Promise<ProviderHealth>; // Connection health
  configuration(): ProviderConfig;   // Active config (no secrets)
}
```

---

## Provider Catalogue

### Hosting Provider (`IHostingProvider`)
**File:** `src/core/providers/hosting-provider.ts`

Abstracts static site and application hosting.

| Method | Description |
|---|---|
| `deploy(options)` | Deploy a project |
| `getDeploymentStatus(id)` | Poll deployment status |
| `teardown(id)` | Remove a deployment |
| `listDeployments(projectId)` | All deployments for a project |

Sprint 3+ implementations: Vercel, Render, Railway, Cloudflare Pages

---

### Database Provider (`IDatabaseProvider`)
**File:** `src/core/providers/database-provider.ts`

Abstracts managed database provisioning.

| Method | Description |
|---|---|
| `provision(options)` | Create a new DB instance |
| `getInstance(id)` | Get instance status |
| `getConnectionUrl(id)` | Return a connection string |
| `terminate(id)` | Destroy an instance |
| `listInstances()` | All provisioned instances |

Sprint 3+ implementations: Neon, Supabase, PlanetScale

---

### Storage Provider (`IStorageProvider`)
**File:** `src/core/providers/storage-provider.ts`

Abstracts object storage backends.

| Method | Description |
|---|---|
| `upload(key, data, opts?)` | Write an object |
| `download(key)` | Read an object |
| `delete(key)` | Remove an object |
| `list(prefix?)` | Enumerate objects |
| `getUrl(key, expiresIn?)` | Public or signed URL |
| `exists(key)` | Existence check |
| `getUsage()` | Total bytes + count |

Sprint 2+ implementations: S3, R2, GCS, Azure Blob

---

### Git Provider (`IGitProvider`)
**File:** `src/core/providers/git-provider.ts`

Abstracts Git hosting platforms.

| Method | Description |
|---|---|
| `listRepositories()` | Accessible repos |
| `getRepository(fullName)` | Single repo detail |
| `listCommits(repo, branch?, limit?)` | Recent commits |
| `createWebhook(repo, url, events)` | Register a webhook |
| `deleteWebhook(repo, id)` | Remove a webhook |

Sprint 3+ implementations: GitHub, GitLab, Bitbucket

---

### AI Provider (`IAIProvider`)
**File:** `src/core/providers/ai-provider.ts`

Abstracts large language model APIs.

| Method | Description |
|---|---|
| `isAvailable()` | Is the provider reachable? |
| `prompt(message, opts?)` | Single-turn completion |
| `chat(messages, opts?)` | Multi-turn conversation |
| `listModels()` | Available models |

Sprint 2+ implementations: OpenAI, Anthropic, Google Gemini

---

### Authentication Provider (`IAuthProvider`)
**File:** `src/core/providers/auth-provider.ts`

Abstracts identity and authentication backends.

| Method | Description |
|---|---|
| `verifyToken(token)` | Validate a bearer token |
| `createUser(email, pw)` | Create a user account |
| `getUser(id)` | Fetch a user record |
| `revokeToken(token)` | Invalidate a session |
| `hasPermission(userId, perm)` | RBAC check |

Sprint 2+ implementations: Clerk, Auth0, Supabase Auth

---

### Notification Provider (`INotificationProvider`)
**File:** `src/core/providers/notification-provider.ts`

Abstracts notification delivery channels.

| Method | Description |
|---|---|
| `send(payload)` | Deliver immediately |
| `queue(payload)` | Async delivery |
| `getStatus(id)` | Delivery status |

Sprint 2+ implementations: SendGrid, Resend, Slack, Webhook

---

### Cloud Provider (`ICloudProvider`)
**File:** `src/core/providers/cloud-provider.ts`

Abstracts cloud infrastructure provisioning.

| Method | Description |
|---|---|
| `provision(options)` | Create a cloud resource |
| `getResource(id)` | Resource status |
| `listResources(tags?)` | All managed resources |
| `terminate(id)` | Destroy a resource |
| `estimateCost(id)` | Monthly cost estimate |

Sprint 3+ implementations: AWS, GCP, Azure

---

### Framework Provider (`IFrameworkProvider`)
**File:** `src/core/providers/framework-provider.ts`

Detects project frameworks from source code.

| Method | Description |
|---|---|
| `detect(path)` | All frameworks + confidence |
| `primary(path)` | Best-match framework |
| `supportedFrameworks()` | Supported framework IDs |

---

## Adding a New Provider (Sprint 2+)

1. Implement the provider interface in `src/plugins/implementations/<name>-provider.ts`
2. Implement `IPlugin` lifecycle methods (`register`, `initialize`, `health`, `dispose`)
3. Register with the Plugin Registry at startup in `src/index.ts`
4. All services that call `pluginRegistry.get("storage")` automatically resolve the new provider

No other code changes needed.

---

## ProviderMetadata Shape

```typescript
interface ProviderMetadata {
  id: string;                  // "s3", "vercel", "openai"
  name: string;                // "Amazon S3"
  version: string;             // "1.0.0"
  description: string;
  category: ProviderCategory;
  capabilities?: string[];
  requiredConfig?: string[];   // env vars that must be set
  optionalConfig?: string[];
}
```
