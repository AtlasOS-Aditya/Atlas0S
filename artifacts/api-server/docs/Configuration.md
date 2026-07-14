# Atlas OS — Configuration System

> Sprint 2 — Infrastructure

## Overview

All platform configuration flows through a centralized, validated system. `process.env` is read **only** in `config-loader.ts`. Every other file imports a typed config object.

---

## Components

| Component | File | Role |
|---|---|---|
| `AtlasConfigSchema` | `config-schema.ts` | Zod schema + defaults for all config |
| `configLoader` | `config-loader.ts` | Reads env, validates, caches |
| `configRegistry` | `config-registry.ts` | Plugin/engine-specific namespaces |
| `environmentManager` | `environment-manager.ts` | Profile detection, secret access |

---

## Usage

```typescript
import { configLoader } from "@/core/config/config-loader";

const config = configLoader.load();
config.server.port;         // number — from PORT env var, default 8080
config.storage.uploadsDir;  // string — from UPLOADS_DIR, default "uploads"
config.platform.name;       // string — from PLATFORM_NAME, default "Atlas OS"
```

---

## Config Schema

```
AtlasConfig
├── server
│   ├── port              number       PORT (default: 8080)
│   ├── host              string       HOST (default: "0.0.0.0")
│   ├── nodeEnv           development|test|production  NODE_ENV
│   └── logLevel          trace|debug|info|warn|error|fatal  LOG_LEVEL
│
├── database
│   ├── url               string?      DATABASE_URL
│   ├── poolMin           number       DB_POOL_MIN (default: 2)
│   ├── poolMax           number       DB_POOL_MAX (default: 10)
│   └── sslEnabled        boolean      DB_SSL_ENABLED (default: false)
│
├── storage
│   ├── provider          local|s3|r2|gcs  STORAGE_PROVIDER (default: local)
│   ├── uploadsDir        string       UPLOADS_DIR (default: "uploads")
│   ├── maxFileSizeBytes  number       MAX_FILE_SIZE_BYTES (default: 52428800)
│   └── allowedExtensions string       ALLOWED_EXTENSIONS (default: ".zip")
│
├── security
│   ├── sessionSecret     string?      SESSION_SECRET
│   ├── jwtSecret         string?      JWT_SECRET
│   ├── corsOrigins       string       CORS_ORIGINS (default: "*")
│   ├── rateLimitWindowMs number       RATE_LIMIT_WINDOW_MS (default: 60000)
│   ├── rateLimitMaxRequests number    RATE_LIMIT_MAX_REQUESTS (default: 200)
│   └── uploadRateLimitMax number      UPLOAD_RATE_LIMIT_MAX (default: 10)
│
└── platform
    ├── name              string       PLATFORM_NAME (default: "Atlas OS")
    ├── version           string       PLATFORM_VERSION (default: "1.0.0")
    ├── environment       development|staging|production  PLATFORM_ENV
    └── maintenanceMode   boolean      MAINTENANCE_MODE (default: false)
```

---

## Plugin / Engine Configuration

Plugins register their own configuration namespace:

```typescript
import { configRegistry } from "@/core/config/config-registry";

// Plugin registers its config during initialize()
configRegistry.set("s3-plugin", {
  bucket: process.env.S3_BUCKET,
  region: process.env.AWS_REGION,
});

// Later, resolved anywhere
const s3Config = configRegistry.get<{ bucket: string; region: string }>("s3-plugin");
```

---

## Environment Manager

```typescript
import { environmentManager } from "@/core/config/environment-manager";

environmentManager.profile;       // "development" | "test" | "staging" | "production"
environmentManager.isProduction;  // boolean
environmentManager.isDevelopment; // boolean
environmentManager.isTest;        // boolean

// Require a secret (throws if missing in any env)
const dbUrl = environmentManager.requireSecret("DATABASE_URL");

// Optional env var with fallback
const region = environmentManager.getEnv("AWS_REGION", "us-east-1");
```

---

## Environment Profiles

| Profile | Detected when |
|---|---|
| `development` | `NODE_ENV=development` or not set |
| `test` | `NODE_ENV=test` or `NODE_ENV=testing` |
| `staging` | `NODE_ENV=staging` or `PLATFORM_ENV=staging` |
| `production` | `NODE_ENV=production` or `PLATFORM_ENV=production` |

---

## Validation Errors

If required config is invalid, the process exits with a descriptive message:

```
Invalid configuration: server.port: Number must be between 1 and 65535
```

This prevents silent misconfiguration in production.
