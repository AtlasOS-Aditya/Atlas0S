/**
 * Atlas OS — AI Engine Interface
 *
 * Provides a unified interface to AI/LLM capabilities regardless of provider.
 * Sprint 2+: Implement with IAIProviderPlugin backends.
 */
export interface AIPromptOptions {
  model?: string;
  maxTokens?: number;
  temperature?: number;
  systemPrompt?: string;
}

export interface AIResponse {
  content: string;
  model: string;
  provider: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

export interface IAIEngine {
  /** Sprint 2+: Send a prompt and receive a response */
  prompt(userMessage: string, options?: AIPromptOptions): Promise<AIResponse>;

  /** Sprint 2+: Generate code suggestions for a project */
  suggestCode(projectId: string, context: string): Promise<string>;

  /** Sprint 2+: Check if any AI provider is configured */
  isAvailable(): Promise<boolean>;
}
