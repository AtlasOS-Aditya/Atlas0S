/**
 * Upload Service — handles ZIP extraction and file indexing
 * Decoupled from LocalStoragePlugin — uses pluginRegistry for storage access.
 * Emits ProjectUploaded and ZipExtracted events via the event bus.
 */
import path from "node:path";
import yauzl from "yauzl";
import { v4 as uuidv4 } from "uuid";
import { projectRepository } from "../repositories/project-repository";
import { projectFilesRepository } from "../repositories/project-files-repository";
import { projectHistoryRepository } from "../repositories/project-history-repository";
import { createAppError } from "../middleware/error-handler";
import { eventBus } from "../core/events/event-bus";
import { pluginRegistry } from "../plugins/registry";
import { localStoragePlugin } from "../plugins/implementations/local-storage-plugin";
import type { IStorageProviderPlugin } from "../plugins/interfaces/storage-provider-plugin";
import type { InsertProjectFile } from "@workspace/db/schema";

/**
 * Resolve storage — prefers the registered storage plugin over the default.
 * This breaks the tight coupling that previously required LocalStoragePlugin directly.
 */
function getStorage(): IStorageProviderPlugin {
  return pluginRegistry.get<IStorageProviderPlugin>("storage") ?? localStoragePlugin;
}

function getExtension(filename: string): string | null {
  const ext = path.extname(filename).toLowerCase();
  return ext || null;
}

export interface FileTreeNode {
  name: string;
  path: string;
  type: "file" | "directory";
  extension: string | null;
  sizeBytes: number | null;
  children: FileTreeNode[] | null;
}

export function buildFileTree(files: {
  path: string;
  isDirectory: boolean;
  extension: string | null;
  sizeBytes: number;
}[]): FileTreeNode[] {
  const root: FileTreeNode[] = [];
  const nodeMap = new Map<string, FileTreeNode>();

  const sorted = [...files].sort((a, b) => {
    if (a.isDirectory && !b.isDirectory) return -1;
    if (!a.isDirectory && b.isDirectory) return 1;
    return a.path.localeCompare(b.path);
  });

  for (const file of sorted) {
    const parts = file.path.split("/").filter(Boolean);
    const name = parts[parts.length - 1] ?? file.path;
    const node: FileTreeNode = {
      name,
      path: file.path,
      type: file.isDirectory ? "directory" : "file",
      extension: file.extension,
      sizeBytes: file.isDirectory ? null : file.sizeBytes,
      children: file.isDirectory ? [] : null,
    };

    nodeMap.set(file.path, node);

    const parentPath = parts.slice(0, -1).join("/");
    if (!parentPath) {
      root.push(node);
    } else {
      const parent = nodeMap.get(parentPath);
      if (parent?.children) {
        parent.children.push(node);
      } else {
        root.push(node);
      }
    }
  }

  return root;
}

/** Parse a ZIP buffer using yauzl's iterative (non-recursive) parser. */
function parseZipEntries(buffer: Buffer): Promise<yauzl.Entry[]> {
  return new Promise((resolve, reject) => {
    yauzl.fromBuffer(buffer, { lazyEntries: true }, (err, zipfile) => {
      if (err) return reject(err);
      if (!zipfile) return reject(new Error("Failed to open ZIP"));
      const entries: yauzl.Entry[] = [];
      zipfile.readEntry();
      zipfile.on("entry", (entry: yauzl.Entry) => {
        entries.push(entry);
        zipfile.readEntry();
      });
      zipfile.on("end", () => resolve(entries));
      zipfile.on("error", reject);
    });
  });
}

export class UploadService {
  async processZipUpload(
    projectId: string,
    file: Express.Multer.File,
  ): Promise<{
    uploadId: string;
    projectId: string;
    originalFilename: string;
    sizeBytes: number;
    fileCount: number;
    folderCount: number;
    extractedPath: string;
    status: "success" | "partial" | "failed";
    errors: string[] | null;
  }> {
    const project = await projectRepository.findById(projectId);
    if (!project) throw createAppError("Project not found", 404, "NOT_FOUND");

    const uploadId = uuidv4();
    const errors: string[] = [];
    const filesToInsert: InsertProjectFile[] = [];
    let fileCount = 0;
    let folderCount = 0;
    let totalSize = 0;

    try {
      // yauzl iterates entries without recursion — safe for large archives
      const entries = await parseZipEntries(file.buffer);
      const storage = getStorage();

      // Persist ZIP to storage
      const zipKey = `projects/${projectId}/uploads/${uploadId}/${file.originalname}`;
      await storage.upload(zipKey, file.buffer);

      for (const entry of entries) {
        // yauzl uses entry.fileName (forward-slashes on all platforms)
        const entryName = entry.fileName.replace(/\\/g, "/");
        if (
          entryName.startsWith("__MACOSX/") ||
          entryName.includes(".DS_Store")
        ) {
          continue;
        }

        // yauzl signals directories with a trailing slash
        const isDirectory = entryName.endsWith("/");
        const sizeBytes = isDirectory ? 0 : entry.uncompressedSize;
        const cleanPath = isDirectory ? entryName.slice(0, -1) : entryName;
        const baseName = cleanPath.split("/").pop() ?? cleanPath;
        const ext = isDirectory ? null : getExtension(baseName);
        const depth = cleanPath.split("/").filter(Boolean).length;

        if (isDirectory) {
          folderCount++;
        } else {
          fileCount++;
          totalSize += sizeBytes;
        }

        filesToInsert.push({
          id: uuidv4(),
          projectId,
          uploadId,
          name: baseName,
          path: cleanPath,
          isDirectory,
          extension: ext,
          sizeBytes,
          depth,
        });
      }

      await projectFilesRepository.createMany(filesToInsert);

      await projectRepository.update(projectId, {
        fileCount: project.fileCount + fileCount,
        folderCount: project.folderCount + folderCount,
        storageUsedBytes: project.storageUsedBytes + totalSize,
        uploadCount: project.uploadCount + 1,
        lastUploadAt: new Date(),
      });

      await projectHistoryRepository.create({
        id: uuidv4(),
        projectId,
        action: "upload_added",
        description: `ZIP uploaded: ${file.originalname} (${fileCount} files, ${folderCount} folders)`,
        metadata: {
          uploadId,
          filename: file.originalname,
          sizeBytes: file.size,
          fileCount,
          folderCount,
        },
      });

      eventBus.publish({
        type: "ProjectUploaded",
        timestamp: new Date(),
        projectId,
        uploadId,
        originalFilename: file.originalname,
        sizeBytes: file.size,
      });

      eventBus.publish({
        type: "ZipExtracted",
        timestamp: new Date(),
        projectId,
        uploadId,
        fileCount,
        folderCount,
        totalSizeBytes: totalSize,
      });

      return {
        uploadId,
        projectId,
        originalFilename: file.originalname,
        sizeBytes: file.size,
        fileCount,
        folderCount,
        extractedPath: `projects/${projectId}/uploads/${uploadId}`,
        status: errors.length > 0 ? "partial" : "success",
        errors: errors.length > 0 ? errors : null,
      };
    } catch (err) {
      throw createAppError(
        `Failed to process ZIP: ${(err as Error).message}`,
        400,
        "UPLOAD_ERROR",
      );
    }
  }

  async getProjectFileTree(projectId: string): Promise<{
    projectId: string;
    rootPath: string;
    nodes: FileTreeNode[];
    totalFiles: number;
    totalFolders: number;
    totalSizeBytes: number;
  }> {
    const files = await projectFilesRepository.findByProject(projectId);

    const fileData = files.map((f) => ({
      path: f.path,
      isDirectory: f.isDirectory,
      extension: f.extension,
      sizeBytes: f.sizeBytes,
    }));

    const nodes = buildFileTree(fileData);
    const totalFiles = files.filter((f) => !f.isDirectory).length;
    const totalFolders = files.filter((f) => f.isDirectory).length;
    const totalSizeBytes = files
      .filter((f) => !f.isDirectory)
      .reduce((sum, f) => sum + f.sizeBytes, 0);

    return {
      projectId,
      rootPath: "/",
      nodes,
      totalFiles,
      totalFolders,
      totalSizeBytes,
    };
  }
}

export const uploadService = new UploadService();
