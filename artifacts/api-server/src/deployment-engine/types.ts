// ─── Deployment Run ───────────────────────────────────────────────────────────

export type DeploymentRunStatus =
  | "queued"
  | "preparing"
  | "deploying_frontend"
  | "deploying_backend"
  | "connecting_database"
  | "completed"
  | "failed"
  | "cancelled";

export type DeploymentLogLevel = "info" | "success" | "warning" | "error";

export interface DeploymentRun {
  id: string;
  projectId: string;
  planId: string | null;
  status: DeploymentRunStatus;
  triggeredAt: string;
  completedAt: string | null;
  updatedAt: string;
  errorMessage: string | null;
  frontendUrl: string | null;
  backendUrl: string | null;
  databaseUrl: string | null;
  frontendProvider: string | null;
  backendProvider: string | null;
  databaseProvider: string | null;
  metadata: Record<string, unknown> | null;
}

export interface DeploymentLog {
  id: string;
  runId: string;
  step: string;
  provider: string | null;
  level: DeploymentLogLevel;
  message: string;
  timestamp: string;
}

// ─── Input ────────────────────────────────────────────────────────────────────

export interface StartDeploymentInput {
  projectId: string;
  planId?: string | null;
}

// ─── Provider Results ─────────────────────────────────────────────────────────

export interface ProviderDeployResult {
  success: boolean;
  url?: string;
  message: string;
  logs: Array<{ level: DeploymentLogLevel; message: string }>;
}
