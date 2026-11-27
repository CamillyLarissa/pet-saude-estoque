import type { Movement } from './types';

export const movementLabels: Record<Movement['tipo'], string> = {
  entrada: 'Entrada',
  saida: 'Saída',
  ajuste_positivo: 'Correção: aumento do estoque',
  ajuste_negativo: 'Correção: redução do estoque',
};
