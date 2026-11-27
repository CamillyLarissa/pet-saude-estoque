import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadPureTS } from './helpers/load-ts.mjs';
const { readPages } = loadPureTS('src/lib/readPages.ts');

test('history loads beyond old limits and preserves page ordering', async () => {
  const records = Array.from({ length: 2301 }, (_, id) => ({ id }));
  const ranges = [];
  const result = await readPages(async (from, to) => {
    ranges.push([from, to]);
    return { data: records.slice(from, to + 1), error: null };
  });
  assert.deepEqual(result, { data: records, error: null });
  assert.deepEqual(ranges, [
    [0, 999],
    [1000, 1999],
    [2000, 2999],
  ]);
});

test('a failed later page never returns a misleading partial history', async () => {
  const error = { message: 'Connection lost' };
  const result = await readPages(async (from) =>
    from === 0 ? { data: Array(1000).fill({ id: 1 }), error: null } : { data: null, error },
  );
  assert.deepEqual(result, { data: null, error });
});

test('oversized history fails explicitly instead of silently truncating', async () => {
  const result = await readPages(async () => ({ data: Array(1000).fill({ id: 1 }), error: null }));
  assert.equal(result.data, null);
  assert.match(result.error.message, /50.000/);
});
