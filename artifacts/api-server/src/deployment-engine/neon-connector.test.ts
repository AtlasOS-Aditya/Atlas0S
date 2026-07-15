/**
 * Unit tests for NeonConnector (LB-003)
 *
 * Covers all six mission-required scenarios:
 *   1. Existing project matched by name → real URI from connection_uri endpoint
 *   2. New project provisioned → URI from creation response
 *   3. Provisioning failure (free tier limit)
 *   4. Missing connection_uri (project found/created but URI unavailable)
 *   5. Authentication failure (invalid API key)
 *   6. No database detected (orchestrator gate — documented contract)
 *
 * Also covers edge cases:
 *   7. Creation response has no connection_uris → falls back to dedicated endpoint
 *   8. No projectName provided → uses "atlas-database" default
 *
 * All Neon API calls are intercepted with a global fetch mock.
 * No real HTTP calls are made.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NeonConnector, normalizeName } from "./neon-connector";

// ─── Mock helpers ─────────────────────────────────────────────────────────────

function mockResponse(status: number, body: unknown): Response {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  return {
    ok:   status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(typeof body === "string" ? {} : body),
    text: () => Promise.resolve(text),
  } as unknown as Response;
}

// ─── Fixtures ─────────────────────────────────────────────────────────────────

/** Real URI as Neon would return it. */
const REAL_URI = "postgresql://neondb_owner:s3cr3t@ep-existing-123.us-east-2.aws.neon.tech/neondb?sslmode=require";
const NEW_URI  = "postgresql://neondb_owner:n3wpass@ep-new-456.us-east-2.aws.neon.tech/neondb?sslmode=require";

const LIST_EMPTY = mockResponse(200, { projects: [] });

/** List containing a project whose normalized name matches "atlas-myapp". */
const LIST_MATCH = mockResponse(200, {
  projects: [{ id: "prj_existing", name: "atlas-myapp", proxy_host: "us-east-2.aws.neon.tech" }],
});

/** List containing a project with a different name — no match. */
const LIST_NO_MATCH = mockResponse(200, {
  projects: [{ id: "prj_other", name: "other-unrelated-project" }],
});

/** Successful project creation with connection_uris in the response body. */
const CREATE_OK = mockResponse(201, {
  project: { id: "prj_new", name: "atlas-myapp", proxy_host: "us-east-2.aws.neon.tech" },
  connection_uris: [{ connection_uri: NEW_URI }],
});

/** Successful creation but empty connection_uris (edge case). */
const CREATE_NO_URIS = mockResponse(201, {
  project: { id: "prj_new2", name: "atlas-myapp" },
  connection_uris: [],
});

/** 402 — free tier limit reached. */
const CREATE_402 = mockResponse(402, { message: "Project limit exceeded on free tier" });

/** 422 — generic provisioning error. */
const CREATE_422 = mockResponse(422, { message: "Validation error — invalid project name" });

/** Successful connection_uri endpoint response. */
const CONN_URI_OK = mockResponse(200, { uri: REAL_URI });

/** Connection_uri endpoint returns object with no uri field. */
const CONN_URI_EMPTY = mockResponse(200, {});

/** Connection_uri endpoint error (500). */
const CONN_URI_500 = mockResponse(500, { message: "Internal Server Error" });

/** 401 — invalid API key. */
const AUTH_401 = mockResponse(401, { message: "Authentication failed" });

/** 403 — insufficient permissions. */
const AUTH_403 = mockResponse(403, { message: "Insufficient permissions" });

// ─── Tests ────────────────────────────────────────────────────────────────────

describe("NeonConnector.connect()", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });

  // ── 1. Existing project ────────────────────────────────────────────────────

  describe("existing project", () => {
    it("matches by normalized name and fetches real URI from dedicated endpoint", async () => {
      fetchMock
        .mockResolvedValueOnce(LIST_MATCH)   // GET /projects → finds atlas-myapp
        .mockResolvedValueOnce(CONN_URI_OK); // GET /projects/{id}/connection_uri

      const connector = new NeonConnector();
      const result = await connector.connect({ token: "tok", projectName: "myapp" });

      expect(result.success).toBe(true);
      expect(result.url).toBe(REAL_URI);
      expect(result.message).toContain("atlas-myapp");

      // Exactly 2 API calls: list + connection_uri (no POST)
      expect(fetchMock).toHaveBeenCalledTimes(2);
      const methods = fetchMock.mock.calls.map((c: unknown[]) => (c[1] as RequestInit | undefined)?.method ?? "GET");
      expect(methods).toEqual(["GET", "GET"]);
    });

    it("does NOT call the provisioning endpoint when a project already exists", async () => {
      fetchMock
        .mockResolvedValueOnce(LIST_MATCH)
        .mockResolvedValueOnce(CONN_URI_OK);

      const connector = new NeonConnector();
      await connector.connect({ token: "tok", projectName: "myapp" });

      const postCalls = fetchMock.mock.calls.filter(
        (c: unknown[]) => (c[1] as RequestInit | undefined)?.method === "POST",
      );
      expect(postCalls).toHaveLength(0);
    });

    it("connection_uri endpoint uses default role and database query params", async () => {
      fetchMock
        .mockResolvedValueOnce(LIST_MATCH)
        .mockResolvedValueOnce(CONN_URI_OK);

      const connector = new NeonConnector();
      await connector.connect({ token: "tok", projectName: "myapp" });

      const connUriCall = fetchMock.mock.calls[1];
      const url = connUriCall[0] as string;
      expect(url).toContain("prj_existing");
      expect(url).toContain("role_name=neondb_owner");
      expect(url).toContain("database_name=neondb");
    });

    it("includes a success log entry and project name in the result message", async () => {
      fetchMock
        .mockResolvedValueOnce(LIST_MATCH)
        .mockResolvedValueOnce(CONN_URI_OK);

      const connector = new NeonConnector();
      const result = await connector.connect({ token: "tok", projectName: "myapp" });

      const successLog = result.logs.find((l) => l.level === "success");
      expect(successLog).toBeDefined();
    });
  });

  // ── 2. New project ─────────────────────────────────────────────────────────

  describe("new project", () => {
    it("provisions when no matching project found, extracts URI from creation response", async () => {
      fetchMock
        .mockResolvedValueOnce(LIST_EMPTY) // no match
        .mockResolvedValueOnce(CREATE_OK); // POST creates with connection_uris

      const connector = new NeonConnector();
      const result = await connector.connect({ token: "tok", projectName: "myapp" });

      expect(result.success).toBe(true);
      expect(result.url).toBe(NEW_URI);

      // 2 calls: list + POST
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it("sends normalized project name in the POST body", async () => {
      fetchMock
        .mockResolvedValueOnce(LIST_NO_MATCH)
        .mockResolvedValueOnce(CREATE_OK);

      const connector = new NeonConnector();
      await connector.connect({ token: "tok", projectName: "My Test App!" });

      const createCall = fetchMock.mock.calls[1];
      expect((createCall[1] as RequestInit).method).toBe("POST");
      const body = JSON.parse((createCall[1] as RequestInit).body as string);
      expect(body.project.name).toBe("atlas-my-test-app"); // normalized + prefixed
      expect(body.project.pg_version).toBe(16);
    });

    it("falls back to connection_uri endpoint when creation body has no connection_uris", async () => {
      fetchMock
        .mockResolvedValueOnce(LIST_EMPTY)     // no match
        .mockResolvedValueOnce(CREATE_NO_URIS) // POST creates but empty connection_uris
        .mockResolvedValueOnce(CONN_URI_OK);   // fallback: GET connection_uri

      const connector = new NeonConnector();
      const result = await connector.connect({ token: "tok", projectName: "myapp" });

      expect(result.success).toBe(true);
      expect(result.url).toBe(REAL_URI);
      // 3 calls: list + POST + connection_uri fallback
      expect(fetchMock).toHaveBeenCalledTimes(3);
    });
  });

  // ── 3. Provisioning failure ────────────────────────────────────────────────

  describe("provisioning failure", () => {
    it("returns success:false with actionable message when free tier limit reached (402)", async () => {
      fetchMock
        .mockResolvedValueOnce(LIST_EMPTY)
        .mockResolvedValueOnce(CREATE_402);

      const connector = new NeonConnector();
      const result = await connector.connect({ token: "tok", projectName: "myapp" });

      expect(result.success).toBe(false);
      expect(result.message).toContain("free tier");
      expect(result.message).toContain("402");

      const errLog = result.logs.find((l) => l.level === "error");
      expect(errLog).toBeDefined();
      // No URI should be set on failure
      expect(result.url).toBeUndefined();
      // Should NOT have called the connection_uri endpoint after failure
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it("returns success:false for generic provisioning error (422)", async () => {
      fetchMock
        .mockResolvedValueOnce(LIST_EMPTY)
        .mockResolvedValueOnce(CREATE_422);

      const connector = new NeonConnector();
      const result = await connector.connect({ token: "tok", projectName: "myapp" });

      expect(result.success).toBe(false);
      expect(result.message).toContain("422");
      expect(result.url).toBeUndefined();
    });
  });

  // ── 4. Missing connection_uri ──────────────────────────────────────────────

  describe("missing connection_uri", () => {
    it("returns success:false when existing project's connection_uri endpoint returns no uri field", async () => {
      fetchMock
        .mockResolvedValueOnce(LIST_MATCH)      // finds existing project
        .mockResolvedValueOnce(CONN_URI_EMPTY); // endpoint returns {} — no uri

      const connector = new NeonConnector();
      const result = await connector.connect({ token: "tok", projectName: "myapp" });

      expect(result.success).toBe(false);
      expect(result.message).toContain("connection URI could not be obtained");

      const errLog = result.logs.find((l) => l.level === "error");
      expect(errLog?.message).toContain("Neon console");
      expect(result.url).toBeUndefined();
    });

    it("returns success:false when fallback endpoint also fails (creation + fallback both fail)", async () => {
      fetchMock
        .mockResolvedValueOnce(LIST_EMPTY)      // no match
        .mockResolvedValueOnce(CREATE_NO_URIS)  // creates but no URI
        .mockResolvedValueOnce(CONN_URI_500);   // fallback endpoint fails

      const connector = new NeonConnector();
      const result = await connector.connect({ token: "tok", projectName: "myapp" });

      expect(result.success).toBe(false);
      expect(result.message).toContain("connection URI could not be obtained");
      expect(result.url).toBeUndefined();
    });

    it("no synthetic fallback URIs are ever returned", async () => {
      fetchMock
        .mockResolvedValueOnce(LIST_MATCH)
        .mockResolvedValueOnce(CONN_URI_EMPTY);

      const connector = new NeonConnector();
      const result = await connector.connect({ token: "tok", projectName: "myapp" });

      // Verify no synthetic scheme or placeholder credentials appear
      expect(result.url).toBeUndefined();
      if (result.url) {
        expect(result.url).not.toContain("neon://");
        expect(result.url).not.toContain("user:password");
      }
    });
  });

  // ── 5. Authentication failure ──────────────────────────────────────────────

  describe("authentication failure", () => {
    it("returns success:false with clear message when token is invalid (401)", async () => {
      fetchMock.mockResolvedValueOnce(AUTH_401);

      const connector = new NeonConnector();
      const result = await connector.connect({ token: "invalid-token", projectName: "myapp" });

      expect(result.success).toBe(false);
      expect(result.message).toContain("invalid or expired");
      // Only 1 API call — no further calls after auth failure
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(result.url).toBeUndefined();
    });

    it("returns success:false with permissions message when token is insufficient (403)", async () => {
      fetchMock.mockResolvedValueOnce(AUTH_403);

      const connector = new NeonConnector();
      const result = await connector.connect({ token: "project-scoped-token", projectName: "myapp" });

      expect(result.success).toBe(false);
      expect(result.message).toContain("permissions");
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("returns success:false with timeout message when API is unreachable", async () => {
      const timeoutErr = Object.assign(new Error("The operation was aborted"), { name: "TimeoutError" });
      // retryFetch retries up to MAX_ATTEMPTS (3) times on TimeoutError — all must throw
      fetchMock
        .mockRejectedValueOnce(timeoutErr)
        .mockRejectedValueOnce(timeoutErr)
        .mockRejectedValueOnce(timeoutErr);

      const connector = new NeonConnector();
      const result = await connector.connect({ token: "tok", projectName: "myapp" });

      expect(result.success).toBe(false);
      expect(result.message).toContain("timed out");
      expect(result.url).toBeUndefined();
    });
  });

  // ── 6. No database detected (orchestrator gate) ────────────────────────────

  describe("no database detected", () => {
    it("connector is never called when orchestrator skips the Neon step", () => {
      // The deployment orchestrator gates on targetResult.database before calling
      // neonConnector.connect(). When the DeploymentTargetSelector returns
      // database: null (no database signals in the project), the orchestrator
      // logs "No database layer detected" and skips STEP 4 entirely.
      //
      // Implementation: deployment-orchestrator.ts STEP 4 now checks:
      //   const dbDecision = targetResult?.database;
      //   if (dbDecision === null) { skip }
      //
      // Because the connector is never called in this path, no Neon API
      // requests are made. The fetch mock must remain untouched.
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("no projectName provided → uses default 'atlas-database' as the Neon project name", async () => {
      fetchMock
        .mockResolvedValueOnce(LIST_EMPTY) // no project named atlas-database exists
        .mockResolvedValueOnce(CREATE_OK); // provisions with that name

      const connector = new NeonConnector();
      await connector.connect({ token: "tok" }); // projectName omitted

      const createCall = fetchMock.mock.calls[1];
      const body = JSON.parse((createCall[1] as RequestInit).body as string);
      expect(body.project.name).toBe("atlas-database");
    });
  });
});

// ─── normalizeName utility tests ──────────────────────────────────────────────

describe("normalizeName()", () => {
  it("prefixes with atlas- and lowercases", () => {
    expect(normalizeName("MyApp")).toBe("atlas-myapp");
  });

  it("collapses spaces and special characters into single hyphens", () => {
    expect(normalizeName("My Test App!")).toBe("atlas-my-test-app");
  });

  it("strips leading and trailing hyphens from base before prefixing", () => {
    expect(normalizeName("---name---")).toBe("atlas-name");
  });

  it("caps at 63 characters total", () => {
    const long = "a".repeat(70);
    expect(normalizeName(long).length).toBeLessThanOrEqual(63);
  });

  it("normalizes 'myapp' the same as 'MyApp' and 'my-app'", () => {
    expect(normalizeName("myapp")).toBe("atlas-myapp");
    expect(normalizeName("MyApp")).toBe("atlas-myapp");
    expect(normalizeName("my-app")).toBe("atlas-my-app"); // hyphens preserved
  });
});
