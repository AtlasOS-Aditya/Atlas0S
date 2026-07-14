/**
 * Atlas OS — Standard API Response Wrapper
 *
 * All Atlas OS API responses follow a uniform envelope.
 * Routes use the helpers here to ensure consistency.
 *
 * Success:
 *   { success: true,  data: T,      meta?: ResponseMeta, requestId: string }
 *
 * Error:
 *   { success: false, error: {...}, requestId: string }
 */

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ResponseMeta {
  /** Total number of items (for paginated responses) */
  total?: number;
  /** Current page (1-based) */
  page?: number;
  /** Items per page */
  pageSize?: number;
  /** Total pages */
  totalPages?: number;
  [key: string]: unknown;
}

export interface SuccessResponse<T> {
  success: true;
  data: T;
  meta?: ResponseMeta;
  requestId: string;
  timestamp: string;
}

export interface ErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
  requestId: string;
  timestamp: string;
}

export type ApiResponse<T> = SuccessResponse<T> | ErrorResponse;

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Create a standard success response envelope.
 */
export function ok<T>(
  data: T,
  requestId: string,
  meta?: ResponseMeta,
): SuccessResponse<T> {
  return {
    success: true,
    data,
    meta,
    requestId,
    timestamp: new Date().toISOString(),
  };
}

/**
 * Create a standard error response envelope.
 */
export function err(
  code: string,
  message: string,
  requestId: string,
  details?: unknown,
): ErrorResponse {
  return {
    success: false,
    error: { code, message, details },
    requestId,
    timestamp: new Date().toISOString(),
  };
}
