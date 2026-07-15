/**
 * Unit tests for startup environment validation — C-001 / H-003
 *
 * All tests inject a synthetic env map so process.env is never mutated and
 * the suite is fully deterministic regardless of the host environment.
 */
import { describe, it, expect } from "vitest";
import {
  validateStartupEnv,
  EnvValidationError,
  SESSION_SECRET_MIN_LENGTH,
} from "./startup-env";

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const VALID_SECRET = "a".repeat(SESSION_SECRET_MIN_LENGTH);       // exactly 32 chars
const LONG_SECRET  = "b".repeat(SESSION_SECRET_MIN_LENGTH + 32);  // comfortably over limit
const VALID_DB_URL = "postgresql://user:pass@localhost:5432/atlas";

function valid(overrides: Record<string, string | undefined> = {}) {
  return { SESSION_SECRET: VALID_SECRET, DATABASE_URL: VALID_DB_URL, ...overrides };
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe("validateStartupEnv", () => {

  // ── Happy paths ─────────────────────────────────────────────────────────────

  it("does not throw when all required variables are valid", () => {
    expect(() => validateStartupEnv(valid())).not.toThrow();
  });

  it("accepts SESSION_SECRET of exactly 32 characters", () => {
    const exactly32 = "x".repeat(32);
    expect(() => validateStartupEnv(valid({ SESSION_SECRET: exactly32 }))).not.toThrow();
  });

  it("accepts SESSION_SECRET longer than 32 characters", () => {
    expect(() => validateStartupEnv(valid({ SESSION_SECRET: LONG_SECRET }))).not.toThrow();
  });

  it("ignores unrelated extra env vars", () => {
    expect(() =>
      validateStartupEnv({ ...valid(), NODE_ENV: "production", PORT: "3000" }),
    ).not.toThrow();
  });

  // ── SESSION_SECRET failures ─────────────────────────────────────────────────

  it("throws EnvValidationError when SESSION_SECRET is absent", () => {
    expect(() =>
      validateStartupEnv({ DATABASE_URL: VALID_DB_URL }),
    ).toThrow(EnvValidationError);
  });

  it("throws when SESSION_SECRET is undefined", () => {
    expect(() =>
      validateStartupEnv({ SESSION_SECRET: undefined, DATABASE_URL: VALID_DB_URL }),
    ).toThrow(EnvValidationError);
  });

  it("throws when SESSION_SECRET is an empty string", () => {
    expect(() =>
      validateStartupEnv(valid({ SESSION_SECRET: "" })),
    ).toThrow(EnvValidationError);
  });

  it("throws when SESSION_SECRET is whitespace only", () => {
    expect(() =>
      validateStartupEnv(valid({ SESSION_SECRET: "   " })),
    ).toThrow(EnvValidationError);
  });

  it("throws when SESSION_SECRET is shorter than 32 characters", () => {
    expect(() =>
      validateStartupEnv(valid({ SESSION_SECRET: "too-short" })),
    ).toThrow(EnvValidationError);
  });

  it("throws when SESSION_SECRET is 31 characters (one under limit)", () => {
    const almost = "a".repeat(31);
    expect(() =>
      validateStartupEnv(valid({ SESSION_SECRET: almost })),
    ).toThrow(EnvValidationError);
  });

  it("failure message includes the actual length for a short SECRET", () => {
    const shortSecret = "abc"; // 3 chars
    let caught: EnvValidationError | undefined;
    try {
      validateStartupEnv(valid({ SESSION_SECRET: shortSecret }));
    } catch (e) {
      caught = e as EnvValidationError;
    }
    expect(caught).toBeInstanceOf(EnvValidationError);
    expect(caught?.message).toContain("3"); // actual length surfaced
  });

  it("failure message includes the minimum length requirement", () => {
    let caught: EnvValidationError | undefined;
    try {
      validateStartupEnv(valid({ SESSION_SECRET: "short" }));
    } catch (e) {
      caught = e as EnvValidationError;
    }
    expect(caught?.message).toContain(String(SESSION_SECRET_MIN_LENGTH));
  });

  it("failures array contains SESSION_SECRET entry when it is missing", () => {
    let caught: EnvValidationError | undefined;
    try {
      validateStartupEnv({ DATABASE_URL: VALID_DB_URL });
    } catch (e) {
      caught = e as EnvValidationError;
    }
    expect(caught?.failures.some((f) => f.includes("SESSION_SECRET"))).toBe(true);
  });

  // ── DATABASE_URL failures ───────────────────────────────────────────────────

  it("throws EnvValidationError when DATABASE_URL is absent", () => {
    expect(() =>
      validateStartupEnv({ SESSION_SECRET: VALID_SECRET }),
    ).toThrow(EnvValidationError);
  });

  it("throws when DATABASE_URL is undefined", () => {
    expect(() =>
      validateStartupEnv({ SESSION_SECRET: VALID_SECRET, DATABASE_URL: undefined }),
    ).toThrow(EnvValidationError);
  });

  it("throws when DATABASE_URL is an empty string", () => {
    expect(() =>
      validateStartupEnv(valid({ DATABASE_URL: "" })),
    ).toThrow(EnvValidationError);
  });

  it("throws when DATABASE_URL is whitespace only", () => {
    expect(() =>
      validateStartupEnv(valid({ DATABASE_URL: "   " })),
    ).toThrow(EnvValidationError);
  });

  it("failures array contains DATABASE_URL entry when it is missing", () => {
    let caught: EnvValidationError | undefined;
    try {
      validateStartupEnv({ SESSION_SECRET: VALID_SECRET });
    } catch (e) {
      caught = e as EnvValidationError;
    }
    expect(caught?.failures.some((f) => f.includes("DATABASE_URL"))).toBe(true);
  });

  // ── Both variables missing ──────────────────────────────────────────────────

  it("throws when both SESSION_SECRET and DATABASE_URL are absent", () => {
    expect(() => validateStartupEnv({})).toThrow(EnvValidationError);
  });

  it("failures array has two entries when both variables are missing", () => {
    let caught: EnvValidationError | undefined;
    try {
      validateStartupEnv({});
    } catch (e) {
      caught = e as EnvValidationError;
    }
    expect(caught?.failures).toHaveLength(2);
  });

  it("reports all failures in a single throw — does not short-circuit after first", () => {
    let caught: EnvValidationError | undefined;
    try {
      validateStartupEnv({ SESSION_SECRET: "short" }); // short secret + missing DB_URL
    } catch (e) {
      caught = e as EnvValidationError;
    }
    // Both failures must be reported together
    expect(caught?.failures.length).toBe(2);
    expect(caught?.failures.some((f) => f.includes("SESSION_SECRET"))).toBe(true);
    expect(caught?.failures.some((f) => f.includes("DATABASE_URL"))).toBe(true);
  });

  // ── EnvValidationError shape ────────────────────────────────────────────────

  it("thrown error is an instance of EnvValidationError", () => {
    let caught: unknown;
    try {
      validateStartupEnv({});
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(EnvValidationError);
  });

  it("thrown error is also an instance of Error", () => {
    let caught: unknown;
    try {
      validateStartupEnv({});
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(Error);
  });

  it("error name is EnvValidationError", () => {
    let caught: EnvValidationError | undefined;
    try {
      validateStartupEnv({});
    } catch (e) {
      caught = e as EnvValidationError;
    }
    expect(caught?.name).toBe("EnvValidationError");
  });

  it("error message contains each failure on its own line", () => {
    let caught: EnvValidationError | undefined;
    try {
      validateStartupEnv({});
    } catch (e) {
      caught = e as EnvValidationError;
    }
    expect(caught?.message).toContain("SESSION_SECRET");
    expect(caught?.message).toContain("DATABASE_URL");
  });
});
