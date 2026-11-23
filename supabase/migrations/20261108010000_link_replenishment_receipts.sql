alter table public.reposicoes
  add column quantidade_recebida integer not null default 0
  check (quantidade_recebida between 0 and quantidade);

create table estoque_private.recebimentos_reposicao (
  movimentacao_id uuid primary key references public.movimentacoes(id),
  reposicao_id uuid not null references public.reposicoes(id)
);

create function public.receber_reposicao(
  p_reposicao uuid, p_request_id uuid, p_quantidade integer,
  p_setor text, p_observacao text, p_documento text, p_data date,
  p_lote_numero text, p_validade date
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  pedido public.reposicoes%rowtype;
  movimento uuid;
  recebido integer;
begin
  if not public.papel_autorizado(array['admin','estoquista']) then
    raise exception 'Acesso negado';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(730201);
  select * into pedido from public.reposicoes where id = p_reposicao for update;
  if not found then raise exception 'Reposição não encontrada'; end if;

  select id into movimento from public.movimentacoes where request_id = p_request_id;
  if found then
    if not exists (
      select 1 from estoque_private.recebimentos_reposicao
      where movimentacao_id = movimento and reposicao_id = p_reposicao
    ) then raise exception 'O lançamento já pertence a outra operação'; end if;
    return public.registrar_operacao(
      p_request_id, pedido.insumo_id, 'entrada', p_quantidade, p_setor,
      p_observacao, p_documento, p_data, p_lote_numero, p_validade, null
    );
  end if;

  if pedido.status <> 'em_andamento' then
    raise exception 'Marque a reposição como solicitada antes de registrar a entrega';
  end if;
  if p_quantidade is null or p_quantidade <= 0
    or p_quantidade > pedido.quantidade - pedido.quantidade_recebida then
    raise exception 'Informe uma quantidade dentro do saldo a receber';
  end if;
  if nullif(btrim(p_lote_numero), '') is null or p_validade is null then
    raise exception 'Informe lote e validade';
  end if;

  movimento := public.registrar_operacao(
    p_request_id, pedido.insumo_id, 'entrada', p_quantidade, p_setor,
    p_observacao, p_documento, p_data, p_lote_numero, p_validade, null
  );
  insert into estoque_private.recebimentos_reposicao values (movimento, p_reposicao);

  recebido := pedido.quantidade_recebida + p_quantidade;
  update public.reposicoes set
    quantidade_recebida = recebido,
    status = case when recebido = quantidade then 'resolvida' else 'em_andamento' end,
    resolvido_em = case when recebido = quantidade then now() else null end
  where id = p_reposicao;
  return movimento;
end;
$$;
revoke all on function public.receber_reposicao(uuid,uuid,integer,text,text,text,date,text,date) from public, anon;
grant execute on function public.receber_reposicao(uuid,uuid,integer,text,text,text,date,text,date) to authenticated;
-- The request is marked as sent here. Only a linked receipt can close it.
create or replace function public.atualizar_reposicao(
  p_id uuid, p_status text, p_observacao text
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.papel_autorizado(array['admin','estoquista']) then
    raise exception 'Acesso negado';
  end if;
  if p_status is distinct from 'em_andamento' then
    raise exception 'Registre o recebimento para concluir a reposição';
  end if;
  if coalesce(length(btrim(p_observacao)), 0) < 3 then
    raise exception 'Informe a providência ou justificativa';
  end if;
  update public.reposicoes
    set status = 'em_andamento', observacao = p_observacao
    where id = p_id and status = 'aberta';
  if not found and not exists (
    select 1 from public.reposicoes where id = p_id and status = 'em_andamento'
  ) then raise exception 'A reposição não está aberta'; end if;
end;
$$;
