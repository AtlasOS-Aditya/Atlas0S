/**
 * Atlas OS — AI Provider Interface
 *
 * Abstracts large language model providers.
 * Sprint 2+ implementations: OpenAI, Anthropic, Google Gemini.
 */
import type { IProvider } from "./types";

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface CompletionOptions {
  model?: string;
  maxTokens?: number;
  temperature?: number;
  systemPrompt?: string;
}

export interface CompletionResult {
  content: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  finishReason: "stop" | "length" | "error";
}

export interface IAIProvider extends IProvider {
  /** Check if this provider is configured and available */
  isAvailable(): Promise<boolean>;

  /** Send a simple prompt and get a text response */
  prompt(message: string, options?: CompletionOptions): Promise<CompletionResult>;

  /** Send a multi-turn conversation */
  chat(messages: ChatMessage[], options?: CompletionOptions): Promise<CompletionResult>;

  /** List available models for this provider */
  listModels(): Promise<string[]>;
}
