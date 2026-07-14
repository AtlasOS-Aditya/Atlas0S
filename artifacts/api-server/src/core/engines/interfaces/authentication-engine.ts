/**
 * Atlas OS — Authentication Engine Interface
 *
 * Provides unified authentication and authorization across providers.
 * Sprint 2+: Implement with IAuthProviderPlugin backends.
 */
export interface AuthenticatedUser {
  id: string;
  email: string;
  name?: string;
  roles: string[];
}

export interface AuthContext {
  user: AuthenticatedUser;
  token: string;
  expiresAt: Date;
}

export interface IAuthenticationEngine {
  /** Sprint 2+: Validate a request token and return the authenticated user */
  authenticate(token: string): Promise<AuthContext | null>;

  /** Sprint 2+: Check if a user has a required permission */
  authorize(userId: string, permission: string): Promise<boolean>;

  /** Sprint 2+: Create a new user account */
  createUser(email: string, password?: string): Promise<AuthenticatedUser>;

  /** Sprint 2+: Revoke an active token */
  revokeToken(token: string): Promise<void>;
}
