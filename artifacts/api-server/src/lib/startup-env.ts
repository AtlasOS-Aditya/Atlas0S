/**
 * Startup Environment Validation — C-001 / H-003
 *
 * Validates required environment variables before the HTTP server binds.
 * Called once at startup in index.ts; throws EnvValidationError on failure
 * so the caller can log and exit cleanly without starting the server.
 *
 * Accepts an env map parameter so tests can exercise every branch without
 * mutating process.env.
 */

// ─── Error type ───────────────────────────────────────────────────────────────

export class EnvValidationError extends Error {
  /** Individual failure messages — one per invalid variable. */
  readonly failures: string[];

  constructor(failures: string[]) {
    super(
      "Application cannot start due to missing or invalid configuration:\n" +
        failures.map((f) => `  • ${f}`).join("\n"),
    );
    this.name = "EnvValidationError";
    this.failures = failures;
  }
}

// ─── Validation rules ─────────────────────────────────────────────────────────

/** Minimum acceptable length for SESSION_SECRET. */
export const SESSION_SECRET_MIN_LENGTH = 32;

/**
 * Validate required startup environment variables.
 *
 * Rules:
 *   DATABASE_URL    — must be present and non-empty
 *   SESSION_SECRET  — must be present, non-empty, and ≥ 32 characters
 *
 * Throws EnvValidationError (with a `failures` array) when any rule is
 * violated. Does not call process.exit() — that is the caller's responsibility
 * so this function remains purely testable.
 *
 * @param env  Environment map to validate. Defaults to process.env.
 */
export function validateStartupEnv(
  env: Record<string, string | undefined> = process.env,
): void {
  const failures: string[] = [];

  // ── DATABASE_URL ────────────────────────────────────────────────────────────
  if (!env["DATABASE_URL"] || env["DATABASE_URL"].trim() === "") {
    failures.push("DATABASE_URL is required but not set");
  }

  // ── SESSION_SECRET ──────────────────────────────────────────────────────────
  const secret = env["SESSION_SECRET"];
  if (!secret || secret.trim() === "") {
    failures.push("SESSION_SECRET is required but not set");
  } else if (secret.length < SESSION_SECRET_MIN_LENGTH) {
    failures.push(
      `SESSION_SECRET must be at least ${SESSION_SECRET_MIN_LENGTH} characters ` +
        `(current length: ${secret.length})`,
    );
  }

  if (failures.length > 0) {
    throw new EnvValidationError(failures);
  }
}
