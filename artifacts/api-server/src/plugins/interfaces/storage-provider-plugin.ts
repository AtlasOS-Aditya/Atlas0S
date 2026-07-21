/**
 * Storage Provider Plugin Interface
 * Abstracts file storage backends (local, S3, GCS, etc.)
 * Sprint 2+: Implement concrete providers beyond LocalStoragePlugin
 */
export interface StorageObject {
  key: string;
  sizeBytes: number;
  contentType?: string;
  lastModified: Date;
  url?: string;
}

export interface UploadOptions {
  contentType?: string;
  metadata?: Record<string, string>;
}

export interface IStorageProviderPlugin {
  readonly name: string;
  readonly version: string;
  readonly providerId: string;
  isConfigured(): Promise<boolean>;
  upload(
    key: string,
    data: Buffer | NodeJS.ReadableStream,
    options?: UploadOptions,
  ): Promise<StorageObject>;
  download(key: string): Promise<Buffer>;
  delete(key: string): Promise<void>;
  list(prefix?: string, options?: { recursive?: boolean }): Promise<StorageObject[]>;
  getUrl(key: string): Promise<string>;
}
