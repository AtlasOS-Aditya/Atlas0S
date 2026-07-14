import type { WorkflowDefinitionData, ValidationResult, StepDefinition } from "./types";
import { StepFactory } from "./steps/step-factory";

// ============================================================
// WorkflowValidator — validates definitions before execution.
// ============================================================

export const WorkflowValidator = {
  validateDefinition(def: WorkflowDefinitionData): ValidationResult {
    const errors: string[] = [];
    const warnings: string[] = [];

    if (!def.id) errors.push("Workflow definition must have an id");
    if (!def.name?.trim()) errors.push("Workflow definition must have a name");
    if (!def.type) errors.push("Workflow definition must have a type");

    if (!Array.isArray(def.steps)) {
      errors.push("Workflow steps must be an array");
    } else {
      const stepIds = new Set<string>();

      def.steps.forEach((step, i) => {
        const prefix = `Step[${i}] "${step.name ?? step.id}"`;

        if (!step.id) errors.push(`${prefix}: missing id`);
        if (!step.name) errors.push(`${prefix}: missing name`);
        if (!step.type) errors.push(`${prefix}: missing type`);

        if (step.id && stepIds.has(step.id)) {
          errors.push(`${prefix}: duplicate step id "${step.id}"`);
        }
        if (step.id) stepIds.add(step.id);

        // Validate step type is known
        if (step.type && !StepFactory.knownTypes().includes(step.type)) {
          errors.push(`${prefix}: unknown step type "${step.type}"`);
        }

        // Validate dependsOn references exist
        if (step.dependsOn) {
          for (const depId of step.dependsOn) {
            if (!stepIds.has(depId)) {
              warnings.push(`${prefix}: dependsOn "${depId}" references a step not yet defined`);
            }
          }
        }

        // Retry policy sanity
        if (step.retryPolicy) {
          if (step.retryPolicy.maxAttempts < 1) {
            errors.push(`${prefix}: retryPolicy.maxAttempts must be >= 1`);
          }
          if (step.retryPolicy.backoffMs < 0) {
            errors.push(`${prefix}: retryPolicy.backoffMs must be >= 0`);
          }
        }

        // Timeout sanity
        if (step.timeoutMs !== undefined && step.timeoutMs <= 0) {
          errors.push(`${prefix}: timeoutMs must be > 0`);
        }
      });
    }

    return { valid: errors.length === 0, errors, warnings };
  },

  validateStep(step: StepDefinition): ValidationResult {
    const errors: string[] = [];
    if (!step.id) errors.push("Step id is required");
    if (!step.name) errors.push("Step name is required");
    if (!step.type) errors.push("Step type is required");
    if (step.type && !StepFactory.knownTypes().includes(step.type)) {
      errors.push(`Unknown step type: ${step.type}`);
    }
    return { valid: errors.length === 0, errors };
  },
};
