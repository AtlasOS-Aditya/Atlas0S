/**
 * Atlas OS — Cloud Provider Interface
 *
 * Abstracts cloud infrastructure provisioning.
 * Sprint 3+ implementations: AWS, GCP, Azure.
 */
import type { IProvider } from "./types";

export interface CloudResource {
  resourceId: string;
  type: string;
  name: string;
  region: string;
  status: "provisioning" | "available" | "stopping" | "terminated";
  tags?: Record<string, string>;
  createdAt: Date;
}

export interface CloudProvisionOptions {
  type: string;
  name: string;
  region: string;
  tier?: string;
  tags?: Record<string, string>;
  config?: Record<string, unknown>;
}

export interface CloudCostEstimate {
  resourceId: string;
  monthlyCostUsd: number;
  breakdown: { item: string; costUsd: number }[];
  currency: "USD";
}

export interface ICloudProvider extends IProvider {
  /** Provision a new cloud resource */
  provision(options: CloudProvisionOptions): Promise<CloudResource>;

  /** Get the status of an existing resource */
  getResource(resourceId: string): Promise<CloudResource>;

  /** List all resources managed by Atlas */
  listResources(tags?: Record<string, string>): Promise<CloudResource[]>;

  /** Terminate and delete a resource */
  terminate(resourceId: string): Promise<void>;

  /** Get a monthly cost estimate for a resource */
  estimateCost(resourceId: string): Promise<CloudCostEstimate>;
}
