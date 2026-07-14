/**
 * Authentication Provider Plugin Interface
 * Abstracts auth backends (JWT, OAuth, Clerk, etc.)
 * Sprint 2+: Implement concrete providers
 */
export interface AuthToken {
  userId: string;
  email?: string;
  roles: string[];
  expiresAt: Date;
  raw: string;
}

export interface AuthUser {
  id: string;
  email: string;
  name?: string;
  roles: string[];
  createdAt: Date;
}

export interface IAuthProviderPlugin {
  readonly name: string;
  readonly version: string;
  readonly providerId: string;
  isConfigured(): Promise<boolean>;
  verifyToken(token: string): Promise<AuthToken | null>;
  getUser(userId: string): Promise<AuthUser | null>;
  createUser(email: string, password?: string): Promise<AuthUser>;
}
