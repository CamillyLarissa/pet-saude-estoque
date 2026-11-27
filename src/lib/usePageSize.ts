import { useState } from 'react';

// Shared limit for tables and material-detail lists on every screen size.
export const MIN_PAGE_SIZE = 10;

export function usePageSize() {
  return MIN_PAGE_SIZE;
}

export function usePagedList<T>(items: T[]) {
  const size = usePageSize();
  const [page, setPage] = useState(1);
  const total = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(page, total);
  return {
    items: items.slice((current - 1) * size, current * size),
    pagination: { current, total, onChange: setPage },
  };
}
