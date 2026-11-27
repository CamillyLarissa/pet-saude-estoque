import type { Item } from './types';
export type WorksheetMaterial = Pick<
  Item,
  'nome' | 'codigo' | 'categoria' | 'unidade' | 'estoque_minimo' | 'ativo'
>;
const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
export function compareWorksheet(reference: WorksheetMaterial[], items: Item[]) {
  return reference.map((expected) => {
    const byCode = expected.codigo
      ? items.filter((item) => normalize(item.codigo ?? '') === normalize(expected.codigo!))
      : [];
    const matches = byCode.length
      ? byCode
      : items.filter((item) => normalize(item.nome) === normalize(expected.nome));
    const actual = matches.length === 1 ? matches[0] : undefined;
    const differences: string[] = [];
    if (actual) {
      for (const [field, label] of [
        ['codigo', 'Código'],
        ['nome', 'Nome'],
        ['categoria', 'Categoria'],
        ['unidade', 'Unidade'],
      ] as const) {
        if (normalize(actual[field] ?? '') !== normalize(expected[field] ?? ''))
          differences.push(
            `${label}: esperado “${expected[field]}”; cadastrado “${actual[field] || 'não informado'}”.`,
          );
      }
      if (actual.estoque_minimo !== expected.estoque_minimo)
        differences.push(
          `Mínimo: esperado ${expected.estoque_minimo ?? 'não definido'}; cadastrado ${actual.estoque_minimo ?? 'não definido'}.`,
        );
      if (actual.ativo !== expected.ativo)
        differences.push('A situação de ativação é diferente da planilha.');
    }
    return {
      expected,
      actual,
      differences,
      status:
        matches.length > 1
          ? 'ambiguous'
          : !actual
            ? 'missing'
            : differences.length
              ? 'different'
              : 'equal',
    };
  });
}
