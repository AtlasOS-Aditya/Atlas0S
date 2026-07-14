/**
 * Atlas OS — Typed Event Definitions
 *
 * All application events are strongly typed here.
 * New events are added here; subscribers never need to modify the event bus.
 *
 * Convention:
 *   - Every event carries metadata: correlationId, source, version
 *   - Events are immutable value objects (readonly properties)
 *   - Names are PascalCase noun phrases: "ProjectCreated", "ZipExtracted"
 */

// ─── Base ─────────────────────────────────────────────────────────────────────

export interface EventMetadata {
  /** Trace identifier — links events from the same request or job */
  readonly correlationId?: string;
  /** Component that published the event (e.g. "project-service") */
  readonly source?: string;
  /** Schema version for forward compatibility */
  readonly version?: number;
}

export interface AtlasEvent {
  readonly type: string;
  readonly timestamp: Date;
  readonly metadata?: EventMetadata;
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

// ─── Upload / ZIP Events ──────────────────────────────────────────────────────

export interface ZipUploadedEvent extends AtlasEvent {
  readonly type: "ZipUploaded";
  readonly projectId: string;
  readonly uploadId: string;
  readonly originalFilename: string;
  readonly sizeBytes: number;
}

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

/** Published when a plugin fails initialization or throws during a lifecycle call */
export interface PluginFailedEvent extends AtlasEvent {
  readonly type: "PluginFailed";
  readonly pluginType: string;
  readonly providerId: string;
  readonly error: string;
}

/** @deprecated use PluginFailed — kept for backward compat */
export interface PluginErrorEvent extends AtlasEvent {
  readonly type: "PluginError";
  readonly pluginType: string;
  readonly providerId: string;
  readonly error: string;
}

// ─── Future Pipeline Events (Sprint 2+) ──────────────────────────────────────

/** Published when analysis is requested for a project (Sprint 2+) */
export interface AnalysisRequestedEvent extends AtlasEvent {
  readonly type: "AnalysisRequested";
  readonly projectId: string;
  readonly requestedBy?: string;
}

/** Published when a deployment is triggered (Sprint 3+) */
export interface DeploymentRequestedEvent extends AtlasEvent {
  readonly type: "DeploymentRequested";
  readonly projectId: string;
  readonly targetProvider: string;
  readonly requestedBy?: string;
}

// ─── Analysis Events ──────────────────────────────────────────────────────────

export interface AnalysisStartedEvent extends AtlasEvent {
  readonly type: "AnalysisStarted";
  readonly projectId: string;
  readonly analysisId: string;
}

export interface AnalysisCompletedEvent extends AtlasEvent {
  readonly type: "AnalysisCompleted";
  readonly projectId: string;
  readonly analysisId: string;
  readonly durationMs: number;
  readonly healthScore: number;
}

export interface AnalysisFailedEvent extends AtlasEvent {
  readonly type: "AnalysisFailed";
  readonly projectId: string;
  readonly analysisId: string;
  readonly error: string;
}

// ─── Knowledge Graph Events ───────────────────────────────────────────────────

export interface GraphBuildStartedEvent extends AtlasEvent {
  readonly type: "GraphBuildStarted";
  readonly projectId: string;
  readonly graphId: string;
}

export interface GraphBuildCompletedEvent extends AtlasEvent {
  readonly type: "GraphBuildCompleted";
  readonly projectId: string;
  readonly graphId: string;
  readonly nodeCount: number;
  readonly relationshipCount: number;
}

export interface GraphBuildFailedEvent extends AtlasEvent {
  readonly type: "GraphBuildFailed";
  readonly projectId: string;
  readonly graphId: string;
  readonly error: string;
}

// ─── AI Engine Events ──────────────────────────────────────────────────────────

export interface AIContextBuildStartedEvent extends AtlasEvent {
  readonly type: "AIContextBuildStarted";
  readonly projectId: string;
  readonly contextId: string;
}

export interface AIContextBuildCompletedEvent extends AtlasEvent {
  readonly type: "AIContextBuildCompleted";
  readonly projectId: string;
  readonly contextId: string;
  readonly completenessScore: number;
  readonly decisionCount: number;
}

export interface AIContextBuildFailedEvent extends AtlasEvent {
  readonly type: "AIContextBuildFailed";
  readonly projectId: string;
  readonly contextId: string;
  readonly error: string;
}

export interface AIAnalysisCompletedEvent extends AtlasEvent {
  readonly type: "AIAnalysisCompleted";
  readonly projectId: string;
  readonly contextId: string;
  readonly decisionCount: number;
  readonly overallConfidence: number;
}

// ─── Workflow Events ──────────────────────────────────────────────────────────

export interface WorkflowStartedEvent extends AtlasEvent {
  readonly type: "WorkflowStarted";
  readonly runId: string;
  readonly definitionId: string;
  readonly projectId?: string;
}

export interface WorkflowCompletedEvent extends AtlasEvent {
  readonly type: "WorkflowCompleted";
  readonly runId: string;
}

export interface WorkflowFailedEvent extends AtlasEvent {
  readonly type: "WorkflowFailed";
  readonly runId: string;
  readonly error: string;
}

export interface WorkflowCancelledEvent extends AtlasEvent {
  readonly type: "WorkflowCancelled";
  readonly runId: string;
}

export interface WorkflowPausedEvent extends AtlasEvent {
  readonly type: "WorkflowPaused";
  readonly runId: string;
}

export interface WorkflowResumedEvent extends AtlasEvent {
  readonly type: "WorkflowResumed";
  readonly runId: string;
}

export interface WorkflowStepCompletedEvent extends AtlasEvent {
  readonly type: "WorkflowStepCompleted";
  readonly runId: string;
  readonly stepId: string;
  readonly stepName: string;
  readonly stepIndex: number;
  readonly status: string;
  readonly durationMs: number;
}

export interface WorkflowStepFailedEvent extends AtlasEvent {
  readonly type: "WorkflowStepFailed";
  readonly runId: string;
  readonly stepId: string;
  readonly stepName: string;
  readonly stepIndex: number;
  readonly status: string;
  readonly durationMs: number;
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
  ZipUploaded: ZipUploadedEvent;
  ProjectUploaded: ProjectUploadedEvent;
  ZipExtracted: ZipExtractedEvent;
  PluginRegistered: PluginRegisteredEvent;
  PluginLoaded: PluginLoadedEvent;
  PluginDisposed: PluginDisposedEvent;
  PluginFailed: PluginFailedEvent;
  PluginError: PluginErrorEvent;
  AnalysisRequested: AnalysisRequestedEvent;
  AnalysisStarted: AnalysisStartedEvent;
  AnalysisCompleted: AnalysisCompletedEvent;
  AnalysisFailed: AnalysisFailedEvent;
  GraphBuildStarted: GraphBuildStartedEvent;
  GraphBuildCompleted: GraphBuildCompletedEvent;
  GraphBuildFailed: GraphBuildFailedEvent;
  DeploymentRequested: DeploymentRequestedEvent;
  SystemStarted: SystemStartedEvent;
  SystemShuttingDown: SystemShuttingDownEvent;
  AIContextBuildStarted: AIContextBuildStartedEvent;
  AIContextBuildCompleted: AIContextBuildCompletedEvent;
  AIContextBuildFailed: AIContextBuildFailedEvent;
  AIAnalysisCompleted: AIAnalysisCompletedEvent;
  WorkflowStarted: WorkflowStartedEvent;
  WorkflowCompleted: WorkflowCompletedEvent;
  WorkflowFailed: WorkflowFailedEvent;
  WorkflowCancelled: WorkflowCancelledEvent;
  WorkflowPaused: WorkflowPausedEvent;
  WorkflowResumed: WorkflowResumedEvent;
  WorkflowStepCompleted: WorkflowStepCompletedEvent;
  WorkflowStepFailed: WorkflowStepFailedEvent;
};

export type AtlasEventType = keyof AtlasEventMap;
