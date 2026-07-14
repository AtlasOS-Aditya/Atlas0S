/**
 * Atlas OS — Job Worker Base
 *
 * Abstract base class for all job workers. Sprint 2+ concrete workers
 * extend this and implement execute(). The base handles:
 *  - Dequeue loop with configurable poll interval
 *  - Retry delay calculation (exponential backoff)
 *  - Graceful shutdown
 *  - Structured logging + event emission
 */
import type { Job, JobResult, RetryPolicy } from "./job-types";
import { DEFAULT_RETRY_POLICY } from "./job-types";
import { jobQueue } from "./job-queue";
import { eventBus } from "../events/event-bus";
import { logger } from "../../lib/logger";

export interface WorkerOptions {
  /** How often to poll for new jobs (ms) */
  pollIntervalMs?: number;
  /** Retry policy override (defaults to DEFAULT_RETRY_POLICY) */
  retryPolicy?: RetryPolicy;
  /** Maximum concurrent jobs this worker handles */
  concurrency?: number;
}

export abstract class JobWorker<TPayload = unknown, TResult = unknown> {
  protected readonly log = logger.child({ worker: this.constructor.name });
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private running = false;
  private activeJobs = 0;

  constructor(
    /** Job name this worker handles */
    public readonly jobName: string,
    protected readonly options: WorkerOptions = {},
  ) {}

  protected get pollIntervalMs(): number {
    return this.options.pollIntervalMs ?? 2_000;
  }

  protected get concurrency(): number {
    return this.options.concurrency ?? 1;
  }

  protected get retryPolicy(): RetryPolicy {
    return this.options.retryPolicy ?? DEFAULT_RETRY_POLICY;
  }

  // ─── Lifecycle ─────────────────────────────────────────────────────────────

  start(): void {
    if (this.running) return;
    this.running = true;
    this.pollTimer = setInterval(() => void this.poll(), this.pollIntervalMs);
    this.log.info({ jobName: this.jobName, pollIntervalMs: this.pollIntervalMs }, "Worker started");
  }

  async stop(): Promise<void> {
    this.running = false;
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    this.log.info({ jobName: this.jobName }, "Worker stopped");
  }

  // ─── Poll ──────────────────────────────────────────────────────────────────

  private async poll(): Promise<void> {
    if (!this.running || this.activeJobs >= this.concurrency) return;

    const job = jobQueue.dequeue(this.jobName) as Job<TPayload> | null;
    if (!job) return;

    this.activeJobs++;

    try {
      const startMs = Date.now();
      const result = await this.execute(job);
      const durationMs = Date.now() - startMs;

      jobQueue.complete(job.id);
      this.activeJobs--;

      this.log.info({ jobId: job.id, durationMs }, "Job succeeded");

      eventBus.publish({
        type: "JobCompleted" as never,
        timestamp: new Date(),
        jobId: job.id,
        jobName: job.name,
        durationMs,
        result,
      } as never);
    } catch (err) {
      this.activeJobs--;
      const error = err instanceof Error ? err.message : String(err);
      const retryDelay = this.calcRetryDelay(job.attempts);

      jobQueue.fail(job.id, error, retryDelay);

      this.log.error({ jobId: job.id, error, attempt: job.attempts }, "Job failed");

      eventBus.publish({
        type: "JobFailed" as never,
        timestamp: new Date(),
        jobId: job.id,
        jobName: job.name,
        error,
        attempt: job.attempts,
      } as never);
    }
  }

  // ─── Abstract ─────────────────────────────────────────────────────────────

  /**
   * Implement job execution logic here.
   * Throw an error to trigger retry behavior.
   */
  protected abstract execute(job: Job<TPayload>): Promise<TResult>;

  // ─── Helpers ──────────────────────────────────────────────────────────────

  private calcRetryDelay(attempt: number): number {
    const { initialDelayMs, backoffMultiplier, maxDelayMs } = this.retryPolicy;
    return Math.min(
      initialDelayMs * Math.pow(backoffMultiplier, attempt - 1),
      maxDelayMs,
    );
  }
}
