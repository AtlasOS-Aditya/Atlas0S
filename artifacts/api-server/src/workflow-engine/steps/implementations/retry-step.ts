import { BaseStep } from "../base-step";
import type { WorkflowContext, StepResult } from "../../types";

/**
 * RetryStep — wraps another step by step-id and retries it up to maxAttempts times.
 * The actual retry logic for individual steps is handled by WorkflowRunner;
 * this step is for explicitly scheduling a retry of a prior failed step.
 */
export class RetryStep extends BaseStep {
  async execute(context: WorkflowContext): Promise<StepResult> {
    const targetStepId = this.getConfig<string>("targetStepId", "");
    const maxAttempts = this.getConfig<number>("maxAttempts", 3);

    if (!targetStepId) {
      return this.failure("RetryStep: 'targetStepId' config is required");
    }

    return this.success({
      retryScheduled: true,
      targetStepId,
      maxAttempts,
      scheduledAt: new Date().toISOString(),
    });
  }
}
