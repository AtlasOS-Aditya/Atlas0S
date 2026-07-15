---
name: Atlas OS LB-003 Real Neon Connection URI
description: List-or-create Neon provisioning, real connection_uri, orchestrator gate, retry fix
---

## What changed

### neon-connector.ts — full rewrite of connect()
- `NeonConnectOptions` gains `projectName?: string`
- List-or-create: `GET /v2/projects?limit=100` → search by exact name match (`p.name === safeName`)
- If found: `GET /v2/projects/{id}/connection_uri?role_name=neondb_owner&database_name=neondb`
- If not found: `POST /v2/projects { name: safeName, pg_version: 16 }` → extract URI from `connection_uris[0].connection_uri`
- Fallback if creation body has no URIs: call the dedicated connection_uri endpoint
- If real URI still unavailable → `success: false` with actionable message; no synthetic URIs
- `normalizeName(name)` exported: `atlas-{lowercase-with-hyphens}`, max 63 chars
- IMPORTANT: comparison uses `p.name === safeName` (exact), NOT `normalizeName(p.name) === safeName` — normalizing already-prefixed stored names double-prefixes them ("atlas-x" → "atlas-atlas-x")
- Default timeouts: 12s for list/connection_uri, 30s for POST provisioning

### deployment-orchestrator.ts — STEP 4 gate
- `const dbDecision = targetResult?.database`
- `dbDecision === null` → skip with log "No database layer detected"
- `dbDecision !== undefined && dbDecision.provider !== "Neon"` → skip with log (MongoDB, MySQL, SQLite etc.)
- else → proceed; passes `projectName` to `neonConnector.connect()`
- Log message changed from `Database connected: ${databaseUrl}` to `Database connected` (real URI contains password)

### deployment-service.ts — retry() fix
- `retry()` now reads `original.metadata?.payload` and forwards as `DeploymentPayloadInput | undefined`
- `DeploymentPayloadInput` added to type import

### neon-connector.test.ts — new file
- 75 total tests pass (22 new Neon tests + 5 normalizeName tests)
- Covers: existing project, new project, provisioning 402, missing URI, auth 401/403, timeout, no-projectName default, creation fallback path

**Why:** Neon's `/projects` list endpoint never returns `connection_uri`. All previous deployments stored a synthetic placeholder URI. The `/projects/{id}/connection_uri` dedicated endpoint with `role_name=neondb_owner&database_name=neondb` is the correct source.

**Not in scope (LB-003):** DATABASE_URL injection into Vercel/Render env vars, pipeline reordering, UI changes, schema changes.
