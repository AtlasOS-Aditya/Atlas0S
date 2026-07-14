/**
 * Atlas OS — Storage Engine Interface
 *
 * Unified file storage operations regardless of backend (local, S3, GCS…).
 * Sprint 2+: Implement with IStorageProviderPlugin backends.
 */
export interface StorageFile {
  key: string;
  sizeBytes: number;
  contentType?: string;
  lastModified: Date;
  url?: string;
}

export interface IStorageEngine {
  /** Sprint 2+: Upload data to the configured storage provider */
  upload(key: string, data: Buffer, contentType?: string): Promise<StorageFile>;

  /** Sprint 2+: Download a stored object */
  download(key: string): Promise<Buffer>;

  /** Sprint 2+: Delete a stored object */
  delete(key: string): Promise<void>;

  /** Sprint 2+: List objects by prefix */
  list(prefix?: string): Promise<StorageFile[]>;

  /** Sprint 2+: Get a pre-signed or public URL for an object */
  getUrl(key: string): Promise<string>;

  /** Sprint 2+: Calculate total storage used by a project */
  getUsage(projectId: string): Promise<{ sizeBytes: number; objectCount: number }>;
}
