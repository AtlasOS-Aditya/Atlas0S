/**
 * Atlas OS — Pagination Helpers
 *
 * Standardised pagination for list endpoints.
 *
 * Usage:
 *   const { limit, offset, page } = parsePagination(req.query);
 *   const { items, total } = await repo.list({ limit, offset });
 *   return res.json(ok(items, requestId, buildMeta(page, limit, total)));
 */
import type { Request } from "express";
import { z } from "zod";

// ─── Schema ───────────────────────────────────────────────────────────────────

export const PaginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  sortBy: z.string().optional(),
  sortOrder: z.enum(["asc", "desc"]).default("asc"),
  search: z.string().optional(),
});

export type PaginationQuery = z.infer<typeof PaginationQuerySchema>;

// ─── Parsed Pagination ────────────────────────────────────────────────────────

export interface ParsedPagination {
  page: number;
  pageSize: number;
  limit: number;
  offset: number;
  sortBy?: string;
  sortOrder: "asc" | "desc";
  search?: string;
}

/**
 * Parse pagination query parameters from an Express request.
 * Falls back to defaults when parameters are missing or invalid.
 */
export function parsePagination(query: Request["query"]): ParsedPagination {
  const result = PaginationQuerySchema.safeParse(query);
  const parsed = result.success ? result.data : PaginationQuerySchema.parse({});

  return {
    page: parsed.page,
    pageSize: parsed.pageSize,
    limit: parsed.pageSize,
    offset: (parsed.page - 1) * parsed.pageSize,
    sortBy: parsed.sortBy,
    sortOrder: parsed.sortOrder,
    search: parsed.search,
  };
}

// ─── Meta Builder ────────────────────────────────────────────────────────────

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

/**
 * Build pagination metadata from page, page size, and total item count.
 */
export function buildPaginationMeta(
  page: number,
  pageSize: number,
  total: number,
): PaginationMeta {
  const totalPages = Math.ceil(total / pageSize);
  return {
    page,
    pageSize,
    total,
    totalPages,
    hasNextPage: page < totalPages,
    hasPreviousPage: page > 1,
  };
}
