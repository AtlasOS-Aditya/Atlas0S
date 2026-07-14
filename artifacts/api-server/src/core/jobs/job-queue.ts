/**
 * Atlas OS — Job Queue
 *
 * In-memory priority job queue. Sprint 2+ replaces this with a persistent
 * queue (Redis, BullMQ, or PostgreSQL-backed).
 *
 * Features:
 *  - Priority ordering (critical > high > normal > low)
 *  - Dequeue by name filter
 *  - Dead letter queue for exhausted jobs
 *  - Queue size metrics
 */
import { randomUUID } from "crypto";
import type { Job, JobPriority, JobStatus } from "./job-types";
import { DEFAULT_RETRY_POLICY } from "./job-types";
import { logger } from "../../lib/logger";

const PRIORITY_ORDER: Record<JobPriority, number> = {
  critical: 4,
  high: 3,
  normal: 2,
  low: 1,
};

export interface EnqueueOptions {
  priority?: JobPriority;
  maxAttempts?: number;
  scheduledAt?: Date;
  correlationId?: string;
}

class JobQueue {
  private readonly pending: Job[] = [];
  private readonly running = new Map<string, Job>();
  private readonly completed: Job[] = [];
  private readonly deadLetterQueue: Job[] = [];

  // ─── Enqueue ───────────────────────────────────────────────────────────────

  enqueue<TPayload>(
    name: string,
    payload: TPayload,
    options: EnqueueOptions = {},
  ): Job<TPayload> {
    const job: Job<TPayload> = {
      id: randomUUID(),
      name,
      payload,
      status: "pending",
      priority: options.priority ?? "normal",
      attempts: 0,
      maxAttempts: options.maxAttempts ?? DEFAULT_RETRY_POLICY.maxAttempts + 1,
      scheduledAt: options.scheduledAt ?? new Date(),
      correlationId: options.correlationId,
    };

    this.pending.push(job as Job);
    this.sortPending();

    logger.debug(
      { jobId: job.id, jobName: name, priority: job.priority },
      "Job enqueued",
    );

    return job;
  }

  // ─── Dequeue ───────────────────────────────────────────────────────────────

  /**
   * Dequeue the next runnable job, optionally filtered by name.
   * Returns null if no eligible jobs are queued.
   */
  dequeue(nameFilter?: string): Job | null {
    const now = new Date();
    const idx = this.pending.findIndex(
      (j) =>
        j.scheduledAt <= now && (nameFilter === undefined || j.name === nameFilter),
    );

    if (idx === -1) return null;

    const [job] = this.pending.splice(idx, 1);
    job.status = "running";
    job.startedAt = new Date();
    job.attempts += 1;
    this.running.set(job.id, job);

    logger.debug({ jobId: job.id, jobName: job.name, attempt: job.attempts }, "Job dequeued");
    return job;
  }

  // ─── Complete / Fail ───────────────────────────────────────────────────────

  complete(jobId: string): void {
    const job = this.running.get(jobId);
    if (!job) return;

    job.status = "completed";
    job.completedAt = new Date();
    this.running.delete(jobId);
    this.completed.push(job);

    logger.debug({ jobId, jobName: job.name }, "Job completed");
  }

  fail(jobId: string, error: string, retryDelayMs = 0): void {
    const job = this.running.get(jobId);
    if (!job) return;

    job.lastError = error;
    this.running.delete(jobId);

    if (job.attempts < job.maxAttempts) {
      // Re-queue with backoff
      job.status = "pending";
      job.scheduledAt = new Date(Date.now() + retryDelayMs);
      this.pending.push(job);
      this.sortPending();
      logger.warn(
        { jobId, jobName: job.name, attempt: job.attempts, maxAttempts: job.maxAttempts },
        "Job failed — retrying",
      );
    } else {
      // Dead letter
      job.status = "dead";
      job.completedAt = new Date();
      this.deadLetterQueue.push(job);
      logger.error(
        { jobId, jobName: job.name, error },
        "Job failed — moved to dead letter queue",
      );
    }
  }

  cancel(jobId: string): boolean {
    const idx = this.pending.findIndex((j) => j.id === jobId);
    if (idx === -1) return false;
    const [job] = this.pending.splice(idx, 1);
    job.status = "cancelled";
    job.completedAt = new Date();
    this.completed.push(job);
    return true;
  }

  // ─── Queries ──────────────────────────────────────────────────────────────

  getJob(jobId: string): Job | null {
    return (
      this.pending.find((j) => j.id === jobId) ??
      this.running.get(jobId) ??
      this.completed.find((j) => j.id === jobId) ??
      this.deadLetterQueue.find((j) => j.id === jobId) ??
      null
    );
  }

  getDeadLetterQueue(): Job[] {
    return [...this.deadLetterQueue];
  }

  metrics() {
    return {
      pending: this.pending.length,
      running: this.running.size,
      completed: this.completed.length,
      dead: this.deadLetterQueue.length,
    };
  }

  // ─── Internal ─────────────────────────────────────────────────────────────

  private sortPending(): void {
    this.pending.sort(
      (a, b) =>
        PRIORITY_ORDER[b.priority] - PRIORITY_ORDER[a.priority] ||
        a.scheduledAt.getTime() - b.scheduledAt.getTime(),
    );
  }
}

/** Singleton job queue */
export const jobQueue = new JobQueue();
