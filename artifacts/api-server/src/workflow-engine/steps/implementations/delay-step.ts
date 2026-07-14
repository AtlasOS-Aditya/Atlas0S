import { BaseStep } from "../base-step";
import type { WorkflowContext, StepResult } from "../../types";

/** DelayStep — pauses execution for a configurable duration (ms). */
export class DelayStep extends BaseStep {
  async execute(_context: WorkflowContext): Promise<StepResult> {
    const delayMs = this.getConfig<number>("delayMs", 1000);
    const maxDelayMs = 60_000; // safety cap: 1 minute

    const actual = Math.min(delayMs, maxDelayMs);
    await new Promise<void>((resolve) => setTimeout(resolve, actual));

    return this.success({ delayMs: actual });
  }

  async validate() {
    const delayMs = this.getConfig<number>("delayMs", 0);
    if (delayMs < 0) {
      return { valid: false, errors: ["DelayStep: delayMs must be >= 0"] };
    }
    return { valid: true, errors: [] };
  }
}
