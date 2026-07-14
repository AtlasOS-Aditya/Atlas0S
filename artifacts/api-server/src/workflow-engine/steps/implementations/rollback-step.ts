import { BaseStep } from "../base-step";
import type { WorkflowContext, StepResult } from "../../types";

/**
 * RollbackStep — invokes rollback() on prior steps in reverse order.
 * The runner collects completed steps' rollback functions; this step
 * triggers them and records the outcome.
 */
export class RollbackStep extends BaseStep {
  async execute(context: WorkflowContext): Promise<StepResult> {
    const rollbackFns = context.metadata?.rollbackHandlers as Array<() => Promise<void>> | undefined;
    const errors: string[] = [];
    let rolled = 0;

    if (rollbackFns && rollbackFns.length > 0) {
      for (const fn of [...rollbackFns].reverse()) {
        try {
          await fn();
          rolled++;
        } catch (err) {
          errors.push(err instanceof Error ? err.message : String(err));
        }
      }
    }

    if (errors.length > 0) {
      return this.failure(`Rollback partial: ${rolled} succeeded, errors: ${errors.join("; ")}`);
    }

    return this.success({ rolledBack: rolled });
  }
}
