import { useEffect, useState } from 'react';

export const MIN_PAGE_SIZE = 5;

export function usePageSize(desktop: number, mobile: number) {
  const [compact, setCompact] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 760px), (max-height: 800px)').matches
      : false,
  );
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const viewport = window.matchMedia('(max-width: 760px), (max-height: 800px)');
    const update = () => setCompact(viewport.matches);
    update();
    viewport.addEventListener('change', update);
    return () => viewport.removeEventListener('change', update);
  }, []);
  return Math.max(MIN_PAGE_SIZE, compact ? mobile : desktop);
}

export function usePagedList<T>(items: T[], desktop: number, mobile: number) {
  const size = usePageSize(desktop, mobile);
  const [page, setPage] = useState(1);
  const total = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(page, total);
  return {
    items: items.slice((current - 1) * size, current * size),
    pagination: { current, total, onChange: setPage },
  };
}
