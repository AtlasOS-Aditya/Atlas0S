/**
 * Unit tests for ValidationMatrix — LB-005
 *
 * All tests are purely deterministic — no mocks, no I/O, no DB.
 * Each section exercises one category of validations.
 */
import { describe, it, expect } from "vitest";
import { ValidationMatrix } from "./validation-matrix";
import type { ValidationContext } from "./validation-matrix";
import type { DeploymentPayloadInput, DeploymentTargetResult } from "./types";

// ─── Fixtures ─────────────────────────────────────────────────────────────────

/** A fully-resolved "happy path" payload — status READY, all fields real values. */
function makePayload(overrides: Partial<DeploymentPayloadInput> = {}): DeploymentPayloadInput {
  return {
    status: "READY",
    missingRequirements: [],
    project: { name: "my-app", type: "fullstack", packageManager: "npm" },
    frontend: {
      framework: "Next.js",
      provider:  "Vercel",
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
    database: { provider: "PostgreSQL", orm: "Prisma", migrationTool: "prisma migrate" },
    environment: { API_URL: "https://api.example.io", NODE_ENV: "production" },
    deploymentOrder: ["frontend", "backend", "database"],
    metadata: { generatedAt: "2026-07-15T00:00:00Z", payloadVersion: "1.0", confidence: 92, projectId: "proj_1" },
    ...overrides,
  };
}

/** A fully-resolved target result with all three layers. */
function makeTargetResult(overrides: Partial<DeploymentTargetResult> = {}): DeploymentTargetResult {
  return {
    frontend: { provider: "Vercel",  reason: "Next.js", confidence: "high", frameworkSlug: "nextjs" },
    backend:  { provider: "Render",  reason: "Node.js", confidence: "high", serviceType: "web_service" },
    database: { provider: "Neon",    reason: "PostgreSQL", confidence: "high" },
    selectionSummary: "frontend→Vercel, backend→Render, database→Neon",
    ...overrides,
  };
}

/** A fully-resolved happy-path context. */
function makeCtx(overrides: Partial<ValidationContext> = {}): ValidationContext {
  return {
    payload:       makePayload(),
    targetResult:  makeTargetResult(),
    hasVercelCred: true,
    hasRenderCred: true,
    hasNeonCred:   true,
    hasRepo:       true,
    ...overrides,
  };
}

const vm = new ValidationMatrix();

// ─── Helpers ──────────────────────────────────────────────────────────────────

function find(report: ReturnType<typeof vm.validate>, code: string) {
  return report.items.find((i) => i.code === code);
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe("ValidationMatrix", () => {

  // ── Happy path ─────────────────────────────────────────────────────────────

  describe("full happy path", () => {
    it("all items PASS — no warnings, no failures, shouldHalt is false", () => {
      const report = vm.validate(makeCtx());
      expect(report.failures).toBe(0);
      expect(report.warnings).toBe(0);
      expect(report.shouldHalt).toBe(false);
      expect(report.passed).toBeGreaterThan(0);
    });

    it("every expected code is present in the report", () => {
      const report = vm.validate(makeCtx());
      const codes = report.items.map((i) => i.code);
      const expected = [
        "REPO_DETECTED", "REPO_STRUCTURE",
        "FRONTEND_FRAMEWORK", "FRONTEND_BUILD_CMD", "FRONTEND_OUTPUT_DIR",
        "BACKEND_RUNTIME", "BACKEND_START_CMD",
        "DB_PROVIDER", "DB_ORM_COMPAT",
        "ENV_MISSING_REQUIRED", "ENV_PLACEHOLDER_VALUES", "ENV_INVALID_CONFIG",
        "DEPLOY_TARGET_SELECTED", "DEPLOY_PAYLOAD_CONSISTENCY",
        "CRED_VERCEL", "CRED_RENDER", "CRED_NEON",
      ];
      for (const code of expected) {
        expect(codes, `expected code "${code}" to be present`).toContain(code);
      }
    });
  });

  // ── No payload ─────────────────────────────────────────────────────────────

  describe("no payload", () => {
    it("only repository and credential checks run when payload is absent", () => {
      const report = vm.validate(makeCtx({ payload: undefined, targetResult: null }));
      const codes  = report.items.map((i) => i.code);
      expect(codes).toContain("REPO_DETECTED");
      expect(codes).toContain("CRED_VERCEL");
      expect(codes).not.toContain("FRONTEND_FRAMEWORK");
      expect(codes).not.toContain("DEPLOY_TARGET_SELECTED");
    });

    it("no payload — does not halt", () => {
      const report = vm.validate(makeCtx({ payload: undefined, targetResult: null }));
      expect(report.shouldHalt).toBe(false);
    });

    it("no payload — missing creds produce warnings (all providers potentially needed)", () => {
      const report = vm.validate(makeCtx({
        payload: undefined, targetResult: null,
        hasVercelCred: false, hasRenderCred: false, hasNeonCred: false,
      }));
      expect(find(report, "CRED_VERCEL")?.severity).toBe("WARNING");
      expect(find(report, "CRED_RENDER")?.severity).toBe("WARNING");
      expect(find(report, "CRED_NEON")?.severity).toBe("WARNING");
    });
  });

  // ── 1. Repository ──────────────────────────────────────────────────────────

  describe("repository validation", () => {
    it("REPO_DETECTED — PASS when repo is connected", () => {
      const report = vm.validate(makeCtx({ hasRepo: true }));
      expect(find(report, "REPO_DETECTED")?.severity).toBe("PASS");
    });

    it("REPO_DETECTED — WARNING when no repo connected", () => {
      const report = vm.validate(makeCtx({ hasRepo: false }));
      const item = find(report, "REPO_DETECTED");
      expect(item?.severity).toBe("WARNING");
      expect(item?.recommendation).toContain("Project Settings");
    });

    it("REPO_STRUCTURE — PASS when project type is known", () => {
      const report = vm.validate(makeCtx());
      expect(find(report, "REPO_STRUCTURE")?.severity).toBe("PASS");
      expect(find(report, "REPO_STRUCTURE")?.description).toContain("fullstack");
    });

    it("REPO_STRUCTURE — WARNING when project type is UNKNOWN sentinel", () => {
      const report = vm.validate(makeCtx({
        payload: makePayload({ project: { name: "x", type: "UNKNOWN", packageManager: "npm" } }),
      }));
      expect(find(report, "REPO_STRUCTURE")?.severity).toBe("WARNING");
    });

    it("REPO_STRUCTURE — WARNING when project type is empty string", () => {
      const report = vm.validate(makeCtx({
        payload: makePayload({ project: { name: "x", type: "", packageManager: "npm" } }),
      }));
      expect(find(report, "REPO_STRUCTURE")?.severity).toBe("WARNING");
    });
  });

  // ── 2. Frontend ────────────────────────────────────────────────────────────

  describe("frontend validation", () => {
    it("FRONTEND_FRAMEWORK — PASS when framework is set", () => {
      expect(find(vm.validate(makeCtx()), "FRONTEND_FRAMEWORK")?.severity).toBe("PASS");
    });

    it("FRONTEND_FRAMEWORK — WARNING when framework is UNKNOWN but target selected", () => {
      const report = vm.validate(makeCtx({
        payload: makePayload({ frontend: { framework: "UNKNOWN", provider: "Vercel", buildCommand: "npm run build", outputDirectory: ".next" } }),
      }));
      expect(find(report, "FRONTEND_FRAMEWORK")?.severity).toBe("WARNING");
    });

    it("FRONTEND_FRAMEWORK — PASS (no-layer) when no frontend target and framework is sentinel", () => {
      const report = vm.validate(makeCtx({
        payload:      makePayload({ frontend: { framework: "UNKNOWN", provider: "none", buildCommand: "UNKNOWN", outputDirectory: "UNKNOWN" } }),
        targetResult: makeTargetResult({ frontend: null }),
      }));
      expect(find(report, "FRONTEND_FRAMEWORK")?.severity).toBe("PASS");
      expect(find(report, "FRONTEND_FRAMEWORK")?.title).toContain("No frontend layer");
    });

    it("FRONTEND_BUILD_CMD — PASS when build command is set", () => {
      expect(find(vm.validate(makeCtx()), "FRONTEND_BUILD_CMD")?.severity).toBe("PASS");
    });

    it("FRONTEND_BUILD_CMD — WARNING when missing and frontend target exists", () => {
      const report = vm.validate(makeCtx({
        payload: makePayload({ frontend: { framework: "Vite", provider: "Vercel", buildCommand: "UNKNOWN", outputDirectory: "dist" } }),
      }));
      expect(find(report, "FRONTEND_BUILD_CMD")?.severity).toBe("WARNING");
    });

    it("FRONTEND_OUTPUT_DIR — PASS when output dir set", () => {
      expect(find(vm.validate(makeCtx()), "FRONTEND_OUTPUT_DIR")?.severity).toBe("PASS");
    });

    it("FRONTEND_OUTPUT_DIR — PASS (optional) for Next.js even when output dir missing", () => {
      const report = vm.validate(makeCtx({
        payload: makePayload({ frontend: { framework: "Next.js", provider: "Vercel", buildCommand: "npm run build", outputDirectory: "UNKNOWN" } }),
      }));
      // Next.js auto-manages output — no warning needed
      expect(find(report, "FRONTEND_OUTPUT_DIR")?.severity).toBe("PASS");
      expect(find(report, "FRONTEND_OUTPUT_DIR")?.title).toContain("optional");
    });

    it("FRONTEND_OUTPUT_DIR — WARNING for Vite when output dir missing", () => {
      const report = vm.validate(makeCtx({
        payload: makePayload({ frontend: { framework: "Vite", provider: "Vercel", buildCommand: "vite build", outputDirectory: "UNKNOWN" } }),
      }));
      expect(find(report, "FRONTEND_OUTPUT_DIR")?.severity).toBe("WARNING");
    });

    it("FRONTEND_OUTPUT_DIR — WARNING for unknown framework when output dir missing", () => {
      const report = vm.validate(makeCtx({
        payload: makePayload({ frontend: { framework: "SvelteKit", provider: "Vercel", buildCommand: "npm run build", outputDirectory: "" } }),
      }));
      expect(find(report, "FRONTEND_OUTPUT_DIR")?.severity).toBe("WARNING");
    });
  });

  // ── 3. Backend ─────────────────────────────────────────────────────────────

  describe("backend validation", () => {
    it("BACKEND_RUNTIME — PASS when runtime is set", () => {
      expect(find(vm.validate(makeCtx()), "BACKEND_RUNTIME")?.severity).toBe("PASS");
    });

    it("BACKEND_RUNTIME — WARNING when runtime is UNKNOWN and backend target exists", () => {
      const report = vm.validate(makeCtx({
        payload: makePayload({ backend: { runtime: "UNKNOWN", framework: "Express", provider: "Render", startCommand: "node index.js", port: "3000" } }),
      }));
      expect(find(report, "BACKEND_RUNTIME")?.severity).toBe("WARNING");
    });

    it("BACKEND_RUNTIME — PASS (no-layer) when no backend target and runtime is sentinel", () => {
      const report = vm.validate(makeCtx({
        payload:      makePayload({ backend: { runtime: "UNKNOWN", framework: "", provider: "", startCommand: "", port: "" } }),
        targetResult: makeTargetResult({ backend: null }),
      }));
      expect(find(report, "BACKEND_RUNTIME")?.severity).toBe("PASS");
      expect(find(report, "BACKEND_RUNTIME")?.title).toContain("No backend layer");
    });

    it("BACKEND_START_CMD — PASS when start command is set", () => {
      expect(find(vm.validate(makeCtx()), "BACKEND_START_CMD")?.severity).toBe("PASS");
    });

    it("BACKEND_START_CMD — WARNING when missing and backend target exists", () => {
      const report = vm.validate(makeCtx({
        payload: makePayload({ backend: { runtime: "Node.js", framework: "Express", provider: "Render", startCommand: "UNKNOWN", port: "3000" } }),
      }));
      expect(find(report, "BACKEND_START_CMD")?.severity).toBe("WARNING");
      expect(find(report, "BACKEND_START_CMD")?.recommendation).toContain("Render");
    });
  });

  // ── 4. Database ────────────────────────────────────────────────────────────

  describe("database validation", () => {
    it("DB_PROVIDER — PASS when provider is PostgreSQL", () => {
      expect(find(vm.validate(makeCtx()), "DB_PROVIDER")?.severity).toBe("PASS");
    });

    it("DB_PROVIDER — PASS (no-layer) when provider is UNKNOWN/empty", () => {
      const report = vm.validate(makeCtx({
        payload: makePayload({ database: { provider: "UNKNOWN", orm: "", migrationTool: "" } }),
        targetResult: makeTargetResult({ database: null }),
      }));
      expect(find(report, "DB_PROVIDER")?.severity).toBe("PASS");
      expect(find(report, "DB_PROVIDER")?.title).toContain("No database layer");
    });

    it("DB_PROVIDER — WARNING when provider is not in known list and no target selected", () => {
      const report = vm.validate(makeCtx({
        payload:      makePayload({ database: { provider: "CassandraDB", orm: "", migrationTool: "" } }),
        targetResult: makeTargetResult({ database: null }),
      }));
      expect(find(report, "DB_PROVIDER")?.severity).toBe("WARNING");
      expect(find(report, "DB_PROVIDER")?.description).toContain("CassandraDB");
    });

    it("DB_ORM_COMPAT — PASS for Prisma + PostgreSQL", () => {
      const report = vm.validate(makeCtx({
        payload: makePayload({ database: { provider: "postgresql", orm: "Prisma", migrationTool: "prisma migrate" } }),
      }));
      expect(find(report, "DB_ORM_COMPAT")?.severity).toBe("PASS");
    });

    it("DB_ORM_COMPAT — WARNING for Mongoose + PostgreSQL (incompatible)", () => {
      const report = vm.validate(makeCtx({
        payload: makePayload({ database: { provider: "postgresql", orm: "Mongoose", migrationTool: "" } }),
      }));
      expect(find(report, "DB_ORM_COMPAT")?.severity).toBe("WARNING");
      expect(find(report, "DB_ORM_COMPAT")?.description).toContain("Mongoose");
    });

    it("DB_ORM_COMPAT — PASS for Mongoose + MongoDB (compatible)", () => {
      const report = vm.validate(makeCtx({
        payload:      makePayload({ database: { provider: "mongodb", orm: "Mongoose", migrationTool: "" } }),
        targetResult: makeTargetResult({ database: { provider: "MongoDB Atlas", reason: "detected", confidence: "high" } }),
      }));
      expect(find(report, "DB_ORM_COMPAT")?.severity).toBe("PASS");
    });

    it("DB_ORM_COMPAT — PASS (no ORM) when orm is empty", () => {
      const report = vm.validate(makeCtx({
        payload: makePayload({ database: { provider: "postgresql", orm: "", migrationTool: "" } }),
      }));
      expect(find(report, "DB_ORM_COMPAT")?.severity).toBe("PASS");
      expect(find(report, "DB_ORM_COMPAT")?.title).toContain("No ORM");
    });

    it("DB_ORM_COMPAT — PASS for unknown ORM (no false positive)", () => {
      const report = vm.validate(makeCtx({
        payload: makePayload({ database: { provider: "postgresql", orm: "Mikro-ORM", migrationTool: "" } }),
      }));
      expect(find(report, "DB_ORM_COMPAT")?.severity).toBe("PASS");
    });
  });

  // ── 5. Credentials ─────────────────────────────────────────────────────────

  describe("credential validation", () => {
    it("CRED_VERCEL — PASS when credential present", () => {
      expect(find(vm.validate(makeCtx({ hasVercelCred: true })), "CRED_VERCEL")?.severity).toBe("PASS");
    });

    it("CRED_VERCEL — WARNING when missing and frontend target exists", () => {
      const report = vm.validate(makeCtx({ hasVercelCred: false }));
      const item = find(report, "CRED_VERCEL");
      expect(item?.severity).toBe("WARNING");
      expect(item?.recommendation).toContain("Credential Vault");
    });

    it("CRED_VERCEL — PASS (not required) when no frontend target selected", () => {
      const report = vm.validate(makeCtx({
        hasVercelCred: false,
        targetResult:  makeTargetResult({ frontend: null }),
      }));
      expect(find(report, "CRED_VERCEL")?.severity).toBe("PASS");
      expect(find(report, "CRED_VERCEL")?.title).toContain("not required");
    });

    it("CRED_RENDER — PASS when credential present", () => {
      expect(find(vm.validate(makeCtx({ hasRenderCred: true })), "CRED_RENDER")?.severity).toBe("PASS");
    });

    it("CRED_RENDER — WARNING when missing and backend target exists", () => {
      const report = vm.validate(makeCtx({ hasRenderCred: false }));
      expect(find(report, "CRED_RENDER")?.severity).toBe("WARNING");
    });

    it("CRED_RENDER — PASS (not required) when no backend target selected", () => {
      const report = vm.validate(makeCtx({
        hasRenderCred: false,
        targetResult:  makeTargetResult({ backend: null }),
      }));
      expect(find(report, "CRED_RENDER")?.severity).toBe("PASS");
    });

    it("CRED_NEON — PASS when credential present", () => {
      expect(find(vm.validate(makeCtx({ hasNeonCred: true })), "CRED_NEON")?.severity).toBe("PASS");
    });

    it("CRED_NEON — WARNING when missing and database target is Neon", () => {
      const report = vm.validate(makeCtx({ hasNeonCred: false }));
      expect(find(report, "CRED_NEON")?.severity).toBe("WARNING");
    });

    it("CRED_NEON — PASS (not required) when database target is not Neon", () => {
      const report = vm.validate(makeCtx({
        hasNeonCred:  false,
        targetResult: makeTargetResult({ database: { provider: "MongoDB Atlas", reason: "detected", confidence: "high" } }),
      }));
      expect(find(report, "CRED_NEON")?.severity).toBe("PASS");
    });
  });

  // ── 6. Environment ─────────────────────────────────────────────────────────

  describe("environment validation", () => {
    it("ENV_MISSING_REQUIRED — PASS when missingRequirements is empty", () => {
      expect(find(vm.validate(makeCtx()), "ENV_MISSING_REQUIRED")?.severity).toBe("PASS");
    });

    it("ENV_MISSING_REQUIRED — WARNING when payload has missing requirements", () => {
      const report = vm.validate(makeCtx({
        payload: makePayload({ missingRequirements: ["buildCommand", "outputDirectory"], status: "INCOMPLETE" }),
      }));
      const item = find(report, "ENV_MISSING_REQUIRED");
      expect(item?.severity).toBe("WARNING");
      expect(item?.description).toContain("buildCommand");
      expect(item?.description).toContain("outputDirectory");
    });

    it("ENV_PLACEHOLDER_VALUES — PASS when no placeholder values exist", () => {
      expect(find(vm.validate(makeCtx()), "ENV_PLACEHOLDER_VALUES")?.severity).toBe("PASS");
    });

    it("ENV_PLACEHOLDER_VALUES — WARNING when env var contains 'todo'", () => {
      const report = vm.validate(makeCtx({
        payload: makePayload({ environment: { API_KEY: "todo_replace_this", NODE_ENV: "production" } }),
      }));
      const item = find(report, "ENV_PLACEHOLDER_VALUES");
      expect(item?.severity).toBe("WARNING");
      expect(item?.description).toContain("API_KEY");
    });

    it("ENV_PLACEHOLDER_VALUES — WARNING when env var contains 'your_' pattern", () => {
      const report = vm.validate(makeCtx({
        payload: makePayload({ environment: { SECRET: "your_secret_here" } }),
      }));
      expect(find(report, "ENV_PLACEHOLDER_VALUES")?.severity).toBe("WARNING");
    });

    it("ENV_PLACEHOLDER_VALUES — WARNING when env var contains 'changeme'", () => {
      const report = vm.validate(makeCtx({
        payload: makePayload({ environment: { DB_PASS: "changeme" } }),
      }));
      expect(find(report, "ENV_PLACEHOLDER_VALUES")?.severity).toBe("WARNING");
    });

    it("ENV_INVALID_CONFIG — PASS when no sentinel env values", () => {
      expect(find(vm.validate(makeCtx()), "ENV_INVALID_CONFIG")?.severity).toBe("PASS");
    });

    it("ENV_INVALID_CONFIG — WARNING when env var has DETECTED value", () => {
      const report = vm.validate(makeCtx({
        payload: makePayload({ environment: { API_URL: "DETECTED", NODE_ENV: "production" } }),
      }));
      const item = find(report, "ENV_INVALID_CONFIG");
      expect(item?.severity).toBe("WARNING");
      expect(item?.description).toContain("API_URL");
    });

    it("ENV_INVALID_CONFIG — WARNING when env var has UNKNOWN value", () => {
      const report = vm.validate(makeCtx({
        payload: makePayload({ environment: { DB_URL: "UNKNOWN" } }),
      }));
      expect(find(report, "ENV_INVALID_CONFIG")?.severity).toBe("WARNING");
    });

    it("ENV_INVALID_CONFIG — counts multiple sentinel vars correctly", () => {
      const report = vm.validate(makeCtx({
        payload: makePayload({ environment: { A: "UNKNOWN", B: "DETECTED", C: "real-value" } }),
      }));
      const item = find(report, "ENV_INVALID_CONFIG");
      expect(item?.severity).toBe("WARNING");
      expect(item?.title).toContain("2");
    });
  });

  // ── 7. Deployment ──────────────────────────────────────────────────────────

  describe("deployment validation", () => {
    it("DEPLOY_TARGET_SELECTED — PASS when at least one target selected", () => {
      expect(find(vm.validate(makeCtx()), "DEPLOY_TARGET_SELECTED")?.severity).toBe("PASS");
    });

    it("DEPLOY_TARGET_SELECTED — FAIL when no targets at all (payload present)", () => {
      const report = vm.validate(makeCtx({
        targetResult: { frontend: null, backend: null, database: null, selectionSummary: "no targets selected" },
      }));
      const item = find(report, "DEPLOY_TARGET_SELECTED");
      expect(item?.severity).toBe("FAIL");
      expect(item?.recommendation).toBeTruthy();
    });

    it("DEPLOY_TARGET_SELECTED — PASS when only frontend target (backend/db null)", () => {
      const report = vm.validate(makeCtx({
        targetResult: makeTargetResult({ backend: null, database: null }),
      }));
      expect(find(report, "DEPLOY_TARGET_SELECTED")?.severity).toBe("PASS");
    });

    it("DEPLOY_PAYLOAD_CONSISTENCY — PASS when payload status is READY", () => {
      expect(find(vm.validate(makeCtx()), "DEPLOY_PAYLOAD_CONSISTENCY")?.severity).toBe("PASS");
    });

    it("DEPLOY_PAYLOAD_CONSISTENCY — WARNING when payload status is INCOMPLETE", () => {
      const report = vm.validate(makeCtx({
        payload: makePayload({ status: "INCOMPLETE", missingRequirements: ["startCommand"] }),
      }));
      const item = find(report, "DEPLOY_PAYLOAD_CONSISTENCY");
      expect(item?.severity).toBe("WARNING");
      expect(item?.description).toContain("startCommand");
    });

    it("DEPLOY_PAYLOAD_CONSISTENCY — WARNING (no listed items) when INCOMPLETE with empty requirements", () => {
      const report = vm.validate(makeCtx({
        payload: makePayload({ status: "INCOMPLETE", missingRequirements: [] }),
      }));
      expect(find(report, "DEPLOY_PAYLOAD_CONSISTENCY")?.severity).toBe("WARNING");
    });
  });

  // ── 8. shouldHalt behaviour ────────────────────────────────────────────────

  describe("shouldHalt and failure counting", () => {
    it("shouldHalt is false when all checks pass", () => {
      expect(vm.validate(makeCtx()).shouldHalt).toBe(false);
    });

    it("shouldHalt is true when DEPLOY_TARGET_SELECTED is FAIL", () => {
      const report = vm.validate(makeCtx({
        targetResult: { frontend: null, backend: null, database: null, selectionSummary: "no targets selected" },
      }));
      expect(report.shouldHalt).toBe(true);
      expect(report.failures).toBe(1);
    });

    it("shouldHalt is false even with multiple WARNINGs", () => {
      const report = vm.validate(makeCtx({
        hasRepo:       false,
        hasVercelCred: false,
        hasRenderCred: false,
        payload: makePayload({
          status: "INCOMPLETE",
          missingRequirements: ["buildCommand"],
          frontend: { framework: "UNKNOWN", provider: "Vercel", buildCommand: "UNKNOWN", outputDirectory: "" },
          environment: { KEY: "DETECTED" },
        }),
      }));
      expect(report.shouldHalt).toBe(false);
      expect(report.warnings).toBeGreaterThan(0);
      expect(report.failures).toBe(0);
    });

    it("report counts are consistent with items array", () => {
      const report = vm.validate(makeCtx({
        hasRepo:       false,
        hasVercelCred: false,
        targetResult: { frontend: null, backend: null, database: null, selectionSummary: "none" },
      }));
      const passCount = report.items.filter((i) => i.severity === "PASS").length;
      const warnCount = report.items.filter((i) => i.severity === "WARNING").length;
      const failCount = report.items.filter((i) => i.severity === "FAIL").length;
      expect(report.passed).toBe(passCount);
      expect(report.warnings).toBe(warnCount);
      expect(report.failures).toBe(failCount);
    });
  });

  // ── 9. Item shape ──────────────────────────────────────────────────────────

  describe("item shape invariants", () => {
    it("every item has a non-empty code, title, and description", () => {
      const report = vm.validate(makeCtx());
      for (const item of report.items) {
        expect(item.code,        `code for ${item.code}`).toBeTruthy();
        expect(item.title,       `title for ${item.code}`).toBeTruthy();
        expect(item.description, `description for ${item.code}`).toBeTruthy();
      }
    });

    it("PASS items have empty recommendation strings", () => {
      const report = vm.validate(makeCtx());
      const passItems = report.items.filter((i) => i.severity === "PASS");
      for (const item of passItems) {
        expect(item.recommendation, `recommendation for PASS item ${item.code}`).toBe("");
      }
    });

    it("WARNING and FAIL items have non-empty recommendations", () => {
      const report = vm.validate(makeCtx({
        hasRepo:       false,
        hasVercelCred: false,
        targetResult: { frontend: null, backend: null, database: null, selectionSummary: "none" },
      }));
      const negativeItems = report.items.filter((i) => i.severity !== "PASS");
      for (const item of negativeItems) {
        expect(item.recommendation, `recommendation for ${item.severity} item ${item.code}`).toBeTruthy();
      }
    });

    it("codes are unique within a single report", () => {
      const report = vm.validate(makeCtx());
      const codes  = report.items.map((i) => i.code);
      const unique = new Set(codes);
      expect(unique.size).toBe(codes.length);
    });
  });
});
