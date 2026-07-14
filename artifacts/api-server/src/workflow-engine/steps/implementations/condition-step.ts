import { BaseStep } from "../base-step";
import type { WorkflowContext, StepResult } from "../../types";
import { evaluateExpression } from "../../workflow-context";

/** ConditionStep — evaluates a boolean expression and branches workflow execution. */
export class ConditionStep extends BaseStep {
  async execute(context: WorkflowContext): Promise<StepResult> {
    const expression = this.getConfig<string>("expression", this.definition.condition ?? "true");
    const result = evaluateExpression(expression, context);

    if (result) {
      return this.success({ conditionMet: true, expression });
    }

    return this.skipped(`Condition not met: ${expression}`);
  }

  async validate(context: WorkflowContext) {
    const expression = this.getConfig<string>("expression", this.definition.condition ?? "");
    if (!expression) {
      return { valid: false, errors: ["ConditionStep requires an 'expression' config or 'condition' field"] };
    }
    return { valid: true, errors: [] };
  }
}
