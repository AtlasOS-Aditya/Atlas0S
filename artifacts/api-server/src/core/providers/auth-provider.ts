/**
 * Atlas OS — Authentication Provider Interface
 *
 * Abstracts identity and authentication backends.
 * Sprint 2+ implementations: Clerk, Auth0, Supabase Auth, local JWT.
 */
import type { IProvider } from "./types";

export interface AuthUser {
  id: string;
  email: string;
  name?: string;
  roles?: string[];
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

export interface AuthContext {
  user: AuthUser;
  scopes: string[];
  expiresAt: Date;
}

export interface IAuthProvider extends IProvider {
  /** Verify a bearer token and return the auth context */
  verifyToken(token: string): Promise<AuthContext>;

  /** Create a new user account */
  createUser(email: string, password: string): Promise<AuthUser>;

  /** Get a user by ID */
  getUser(userId: string): Promise<AuthUser | null>;

  /** Revoke an active token or session */
  revokeToken(token: string): Promise<void>;

  /** Check if a user has the specified permission */
  hasPermission(userId: string, permission: string): Promise<boolean>;
}
