/**
 * Vercel Deployer
 *
 * Creates a Vercel project linked to the connected GitHub repository
 * and triggers an initial deployment. Uses the Vercel REST API v9/v13.
 *
 * Scope required on PAT: project (read/write)
 */
import type { ProviderDeployResult, DeploymentLogLevel } from "./types";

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

export interface VercelDeployOptions {
  token: string;
  projectName: string;
  repoOwner: string;
  repoName: string;
  branch: string;
  framework?: string | null;
  /** Custom build command sourced from the deployment payload (e.g. "npm run build"). */
  buildCommand?: string | null;
  /** Custom output directory sourced from the deployment payload (e.g. "dist", ".next"). */
  outputDirectory?: string | null;
  /** Environment variables to set on the Vercel project at creation time. */
  envVars?: Record<string, string>;
}

const BASE = "https://api.vercel.com";
const TIMEOUT = 15_000;

function headers(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
    "User-Agent": "Atlas-OS/1.0",
  };
}

export class VercelDeployer {
  async deploy(opts: VercelDeployOptions): Promise<ProviderDeployResult> {
    const logs: Array<{ level: DeploymentLogLevel; message: string }> = [];
    const log = (level: DeploymentLogLevel, msg: string) => logs.push({ level, message: msg });

    try {
      // 1. Validate token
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
      const user = (await authRes.json()) as { user?: { username?: string; name?: string } };
      log("success", `Authenticated as ${user.user?.username ?? user.user?.name ?? "unknown user"}`);

      // 2. Create or find project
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
      if (opts.framework) projectBody["framework"] = opts.framework;
      if (opts.buildCommand) projectBody["buildCommand"] = opts.buildCommand;
      if (opts.outputDirectory) projectBody["outputDirectory"] = opts.outputDirectory;
      if (opts.envVars && Object.keys(opts.envVars).length > 0) {
        projectBody["environmentVariables"] = Object.entries(opts.envVars).map(([key, value]) => ({
          key,
          value,
          target: ["production", "preview", "development"],
          type: "plain",
        }));
        log("info", `Injecting ${Object.keys(opts.envVars).length} environment variable(s) into Vercel project`);
      }

      const createRes = await fetch(`${BASE}/v9/projects`, {
        method: "POST",
        headers: headers(opts.token),
        body: JSON.stringify(projectBody),
        signal: AbortSignal.timeout(TIMEOUT),
      });

      let project: VercelProject;

      if (createRes.status === 409) {
        // Project already exists — fetch it
        log("info", `Project "${safeName}" already exists, fetching details...`);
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
        log("info", "Retrieved existing Vercel project");
      } else if (!createRes.ok) {
        let detail = "";
        try { detail = JSON.stringify(await createRes.json()); } catch { /* ignore */ }
        const msg = `Failed to create Vercel project: HTTP ${createRes.status} ${detail}`;
        log("error", msg);
        return { success: false, message: msg, logs };
      } else {
        project = (await createRes.json()) as VercelProject;
        log("success", `Vercel project created (id: ${project.id})`);
      }

      // 3. Trigger a deployment for the linked branch
      log("info", `Triggering deployment from branch "${opts.branch}"...`);
      const deployBody = {
        name: safeName,
        gitSource: {
          type: "github",
          repoId: `${opts.repoOwner}/${opts.repoName}`,
          ref: opts.branch,
        },
        target: "production",
      };

      const deployRes = await fetch(`${BASE}/v13/deployments`, {
        method: "POST",
        headers: headers(opts.token),
        body: JSON.stringify(deployBody),
        signal: AbortSignal.timeout(TIMEOUT),
      });

      let deploymentUrl = `https://${safeName}.vercel.app`;

      if (deployRes.ok) {
        const deployment = (await deployRes.json()) as VercelDeployment;
        if (deployment.url) deploymentUrl = `https://${deployment.url}`;
        log("success", `Deployment queued — Vercel will build from ${opts.repoOwner}/${opts.repoName}@${opts.branch}`);
        log("info", `Deployment URL: ${deploymentUrl}`);
      } else {
        // Deployment trigger failed (often due to missing git install permissions)
        // The project exists; record expected URL anyway
        const errBody = await deployRes.text();
        log("warning", `Deployment trigger returned HTTP ${deployRes.status}: ${errBody.slice(0, 200)}`);
        log("warning", "The Vercel project was created but auto-deploy may need a GitHub app installation");
        log("info", `Expected production URL: ${deploymentUrl}`);
      }

      return {
        success: true,
        url: deploymentUrl,
        message: `Vercel project "${safeName}" ready — ${deploymentUrl}`,
        logs,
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
}

export const vercelDeployer = new VercelDeployer();
