/**
 * Atlas OS — Centralized Error Handling
 *
 * Error hierarchy:
 *   AtlasError (base)
 *   ├── ValidationError    — 400, invalid input
 *   ├── NotFoundError      — 404, resource missing
 *   ├── UnauthorizedError  — 401, missing/invalid auth
 *   ├── ForbiddenError     — 403, insufficient permissions
 *   ├── ConflictError      — 409, state conflict
 *   ├── InfrastructureError — 503, external system failure
 *   ├── PluginError        — 503, plugin-level failure
 *   ├── ProviderError      — 502, provider-level failure
 *   └── UnknownError       — 500, unexpected error
 *
 * Error codes are namespaced strings: "VALIDATION_ERROR", "PLUGIN_INIT_FAILED", etc.
 */
import type { ErrorRequestHandler } from "express";
import { logger } from "../lib/logger";

// ─── Error Codes ─────────────────────────────────────────────────────────────

export const ErrorCodes = {
  // Validation
  VALIDATION_ERROR: "VALIDATION_ERROR",
  INVALID_PAYLOAD: "INVALID_PAYLOAD",
  MISSING_REQUIRED_FIELD: "MISSING_REQUIRED_FIELD",
  // Resource
  NOT_FOUND: "NOT_FOUND",
  ALREADY_EXISTS: "ALREADY_EXISTS",
  CONFLICT: "CONFLICT",
  // Auth
  UNAUTHORIZED: "UNAUTHORIZED",
  FORBIDDEN: "FORBIDDEN",
  TOKEN_EXPIRED: "TOKEN_EXPIRED",
  // Infrastructure
  INFRASTRUCTURE_ERROR: "INFRASTRUCTURE_ERROR",
  DATABASE_ERROR: "DATABASE_ERROR",
  STORAGE_ERROR: "STORAGE_ERROR",
  // Plugin
  PLUGIN_NOT_FOUND: "PLUGIN_NOT_FOUND",
  PLUGIN_INIT_FAILED: "PLUGIN_INIT_FAILED",
  PLUGIN_ERROR: "PLUGIN_ERROR",
  // Provider
  PROVIDER_ERROR: "PROVIDER_ERROR",
  PROVIDER_UNAVAILABLE: "PROVIDER_UNAVAILABLE",
  PROVIDER_TIMEOUT: "PROVIDER_TIMEOUT",
  // Generic
  INTERNAL_ERROR: "INTERNAL_ERROR",
  UNKNOWN_ERROR: "UNKNOWN_ERROR",
} as const;

export type ErrorCode = (typeof ErrorCodes)[keyof typeof ErrorCodes];

// ─── Base Error ───────────────────────────────────────────────────────────────

export class AtlasError extends Error {
  readonly statusCode: number;
  readonly code: ErrorCode;
  readonly details?: unknown;
  readonly isOperational: boolean;

  constructor(
    message: string,
    statusCode: number,
    code: ErrorCode,
    details?: unknown,
    isOperational = true,
  ) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = isOperational;

    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor);
    }
  }
}

// ─── Domain Errors ────────────────────────────────────────────────────────────

export class ValidationError extends AtlasError {
  constructor(message: string, details?: unknown) {
    super(message, 400, ErrorCodes.VALIDATION_ERROR, details);
  }
}

export class NotFoundError extends AtlasError {
  constructor(message: string) {
    super(message, 404, ErrorCodes.NOT_FOUND);
  }
}

export class UnauthorizedError extends AtlasError {
  constructor(message = "Unauthorized") {
    super(message, 401, ErrorCodes.UNAUTHORIZED);
  }
}

export class ForbiddenError extends AtlasError {
  constructor(message = "Forbidden") {
    super(message, 403, ErrorCodes.FORBIDDEN);
  }
}

export class ConflictError extends AtlasError {
  constructor(message: string) {
    super(message, 409, ErrorCodes.CONFLICT);
  }
}

export class InfrastructureError extends AtlasError {
  constructor(message: string, details?: unknown) {
    super(message, 503, ErrorCodes.INFRASTRUCTURE_ERROR, details);
  }
}

export class PluginError extends AtlasError {
  constructor(message: string, pluginId?: string) {
    super(message, 503, ErrorCodes.PLUGIN_ERROR, pluginId ? { pluginId } : undefined);
  }
}

export class ProviderError extends AtlasError {
  constructor(message: string, providerId?: string) {
    super(message, 502, ErrorCodes.PROVIDER_ERROR, providerId ? { providerId } : undefined);
  }
}

export class UnknownError extends AtlasError {
  constructor(message = "An unexpected error occurred") {
    super(message, 500, ErrorCodes.UNKNOWN_ERROR, undefined, false);
  }
}

// ─── Legacy Factory ───────────────────────────────────────────────────────────

/** @deprecated Prefer the typed error classes above */
export interface AppError extends Error {
  statusCode?: number;
  code?: string;
}

/** @deprecated Prefer the typed error classes above */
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

// ─── Global Exception Handler ─────────────────────────────────────────────────

/**
 * Central Express error handler middleware.
 * Must be registered LAST in the Express middleware chain.
 */
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  const requestId = (res.locals.requestId as string | undefined) ?? "unknown";

  if (err instanceof AtlasError) {
    if (!err.isOperational) {
      // Non-operational errors (programming bugs) — always log full detail
      (req.log ?? logger).error({ err, requestId }, "Non-operational error");
    } else if (err.statusCode >= 500) {
      (req.log ?? logger).error({ err, requestId }, "Server error");
    }

    return res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
      requestId,
      timestamp: new Date().toISOString(),
    });
  }

  // Unknown / unhandled errors
  const statusCode = (err as AppError).statusCode ?? 500;
  const message =
    statusCode === 500 ? "Internal server error" : (err as Error).message ?? "An error occurred";

  if (statusCode === 500) {
    (req.log ?? logger).error({ err, requestId }, "Unhandled error");
  }

  return res.status(statusCode).json({
    success: false,
    error: {
      code: (err as AppError).code ?? ErrorCodes.INTERNAL_ERROR,
      message,
    },
    requestId,
    timestamp: new Date().toISOString(),
  });
};
