/**
 * Atlas OS — Base Repository Interface
 *
 * All concrete repositories implement this interface, enabling the core
 * platform to swap database providers (Postgres, SQLite, in-memory, etc.)
 * without touching service or route code.
 */

export interface IRepository<T, TInsert = Partial<T>, TFilter = Record<string, unknown>> {
  findById(id: string): Promise<T | null>;
  list(filter?: TFilter): Promise<T[]>;
  create(data: TInsert): Promise<T>;
  update(id: string, data: Partial<TInsert>): Promise<T | null>;
  delete(id: string): Promise<boolean>;
}

/**
 * Paginated result wrapper — returned by repositories that support pagination.
 */
export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

/**
 * Repository health check — each concrete repository may optionally implement
 * this to report its connection status.
 */
export interface IRepositoryHealth {
  ping(): Promise<{ ok: boolean; latencyMs?: number }>;
}
