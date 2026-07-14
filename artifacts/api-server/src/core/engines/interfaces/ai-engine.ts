/**
 * Atlas OS — AI Engine Interface
 *
 * Unified interface to AI/LLM capabilities regardless of provider.
 * Sprint 2+: Implement with IAIProviderPlugin backends.
 */

export interface AIEngineConfig {
  enabled: boolean;
  defaultModel?: string;
  defaultProvider?: string;
  maxTokens?: number;
}

export interface IAIEngine {
  /** Initialize the AI engine */
  initialize(): Promise<void>;

  /** Shut down the engine gracefully */
  shutdown(): Promise<void>;

  /** Return the engine's current health */
  health(): Promise<{ status: "healthy" | "degraded" | "unhealthy"; message?: string }>;

  /** Return the active configuration */
  configuration(): AIEngineConfig;

  /** Sprint 2+: Check if at least one AI provider is configured and reachable */
  isAvailable(): Promise<boolean>;

  /** Sprint 2+: Send a prompt to the configured LLM provider */
  prompt(message: string, options?: { model?: string; maxTokens?: number }): Promise<string>;

  /** Sprint 2+: Context-aware code suggestion for a project */
  suggestCode(projectId: string, context: string): Promise<string>;
}
