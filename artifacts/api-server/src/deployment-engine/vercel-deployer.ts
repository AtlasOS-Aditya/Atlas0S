/**
 * Vercel Deployer
 *
 * Creates a Vercel project linked to the connected GitHub repository,
 * configures it with environment variables and build settings from the
 * deployment payload, and triggers the first deployment.
 *
 * Uses the Vercel REST API v9 (projects) / v13 (deployments).
 *
 * Scope required on PAT: project (read/write)
 *
 * First-deployment flow:
 *   1. Validate token          GET  /v2/user
 *   2. Create project          POST /v9/projects         (with git link + settings + env vars)
 *      └─ Already exists?      GET  /v9/projects/{name}  (fetch) + upsert env vars
 *   3. Trigger deployment      POST /v13/deployments     (uses project's linked git repo)
 *   4. Return rich metadata    projectId, deploymentId, deploymentUrl, deploymentStatus
 */
import type { ProviderDeployResult, DeploymentLogLevel, DeploymentMeta } from "./types";
import { retryFetch } from "./provider-retry";

// ─── Vercel API shapes ────────────────────────────────────────────────────────

interface VercelUser {
  user?: { username?: string; name?: string };
}

interface VercelProject {
  id: string;
  name: string;
  link?: { type: string; repo?: string };
  alias?: Array<{ domain: string }>;
  targets?: Record<string, { url?: string }>;
}

interface VercelDeployment {
  id: string;
  url: string;
  readyState: string;
}

/** Single env var entry returned by GET /v9/projects/{id}/env */
interface VercelEnvVar {
  id: string;
  key: string;
  type: string;
  target: string[];
}

interface VercelEnvListResponse {
  envs: VercelEnvVar[];
}

// ─── Options ─────────────────────────────────────────────────────────────────

export interface VercelDeployOptions {
  token: string;
  projectName: string;
  /**
   * GitHub repo owner (e.g. "acme-corp"). Pass null when no repository is
   * linked — the project will be created without a git connection and the
   * initial deployment trigger will be skipped (auto-deploy fires on first push).
   */
  repoOwner: string | null;
  /** GitHub repo name (e.g. "my-app"). Pass null when no repository is linked. */
  repoName: string | null;
  branch: string;
  /**
   * Vercel framework API slug (e.g. "nextjs", "vite", "create-react-app").
   * Set by DeploymentTargetSelector.getVercelFrameworkSlug().
   * null = let Vercel auto-detect from the repository.
   */
  framework?: string | null;
  /** Custom build command sourced from the deployment payload. */
  buildCommand?: string | null;
  /** Custom output directory sourced from the deployment payload. */
  outputDirectory?: string | null;
  /** Environment variables to configure on the Vercel project. */
  envVars?: Record<string, string>;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const BASE = "https://api.vercel.com";
const TIMEOUT = 15_000;

function headers(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
    "User-Agent": "Atlas-OS/1.0",
  };
}

// ─── Deployer ─────────────────────────────────────────────────────────────────

export class VercelDeployer {
  async deploy(opts: VercelDeployOptions): Promise<ProviderDeployResult> {
    const logs: Array<{ level: DeploymentLogLevel; message: string }> = [];
    const log = (level: DeploymentLogLevel, msg: string) => logs.push({ level, message: msg });
    const warn = (msg: string) => log("warning", msg);
    /** retryFetch pre-bound to this deployer's provider label and log channel. */
    const rf = (url: string, init: Omit<RequestInit, "signal">, ms = TIMEOUT) =>
      retryFetch(url, init, { provider: "Vercel", warn, timeoutMs: ms });

    try {
      // ── 1. Validate token ──────────────────────────────────────────────────
      log("info", "Verifying Vercel API token...");
      const authRes = await rf(`${BASE}/v2/user`, {
        headers: headers(opts.token),
      });
      if (!authRes.ok) {
        const msg = authRes.status === 401
          ? "Vercel token is invalid or expired — check your credential in the Vault"
          : `Vercel API returned HTTP ${authRes.status}`;
        log("error", msg);
        return { success: false, message: msg, logs };
      }
      const userData = (await authRes.json()) as VercelUser;
      log("success", `Authenticated as ${userData.user?.username ?? userData.user?.name ?? "unknown user"}`);

      // ── 2. Create or find project ──────────────────────────────────────────
      const safeName = opts.projectName
        .toLowerCase()
        .replace(/[^a-z0-9-]/g, "-")
        .replace(/-+/g, "-")
        .slice(0, 52);

      // Only link a git repository when both owner and name are real values.
      // When no repo is connected the project is created without a git link;
      // auto-deploy will activate on the first push once the user connects one.
      const hasRealRepo = !!(opts.repoOwner && opts.repoName);
      // Tracks whether the Vercel project actually ended up with a git link.
      // May be set to false when the PAT account lacks a Login Connection and
      // we fall back to creating the project without a git link.
      let effectivelyHasGitLink = hasRealRepo;

      log("info", `Creating Vercel project "${safeName}"${hasRealRepo ? ` linked to ${opts.repoOwner}/${opts.repoName}` : " (no git link — connect a repo to enable auto-deploy)"}...`);

      const projectBody: Record<string, unknown> = { name: safeName };
      if (hasRealRepo) {
        projectBody["gitRepository"] = {
          type: "github",
          repo: `${opts.repoOwner}/${opts.repoName}`,
        };
      }
      if (opts.framework)       projectBody["framework"]       = opts.framework;
      if (opts.buildCommand)    projectBody["buildCommand"]    = opts.buildCommand;
      if (opts.outputDirectory) projectBody["outputDirectory"] = opts.outputDirectory;

      // Inject env vars at project creation so they are available for the first build.
      const envVarEntries = opts.envVars ? Object.entries(opts.envVars) : [];
      if (envVarEntries.length > 0) {
        projectBody["environmentVariables"] = envVarEntries.map(([key, value]) => ({
          key,
          value,
          target: ["production", "preview", "development"],
          type: "plain",
        }));
        log("info", `Configuring ${envVarEntries.length} environment variable(s) on Vercel project`);
      }

      const createRes = await rf(`${BASE}/v9/projects`, {
        method: "POST",
        headers: headers(opts.token),
        body: JSON.stringify(projectBody),
      });

      let project: VercelProject;
      let isNewProject = false;

      if (createRes.status === 409) {
        // ── 2a. Project already exists — fetch it and update its configuration ──
        log("info", `Project "${safeName}" already exists — fetching and updating configuration...`);
        const getRes = await rf(`${BASE}/v9/projects/${safeName}`, {
          headers: headers(opts.token),
        });
        if (!getRes.ok) {
          const msg = `Could not retrieve existing project: HTTP ${getRes.status}`;
          log("error", msg);
          return { success: false, message: msg, logs };
        }
        project = (await getRes.json()) as VercelProject;
        log("info", `Retrieved existing Vercel project (id: ${project.id})`);

        // ── PATCH 2: Reconcile build settings ──────────────────────────────
        // Only PATCH when values are explicitly present in opts — never send
        // undefined/null fields, which would clear Vercel's auto-detected values.
        const settingsPatch: Record<string, unknown> = {};
        if (opts.framework)       settingsPatch["framework"]       = opts.framework;
        if (opts.buildCommand)    settingsPatch["buildCommand"]    = opts.buildCommand;
        if (opts.outputDirectory) settingsPatch["outputDirectory"] = opts.outputDirectory;

        if (Object.keys(settingsPatch).length > 0) {
          log("info", `Reconciling project settings (${Object.keys(settingsPatch).join(", ")})...`);
          const patchRes = await rf(`${BASE}/v9/projects/${project.id}`, {
            method: "PATCH",
            headers: headers(opts.token),
            body: JSON.stringify(settingsPatch),
          });
          if (patchRes.ok) {
            log("success", "Project settings updated");
          } else {
            log("warning", `Could not reconcile project settings: HTTP ${patchRes.status}`);
          }
        }

        // ── PATCH 1: Sync env vars ──────────────────────────────────────────
        // Two-phase read-then-write: upsertEnvVars first GETs the current list
        // to determine which keys need PATCH (update) vs POST (add new).
        if (envVarEntries.length > 0) {
          log("info", `Syncing ${envVarEntries.length} environment variable(s) on existing project...`);
          await this.upsertEnvVars(opts.token, project.id, envVarEntries, log);
        }
      } else if (!createRes.ok) {
        // Vercel rejects git-linked project creation when the PAT account has no
        // GitHub Login Connection wired up in Vercel. Detect this and fall back to
        // creating the project without a git link — identical to the no-repo path.
        let errorBody: Record<string, unknown> = {};
        try { errorBody = (await createRes.json()) as Record<string, unknown>; } catch { /* ignore */ }
        const errMsg = (errorBody?.error as { message?: string } | undefined)?.message ?? "";
        const isLoginConnectionError =
          createRes.status === 400 &&
          (errMsg.includes("Login Connection") || errMsg.includes("Failed to link"));

        if (isLoginConnectionError && hasRealRepo) {
          // Retry without the git link
          log("warning", `Vercel cannot link the GitHub repo via PAT — creating project without git connection. To enable auto-deploy, connect GitHub via the Vercel dashboard.`);
          const fallbackBody: Record<string, unknown> = { name: safeName };
          if (opts.framework)       fallbackBody["framework"]       = opts.framework;
          if (opts.buildCommand)    fallbackBody["buildCommand"]    = opts.buildCommand;
          if (opts.outputDirectory) fallbackBody["outputDirectory"] = opts.outputDirectory;
          if (envVarEntries.length > 0) {
            fallbackBody["environmentVariables"] = envVarEntries.map(([key, value]) => ({
              key, value, target: ["production", "preview", "development"], type: "plain",
            }));
          }
          const fallbackRes = await rf(`${BASE}/v9/projects`, {
            method: "POST",
            headers: headers(opts.token),
            body: JSON.stringify(fallbackBody),
          });
          if (fallbackRes.status === 409) {
            // Already exists — fetch it
            const getRes = await rf(`${BASE}/v9/projects/${safeName}`, { headers: headers(opts.token) });
            if (!getRes.ok) {
              const msg = `Could not retrieve existing project: HTTP ${getRes.status}`;
              log("error", msg); return { success: false, message: msg, logs };
            }
            project = (await getRes.json()) as VercelProject;
            log("info", `Retrieved existing Vercel project (id: ${project.id})`);
          } else if (!fallbackRes.ok) {
            let d = ""; try { d = JSON.stringify(await fallbackRes.json()); } catch { /* ignore */ }
            const msg = `Failed to create Vercel project (fallback): HTTP ${fallbackRes.status} ${d}`;
            log("error", msg); return { success: false, message: msg, logs };
          } else {
            project = (await fallbackRes.json()) as VercelProject;
            isNewProject = true;
            log("success", `Vercel project created without git link (id: ${project.id})`);
          }
          effectivelyHasGitLink = false;
        } else {
          let detail = ""; try { detail = JSON.stringify(errorBody); } catch { /* ignore */ }
          const msg = `Failed to create Vercel project: HTTP ${createRes.status} ${detail}`;
          log("error", msg);
          return { success: false, message: msg, logs };
        }
      } else {
        project = (await createRes.json()) as VercelProject;
        isNewProject = true;
        log("success", `Vercel project created (id: ${project.id})`);
      }

      // ── 3. Trigger the first deployment ────────────────────────────────────
      //
      // Deployment triggers require a linked git repository. When no repo is
      // connected, skip the trigger and return success — the project is set up
      // and auto-deploy will fire once the user connects a GitHub repo and pushes.
      const deploymentUrl = project.alias?.[0]?.domain
        ? `https://${project.alias[0].domain}`
        : `https://${safeName}.vercel.app`;

      const meta: DeploymentMeta = {
        projectId: project.id,
        deploymentUrl,
      };

      if (!effectivelyHasGitLink) {
        log("info",    "No repository linked — skipping initial deployment trigger");
        log("info",    "To activate auto-deploy: connect a GitHub repository via Vercel dashboard, then push to trigger the first build");
        log("info",    `Expected production URL: ${deploymentUrl}`);
        meta.deploymentStatus = "no_repo";
        return {
          success: true,
          url: deploymentUrl,
          message: `Vercel project "${safeName}" created (no git link) — connect a repo to deploy`,
          logs,
          deploymentMeta: meta,
        };
      }

      log("info", `Triggering ${isNewProject ? "first" : "new"} deployment from branch "${opts.branch}"...`);

      const deployBody: Record<string, unknown> = {
        name: safeName,
        gitSource: {
          type: "github",
          ref: opts.branch,
          // No repoId: the project's connected gitRepository is used automatically.
        },
        target: "production",
      };

      const deployRes = await rf(`${BASE}/v13/deployments`, {
        method: "POST",
        headers: headers(opts.token),
        body: JSON.stringify(deployBody),
      });

      if (deployRes.ok) {
        const deployment = (await deployRes.json()) as VercelDeployment;
        meta.deploymentId     = deployment.id;
        meta.deploymentStatus = deployment.readyState ?? "QUEUED";
        const builtUrl = deployment.url ? `https://${deployment.url}` : deploymentUrl;
        meta.deploymentUrl = builtUrl;
        log("success", `Deployment queued (id: ${deployment.id}) — Vercel is building from ${opts.repoOwner}/${opts.repoName}@${opts.branch}`);
        log("info",    `Deployment URL: ${builtUrl}`);
        log("info",    `Status: ${meta.deploymentStatus} — visit https://vercel.com/dashboard to monitor progress`);
        return {
          success: true,
          url: builtUrl,
          message: `Vercel project "${safeName}" ready — ${builtUrl}`,
          logs,
          deploymentMeta: meta,
        };
      } else {
        // Trigger failed — usually because the GitHub App is not installed on
        // the repository. The project exists and auto-deploy will fire on the
        // next push. Record the trigger failure without failing the overall run.
        const errBody = await deployRes.text();
        meta.deploymentStatus = "trigger_failed";
        log("warning", `Deployment trigger returned HTTP ${deployRes.status}: ${errBody.slice(0, 200)}`);
        log("warning", "The Vercel project was created successfully but the initial build could not be triggered");
        log("info",    "Auto-deploy will activate on the next push to the configured branch");
        log("info",    `Expected production URL: ${deploymentUrl}`);
        return {
          success: true,
          url: deploymentUrl,
          message: `Vercel project "${safeName}" ready — ${deploymentUrl}`,
          logs,
          deploymentMeta: meta,
        };
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.name === "TimeoutError"
          ? "Vercel API timed out — check your network or try again"
          : `Vercel deployment failed: ${err instanceof Error ? err.message : String(err)}`;
      logs.push({ level: "error", message: msg });
      return { success: false, message: msg, logs };
    }
  }

  // ── Private helpers ─────────────────────────────────────────────────────────

  /**
   * Synchronise environment variables on an existing Vercel project.
   *
   * LB-004 PATCH 1 — True env var updates (two-phase read-then-write):
   *   1. GET  /v9/projects/{projectId}/env          — fetch existing vars with internal IDs
   *   2a. Key found in list → PATCH /v9/projects/{projectId}/env/{envId}  (update value)
   *   2b. Key absent        → POST  /v9/projects/{projectId}/env           (add new)
   *
   * Replaces the previous add-only approach where changed values were silently
   * skipped on re-deployment, leaving stale Vercel env vars intact.
   */
  private async upsertEnvVars(
    token: string,
    projectId: string,
    entries: Array<[string, string]>,
    log: (level: DeploymentLogLevel, msg: string) => void,
  ): Promise<void> {
    const warn = (msg: string) => log("warning", msg);
    const rf = (url: string, init: Omit<RequestInit, "signal">) =>
      retryFetch(url, init, { provider: "Vercel", warn, timeoutMs: TIMEOUT });
    // ── 1. Fetch current env vars to resolve PATCH vs POST per key ────────────
    const existingById = new Map<string, string>(); // key → internal envId
    try {
      const listRes = await rf(`${BASE}/v9/projects/${projectId}/env`, {
        headers: headers(token),
      });
      if (listRes.ok) {
        const listBody = (await listRes.json()) as VercelEnvListResponse;
        for (const env of listBody.envs ?? []) {
          existingById.set(env.key, env.id);
        }
      } else {
        // Non-fatal: fall back to POST-only; a race-condition 409 is still handled below
        log("warning", `Could not list existing env vars (HTTP ${listRes.status}) — will attempt to add all`);
      }
    } catch {
      log("warning", "Could not reach env var list endpoint — will attempt to add all");
    }

    // ── 2. Sync each entry: PATCH if key exists, POST if new ──────────────────
    let added = 0;
    let updated = 0;
    let failed = 0;

    for (const [key, value] of entries) {
      const envId = existingById.get(key);
      try {
        if (envId) {
          // Key exists — PATCH the existing variable with the new value
          const res = await rf(`${BASE}/v9/projects/${projectId}/env/${envId}`, {
            method: "PATCH",
            headers: headers(token),
            body: JSON.stringify({ value }),
          });
          if (res.ok) {
            updated++;
          } else {
            log("warning", `Could not update env var "${key}": HTTP ${res.status}`);
            failed++;
          }
        } else {
          // Key absent — POST to create
          const res = await rf(`${BASE}/v9/projects/${projectId}/env`, {
            method: "POST",
            headers: headers(token),
            body: JSON.stringify({
              key,
              value,
              target: ["production", "preview", "development"],
              type: "plain",
            }),
          });
          if (res.ok) {
            added++;
          } else if (res.status === 400 || res.status === 409) {
            // Race condition: key was added between our GET and this POST
            log("info", `Env var "${key}" set concurrently — skipped`);
          } else {
            log("warning", `Could not add env var "${key}": HTTP ${res.status}`);
            failed++;
          }
        }
      } catch {
        log("warning", `Skipped env var "${key}" — network error during sync`);
        failed++;
      }
    }

    if (added > 0)   log("success", `${added} environment variable(s) added`);
    if (updated > 0) log("success", `${updated} environment variable(s) updated`);
    if (failed > 0)  log("warning", `${failed} environment variable(s) could not be synced`);
  }
}

export const vercelDeployer = new VercelDeployer();
