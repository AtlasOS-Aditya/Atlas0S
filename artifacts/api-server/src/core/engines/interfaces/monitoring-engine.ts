/**
 * Atlas OS — Monitoring Engine Interface
 *
 * Collects metrics, traces, and alerts across projects and plugins.
 * Sprint 2+: Implement with IMonitoringPlugin backends.
 */
export interface MetricPoint {
  name: string;
  value: number;
  unit?: string;
  labels?: Record<string, string>;
  timestamp?: Date;
}

export interface HealthSummary {
  overall: "healthy" | "degraded" | "unhealthy";
  plugins: { name: string; status: string }[];
  database: { connected: boolean; latencyMs?: number };
  storage: { available: boolean };
  checkedAt: Date;
}

export interface IMonitoringEngine {
  /** Sprint 2+: Record a single metric data point */
  recordMetric(metric: MetricPoint): Promise<void>;

  /** Sprint 2+: Record an application error for tracking */
  recordError(error: Error, context?: Record<string, unknown>): Promise<void>;

  /** Sprint 2+: Return a health summary of all subsystems */
  healthSummary(): Promise<HealthSummary>;
}
