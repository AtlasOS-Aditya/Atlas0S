/**
 * Neon Connector
 *
 * Provisions or reconnects to a Neon PostgreSQL project and returns a REAL
 * connection URI obtained from the Neon API. No synthetic or placeholder URIs.
 *
 * Flow:
 *   1. GET  /v2/projects          — list existing projects, search by normalized name
 *   2a. Match found  → GET  /v2/projects/{id}/connection_uri  → real URI
 *   2b. No match     → POST /v2/projects                      → extract URI from creation body
 *                       If creation body has no URI            → GET /v2/projects/{id}/connection_uri
 *   3. If a real URI still cannot be obtained → return success:false with an actionable error
 *
 * LB-003 changes from original implementation:
 *   - Added `projectName` option: used to name/match the Neon project
 *   - Implements list-or-create instead of blindly picking projects[0]
 *   - Fetches real connection_uri via dedicated endpoint (list endpoint omits it)
 *   - Removed ALL synthetic URI fallbacks (neon://... and placeholder user:password@...)
 *   - Returns success:false with actionable message when URI cannot be obtained
 */
import type { ProviderDeployResult, DeploymentLogLevel } from "./types";
import { retryFetch } from "./provider-retry";

// ─── Neon API response shapes ─────────────────────────────────────────────────

interface NeonProject {
  id: string;
  name: string;
  proxy_host?: string;
}

interface NeonProjectsListResponse {
  projects: NeonProject[];
}

interface NeonConnectionUriItem {
  connection_uri: string;
}

interface NeonCreateProjectResponse {
  project: NeonProject;
  /** Included in POST /v2/projects response; absent from GET /v2/projects list. */
  connection_uris?: NeonConnectionUriItem[];
}

interface NeonConnectionUriResponse {
  /** The real connection URI — field name from GET /v2/projects/{id}/connection_uri */
  uri?: string;
}

// ─── Options ─────────────────────────────────────────────────────────────────

export interface NeonConnectOptions {
  token: string;
  /**
   * Atlas project name used to find or create the matching Neon project.
   * Normalized to "atlas-{lowercase-with-hyphens}" and capped at 63 characters.
   * Omitting this field uses the default name "atlas-database".
   */
  projectName?: string;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const BASE             = "https://console.neon.tech/api/v2";
const TIMEOUT          = 12_000;  // ms — for list and connection_uri calls
const PROVISION_TIMEOUT = 30_000; // ms — project creation can take ~10-15s

/** Default database and role Neon creates for every new project. */
const DEFAULT_DATABASE = "neondb";
const DEFAULT_ROLE     = "neondb_owner";

function headers(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
    Accept: "application/json",
    "User-Agent": "Atlas-OS/1.0",
  };
}

/**
 * Normalize a project name to "atlas-{lowercase-with-hyphens}" form.
 * Mirrors the naming convention used by the Vercel and Render deployers.
 *
 * Does NOT double-prefix: if the base already starts with "atlas-" the prefix
 * is not added again (e.g. "atlas-project" → "atlas-project", not "atlas-atlas-project").
 */
export function normalizeName(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const prefixed = base.startsWith("atlas-") ? base : `atlas-${base}`;
  return prefixed.slice(0, 63);
}

// ─── Org-key helper ───────────────────────────────────────────────────────────

interface NeonOrg { id: string; name: string }
interface NeonOrgsResponse { organizations: NeonOrg[] }

/**
 * Neon organization API keys require `org_id=<id>` on every project request.
 *
 * Resolution order:
 *   1. `|org:<id>` suffix embedded in the token string by the user
 *      (format: `<api_key>|org:<org_id>`)
 *   2. GET /v2/organizations — tries multiple response field names
 *   3. GET /v2/users/me — some account types return org membership here
 *
 * Returns the org_id string if resolved, or null if none found.
 */
async function resolveOrgId(
  rawToken: string,
  warn: (msg: string) => void,
): Promise<{ orgId: string; cleanToken: string } | null> {
  // ── 1. Embedded suffix ────────────────────────────────────────────────────
  const suffixMatch = rawToken.match(/\|org:(org-[a-zA-Z0-9_-]+)$/);
  if (suffixMatch) {
    const orgId = suffixMatch[1];
    const cleanToken = rawToken.replace(/\|org:[a-zA-Z0-9_-]+$/, "");
    return { orgId, cleanToken };
  }

  // ── 2. GET /v2/organizations ──────────────────────────────────────────────
  try {
    const res = await retryFetch(
      `${BASE}/organizations?limit=10`,
      { headers: headers(rawToken) },
      { provider: "Neon", warn, timeoutMs: TIMEOUT },
    );
    if (res.ok) {
      const body = (await res.json()) as Record<string, unknown>;
      // Neon may use different field names depending on API version
      const orgs =
        (body.organizations as NeonOrg[] | undefined) ??
        (body.items       as NeonOrg[] | undefined) ??
        (body.data        as NeonOrg[] | undefined) ??
        (body.orgs        as NeonOrg[] | undefined) ??
        [];
      const orgId = Array.isArray(orgs) ? orgs[0]?.id : undefined;
      if (orgId) return { orgId, cleanToken: rawToken };
    }
  } catch { /* fall through */ }

  // ── 3. GET /v2/users/me ───────────────────────────────────────────────────
  try {
    const res = await retryFetch(
      `${BASE}/users/me`,
      { headers: headers(rawToken) },
      { provider: "Neon", warn, timeoutMs: TIMEOUT },
    );
    if (res.ok) {
      const body = (await res.json()) as Record<string, unknown>;
      const orgs =
        (body.orgs         as NeonOrg[] | undefined) ??
        (body.organizations as NeonOrg[] | undefined) ??
        [];
      const orgId = Array.isArray(orgs) ? orgs[0]?.id : undefined;
      if (orgId) return { orgId, cleanToken: rawToken };
    }
  } catch { /* fall through */ }

  return null;
}

// ─── Connector ────────────────────────────────────────────────────────────────

export class NeonConnector {
  async connect(opts: NeonConnectOptions): Promise<ProviderDeployResult> {
    const logs: Array<{ level: DeploymentLogLevel; message: string }> = [];
    const log = (level: DeploymentLogLevel, msg: string) => logs.push({ level, message: msg });
    const warn = (msg: string) => log("warning", msg);
    /** retryFetch pre-bound to this connector's provider label and log channel. */
    const rf = (url: string, init: Omit<RequestInit, "signal">, ms = TIMEOUT) =>
      retryFetch(url, init, { provider: "Neon", warn, timeoutMs: ms });

    try {
      const safeName = normalizeName(opts.projectName ?? "database");

      // ── 1. Pre-process token — strip embedded |org:<id> suffix upfront ───────
      // Organization keys are stored as "<api_key>|org:<org_id>".
      // We must separate them BEFORE the first HTTP call so the Authorization
      // header only ever contains the bare API key.
      let activeToken = opts.token;
      let orgId: string | undefined;
      const orgSuffix = opts.token.match(/^(.+?)\|org:(org-[a-zA-Z0-9_-]+)$/);
      if (orgSuffix) {
        activeToken = orgSuffix[1];
        orgId = orgSuffix[2];
        log("info", `Organization API key — using org ${orgId}`);
      }

      // ── 2. List existing projects ────────────────────────────────────────────
      log("info", `Looking up Neon projects for "${safeName}"...`);

      let listUrl = orgId
        ? `${BASE}/projects?limit=100&org_id=${orgId}`
        : `${BASE}/projects?limit=100`;
      let listRes = await rf(listUrl, { headers: headers(activeToken) });

      // If org_id was not embedded and the key requires one, try to auto-discover it.
      if (!orgId && listRes.status === 400) {
        let bodyText = "";
        try { bodyText = await listRes.text(); } catch { /* ignore */ }
        if (bodyText.includes("org_id is required")) {
          log("info", "Organization API key detected — resolving org_id...");
          const resolved = await resolveOrgId(activeToken, warn);
          if (resolved) {
            activeToken = resolved.cleanToken;
            orgId = resolved.orgId;
            log("info", `Using organization ${orgId}`);
            listUrl = `${BASE}/projects?limit=100&org_id=${orgId}`;
            listRes = await rf(listUrl, { headers: headers(activeToken) });
          } else {
            const msg =
              "Neon organization key detected but org_id could not be resolved automatically. " +
              "Append |org:<your-org-id> to your Neon API key in the Vault " +
              "(e.g. neon_key_xxx|org:org-abc123). Find your org_id at console.neon.tech → Organization Settings.";
            log("error", msg);
            return { success: false, message: msg, logs };
          }
        }
      }

      if (!listRes.ok) {
        const msg =
          listRes.status === 401 ? "Neon API key is invalid or expired — check your credential in the Vault" :
          listRes.status === 403 ? "Neon API key lacks required permissions — use a personal or organization-scoped key" :
          `Neon API returned HTTP ${listRes.status}`;
        log("error", msg);
        return { success: false, message: msg, logs };
      }

      const listBody = (await listRes.json()) as NeonProjectsListResponse;
      const projects = listBody.projects ?? [];

      // ── 2. Search for existing project by name ──────────────────────────────
      // We control the naming convention (atlas-{normalized}), so exact string
      // comparison is correct. Using normalizeName(p.name) would double-prefix
      // already-stored names ("atlas-myapp" → "atlas-atlas-myapp") causing misses.
      const existing = projects.find((p) => p.name === safeName);

      let projectId: string;
      let connectionUri: string | undefined;

      if (existing) {
        // ── 2a. Project already exists ────────────────────────────────────────
        log("info", `Found existing Neon project "${existing.name}" (id: ${existing.id})`);
        projectId = existing.id;

        // The list endpoint does not return connection_uri; use the dedicated endpoint.
        connectionUri = await this.fetchConnectionUri(activeToken, projectId, log);
      } else {
        // ── 2b. No matching project — provision a new one ─────────────────────
        log("info", `No matching Neon project found — provisioning "${safeName}"...`);

        const createRes = await rf(`${BASE}/projects`, {
          method: "POST",
          headers: headers(activeToken),
          body: JSON.stringify({
            project: {
              name: safeName,
              pg_version: 16,
              // org_id is required in the body for organization API keys
              ...(orgId ? { org_id: orgId } : {}),
            },
          }),
        }, PROVISION_TIMEOUT);

        if (!createRes.ok) {
          let detail = "";
          try { detail = ` — ${JSON.stringify(await createRes.json())}`; } catch { /* ignore */ }
          const msg =
            createRes.status === 402
              ? "Neon free tier project limit reached — upgrade your Neon account or connect an existing project manually (HTTP 402)"
              : `Failed to provision Neon project: HTTP ${createRes.status}${detail}`;
          log("error", msg);
          return { success: false, message: msg, logs };
        }

        const createBody = (await createRes.json()) as NeonCreateProjectResponse;
        projectId = createBody.project.id;
        log("success", `Neon project "${safeName}" provisioned (id: ${projectId})`);

        // The POST /v2/projects response includes connection_uris — most reliable source.
        connectionUri = createBody.connection_uris?.[0]?.connection_uri;

        if (!connectionUri) {
          // Edge case: creation body omitted connection_uris — fall back to dedicated endpoint.
          log("info", "Fetching connection URI from project endpoint...");
          connectionUri = await this.fetchConnectionUri(activeToken, projectId, log);
        }
      }

      // ── 3. Require a real URI — no synthetic fallbacks ───────────────────────
      if (!connectionUri) {
        const msg =
          "Neon project is ready but a connection URI could not be obtained. " +
          "Visit the Neon console to copy the connection string and set DATABASE_URL in your app.";
        log("error", msg);
        return { success: false, message: msg, logs };
      }

      log("success", `Connection URI obtained for project "${safeName}"`);
      log("info", "Set DATABASE_URL in your app environment to the connection string");
      log("warning", "Neon auto-scaling may have cold-start delays on the free tier");

      return {
        success: true,
        url: connectionUri,
        message: `Neon project "${safeName}" connected`,
        logs,
      };
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.name === "TimeoutError"
          ? "Neon API timed out — provisioning may still be in progress; check the Neon console"
          : `Neon connection failed: ${err instanceof Error ? err.message : String(err)}`;
      logs.push({ level: "error", message: msg });
      return { success: false, message: msg, logs };
    }
  }

  // ── Private helpers ─────────────────────────────────────────────────────────

  /**
   * Fetch a real PostgreSQL connection URI via the Neon dedicated endpoint.
   *
   * Uses Neon's default role (neondb_owner) and database (neondb), which are
   * created automatically for every Neon project provisioned by Atlas or the console.
   *
   * Returns undefined — not throws — on failure so the caller can handle it
   * as a success:false result rather than an exception.
   */
  private async fetchConnectionUri(
    token: string,
    projectId: string,
    log: (level: DeploymentLogLevel, msg: string) => void,
  ): Promise<string | undefined> {
    const warn = (msg: string) => log("warning", msg);
    const rf = (url: string, init: Omit<RequestInit, "signal">) =>
      retryFetch(url, init, { provider: "Neon", warn, timeoutMs: TIMEOUT });
    try {
      const params = new URLSearchParams({
        role_name:     DEFAULT_ROLE,
        database_name: DEFAULT_DATABASE,
      });
      const res = await rf(`${BASE}/projects/${projectId}/connection_uri?${params}`, {
        headers: headers(token),
      });
      if (!res.ok) {
        log("warning", `Connection URI endpoint returned HTTP ${res.status} — project may still be initializing`);
        return undefined;
      }
      const body = (await res.json()) as NeonConnectionUriResponse;
      return body.uri ?? undefined;
    } catch {
      log("warning", "Could not reach connection URI endpoint — project may still be initializing");
      return undefined;
    }
  }
}

export const neonConnector = new NeonConnector();
