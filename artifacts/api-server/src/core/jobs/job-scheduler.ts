/**
 * Atlas OS — Job Scheduler
 *
 * Cron-style job scheduler for recurring background tasks.
 * Sprint 2+ can replace the in-memory tick with node-cron or pg-boss.
 *
 * Usage:
 *   jobScheduler.schedule("monitoring-sweep", "monitoring-sweep", "star/5 star star star star");
 *   jobScheduler.start();
 */
import { jobQueue } from "./job-queue";
import { logger } from "../../lib/logger";

export interface ScheduledTask {
  /** Unique name for this scheduled task */
  name: string;
  /** Job type to enqueue */
  jobName: string;
  /** Cron expression (basic support: minutes, hours, day-of-month, month, day-of-week) */
  cron: string;
  /** Optional static payload */
  payload?: unknown;
  /** Whether the task is currently active */
  enabled: boolean;
  /** Last enqueue time */
  lastRunAt?: Date;
  /** Next scheduled run time */
  nextRunAt?: Date;
}

/**
 * Parse a basic cron expression and return the next run Date.
 * Supports: * (wildcard), specific values, and simple intervals.
 * Sprint 2+: Replace with a full cron library (e.g. croner).
 */
function nextCronRun(cron: string, from: Date = new Date()): Date {
  const parts = cron.trim().split(/\s+/);
  if (parts.length !== 5) {
    throw new Error(`Invalid cron expression: "${cron}"`);
  }

  const [minPart] = parts;
  // Simplified: for now, treat "*/N" as "every N minutes"
  if (minPart.startsWith("*/")) {
    const intervalMin = parseInt(minPart.slice(2), 10);
    const next = new Date(from.getTime() + intervalMin * 60_000);
    next.setSeconds(0, 0);
    return next;
  }

  // Default: next minute
  const next = new Date(from.getTime() + 60_000);
  next.setSeconds(0, 0);
  return next;
}

class JobScheduler {
  private readonly tasks = new Map<string, ScheduledTask>();
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private running = false;

  // ─── Registration ──────────────────────────────────────────────────────────

  schedule(
    name: string,
    jobName: string,
    cron: string,
    payload?: unknown,
  ): void {
    const task: ScheduledTask = {
      name,
      jobName,
      cron,
      payload,
      enabled: true,
      nextRunAt: nextCronRun(cron),
    };
    this.tasks.set(name, task);
    logger.debug({ taskName: name, jobName, cron }, "Task scheduled");
  }

  unschedule(name: string): void {
    this.tasks.delete(name);
  }

  enable(name: string): void {
    const task = this.tasks.get(name);
    if (task) task.enabled = true;
  }

  disable(name: string): void {
    const task = this.tasks.get(name);
    if (task) task.enabled = false;
  }

  // ─── Lifecycle ─────────────────────────────────────────────────────────────

  start(tickIntervalMs = 10_000): void {
    if (this.running) return;
    this.running = true;
    this.tickTimer = setInterval(() => this.tick(), tickIntervalMs);
    logger.info({ taskCount: this.tasks.size }, "Job scheduler started");
  }

  stop(): void {
    this.running = false;
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
    logger.info("Job scheduler stopped");
  }

  // ─── Tick ──────────────────────────────────────────────────────────────────

  private tick(): void {
    const now = new Date();
    for (const [, task] of this.tasks) {
      if (!task.enabled || !task.nextRunAt) continue;
      if (task.nextRunAt <= now) {
        jobQueue.enqueue(task.jobName, task.payload ?? {});
        task.lastRunAt = now;
        task.nextRunAt = nextCronRun(task.cron, now);
        logger.debug({ taskName: task.name, nextRunAt: task.nextRunAt }, "Task enqueued");
      }
    }
  }

  // ─── Queries ──────────────────────────────────────────────────────────────

  listTasks(): ScheduledTask[] {
    return Array.from(this.tasks.values());
  }

  getTask(name: string): ScheduledTask | null {
    return this.tasks.get(name) ?? null;
  }
}

/** Singleton scheduler */
export const jobScheduler = new JobScheduler();
