import {supabase} from './client';
import type {ItemInput} from '../domain/types';
export const inventory={
 async listItems(){return supabase.from('insumos').select('*').order('nome');},
 async listMovements(){return supabase.from('movimentacoes').select('*').order('criado_em',{ascending:false}).limit(300);},
 async listLots(){return supabase.from('lotes').select('*').order('validade');},
 async createItem(item:ItemInput){return supabase.from('insumos').insert(item).select().single();},
 async editItem(id:string,item:ItemInput){return supabase.from('insumos').update(item).eq('id',id).select().single();},
 async deactivate(id:string){return supabase.from('insumos').update({ativo:false}).eq('id',id).select().single();},
 async register(input:{id:string;itemId:string;type:'entrada'|'saida';qty:number;sector:string;note:string}){
  return supabase.rpc('registrar_movimentacao',{p_request_id:input.id,p_insumo_id:input.itemId,p_tipo:input.type,p_quantidade:input.qty,p_setor:input.sector,p_observacao:input.note});
 }
};
