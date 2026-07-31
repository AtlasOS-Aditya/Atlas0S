---
name: Atlas OS deploy pipeline — bugs and status
description: Root causes and fixes for bugs blocking real deployments, plus credential/repo requirements.
---

## Bugs fixed (verified in live deployment runs)

### Bug 1 — Vercel fails when no repo is connected
`vercelDeployer` always included `gitRepository: { repo: "unknown/atlas-project" }` in the project-create body when no repo was linked. Vercel rejects this with HTTP 400.

**Fix:** `VercelDeployOptions.repoOwner/repoName` are now `string | null`. When null, `gitRepository` is omitted and the deployment trigger is skipped.

### Bug 2 — Render fails when no repo is connected
Render's `POST /v1/services` requires a valid GitHub URL. Orchestrator was passing `https://github.com/unknown/…`.

**Fix:** Orchestrator skips Render entirely when `repoOwner`/`repoName` are null, logging a clear advisory.

### Bug 3 — Neon double-prefixes project names
`normalizeName("atlas-project")` returned `"atlas-atlas-project"`.

**Fix:** `normalizeName` checks if the base already starts with `"atlas-"` before adding the prefix.

### Bug 4 — Credential test sends wrong Accept header to Neon
`credential-service.ts` sent `Accept: application/vnd.github+json` to ALL providers. Neon returned HTTP 400.

**Fix:** Only GitHub gets the vendor media type; all other providers get `Accept: application/json`.

### Bug 5 — Neon organization API keys require org_id on every call
Organization keys return HTTP 400 "org_id is required" from `GET /v2/projects` without an `org_id` parameter. The org_id is NOT discoverable via `/v2/organizations` for this key type.

**Fix — credential storage format:** Keys are stored as `<api_key>|org:<org_id>` (e.g. `neon_key_xxx|org:org-quiet-salad-04171981`).

**Fix — neon-connector.ts:** Token is pre-processed at the top of `connect()` — `|org:<id>` suffix is stripped from the Bearer token and injected as `?org_id=<id>` on `GET /v2/projects` AND as `org_id` in the `POST /v2/projects` body.

**Fix — credential-service.ts:** Test strips `|org:` suffix before making the API call; uses `?org_id=<id>` in the test URL so validation passes correctly.

**Fix — AddCredentialModal.tsx:** Neon input shows placeholder and hint: `neon_key_…|org:org-abc123` with link to Neon → Organization Settings.

**Why org_id must be in POST body too:** `POST /v2/projects` also requires `org_id` in the project object for organization keys — not just the list endpoint.

---

## Verified end-to-end result (no repo connected)
- **Vercel** ✅ — project at `https://atlas-project.vercel.app`
- **Render** ⚠️ — skipped with advisory (needs repo)  
- **Neon** ✅ — project `atlas-project` provisioned (id: `withered-lab-71147248`), real connection URI returned

**What still needs a repo:**
1. Render backend deployment (cannot deploy without a GitHub URL)
2. Vercel auto-deploy (project exists but first build won't fire until repo is pushed)
