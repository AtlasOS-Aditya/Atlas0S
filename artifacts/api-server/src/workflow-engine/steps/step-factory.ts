import type { StepDefinition, StepType } from "../types";
import type { BaseStep } from "./base-step";
import { ActionStep } from "./implementations/action-step";
import { ConditionStep } from "./implementations/condition-step";
import { DecisionStep } from "./implementations/decision-step";
import { InputStep } from "./implementations/input-step";
import { ApprovalStep } from "./implementations/approval-step";
import { ValidationStep } from "./implementations/validation-step";
import { NotificationStep } from "./implementations/notification-step";
import { DelayStep } from "./implementations/delay-step";
import { RetryStep } from "./implementations/retry-step";
import { RollbackStep } from "./implementations/rollback-step";

// ============================================================
// StepFactory — Factory Pattern
// Maps StepType → BaseStep implementation.
// Plugins may register additional factories via registerFactory().
// ============================================================

type StepConstructor = new (definition: StepDefinition) => BaseStep;

const builtinFactories: Record<StepType, StepConstructor> = {
  action: ActionStep,
  condition: ConditionStep,
  decision: DecisionStep,
  input: InputStep,
  approval: ApprovalStep,
  validation: ValidationStep,
  notification: NotificationStep,
  delay: DelayStep,
  retry: RetryStep,
  rollback: RollbackStep,
};

const pluginFactories = new Map<string, StepConstructor>();

export const StepFactory = {
  create(definition: StepDefinition): BaseStep {
    const pluginCtor = pluginFactories.get(definition.type);
    if (pluginCtor) return new pluginCtor(definition);

    const BuiltinCtor = builtinFactories[definition.type as StepType];
    if (!BuiltinCtor) {
      throw new Error(`StepFactory: unknown step type "${definition.type}"`);
    }
    return new BuiltinCtor(definition);
  },

  /** Register a custom step type from a plugin. */
  registerFactory(type: string, ctor: StepConstructor): void {
    pluginFactories.set(type, ctor);
  },

  /** List all known step types (builtin + plugin). */
  knownTypes(): string[] {
    return [...Object.keys(builtinFactories), ...Array.from(pluginFactories.keys())];
  },
};
