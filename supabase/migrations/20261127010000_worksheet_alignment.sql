-- Worksheet parity: available stock alerts, general action tracking and explicit initial counts.
-- Apply after review; this migration does not import spreadsheet stock values.
create or replace function estoque_private.evaluate_alerts() returns void language plpgsql security definer set search_path='' as $$
declare r record; cfg public.estoque_config%rowtype; run uuid:=gen_random_uuid(); d integer; today date:=(now() at time zone 'America/Fortaleza')::date;
begin
 perform pg_catalog.pg_advisory_xact_lock(730201);
 select * into cfg from public.estoque_config where id;
 for r in
  select i.*,coalesce((select sum(l.saldo) from public.lotes l where l.insumo_id=i.id and not l.bloqueado and l.validade>=today),0) disponivel
  from public.insumos i where i.ativo
 loop
  if r.saldo=0 or (r.controla_lote and r.disponivel=0) or (r.controla_lote and r.disponivel<=r.estoque_minimo) then
   perform estoque_private.upsert_alert('estoque:'||r.id,case when r.disponivel=0 then 'zerado' else 'baixo' end,
    case when r.disponivel=0 then 'Sem estoque disponível: ' else 'Estoque baixo: ' end||r.nome,
    format('Disponível para retirada: %s %s. Total registrado: %s. Indisponível: %s. Mínimo: %s.',r.disponivel,r.unidade,r.saldo,greatest(0,r.saldo-r.disponivel),coalesce(r.estoque_minimo::text,'não definido')),
    case when r.disponivel=0 then 'critico' else 'aviso' end,run,r.id);
  elsif not r.controla_lote and r.saldo>0 then
   perform estoque_private.upsert_alert('estoque:'||r.id,'configuracao_lotes','Conferir lotes: '||r.nome,
    format('Há %s %s registrados sem controle por lote. Cadastre os lotes conferidos antes de retirar.',r.saldo,r.unidade),'aviso',run,r.id);
  end if;
 end loop;
 for r in select l.*,i.nome from public.lotes l join public.insumos i on i.id=l.insumo_id where i.ativo and l.saldo>0 and l.validade is not null loop
  if r.validade<today then
   perform estoque_private.upsert_alert('lote:'||r.id,'vencido','Lote vencido: '||r.nome,'Lote '||r.numero||' venceu em '||r.validade||'. Não utilizar.','critico',run,r.insumo_id,r.id);
  else
   select min(x) into d from unnest(cfg.validade_dias) x where r.validade-today<=x;
   if d is not null then
    perform estoque_private.upsert_alert('lote:'||r.id,'validade_'||d,'Validade próxima: '||r.nome,format('Lote %s vence em %s dias (faixa de %s dias).',r.numero,r.validade-today,d),case when d<=7 then 'critico' else 'aviso' end,run,r.insumo_id,r.id);
   end if;
  end if;
 end loop;
 for r in select q.*,i.nome from public.reposicoes q join public.insumos i on i.id=q.insumo_id
  where q.status in ('aberta','em_andamento') and (q.prazo<=today or q.criado_em<=now()-make_interval(days=>cfg.reposicao_dias)) loop
  perform estoque_private.upsert_alert('reposicao:'||r.id,'reposicao','Reposição pendente: '||r.nome,'Prazo: '||r.prazo||'. Providência: '||r.providencia,'aviso',run,r.insumo_id,null,r.id);
 end loop;
 update public.notificacoes set estado='resolvido',resolvido_em=now(),atualizado_em=now()
  where not demonstracao and execucao<>run and estado<>'resolvido';
 -- Operational delivery is opt-in. A recurrence cannot notify the same recipient inside the configured interval.
 if cfg.email_ativo then
  insert into public.email_fila(alerta_id,geracao,destinatario,demonstracao,conteudo)
  select n.id,n.geracao,d.email,false,jsonb_build_object('titulo',n.titulo,'descricao',n.descricao,'demonstracao',false)
   from public.notificacoes n cross join public.alerta_destinatarios d
   where not n.demonstracao and n.estado<>'resolvido' and (n.insumo_id is null or exists(select 1 from public.insumos i where i.id=n.insumo_id and i.validado_em is not null)) and d.ativo and d.operacional
    and not exists(select 1 from public.email_fila f where f.alerta_id=n.id and f.destinatario=d.email and f.criado_em>now()-make_interval(mins=>cfg.intervalo_email_minutos))
  on conflict do nothing;
 end if;
end $$;

create table public.acoes_estoque (
 id uuid primary key default gen_random_uuid(),
 insumo_id uuid not null references public.insumos(id),
 alerta_id uuid references public.notificacoes(id),
 tipo text not null check(tipo in ('zerado','baixo','reposicao','validade','divergencia','outro')),
 data_alerta date not null,
 providencia text not null check(length(btrim(providencia)) between 3 and 1000),
 responsavel uuid references public.profiles(id),
 prazo date not null check(prazo>=data_alerta),
 status text not null default 'aberta' check(status in ('aberta','em_andamento','resolvida')),
 observacao text not null default '' check(length(observacao)<=1000),
 criado_por uuid not null references auth.users(id),
 criado_em timestamptz not null default now(),
 atualizado_em timestamptz not null default now(),
 resolvido_em timestamptz,
 check((status='resolvida')=(resolvido_em is not null))
);
create index acoes_estoque_pending on public.acoes_estoque(status,prazo);
alter table public.acoes_estoque enable row level security;
revoke all on public.acoes_estoque from anon,authenticated;
grant select on public.acoes_estoque to authenticated;
create policy actions_read on public.acoes_estoque for select to authenticated
 using(public.papel_autorizado(array['admin','estoquista','profissional']));
create trigger actions_audit after insert or update on public.acoes_estoque
 for each row execute function estoque_private.audit();

create function public.salvar_acao_estoque(
 p_id uuid,p_insumo uuid,p_alerta uuid,p_tipo text,p_data date,p_providencia text,
 p_responsavel uuid,p_prazo date,p_status text,p_observacao text,p_versao timestamptz default null
) returns uuid language plpgsql security definer set search_path='' as $$
declare previous public.acoes_estoque%rowtype; result uuid;
begin
 if not public.papel_autorizado(array['admin','estoquista','profissional']) then raise exception 'Acesso negado'; end if;
 if p_tipo is null or p_tipo not in ('zerado','baixo','reposicao','validade','divergencia','outro') or p_status is null or p_status not in ('aberta','em_andamento','resolvida')
  or p_data is null or p_data>(now() at time zone 'America/Fortaleza')::date or p_prazo is null or p_prazo<p_data
  or p_providencia is null or length(btrim(p_providencia)) not between 3 and 1000 or p_observacao is null or length(p_observacao)>1000 then
  raise exception 'Confira os dados da ação, as datas e a providência';
 end if;
 if p_id is not null then
  select * into previous from public.acoes_estoque where id=p_id for update;
  if not found then raise exception 'Ação não encontrada'; end if;
  if not public.papel_autorizado(array['admin','estoquista']) and previous.criado_por<>auth.uid() and previous.responsavel is distinct from auth.uid() then raise exception 'Acesso negado'; end if;
  if p_versao is distinct from previous.atualizado_em then raise exception 'A ação foi atualizada. Atualize a lista antes de editar novamente'; end if;
  if p_status='resolvida' and previous.resolvido_em is not null and p_data>(previous.resolvido_em at time zone 'America/Fortaleza')::date then raise exception 'Confira os dados da ação, as datas e a providência'; end if;
 end if;
 if not exists(select 1 from public.insumos where id=p_insumo and (ativo or (p_id is not null and id=previous.insumo_id))) then raise exception 'Material indisponível'; end if;
 if p_responsavel is not null and not exists(select 1 from public.profiles where id=p_responsavel and ativo) then raise exception 'Responsável não está ativo'; end if;
 if p_alerta is not null and not exists(select 1 from public.notificacoes where id=p_alerta and insumo_id=p_insumo and not demonstracao) then raise exception 'Alerta não corresponde ao material operacional'; end if;
 if p_id is null then
  insert into public.acoes_estoque(insumo_id,alerta_id,tipo,data_alerta,providencia,responsavel,prazo,status,observacao,criado_por,resolvido_em)
   values(p_insumo,p_alerta,p_tipo,p_data,btrim(p_providencia),p_responsavel,p_prazo,p_status,btrim(p_observacao),auth.uid(),case when p_status='resolvida' then now() end) returning id into result;
 else
  update public.acoes_estoque set insumo_id=p_insumo,alerta_id=p_alerta,tipo=p_tipo,data_alerta=p_data,providencia=btrim(p_providencia),
   responsavel=p_responsavel,prazo=p_prazo,status=p_status,observacao=btrim(p_observacao),atualizado_em=clock_timestamp(),
   resolvido_em=case when p_status='resolvida' then coalesce(previous.resolvido_em,now()) end where id=p_id returning id into result;
 end if;
 return result;
end $$;
revoke all on function public.salvar_acao_estoque(uuid,uuid,uuid,text,date,text,uuid,date,text,text,timestamptz) from public,anon;
grant execute on function public.salvar_acao_estoque(uuid,uuid,uuid,text,date,text,uuid,date,text,text,timestamptz) to authenticated;

create function public.registrar_contagem_inicial(p_insumo uuid,p_request uuid,p_quantidade integer,p_lotes jsonb,p_motivo text)
 returns void language plpgsql security definer set search_path='' as $$
declare material public.insumos%rowtype; lot record; receipt uuid; previous_count record;
begin
 if not public.papel_autorizado(array['admin','estoquista']) then raise exception 'Acesso negado'; end if;
 perform pg_catalog.pg_advisory_xact_lock(730201);
 select * into material from public.insumos where id=p_insumo and ativo for update;
 if not found then raise exception 'Material indisponível'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(coalesce(p_request::text,''),0));
 select registro_id,depois into previous_count from public.auditoria where entidade='insumos' and acao='contagem_inicial' and depois->>'request_id'=p_request::text;
 if found then
  if previous_count.registro_id<>p_insumo::text or previous_count.depois->'quantidade' is distinct from to_jsonb(p_quantidade)
    or previous_count.depois->>'motivo' is distinct from p_motivo or previous_count.depois->'lotes' is distinct from p_lotes then
   raise exception 'Chave reutilizada com dados diferentes';
  end if;
  return;
 end if;
 if material.saldo<>0 or material.validado_em is not null or exists(select 1 from public.movimentacoes where insumo_id=p_insumo) then raise exception 'Este material já possui histórico. Use Corrigir saldo para conferir diferenças'; end if;
 if p_request is null or p_quantidade is null or p_quantidade<0 or p_motivo is null or length(btrim(p_motivo)) not between 3 and 1000 then raise exception 'Informe a contagem e o motivo'; end if;
 if jsonb_typeof(p_lotes) is distinct from 'array' or jsonb_array_length(p_lotes)>200 then raise exception 'Informe os lotes conferidos'; end if;
 if p_quantidade>0 then
  if material.controla_lote then
   if exists(select 1 from jsonb_to_recordset(p_lotes) as l(numero text,validade date,quantidade integer) where nullif(btrim(l.numero),'') is null or l.validade is null or l.quantidade is null or l.quantidade<=0)
    or (select coalesce(sum(l.quantidade),0) from jsonb_to_recordset(p_lotes) as l(quantidade integer))<>p_quantidade then raise exception 'A soma dos lotes precisa corresponder à contagem inicial'; end if;
   if exists(select 1 from jsonb_to_recordset(p_lotes) as l(numero text) group by btrim(l.numero) having count(*)>1) then raise exception 'Some as quantidades de lotes com o mesmo número'; end if;
   for lot in select * from jsonb_to_recordset(p_lotes) as l(numero text,validade date,quantidade integer) loop
    receipt:=public.registrar_operacao(gen_random_uuid(),p_insumo,'ajuste_positivo',lot.quantidade,'',p_motivo,'Contagem inicial',null,lot.numero,lot.validade,null);
   end loop;
  else
   receipt:=public.registrar_operacao(p_request,p_insumo,'ajuste_positivo',p_quantidade,'',p_motivo,'Contagem inicial');
  end if;
 elsif jsonb_array_length(p_lotes)>0 then raise exception 'Não informe lotes para uma contagem zerada';
 end if;
 update public.insumos set validado_em=now(),validado_por=auth.uid() where id=p_insumo;
 insert into public.auditoria(entidade,registro_id,acao,depois,usuario_id) values('insumos',p_insumo::text,'contagem_inicial',jsonb_build_object('request_id',p_request,'quantidade',p_quantidade,'motivo',p_motivo,'lotes',p_lotes),auth.uid());
end $$;
revoke all on function public.registrar_contagem_inicial(uuid,uuid,integer,jsonb,text) from public,anon;
grant execute on function public.registrar_contagem_inicial(uuid,uuid,integer,jsonb,text) to authenticated;

-- Allow a manager to preserve the worksheet code when reviewing a new material.
alter table public.insumos add constraint insumos_codigo_format check(codigo is null or length(btrim(codigo)) between 1 and 120) not valid;
grant insert(codigo) on public.insumos to authenticated;
