/**
 * Unit tests for the provider retry utility — H-004
 *
 * fetch and delays are fully injected — no real network calls, no real waits.
 */
import { describe, it, expect, vi } from "vitest";
import {
  retryFetch,
  RETRY_DELAYS,
  MAX_ATTEMPTS,
  RETRYABLE_STATUSES,
} from "./provider-retry";

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const NO_DELAY: readonly number[] = [0, 0];
const TEST_URL = "https://api.example.com/resource";

/** Build a minimal Response-like object that satisfies the tests. */
function mockRes(status: number): Response {
  return { status, ok: status >= 200 && status < 300 } as Response;
}

/** Build a TimeoutError — what AbortSignal.timeout() fires. */
function timeoutError(): Error {
  const e = new Error("The operation was aborted due to timeout");
  e.name = "TimeoutError";
  return e;
}

/** Build a connection-reset error. */
function connResetError(): Error {
  return new Error("read ECONNRESET");
}

/** Build a fetch-failed error (Node undici). */
function fetchFailedError(): Error {
  return new Error("fetch failed");
}

/** Build a base set of RetryOptions with spied warn. */
function makeOpts(extraWarn?: (msg: string) => void) {
  const warn = vi.fn(extraWarn ?? (() => {}));
  return {
    opts: { provider: "TestProvider", warn, timeoutMs: 100 },
    warn,
  };
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe("retryFetch", () => {

  // ── Constants ───────────────────────────────────────────────────────────────

  it("MAX_ATTEMPTS is 3", () => {
    expect(MAX_ATTEMPTS).toBe(3);
  });

  it("RETRY_DELAYS has exactly 2 entries (one per inter-attempt gap)", () => {
    expect(RETRY_DELAYS).toHaveLength(2);
  });

  it("RETRY_DELAYS are 1 s then 2 s", () => {
    expect(RETRY_DELAYS[0]).toBe(1_000);
    expect(RETRY_DELAYS[1]).toBe(2_000);
  });

  it("RETRYABLE_STATUSES contains 429, 502, 503, 504", () => {
    expect(RETRYABLE_STATUSES.has(429)).toBe(true);
    expect(RETRYABLE_STATUSES.has(502)).toBe(true);
    expect(RETRYABLE_STATUSES.has(503)).toBe(true);
    expect(RETRYABLE_STATUSES.has(504)).toBe(true);
  });

  it("RETRYABLE_STATUSES does not contain 400, 401, 403, 404, 422", () => {
    for (const s of [400, 401, 403, 404, 422]) {
      expect(RETRYABLE_STATUSES.has(s)).toBe(false);
    }
  });

  // ── Happy path ──────────────────────────────────────────────────────────────

  it("returns the response immediately on first-attempt success", async () => {
    const { opts } = makeOpts();
    const mockFetch = vi.fn().mockResolvedValue(mockRes(200));
    const res = await retryFetch(TEST_URL, {}, opts, mockFetch, NO_DELAY);
    expect(res.status).toBe(200);
    expect(mockFetch).toHaveBeenCalledOnce();
  });

  it("does not call warn when the first attempt succeeds", async () => {
    const { opts, warn } = makeOpts();
    const mockFetch = vi.fn().mockResolvedValue(mockRes(200));
    await retryFetch(TEST_URL, {}, opts, mockFetch, NO_DELAY);
    expect(warn).not.toHaveBeenCalled();
  });

  it("passes url and init fields (except signal) to the underlying fetch", async () => {
    const { opts } = makeOpts();
    const mockFetch = vi.fn().mockResolvedValue(mockRes(200));
    const init = { method: "POST", headers: { "X-Custom": "1" }, body: "data" };
    await retryFetch(TEST_URL, init, opts, mockFetch, NO_DELAY);
    const [calledUrl, calledInit] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(calledUrl).toBe(TEST_URL);
    expect(calledInit.method).toBe("POST");
    expect((calledInit.headers as Record<string, string>)["X-Custom"]).toBe("1");
    expect(calledInit.body).toBe("data");
  });

  it("always injects a signal even when init has no signal field", async () => {
    const { opts } = makeOpts();
    const mockFetch = vi.fn().mockResolvedValue(mockRes(200));
    await retryFetch(TEST_URL, {}, opts, mockFetch, NO_DELAY);
    const [, calledInit] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(calledInit.signal).toBeDefined();
  });

  // ── Retry on 429 ────────────────────────────────────────────────────────────

  it("retries on HTTP 429 and returns the successful second response", async () => {
    const { opts } = makeOpts();
    const mockFetch = vi.fn()
      .mockResolvedValueOnce(mockRes(429))
      .mockResolvedValueOnce(mockRes(200));
    const res = await retryFetch(TEST_URL, {}, opts, mockFetch, NO_DELAY);
    expect(res.status).toBe(200);
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it("calls warn once when retrying a 429", async () => {
    const { opts, warn } = makeOpts();
    const mockFetch = vi.fn()
      .mockResolvedValueOnce(mockRes(429))
      .mockResolvedValueOnce(mockRes(200));
    await retryFetch(TEST_URL, {}, opts, mockFetch, NO_DELAY);
    expect(warn).toHaveBeenCalledOnce();
  });

  it("warn message includes the HTTP status for a 429", async () => {
    const { opts, warn } = makeOpts();
    const mockFetch = vi.fn()
      .mockResolvedValueOnce(mockRes(429))
      .mockResolvedValueOnce(mockRes(200));
    await retryFetch(TEST_URL, {}, opts, mockFetch, NO_DELAY);
    expect(warn.mock.calls[0][0]).toContain("429");
  });

  it("warn message includes the provider name", async () => {
    const { opts, warn } = makeOpts();
    const mockFetch = vi.fn()
      .mockResolvedValueOnce(mockRes(503))
      .mockResolvedValueOnce(mockRes(200));
    await retryFetch(TEST_URL, {}, opts, mockFetch, NO_DELAY);
    expect(warn.mock.calls[0][0]).toContain("TestProvider");
  });

  it("warn message includes the attempt count", async () => {
    const { opts, warn } = makeOpts();
    const mockFetch = vi.fn()
      .mockResolvedValueOnce(mockRes(503))
      .mockResolvedValueOnce(mockRes(200));
    await retryFetch(TEST_URL, {}, opts, mockFetch, NO_DELAY);
    expect(warn.mock.calls[0][0]).toMatch(/attempt 1\//);
  });

  // ── Retry on 503 ────────────────────────────────────────────────────────────

  it("retries on HTTP 503", async () => {
    const { opts } = makeOpts();
    const mockFetch = vi.fn()
      .mockResolvedValueOnce(mockRes(503))
      .mockResolvedValueOnce(mockRes(201));
    const res = await retryFetch(TEST_URL, {}, opts, mockFetch, NO_DELAY);
    expect(res.status).toBe(201);
  });

  // ── Retry on 502 and 504 ─────────────────────────────────────────────────────

  it("retries on HTTP 502", async () => {
    const { opts } = makeOpts();
    const mockFetch = vi.fn()
      .mockResolvedValueOnce(mockRes(502))
      .mockResolvedValueOnce(mockRes(200));
    const res = await retryFetch(TEST_URL, {}, opts, mockFetch, NO_DELAY);
    expect(res.status).toBe(200);
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it("retries on HTTP 504", async () => {
    const { opts } = makeOpts();
    const mockFetch = vi.fn()
      .mockResolvedValueOnce(mockRes(504))
      .mockResolvedValueOnce(mockRes(200));
    const res = await retryFetch(TEST_URL, {}, opts, mockFetch, NO_DELAY);
    expect(res.status).toBe(200);
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  // ── Retry on network timeout ─────────────────────────────────────────────────

  it("retries on TimeoutError and returns the successful second response", async () => {
    const { opts } = makeOpts();
    const mockFetch = vi.fn()
      .mockRejectedValueOnce(timeoutError())
      .mockResolvedValueOnce(mockRes(200));
    const res = await retryFetch(TEST_URL, {}, opts, mockFetch, NO_DELAY);
    expect(res.status).toBe(200);
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it("calls warn once when retrying a TimeoutError", async () => {
    const { opts, warn } = makeOpts();
    const mockFetch = vi.fn()
      .mockRejectedValueOnce(timeoutError())
      .mockResolvedValueOnce(mockRes(200));
    await retryFetch(TEST_URL, {}, opts, mockFetch, NO_DELAY);
    expect(warn).toHaveBeenCalledOnce();
  });

  it("warn message contains 'TimeoutError' for a timeout", async () => {
    const { opts, warn } = makeOpts();
    const mockFetch = vi.fn()
      .mockRejectedValueOnce(timeoutError())
      .mockResolvedValueOnce(mockRes(200));
    await retryFetch(TEST_URL, {}, opts, mockFetch, NO_DELAY);
    expect(warn.mock.calls[0][0]).toContain("TimeoutError");
  });

  it("retries on ECONNRESET", async () => {
    const { opts } = makeOpts();
    const mockFetch = vi.fn()
      .mockRejectedValueOnce(connResetError())
      .mockResolvedValueOnce(mockRes(200));
    const res = await retryFetch(TEST_URL, {}, opts, mockFetch, NO_DELAY);
    expect(res.status).toBe(200);
  });

  it("retries on fetch-failed error", async () => {
    const { opts } = makeOpts();
    const mockFetch = vi.fn()
      .mockRejectedValueOnce(fetchFailedError())
      .mockResolvedValueOnce(mockRes(200));
    const res = await retryFetch(TEST_URL, {}, opts, mockFetch, NO_DELAY);
    expect(res.status).toBe(200);
  });

  // ── Stops after max attempts ─────────────────────────────────────────────────

  it("makes exactly MAX_ATTEMPTS calls when all return retryable statuses", async () => {
    const { opts } = makeOpts();
    const mockFetch = vi.fn().mockResolvedValue(mockRes(503));
    await retryFetch(TEST_URL, {}, opts, mockFetch, NO_DELAY);
    expect(mockFetch).toHaveBeenCalledTimes(MAX_ATTEMPTS);
  });

  it("returns the final retryable response after exhausting all attempts", async () => {
    const { opts } = makeOpts();
    const mockFetch = vi.fn().mockResolvedValue(mockRes(503));
    const res = await retryFetch(TEST_URL, {}, opts, mockFetch, NO_DELAY);
    expect(res.status).toBe(503);
  });

  it("calls warn exactly MAX_ATTEMPTS - 1 times when all attempts return 429", async () => {
    const { opts, warn } = makeOpts();
    const mockFetch = vi.fn().mockResolvedValue(mockRes(429));
    await retryFetch(TEST_URL, {}, opts, mockFetch, NO_DELAY);
    expect(warn).toHaveBeenCalledTimes(MAX_ATTEMPTS - 1);
  });

  it("throws after exhausting all attempts when all throw TimeoutError", async () => {
    const { opts } = makeOpts();
    const mockFetch = vi.fn().mockRejectedValue(timeoutError());
    await expect(retryFetch(TEST_URL, {}, opts, mockFetch, NO_DELAY)).rejects.toThrow();
  });

  it("the thrown error on timeout exhaustion is the last TimeoutError", async () => {
    const { opts } = makeOpts();
    const err = timeoutError();
    const mockFetch = vi.fn().mockRejectedValue(err);
    await expect(retryFetch(TEST_URL, {}, opts, mockFetch, NO_DELAY)).rejects.toMatchObject({
      name: "TimeoutError",
    });
  });

  it("succeeds on the third (final) attempt after two 503s", async () => {
    const { opts } = makeOpts();
    const mockFetch = vi.fn()
      .mockResolvedValueOnce(mockRes(503))
      .mockResolvedValueOnce(mockRes(503))
      .mockResolvedValueOnce(mockRes(200));
    const res = await retryFetch(TEST_URL, {}, opts, mockFetch, NO_DELAY);
    expect(res.status).toBe(200);
    expect(mockFetch).toHaveBeenCalledTimes(3);
  });

  // ── Does not retry authentication failures ───────────────────────────────────

  it("does not retry HTTP 401 — returns immediately after the first attempt", async () => {
    const { opts, warn } = makeOpts();
    const mockFetch = vi.fn().mockResolvedValue(mockRes(401));
    const res = await retryFetch(TEST_URL, {}, opts, mockFetch, NO_DELAY);
    expect(res.status).toBe(401);
    expect(mockFetch).toHaveBeenCalledOnce();
    expect(warn).not.toHaveBeenCalled();
  });

  it("does not retry HTTP 403 — returns immediately", async () => {
    const { opts, warn } = makeOpts();
    const mockFetch = vi.fn().mockResolvedValue(mockRes(403));
    const res = await retryFetch(TEST_URL, {}, opts, mockFetch, NO_DELAY);
    expect(res.status).toBe(403);
    expect(mockFetch).toHaveBeenCalledOnce();
    expect(warn).not.toHaveBeenCalled();
  });

  // ── Does not retry validation failures ──────────────────────────────────────

  it("does not retry HTTP 422 — returns immediately after the first attempt", async () => {
    const { opts, warn } = makeOpts();
    const mockFetch = vi.fn().mockResolvedValue(mockRes(422));
    const res = await retryFetch(TEST_URL, {}, opts, mockFetch, NO_DELAY);
    expect(res.status).toBe(422);
    expect(mockFetch).toHaveBeenCalledOnce();
    expect(warn).not.toHaveBeenCalled();
  });

  it("does not retry HTTP 400 — returns immediately", async () => {
    const { opts, warn } = makeOpts();
    const mockFetch = vi.fn().mockResolvedValue(mockRes(400));
    const res = await retryFetch(TEST_URL, {}, opts, mockFetch, NO_DELAY);
    expect(res.status).toBe(400);
    expect(mockFetch).toHaveBeenCalledOnce();
    expect(warn).not.toHaveBeenCalled();
  });

  it("does not retry HTTP 404 — returns immediately", async () => {
    const { opts, warn } = makeOpts();
    const mockFetch = vi.fn().mockResolvedValue(mockRes(404));
    const res = await retryFetch(TEST_URL, {}, opts, mockFetch, NO_DELAY);
    expect(res.status).toBe(404);
    expect(mockFetch).toHaveBeenCalledOnce();
    expect(warn).not.toHaveBeenCalled();
  });

  it("does not retry non-transient thrown errors (e.g. SyntaxError)", async () => {
    const { opts } = makeOpts();
    const syntaxErr = new SyntaxError("Unexpected token");
    const mockFetch = vi.fn().mockRejectedValue(syntaxErr);
    await expect(
      retryFetch(TEST_URL, {}, opts, mockFetch, NO_DELAY),
    ).rejects.toThrow(SyntaxError);
    expect(mockFetch).toHaveBeenCalledOnce();
  });

  // ── Delay injection ─────────────────────────────────────────────────────────

  it("uses the injected delay values (0 ms in tests, not the production 1 s/2 s)", async () => {
    // This is a self-documenting test: if real delays were used the suite would
    // take 3+ seconds. The test finishing quickly confirms injection works.
    const { opts } = makeOpts();
    const mockFetch = vi.fn()
      .mockResolvedValueOnce(mockRes(503))
      .mockResolvedValueOnce(mockRes(503))
      .mockResolvedValueOnce(mockRes(200));
    const start = Date.now();
    await retryFetch(TEST_URL, {}, opts, mockFetch, [0, 0]);
    expect(Date.now() - start).toBeLessThan(500); // well under 3 s of real delays
  });

  it("warn message includes the delay duration in seconds", async () => {
    const { opts, warn } = makeOpts();
    const mockFetch = vi.fn()
      .mockResolvedValueOnce(mockRes(503))
      .mockResolvedValueOnce(mockRes(200));
    // Use a distinctive delay so we can check its presence in the message
    await retryFetch(TEST_URL, {}, opts, mockFetch, [1500, 0]);
    expect(warn.mock.calls[0][0]).toContain("1.5s");
  });
});
