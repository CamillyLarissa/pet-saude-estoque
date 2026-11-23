import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadPureTS } from './helpers/load-ts.mjs';
const { filterMovements } = loadPureTS('src/domain/movementFilters.ts');
const rows = ['entrada', 'saida', 'ajuste_positivo', 'ajuste_negativo'].map((tipo, i) => ({
  id: String(i),
  tipo,
  quantidade: i + 1,
}));
test('history filters separate normal movements from both adjustment directions without changing records', () => {
  assert.deepEqual(
    filterMovements(rows, 'entrada').map((r) => r.id),
    ['0'],
  );
  assert.deepEqual(
    filterMovements(rows, 'saida').map((r) => r.id),
    ['1'],
  );
  assert.deepEqual(
    filterMovements(rows, 'ajustes').map((r) => r.id),
    ['2', '3'],
  );
  assert.equal(filterMovements(rows, 'todos'), rows);
  assert.deepEqual(
    rows.map((r) => r.quantidade),
    [1, 2, 3, 4],
  );
});
test('an empty movement filter returns no records instead of unrelated movements', () => {
  assert.deepEqual(filterMovements(rows.slice(0, 2), 'ajustes'), []);
  assert.deepEqual(filterMovements([], 'todos'), []);
});
