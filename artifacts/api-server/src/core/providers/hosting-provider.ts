/**
 * Atlas OS — Hosting Provider Interface
 *
 * Abstracts static site and application hosting platforms.
 * Sprint 3+ implementations: Vercel, Render, Railway, Cloudflare Pages.
 */
import type { IProvider } from "./types";

export interface HostingDeployment {
  deploymentId: string;
  projectId: string;
  url: string;
  status: "pending" | "building" | "live" | "failed";
  createdAt: Date;
  completedAt?: Date;
}

export interface HostingDeployOptions {
  projectId: string;
  branch?: string;
  buildCommand?: string;
  outputDir?: string;
  environmentVariables?: Record<string, string>;
}

export interface IHostingProvider extends IProvider {
  /** Deploy a project to this hosting platform */
  deploy(options: HostingDeployOptions): Promise<HostingDeployment>;

  /** Get the status of a deployment */
  getDeploymentStatus(deploymentId: string): Promise<HostingDeployment>;

  /** Tear down a live deployment */
  teardown(deploymentId: string): Promise<void>;

  /** List all deployments for a project */
  listDeployments(projectId: string): Promise<HostingDeployment[]>;
}
