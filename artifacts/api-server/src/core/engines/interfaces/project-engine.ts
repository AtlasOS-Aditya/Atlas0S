/**
 * Atlas OS — Project Engine Interface
 *
 * Orchestrates high-level project operations. Sprint 2+ will implement
 * a concrete ProjectEngineImpl that coordinates the project service,
 * upload pipeline, file indexer, and event emissions.
 */
export interface IProjectEngine {
  /** Sprint 2+: Kick off the full project onboarding pipeline */
  onboard(projectId: string): Promise<void>;

  /** Sprint 2+: Trigger re-analysis of all project files */
  reindex(projectId: string): Promise<void>;

  /** Sprint 2+: Clean up storage, files, and history for a project */
  purge(projectId: string): Promise<void>;
}
