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

export function getUsableStockStatus(item: Item, balance: number, hasReceipt?: boolean) {
  if (item.ativo && item.saldo === 0 && hasReceipt === false && !item.validado_em)
    return 'Aguardando primeira entrada';
  if (item.ativo && item.saldo > 0 && !item.controla_lote) return 'Saldo sem lote';
  if (item.ativo && item.saldo > 0 && balance === 0) return 'Sem saldo para retirada';
  return getStockStatus({ ...item, saldo: balance });
}
