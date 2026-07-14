/**
 * Atlas OS — Correlation ID Logger
 *
 * Creates a child Pino logger scoped to a request or job context.
 * Attach correlationId so all log lines from a single request/job share it.
 *
 * Usage in route handlers:
 *   const log = correlatedLogger(res.locals.correlationId);
 *   log.info("Doing something");
 *
 * Usage in job workers:
 *   const log = correlatedLogger(job.correlationId, { jobName: job.name });
 */
import { logger } from "./logger";

/**
 * Return a child Pino logger bound to a correlationId.
 * Additional context fields can be merged in.
 */
export function correlatedLogger(
  correlationId: string,
  extra?: Record<string, unknown>,
) {
  return logger.child({ correlationId, ...extra });
}

/**
 * Return a named child logger (e.g. per-module or per-service).
 */
export function namedLogger(name: string, extra?: Record<string, unknown>) {
  return logger.child({ component: name, ...extra });
}
