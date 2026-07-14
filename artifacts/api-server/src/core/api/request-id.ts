/**
 * Atlas OS — Request ID + Correlation ID Middleware
 *
 * Assigns a unique requestId to every incoming request and propagates
 * any X-Correlation-Id / X-Request-Id header from upstream callers.
 *
 * The requestId is attached to:
 *   - res.locals.requestId   — readable in route handlers
 *   - res header X-Request-Id — visible to API consumers
 */
import { randomUUID } from "crypto";
import type { Request, Response, NextFunction } from "express";

/**
 * Express middleware that injects requestId and correlationId.
 */
export function requestIdMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const requestId = randomUUID();
  const correlationId =
    (req.headers["x-correlation-id"] as string) ||
    (req.headers["x-request-id"] as string) ||
    requestId;

  res.locals.requestId = requestId;
  res.locals.correlationId = correlationId;

  res.setHeader("X-Request-Id", requestId);
  res.setHeader("X-Correlation-Id", correlationId);

  next();
}

/**
 * Retrieve the request ID from Express locals (use in route handlers).
 */
export function getRequestId(res: Response): string {
  return res.locals.requestId ?? "unknown";
}

/**
 * Retrieve the correlation ID from Express locals.
 */
export function getCorrelationId(res: Response): string {
  return res.locals.correlationId ?? "unknown";
}
