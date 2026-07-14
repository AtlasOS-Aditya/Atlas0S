// ============================================================
// Workflow Engine — Core Types
// ============================================================

// ---- Enumerations ----

export type WorkflowStatus =
  | "draft"
  | "pending"
  | "running"
  | "waiting"
  | "paused"
  | "completed"
  | "failed"
  | "cancelled"
  | "retrying";

export type StepStatus =
  | "pending"
  | "running"
  | "completed"
  | "failed"
  | "skipped"
  | "retrying"
  | "cancelled";

export type StepType =
  | "action"
  | "condition"
  | "decision"
  | "input"
  | "approval"
  | "validation"
  | "notification"
  | "delay"
  | "retry"
  | "rollback";

export type WorkflowType =
  | "project_analysis"
  | "ai_context"
  | "decision"
  | "smart_question"
  | "deployment_planning"
  | "deployment"
  | "validation"
  | "monitoring"
  | "cost_optimization"
  | "migration";

export type ExecutionMode = "sequential" | "parallel" | "conditional";

export type ControlAction = "pause" | "resume" | "cancel";

// ---- Step Configuration ----

export interface RetryPolicy {
  maxAttempts: number;
  backoffMs: number;
  backoffMultiplier: number;
}

export interface StepDefinition {
  id: string;
  name: string;
  type: StepType;
  description?: string;
  config: Record<string, unknown>;
  retryPolicy?: RetryPolicy;
  timeoutMs?: number;
  dependsOn?: string[]; // step ids — empty = sequential; set = parallel fan-in
  condition?: string;   // simple expression: "variables.approved === true"
  executionMode?: ExecutionMode;
}

// ---- Workflow Definition ----

export interface WorkflowDefinitionData {
  id: string;
  name: string;
  type: WorkflowType;
  description: string;
  version: number;
  steps: StepDefinition[];
  variables: Record<string, unknown>;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
}

// ---- Workflow Context (what every step receives) ----

export interface WorkflowContext {
  projectId?: string;
  project?: unknown;
  knowledgeGraph?: unknown;
  aiContext?: unknown;
  decisionResults?: unknown;
  metadata: Record<string, unknown>;
  variables: Record<string, unknown>;
}

// ---- Step Results ----

export interface StepResult {
  success: boolean;
  output?: unknown;
  error?: string;
  skipReason?: string;
  variables?: Record<string, unknown>; // merged into run variables
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings?: string[];
}

export interface StepHealth {
  healthy: boolean;
  message: string;
  details?: Record<string, unknown>;
}

// ---- Step Run (runtime record) ----

export interface StepRunData {
  id: string;
  runId: string;
  stepId: string;
  stepName: string;
  stepIndex: number;
  stepType: StepType;
  status: StepStatus;
  result?: unknown;
  error?: string;
  attempts: number;
  durationMs?: number;
  startedAt?: Date;
  completedAt?: Date;
  createdAt: Date;
}

// ---- Workflow Run (runtime record) ----

export interface WorkflowRunData {
  id: string;
  definitionId: string;
  definition?: WorkflowDefinitionData;
  projectId?: string;
  status: WorkflowStatus;
  currentStepIndex: number;
  totalSteps: number;
  context: WorkflowContext;
  variables: Record<string, unknown>;
  stepRuns: StepRunData[];
  error?: string;
  startedAt?: Date;
  completedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

// ---- Workflow History Entry ----

export interface WorkflowHistoryEntry {
  id: string;
  runId: string;
  eventType: string;
  fromStatus?: string;
  toStatus?: string;
  stepId?: string;
  payload: Record<string, unknown>;
  createdAt: Date;
}

// ---- Runner Options ----

export interface RunnerOptions {
  dryRun?: boolean;
  skipValidation?: boolean;
  variables?: Record<string, unknown>;
}

// ---- Plugin Interface Types ----

export interface WorkflowPlugin {
  id: string;
  name: string;
  version: string;
}
