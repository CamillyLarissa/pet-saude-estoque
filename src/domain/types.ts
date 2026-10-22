export type Profile={id:string;nome:string;papel:'admin'|'estoquista'|'profissional';ativo:boolean};
export type Item={id:string;nome:string;categoria:string;unidade:string;estoque_minimo:number;saldo:number;ativo:boolean;criado_em:string};
export type Movement={id:string;insumo_id:string;tipo:'entrada'|'saida';quantidade:number;setor:string;observacao:string;criado_em:string};
export type Lot={id:string;insumo_id:string;numero:string;validade:string|null;saldo:number;bloqueado:boolean};
export type ItemInput=Pick<Item,'nome'|'categoria'|'unidade'|'estoque_minimo'>;
