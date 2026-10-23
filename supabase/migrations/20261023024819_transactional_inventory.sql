-- Extend rather than replace the existing inventory and its RPC contract.
alter table public.insumos add column if not exists codigo text unique;
alter table public.insumos add column if not exists controla_lote boolean not null default false;
alter table public.movimentacoes drop constraint if exists movimentacoes_tipo_check;
alter table public.movimentacoes add constraint movimentacoes_tipo_check check(tipo in ('entrada','saida','ajuste_positivo','ajuste_negativo'));
alter table public.movimentacoes add column if not exists documento text not null default '';
alter table public.movimentacoes add column if not exists data_movimento date not null default ((now() at time zone 'America/Fortaleza')::date);
-- Preserve the original event dates when extending the legacy ledger.
update public.movimentacoes set data_movimento=(criado_em at time zone 'America/Fortaleza')::date;
create table public.movimentacao_lotes (
 movimentacao_id uuid not null references public.movimentacoes(id), lote_id uuid not null references public.lotes(id),
 quantidade integer not null check(quantidade>0), primary key(movimentacao_id,lote_id)
);
alter table public.movimentacao_lotes enable row level security;
revoke all on public.movimentacao_lotes from anon,authenticated;
grant select on public.movimentacao_lotes to authenticated;
create policy movement_lots_read on public.movimentacao_lotes for select to authenticated using(public.papel_autorizado(array['admin','estoquista','profissional']));
create index lotes_fefo_idx on public.lotes(insumo_id,validade,id) where saldo>0;
create index movimentacoes_periodo_idx on public.movimentacoes(data_movimento,insumo_id,setor);

create function estoque_private.immutable_history() returns trigger language plpgsql set search_path='' as $$ begin raise exception 'Histórico imutável: registre um ajuste com justificativa'; end $$;
create trigger movimentacoes_immutable before update or delete on public.movimentacoes for each row execute function estoque_private.immutable_history();
create trigger links_immutable before update or delete on public.movimentacao_lotes for each row execute function estoque_private.immutable_history();
create trigger audit_immutable before update or delete on public.auditoria for each row execute function estoque_private.immutable_history();

create function public.configurar_insumo(p_id uuid,p_codigo text,p_controla_lote boolean) returns void language plpgsql security definer set search_path='' as $$
declare i public.insumos%rowtype; begin
 if not public.papel_autorizado(array['admin','estoquista']) then raise exception 'Acesso negado'; end if;
 perform pg_catalog.pg_advisory_xact_lock(730201);
 select * into i from public.insumos where id=p_id for update;
 if not found then raise exception 'Material não encontrado'; end if;
 if p_controla_lote and (select coalesce(sum(saldo),0) from public.lotes where insumo_id=p_id)<>i.saldo then
 raise exception 'Concilie o saldo atual e os lotes antes de ativar o controle. Não é criado lote fictício automaticamente.'; end if;
 if not p_controla_lote and exists(select 1 from public.lotes where insumo_id=p_id and saldo>0) then raise exception 'Há saldo em lotes: mantenha o controle ativo'; end if;
 update public.insumos set codigo=nullif(btrim(p_codigo),''),controla_lote=p_controla_lote where id=p_id;
end $$;

create function public.registrar_operacao(
 p_request_id uuid,p_insumo_id uuid,p_tipo text,p_quantidade integer,p_setor text default '',p_observacao text default '',
 p_documento text default '',p_data date default null,p_lote_numero text default null,p_validade date default null,p_lote_id uuid default null
) returns uuid language plpgsql security definer set search_path='' as $$
declare i public.insumos%rowtype; old public.movimentacoes%rowtype; hash text; m uuid; l public.lotes%rowtype;
 remaining integer:=p_quantidade; used integer; positive boolean:=p_tipo in ('entrada','ajuste_positivo');
 today date:=(now() at time zone 'America/Fortaleza')::date;
begin
 if not public.papel_autorizado(array['admin','estoquista','profissional']) then raise exception 'Acesso negado'; end if;
 if p_tipo not in ('entrada','saida','ajuste_positivo','ajuste_negativo') or p_tipo is null or p_request_id is null or p_quantidade is null or p_quantidade<=0 then raise exception 'Operação inválida'; end if;
 if p_tipo like 'ajuste_%' and not public.papel_autorizado(array['admin','estoquista']) then raise exception 'Ajustes exigem responsável pelo estoque'; end if;
 if p_tipo like 'ajuste_%' and length(btrim(p_documento))<3 then raise exception 'Ajuste exige documento ou motivo'; end if;
 if p_tipo='saida' and length(btrim(p_setor))=0 then raise exception 'Setor obrigatório na saída'; end if;
 if length(p_setor)>120 or length(p_observacao)>1000 or length(p_documento)>1000 or length(coalesce(p_lote_numero,''))>120 then raise exception 'Texto excede o tamanho permitido'; end if;
 perform pg_catalog.pg_advisory_xact_lock(730201);
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_request_id::text,0));
 hash:=pg_catalog.md5(jsonb_build_array(auth.uid(),p_insumo_id,p_tipo,p_quantidade,p_setor,p_observacao,p_documento,p_data,p_lote_numero,p_validade,p_lote_id)::text);
 select * into old from public.movimentacoes where request_id=p_request_id;
 if found then
  if old.payload_hash<>hash then raise exception 'Chave de idempotência usada com parâmetros diferentes'; end if;
  return old.id;
 end if;
 select * into i from public.insumos where id=p_insumo_id and ativo for update;
 if not found then raise exception 'Material indisponível'; end if;
 if not positive and i.saldo<p_quantidade then raise exception 'Saldo insuficiente'; end if;
 if not i.controla_lote and (p_lote_numero is not null or p_lote_id is not null) then raise exception 'Ative o controle por lote neste material antes da operação'; end if;
 insert into public.movimentacoes(request_id,payload_hash,insumo_id,usuario_id,tipo,quantidade,setor,observacao,documento,data_movimento)
 values(p_request_id,hash,i.id,auth.uid(),p_tipo,p_quantidade,btrim(p_setor),p_observacao,p_documento,coalesce(p_data,today)) returning id into m;
 if i.controla_lote then
  if positive then
   if nullif(btrim(p_lote_numero),'') is null or p_validade is null then raise exception 'Informe número e validade do lote'; end if;
   insert into public.lotes(insumo_id,numero,validade,saldo) values(i.id,btrim(p_lote_numero),p_validade,0) on conflict(insumo_id,numero) do nothing;
   select * into l from public.lotes where insumo_id=i.id and numero=btrim(p_lote_numero) for update;
   if l.validade is distinct from p_validade or l.bloqueado then raise exception 'Lote bloqueado ou validade divergente'; end if;
   update public.lotes set saldo=saldo+p_quantidade where id=l.id;
   insert into public.movimentacao_lotes values(m,l.id,p_quantidade);
  else
   for l in select * from public.lotes where insumo_id=i.id and saldo>0 and (p_lote_id is null or id=p_lote_id)
     and (p_tipo='ajuste_negativo' or (not bloqueado and validade>=today)) order by validade nulls last,id for update loop
    used:=least(remaining,l.saldo);
    update public.lotes set saldo=saldo-used where id=l.id;
    insert into public.movimentacao_lotes values(m,l.id,used);
    remaining:=remaining-used;
    exit when remaining=0;
   end loop;
   if remaining>0 then raise exception 'Saldo em lotes válidos insuficiente. Lotes vencidos ou bloqueados não podem sair para consumo.'; end if;
  end if;
 end if;
 update public.insumos set saldo=saldo+case when positive then p_quantidade else -p_quantidade end where id=i.id;
 return m;
end $$;

-- Existing clients keep working, but use the same transactional implementation.
create or replace function public.registrar_movimentacao(p_request_id uuid,p_insumo_id uuid,p_tipo text,p_quantidade integer,p_setor text default '',p_observacao text default '') returns uuid
language plpgsql security definer set search_path='' as $$ declare old public.movimentacoes%rowtype; legacy text; begin
 if not public.papel_autorizado(array['admin','estoquista','profissional']) then raise exception 'Acesso negado'; end if;
 perform pg_catalog.pg_advisory_xact_lock(730201);
 select * into old from public.movimentacoes where request_id=p_request_id;
 if found then
  legacy:=pg_catalog.md5(pg_catalog.jsonb_build_array(auth.uid(),p_insumo_id,p_tipo,p_quantidade,coalesce(p_setor,''),coalesce(p_observacao,''))::text);
  if old.payload_hash=legacy then return old.id; end if;
 end if;
 return public.registrar_operacao(p_request_id,p_insumo_id,p_tipo,p_quantidade,p_setor,p_observacao);
end $$;
create function public.bloquear_lote(p_id uuid,p_bloqueado boolean,p_motivo text) returns void language plpgsql security definer set search_path='' as $$ begin
 if not public.papel_autorizado(array['admin','estoquista']) then raise exception 'Acesso negado'; end if;
 if p_motivo is null or length(btrim(p_motivo))<3 then raise exception 'Informe o motivo'; end if;
 perform pg_catalog.pg_advisory_xact_lock(730201);
 update public.lotes set bloqueado=p_bloqueado where id=p_id;
 insert into public.auditoria(entidade,registro_id,acao,depois,usuario_id) values('lotes',p_id::text,'bloqueio',jsonb_build_object('bloqueado',p_bloqueado,'motivo',p_motivo),auth.uid());
end $$;
revoke all on all functions in schema estoque_private from public,anon,authenticated;
revoke all on function public.registrar_operacao(uuid,uuid,text,integer,text,text,text,date,text,date,uuid) from public,anon;
grant execute on function public.registrar_operacao(uuid,uuid,text,integer,text,text,text,date,text,date,uuid) to authenticated;
revoke all on function public.configurar_insumo(uuid,text,boolean) from public,anon;
grant execute on function public.configurar_insumo(uuid,text,boolean) to authenticated;
revoke all on function public.bloquear_lote(uuid,boolean,text) from public,anon;
grant execute on function public.bloquear_lote(uuid,boolean,text) to authenticated;

create function public.validar_contagem(p_id uuid,p_motivo text) returns void language plpgsql security definer set search_path='' as $$ begin
 if not public.papel_autorizado(array['admin','estoquista']) then raise exception 'Acesso negado'; end if;
 if p_motivo is null or length(btrim(p_motivo))<3 then raise exception 'Registre a conferência realizada'; end if;
 perform pg_catalog.pg_advisory_xact_lock(730201);
 update public.insumos set validado_em=now(),validado_por=auth.uid() where id=p_id;
 if not found then raise exception 'Material não encontrado'; end if;
 insert into public.auditoria(entidade,registro_id,acao,depois,usuario_id) values('insumos',p_id::text,'conferencia_fisica',jsonb_build_object('motivo',p_motivo),auth.uid());
end $$;
revoke all on function public.validar_contagem(uuid,text) from public,anon;
grant execute on function public.validar_contagem(uuid,text) to authenticated;
create function public.listar_responsaveis() returns table(id uuid,nome text) language plpgsql security definer set search_path='' as $$ begin
 if not public.papel_autorizado(array['admin','estoquista','profissional']) then raise exception 'Acesso negado'; end if;
 return query select p.id,p.nome from public.profiles p where p.ativo order by p.nome;
end $$;
revoke all on function public.listar_responsaveis() from public,anon;
grant execute on function public.listar_responsaveis() to authenticated;
create function public.resumo_estoque() returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb; series jsonb; usage jsonb; days integer; today date:=(now() at time zone 'America/Fortaleza')::date; begin
 if not public.papel_autorizado(array['admin','estoquista','profissional']) then raise exception 'Acesso negado'; end if;
 select jsonb_build_object('ativos',count(*),'normal',count(*) filter(where saldo>estoque_minimo),'criticos',count(*) filter(where saldo>0 and saldo<=estoque_minimo),'zerados',count(*) filter(where saldo=0)) into result from public.insumos where ativo;
 select jsonb_agg(jsonb_build_object('mes',to_char(g.mes,'YYYY-MM-DD'),'entradas',g.entradas,'saidas',g.saidas) order by g.mes) into series from (
 select d.mes,count(m.id) filter(where m.tipo='entrada') entradas,count(m.id) filter(where m.tipo='saida') saidas
 from generate_series(date_trunc('month',today::timestamp)-interval '5 months',date_trunc('month',today::timestamp),interval '1 month') as d(mes)
 left join public.movimentacoes m on m.data_movimento>=d.mes::date and m.data_movimento<(d.mes+interval '1 month')::date group by d.mes) g;
 select consumo_dias into days from public.estoque_config where id;
 select jsonb_agg(jsonb_build_object('id',x.id,'nome',x.nome,'unidade',x.unidade,'consumo',x.consumo,'media_diaria',round(x.consumo::numeric/days,2),'cobertura_dias',case when x.consumo>0 then round(x.saldo::numeric/(x.consumo::numeric/days),1) else null end)) into usage
 from (select i.id,i.nome,i.unidade,i.saldo,coalesce(sum(m.quantidade),0) consumo from public.insumos i left join public.movimentacoes m on m.insumo_id=i.id and m.tipo='saida' and m.data_movimento>today-days and m.data_movimento<=today where i.ativo group by i.id) x;
 return result||jsonb_build_object('series',coalesce(series,'[]'::jsonb),'consumo',coalesce(usage,'[]'::jsonb),'janela_dias',days);
end $$;
revoke all on function public.resumo_estoque() from public,anon;
grant execute on function public.resumo_estoque() to authenticated;
-- Configurable lists transcribed from the supplied pilot, not validated institutional policy.
create table public.catalogo_opcoes (
 id uuid primary key default gen_random_uuid(), tipo text not null check(tipo in ('setor','categoria','unidade')),
 valor text not null check(length(btrim(valor)) between 1 and 120), ativo boolean not null default true,
 validado boolean not null default false, unique(tipo,valor)
);
alter table public.catalogo_opcoes enable row level security;
revoke all on public.catalogo_opcoes from anon,authenticated;
grant select on public.catalogo_opcoes to authenticated;
create policy catalog_read on public.catalogo_opcoes for select to authenticated using(public.papel_autorizado(array['admin','estoquista','profissional']));
insert into public.catalogo_opcoes(tipo,valor) values
 ('setor','Sala de curativo'),('setor','Sala de vacina'),('setor','Sala de procedimentos'),('setor','Consultório médico'),('setor','Consultório de enfermagem'),('setor','Consultório odontológico'),('setor','Sala de coleta / testes rápidos'),('setor','Sala de preventivo (citopatológico)'),('setor','Acolhimento / triagem'),('setor','Farmácia'),('setor','Esterilização'),('setor','Recepção'),('setor','ACS / visita domiciliar'),('setor','Administração'),('setor','Outro'),
 ('categoria','EPI'),('categoria','Testes rápidos'),('categoria','Testes laboratoriais'),('categoria','Curativo'),('categoria','Soluções e antissépticos'),('categoria','Impressos controlados'),('categoria','Agulhas e seringas'),('categoria','Esterilização'),('categoria','Glicemia'),('categoria','Ginecológico'),('categoria','Descarte'),
 ('unidade','unidade'),('unidade','par'),('unidade','caixa'),('unidade','pacote'),('unidade','frasco'),('unidade','rolo'),('unidade','bloco'),('unidade','kit'),('unidade','tubo'),('unidade','teste');
create function public.salvar_opcao(p_id uuid,p_tipo text,p_valor text,p_ativo boolean,p_validado boolean) returns void language plpgsql security definer set search_path='' as $$ begin
 if not public.papel_autorizado(array['admin']) then raise exception 'Acesso negado'; end if;
 if p_id is null then insert into public.catalogo_opcoes(tipo,valor,ativo,validado) values(p_tipo,btrim(p_valor),p_ativo,p_validado);
 else update public.catalogo_opcoes set tipo=p_tipo,valor=btrim(p_valor),ativo=p_ativo,validado=p_validado where id=p_id;end if;
end $$;
create trigger catalog_audit after insert or update on public.catalogo_opcoes for each row execute function estoque_private.audit();
revoke all on function public.salvar_opcao(uuid,text,text,boolean,boolean) from public,anon;
grant execute on function public.salvar_opcao(uuid,text,text,boolean,boolean) to authenticated;

create trigger email_attempts_immutable before update or delete on public.email_tentativas for each row execute function estoque_private.immutable_history();
create trigger notification_events_immutable before update or delete on public.notificacao_eventos for each row execute function estoque_private.immutable_history();
create function public.reativar_insumo(p_id uuid) returns void language plpgsql security definer set search_path='' as $$ begin
 if not public.papel_autorizado(array['admin','estoquista']) then raise exception 'Acesso negado'; end if;
 perform pg_catalog.pg_advisory_xact_lock(730201);
 update public.insumos set ativo=true,validado_em=null,validado_por=null where id=p_id and not ativo;
 if not found then raise exception 'Material não encontrado ou já ativo'; end if;
end $$;
revoke all on function public.reativar_insumo(uuid) from public,anon;
grant execute on function public.reativar_insumo(uuid) to authenticated;
