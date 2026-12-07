import { and, type SQL } from 'drizzle-orm';

export interface PaginatedResult<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
}

/**
 * Combines non-empty Drizzle SQL conditions into a single WHERE clause.
 */
export function combineConditions(conditions: SQL[]): SQL | undefined {
  return conditions.length > 0 ? and(...conditions) : undefined;
}

/**
 * Clamps pagination inputs to bounded page/limit values and computes SQL offset.
 */
export function resolvePagination(page: number, limit: number): {
  page: number;
  limit: number;
  offset: number;
} {
  const safePage = Number.isFinite(page) && page >= 1 ? Math.floor(page) : 1;
  const safeLimit = Number.isFinite(limit) && limit >= 1 ? Math.min(200, Math.floor(limit)) : 25;
  return {
    page: safePage,
    limit: safeLimit,
    offset: (safePage - 1) * safeLimit,
  };
}

/**
 * Executes paired total-count and page-slice queries using shared pagination semantics.
 */
export async function executePaginatedQuery<TRow>(params: {
  page: number;
  limit: number;
  exportAll?: boolean;
  maxExportRows?: number;
  runTotal: () => Promise<Array<{ count: number }>>;
  runRows: (offset: number, limit: number) => Promise<TRow[]>;
}): Promise<PaginatedResult<TRow>> {
  const { page, limit, offset } = resolvePagination(params.page, params.limit);
  const queryLimit = params.exportAll ? (params.maxExportRows ?? 5000) : limit;
  const queryOffset = params.exportAll ? 0 : offset;
  const [totalRows, items] = await Promise.all([
    params.runTotal(),
    params.runRows(queryOffset, queryLimit),
  ]);
  return {
    items,
    page,
    limit,
    total: totalRows[0]?.count ?? 0,
  };
}
