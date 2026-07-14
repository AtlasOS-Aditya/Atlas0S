import { BaseStep } from "../base-step";
import type { WorkflowContext, StepResult } from "../../types";

/** ValidationStep — asserts that required context/variables are present and correct. */
export class ValidationStep extends BaseStep {
  async execute(context: WorkflowContext): Promise<StepResult> {
    const requiredVars = this.getConfig<string[]>("requiredVariables", []);
    const requiredContext = this.getConfig<string[]>("requiredContext", []);
    const errors: string[] = [];

    for (const key of requiredVars) {
      if (context.variables[key] === undefined || context.variables[key] === null) {
        errors.push(`Missing required variable: ${key}`);
      }
    }

    for (const key of requiredContext) {
      if ((context as unknown as Record<string, unknown>)[key] === undefined) {
        errors.push(`Missing required context field: ${key}`);
      }
    }

    if (errors.length > 0) {
      return this.failure(`Validation failed: ${errors.join("; ")}`);
    }

    return this.success({ validated: true, checks: requiredVars.length + requiredContext.length });
  }
}
