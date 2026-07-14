/**
 * DecisionEngine — orchestrates the full decision pipeline:
 * Context → Rule Engine → Recommendation Engine → Explanation Engine → Decision
 *
 * Every decision MUST have an explanation (WHY/HOW/TRADEOFFS/RISKS/ALTERNATIVES).
 * No external LLM calls. Fully deterministic and testable.
 */
import { v4 as uuidv4 } from "uuid";
import { ruleEngine } from "../rules/rule-engine";
import { recommendationEngine } from "./recommendation-engine";
import { explanationEngine } from "./explanation-engine";
import { ALL_RULES } from "../rules/all-rules";
import type {
  AIContext,
  Decision,
  DecisionResult,
  DecisionType,
  DecisionStatus,
} from "../types";

const DECISION_TYPES: DecisionType[] = [
  "deployment",
  "hosting",
  "database",
  "security",
  "architecture",
  "cost",
  "performance",
  "scalability",
  "monitoring",
  "migration",
];

export class DecisionEngine {
  /**
   * Run the full decision pipeline for a project context.
   * Produces one Decision per type, each with recommendations and explanation.
   */
  async analyze(ctx: AIContext, contextId: string): Promise<DecisionResult> {
    const decisions: Decision[] = [];

    for (const decisionType of DECISION_TYPES) {
      const decision = this._makeDecision(ctx, contextId, decisionType);
      decisions.push(decision);
    }

    const overallConfidence = decisions.length > 0
      ? decisions.reduce((sum, d) => sum + d.confidence, 0) / decisions.length
      : 0;

    const allRecs = decisions.flatMap(d => d.recommendations);
    const criticalCount = allRecs.filter(r => r.priority === "critical").length;
    const highCount = allRecs.filter(r => r.priority === "high").length;

    return {
      decisions,
      overallConfidence,
      totalRecommendations: allRecs.length,
      criticalCount,
      highCount,
      generatedAt: new Date().toISOString(),
    };
  }

  /**
   * Run the decision pipeline for a single decision type.
   */
  analyzeType(ctx: AIContext, contextId: string, decisionType: DecisionType): Decision {
    return this._makeDecision(ctx, contextId, decisionType);
  }

  // ─── Internal ──────────────────────────────────────────────────────────────

  private _makeDecision(ctx: AIContext, contextId: string, decisionType: DecisionType): Decision {
    // 1. Rule Engine
    const ruleResult = ruleEngine.evaluate(ctx, ALL_RULES, decisionType);

    // 2. Determine status from confidence + context completeness
    const adjustedConfidence = ruleResult.confidence * (ctx.completenessScore / 100);
    const status: DecisionStatus =
      ctx.completenessScore < 30 ? "insufficient_data"
      : adjustedConfidence >= 0.6 ? "confident"
      : "uncertain";

    // 3. Recommendations
    const recommendations = recommendationEngine.generate(ctx, decisionType, ruleResult);

    // 4. Explanation — MUST always be present
    const explanation = explanationEngine.explain(ctx, decisionType, ruleResult);

    // 5. Summary
    const summary = this._buildSummary(decisionType, adjustedConfidence, recommendations.length, ruleResult.signals);

    return {
      id: uuidv4(),
      projectId: ctx.projectId,
      contextId,
      decisionType,
      status,
      confidence: adjustedConfidence,
      summary,
      recommendations,
      explanation,
      ruleEngineResult: ruleResult,
      generatedAt: new Date().toISOString(),
    };
  }

  private _buildSummary(
    type: DecisionType,
    confidence: number,
    recCount: number,
    signals: string[],
  ): string {
    const confidenceLabel = confidence >= 0.7 ? "high" : confidence >= 0.4 ? "medium" : "low";
    const recLabel = recCount === 0 ? "no recommendations" : `${recCount} recommendation${recCount !== 1 ? "s" : ""}`;
    const signalLabel = signals.length > 0 ? ` Matched signals: ${signals.slice(0, 3).join(", ")}${signals.length > 3 ? ` (+${signals.length - 3} more)` : ""}.` : "";

    return `${type.charAt(0).toUpperCase() + type.slice(1)} confidence: ${confidenceLabel} (${Math.round(confidence * 100)}%). ${recLabel}.${signalLabel}`;
  }
}

export const decisionEngine = new DecisionEngine();
