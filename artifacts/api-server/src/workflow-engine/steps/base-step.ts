import type {
  StepDefinition,
  StepResult,
  StepHealth,
  ValidationResult,
  WorkflowContext,
  RetryPolicy,
} from "../types";

// ============================================================
// BaseStep — Abstract base for all workflow steps.
// Every step MUST implement execute(); all other lifecycle
// methods have safe defaults and may be overridden.
// ============================================================

export abstract class BaseStep {
  readonly id: string;
  readonly name: string;
  readonly type: string;

  constructor(protected readonly definition: StepDefinition) {
    this.id = definition.id;
    this.name = definition.name;
    this.type = definition.type;
  }

  // ---- Required ----

  /** Core execution logic. Must be implemented by every step. */
  abstract execute(context: WorkflowContext): Promise<StepResult>;

  // ---- Lifecycle (optional overrides) ----

  /** Called before execute(). Use for pre-checks, resource acquisition. */
  async initialize(context: WorkflowContext): Promise<void> {
    void context;
  }

  /** Validate that the step can run given the current context. */
  async validate(context: WorkflowContext): Promise<ValidationResult> {
    void context;
    return { valid: true, errors: [] };
  }

  /** Called when the step must be undone (e.g. on workflow rollback). */
  async rollback(context: WorkflowContext): Promise<void> {
    void context;
  }

  /** Called on retry attempt `attempt` (1-based). Default: re-executes. */
  async retry(context: WorkflowContext, attempt: number): Promise<StepResult> {
    void attempt;
    return this.execute(context);
  }

  /** Called when the step exceeds its timeoutMs. */
  async timeout(): Promise<void> {}

  /** Returns the current health of this step type. */
  async health(): Promise<StepHealth> {
    return { healthy: true, message: "OK" };
  }

  // ---- Helpers ----

  get retryPolicy(): RetryPolicy | undefined {
    return this.definition.retryPolicy;
  }

  get timeoutMs(): number | undefined {
    return this.definition.timeoutMs;
  }

  get condition(): string | undefined {
    return this.definition.condition;
  }

  protected getConfig<T>(key: string, fallback: T): T {
    const val = this.definition.config[key];
    return val !== undefined ? (val as T) : fallback;
  }

  protected success(output?: unknown, variables?: Record<string, unknown>): StepResult {
    return { success: true, output, variables };
  }

  protected failure(error: string): StepResult {
    return { success: false, error };
  }

  protected skipped(reason: string): StepResult {
    return { success: true, skipReason: reason };
  }
}
