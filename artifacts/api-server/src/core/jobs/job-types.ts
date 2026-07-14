/**
 * Atlas OS — Job System Types
 *
 * All job-related type definitions. No business logic here.
 */

// ─── Job Status ───────────────────────────────────────────────────────────────

export type JobStatus =
  | "pending"    // Queued, awaiting pickup
  | "running"    // Currently being processed
  | "completed"  // Finished successfully
  | "failed"     // Exhausted retries or fatal error
  | "cancelled"  // Cancelled before processing
  | "dead";      // Moved to dead letter queue

// ─── Retry Policy ─────────────────────────────────────────────────────────────

export interface RetryPolicy {
  /** Maximum number of retry attempts (0 = no retries) */
  maxAttempts: number;
  /** Initial delay between retries in milliseconds */
  initialDelayMs: number;
  /** Backoff multiplier applied to each subsequent retry */
  backoffMultiplier: number;
  /** Maximum delay cap in milliseconds */
  maxDelayMs: number;
}

export const DEFAULT_RETRY_POLICY: RetryPolicy = {
  maxAttempts: 3,
  initialDelayMs: 1_000,
  backoffMultiplier: 2,
  maxDelayMs: 30_000,
};

export const NO_RETRY_POLICY: RetryPolicy = {
  maxAttempts: 0,
  initialDelayMs: 0,
  backoffMultiplier: 1,
  maxDelayMs: 0,
};

// ─── Job Definition ───────────────────────────────────────────────────────────

export type JobPriority = "low" | "normal" | "high" | "critical";

export interface JobDefinition<TPayload = unknown> {
  /** Unique job name / type identifier */
  readonly name: string;
  /** Human-readable description */
  readonly description?: string;
  /** Default retry policy for this job type */
  readonly retryPolicy?: RetryPolicy;
  /** Default priority */
  readonly priority?: JobPriority;
  /** Maximum execution time before timeout (ms) */
  readonly timeoutMs?: number;
}

// ─── Job Instance ─────────────────────────────────────────────────────────────

export interface Job<TPayload = unknown> {
  /** Unique job instance ID (UUID) */
  readonly id: string;
  /** Job type name */
  readonly name: string;
  /** Job input data */
  readonly payload: TPayload;
  /** Current status */
  status: JobStatus;
  /** Job priority */
  readonly priority: JobPriority;
  /** Number of attempts made so far */
  attempts: number;
  /** Maximum attempts allowed */
  readonly maxAttempts: number;
  /** Last error message (if any) */
  lastError?: string;
  /** Scheduled run time (mutable — updated when a job is re-queued after failure) */
  scheduledAt: Date;
  /** Actual start time */
  startedAt?: Date;
  /** Completion time */
  completedAt?: Date;
  /** Correlation ID for tracing */
  readonly correlationId?: string;
}

// ─── Job Result ───────────────────────────────────────────────────────────────

export interface JobResult<TResult = unknown> {
  jobId: string;
  success: boolean;
  result?: TResult;
  error?: string;
  durationMs: number;
}

// ─── Well-known Job Names (Sprint 2+ implementations) ──────────────────────--

export const JOB_NAMES = {
  ZIP_EXTRACTION: "zip-extraction",
  PROJECT_ANALYSIS: "project-analysis",
  DEPLOYMENT: "deployment",
  MONITORING_SWEEP: "monitoring-sweep",
  NOTIFICATION_DISPATCH: "notification-dispatch",
} as const;

export type WellKnownJob = (typeof JOB_NAMES)[keyof typeof JOB_NAMES];
