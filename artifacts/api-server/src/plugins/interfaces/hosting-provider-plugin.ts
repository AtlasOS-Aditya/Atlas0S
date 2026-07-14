/**
 * Hosting Provider Plugin Interface
 * Abstracts static/CDN hosting backends (Netlify, Cloudflare Pages, etc.)
 * Sprint 2+: Implement concrete providers
 */
export interface HostingDeployResult {
  siteId: string;
  url: string;
  previewUrl?: string;
  status: "pending" | "building" | "live" | "failed";
}

export interface IHostingProviderPlugin {
  readonly name: string;
  readonly version: string;
  readonly providerId: string;
  isConfigured(): Promise<boolean>;
  deploy(
    distPath: string,
    siteName: string,
  ): Promise<HostingDeployResult>;
  getStatus(siteId: string): Promise<HostingDeployResult>;
  teardown(siteId: string): Promise<void>;
}
