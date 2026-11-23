import { supabase } from '../../lib/client';
import type { Movement } from '../../domain/types';
export type ReportFilter = { start: string; end: string; item: string; sector: string };
export async function fetchReport(filter: ReportFilter) {
  if (!filter.start || !filter.end || filter.start > filter.end)
    throw new Error('Informe um período válido.');
  const records: Movement[] = [];
  for (let offset = 0; offset < 50000; offset += 1000) {
    let query = supabase
      .from('movimentacoes')
      .select('*')
      .gte('data_movimento', filter.start)
      .lte('data_movimento', filter.end)
      .order('data_movimento', { ascending: false })
      .order('id')
      .range(offset, offset + 999);
    if (filter.item) query = query.eq('insumo_id', filter.item);
    if (filter.sector.trim()) query = query.eq('setor', filter.sector.trim());
    const r = await query;
    if (r.error) throw r.error;
    records.push(...r.data);
    if (r.data.length < 1000) return records;
  }
  throw new Error('Mais de 50.000 registros. Reduza o período para exportar sem truncamento.');
}
export { toCSV } from './csv';
export function saveFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export async function exportExcel(rows: (string | number)[][], matrix?: (string | number)[][]) {
  const { createExcelBuffer } = await import('./excel');
  const data = await createExcelBuffer(rows, matrix);
  saveFile(
    new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    'pet-estoque.xlsx',
  );
}
