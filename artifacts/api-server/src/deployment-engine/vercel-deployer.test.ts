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
const ENV_OK            = mockResponse(200, { id: "env_111" });
// LB-004 — env list / PATCH fixtures
const ENV_LIST_EMPTY    = mockResponse(200, { envs: [] });
const ENV_LIST_DB_ONLY  = mockResponse(200, {
  envs: [{ id: "env_abc", key: "DB_URL", type: "plain", target: ["production"] }],
});
const PATCH_ENV_OK      = mockResponse(200, { id: "env_abc", key: "DB_URL" });
const PATCH_SETTINGS_OK = mockResponse(200, { id: "prj_existing456", name: "test-project" });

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
      .mockResolvedValueOnce(AUTH_OK)           // GET /v2/user
      .mockResolvedValueOnce(PROJECT_409)       // POST /v9/projects → 409
      .mockResolvedValueOnce(PROJECT_GET)       // GET /v9/projects/test-project
      .mockResolvedValueOnce(ENV_LIST_EMPTY)    // GET /v9/projects/prj_existing456/env (list)
      .mockResolvedValueOnce(ENV_OK)            // POST /v9/projects/prj_existing456/env (DB_URL — new)
      .mockResolvedValueOnce(ENV_OK)            // POST /v9/projects/prj_existing456/env (REDIS_URL — new)
      .mockResolvedValueOnce(DEPLOY_OK);        // POST /v13/deployments

    const deployer = new VercelDeployer();
    const result = await deployer.deploy({ ...BASE_OPTS, envVars: { DB_URL: "postgres://...", REDIS_URL: "redis://..." } });

    expect(result.success).toBe(true);
    expect(result.deploymentMeta?.projectId).toBe("prj_existing456");
    expect(result.deploymentMeta?.deploymentId).toBe("dpl_xyz789");
    expect(result.deploymentMeta?.deploymentStatus).toBe("QUEUED");

    // 7 total: auth + create (409) + get project + GET env list + 2 env POSTs + deploy
    expect(fetchMock).toHaveBeenCalledTimes(7);

    // calls[3] = GET env list (no body); calls[4] = POST first env var
    const getEnvListCall = fetchMock.mock.calls[3];
    expect(getEnvListCall[0]).toContain("prj_existing456/env");
    // GET request — no method override means it defaults to GET
    expect(getEnvListCall[1]?.method).toBeUndefined();

    const postEnvCall = fetchMock.mock.calls[4];
    expect(postEnvCall[0]).toContain("prj_existing456/env");
    const envBody = JSON.parse(postEnvCall[1].body as string);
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

  it("existing project — env var added concurrently (POST 409 race) is treated as non-error", async () => {
    // Simulates: key was absent from the GET env list, but another process added it
    // between our GET and our POST → the POST returns 409. This must not be fatal.
    const ENV_POST_409 = mockResponse(409, { error: "already_exists" });
    fetchMock
      .mockResolvedValueOnce(AUTH_OK)
      .mockResolvedValueOnce(PROJECT_409)
      .mockResolvedValueOnce(PROJECT_GET)
      .mockResolvedValueOnce(ENV_LIST_EMPTY)  // GET env list → key not found
      .mockResolvedValueOnce(ENV_POST_409)    // POST → 409 race condition
      .mockResolvedValueOnce(DEPLOY_OK);

    const deployer = new VercelDeployer();
    const result = await deployer.deploy({ ...BASE_OPTS, envVars: { EXISTING_VAR: "value" } });

    expect(result.success).toBe(true);
    // No error log for the concurrent-set env var
    const errorLog = result.logs.find((l) => l.level === "error");
    expect(errorLog).toBeUndefined();
    // Concurrent-set info log appears
    const concurrentLog = result.logs.find((l) => l.message.includes("skipped"));
    expect(concurrentLog).toBeDefined();
  });

  // ── LB-004: Env var true-update and build settings reconciliation ─────────

  it("existing project — changed env var value is PATCHed, not skipped", async () => {
    // DB_URL already exists on Vercel with id "env_abc". The payload sends a new
    // value. Expect PATCH /v9/projects/prj_existing456/env/env_abc, not POST.
    fetchMock
      .mockResolvedValueOnce(AUTH_OK)
      .mockResolvedValueOnce(PROJECT_409)
      .mockResolvedValueOnce(PROJECT_GET)
      .mockResolvedValueOnce(ENV_LIST_DB_ONLY)  // GET /env → DB_URL found (id: env_abc)
      .mockResolvedValueOnce(PATCH_ENV_OK)       // PATCH /env/env_abc
      .mockResolvedValueOnce(DEPLOY_OK);

    const deployer = new VercelDeployer();
    const result = await deployer.deploy({ ...BASE_OPTS, envVars: { DB_URL: "postgres://new-host/db" } });

    expect(result.success).toBe(true);

    // 6 calls: auth + 409 + get project + GET env list + PATCH env + deploy
    expect(fetchMock).toHaveBeenCalledTimes(6);

    // calls[4] must be PATCH to .../env/env_abc — NOT a POST to .../env
    const patchEnvCall = fetchMock.mock.calls[4];
    expect(patchEnvCall[0]).toContain("prj_existing456/env/env_abc");
    expect(patchEnvCall[1].method).toBe("PATCH");
    const patchBody = JSON.parse(patchEnvCall[1].body as string);
    expect(patchBody.value).toBe("postgres://new-host/db");
    // PATCH body must NOT include key (Vercel PATCH only needs value)
    expect(patchBody).not.toHaveProperty("key");

    // "updated" success log present
    const updatedLog = result.logs.find((l) => l.message.includes("updated"));
    expect(updatedLog).toBeDefined();
  });

  it("existing project — mix of existing and new env vars: PATCH for existing, POST for new", async () => {
    // DB_URL already exists → PATCH. REDIS_URL is new → POST.
    fetchMock
      .mockResolvedValueOnce(AUTH_OK)
      .mockResolvedValueOnce(PROJECT_409)
      .mockResolvedValueOnce(PROJECT_GET)
      .mockResolvedValueOnce(ENV_LIST_DB_ONLY)  // GET /env → only DB_URL exists
      .mockResolvedValueOnce(PATCH_ENV_OK)       // PATCH DB_URL
      .mockResolvedValueOnce(ENV_OK)             // POST REDIS_URL (new)
      .mockResolvedValueOnce(DEPLOY_OK);

    const deployer = new VercelDeployer();
    const result = await deployer.deploy({
      ...BASE_OPTS,
      envVars: { DB_URL: "postgres://new-host/db", REDIS_URL: "redis://cache:6379" },
    });

    expect(result.success).toBe(true);

    // 7 calls: auth + 409 + get project + GET env list + PATCH + POST + deploy
    expect(fetchMock).toHaveBeenCalledTimes(7);

    // calls[4] = PATCH for existing DB_URL
    const patchCall = fetchMock.mock.calls[4];
    expect(patchCall[0]).toContain("/env/env_abc");
    expect(patchCall[1].method).toBe("PATCH");

    // calls[5] = POST for new REDIS_URL
    const postCall = fetchMock.mock.calls[5];
    expect(postCall[0]).toContain("prj_existing456/env");
    expect(postCall[0]).not.toContain("/env/");  // POST to collection, not to an item
    expect(postCall[1].method).toBe("POST");
    const postBody = JSON.parse(postCall[1].body as string);
    expect(postBody.key).toBe("REDIS_URL");

    // Both "added" and "updated" logs present
    const addedLog = result.logs.find((l) => l.message.includes("added"));
    const updatedLog = result.logs.find((l) => l.message.includes("updated"));
    expect(addedLog).toBeDefined();
    expect(updatedLog).toBeDefined();
  });

  it("existing project — build settings PATCHed when opts include buildCommand", async () => {
    // No env vars → upsertEnvVars skipped entirely.
    // buildCommand present → PATCH /v9/projects/prj_existing456 with settings.
    fetchMock
      .mockResolvedValueOnce(AUTH_OK)
      .mockResolvedValueOnce(PROJECT_409)
      .mockResolvedValueOnce(PROJECT_GET)
      .mockResolvedValueOnce(PATCH_SETTINGS_OK)  // PATCH /v9/projects/prj_existing456
      .mockResolvedValueOnce(DEPLOY_OK);

    const deployer = new VercelDeployer();
    const result = await deployer.deploy({
      ...BASE_OPTS,
      framework: "nextjs",
      buildCommand: "npm run build:prod",
      outputDirectory: ".next",
    });

    expect(result.success).toBe(true);

    // 5 calls: auth + 409 + get project + PATCH settings + deploy
    expect(fetchMock).toHaveBeenCalledTimes(5);

    // calls[3] must be PATCH to the project endpoint (not the /env sub-resource)
    const patchSettingsCall = fetchMock.mock.calls[3];
    expect(patchSettingsCall[0]).toMatch(/\/v9\/projects\/prj_existing456$/);
    expect(patchSettingsCall[1].method).toBe("PATCH");
    const settingsBody = JSON.parse(patchSettingsCall[1].body as string);
    expect(settingsBody.framework).toBe("nextjs");
    expect(settingsBody.buildCommand).toBe("npm run build:prod");
    expect(settingsBody.outputDirectory).toBe(".next");

    // "settings updated" success log
    const settingsLog = result.logs.find((l) => l.message.toLowerCase().includes("settings"));
    expect(settingsLog).toBeDefined();
  });

  it("existing project — no settings PATCH when no framework/buildCommand/outputDirectory in opts", async () => {
    // BASE_OPTS has none of those fields → settings PATCH must NOT be called.
    fetchMock
      .mockResolvedValueOnce(AUTH_OK)
      .mockResolvedValueOnce(PROJECT_409)
      .mockResolvedValueOnce(PROJECT_GET)
      .mockResolvedValueOnce(DEPLOY_OK);

    const deployer = new VercelDeployer();
    const result = await deployer.deploy(BASE_OPTS); // no framework / buildCommand / outputDirectory

    expect(result.success).toBe(true);

    // 4 calls exactly — no settings PATCH, no env upsert
    expect(fetchMock).toHaveBeenCalledTimes(4);

    // Verify none of the calls was a PATCH to the project endpoint
    const patchToProject = fetchMock.mock.calls.find(
      (c) => c[1]?.method === "PATCH" && String(c[0]).match(/\/v9\/projects\/prj_existing456$/),
    );
    expect(patchToProject).toBeUndefined();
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
    // retryFetch retries up to MAX_ATTEMPTS (3) times on TimeoutError — all must throw
    fetchMock
      .mockRejectedValueOnce(timeoutErr)
      .mockRejectedValueOnce(timeoutErr)
      .mockRejectedValueOnce(timeoutErr);

    const deployer = new VercelDeployer();
    const result = await deployer.deploy(BASE_OPTS);

    expect(result.success).toBe(false);
    expect(result.message).toContain("timed out");
  });
});
