export type PaginationQuery = {
  page?: number;
  limit?: number;
};

export const getPagination = (pageInput?: unknown, limitInput?: unknown, maxLimit = 50) => {
  const page = Math.max(1, Number(pageInput) || 1);
  const limit = Math.min(maxLimit, Math.max(1, Number(limitInput) || 10));
  const skip = (page - 1) * limit;
  return { page, limit, skip };
};

export const buildPaginationMeta = (total: number, page: number, limit: number) => {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return {
    total,
    page,
    limit,
    totalPages,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1,
  };
};
