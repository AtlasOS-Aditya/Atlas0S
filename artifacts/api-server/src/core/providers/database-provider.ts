/**
 * Atlas OS — Database Provider Interface
 *
 * Abstracts managed database platforms.
 * Sprint 3+ implementations: Neon, Supabase, PlanetScale, Railway Postgres.
 */
import type { IProvider } from "./types";

export interface DatabaseInstance {
  instanceId: string;
  name: string;
  host: string;
  port: number;
  database: string;
  status: "provisioning" | "available" | "stopped" | "deleting";
  createdAt: Date;
}

export interface DatabaseProvisionOptions {
  name: string;
  region?: string;
  tier?: string;
  sizeGb?: number;
}

export interface IDatabaseProvider extends IProvider {
  /** Provision a new managed database instance */
  provision(options: DatabaseProvisionOptions): Promise<DatabaseInstance>;

  /** Get the status of a database instance */
  getInstance(instanceId: string): Promise<DatabaseInstance>;

  /** Get the connection URL for a database instance */
  getConnectionUrl(instanceId: string): Promise<string>;

  /** Terminate and delete a database instance */
  terminate(instanceId: string): Promise<void>;

  /** List all provisioned instances */
  listInstances(): Promise<DatabaseInstance[]>;
}
