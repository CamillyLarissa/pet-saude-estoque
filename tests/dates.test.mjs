import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadPureTS } from './helpers/load-ts.mjs';
const { lotStatus, todayInFortaleza, validReplenishmentDeadline } = loadPureTS('src/domain/dates.ts');

test('lot availability follows the UBS day and requires an expiry date', () => {
  const lot = { validade: '2026-10-22', bloqueado: false, saldo: 5 };
  const before = todayInFortaleza(new Date('2026-10-23T02:59:59Z'));
  const after = todayInFortaleza(new Date('2026-10-23T03:00:00Z'));
  assert.equal(lotStatus(lot, before), 'Disponível');
  assert.equal(lotStatus(lot, after), 'Vencido');
  assert.equal(lotStatus({ ...lot, validade: null }, before), 'Sem validade informada');
  assert.equal(lotStatus({ ...lot, bloqueado: true }, before), 'Bloqueado');
  assert.equal(lotStatus({ ...lot, saldo: 0 }, before), 'Sem saldo');
});

test('deadline uses the Fortaleza day around UTC midnight', () => {
  const beforeMidnight = new Date('2026-10-23T02:59:59Z');
  assert.equal(todayInFortaleza(beforeMidnight), '2026-10-22');
  assert.equal(validReplenishmentDeadline('2026-10-22', beforeMidnight), true);
  const midnight = new Date('2026-10-23T03:00:00Z');
  assert.equal(todayInFortaleza(midnight), '2026-10-23');
  assert.equal(validReplenishmentDeadline('2026-10-22', midnight), false);
});
test('deadline accepts today and future dates and rejects yesterday', () => {
  const now = new Date('2026-10-23T12:00:00Z');
  assert.equal(validReplenishmentDeadline('2026-10-22', now), false);
  assert.equal(validReplenishmentDeadline('2026-10-23', now), true);
  assert.equal(validReplenishmentDeadline('2027-01-01', now), true);
});
test('deadline rejects empty, malformed and impossible calendar dates', () => {
  const now = new Date('2026-10-23T12:00:00Z');
  for (const date of ['', '23/10/2026', '2027-02-30', '2027-13-01'])
    assert.equal(validReplenishmentDeadline(date, now), false);
});
