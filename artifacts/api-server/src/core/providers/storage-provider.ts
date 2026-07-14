/**
 * Atlas OS — Storage Provider Interface
 *
 * Abstracts object storage backends.
 * Sprint 2+ implementations: S3, R2, GCS, Azure Blob.
 */
import type { IProvider } from "./types";

export interface StorageObject {
  key: string;
  sizeBytes: number;
  contentType?: string;
  etag?: string;
  lastModified?: Date;
  metadata?: Record<string, string>;
}

export interface UploadOptions {
  contentType?: string;
  metadata?: Record<string, string>;
  /** Override the storage provider's default ACL */
  acl?: "private" | "public-read";
}

export interface IStorageProvider extends IProvider {
  /** Upload a file to the provider */
  upload(key: string, data: Buffer, options?: UploadOptions): Promise<StorageObject>;

  /** Download a file from the provider */
  download(key: string): Promise<Buffer>;

  /** Delete a file */
  delete(key: string): Promise<void>;

  /** List objects under a prefix */
  list(prefix?: string): Promise<StorageObject[]>;

  /** Get a public or signed URL for an object */
  getUrl(key: string, expiresInSeconds?: number): Promise<string>;

  /** Check if an object exists */
  exists(key: string): Promise<boolean>;

  /** Get total storage usage in bytes */
  getUsage(): Promise<{ bytes: number; count: number }>;
}
