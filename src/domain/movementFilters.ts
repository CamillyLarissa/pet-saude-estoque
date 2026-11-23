import type { Movement } from './types';
export type MovementFilter = 'todos' | 'entrada' | 'saida' | 'ajustes';
export function filterMovements(rows: Movement[], filter: MovementFilter): Movement[] {
  if (filter === 'todos') return rows;
  return rows.filter((row) =>
    filter === 'ajustes' ? row.tipo.startsWith('ajuste_') : row.tipo === filter,
  );
}
