/**
 * Atlas OS — Local Storage Plugin (Sprint 1 default)
 *
 * Stores files on the local filesystem. Implements the full IPlugin lifecycle
 * so it participates in initialization, health checks, and graceful shutdown.
 */
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import type {
  IStorageProviderPlugin,
  StorageObject,
  UploadOptions,
} from "../interfaces/storage-provider-plugin";
import type { IPlugin, PluginHealthResult } from "../interfaces/plugin";
import type { PluginMetadata } from "../metadata/plugin-metadata";
import type { PluginContext } from "../context/plugin-context";

export const UPLOADS_DIR = process.env["UPLOADS_DIR"] ?? "./uploads";

export class LocalStoragePlugin implements IStorageProviderPlugin, IPlugin {
  readonly name = "Local Storage";
  readonly version = "1.0.0";
  readonly providerId = "local";

  readonly metadata: PluginMetadata = {
    id: "local-storage",
    name: "Local Storage",
    version: "1.0.0",
    description: "Sprint 1 default — stores uploaded files on the local filesystem",
    author: "Atlas OS",
    category: "storage",
    capabilities: [
      { id: "upload", description: "Write files to local disk" },
      { id: "download", description: "Read files from local disk" },
      { id: "list", description: "List files in a directory" },
    ],
    tags: ["storage", "local", "filesystem"],
  };

  private readonly baseDir: string;
  private context?: PluginContext;

  constructor(baseDir: string = UPLOADS_DIR) {
    this.baseDir = path.resolve(baseDir);
  }

  // ─── IPlugin Lifecycle ────────────────────────────────────────────────────

  register(context: PluginContext): void {
    this.context = context;
    context.logger.debug({ baseDir: this.baseDir }, "LocalStoragePlugin registered");
  }

  initialize(context: PluginContext): void {
    this.context = context;
    fs.mkdirSync(this.baseDir, { recursive: true });
    context.logger.info({ baseDir: this.baseDir }, "LocalStoragePlugin initialized");
  }

  async health(): Promise<PluginHealthResult> {
    try {
      fs.accessSync(this.baseDir, fs.constants.W_OK);
      return {
        status: "healthy",
        message: "Uploads directory is writable",
        details: { baseDir: this.baseDir },
        checkedAt: new Date(),
      };
    } catch (err) {
      return {
        status: "unhealthy",
        message: `Uploads directory not writable: ${(err as Error).message}`,
        checkedAt: new Date(),
      };
    }
  }

  version_(): string {
    return this.version;
  }

  dependencies(): import("../interfaces/plugin").PluginDependencyRef[] {
    // LocalStoragePlugin has no dependencies on other plugins
    return [];
  }

  dispose(): void {
    this.context?.logger.debug("LocalStoragePlugin disposed");
  }

  // ─── IStorageProviderPlugin ───────────────────────────────────────────────

  async isConfigured(): Promise<boolean> {
    try {
      fs.accessSync(this.baseDir, fs.constants.W_OK);
      return true;
    } catch {
      return false;
    }
  }

  private resolvePath(key: string): string {
    const resolved = path.resolve(this.baseDir, key);
    if (!resolved.startsWith(this.baseDir)) {
      throw new Error("Path traversal attempt detected");
    }
    return resolved;
  }

  async upload(
    key: string,
    data: Buffer | NodeJS.ReadableStream,
    _options?: UploadOptions,
  ): Promise<StorageObject> {
    const filePath = this.resolvePath(key);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });

    if (Buffer.isBuffer(data)) {
      fs.writeFileSync(filePath, data);
    } else {
      await new Promise<void>((resolve, reject) => {
        const ws = fs.createWriteStream(filePath);
        (data as Readable).pipe(ws);
        ws.on("finish", resolve);
        ws.on("error", reject);
      });
    }

    const stat = fs.statSync(filePath);
    return {
      key,
      sizeBytes: stat.size,
      lastModified: stat.mtime,
      url: `/uploads/${key}`,
    };
  }

  async download(key: string): Promise<Buffer> {
    return fs.readFileSync(this.resolvePath(key));
  }

  async delete(key: string): Promise<void> {
    const filePath = this.resolvePath(key);
    if (fs.existsSync(filePath)) {
      fs.rmSync(filePath, { recursive: true });
    }
  }

  async list(
    prefix?: string,
    options?: { recursive?: boolean },
  ): Promise<StorageObject[]> {
    const dir = prefix ? this.resolvePath(prefix) : this.baseDir;
    if (!fs.existsSync(dir)) return [];

    if (options?.recursive) {
      const results: StorageObject[] = [];
      const walk = (current: string) => {
        for (const e of fs.readdirSync(current, { withFileTypes: true })) {
          const full = path.join(current, e.name);
          if (e.isDirectory()) {
            walk(full);
          } else {
            const stat = fs.statSync(full);
            const key = path.relative(this.baseDir, full);
            results.push({ key, sizeBytes: stat.size, lastModified: stat.mtime, url: `/uploads/${key}` });
          }
        }
      };
      walk(dir);
      return results;
    }

    const entries = fs.readdirSync(dir, { withFileTypes: true });
    return entries
      .filter((e) => e.isFile())
      .map((e) => {
        const filePath = path.join(dir, e.name);
        const stat = fs.statSync(filePath);
        const key = path.relative(this.baseDir, filePath);
        return {
          key,
          sizeBytes: stat.size,
          lastModified: stat.mtime,
          url: `/uploads/${key}`,
        };
      });
  }

  async getUrl(key: string): Promise<string> {
    return `/uploads/${key}`;
  }

  /** Returns the absolute filesystem path for a given key */
  getAbsolutePath(key: string): string {
    return this.resolvePath(key);
  }
}

/** Default singleton instance */
export const localStoragePlugin = new LocalStoragePlugin();
