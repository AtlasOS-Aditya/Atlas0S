/**
 * Atlas OS — Typed Event Definitions
 *
 * All application events are strongly typed here.
 * New events are added here; subscribers never need to modify the event bus.
 */

// ─── Base ─────────────────────────────────────────────────────────────────────

export interface AtlasEvent {
  readonly type: string;
  readonly timestamp: Date;
}

// ─── Project Events ───────────────────────────────────────────────────────────

export interface ProjectCreatedEvent extends AtlasEvent {
  readonly type: "ProjectCreated";
  readonly projectId: string;
  readonly projectName: string;
}

export interface ProjectUpdatedEvent extends AtlasEvent {
  readonly type: "ProjectUpdated";
  readonly projectId: string;
  readonly projectName: string;
  readonly changes: Record<string, unknown>;
}

export interface ProjectDeletedEvent extends AtlasEvent {
  readonly type: "ProjectDeleted";
  readonly projectId: string;
  readonly projectName: string;
}

export interface ProjectArchivedEvent extends AtlasEvent {
  readonly type: "ProjectArchived";
  readonly projectId: string;
  readonly projectName: string;
}

export interface ProjectUnarchivedEvent extends AtlasEvent {
  readonly type: "ProjectUnarchived";
  readonly projectId: string;
  readonly projectName: string;
}

// ─── Upload Events ────────────────────────────────────────────────────────────

export interface ProjectUploadedEvent extends AtlasEvent {
  readonly type: "ProjectUploaded";
  readonly projectId: string;
  readonly uploadId: string;
  readonly originalFilename: string;
  readonly sizeBytes: number;
}

export interface ZipExtractedEvent extends AtlasEvent {
  readonly type: "ZipExtracted";
  readonly projectId: string;
  readonly uploadId: string;
  readonly fileCount: number;
  readonly folderCount: number;
  readonly totalSizeBytes: number;
}

// ─── Plugin Events ────────────────────────────────────────────────────────────

export interface PluginRegisteredEvent extends AtlasEvent {
  readonly type: "PluginRegistered";
  readonly pluginType: string;
  readonly providerId: string;
  readonly pluginName: string;
  readonly pluginVersion: string;
}

export interface PluginLoadedEvent extends AtlasEvent {
  readonly type: "PluginLoaded";
  readonly pluginType: string;
  readonly providerId: string;
}

export interface PluginDisposedEvent extends AtlasEvent {
  readonly type: "PluginDisposed";
  readonly pluginType: string;
  readonly providerId: string;
}

export interface PluginErrorEvent extends AtlasEvent {
  readonly type: "PluginError";
  readonly pluginType: string;
  readonly providerId: string;
  readonly error: string;
}

// ─── System Events ────────────────────────────────────────────────────────────

export interface SystemStartedEvent extends AtlasEvent {
  readonly type: "SystemStarted";
  readonly port: number;
}

export interface SystemShuttingDownEvent extends AtlasEvent {
  readonly type: "SystemShuttingDown";
}

// ─── Union ────────────────────────────────────────────────────────────────────

export type AtlasEventMap = {
  ProjectCreated: ProjectCreatedEvent;
  ProjectUpdated: ProjectUpdatedEvent;
  ProjectDeleted: ProjectDeletedEvent;
  ProjectArchived: ProjectArchivedEvent;
  ProjectUnarchived: ProjectUnarchivedEvent;
  ProjectUploaded: ProjectUploadedEvent;
  ZipExtracted: ZipExtractedEvent;
  PluginRegistered: PluginRegisteredEvent;
  PluginLoaded: PluginLoadedEvent;
  PluginDisposed: PluginDisposedEvent;
  PluginError: PluginErrorEvent;
  SystemStarted: SystemStartedEvent;
  SystemShuttingDown: SystemShuttingDownEvent;
};

export type AtlasEventType = keyof AtlasEventMap;
