/**
 * RC-001 — Release Candidate Smoke Test Suite
 *
 * End-to-end validation of the Atlas OS deployment orchestration pipeline.
 * Exercises DeploymentOrchestrator.run() with fully injected mock providers,
 * using the REAL DeploymentTargetSelector and ValidationMatrix (pure functions)
 * so target routing and validation logic are tested as they run in production.
 *
 * ══════════════════════════════════════════════════════════════════════════════
 *  TEST MATRIX
 * ══════════════════════════════════════════════════════════════════════════════
 *
 * § 1  Repository Type Matrix
 *   T1.1  Next.js fullstack           all-3-provider pipeline → completed
 *   T1.2  React / Vite SPA            frontend-only → completed
 *   T1.3  Express API                 backend-only  → completed
 *   T1.4  NestJS + PostgreSQL         backend + db  → completed
 *   T1.5  FastAPI (Python)            Python Render  → completed
 *   T1.6  Static HTML                 Vercel static  → completed
 *
 * § 2  Credential Validation Scenarios
 *   T2.1  All 3 credentials missing   fails before any deployer call
 *   T2.2  Vercel credential missing   warns, backend + db succeed
 *   T2.3  Render credential missing   warns, frontend + db succeed
 *   T2.4  Neon credential missing     warns, frontend + backend succeed
 *
 * § 3  Provider Failure Handling
 *   T3.1  Vercel auth failure (401)   continues to Render + Neon → completed
 *   T3.2  All deployers fail          fails with "All provider deployments failed"
 *   T3.3  Render fails, others OK     partial completion (frontend + db)
 *   T3.4  Retry after 503 (H-004)     retryFetch-exhausted scenario → graceful
 *
 * § 4  Validation Matrix Integration
 *   T4.1  All-UNKNOWN payload          halted by DEPLOY_TARGET_SELECTED FAIL
 *   T4.2  INCOMPLETE + placeholders    warnings logged, deployment proceeds
 *   T4.3  READY + all credentials      no credential warnings in logs
 *
 * § 5  Deployment Plan & Repository
 *   T5.1  Invalid plan ID              fails at plan validation
 *   T5.2  Valid plan ID                project name sourced from plan
 *   T5.3  Repository connected         repo owner/name/branch forwarded to deployers
 *   T5.4  No repository connected      fallback name, warning in logs
 *
 * § 6  Deployment Metadata & Log Quality
 *   T6.1  Status transition order      preparing → deploying_frontend → … → completed
 *   T6.2  Provider logs forwarded      Vercel log lines appear in run log
 *   T6.3  No payload (no orchestration context)   completes if provider succeeds
 *   T6.4  Vercel framework slug        "nextjs" (API slug), not "Next.js" (display name)
 *
 * § 7  Orphan Recovery Integration (C-002)
 *   T7.1  Clean startup               0 orphans recovered
 *   T7.2  3 stale in-progress runs    all 3 marked failed, correct message
 *   T7.3  DB error during recovery    non-fatal — server startup proceeds
 *
 * ══════════════════════════════════════════════════════════════════════════════
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import type { DeploymentPayloadInput } from "./types";
import { DeploymentOrchestrator } from "./deployment-orchestrator";
import { recoverOrphanedRuns, ORPHAN_ERROR_MESSAGE } from "./orphan-recovery";

// ─── Hoisted references (required in vi.mock() factories) ─────────────────────
//
// vi.mock() calls are hoisted before any module imports, so variables referenced
// inside factory functions must also be created with vi.hoisted().

const mocks = vi.hoisted(() => ({
  // DB credential lookup — called once per provider in vercel → render → neon order
  whereMock: vi.fn(),

  // Provider deployers
  vercelDeployMock: vi.fn(),
  renderDeployMock: vi.fn(),
  neonConnectMock:  vi.fn(),

  // Supporting services
  getDecryptedValueMock:    vi.fn(),
  getPlanByIdMock:          vi.fn(),

  // DB-write singletons (orchestrator writes here; we capture calls for assertions)
  setStatusMock:            vi.fn(),
  appendLogMock:            vi.fn(),

  // Repository connector
  repoFindByIdMock:         vi.fn(),
  repoFindByProjectMock:    vi.fn(),
  settingsGetByProjectMock: vi.fn(),
}));

// ─── Module mocks ─────────────────────────────────────────────────────────────

vi.mock("@workspace/db", () => ({
  db: {
    select: () => ({ from: () => ({ where: mocks.whereMock }) }),
  },
}));

vi.mock("@workspace/db/schema", () => ({
  credentials: Symbol("credentials_table"),
}));

vi.mock("drizzle-orm", () => ({
  eq:      vi.fn(),
  and:     vi.fn(),
  inArray: vi.fn(),
  lt:      vi.fn(),
}));

vi.mock("./deployment-run-repository", () => ({
  deploymentRunRepository: {
    setStatus:    mocks.setStatusMock,
    findOrphaned: vi.fn(),
  },
}));

vi.mock("./deployment-log-repository", () => ({
  deploymentLogRepository: { append: mocks.appendLogMock },
}));

vi.mock("./vercel-deployer", () => ({
  vercelDeployer: { deploy: mocks.vercelDeployMock },
}));

vi.mock("./render-deployer", () => ({
  renderDeployer: { deploy: mocks.renderDeployMock },
}));

vi.mock("./neon-connector", () => ({
  neonConnector: { connect: mocks.neonConnectMock },
}));

vi.mock("../credential-vault/credential-service", () => ({
  credentialService: { getDecryptedValue: mocks.getDecryptedValueMock },
}));

vi.mock("../deployment-planner/deployment-plan-service", () => ({
  deploymentPlanService: { getPlanById: mocks.getPlanByIdMock },
}));

vi.mock("../repository-connector/repository-repository", () => ({
  repositoryRepository: {
    findById:      mocks.repoFindByIdMock,
    findByProject: mocks.repoFindByProjectMock,
  },
}));

vi.mock("../repository-connector/project-settings-repository", () => ({
  projectSettingsRepository: { getByProject: mocks.settingsGetByProjectMock },
}));

vi.mock("../lib/logger", () => ({
  logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}));

// ─── Test constants ────────────────────────────────────────────────────────────

const RUN_ID     = "run_smoke_test_001";
const PROJECT_ID = "proj_smoke_test_001";

// ─── Credential setup helper ──────────────────────────────────────────────────
//
// findCredential() inside the orchestrator calls db.select().from().where() once
// per provider, always in the fixed order: Vercel → Render → Neon.
// We exploit this predictable call order to return per-provider rows with
// sequential mockResolvedValueOnce() calls.

type CredConfig = { vercel?: boolean; render?: boolean; neon?: boolean };

function setupCredentials(cfg: CredConfig = {}): void {
  const { vercel = true, render = true, neon = true } = cfg;

  mocks.whereMock
    .mockResolvedValueOnce(vercel ? [{ id: "cred-vercel", provider: "vercel", status: "valid" }] : [])
    .mockResolvedValueOnce(render ? [{ id: "cred-render", provider: "render", status: "valid" }] : [])
    .mockResolvedValueOnce(neon   ? [{ id: "cred-neon",   provider: "neon",   status: "valid" }] : []);

  mocks.getDecryptedValueMock.mockResolvedValue("mock-provider-token");
}

// ─── Provider result builders ─────────────────────────────────────────────────

function vercelOk(url = "https://smoke-app.vercel.app") {
  return {
    success: true,
    url,
    message: `Vercel project ready — ${url}`,
    logs: [
      { level: "info"    as const, message: "Verifying Vercel API token..." },
      { level: "success" as const, message: "Authenticated as test-user (test-team)" },
      { level: "success" as const, message: "Vercel project created (id: prj_smoke_test)" },
      { level: "success" as const, message: "Deployment queued (id: dpl_smoke_test)" },
    ],
    deploymentMeta: {
      projectId:        "prj_smoke_test",
      deploymentId:     "dpl_smoke_test",
      deploymentUrl:    url,
      deploymentStatus: "QUEUED",
    },
  };
}

function renderOk(url = "https://smoke-app.onrender.com") {
  return {
    success: true,
    url,
    message: `Render service created — ${url}`,
    logs: [
      { level: "info"    as const, message: "Verifying Render API key..." },
      { level: "success" as const, message: "Authenticated as test-org" },
      { level: "success" as const, message: `Render web service ready: ${url}` },
    ],
  };
}

function neonOk(uri = "postgresql://user:pass@ep-smoke-12345.us-east-2.aws.neon.tech/neondb") {
  return {
    success: true,
    url: uri,
    message: "Neon project connected",
    logs: [
      { level: "info"    as const, message: "Looking up Neon projects for atlas-project..." },
      { level: "success" as const, message: "Connection URI obtained" },
    ],
  };
}

function providerFail(message: string) {
  return {
    success: false,
    message,
    logs: [{ level: "error" as const, message }],
  };
}

// ─── Payload builders ─────────────────────────────────────────────────────────

function makePayload(overrides: Partial<DeploymentPayloadInput> = {}): DeploymentPayloadInput {
  return {
    status:              "READY",
    missingRequirements: [],
    project:  { name: "smoke-test-app", type: "fullstack", packageManager: "npm" },
    frontend: {
      framework:       "Next.js",
      provider:        "Vercel",
      buildCommand:    "npm run build",
      outputDirectory: ".next",
    },
    backend: {
      runtime:      "Node.js",
      framework:    "Express",
      provider:     "Render",
      startCommand: "node dist/index.js",
      port:         "3000",
    },
    database: {
      provider:      "PostgreSQL",
      orm:           "Prisma",
      migrationTool: "prisma migrate",
    },
    environment: {
      DATABASE_URL: "postgresql://user:pass@db.example.internal/app",
      NODE_ENV:     "production",
    },
    deploymentOrder: ["frontend", "backend", "database"],
    metadata: {
      generatedAt:    "2026-07-15T00:00:00.000Z",
      payloadVersion: "1",
      confidence:     90,
      projectId:      PROJECT_ID,
    },
    ...overrides,
  };
}

// Pre-built payloads for each repository type and special scenario

const P = {
  nextjs: makePayload(),

  reactVite: makePayload({
    project:  { name: "vite-spa", type: "web-app", packageManager: "npm" },
    frontend: { framework: "Vite", provider: "Vercel", buildCommand: "npm run build", outputDirectory: "dist" },
    backend:  { runtime: "UNKNOWN", framework: "UNKNOWN", provider: "N/A", startCommand: "UNKNOWN", port: "UNKNOWN" },
    database: { provider: "N/A", orm: "N/A", migrationTool: "N/A" },
    deploymentOrder: ["frontend"],
  }),

  express: makePayload({
    project:  { name: "express-api", type: "api", packageManager: "npm" },
    frontend: { framework: "UNKNOWN", provider: "UNKNOWN", buildCommand: "UNKNOWN", outputDirectory: "UNKNOWN" },
    backend:  { runtime: "Node.js", framework: "Express", provider: "Render", startCommand: "node dist/index.js", port: "3000" },
    database: { provider: "N/A", orm: "N/A", migrationTool: "N/A" },
    deploymentOrder: ["backend"],
  }),

  nestjs: makePayload({
    project:  { name: "nestjs-api", type: "api", packageManager: "npm" },
    frontend: { framework: "UNKNOWN", provider: "UNKNOWN", buildCommand: "UNKNOWN", outputDirectory: "UNKNOWN" },
    backend:  { runtime: "Node.js", framework: "NestJS", provider: "Render", startCommand: "node dist/main.js", port: "3000" },
    database: { provider: "PostgreSQL", orm: "TypeORM", migrationTool: "typeorm migration:run" },
    deploymentOrder: ["backend", "database"],
  }),

  fastapi: makePayload({
    project:  { name: "fastapi-service", type: "api", packageManager: "pip" },
    frontend: { framework: "UNKNOWN", provider: "UNKNOWN", buildCommand: "UNKNOWN", outputDirectory: "UNKNOWN" },
    backend:  { runtime: "Python", framework: "FastAPI", provider: "Render", startCommand: "uvicorn main:app --host 0.0.0.0 --port 8000", port: "8000" },
    database: { provider: "N/A", orm: "N/A", migrationTool: "N/A" },
    deploymentOrder: ["backend"],
  }),

  staticHtml: makePayload({
    project:  { name: "static-site", type: "web-app", packageManager: "none" },
    // Use a real build command + output dir so the target selector fires the
    // "static build output detected" secondary-signal rule → Vercel medium-confidence.
    // Leaving buildCommand as "UNKNOWN" (a sentinel) produces signal()=undefined
    // which would cause the selector to return null → DEPLOY_TARGET_SELECTED FAIL.
    frontend: { framework: "UNKNOWN", provider: "Vercel", buildCommand: "npm run build", outputDirectory: "dist" },
    backend:  { runtime: "UNKNOWN", framework: "UNKNOWN", provider: "N/A", startCommand: "UNKNOWN", port: "UNKNOWN" },
    database: { provider: "N/A", orm: "N/A", migrationTool: "N/A" },
    deploymentOrder: ["frontend"],
  }),

  // All-UNKNOWN: target selector returns all-null → DEPLOY_TARGET_SELECTED FAIL
  unknownTargets: makePayload({
    project:  { name: "unknown-app", type: "UNKNOWN", packageManager: "UNKNOWN" },
    frontend: { framework: "UNKNOWN", provider: "UNKNOWN", buildCommand: "UNKNOWN", outputDirectory: "UNKNOWN" },
    backend:  { runtime: "UNKNOWN", framework: "UNKNOWN", provider: "UNKNOWN", startCommand: "UNKNOWN", port: "UNKNOWN" },
    database: { provider: "UNKNOWN", orm: "UNKNOWN", migrationTool: "UNKNOWN" },
    deploymentOrder: [],
  }),

  // INCOMPLETE payload with placeholder env var — triggers WARNING items
  incompleteWithPlaceholders: makePayload({
    status:              "INCOMPLETE",
    missingRequirements: ["DATABASE_URL"],
    environment: {
      DATABASE_URL: "your_database_url_here",   // "your_" → ENV_PLACEHOLDER_VALUES WARNING
      NODE_ENV:     "production",
    },
  }),
} as const;

// ─── Assertion helpers ────────────────────────────────────────────────────────

/** Returns the final status value passed to deploymentRunRepository.setStatus() */
function lastStatus(): string {
  const calls = mocks.setStatusMock.mock.calls;
  return (calls.at(-1)?.[1] as string) ?? "never-called";
}

/** Returns the errorMessage from the final setStatus() extra arg */
function lastErrorMessage(): string | undefined {
  return mocks.setStatusMock.mock.calls.at(-1)?.[2]?.errorMessage as string | undefined;
}

/**
 * Finds the last setStatus() call that included at least one URL field
 * and returns those URL values (undefined when not present in that call).
 */
function lastUrls(): {
  frontendUrl?: string;
  backendUrl?:  string;
  databaseUrl?: string;
} {
  const calls = mocks.setStatusMock.mock.calls;
  for (let i = calls.length - 1; i >= 0; i--) {
    const extra = calls[i]?.[2] as Record<string, unknown> | undefined;
    if (extra?.frontendUrl || extra?.backendUrl || extra?.databaseUrl) {
      return {
        frontendUrl: extra.frontendUrl as string | undefined,
        backendUrl:  extra.backendUrl  as string | undefined,
        databaseUrl: extra.databaseUrl as string | undefined,
      };
    }
  }
  return {};
}

/** All messages written to the deployment log, in order */
function logMessages(): string[] {
  return mocks.appendLogMock.mock.calls.map((c) => c[3] as string);
}

/** Returns true when any logged message contains `text` (case-insensitive) */
function hasLog(text: string): boolean {
  return logMessages().some((m) => m.toLowerCase().includes(text.toLowerCase()));
}

/** Warning-level log messages */
function warningLogs(): string[] {
  return mocks.appendLogMock.mock.calls
    .filter((c) => c[2] === "warning")
    .map((c) => c[3] as string);
}

/** Error-level log messages */
function errorLogs(): string[] {
  return mocks.appendLogMock.mock.calls
    .filter((c) => c[2] === "error")
    .map((c) => c[3] as string);
}

/** All status values in the order setStatus() was called */
function statusSequence(): string[] {
  return mocks.setStatusMock.mock.calls.map((c) => c[1] as string);
}

// ─── Run helper ───────────────────────────────────────────────────────────────

async function runOrchestrator(
  payload?: DeploymentPayloadInput,
  opts: { planId?: string | null } = {},
): Promise<void> {
  const orchestrator = new DeploymentOrchestrator();
  await orchestrator.run(RUN_ID, PROJECT_ID, opts.planId ?? null, payload);
}

// ─── Global beforeEach ────────────────────────────────────────────────────────

beforeEach(() => {
  // resetAllMocks() clears both call history AND mockResolvedValueOnce queues.
  // clearAllMocks() only clears call history — leaked once-queues from tests that
  // return early (e.g. plan-not-found before credential lookup) corrupt subsequent
  // tests' whereMock call ordering. resetAllMocks() is the correct choice here.
  vi.resetAllMocks();
  // Restore sensible defaults that resetAllMocks() strips
  mocks.setStatusMock.mockResolvedValue(undefined);
  mocks.appendLogMock.mockResolvedValue(undefined);
  mocks.getDecryptedValueMock.mockResolvedValue("mock-provider-token");
  mocks.getPlanByIdMock.mockResolvedValue(null);
  mocks.repoFindByProjectMock.mockResolvedValue([]);
  mocks.repoFindByIdMock.mockResolvedValue(null);
  mocks.settingsGetByProjectMock.mockResolvedValue(null);
});

// ══════════════════════════════════════════════════════════════════════════════
// §1  Repository Type Matrix
// ══════════════════════════════════════════════════════════════════════════════

describe("§1 Repository Type Matrix", () => {

  it("T1.1 Next.js fullstack — 3-provider pipeline produces completed status with all 3 URLs", async () => {
    setupCredentials({ vercel: true, render: true, neon: true });
    mocks.vercelDeployMock.mockResolvedValue(vercelOk("https://nextjs-app.vercel.app"));
    mocks.renderDeployMock.mockResolvedValue(renderOk("https://nextjs-api.onrender.com"));
    mocks.neonConnectMock.mockResolvedValue(neonOk());

    await runOrchestrator(P.nextjs);

    expect(lastStatus()).toBe("completed");

    const urls = lastUrls();
    expect(urls.frontendUrl).toContain("vercel.app");
    expect(urls.backendUrl).toContain("onrender.com");
    expect(urls.databaseUrl).toContain("neon.tech");

    // Target selection logged — "nextjs" slug forwarded to Vercel
    expect(mocks.vercelDeployMock).toHaveBeenCalledWith(
      expect.objectContaining({ framework: "nextjs" }),
    );
    expect(hasLog("Frontend deployed")).toBe(true);
    expect(hasLog("Backend deployed")).toBe(true);
    expect(hasLog("Database connected")).toBe(true);
  });

  it("T1.2 React/Vite SPA — frontend-only deployment, no backend or database calls", async () => {
    setupCredentials({ vercel: true, render: false, neon: false });
    mocks.vercelDeployMock.mockResolvedValue(vercelOk("https://vite-spa.vercel.app"));

    await runOrchestrator(P.reactVite);

    expect(lastStatus()).toBe("completed");
    const urls = lastUrls();
    expect(urls.frontendUrl).toContain("vite-spa");
    expect(urls.backendUrl).toBeUndefined();
    expect(urls.databaseUrl).toBeUndefined();
    expect(mocks.renderDeployMock).not.toHaveBeenCalled();
    expect(mocks.neonConnectMock).not.toHaveBeenCalled();
  });

  it("T1.3 Express API — backend-only deployment, no Vercel call", async () => {
    setupCredentials({ vercel: false, render: true, neon: false });
    mocks.renderDeployMock.mockResolvedValue(renderOk("https://express-api.onrender.com"));

    await runOrchestrator(P.express);

    expect(lastStatus()).toBe("completed");
    expect(lastUrls().backendUrl).toContain("express-api");
    expect(lastUrls().frontendUrl).toBeUndefined();
    expect(mocks.vercelDeployMock).not.toHaveBeenCalled();
  });

  it("T1.4 NestJS + PostgreSQL — backend and database deployed, no frontend", async () => {
    setupCredentials({ vercel: false, render: true, neon: true });
    mocks.renderDeployMock.mockResolvedValue(renderOk("https://nestjs-api.onrender.com"));
    mocks.neonConnectMock.mockResolvedValue(neonOk());

    await runOrchestrator(P.nestjs);

    expect(lastStatus()).toBe("completed");
    expect(lastUrls().backendUrl).toContain("nestjs-api");
    expect(lastUrls().databaseUrl).toContain("neon.tech");
    expect(mocks.vercelDeployMock).not.toHaveBeenCalled();
  });

  it("T1.5 FastAPI (Python) — Python backend deploys to Render, token forwarded", async () => {
    setupCredentials({ vercel: false, render: true, neon: false });
    mocks.renderDeployMock.mockResolvedValue(renderOk("https://fastapi-service.onrender.com"));

    await runOrchestrator(P.fastapi);

    expect(lastStatus()).toBe("completed");
    expect(lastUrls().backendUrl).toContain("fastapi-service");
    expect(mocks.renderDeployMock).toHaveBeenCalledWith(
      expect.objectContaining({ token: "mock-provider-token" }),
    );
  });

  it("T1.6 Static HTML — deploys to Vercel, no backend or database", async () => {
    setupCredentials({ vercel: true, render: false, neon: false });
    mocks.vercelDeployMock.mockResolvedValue(vercelOk("https://static-site.vercel.app"));

    await runOrchestrator(P.staticHtml);

    expect(lastStatus()).toBe("completed");
    expect(lastUrls().frontendUrl).toContain("static-site");
    expect(mocks.renderDeployMock).not.toHaveBeenCalled();
    expect(mocks.neonConnectMock).not.toHaveBeenCalled();
  });
});

// ══════════════════════════════════════════════════════════════════════════════
// §2  Credential Validation Scenarios
// ══════════════════════════════════════════════════════════════════════════════

describe("§2 Credential Validation Scenarios", () => {

  it("T2.1 All 3 credentials missing — fails immediately, no deployer called", async () => {
    setupCredentials({ vercel: false, render: false, neon: false });

    await runOrchestrator(P.nextjs);

    expect(lastStatus()).toBe("failed");
    expect(lastErrorMessage()).toContain("No provider credentials");

    // Vault guidance surfaced to the user
    expect(errorLogs().some((m) => m.includes("Vault"))).toBe(true);

    expect(mocks.vercelDeployMock).not.toHaveBeenCalled();
    expect(mocks.renderDeployMock).not.toHaveBeenCalled();
    expect(mocks.neonConnectMock).not.toHaveBeenCalled();
  });

  it("T2.2 Vercel credential missing — warns, Render + Neon succeed, overall completed", async () => {
    setupCredentials({ vercel: false, render: true, neon: true });
    mocks.renderDeployMock.mockResolvedValue(renderOk());
    mocks.neonConnectMock.mockResolvedValue(neonOk());

    await runOrchestrator(P.nextjs);

    expect(lastStatus()).toBe("completed");
    expect(warningLogs().some((m) => m.includes("No Vercel credential"))).toBe(true);

    expect(mocks.vercelDeployMock).not.toHaveBeenCalled();
    expect(lastUrls().frontendUrl).toBeUndefined();
    expect(lastUrls().backendUrl).toBeDefined();
    expect(lastUrls().databaseUrl).toBeDefined();
  });

  it("T2.3 Render credential missing — warns, Vercel + Neon succeed, overall completed", async () => {
    setupCredentials({ vercel: true, render: false, neon: true });
    mocks.vercelDeployMock.mockResolvedValue(vercelOk());
    mocks.neonConnectMock.mockResolvedValue(neonOk());

    await runOrchestrator(P.nextjs);

    expect(lastStatus()).toBe("completed");
    expect(warningLogs().some((m) => m.includes("No Render credential"))).toBe(true);

    expect(mocks.renderDeployMock).not.toHaveBeenCalled();
    expect(lastUrls().frontendUrl).toBeDefined();
    expect(lastUrls().backendUrl).toBeUndefined();
    expect(lastUrls().databaseUrl).toBeDefined();
  });

  it("T2.4 Neon credential missing — warns, Vercel + Render succeed, no databaseUrl", async () => {
    setupCredentials({ vercel: true, render: true, neon: false });
    mocks.vercelDeployMock.mockResolvedValue(vercelOk());
    mocks.renderDeployMock.mockResolvedValue(renderOk());

    await runOrchestrator(P.nextjs);

    expect(lastStatus()).toBe("completed");
    expect(warningLogs().some((m) => m.includes("No Neon credential"))).toBe(true);

    expect(mocks.neonConnectMock).not.toHaveBeenCalled();
    expect(lastUrls().frontendUrl).toBeDefined();
    expect(lastUrls().backendUrl).toBeDefined();
    expect(lastUrls().databaseUrl).toBeUndefined();
  });
});

// ══════════════════════════════════════════════════════════════════════════════
// §3  Provider Failure Handling
// ══════════════════════════════════════════════════════════════════════════════

describe("§3 Provider Failure Handling", () => {

  it("T3.1 Vercel auth failure (401) — warning logged, pipeline continues to Render + Neon", async () => {
    setupCredentials({ vercel: true, render: true, neon: true });
    mocks.vercelDeployMock.mockResolvedValue(
      providerFail("Vercel token is invalid or expired — check your credential in the Vault"),
    );
    mocks.renderDeployMock.mockResolvedValue(renderOk());
    mocks.neonConnectMock.mockResolvedValue(neonOk());

    await runOrchestrator(P.nextjs);

    expect(lastStatus()).toBe("completed");
    expect(warningLogs().some((m) => m.includes("Frontend deployment failed"))).toBe(true);
    expect(hasLog("invalid or expired")).toBe(true);
    expect(lastUrls().frontendUrl).toBeUndefined();
    expect(lastUrls().backendUrl).toBeDefined();
    expect(lastUrls().databaseUrl).toBeDefined();
  });

  it("T3.2 All deployers fail — fails with actionable all-failed message", async () => {
    setupCredentials({ vercel: true, render: true, neon: true });
    mocks.vercelDeployMock.mockResolvedValue(providerFail("Vercel: project limit reached for free tier"));
    mocks.renderDeployMock.mockResolvedValue(providerFail("Render: payment required for additional services"));
    mocks.neonConnectMock.mockResolvedValue(providerFail("Neon: organization quota exceeded"));

    await runOrchestrator(P.nextjs);

    expect(lastStatus()).toBe("failed");
    expect(lastErrorMessage()).toContain("All provider deployments failed");
    expect(lastErrorMessage()).toContain("credentials");
    expect(lastUrls()).toEqual({});
  });

  it("T3.3 Render fails while Vercel + Neon succeed — partial completion", async () => {
    setupCredentials({ vercel: true, render: true, neon: true });
    mocks.vercelDeployMock.mockResolvedValue(vercelOk());
    mocks.renderDeployMock.mockResolvedValue(providerFail("Render: deployment timed out after 900 s"));
    mocks.neonConnectMock.mockResolvedValue(neonOk());

    await runOrchestrator(P.nextjs);

    expect(lastStatus()).toBe("completed");
    expect(lastUrls().frontendUrl).toBeDefined();
    expect(lastUrls().backendUrl).toBeUndefined();
    expect(lastUrls().databaseUrl).toBeDefined();
    expect(warningLogs().some((m) => m.includes("Backend deployment failed"))).toBe(true);
  });

  it("T3.4 Retry-exhausted 503 scenario (H-004) — graceful failure, pipeline continues", async () => {
    // Simulates the outcome after retryFetch exhausts all 3 attempts on HTTP 503.
    // The deployer wraps the final failure and returns success:false so the
    // orchestrator never receives a thrown exception.
    setupCredentials({ vercel: true, render: true, neon: true });
    mocks.vercelDeployMock.mockResolvedValue(
      providerFail("Vercel API returned HTTP 503 after 3 attempts — service temporarily unavailable"),
    );
    mocks.renderDeployMock.mockResolvedValue(renderOk());
    mocks.neonConnectMock.mockResolvedValue(neonOk());

    await runOrchestrator(P.nextjs);

    expect(lastStatus()).toBe("completed");
    expect(warningLogs().some((m) => m.includes("Frontend deployment failed"))).toBe(true);
    expect(lastUrls().backendUrl).toBeDefined();
    expect(lastUrls().databaseUrl).toBeDefined();
  });
});

// ══════════════════════════════════════════════════════════════════════════════
// §4  Validation Matrix Integration
// ══════════════════════════════════════════════════════════════════════════════

describe("§4 Validation Matrix Integration", () => {

  it("T4.1 All-UNKNOWN payload — DEPLOY_TARGET_SELECTED FAIL halts pipeline before any provider call", async () => {
    setupCredentials({ vercel: true, render: true, neon: true });

    await runOrchestrator(P.unknownTargets);

    expect(lastStatus()).toBe("failed");
    expect(lastErrorMessage()).toContain("validation failure");
    expect(lastErrorMessage()).toContain("DEPLOY_TARGET_SELECTED");

    expect(errorLogs().some((m) => m.includes("DEPLOY_TARGET_SELECTED"))).toBe(true);

    expect(mocks.vercelDeployMock).not.toHaveBeenCalled();
    expect(mocks.renderDeployMock).not.toHaveBeenCalled();
    expect(mocks.neonConnectMock).not.toHaveBeenCalled();
  });

  it("T4.2 INCOMPLETE payload with placeholder env — WARNINGs logged, deployment proceeds to completed", async () => {
    setupCredentials({ vercel: true, render: true, neon: true });
    mocks.vercelDeployMock.mockResolvedValue(vercelOk());
    mocks.renderDeployMock.mockResolvedValue(renderOk());
    mocks.neonConnectMock.mockResolvedValue(neonOk());

    await runOrchestrator(P.incompleteWithPlaceholders);

    expect(lastStatus()).toBe("completed");

    // ENV_PLACEHOLDER_VALUES WARNING — "your_" pattern detected
    expect(warningLogs().some((m) => m.includes("ENV_PLACEHOLDER_VALUES"))).toBe(true);

    // DEPLOY_PAYLOAD_CONSISTENCY WARNING — status is INCOMPLETE
    expect(warningLogs().some((m) => m.includes("DEPLOY_PAYLOAD_CONSISTENCY"))).toBe(true);

    // ENV_MISSING_REQUIRED WARNING — missingRequirements has 1 entry
    expect(warningLogs().some((m) => m.includes("ENV_MISSING_REQUIRED"))).toBe(true);
  });

  it("T4.3 READY payload + all credentials — no credential warnings in logs", async () => {
    setupCredentials({ vercel: true, render: true, neon: true });
    mocks.vercelDeployMock.mockResolvedValue(vercelOk());
    mocks.renderDeployMock.mockResolvedValue(renderOk());
    mocks.neonConnectMock.mockResolvedValue(neonOk());

    await runOrchestrator(P.nextjs);

    expect(lastStatus()).toBe("completed");

    const credMissingWarnings = warningLogs().filter((m) =>
      m.includes("No Vercel credential") ||
      m.includes("No Render credential") ||
      m.includes("No Neon credential"),
    );
    expect(credMissingWarnings).toHaveLength(0);

    // Matrix-level credential items should log at success (PASS) level
    expect(mocks.appendLogMock.mock.calls.some(
      (c) => c[2] === "success" && (c[3] as string).includes("CRED_VERCEL"),
    )).toBe(true);
  });
});

// ══════════════════════════════════════════════════════════════════════════════
// §5  Deployment Plan & Repository Scenarios
// ══════════════════════════════════════════════════════════════════════════════

describe("§5 Deployment Plan & Repository Scenarios", () => {

  it("T5.1 Invalid plan ID — fails with 'Deployment plan not found' before any deployer call", async () => {
    setupCredentials({ vercel: true, render: true, neon: true });
    mocks.getPlanByIdMock.mockResolvedValue(null);

    await runOrchestrator(P.nextjs, { planId: "plan_does_not_exist" });

    expect(lastStatus()).toBe("failed");
    expect(lastErrorMessage()).toBe("Deployment plan not found");
    expect(mocks.vercelDeployMock).not.toHaveBeenCalled();
    expect(mocks.renderDeployMock).not.toHaveBeenCalled();
    expect(mocks.neonConnectMock).not.toHaveBeenCalled();
  });

  it("T5.2 Valid plan ID — project name sourced from plan, confidence logged", async () => {
    setupCredentials({ vercel: true, render: false, neon: false });
    mocks.getPlanByIdMock.mockResolvedValue({
      id:               "plan_rc001",
      projectSummary:   { name: "plan-sourced-app" },
      overallConfidence: 87,
    });
    mocks.vercelDeployMock.mockResolvedValue(vercelOk());

    await runOrchestrator(P.nextjs, { planId: "plan_rc001" });

    expect(lastStatus()).toBe("completed");
    expect(hasLog("confidence 87%")).toBe(true);
    expect(mocks.vercelDeployMock).toHaveBeenCalledWith(
      expect.objectContaining({ projectName: "plan-sourced-app" }),
    );
  });

  it("T5.3 Repository connected — owner/name/branch forwarded to Vercel and Render deployers", async () => {
    setupCredentials({ vercel: true, render: true, neon: false });
    mocks.repoFindByProjectMock.mockResolvedValue([{
      id:        "repo_001",
      repoOwner: "acme-corp",
      repoName:  "flagship-app",
      repoUrl:   "https://github.com/acme-corp/flagship-app",
      branch:    "release",
      platform:  "github",
      projectId: PROJECT_ID,
    }]);
    mocks.vercelDeployMock.mockResolvedValue(vercelOk());
    mocks.renderDeployMock.mockResolvedValue(renderOk());

    await runOrchestrator(P.nextjs);

    expect(lastStatus()).toBe("completed");
    expect(mocks.vercelDeployMock).toHaveBeenCalledWith(
      expect.objectContaining({ repoOwner: "acme-corp", repoName: "flagship-app", branch: "release" }),
    );
    expect(mocks.renderDeployMock).toHaveBeenCalledWith(
      expect.objectContaining({ repoUrl: "https://github.com/acme-corp/flagship-app" }),
    );
    expect(hasLog("acme-corp/flagship-app")).toBe(true);
    expect(hasLog("@ release")).toBe(true);
  });

  it("T5.4 No repository connected — fallback used, warning in logs", async () => {
    setupCredentials({ vercel: true, render: false, neon: false });
    mocks.vercelDeployMock.mockResolvedValue(vercelOk());
    // Default: repoFindByProjectMock returns []

    await runOrchestrator(P.nextjs);

    expect(lastStatus()).toBe("completed");
    expect(warningLogs().some(
      (m) => m.includes("No repository") || m.includes("without a linked repo"),
    )).toBe(true);
  });
});

// ══════════════════════════════════════════════════════════════════════════════
// §6  Deployment Metadata & Log Quality
// ══════════════════════════════════════════════════════════════════════════════

describe("§6 Deployment Metadata & Log Quality", () => {

  it("T6.1 Full pipeline — status transitions follow prescribed order (preparing → … → completed)", async () => {
    setupCredentials({ vercel: true, render: true, neon: true });
    mocks.vercelDeployMock.mockResolvedValue(vercelOk());
    mocks.renderDeployMock.mockResolvedValue(renderOk());
    mocks.neonConnectMock.mockResolvedValue(neonOk());

    await runOrchestrator(P.nextjs);

    const seq = statusSequence();

    const iPreparing          = seq.indexOf("preparing");
    const iDeployingFrontend  = seq.indexOf("deploying_frontend");
    const iDeployingBackend   = seq.indexOf("deploying_backend");
    const iConnectingDatabase = seq.indexOf("connecting_database");
    const iCompleted          = seq.lastIndexOf("completed");

    expect(iPreparing).toBeGreaterThanOrEqual(0);
    expect(iDeployingFrontend).toBeGreaterThan(iPreparing);
    expect(iDeployingBackend).toBeGreaterThan(iDeployingFrontend);
    expect(iConnectingDatabase).toBeGreaterThan(iDeployingBackend);
    expect(iCompleted).toBeGreaterThan(iConnectingDatabase);
  });

  it("T6.2 Provider logs forwarded — Vercel-internal log lines appear in the run log", async () => {
    setupCredentials({ vercel: true, render: false, neon: false });
    mocks.vercelDeployMock.mockResolvedValue(vercelOk());

    await runOrchestrator(P.nextjs);

    expect(hasLog("Verifying Vercel API token")).toBe(true);
    expect(hasLog("Authenticated as test-user")).toBe(true);
    expect(hasLog("Deployment queued")).toBe(true);
  });

  it("T6.3 No payload — orchestrator runs without validation context, completes if provider succeeds", async () => {
    setupCredentials({ vercel: true, render: false, neon: false });
    mocks.vercelDeployMock.mockResolvedValue(vercelOk());

    await runOrchestrator(undefined);

    expect(lastStatus()).toBe("completed");
    expect(hasLog("Deployment payload received")).toBe(false);
    expect(hasLog("Running pre-deployment validation matrix")).toBe(true);
  });

  it("T6.4 Next.js framework slug — Vercel deployer receives API slug 'nextjs', not display name 'Next.js'", async () => {
    setupCredentials({ vercel: true, render: false, neon: false });
    mocks.vercelDeployMock.mockResolvedValue(vercelOk());

    await runOrchestrator(P.nextjs);

    expect(mocks.vercelDeployMock).toHaveBeenCalledWith(
      expect.objectContaining({ framework: "nextjs" }),
    );
  });
});

// ══════════════════════════════════════════════════════════════════════════════
// §7  Orphan Recovery Integration (C-002)
// ══════════════════════════════════════════════════════════════════════════════

describe("§7 Orphan Recovery Integration (C-002)", () => {

  it("T7.1 Clean startup — zero orphaned runs, setStatus never called", async () => {
    const repo = {
      findOrphaned: vi.fn().mockResolvedValue([]),
      setStatus:    vi.fn(),
    };

    const recovered = await recoverOrphanedRuns(repo, new Date("2026-07-15T12:00:00.000Z"));

    expect(recovered).toBe(0);
    expect(repo.setStatus).not.toHaveBeenCalled();
  });

  it("T7.2 Simulated restart with 3 stale in-progress runs — all recovered with correct message", async () => {
    const RESTART_TIME = new Date("2026-07-15T12:00:00.000Z");
    const orphans = [
      { id: "run_orphan_001" },
      { id: "run_orphan_002" },
      { id: "run_orphan_003" },
    ];
    const repo = {
      findOrphaned: vi.fn().mockResolvedValue(orphans),
      setStatus:    vi.fn().mockResolvedValue(undefined),
    };

    const recovered = await recoverOrphanedRuns(repo, RESTART_TIME);

    expect(recovered).toBe(3);

    for (const orphan of orphans) {
      expect(repo.setStatus).toHaveBeenCalledWith(orphan.id, "failed", {
        errorMessage: ORPHAN_ERROR_MESSAGE,
        completedAt:  RESTART_TIME,
      });
    }

    // Message must be user-facing and actionable
    expect(ORPHAN_ERROR_MESSAGE).toContain("restart");
    expect(ORPHAN_ERROR_MESSAGE).toContain("retry");
  });

  it("T7.3 DB error during recovery — non-fatal, returns 0, server startup continues", async () => {
    const repo = {
      findOrphaned: vi.fn().mockRejectedValue(new Error("Connection to database refused")),
      setStatus:    vi.fn(),
    };

    await expect(
      recoverOrphanedRuns(repo, new Date("2026-07-15T12:00:00.000Z")),
    ).resolves.toBe(0);

    expect(repo.setStatus).not.toHaveBeenCalled();
  });
});
