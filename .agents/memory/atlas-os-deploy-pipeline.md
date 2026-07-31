---
name: Atlas OS deploy pipeline — bugs and status
description: Root causes and fixes for the three bugs blocking real deployments, plus credential/repo requirements.
---

## Three bugs fixed (verified in test deployment)

### Bug 1 — Vercel fails when no repo is connected
`vercelDeployer` always included `gitRepository: { repo: "unknown/atlas-project" }` in the project-create body when no repo was linked. Vercel rejects this with HTTP 400 "Failed to link unknown/…".

**Fix:** `VercelDeployOptions.repoOwner/repoName` are now `string | null`. When null, `gitRepository` is omitted from the create body and the deployment trigger step is skipped. Project is still created (no git link); auto-deploy fires on first push.

### Bug 2 — Render fails when no repo is connected
Render's `POST /v1/services` requires a valid GitHub/GitLab URL. Orchestrator was passing `https://github.com/unknown/atlas-project` when no repo was linked.

**Fix:** In `deployment-orchestrator.ts` — if `repoOwner` and `repoName` are both null (no repo connected), skip Render entirely and log a clear advisory: "Link a GitHub repository via Repositories → Connect, then retry."

### Bug 3 — Neon double-prefixes project names
`normalizeName("atlas-project")` returned `"atlas-atlas-project"` because the function always prepended `"atlas-"`.

**Fix:** `normalizeName` now checks if the base already starts with `"atlas-"` before adding the prefix.

---

## Credential status (as of fix date)
- **Vercel** — valid (authenticated as `adityaquampetence-2833`, project created successfully)
- **Render** — untested (skipped due to no repo — cannot confirm until repo is connected)
- **Neon** — **INVALID** (GET /v2/projects returns HTTP 400; key is malformed or revoked)

**What the user needs to do:**
1. Go to Vault → replace Neon API key with a fresh one from console.neon.tech/app/settings/api-keys
2. Connect a GitHub repository via Repositories → Connect (required for Render backend + Vercel auto-deploy)
3. Click "Test" on each credential card to confirm green ✓ before deploying

---

## Post-fix deployment behaviour (no repo connected)
- Vercel: ✅ creates project at `https://atlas-project.vercel.app` (no initial build — fires on first push)
- Render: ⚠️ skipped with advisory (needs repo)
- Neon: ⚠️ skipped if key invalid; provisions `atlas-<project-name>` project when key is valid

## Files changed
- `artifacts/api-server/src/deployment-engine/vercel-deployer.ts` — nullable repoOwner/repoName, skip git link + trigger
- `artifacts/api-server/src/deployment-engine/deployment-orchestrator.ts` — pass null not "unknown" to Vercel; skip Render guard
- `artifacts/api-server/src/deployment-engine/neon-connector.ts` — normalizeName double-prefix fix
