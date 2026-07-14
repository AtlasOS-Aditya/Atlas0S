/**
 * Atlas OS — Storage Engine Interface
 *
 * Unified file storage regardless of backend provider.
 * Sprint 2+: Implement with IStorageProviderPlugin backends.
 */

export interface StorageObject {
  key: string;
  sizeBytes: number;
  contentType?: string;
  url?: string;
  lastModified?: Date;
}

export interface StorageEngineConfig {
  enabled: boolean;
  defaultProvider?: string;
  maxFileSizeBytes?: number;
}

export interface IStorageEngine {
  /** Initialize the storage engine */
  initialize(): Promise<void>;

  /** Shut down the engine gracefully */
  shutdown(): Promise<void>;

  /** Return the engine's current health */
  health(): Promise<{ status: "healthy" | "degraded" | "unhealthy"; message?: string }>;

  /** Return the active configuration */
  configuration(): StorageEngineConfig;

  /** Sprint 2+: Upload a file */
  upload(key: string, data: Buffer, contentType?: string): Promise<StorageObject>;

  /** Sprint 2+: Download a file */
  download(key: string): Promise<Buffer>;

  /** Sprint 2+: Delete a file */
  delete(key: string): Promise<void>;

  /** Sprint 2+: List objects under a prefix */
  list(prefix?: string): Promise<StorageObject[]>;

  /** Sprint 2+: Resolve a public or signed URL for a key */
  getUrl(key: string, expiresInSeconds?: number): Promise<string>;

  /** Sprint 2+: Return storage usage for a project */
  getUsage(projectId: string): Promise<{ bytes: number; count: number }>;
}
