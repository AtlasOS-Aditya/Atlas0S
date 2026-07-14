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

// ─── Display helpers ─────────────────────────────────────────────────────────

export const STATUS_LABELS: Record<DeploymentRunStatus, string> = {
  queued: "Queued",
  preparing: "Preparing",
  deploying_frontend: "Deploying Frontend",
  deploying_backend: "Deploying Backend",
  connecting_database: "Connecting Database",
  completed: "Completed",
  failed: "Failed",
  cancelled: "Cancelled",
};

export const STATUS_COLORS: Record<DeploymentRunStatus, string> = {
  queued: "text-slate-400",
  preparing: "text-blue-400",
  deploying_frontend: "text-violet-400",
  deploying_backend: "text-cyan-400",
  connecting_database: "text-teal-400",
  completed: "text-green-400",
  failed: "text-red-400",
  cancelled: "text-slate-500",
};

export const STATUS_BG: Record<DeploymentRunStatus, string> = {
  queued: "bg-slate-400/10 text-slate-400 border-slate-400/20",
  preparing: "bg-blue-400/10 text-blue-400 border-blue-400/20",
  deploying_frontend: "bg-violet-400/10 text-violet-400 border-violet-400/20",
  deploying_backend: "bg-cyan-400/10 text-cyan-400 border-cyan-400/20",
  connecting_database: "bg-teal-400/10 text-teal-400 border-teal-400/20",
  completed: "bg-green-400/10 text-green-400 border-green-400/20",
  failed: "bg-red-400/10 text-red-400 border-red-400/20",
  cancelled: "bg-slate-500/10 text-slate-500 border-slate-500/20",
};

export const LOG_LEVEL_COLORS: Record<DeploymentLogLevel, string> = {
  info: "text-slate-400",
  success: "text-green-400",
  warning: "text-amber-400",
  error: "text-red-400",
};

export const LOG_LEVEL_PREFIXES: Record<DeploymentLogLevel, string> = {
  info: "→",
  success: "✓",
  warning: "⚠",
  error: "✗",
};

export function isTerminalStatus(status: DeploymentRunStatus): boolean {
  return status === "completed" || status === "failed" || status === "cancelled";
}
