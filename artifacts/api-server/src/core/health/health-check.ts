/**
 * Atlas OS — Health Check Types and Interfaces
 *
 * Defines the shape of health checks used by the HealthRegistry.
 * Three check categories:
 *   - liveness:   Is the process alive and not deadlocked?
 *   - readiness:  Is the service ready to accept traffic?
 *   - dependency: Is an external dependency reachable?
 */

// ─── Result Types ─────────────────────────────────────────────────────────────

export type HealthStatus = "healthy" | "degraded" | "unhealthy";

export interface HealthCheckResult {
  /** Unique check name */
  name: string;
  /** Result status */
  status: HealthStatus;
  /** Human-readable message */
  message?: string;
  /** Additional diagnostics */
  details?: Record<string, unknown>;
  /** How long the check took in ms */
  durationMs: number;
  /** When the check completed */
  checkedAt: Date;
}

export interface AggregateHealthResult {
  /** Overall status — worst of all individual checks */
  status: HealthStatus;
  /** ISO timestamp */
  timestamp: string;
  /** Individual check results */
  checks: HealthCheckResult[];
  /** Total time to complete all checks */
  durationMs: number;
}

// ─── Check Interface ──────────────────────────────────────────────────────────

export type HealthCheckCategory = "liveness" | "readiness" | "dependency";

export interface IHealthCheck {
  /** Unique name for this check */
  readonly name: string;
  /** Category determines when/how this check is run */
  readonly category: HealthCheckCategory;
  /** Run the check and return a result */
  check(): Promise<HealthCheckResult>;
}

// ─── Built-in Check Implementations ──────────────────────────────────────────

/**
 * A simple "always healthy" check — useful as a liveness probe.
 */
export class ProcessLivenessCheck implements IHealthCheck {
  readonly name = "process-liveness";
  readonly category: HealthCheckCategory = "liveness";

  async check(): Promise<HealthCheckResult> {
    const start = Date.now();
    return {
      name: this.name,
      status: "healthy",
      message: "Process is alive",
      details: {
        pid: process.pid,
        uptimeSeconds: Math.floor(process.uptime()),
        memoryMb: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
      },
      durationMs: Date.now() - start,
      checkedAt: new Date(),
    };
  }
}

/**
 * Check heap memory against a configurable threshold.
 */
export class MemoryHealthCheck implements IHealthCheck {
  readonly name = "memory";
  readonly category: HealthCheckCategory = "liveness";

  constructor(private readonly thresholdMb: number = 500) {}

  async check(): Promise<HealthCheckResult> {
    const start = Date.now();
    const { heapUsed, heapTotal } = process.memoryUsage();
    const heapUsedMb = Math.round(heapUsed / 1024 / 1024);
    const heapTotalMb = Math.round(heapTotal / 1024 / 1024);
    const status: HealthStatus = heapUsedMb > this.thresholdMb ? "degraded" : "healthy";

    return {
      name: this.name,
      status,
      message: status === "healthy"
        ? `Heap usage ${heapUsedMb}MB / ${heapTotalMb}MB`
        : `Heap usage ${heapUsedMb}MB exceeds threshold ${this.thresholdMb}MB`,
      details: { heapUsedMb, heapTotalMb, thresholdMb: this.thresholdMb },
      durationMs: Date.now() - start,
      checkedAt: new Date(),
    };
  }
}
