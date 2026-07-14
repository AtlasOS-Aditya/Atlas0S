/**
 * AI Provider Plugin Interface
 * Abstracts AI/LLM providers (OpenAI, Gemini, Claude, Groq, etc.)
 * Sprint 2+: Implement concrete providers
 */
export interface AIMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface AICompletionOptions {
  model?: string;
  maxTokens?: number;
  temperature?: number;
  stream?: boolean;
}

export interface AICompletionResult {
  content: string;
  model: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

export interface IAIProviderPlugin {
  readonly name: string;
  readonly version: string;
  readonly providerId: string;
  isConfigured(): Promise<boolean>;
  complete(
    messages: AIMessage[],
    options?: AICompletionOptions,
  ): Promise<AICompletionResult>;
  getSupportedModels(): string[];
}
