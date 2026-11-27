import { readPages } from './readPages';
import { supabase } from './client';
import type { ItemInput, Item, Lot, Movement } from '../domain/types';
async function listAll<T>(
  table: string,
  order: string,
): Promise<{ data: T[] | null; error: { message: string } | null }> {
  const data: T[] = [];
  for (let offset = 0; offset < 50000; offset += 1000) {
    const r = await supabase
      .from(table)
      .select('*')
      .order(order)
      .order('id')
      .range(offset, offset + 999);
    if (r.error) return { data: null, error: r.error };
    data.push(...(r.data as T[]));
    if (r.data.length < 1000) return { data, error: null };
  }
  return {
    data: null,
    error: {
      message: 'Mais de 50.000 registros. Ajuste o carregamento antes de usar este volume.',
    },
  };
}
export const inventory = {
  async summary() {
    return supabase.rpc('resumo_estoque');
  },
  async listItems() {
    return listAll<Item>('insumos', 'nome');
  },
  async listMovements() {
    return readPages<Movement>((from, to) =>
      supabase
        .from('movimentacoes')
        .select('*, movimentacao_lotes(lote_id, quantidade)')
        .order('criado_em', { ascending: false })
        .order('id', { ascending: false })
        .range(from, to),
    );
  },
  async listLots() {
    return listAll<Lot>('lotes', 'validade');
  },
  async createItem(item: ItemInput, trackLots = false, code = '') {
    return supabase
      .from('insumos')
      .insert({
        ...item,
        ...(trackLots ? { controla_lote: true } : {}),
        ...(code.trim() ? { codigo: code.trim() } : {}),
      })
      .select()
      .single();
  },
  async editItem(id: string, item: ItemInput) {
    return supabase.from('insumos').update(item).eq('id', id).select().single();
  },
  async deactivate(id: string) {
    return supabase.from('insumos').update({ ativo: false }).eq('id', id).select().single();
  },
  async register(input: {
    id: string;
    itemId: string;
    type: 'entrada' | 'saida';
    qty: number;
    sector: string;
    note: string;
    date?: string;
    document?: string;
    replenishmentId?: string;
    lot?: { number: string | null; expiry: string | null; id: string | null };
  }) {
    if (input.replenishmentId) {
      return supabase.rpc('receber_reposicao', {
        p_reposicao: input.replenishmentId,
        p_request_id: input.id,
        p_quantidade: input.qty,
        p_setor: input.sector,
        p_observacao: input.note,
        p_documento: input.document ?? '',
        p_data: input.date ?? null,
        p_lote_numero: input.lot?.number ?? null,
        p_validade: input.lot?.expiry ?? null,
      });
    }
    if (input.lot || input.date || input.document) {
      return supabase.rpc('registrar_operacao', {
        p_request_id: input.id,
        p_insumo_id: input.itemId,
        p_tipo: input.type,
        p_quantidade: input.qty,
        p_setor: input.sector,
        p_observacao: input.note,
        p_data: input.date ?? null,
        p_documento: input.document ?? '',
        p_lote_numero: input.lot?.number ?? null,
        p_validade: input.lot?.expiry ?? null,
        p_lote_id: input.lot?.id ?? null,
      });
    }
    return supabase.rpc('registrar_movimentacao', {
      p_request_id: input.id,
      p_insumo_id: input.itemId,
      p_tipo: input.type,
      p_quantidade: input.qty,
      p_setor: input.sector,
      p_observacao: input.note,
    });
  },
};
