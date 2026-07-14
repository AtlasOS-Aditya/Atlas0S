import { randomUUID } from "crypto";
import type { WorkflowDefinitionData, StepDefinition, WorkflowType, RetryPolicy } from "./types";

// ============================================================
// WorkflowBuilder — Fluent Builder Pattern
// ============================================================

export class WorkflowBuilder {
  private readonly id: string;
  private name: string;
  private type: WorkflowType;
  private description: string = "";
  private version: number = 1;
  private steps: StepDefinition[] = [];
  private variables: Record<string, unknown> = {};
  private tags: string[] = [];

  constructor(name: string, type: WorkflowType, id?: string) {
    this.id = id ?? randomUUID();
    this.name = name;
    this.type = type;
  }

  withDescription(desc: string): this {
    this.description = desc;
    return this;
  }

  withVersion(v: number): this {
    this.version = v;
    return this;
  }

  withVariable(key: string, value: unknown): this {
    this.variables[key] = value;
    return this;
  }

  withVariables(vars: Record<string, unknown>): this {
    this.variables = { ...this.variables, ...vars };
    return this;
  }

  withTags(...tags: string[]): this {
    this.tags = [...new Set([...this.tags, ...tags])];
    return this;
  }

  addStep(step: Omit<StepDefinition, "id"> & { id?: string }): this {
    this.steps.push({ id: randomUUID(), ...step, config: step.config ?? {} });
    return this;
  }

  addActionStep(name: string, action: string, config?: Record<string, unknown>): this {
    return this.addStep({ name, type: "action", config: { action, ...config } });
  }

  addValidationStep(name: string, requiredVariables?: string[], requiredContext?: string[]): this {
    return this.addStep({
      name,
      type: "validation",
      config: { requiredVariables: requiredVariables ?? [], requiredContext: requiredContext ?? [] },
    });
  }

  addConditionStep(name: string, expression: string): this {
    return this.addStep({ name, type: "condition", config: { expression }, condition: expression });
  }

  addDelayStep(name: string, delayMs: number): this {
    return this.addStep({ name, type: "delay", config: { delayMs } });
  }

  addNotificationStep(name: string, message: string, channel = "system"): this {
    return this.addStep({ name, type: "notification", config: { message, channel } });
  }

  addApprovalStep(name: string, message: string, approvers: string[] = []): this {
    return this.addStep({ name, type: "approval", config: { message, approvers } });
  }

  build(): WorkflowDefinitionData {
    const now = new Date();
    return {
      id: this.id,
      name: this.name,
      type: this.type,
      description: this.description,
      version: this.version,
      steps: this.steps,
      variables: this.variables,
      tags: this.tags,
      createdAt: now,
      updatedAt: now,
    };
  }

  static create(name: string, type: WorkflowType, id?: string): WorkflowBuilder {
    return new WorkflowBuilder(name, type, id);
  }
}
