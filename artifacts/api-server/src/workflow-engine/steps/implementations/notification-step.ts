import { BaseStep } from "../base-step";
import type { WorkflowContext, StepResult } from "../../types";

/**
 * NotificationStep — records a notification payload in workflow output.
 * Actual delivery (email, webhook, Slack) is wired by a plugin registering
 * a "notify" action handler in context.metadata.actions.
 */
export class NotificationStep extends BaseStep {
  async execute(context: WorkflowContext): Promise<StepResult> {
    const channel = this.getConfig<string>("channel", "system");
    const message = this.interpolate(this.getConfig<string>("message", "Workflow notification"), context);
    const level = this.getConfig<string>("level", "info");

    const payload = { channel, message, level, sentAt: new Date().toISOString() };

    // Attempt delivery via registered action
    const actions = context.metadata?.actions as Record<string, (ctx: WorkflowContext, payload: unknown) => Promise<unknown>> | undefined;
    if (actions?.["notify"]) {
      await actions["notify"](context, payload);
    }

    return this.success(payload);
  }

  private interpolate(template: string, context: WorkflowContext): string {
    return template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
      return String(context.variables[key] ?? context.metadata?.[key] ?? `{{${key}}}`);
    });
  }
}
