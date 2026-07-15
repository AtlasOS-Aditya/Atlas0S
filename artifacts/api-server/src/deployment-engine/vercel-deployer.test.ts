/**
 * Unit tests for VercelDeployer
 *
 * All Vercel API calls are intercepted with a global fetch mock.
 * Tests verify the correct API call sequence, response handling,
 * and returned ProviderDeployResult shape for each scenario.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { VercelDeployer } from "./vercel-deployer";
import type { VercelDeployOptions } from "./vercel-deployer";

// ─── Mock helpers ─────────────────────────────────────────────────────────────

/** Build a minimal mock Response that satisfies the deployer's usage pattern. */
function mockResponse(status: number, body: unknown): Response {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  return {
    ok:     status >= 200 && status < 300,
    status,
    json:   () => Promise.resolve(typeof body === "string" ? {} : body),
    text:   () => Promise.resolve(text),
  } as unknown as Response;
}

const AUTH_OK    = mockResponse(200, { user: { username: "atlas-test" } });
const AUTH_401   = mockResponse(401, { error: { code: "forbidden" } });
const PROJECT_OK = mockResponse(200, { id: "prj_abc123", name: "test-project", alias: [] });
const PROJECT_409 = mockResponse(409, { error: { code: "project_already_exists" } });
const PROJECT_GET = mockResponse(200, { id: "prj_existing456", name: "test-project", alias: [] });
const PROJECT_422 = mockResponse(422, { error: { code: "invalid_body", message: "Invalid framework" } });
const DEPLOY_OK  = mockResponse(200, { id: "dpl_xyz789", url: "test-project-abc.vercel.app", readyState: "QUEUED" });
const DEPLOY_422 = mockResponse(422, "GitHub App not installed on this repository");
const ENV_OK     = mockResponse(200, { id: "env_111" });

// ─── Test fixture ─────────────────────────────────────────────────────────────

const BASE_OPTS: VercelDeployOptions = {
  token:       "vercel-test-token",
  projectName: "Test Project",
  repoOwner:   "test-org",
  repoName:    "test-repo",
  branch:      "main",
};

// ─── Tests ────────────────────────────────────────────────────────────────────

describe("VercelDeployer.deploy()", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });

  // ── 1. First deployment (project creation) ─────────────────────────────────

  it("first deployment — creates project and triggers build, returns rich metadata", async () => {
    fetchMock
      .mockResolvedValueOnce(AUTH_OK)       // GET /v2/user
      .mockResolvedValueOnce(PROJECT_OK)    // POST /v9/projects (creates)
      .mockResolvedValueOnce(DEPLOY_OK);    // POST /v13/deployments

    const deployer = new VercelDeployer();
    const result = await deployer.deploy(BASE_OPTS);

    expect(result.success).toBe(true);
    expect(result.url).toContain("vercel.app");

    // Rich metadata is populated
    expect(result.deploymentMeta?.projectId).toBe("prj_abc123");
    expect(result.deploymentMeta?.deploymentId).toBe("dpl_xyz789");
    expect(result.deploymentMeta?.deploymentUrl).toBe("https://test-project-abc.vercel.app");
    expect(result.deploymentMeta?.deploymentStatus).toBe("QUEUED");

    // Three API calls total (auth + create + deploy trigger)
    expect(fetchMock).toHaveBeenCalledTimes(3);

    // Deployment trigger must NOT include repoId (numeric GitHub ID unavailable)
    const triggerCall = fetchMock.mock.calls[2];
    const triggerBody = JSON.parse(triggerCall[1].body as string);
    expect(triggerBody.gitSource).not.toHaveProperty("repoId");
    expect(triggerBody.gitSource.ref).toBe("main");
    expect(triggerBody.target).toBe("production");

    // Success log present
    const successLog = result.logs.find((l) => l.level === "success" && l.message.includes("dpl_xyz789"));
    expect(successLog).toBeDefined();
  });

  it("first deployment — framework slug is forwarded to project creation body", async () => {
    fetchMock
      .mockResolvedValueOnce(AUTH_OK)
      .mockResolvedValueOnce(PROJECT_OK)
      .mockResolvedValueOnce(DEPLOY_OK);

    const deployer = new VercelDeployer();
    await deployer.deploy({ ...BASE_OPTS, framework: "nextjs", buildCommand: "npm run build", outputDirectory: ".next" });

    const createCall = fetchMock.mock.calls[1];
    const createBody = JSON.parse(createCall[1].body as string);
    expect(createBody.framework).toBe("nextjs");
    expect(createBody.buildCommand).toBe("npm run build");
    expect(createBody.outputDirectory).toBe(".next");
  });

  it("first deployment — env vars are embedded in project creation body", async () => {
    fetchMock
      .mockResolvedValueOnce(AUTH_OK)
      .mockResolvedValueOnce(PROJECT_OK)
      .mockResolvedValueOnce(DEPLOY_OK);

    const deployer = new VercelDeployer();
    await deployer.deploy({ ...BASE_OPTS, envVars: { API_URL: "https://api.example.com", NODE_ENV: "production" } });

    const createCall = fetchMock.mock.calls[1];
    const createBody = JSON.parse(createCall[1].body as string);
    expect(createBody.environmentVariables).toHaveLength(2);
    expect(createBody.environmentVariables[0].target).toContain("production");
    expect(createBody.environmentVariables[0].type).toBe("plain");
  });

  // ── 2. Existing project deployment ─────────────────────────────────────────

  it("existing project — fetches project, upserts env vars, triggers deployment", async () => {
    fetchMock
      .mockResolvedValueOnce(AUTH_OK)        // GET /v2/user
      .mockResolvedValueOnce(PROJECT_409)    // POST /v9/projects → 409
      .mockResolvedValueOnce(PROJECT_GET)    // GET /v9/projects/test-project
      .mockResolvedValueOnce(ENV_OK)         // POST /v9/projects/prj_existing456/env (var 1)
      .mockResolvedValueOnce(ENV_OK)         // POST /v9/projects/prj_existing456/env (var 2)
      .mockResolvedValueOnce(DEPLOY_OK);     // POST /v13/deployments

    const deployer = new VercelDeployer();
    const result = await deployer.deploy({ ...BASE_OPTS, envVars: { DB_URL: "postgres://...", REDIS_URL: "redis://..." } });

    expect(result.success).toBe(true);
    expect(result.deploymentMeta?.projectId).toBe("prj_existing456");
    expect(result.deploymentMeta?.deploymentId).toBe("dpl_xyz789");
    expect(result.deploymentMeta?.deploymentStatus).toBe("QUEUED");

    // 6 total calls: auth + create (409) + get + 2 env upserts + deploy
    expect(fetchMock).toHaveBeenCalledTimes(6);

    // Env upsert calls use project ID, not name
    const envCall = fetchMock.mock.calls[3];
    expect(envCall[0]).toContain("prj_existing456/env");
    const envBody = JSON.parse(envCall[1].body as string);
    expect(envBody.key).toBe("DB_URL");
    expect(envBody.type).toBe("plain");

    // Log shows retrieved existing project
    const infoLog = result.logs.find((l) => l.message.includes("prj_existing456"));
    expect(infoLog).toBeDefined();
  });

  it("existing project — no env vars means no env upsert calls (4 calls total)", async () => {
    fetchMock
      .mockResolvedValueOnce(AUTH_OK)
      .mockResolvedValueOnce(PROJECT_409)
      .mockResolvedValueOnce(PROJECT_GET)
      .mockResolvedValueOnce(DEPLOY_OK);

    const deployer = new VercelDeployer();
    const result = await deployer.deploy(BASE_OPTS); // no envVars

    expect(result.success).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(4); // auth + create + get + deploy
  });

  it("existing project — env var already set (409) is treated as non-error", async () => {
    const ENV_409 = mockResponse(409, { error: "already_exists" });
    fetchMock
      .mockResolvedValueOnce(AUTH_OK)
      .mockResolvedValueOnce(PROJECT_409)
      .mockResolvedValueOnce(PROJECT_GET)
      .mockResolvedValueOnce(ENV_409)    // var already exists — should not fail
      .mockResolvedValueOnce(DEPLOY_OK);

    const deployer = new VercelDeployer();
    const result = await deployer.deploy({ ...BASE_OPTS, envVars: { EXISTING_VAR: "value" } });

    expect(result.success).toBe(true);
    // No error log for the skipped env var
    const errorLog = result.logs.find((l) => l.level === "error");
    expect(errorLog).toBeUndefined();
    // "skipped" info log appears
    const skipLog = result.logs.find((l) => l.message.includes("skipped"));
    expect(skipLog).toBeDefined();
  });

  // ── 3. Project creation failure ─────────────────────────────────────────────

  it("project creation failure — returns success:false with descriptive message", async () => {
    fetchMock
      .mockResolvedValueOnce(AUTH_OK)
      .mockResolvedValueOnce(PROJECT_422);  // POST /v9/projects → 422

    const deployer = new VercelDeployer();
    const result = await deployer.deploy(BASE_OPTS);

    expect(result.success).toBe(false);
    expect(result.message).toContain("Failed to create Vercel project");
    expect(result.message).toContain("422");
    expect(result.deploymentMeta).toBeUndefined();

    // Only 2 API calls: auth + failed create
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const errorLog = result.logs.find((l) => l.level === "error");
    expect(errorLog).toBeDefined();
  });

  // ── 4. Deployment trigger failure ──────────────────────────────────────────

  it("deployment trigger failure — project created, trigger fails gracefully, returns success:true", async () => {
    fetchMock
      .mockResolvedValueOnce(AUTH_OK)
      .mockResolvedValueOnce(PROJECT_OK)
      .mockResolvedValueOnce(DEPLOY_422);   // POST /v13/deployments → 422

    const deployer = new VercelDeployer();
    const result = await deployer.deploy(BASE_OPTS);

    // Deployment still succeeds at the project level
    expect(result.success).toBe(true);
    expect(result.deploymentMeta?.projectId).toBe("prj_abc123");
    expect(result.deploymentMeta?.deploymentId).toBeUndefined();
    expect(result.deploymentMeta?.deploymentStatus).toBe("trigger_failed");

    // Warning logged — no error
    const warnLog = result.logs.find((l) => l.level === "warning" && l.message.includes("trigger"));
    expect(warnLog).toBeDefined();
    const errLog = result.logs.find((l) => l.level === "error");
    expect(errLog).toBeUndefined();

    // Fallback URL is still returned
    expect(result.url).toContain("vercel.app");
  });

  // ── 5. Missing / invalid credentials ───────────────────────────────────────

  it("invalid token — returns success:false, no project creation attempted", async () => {
    fetchMock.mockResolvedValueOnce(AUTH_401);

    const deployer = new VercelDeployer();
    const result = await deployer.deploy(BASE_OPTS);

    expect(result.success).toBe(false);
    expect(result.message).toContain("invalid or expired");
    expect(result.deploymentMeta).toBeUndefined();

    // Only 1 API call — no further calls after auth failure
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const errorLog = result.logs.find((l) => l.level === "error");
    expect(errorLog?.message).toContain("invalid or expired");
  });

  it("network timeout — returns success:false with timeout message", async () => {
    const timeoutErr = Object.assign(new Error("The operation was aborted"), { name: "TimeoutError" });
    fetchMock.mockRejectedValueOnce(timeoutErr);

    const deployer = new VercelDeployer();
    const result = await deployer.deploy(BASE_OPTS);

    expect(result.success).toBe(false);
    expect(result.message).toContain("timed out");
  });
});
