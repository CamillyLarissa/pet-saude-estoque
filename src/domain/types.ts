export type Profile = {
  id: string;
  nome: string;
  papel: 'admin' | 'estoquista' | 'profissional';
  ativo: boolean;
};
export type Item = {
  validado_em?: string | null;
  codigo?: string | null;
  controla_lote?: boolean;
  id: string;
  nome: string;
  categoria: string;
  unidade: string;
  estoque_minimo: number | null;
  saldo: number;
  ativo: boolean;
  criado_em: string;
};
export type Movement = {
  movimentacao_lotes?: { lote_id: string; quantidade: number }[];
  usuario_id?: string;
  id: string;
  insumo_id: string;
  tipo: 'entrada' | 'saida' | 'ajuste_positivo' | 'ajuste_negativo';
  documento?: string;
  data_movimento?: string;
  quantidade: number;
  setor: string;
  observacao: string;
  criado_em: string;
};
export type Lot = {
  id: string;
  insumo_id: string;
  numero: string;
  validade: string | null;
  saldo: number;
  bloqueado: boolean;
};
export type ItemInput = Pick<Item, 'nome' | 'categoria' | 'unidade' | 'estoque_minimo'>;
