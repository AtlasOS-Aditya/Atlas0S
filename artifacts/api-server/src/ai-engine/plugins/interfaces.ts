/**
 * Atlas OS — AI Engine Plugin Interfaces
 *
 * These interfaces define the extension points for future AI provider
 * integrations. Implementations are NOT provided here — only the contracts.
 *
 * Future AI providers (OpenAI, Gemini, Claude, etc.) implement these
 * interfaces to enrich — never replace — the rule-based decisions.
 */

import type { AIContext, Decision, DecisionType, RuleEngineResult, Recommendation, Explanation } from "../types";

/**
 * AIProviderPlugin — integrates an external LLM for enrichment.
 * Implementations receive the AIContext and rule-based decisions,
 * and may return enriched explanations or additional recommendations.
 *
 * NOT implemented in Mission 5.
 */
export interface AIProviderPlugin {
  readonly providerId: string;
  readonly displayName: string;
  readonly version: string;

  /** Whether this provider is currently available (API key present, etc.) */
  isAvailable(): Promise<boolean>;

  /**
   * Enrich a rule-based decision with LLM-generated insight.
   * Must never replace the rule-based result — only extend it.
   */
  enrichDecision(context: AIContext, decision: Decision): Promise<Decision>;

  /**
   * Generate a natural-language explanation for a decision.
   * Returns null if unavailable; rule-based explanation is used as fallback.
   */
  generateExplanation(context: AIContext, decisionType: DecisionType, ruleResult: RuleEngineResult): Promise<Explanation | null>;
}

/**
 * DecisionProvider — alternative decision strategy implementations.
 * The default DecisionEngine uses the RuleEngine; a DecisionProvider
 * can substitute a different strategy (ML model, external API, etc.).
 *
 * NOT implemented in Mission 5.
 */
export interface DecisionProvider {
  readonly providerId: string;

  /** Can this provider handle the given decision type? */
  supports(decisionType: DecisionType): boolean;

  /** Produce a decision for the given context and type */
  decide(context: AIContext, decisionType: DecisionType): Promise<Omit<Decision, "id" | "projectId" | "contextId" | "generatedAt">>;
}

/**
 * ContextProvider — augments the AIContext with additional data sources.
 * Examples: live dependency vulnerability feeds, cloud pricing APIs,
 * repository metadata from GitHub, etc.
 *
 * NOT implemented in Mission 5.
 */
export interface ContextProvider {
  readonly providerId: string;

  /** Augment the context with additional data from an external source */
  augment(context: AIContext): Promise<Partial<AIContext>>;
}

/**
 * ReasoningProvider — pluggable reasoning strategy.
 * The default is rule-based. Future implementations could use
 * symbolic reasoning engines, probabilistic models, or hybrid approaches.
 *
 * NOT implemented in Mission 5.
 */
export interface ReasoningProvider {
  readonly providerId: string;

  /** Score a context against a set of signals and return confidence 0–1 */
  score(context: AIContext, signals: string[]): Promise<number>;

  /** Produce a ranked list of recommendations for a decision type */
  recommend(context: AIContext, decisionType: DecisionType): Promise<Recommendation[]>;
}
