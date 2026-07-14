/**
 * Central error handler middleware
 * Must be registered LAST in the Express chain.
 */
import type { ErrorRequestHandler } from "express";
import { logger } from "../lib/logger";

export interface AppError extends Error {
  statusCode?: number;
  code?: string;
}

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  const statusCode = (err as AppError).statusCode ?? 500;
  const message =
    statusCode === 500
      ? "Internal server error"
      : (err as Error).message ?? "An error occurred";

  if (statusCode === 500) {
    req.log
      ? req.log.error({ err }, "Unhandled error")
      : logger.error({ err }, "Unhandled error");
  }

  res.status(statusCode).json({
    error: (err as AppError).code ?? "INTERNAL_ERROR",
    message,
    statusCode,
  });
};

export function createAppError(
  message: string,
  statusCode: number,
  code?: string,
): AppError {
  const err = new Error(message) as AppError;
  err.statusCode = statusCode;
  err.code = code;
  return err;
}
