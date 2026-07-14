/**
 * Atlas OS — Cloud Engine Interface
 *
 * Abstracts cloud provider interactions: resource provisioning, billing,
 * and cross-provider operations.
 * Sprint 2+: Implement with concrete cloud provider plugins.
 */
export interface CloudResource {
  id: string;
  type: string;
  provider: string;
  region?: string;
  status: "active" | "provisioning" | "terminated";
  metadata?: Record<string, unknown>;
}

export interface ICloudEngine {
  /** Sprint 2+: Provision a new cloud resource */
  provision(type: string, config: Record<string, unknown>): Promise<CloudResource>;

  /** Sprint 2+: List all provisioned resources for a project */
  listResources(projectId: string): Promise<CloudResource[]>;

  /** Sprint 2+: Terminate a cloud resource */
  terminate(resourceId: string): Promise<void>;

  /** Sprint 2+: Get current billing estimate for a project */
  estimateCost(projectId: string): Promise<{ monthly: number; currency: string }>;
}
