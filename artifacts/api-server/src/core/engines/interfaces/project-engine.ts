/**
 * Atlas OS — Project Engine Interface
 *
 * Orchestrates high-level project lifecycle operations beyond CRUD.
 * Sprint 2+ will implement a concrete ProjectEngineImpl that coordinates
 * the project service, upload pipeline, file indexer, and event emissions.
 */

export interface ProjectEngineConfig {
  enabled: boolean;
  autoIndex: boolean;
}

export interface IProjectEngine {
  /** Initialize the project engine */
  initialize(): Promise<void>;

  /** Shut down the engine gracefully */
  shutdown(): Promise<void>;

  /** Return the engine's current health */
  health(): Promise<{ status: "healthy" | "degraded" | "unhealthy"; message?: string }>;

  /** Return the active configuration */
  configuration(): ProjectEngineConfig;

  /** Sprint 2+: Kick off the full project onboarding pipeline */
  onboard(projectId: string): Promise<void>;

  /** Sprint 2+: Trigger re-analysis of all project files */
  reindex(projectId: string): Promise<void>;

  /** Sprint 2+: Clean up storage, files, and history for a project */
  purge(projectId: string): Promise<void>;
}
