-- New materials may opt into lot tracking while their initial balance is zero.
-- The existing INSERT policy still limits creation to inventory administrators.
grant insert(controla_lote) on public.insumos to authenticated;

-- Reconcile an existing untracked balance with physically verified lots.
create function public.conciliar_lotes(p_insumo_id uuid, p_lotes jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare
  material public.insumos%rowtype;
  total bigint;
begin
  if not public.papel_autorizado(array['admin','estoquista']) then
    raise exception 'Acesso negado';
  end if;
  if p_lotes is null or jsonb_typeof(p_lotes) <> 'array' then
    raise exception 'Informe os lotes conferidos';
  end if;
  if jsonb_array_length(p_lotes) not between 1 and 200 then
    raise exception 'Informe entre 1 e 200 lotes';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(730201);
  select * into material from public.insumos where id=p_insumo_id and ativo for update;
  if not found or material.controla_lote or material.saldo <= 0
    or exists(select 1 from public.lotes where insumo_id=p_insumo_id) then
    raise exception 'O material precisa ter saldo e ainda estar sem controle por lote';
  end if;

  if exists (
    select 1 from jsonb_to_recordset(p_lotes) as l(numero text, validade date, quantidade integer)
    where l.numero is null or length(btrim(l.numero)) not between 1 and 120
      or l.validade is null or l.quantidade is null or l.quantidade <= 0
  ) then
    raise exception 'Informe número, validade e quantidade positiva de cada lote';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(p_lotes) as l(numero text)
    group by btrim(l.numero) having count(*) > 1
  ) then
    raise exception 'Some as quantidades de lotes com o mesmo número';
  end if;
  select sum(l.quantidade) into total
    from jsonb_to_recordset(p_lotes) as l(quantidade integer);
  if total is distinct from material.saldo::bigint then
    raise exception 'A soma dos lotes precisa corresponder ao saldo atual (%)', material.saldo;
  end if;

  insert into public.lotes(insumo_id, numero, validade, saldo)
    select p_insumo_id, btrim(l.numero), l.validade, l.quantidade
    from jsonb_to_recordset(p_lotes) as l(numero text, validade date, quantidade integer);
  update public.insumos
    set controla_lote=true, validado_em=now(), validado_por=auth.uid()
    where id=p_insumo_id;
  insert into public.auditoria(entidade, registro_id, acao, depois, usuario_id)
    values('insumos', p_insumo_id::text, 'conciliacao_lotes',
      jsonb_build_object('saldo', total, 'lotes', p_lotes), auth.uid());
end $$;
revoke all on function public.conciliar_lotes(uuid,jsonb) from public,anon;
grant execute on function public.conciliar_lotes(uuid,jsonb) to authenticated;
