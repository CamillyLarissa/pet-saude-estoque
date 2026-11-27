import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPureTS } from './helpers/load-ts.mjs';
const { validMonitoringPeriod, movementsInPeriod, movementMonths, daysOpen } = loadPureTS(
  'src/domain/monitoring.ts',
);
const { compareWorksheet } = loadPureTS('src/domain/worksheetComparison.ts');
test('monitoring periods validate real calendar dates and include both boundaries', () => {
  assert.equal(validMonitoringPeriod({ start: '2026-02-30', end: '2026-03-01' }), false);
  assert.equal(validMonitoringPeriod({ start: '2026-12-01', end: '2026-11-01' }), false);
  const rows = [
    { id: 'a', data_movimento: '2026-11-01', tipo: 'saida' },
    { id: 'b', data_movimento: '2026-11-30', tipo: 'entrada' },
    { id: 'c', data_movimento: '2026-10-31', tipo: 'saida' },
  ];
  assert.deepEqual(
    movementsInPeriod(rows, { start: '2026-11-01', end: '2026-11-30' }).map((row) => row.id),
    ['a', 'b'],
  );
  assert.deepEqual(movementMonths(rows), [
    { mes: '2026-10-01', entradas: 0, saidas: 1 },
    { mes: '2026-11-01', entradas: 1, saidas: 1 },
  ]);
  assert.deepEqual(movementMonths([{ tipo: 'ajuste_positivo', data_movimento: '2026-11-01' }]), []);
  assert.equal(daysOpen('2026-11-01', '2026-11-30'), 29);
});
test('worksheet comparison detects missing, differing and ambiguous records without changing inventory', () => {
  const expected = {
    codigo: 'INS-001',
    nome: 'Luva P',
    categoria: 'EPI',
    unidade: 'caixa',
    estoque_minimo: 5,
    ativo: true,
  };
  const items = [{ ...expected, id: 'a', saldo: 99 }];
  const snapshot = JSON.stringify(items);
  assert.equal(compareWorksheet([expected], items)[0].status, 'equal');
  assert.equal(
    compareWorksheet([expected], [{ ...items[0], estoque_minimo: 10 }])[0].status,
    'different',
  );
  assert.equal(compareWorksheet([expected], [])[0].status, 'missing');
  assert.equal(
    compareWorksheet([expected], [...items, { ...items[0], id: 'b' }])[0].status,
    'ambiguous',
  );
  assert.equal(JSON.stringify(items), snapshot);
});

test('legacy movement timestamps use the UBS date at month boundaries', () => {
  const rows = [{ id: 'border', tipo: 'saida', criado_em: '2026-11-01T01:00:00Z' }];
  assert.equal(movementsInPeriod(rows, { start: '2026-11-01', end: '2026-11-30' }).length, 0);
  assert.deepEqual(movementMonths(rows), [{ mes: '2026-10-01', entradas: 0, saidas: 1 }]);
});

test('a verified initial zero count is shown as empty stock rather than an uninitialized material', () => {
  const { getUsableStockStatus } = loadPureTS('src/domain/stock.ts');
  const item = { ativo: true, saldo: 0, estoque_minimo: 5, controla_lote: true };
  assert.equal(getUsableStockStatus(item, 0, false), 'Aguardando primeira entrada');
  assert.equal(
    getUsableStockStatus({ ...item, validado_em: '2026-11-27T12:00:00Z' }, 0, false),
    'Zerado',
  );
});
