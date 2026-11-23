-- Empty materials can receive their first lot without reconciling any existing stock.
alter table public.insumos alter column controla_lote set default true;

update public.insumos
set controla_lote = true
where not controla_lote
  and saldo = 0
  and not exists (
    select 1 from public.lotes
    where insumo_id = insumos.id and saldo > 0
  );
