import { BaseStep } from "../base-step";
import type { WorkflowContext, StepResult } from "../../types";

/** ActionStep — executes a named, registered action against the workflow context. */
export class ActionStep extends BaseStep {
  async execute(context: WorkflowContext): Promise<StepResult> {
    const action = this.getConfig<string>("action", "");
    if (!action) return this.failure("ActionStep: no 'action' configured");

    // Actions are resolved by name from context metadata
    const actionFn = context.metadata?.actions as Record<string, (ctx: WorkflowContext) => Promise<unknown>>;
    if (actionFn && typeof actionFn[action] === "function") {
      const output = await actionFn[action](context);
      return this.success(output);
    }

    // No registered handler — record as a no-op with the action name for observability
    return this.success({ action, executed: false, reason: "no handler registered" });
  }

  async health() {
    return { healthy: true, message: `ActionStep[${this.getConfig("action", "?")}] ready` };
  }
}
