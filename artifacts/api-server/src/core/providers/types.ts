/**
 * Atlas OS — Provider SDK Shared Types
 *
 * Common types used across all provider interfaces.
 * Providers are the outermost integration layer: they wrap external services
 * (databases, AI APIs, cloud platforms) and expose a unified interface.
 */

// ─── Common ───────────────────────────────────────────────────────────────────

export interface ProviderMetadata {
  /** Unique provider identifier, e.g. "s3", "vercel", "openai" */
  readonly id: string;
  /** Human-readable name */
  readonly name: string;
  /** Semantic version */
  readonly version: string;
  /** Short description */
  readonly description: string;
  /** Author or organization */
  readonly author?: string;
  /** Documentation URL */
  readonly homepage?: string;
  /** Provider category */
  readonly category: ProviderCategory;
  /** Capabilities exposed by this provider */
  readonly capabilities?: string[];
  /** Required configuration keys */
  readonly requiredConfig?: string[];
  /** Optional configuration keys */
  readonly optionalConfig?: string[];
}

export type ProviderCategory =
  | "hosting"
  | "database"
  | "storage"
  | "git"
  | "ai"
  | "authentication"
  | "framework"
  | "notification"
  | "cloud";

export interface ProviderHealth {
  status: "healthy" | "degraded" | "unhealthy";
  latencyMs?: number;
  message?: string;
  details?: Record<string, unknown>;
  checkedAt: Date;
}

export interface ProviderConfig {
  [key: string]: string | number | boolean | null | undefined;
}

// ─── Base Provider Interface ──────────────────────────────────────────────────

/**
 * Every Atlas OS provider must implement IProvider.
 * Domain-specific provider interfaces extend this.
 */
export interface IProvider {
  /** Return descriptive metadata about this provider */
  metadata(): ProviderMetadata;

  /** Establish a connection to the external service */
  connect(): Promise<void>;

  /** Close the connection and release resources */
  disconnect(): Promise<void>;

  /** Return the current health of the provider's connection */
  health(): Promise<ProviderHealth>;

  /** Return the provider's active configuration (no secrets) */
  configuration(): ProviderConfig;
}
