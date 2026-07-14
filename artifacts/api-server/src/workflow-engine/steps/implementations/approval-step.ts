import { BaseStep } from "../base-step";
import type { WorkflowContext, StepResult } from "../../types";

/**
 * ApprovalStep — halts the workflow until a human approves or rejects.
 * Approval/rejection is signalled via the PATCH /workflow-runs/:id endpoint
 * with variables: { approved: true | false, approverNote: "..." }
 */
export class ApprovalStep extends BaseStep {
  async execute(context: WorkflowContext): Promise<StepResult> {
    const approved = context.variables["approved"];
    const approverNote = context.variables["approverNote"] ?? "";

    if (approved === true) {
      return this.success({ approved: true, approverNote });
    }

    if (approved === false) {
      return this.failure(`Approval rejected: ${approverNote || "no reason provided"}`);
    }

    // Not yet decided — signal "waiting"
    const approvers = this.getConfig<string[]>("approvers", []);
    const message = this.getConfig<string>("message", "Approval required to continue");
    return {
      success: false,
      error: "WAITING:approved",
      output: { waitingFor: "approved", message, approvers },
    };
  }

  async health() {
    return { healthy: true, message: "ApprovalStep ready" };
  }
}
