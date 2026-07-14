/**
 * Deployment Provider Plugin Interface
 * Abstracts cloud deployment targets (Vercel, Render, Railway, etc.)
 * Sprint 2+: Implement concrete providers
 */
export interface DeploymentConfig {
  projectName: string;
  buildCommand?: string;
  startCommand?: string;
  environmentVariables?: Record<string, string>;
  region?: string;
}

export interface DeploymentResult {
  deploymentId: string;
  url?: string;
  status: "pending" | "building" | "success" | "failed";
  logs?: string[];
  error?: string;
}

export interface IDeploymentProviderPlugin {
  readonly name: string;
  readonly version: string;
  readonly providerId: string;
  isConfigured(): Promise<boolean>;
  deploy(
    projectPath: string,
    config: DeploymentConfig,
  ): Promise<DeploymentResult>;
  getStatus(deploymentId: string): Promise<DeploymentResult>;
  teardown(deploymentId: string): Promise<void>;
}
