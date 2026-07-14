---
name: Atlas OS architecture
description: Sprint 1 stack decisions, import patterns, plugin registry design for Atlas OS.
---

## Stack
- Frontend: React + Vite, wouter, TanStack Query, shadcn/ui, next-themes (dark default), Aviation Orange accent
- Backend: Express + TypeScript, esbuild bundle, pino logging
- DB: PostgreSQL via Drizzle ORM, lib/db package, push-based migrations
- Codegen: Orval → lib/api-client-react (React hooks) + lib/api-zod (Zod schemas)

## Critical import rules
- Frontend MUST import from `@workspace/api-client-react` barrel only — NOT from `@workspace/api-client-react/src/generated/api.schemas`. That deep path is not in the package exports map and Vite will throw.
- When generated types are needed in the frontend (enums, interfaces), inline them or use string literals — don't deep-import from the generated schemas.

## Plugin registry
- All plugin interfaces live in `artifacts/api-server/src/plugins/interfaces/`
- Singleton registry: `artifacts/api-server/src/plugins/registry.ts` → `pluginRegistry`
- Sprint 1 only has `LocalStoragePlugin` as a concrete implementation
- Register plugins at server startup; routes never reference providers directly

## DB schema
- Tables: projects, project_files, project_history, system_settings
- `project_status` enum: active | archived
- `history_action` enum: created | renamed | archived | unarchived | upload_added | file_deleted
- system_settings uses a single `platform` key with a JSON blob value

## Zod imports in api-server
- Use `import { z } from "zod"` (not `"zod/v4"`) — api-server's tsconfig resolves `zod` not `zod/v4`

**Why:** zod/v4 subpath is unavailable under the api-server's module resolution even though zod v3.25+ ships it.
