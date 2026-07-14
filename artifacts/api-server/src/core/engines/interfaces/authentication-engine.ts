/**
 * Atlas OS — Authentication Engine Interface
 *
 * Unified auth: token validation, permission checks, user management.
 * Sprint 2+: Implement with IAuthProviderPlugin backends.
 */

export interface AuthUser {
  id: string;
  email: string;
  name?: string;
  roles?: string[];
}

export interface AuthEngineConfig {
  enabled: boolean;
  defaultProvider?: string;
  tokenExpirySeconds?: number;
}

export interface IAuthenticationEngine {
  /** Initialize the authentication engine */
  initialize(): Promise<void>;

  /** Shut down the engine gracefully */
  shutdown(): Promise<void>;

  /** Return the engine's current health */
  health(): Promise<{ status: "healthy" | "degraded" | "unhealthy"; message?: string }>;

  /** Return the active configuration */
  configuration(): AuthEngineConfig;

  /** Sprint 2+: Validate a bearer token and return the authenticated user */
  authenticate(token: string): Promise<AuthUser>;

  /** Sprint 2+: Check if a user has a specific RBAC permission */
  authorize(userId: string, permission: string): Promise<boolean>;

  /** Sprint 2+: Create a new user account */
  createUser(email: string, password: string): Promise<AuthUser>;

  /** Sprint 2+: Revoke an active token or session */
  revokeToken(token: string): Promise<void>;
}
