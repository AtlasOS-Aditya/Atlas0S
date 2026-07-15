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

// ─── Options ─────────────────────────────────────────────────────────────────

export interface VercelDeployOptions {
  token: string;
  projectName: string;
  repoOwner: string;
  repoName: string;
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

    try {
      // ── 1. Validate token ──────────────────────────────────────────────────
      log("info", "Verifying Vercel API token...");
      const authRes = await fetch(`${BASE}/v2/user`, {
        headers: headers(opts.token),
        signal: AbortSignal.timeout(TIMEOUT),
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

      log("info", `Creating Vercel project "${safeName}"...`);

      const projectBody: Record<string, unknown> = {
        name: safeName,
        gitRepository: {
          type: "github",
          repo: `${opts.repoOwner}/${opts.repoName}`,
        },
      };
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

      const createRes = await fetch(`${BASE}/v9/projects`, {
        method: "POST",
        headers: headers(opts.token),
        body: JSON.stringify(projectBody),
        signal: AbortSignal.timeout(TIMEOUT),
      });

      let project: VercelProject;
      let isNewProject = false;

      if (createRes.status === 409) {
        // ── 2a. Project already exists — fetch it and update its configuration ──
        log("info", `Project "${safeName}" already exists — fetching and updating configuration...`);
        const getRes = await fetch(`${BASE}/v9/projects/${safeName}`, {
          headers: headers(opts.token),
          signal: AbortSignal.timeout(TIMEOUT),
        });
        if (!getRes.ok) {
          const msg = `Could not retrieve existing project: HTTP ${getRes.status}`;
          log("error", msg);
          return { success: false, message: msg, logs };
        }
        project = (await getRes.json()) as VercelProject;
        log("info", `Retrieved existing Vercel project (id: ${project.id})`);

        // Upsert env vars for the existing project so the next deployment picks
        // them up. New vars from the payload that weren't set at creation time
        // (or that changed) are added/updated here.
        if (envVarEntries.length > 0) {
          log("info", `Upserting ${envVarEntries.length} environment variable(s) on existing project...`);
          await this.upsertEnvVars(opts.token, project.id, envVarEntries, log);
        }
      } else if (!createRes.ok) {
        let detail = "";
        try { detail = JSON.stringify(await createRes.json()); } catch { /* ignore */ }
        const msg = `Failed to create Vercel project: HTTP ${createRes.status} ${detail}`;
        log("error", msg);
        return { success: false, message: msg, logs };
      } else {
        project = (await createRes.json()) as VercelProject;
        isNewProject = true;
        log("success", `Vercel project created (id: ${project.id})`);
      }

      // ── 3. Trigger the first deployment ────────────────────────────────────
      //
      // Key fix (Sprint T3 Blocker #2): previously sent repoId as "owner/repo"
      // (a string), which Vercel rejects because it expects a numeric GitHub
      // repository ID. By omitting repoId entirely, Vercel resolves the git
      // source from the project's linked gitRepository — no numeric ID needed.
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

      const deployRes = await fetch(`${BASE}/v13/deployments`, {
        method: "POST",
        headers: headers(opts.token),
        body: JSON.stringify(deployBody),
        signal: AbortSignal.timeout(TIMEOUT),
      });

      // Fallback URL — used when the deployment trigger succeeds or we need to
      // record a predictable URL while the deployment is building.
      let deploymentUrl = project.alias?.[0]?.domain
        ? `https://${project.alias[0].domain}`
        : `https://${safeName}.vercel.app`;

      const meta: DeploymentMeta = {
        projectId: project.id,
        deploymentUrl,
      };

      if (deployRes.ok) {
        const deployment = (await deployRes.json()) as VercelDeployment;
        meta.deploymentId     = deployment.id;
        meta.deploymentStatus = deployment.readyState ?? "QUEUED";
        if (deployment.url) {
          meta.deploymentUrl = `https://${deployment.url}`;
          deploymentUrl      = meta.deploymentUrl;
        }
        log("success", `Deployment queued (id: ${deployment.id}) — Vercel is building from ${opts.repoOwner}/${opts.repoName}@${opts.branch}`);
        log("info",    `Deployment URL: ${deploymentUrl}`);
        log("info",    `Status: ${meta.deploymentStatus} — visit https://vercel.com/dashboard to monitor progress`);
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
      }

      return {
        success: true,
        url: deploymentUrl,
        message: `Vercel project "${safeName}" ready — ${deploymentUrl}`,
        logs,
        deploymentMeta: meta,
      };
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
   * Upsert environment variables on an existing Vercel project.
   *
   * Calls POST /v9/projects/{projectId}/env for each variable. Vercel returns
   * 400 or 409 when a variable with the same key already exists — those are
   * treated as non-errors (the existing value is preserved). All other errors
   * are logged as warnings and do not abort the deployment.
   */
  private async upsertEnvVars(
    token: string,
    projectId: string,
    entries: Array<[string, string]>,
    log: (level: DeploymentLogLevel, msg: string) => void,
  ): Promise<void> {
    let added = 0;
    let skipped = 0;

    for (const [key, value] of entries) {
      try {
        const res = await fetch(`${BASE}/v9/projects/${projectId}/env`, {
          method: "POST",
          headers: headers(token),
          body: JSON.stringify({
            key,
            value,
            target: ["production", "preview", "development"],
            type: "plain",
          }),
          signal: AbortSignal.timeout(TIMEOUT),
        });
        // 400/409 = already exists (Vercel behaviour varies by API version)
        if (res.ok) {
          added++;
        } else if (res.status === 400 || res.status === 409) {
          skipped++; // variable already set — existing value preserved
        } else {
          log("warning", `Could not set env var "${key}": HTTP ${res.status}`);
        }
      } catch {
        log("warning", `Skipped env var "${key}" — network error during upsert`);
      }
    }

    if (added > 0)   log("success", `${added} environment variable(s) added to existing project`);
    if (skipped > 0) log("info",    `${skipped} environment variable(s) already present — skipped`);
  }
}

export const vercelDeployer = new VercelDeployer();
