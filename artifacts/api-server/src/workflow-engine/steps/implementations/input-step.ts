import { BaseStep } from "../base-step";
import type { WorkflowContext, StepResult } from "../../types";

/**
 * InputStep — waits for external data to be injected into workflow variables.
 * In automatic runs the input is expected to already exist in context.variables.
 * In manual runs this step puts the workflow into "waiting" state until
 * the PATCH /workflow-runs/:id endpoint is called with the required variables.
 */
export class InputStep extends BaseStep {
  async execute(context: WorkflowContext): Promise<StepResult> {
    const requiredKey = this.getConfig<string>("variableKey", "");
    const prompt = this.getConfig<string>("prompt", "Input required");

    if (!requiredKey) {
      return this.failure("InputStep: 'variableKey' config is required");
    }

    const provided = context.variables[requiredKey];
    if (provided !== undefined) {
      return this.success({ variableKey: requiredKey, value: provided });
    }

    // Signal to the runner that this step needs external input
    return {
      success: false,
      error: `WAITING:${requiredKey}`,
      output: { waitingFor: requiredKey, prompt },
    };
  }

  async validate() {
    const key = this.getConfig<string>("variableKey", "");
    if (!key) {
      return { valid: false, errors: ["InputStep requires a 'variableKey' config"] };
    }
    return { valid: true, errors: [] };
  }
}
