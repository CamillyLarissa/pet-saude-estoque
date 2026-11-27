import type { Movement } from './types';
export type MonitoringPeriod = { start: string; end: string };
export function validMonitoringPeriod(period: MonitoringPeriod) {
  const valid = (value: string) =>
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value;
  return valid(period.start) && valid(period.end) && period.start <= period.end;
}
function movementDate(row: Movement) {
  if (row.data_movimento) return row.data_movimento;
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Fortaleza',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(row.criado_em));
  const part = (type: string) => parts.find((value) => value.type === type)?.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}
export function movementsInPeriod(rows: Movement[], period: MonitoringPeriod) {
  return rows.filter((row) => {
    const date = movementDate(row);
    return date >= period.start && date <= period.end;
  });
}
export function movementMonths(rows: Movement[]) {
  const months = new Map<string, { mes: string; entradas: number; saidas: number }>();
  for (const row of rows) {
    if (row.tipo !== 'entrada' && row.tipo !== 'saida') continue;
    const key = movementDate(row).slice(0, 7) + '-01';
    const month = months.get(key) ?? { mes: key, entradas: 0, saidas: 0 };
    month[row.tipo === 'entrada' ? 'entradas' : 'saidas']++;
    months.set(key, month);
  }
  return [...months.values()].sort((a, b) => a.mes.localeCompare(b.mes));
}
export function daysOpen(start: string, end: string) {
  return Math.max(0, Math.floor((Date.parse(end) - Date.parse(start)) / 86400000));
}
