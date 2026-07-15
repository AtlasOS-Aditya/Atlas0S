/**
 * Provider Retry Utility — H-004
 *
 * A transparent wrapper around the global fetch API that adds automatic
 * exponential-backoff retry for transient provider-side failures.
 *
 * Retried conditions:
 *   HTTP 429  Too Many Requests  (rate limiting)
 *   HTTP 502  Bad Gateway
 *   HTTP 503  Service Unavailable
 *   HTTP 504  Gateway Timeout
 *   TimeoutError  — AbortSignal.timeout() fired
 *   ECONNRESET / ECONNREFUSED / socket hang up / fetch failed
 *
 * NOT retried (fail fast):
 *   HTTP 400 Bad Request      — caller error
 *   HTTP 401 Unauthorized     — invalid token; retrying won't help
 *   HTTP 403 Forbidden        — permission error; retrying won't help
 *   HTTP 404 Not Found        — resource absent; retrying won't help
 *   HTTP 422 Unprocessable    — validation failure; retrying won't help
 *
 * Retry policy:
 *   Attempt 1  →  wait 1 s  →  Attempt 2  →  wait 2 s  →  Attempt 3
 *   (3 total attempts, 2 inter-attempt delays)
 *
 * Each attempt gets a fresh AbortSignal so a timed-out signal from attempt N
 * does not immediately abort attempt N+1.
 */

// ─── Constants ────────────────────────────────────────────────────────────────

/** Total number of attempts (initial + retries). */
export const MAX_ATTEMPTS = 3;

/** Delays in milliseconds between consecutive attempts. */
export const RETRY_DELAYS: readonly number[] = [1_000, 2_000];

/** HTTP status codes treated as transient provider failures. */
export const RETRYABLE_STATUSES = new Set([429, 502, 503, 504]);

// ─── Types ────────────────────────────────────────────────────────────────────

/** Options controlling retry behaviour for a single retryFetch call. */
export interface RetryOptions {
  /** Human-readable provider label used in log messages ("Vercel", "Render", "Neon"). */
  provider: string;
  /**
   * Called at WARNING severity immediately before each retry delay.
   * Receives a message containing the provider name, HTTP status / error name,
   * current attempt number, max attempts, and delay duration.
   */
  warn: (msg: string) => void;
  /**
   * Per-attempt timeout in milliseconds.
   * retryFetch creates a fresh AbortSignal for every attempt so a timed-out
   * signal from one attempt never cancels the next.
   */
  timeoutMs: number;
}

// ─── Internal helpers ─────────────────────────────────────────────────────────

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Returns true for network-level thrown errors that are likely transient.
 * Does NOT cover HTTP error statuses — those are handled by RETRYABLE_STATUSES.
 */
function isTransientNetworkError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  // AbortSignal.timeout() fires a DOMException with name "TimeoutError"
  if (err.name === "TimeoutError") return true;
  // Node.js undici / native fetch connection errors
  if (err.message.includes("ECONNRESET"))    return true;
  if (err.message.includes("ECONNREFUSED"))  return true;
  if (err.message.includes("fetch failed"))  return true;
  if (err.message.includes("socket hang up")) return true;
  return false;
}

// ─── Core function ────────────────────────────────────────────────────────────

/**
 * Fetch a URL with automatic retry on transient provider failures.
 *
 * ⚠️  Do NOT include `signal` in `init` — retryFetch manages the per-attempt
 *    AbortSignal internally via `options.timeoutMs`.
 *
 * @param url      Request URL (string or URL object).
 * @param init     RequestInit without `signal`. All other properties are forwarded.
 * @param options  Retry configuration: provider name, warn callback, per-attempt timeout.
 * @param _fetch   Overridable fetch implementation (unit-test injection only).
 * @param _delays  Overridable delay values in ms (unit-test injection; pass [0, 0] to skip waits).
 * @returns        The Response from the first successful or final attempt.
 * @throws         Rethrows non-transient errors and transient errors when all attempts are exhausted.
 */
export async function retryFetch(
  url: string | URL,
  init: Omit<RequestInit, "signal">,
  options: RetryOptions,
  _fetch: typeof fetch = fetch,
  _delays: readonly number[] = RETRY_DELAYS,
): Promise<Response> {
  let lastNetworkError: unknown;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const res = await _fetch(url as string, {
        ...init,
        signal: AbortSignal.timeout(options.timeoutMs),
      });

      // ── Retryable HTTP status ────────────────────────────────────────────────
      if (RETRYABLE_STATUSES.has(res.status) && attempt < MAX_ATTEMPTS) {
        const delay = _delays[attempt - 1] ?? 0;
        options.warn(
          `${options.provider} API returned HTTP ${res.status} ` +
          `(attempt ${attempt}/${MAX_ATTEMPTS}) — retrying in ${delay / 1_000}s`,
        );
        await sleep(delay);
        continue;
      }

      // Success, non-retryable HTTP error, or final attempt — return the response
      return res;

    } catch (err: unknown) {
      // ── Transient network exception ──────────────────────────────────────────
      if (isTransientNetworkError(err) && attempt < MAX_ATTEMPTS) {
        const delay = _delays[attempt - 1] ?? 0;
        const label = err instanceof Error ? err.name : "NetworkError";
        options.warn(
          `${options.provider} API ${label} ` +
          `(attempt ${attempt}/${MAX_ATTEMPTS}) — retrying in ${delay / 1_000}s`,
        );
        await sleep(delay);
        lastNetworkError = err;
        continue;
      }

      // Non-transient error, or transient error on the final attempt — propagate
      throw err;
    }
  }

  // Reached only when every attempt threw a transient network error
  throw (
    lastNetworkError ??
    new Error(`${options.provider} API failed after ${MAX_ATTEMPTS} attempts`)
  );
}
