/**
 * Database Provider Plugin Interface
 * Abstracts external managed database providers (Neon, Supabase, Atlas, etc.)
 * Sprint 2+: Implement concrete providers
 */
export interface DatabaseProvisionResult {
  connectionString: string;
  host: string;
  port: number;
  database: string;
  username: string;
}

export interface IDatabaseProviderPlugin {
  readonly name: string;
  readonly version: string;
  readonly providerId: string;
  isConfigured(): Promise<boolean>;
  provision(name: string): Promise<DatabaseProvisionResult>;
  teardown(connectionString: string): Promise<void>;
  getStatus(connectionString: string): Promise<"available" | "unavailable">;
}
