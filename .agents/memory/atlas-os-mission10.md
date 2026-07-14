---
name: Atlas OS Mission 10 — Repository Connector & Credential Vault
description: GitHub repo browsing, encrypted credential storage, project settings linking
---

## What was built

Repository Connector (GitHub PAT-based + ZIP) and Credential Vault (AES-256-GCM encryption) with full UI. No deployment logic.

## DB schema (3 new tables)

- `lib/db/src/schema/repository.ts` — `repositories` table: id, projectId, source (zip|github), repoName, repoOwner, repoUrl, branch, defaultBranch, description, isPrivate, status (connected|disconnected|error), connectedAt, updatedAt
- `lib/db/src/schema/credential.ts` — `credentials` table: id, name, provider (github|vercel|render|neon), encryptedValue, hint, status (untested|valid|invalid), lastTestedAt, testMessage, createdAt, updatedAt
- `lib/db/src/schema/project-settings.ts` — `project_settings` table: id, projectId (unique), repositoryId, branch, deploymentTarget, credentialId, updatedAt

Exports added to `lib/db/src/schema/index.ts`.

## Backend layout

**Credential Vault** — `artifacts/api-server/src/credential-vault/`
- `crypto.ts` — `encrypt(plaintext)` / `decrypt(ciphertext)` using AES-256-GCM; key = SHA-256(SESSION_SECRET); format: `ivHex:authTagHex:encryptedHex`; `maskSecret(value)` → `***<last6>`
- `types.ts` — CredentialProvider, CredentialStatus, Credential, CreateCredentialInput, etc.
- `credential-repository.ts` — CredentialRepository singleton; `getDecryptedValue(id)` for internal use only
- `credential-service.ts` — CredentialService singleton; `testConnection(id)` calls provider's REST health endpoint (GitHub /user, Vercel /v2/user, Render /v1/owners, Neon /v2/projects); 8s timeout

**Repository Connector** — `artifacts/api-server/src/repository-connector/`
- `github-client.ts` — `listUserRepos`, `listRepoBranches`, `getRepo`, `getAuthenticatedUser` using PAT `Authorization: Bearer <token>`; 10s timeout
- `repository-repository.ts` — RepositoryRepository singleton
- `repository-service.ts` — RepositoryService singleton; `connectFromGitHub(projectId, credentialId, owner, repo, branch)` fetches metadata then stores; `browseGitHub(credentialId, page, perPage, query)` uses stored credential
- `project-settings-repository.ts` — ProjectSettingsRepository singleton; `upsert(projectId, patch)` creates or updates

## REST API endpoints

Credentials (root-level, not under projects):
- `GET /api/v1/credentials` — list all (no secret values)
- `POST /api/v1/credentials` — create (encrypts before storing)
- `PUT /api/v1/credentials/:id` — update name/value
- `DELETE /api/v1/credentials/:id`
- `POST /api/v1/credentials/:id/test` — test connection via provider API

Repositories (root-level):
- `GET /api/v1/repositories` — list all
- `GET /api/v1/repositories/list` — alias
- `POST /api/v1/repositories/connect` — if credentialId+repoOwner+repoName: calls GitHub API for metadata; else stores as-is
- `GET /api/v1/repositories/browse?credentialId=&page=&perPage=&q=` — browse user's GitHub repos
- `GET /api/v1/repositories/branches?credentialId=&owner=&repo=` — list branches
- `GET /api/v1/repositories/:id`
- `PATCH /api/v1/repositories/:id/branch` — update branch
- `DELETE /api/v1/repositories/:id`

Project Settings (nested under projects with mergeParams):
- `GET /api/v1/projects/:id/settings`
- `PUT /api/v1/projects/:id/settings`

Route file: `project-settings.ts` uses `Request<{ id: string }>` type annotation to satisfy TypeScript (mergeParams alone doesn't narrow the type).

## Frontend routes & components

Pages:
- `/vault` → `pages/credentials.tsx` — grouped by provider, stat cards, Add Credential modal
- `/repositories` → `pages/repositories.tsx` — Repositories tab + Project Settings tab; inline connect form

Components:
- `components/credentials/CredentialCard.tsx` — inline edit, test, delete; secret never shown
- `components/credentials/AddCredentialModal.tsx` — provider picker, label, masked token input
- `components/repositories/RepositoryBrowserModal.tsx` — two-panel: searchable repo list + branch picker + connect button
- `components/repositories/RepositoryCard.tsx` — repo card with disconnect
- `components/repositories/ProjectSettingsPanel.tsx` — project-level settings form: repository, branch, deployment target, credential set

Sidebar: added "Repositories" (FolderGit2) and "Vault" (Shield) nav items.

## Key constraints

- **Encryption**: `SESSION_SECRET` env var is hashed with SHA-256 to guarantee 32-byte AES key; fallback insecure key used only in dev
- **Secret values never sent to client**: `encryptedValue` column never appears in API response; only `hint` (masked last-6 chars)
- **GitHub access**: PAT-based only — no OAuth flow. Store PAT in Vault, then browse/connect repos
- **Route ordering in index.ts**: specific sub-routes (`/browse`, `/branches`, `/list`, `/connect`) must be mounted before `/:id` to avoid Express matching `browse` as an ID param
- **lib/db build rule (same as M9)**: After schema changes, run `cd lib/db && npx tsc -p tsconfig.json` THEN api-server typecheck
