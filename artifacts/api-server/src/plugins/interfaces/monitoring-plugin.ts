/**
 * Monitoring Plugin Interface
 * Abstracts monitoring and observability backends
 * Sprint 2+: Implement concrete providers
 */
export interface MetricDataPoint {
  name: string;
  value: number;
  labels?: Record<string, string>;
  timestamp: Date;
}

export interface IMonitoringPlugin {
  readonly name: string;
  readonly version: string;
  readonly providerId: string;
  isConfigured(): Promise<boolean>;
  recordMetric(metric: MetricDataPoint): Promise<void>;
  recordError(error: Error, context?: Record<string, unknown>): Promise<void>;
}
