// ============================================================
// Atlas OS — Workflow Engine frontend types
// Mirrors artifacts/api-server/src/workflow-engine/types.ts
// ============================================================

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

export type ControlAction = "pause" | "resume" | "cancel";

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
  dependsOn?: string[];
  condition?: string;
}

export interface WorkflowDefinition {
  id: string;
  name: string;
  type: WorkflowType;
  description: string;
  version: number;
  steps: StepDefinition[];
  variables: Record<string, unknown>;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface WorkflowContext {
  projectId?: string;
  variables: Record<string, unknown>;
  metadata: Record<string, unknown>;
}

export interface StepRun {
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
  startedAt?: string;
  completedAt?: string;
  createdAt: string;
}

export interface WorkflowRun {
  id: string;
  definitionId: string;
  definition?: WorkflowDefinition;
  projectId?: string;
  status: WorkflowStatus;
  currentStepIndex: number;
  totalSteps: number;
  context: WorkflowContext;
  variables: Record<string, unknown>;
  stepRuns: StepRun[];
  error?: string;
  startedAt?: string;
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface WorkflowHistoryEntry {
  id: string;
  runId: string;
  eventType: string;
  fromStatus?: string;
  toStatus?: string;
  stepId?: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface StartRunRequest {
  definitionId?: string;
  type?: WorkflowType;
  projectId?: string;
  variables?: Record<string, unknown>;
}
