import type { Item } from './types';

export const getStockStatus = (i: Item) =>
  !i.ativo
    ? 'Inativo'
    : i.saldo === 0
      ? 'Zerado'
      : i.estoque_minimo === null
        ? 'Sem mínimo'
        : i.saldo <= i.estoque_minimo
          ? 'Crítico'
          : 'Normal';
