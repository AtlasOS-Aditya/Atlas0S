/**
 * Atlas OS — Monitoring Engine Interface
 *
 * Collects metrics, tracks errors, and surfaces system health.
 * Sprint 2+: Implement with IMonitoringPlugin backends.
 */

export interface MetricDataPoint {
  name: string;
  value: number;
  unit?: string;
  tags?: Record<string, string>;
  timestamp?: Date;
}

export interface MonitoringEngineConfig {
  enabled: boolean;
  flushIntervalMs?: number;
  sampleRate?: number;
}

export interface IMonitoringEngine {
  /** Initialize the monitoring engine */
  initialize(): Promise<void>;

  /** Shut down the engine gracefully */
  shutdown(): Promise<void>;

  /** Return the engine's current health */
  health(): Promise<{ status: "healthy" | "degraded" | "unhealthy"; message?: string }>;

  /** Return the active configuration */
  configuration(): MonitoringEngineConfig;

  /** Sprint 2+: Record a custom metric data point */
  recordMetric(metric: MetricDataPoint): Promise<void>;

  /** Sprint 2+: Record an application error */
  recordError(error: Error, context?: Record<string, unknown>): Promise<void>;

  /** Sprint 2+: Return an aggregate health summary across all subsystems */
  healthSummary(): Promise<{ status: string; checks: Record<string, string> }>;
}
