/**
 * Atlas OS — Environment Manager
 *
 * Detects the current deployment environment and exposes profile-aware
 * helpers. Profiles: development | test | staging | production.
 */

export type EnvironmentProfile = "development" | "test" | "staging" | "production";

class EnvironmentManager {
  private readonly raw: Record<string, string | undefined>;

  constructor(env: Record<string, string | undefined> = process.env) {
    this.raw = env;
  }

  // ─── Profile Detection ────────────────────────────────────────────────────

  get profile(): EnvironmentProfile {
    const nodeEnv = this.raw.NODE_ENV?.toLowerCase();
    const platformEnv = this.raw.PLATFORM_ENV?.toLowerCase();
    const env = platformEnv ?? nodeEnv ?? "development";

    switch (env) {
      case "production":
      case "prod":
        return "production";
      case "staging":
      case "stage":
        return "staging";
      case "test":
      case "testing":
        return "test";
      default:
        return "development";
    }
  }

  get isProduction(): boolean {
    return this.profile === "production";
  }

  get isStaging(): boolean {
    return this.profile === "staging";
  }

  get isDevelopment(): boolean {
    return this.profile === "development";
  }

  get isTest(): boolean {
    return this.profile === "test";
  }

  // ─── Secrets Interface ────────────────────────────────────────────────────

  /**
   * Read a required environment variable. Throws if missing.
   * Use this for secrets that must be present in production.
   */
  requireSecret(key: string): string {
    const value = this.raw[key];
    if (!value) {
      throw new Error(
        `Missing required environment variable: ${key}. ` +
          `Set it before starting the application.`,
      );
    }
    return value;
  }

  /**
   * Read an optional environment variable with a fallback.
   */
  getEnv(key: string, fallback?: string): string | undefined {
    return this.raw[key] ?? fallback;
  }

  /**
   * Check whether an environment variable is defined and non-empty.
   */
  hasEnv(key: string): boolean {
    const v = this.raw[key];
    return v !== undefined && v !== "";
  }

  // ─── Profile Summary ──────────────────────────────────────────────────────

  summary(): {
    profile: EnvironmentProfile;
    nodeEnv: string;
    isProduction: boolean;
    isDevelopment: boolean;
    isTest: boolean;
  } {
    return {
      profile: this.profile,
      nodeEnv: this.raw.NODE_ENV ?? "not set",
      isProduction: this.isProduction,
      isDevelopment: this.isDevelopment,
      isTest: this.isTest,
    };
  }
}

/** Singleton environment manager */
export const environmentManager = new EnvironmentManager();
