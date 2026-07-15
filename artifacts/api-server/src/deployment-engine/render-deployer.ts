/**
 * Render Deployer
 *
 * Creates a Render web service linked to the GitHub repository.
 * Uses the Render REST API v1.
 *
 * Scope required: Owner API key (from Render dashboard → Account Settings → API Keys)
 */
import type { ProviderDeployResult, DeploymentLogLevel } from "./types";
import { retryFetch } from "./provider-retry";

interface RenderOwner {
  owner: { id: string; name: string; type: string };
}

interface RenderService {
  id: string;
  name: string;
  serviceDetails?: { url?: string };
  dashboardUrl?: string;
}

interface RenderCreateResponse {
  service: RenderService;
  deployId?: string;
}

export interface RenderDeployOptions {
  token: string;
  projectName: string;
  repoUrl: string;
  branch: string;
  /** Custom build command sourced from the deployment payload. Falls back to "npm install && npm run build". */
  buildCommand?: string | null;
  startCommand?: string | null;
  /** Environment variables to set on the Render service at creation time. */
  envVars?: Record<string, string>;
  /**
   * Render service type.
   * - "web_service" (default) — long-running Node.js / Python / Go process
   * - "static_site" — pre-built static assets served from Render CDN
   * Set by DeploymentTargetSelector from repository metadata.
   */
  serviceType?: "web_service" | "static_site";
  /**
   * Static site output directory (used when serviceType === "static_site").
   * Defaults to "dist".
   */
  outputDirectory?: string | null;
}

const BASE = "https://api.render.com/v1";
const TIMEOUT = 15_000;

function headers(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
    Accept: "application/json",
    "User-Agent": "Atlas-OS/1.0",
  };
}

export class RenderDeployer {
  async deploy(opts: RenderDeployOptions): Promise<ProviderDeployResult> {
    const logs: Array<{ level: DeploymentLogLevel; message: string }> = [];
    const log = (level: DeploymentLogLevel, msg: string) => logs.push({ level, message: msg });
    const warn = (msg: string) => log("warning", msg);
    /** retryFetch pre-bound to this deployer's provider label and log channel. */
    const rf = (url: string, init: Omit<RequestInit, "signal">) =>
      retryFetch(url, init, { provider: "Render", warn, timeoutMs: TIMEOUT });

    try {
      // 1. Validate token — get owner ID
      log("info", "Verifying Render API key...");
      const ownersRes = await rf(`${BASE}/owners?limit=1`, {
        headers: headers(opts.token),
      });
      if (!ownersRes.ok) {
        const msg = ownersRes.status === 401
          ? "Render API key is invalid — check your credential in the Vault"
          : `Render API returned HTTP ${ownersRes.status}`;
        log("error", msg);
        return { success: false, message: msg, logs };
      }
      const ownersBody = (await ownersRes.json()) as RenderOwner[];
      const ownerId = ownersBody[0]?.owner?.id;
      const ownerName = ownersBody[0]?.owner?.name ?? "unknown";
      if (!ownerId) {
        const msg = "Could not determine Render owner ID — ensure the API key has the correct scope";
        log("error", msg);
        return { success: false, message: msg, logs };
      }
      log("success", `Authenticated as ${ownerName}`);

      // 2. Create web service
      const safeName = opts.projectName
        .toLowerCase()
        .replace(/[^a-z0-9-]/g, "-")
        .replace(/-+/g, "-")
        .slice(0, 63);

      const isStaticSite = opts.serviceType === "static_site";
      log("info", `Creating Render ${isStaticSite ? "static site" : "web service"} "${safeName}"...`);

      const serviceBody: Record<string, unknown> = {
        type: isStaticSite ? "static_site" : "web_service",
        name: safeName,
        ownerId,
        repo: opts.repoUrl,
        branch: opts.branch,
        autoDeploy: "yes",
        serviceDetails: isStaticSite
          ? {
              buildCommand: opts.buildCommand ?? "npm run build",
              outputDir:    opts.outputDirectory ?? "dist",
              pullRequestPreviewsEnabled: "yes",
            }
          : {
              env:          "node",
              region:       "oregon",
              plan:         "free",
              buildCommand: opts.buildCommand ?? "npm install && npm run build",
              startCommand: opts.startCommand ?? "npm start",
            },
      };
      if (opts.envVars && Object.keys(opts.envVars).length > 0) {
        serviceBody["envVars"] = Object.entries(opts.envVars).map(([key, value]) => ({ key, value }));
        log("info", `Injecting ${Object.keys(opts.envVars).length} environment variable(s) into Render service`);
      }

      const createRes = await rf(`${BASE}/services`, {
        method: "POST",
        headers: headers(opts.token),
        body: JSON.stringify(serviceBody),
      });

      if (!createRes.ok) {
        let detail = "";
        try { detail = JSON.stringify(await createRes.json()); } catch { /* ignore */ }
        const msg = `Failed to create Render service: HTTP ${createRes.status} ${detail}`;
        log("error", msg);
        return { success: false, message: msg, logs };
      }

      const created = (await createRes.json()) as RenderCreateResponse;
      const service = created.service;
      log("success", `Render service created (id: ${service.id})`);

      const serviceUrl =
        service.serviceDetails?.url ??
        `https://${safeName}.onrender.com`;

      log("info", `Service URL: ${serviceUrl}`);
      log("info", `Auto-deploy enabled — Render will build on every push to "${opts.branch}"`);

      return {
        success: true,
        url: serviceUrl,
        message: `Render service "${safeName}" created — ${serviceUrl}`,
        logs,
      };
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.name === "TimeoutError"
          ? "Render API timed out — check your network or try again"
          : `Render deployment failed: ${err instanceof Error ? err.message : String(err)}`;
      logs.push({ level: "error", message: msg });
      return { success: false, message: msg, logs };
    }
  }
}

export const renderDeployer = new RenderDeployer();
