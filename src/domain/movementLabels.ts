import type { Movement } from './types';

export const movementLabels: Record<Movement['tipo'], string> = {
  entrada: 'Entrada',
  saida: 'Saída',
  ajuste_positivo: 'Ajuste positivo',
  ajuste_negativo: 'Ajuste negativo',
};
