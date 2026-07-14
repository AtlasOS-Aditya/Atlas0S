import { BaseStep } from "../base-step";
import type { WorkflowContext, StepResult } from "../../types";

/** DecisionStep — reads the AI Decision Engine results and routes the workflow accordingly. */
export class DecisionStep extends BaseStep {
  async execute(context: WorkflowContext): Promise<StepResult> {
    const decisionType = this.getConfig<string>("decisionType", "");
    const minConfidence = this.getConfig<number>("minConfidence", 0.5);

    const decisions = context.decisionResults as Array<{ decisionType: string; confidence: number; status: string }> | undefined;

    if (!decisions || decisions.length === 0) {
      return this.success({
        decisionType,
        found: false,
        reason: "No decision results in context — run AI Context step first",
      });
    }

    if (decisionType) {
      const match = decisions.find((d) => d.decisionType === decisionType);
      if (!match) {
        return this.success({ decisionType, found: false });
      }
      const meetsThreshold = match.confidence >= minConfidence;
      return this.success({ decisionType, found: true, confidence: match.confidence, meetsThreshold, status: match.status });
    }

    // No specific type — summarise all decisions
    const summary = decisions.map((d) => ({
      type: d.decisionType,
      confidence: d.confidence,
      status: d.status,
      meetsThreshold: d.confidence >= minConfidence,
    }));

    return this.success({ summary });
  }
}
