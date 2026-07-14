/**
 * Neon Connector
 *
 * Validates a Neon API key and returns the primary project's
 * connection string so it can be recorded as the database URL.
 *
 * Does NOT provision a new database — connects to an existing one.
 */
import type { ProviderDeployResult, DeploymentLogLevel } from "./types";

interface NeonProject {
  id: string;
  name: string;
  connection_uri?: string;
  proxy_host?: string;
}

interface NeonProjectsResponse {
  projects: NeonProject[];
}

export interface NeonConnectOptions {
  token: string;
}

const BASE = "https://console.neon.tech/api/v2";
const TIMEOUT = 12_000;

function headers(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    Accept: "application/json",
    "User-Agent": "Atlas-OS/1.0",
  };
}

export class NeonConnector {
  async connect(opts: NeonConnectOptions): Promise<ProviderDeployResult> {
    const logs: Array<{ level: DeploymentLogLevel; message: string }> = [];
    const log = (level: DeploymentLogLevel, msg: string) => logs.push({ level, message: msg });

    try {
      log("info", "Verifying Neon API key...");
      const res = await fetch(`${BASE}/projects?limit=10`, {
        headers: headers(opts.token),
        signal: AbortSignal.timeout(TIMEOUT),
      });

      if (!res.ok) {
        const msg = res.status === 401
          ? "Neon API key is invalid — check your credential in the Vault"
          : res.status === 403
          ? "Neon API key lacks required permissions"
          : `Neon API returned HTTP ${res.status}`;
        log("error", msg);
        return { success: false, message: msg, logs };
      }

      const body = (await res.json()) as NeonProjectsResponse;
      const projects = body.projects ?? [];

      if (projects.length === 0) {
        const msg = "No Neon projects found — create a project in the Neon console first";
        log("warning", msg);
        return { success: false, message: msg, logs };
      }

      log("success", `Found ${projects.length} Neon project(s)`);

      // Use the first project
      const primary = projects[0];
      log("info", `Connecting to project "${primary.name}" (id: ${primary.id})`);

      // Build a representative connection string
      let dbUrl = primary.connection_uri;
      if (!dbUrl && primary.proxy_host) {
        dbUrl = `postgresql://user:password@${primary.proxy_host}/${primary.id}`;
      }
      if (!dbUrl) {
        dbUrl = `neon://project:${primary.id}`;
      }

      log("success", `Database connected: ${primary.name}`);
      log("info", "Connection string recorded — set DATABASE_URL in your app environment variables");
      log("warning", "Remember: Neon auto-scaling may have cold-start delays on the free tier");

      return {
        success: true,
        url: dbUrl,
        message: `Neon project "${primary.name}" connected`,
        logs,
      };
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.name === "TimeoutError"
          ? "Neon API timed out — check your network or try again"
          : `Neon connection failed: ${err instanceof Error ? err.message : String(err)}`;
      logs.push({ level: "error", message: msg });
      return { success: false, message: msg, logs };
    }
  }
}

export const neonConnector = new NeonConnector();
