/**
 * Atlas OS — Health Registry
 *
 * Central registry for all health, readiness, and liveness checks.
 * Callers register IHealthCheck implementations; the registry aggregates
 * their results on demand.
 *
 * Usage:
 *   healthRegistry.register(new DatabaseHealthCheck(db));
 *   const result = await healthRegistry.checkAll();
 *   const liveness = await healthRegistry.checkCategory("liveness");
 */
import type {
  IHealthCheck,
  HealthCheckCategory,
  HealthCheckResult,
  AggregateHealthResult,
  HealthStatus,
} from "./health-check";
import { logger } from "../../lib/logger";

class HealthRegistry {
  private readonly checks = new Map<string, IHealthCheck>();

  // ─── Registration ─────────────────────────────────────────────────────────

  register(check: IHealthCheck): void {
    if (this.checks.has(check.name)) {
      logger.warn({ checkName: check.name }, "Health check overwritten");
    }
    this.checks.set(check.name, check);
  }

  unregister(name: string): void {
    this.checks.delete(name);
  }

  has(name: string): boolean {
    return this.checks.has(name);
  }

  // ─── Execution ────────────────────────────────────────────────────────────

  /**
   * Run all registered health checks in parallel.
   */
  async checkAll(): Promise<AggregateHealthResult> {
    return this.runChecks([...this.checks.values()]);
  }

  /**
   * Run only checks of a given category (liveness / readiness / dependency).
   */
  async checkCategory(category: HealthCheckCategory): Promise<AggregateHealthResult> {
    const filtered = [...this.checks.values()].filter((c) => c.category === category);
    return this.runChecks(filtered);
  }

  /**
   * Run a single named check.
   */
  async checkOne(name: string): Promise<HealthCheckResult | null> {
    const check = this.checks.get(name);
    if (!check) return null;
    return this.runCheck(check);
  }

  // ─── Internal ─────────────────────────────────────────────────────────────

  private async runChecks(checks: IHealthCheck[]): Promise<AggregateHealthResult> {
    const startMs = Date.now();

    if (checks.length === 0) {
      return {
        status: "healthy",
        timestamp: new Date().toISOString(),
        checks: [],
        durationMs: 0,
      };
    }

    const results = await Promise.all(checks.map((c) => this.runCheck(c)));

    const status = this.aggregate(results.map((r) => r.status));

    return {
      status,
      timestamp: new Date().toISOString(),
      checks: results,
      durationMs: Date.now() - startMs,
    };
  }

  private async runCheck(check: IHealthCheck): Promise<HealthCheckResult> {
    try {
      return await check.check();
    } catch (err) {
      return {
        name: check.name,
        status: "unhealthy",
        message: err instanceof Error ? err.message : "Check threw an unknown error",
        durationMs: 0,
        checkedAt: new Date(),
      };
    }
  }

  private aggregate(statuses: HealthStatus[]): HealthStatus {
    if (statuses.includes("unhealthy")) return "unhealthy";
    if (statuses.includes("degraded")) return "degraded";
    return "healthy";
  }

  // ─── Diagnostics ──────────────────────────────────────────────────────────

  listChecks(): { name: string; category: HealthCheckCategory }[] {
    return [...this.checks.values()].map((c) => ({
      name: c.name,
      category: c.category,
    }));
  }

  get count(): number {
    return this.checks.size;
  }
}

/** Singleton health registry */
export const healthRegistry = new HealthRegistry();
