-- Reconcile safeguards missing from the originally deployed baseline.
revoke all on function public.criar_perfil() from public, anon, authenticated;
alter table public.insumos add constraint insumos_categoria_length_check
 check (char_length(btrim(categoria)) between 2 and 100);
alter table public.insumos add constraint insumos_unidade_length_check
 check (char_length(btrim(unidade)) between 1 and 40);

alter table public.insumos alter column estoque_minimo drop not null;
alter table public.insumos add column if not exists validado_em timestamptz;
alter table public.insumos add column if not exists validado_por uuid references auth.users(id);
-- Persistent alerts, isolated demos and a transactional e-mail outbox.
create schema if not exists estoque_private;
revoke all on schema estoque_private from public, anon, authenticated;

create table public.estoque_config (
 id boolean primary key default true check (id),
 validade_dias integer[] not null default array[30,15,7],
 consumo_dias integer not null default 30 check (consumo_dias between 1 and 365),
 reposicao_dias integer not null default 7 check (reposicao_dias between 1 and 365),
 email_ativo boolean not null default false,
 intervalo_email_minutos integer not null default 60 check (intervalo_email_minutos between 15 and 10080),
 atualizado_em timestamptz not null default now(),
 atualizado_por uuid references auth.users(id),
 check (array_position(validade_dias,null) is null and cardinality(validade_dias) between 1 and 10 and 0 < all(validade_dias) and 366 > all(validade_dias))
);
insert into public.estoque_config(id) values(true);
create table public.alerta_destinatarios (
 email text primary key check (length(email)<=254 and email=lower(btrim(email)) and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
 demonstracao boolean not null default false,
 operacional boolean not null default false,
 ativo boolean not null default true,
 autorizado_por uuid not null references auth.users(id),
 autorizado_em timestamptz not null default now()
);
create table public.demo_insumos (
 id uuid primary key default gen_random_uuid(), nome text not null check (length(btrim(nome)) between 2 and 180),
 saldo integer not null default 0 check(saldo>=0), minimo integer not null default 5 check(minimo>=0),
 validade date, criado_por uuid not null references auth.users(id), criado_em timestamptz not null default now()
);
create table public.reposicoes (
 id uuid primary key default gen_random_uuid(), insumo_id uuid not null references public.insumos(id),
 quantidade integer not null check(quantidade>0), providencia text not null check(length(btrim(providencia)) between 3 and 1000),
 responsavel uuid references public.profiles(id), prazo date not null,
 status text not null default 'aberta' check(status in ('aberta','em_andamento','resolvida')),
 observacao text not null default '', criado_por uuid not null references auth.users(id),
 criado_em timestamptz not null default now(), resolvido_em timestamptz
);
create table public.auditoria (
 id bigint generated always as identity primary key, entidade text not null, registro_id text not null,
 acao text not null, antes jsonb, depois jsonb, usuario_id uuid references auth.users(id), criado_em timestamptz not null default now()
);
create table public.notificacoes (
 id uuid primary key default gen_random_uuid(), chave text not null unique, tipo text not null,
 titulo text not null, descricao text not null, severidade text not null check(severidade in ('info','aviso','critico')),
 insumo_id uuid references public.insumos(id), lote_id uuid references public.lotes(id), reposicao_id uuid references public.reposicoes(id),
 demo_id uuid references public.demo_insumos(id), demonstracao boolean not null default false,
 estado text not null default 'aberto' check(estado in ('aberto','reconhecido','resolvido')),
 geracao integer not null default 1, detectado_em timestamptz not null default now(),
 atualizado_em timestamptz not null default now(), resolvido_em timestamptz, reconhecido_por uuid references auth.users(id),
 execucao uuid not null, check(demonstracao=(demo_id is not null))
);
alter table public.reposicoes add column alerta_id uuid references public.notificacoes(id);
create index notificacoes_estado_idx on public.notificacoes(estado,demonstracao,atualizado_em desc);
create table public.email_fila (
 id uuid primary key default gen_random_uuid(), alerta_id uuid not null references public.notificacoes(id),
 geracao integer not null, destinatario text not null references public.alerta_destinatarios(email),
 demonstracao boolean not null, conteudo jsonb not null,
 estado text not null default 'pendente' check(estado in ('pendente','processando','enviado','falhou','cancelado')),
 tentativas integer not null default 0, proxima_tentativa timestamptz not null default now(),
 criado_em timestamptz not null default now(), primeira_tentativa timestamptz, enviado_em timestamptz,
 lease_token uuid, lease_ate timestamptz, provedor_id text, ultimo_erro text,
 unique(alerta_id,geracao,destinatario)
);
create index email_fila_pendente_idx on public.email_fila(proxima_tentativa) where estado in ('pendente','processando');
create table public.email_tentativas (
 id bigint generated always as identity primary key, fila_id uuid not null references public.email_fila(id),
 criado_em timestamptz not null default now(), sucesso boolean not null, detalhe text not null, provedor_id text
);

-- No browser account can write alerts, balances, attempts or audit records directly.
do $$ declare t text; begin
 foreach t in array array['estoque_config','alerta_destinatarios','demo_insumos','reposicoes','auditoria','notificacoes','email_fila','email_tentativas'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from anon,authenticated',t);
  execute format('grant select on public.%I to authenticated',t);
 end loop;
end $$;
create policy config_read on public.estoque_config for select to authenticated using(public.papel_autorizado(array['admin','estoquista','profissional']));
create policy recipients_read on public.alerta_destinatarios for select to authenticated using(public.papel_autorizado(array['admin']));
create policy demo_read on public.demo_insumos for select to authenticated using(public.papel_autorizado(array['admin']));
create policy replenishment_read on public.reposicoes for select to authenticated using(public.papel_autorizado(array['admin','estoquista','profissional']));
create policy audit_read on public.auditoria for select to authenticated using(public.papel_autorizado(array['admin']));
create policy alerts_read on public.notificacoes for select to authenticated using(public.papel_autorizado(array['admin','estoquista','profissional']) and (not demonstracao or public.papel_autorizado(array['admin'])));
create policy email_read on public.email_fila for select to authenticated using(public.papel_autorizado(array['admin']));
create policy attempts_read on public.email_tentativas for select to authenticated using(public.papel_autorizado(array['admin']));

create function estoque_private.audit() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.auditoria(entidade,registro_id,acao,antes,depois,usuario_id)
 values(TG_TABLE_NAME,coalesce(to_jsonb(new)->>'id',to_jsonb(new)->>'email'),TG_OP,to_jsonb(old),to_jsonb(new),auth.uid());
 return new;
end $$;
create trigger reposicoes_audit after insert or update on public.reposicoes for each row execute function estoque_private.audit();
create trigger profiles_audit after update on public.profiles for each row execute function estoque_private.audit();
create trigger config_audit after update on public.estoque_config for each row execute function estoque_private.audit();
create trigger recipients_audit after insert or update on public.alerta_destinatarios for each row execute function estoque_private.audit();
create trigger insumos_audit after insert or update on public.insumos for each row execute function estoque_private.audit();

create function estoque_private.upsert_alert(p_key text,p_type text,p_title text,p_body text,p_severity text,p_run uuid,
 p_item uuid default null,p_lot uuid default null,p_request uuid default null,p_demo uuid default null) returns uuid
language plpgsql security definer set search_path='' as $$ declare v_id uuid; begin
 insert into public.notificacoes(chave,tipo,titulo,descricao,severidade,execucao,insumo_id,lote_id,reposicao_id,demo_id,demonstracao)
 values(p_key,p_type,p_title,p_body,p_severity,p_run,p_item,p_lot,p_request,p_demo,p_demo is not null)
 on conflict(chave) do update set tipo=excluded.tipo,titulo=excluded.titulo,descricao=excluded.descricao,severidade=excluded.severidade,
 estado=case when (notificacoes.estado='resolvido' or notificacoes.tipo is distinct from excluded.tipo or notificacoes.severidade is distinct from excluded.severidade) then 'aberto' else notificacoes.estado end,
 geracao=notificacoes.geracao+case when (notificacoes.estado='resolvido' or notificacoes.tipo is distinct from excluded.tipo or notificacoes.severidade is distinct from excluded.severidade) then 1 else 0 end,
 detectado_em=case when (notificacoes.estado='resolvido' or notificacoes.tipo is distinct from excluded.tipo or notificacoes.severidade is distinct from excluded.severidade) then now() else notificacoes.detectado_em end,
 resolvido_em=null,execucao=p_run,atualizado_em=now()
 returning id into v_id;
 return v_id;
end $$;
create function estoque_private.evaluate_alerts() returns void language plpgsql security definer set search_path='' as $$
declare r record; cfg public.estoque_config%rowtype; run uuid:=gen_random_uuid(); d integer; today date:=(now() at time zone 'America/Fortaleza')::date;
begin
 perform pg_catalog.pg_advisory_xact_lock(730201);
 select * into cfg from public.estoque_config where id;
 for r in select * from public.insumos where ativo and (saldo=0 or saldo<=estoque_minimo) loop
  perform estoque_private.upsert_alert('estoque:'||r.id,case when r.saldo=0 then 'zerado' else 'baixo' end,
    case when r.saldo=0 then 'Sem estoque: ' else 'Estoque baixo: ' end||r.nome,
    format('Disponível: %s %s. Mínimo: %s.',r.saldo,r.unidade,r.estoque_minimo),case when r.saldo=0 then 'critico' else 'aviso' end,run,r.id);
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
create function public.avaliar_alertas() returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.papel_autorizado(array['admin','estoquista','profissional']) then raise exception 'Acesso negado'; end if;
 perform estoque_private.evaluate_alerts();
end $$;
create function estoque_private.alert_trigger() returns trigger language plpgsql security definer set search_path='' as $$
begin perform estoque_private.evaluate_alerts(); return null; end $$;
create trigger insumos_alerts after insert or update on public.insumos for each statement execute function estoque_private.alert_trigger();
create trigger lotes_alerts after insert or update on public.lotes for each statement execute function estoque_private.alert_trigger();
create trigger reposicoes_alerts after insert or update on public.reposicoes for each statement execute function estoque_private.alert_trigger();

create function public.reconhecer_alerta(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.papel_autorizado(array['admin','estoquista','profissional']) then raise exception 'Acesso negado'; end if;
 update public.notificacoes set estado='reconhecido',reconhecido_por=auth.uid() where id=p_id and estado='aberto'
 and (not demonstracao or public.papel_autorizado(array['admin']));
end $$;
create function public.simular_alerta(p_nome text,p_tipo text) returns uuid language plpgsql security definer set search_path='' as $$
declare d uuid; n uuid; saldo integer; expiry date; begin
 if not public.papel_autorizado(array['admin']) then raise exception 'Apenas administrador'; end if;
 if p_tipo not in ('baixo','zerado','validade','vencido') or length(btrim(p_nome)) not between 2 and 180 then raise exception 'Demonstração inválida'; end if;
 saldo:=case when p_tipo='zerado' then 0 else 2 end;
 expiry:=case when p_tipo='validade' then (now() at time zone 'America/Fortaleza')::date+7 when p_tipo='vencido' then (now() at time zone 'America/Fortaleza')::date-1 else null end;
 insert into public.demo_insumos(nome,saldo,validade,criado_por) values(btrim(p_nome),saldo,expiry,auth.uid()) returning id into d;
 n:=estoque_private.upsert_alert('demo:'||d,p_tipo,'[DEMONSTRAÇÃO] '||p_nome,
   case when expiry is not null then 'Validade simulada: '||expiry else 'Saldo simulado: '||saldo||'. Mínimo simulado: 5.' end,
   case when p_tipo in ('zerado','vencido') then 'critico' else 'aviso' end,gen_random_uuid(),null,null,null,d);
 return n;
end $$;
create function public.resolver_demo(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.papel_autorizado(array['admin']) then raise exception 'Acesso negado'; end if;
 update public.notificacoes set estado='resolvido',resolvido_em=now() where id=p_id and demonstracao;
end $$;

create function public.configurar_alertas(p_dias integer[],p_email_ativo boolean,p_intervalo integer,p_reposicao_dias integer,p_consumo_dias integer) returns void
language plpgsql security definer set search_path='' as $$ begin
 if not public.papel_autorizado(array['admin']) then raise exception 'Acesso negado'; end if;
 update public.estoque_config set validade_dias=p_dias,email_ativo=p_email_ativo,intervalo_email_minutos=p_intervalo,
 reposicao_dias=p_reposicao_dias,consumo_dias=p_consumo_dias,atualizado_por=auth.uid(),atualizado_em=now() where id;
 perform estoque_private.evaluate_alerts();
end $$;
create function public.autorizar_destinatario(p_email text,p_demo boolean,p_operacional boolean,p_ativo boolean) returns void
language plpgsql security definer set search_path='' as $$ begin
 if not public.papel_autorizado(array['admin']) then raise exception 'Acesso negado'; end if;
 insert into public.alerta_destinatarios(email,demonstracao,operacional,ativo,autorizado_por)
 values(lower(btrim(p_email)),p_demo,p_operacional,p_ativo,auth.uid()) on conflict(email) do update set
 demonstracao=p_demo,operacional=p_operacional,ativo=p_ativo,autorizado_por=auth.uid(),autorizado_em=now();
end $$;
create function public.enfileirar_demo(p_alerta uuid,p_email text) returns uuid language plpgsql security definer set search_path='' as $$
declare n public.notificacoes%rowtype; f uuid; begin
 if not public.papel_autorizado(array['admin']) then raise exception 'Acesso negado'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(lower(btrim(p_email)),1));
 select * into n from public.notificacoes where id=p_alerta and demonstracao and estado<>'resolvido';
 if not found then raise exception 'Demonstração não encontrada ou resolvida'; end if;
 if not exists(select 1 from public.alerta_destinatarios where email=lower(btrim(p_email)) and ativo and demonstracao) then raise exception 'Destinatário não autorizado para demonstração'; end if;
 select id into f from public.email_fila where alerta_id=n.id and geracao=n.geracao and destinatario=lower(btrim(p_email));
 if f is not null then return f; end if;
 if (select count(*) from public.email_fila where demonstracao and destinatario=lower(btrim(p_email)) and criado_em>now()-interval '1 hour')>=5 then raise exception 'Limite de 5 testes por destinatário por hora'; end if;
 insert into public.email_fila(alerta_id,geracao,destinatario,demonstracao,conteudo)
 values(n.id,n.geracao,lower(btrim(p_email)),true,jsonb_build_object('titulo',n.titulo,'descricao',n.descricao,'demonstracao',true)) returning id into f;
 return f;
end $$;

-- Worker endpoints: only service_role may reserve/finish deliveries.
create function public.preparar_alertas_worker() returns void language plpgsql security definer set search_path='' as $$
begin perform estoque_private.evaluate_alerts(); end $$;
create function public.reservar_emails(p_limite integer default 10) returns setof public.email_fila language plpgsql security definer set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(730202);
 insert into public.email_tentativas(fila_id,sucesso,detalhe) select id,false,'Reserva expirou sem resultado; reenvio conserva a chave de idempotência' from public.email_fila where estado='processando' and lease_ate<now();
 update public.email_fila f set estado='cancelado',ultimo_erro='Alerta resolvido ou autorização revogada'
 where f.estado in ('pendente','processando') and (not exists(select 1 from public.alerta_destinatarios d
 where d.email=f.destinatario and d.ativo and case when f.demonstracao then d.demonstracao else d.operacional end)
 or exists(select 1 from public.notificacoes n where n.id=f.alerta_id and (n.estado='resolvido' or n.geracao<>f.geracao))
 or (not f.demonstracao and not(select email_ativo from public.estoque_config where id)));
 update public.email_fila set estado='falhou',ultimo_erro='Prazo seguro de reenvio expirado; verificar logs do provedor antes de nova tentativa'
 where estado in ('pendente','processando') and (tentativas>=5 or primeira_tentativa<now()-interval '20 hours') and (lease_ate is null or lease_ate<now());
 return query with candidates as (
  select f.id from public.email_fila f where (f.estado='pendente' or (f.estado='processando' and f.lease_ate<now())) and f.proxima_tentativa<=now()
  order by f.criado_em for update skip locked limit greatest(1,least(p_limite,10))
 ) update public.email_fila f set estado='processando',tentativas=f.tentativas+1,
 primeira_tentativa=coalesce(f.primeira_tentativa,now()),lease_token=gen_random_uuid(),lease_ate=now()+interval '5 minutes'
 from candidates c where f.id=c.id returning f.*;
end $$;
create function public.finalizar_email(p_id uuid,p_token uuid,p_sucesso boolean,p_detalhe text,p_provedor text default null) returns void
language plpgsql security definer set search_path='' as $$ declare f public.email_fila%rowtype; begin
 select * into f from public.email_fila where id=p_id and lease_token=p_token and estado='processando' for update;
 if not found then raise exception 'Reserva expirada ou inválida'; end if;
 insert into public.email_tentativas(fila_id,sucesso,detalhe,provedor_id) values(p_id,p_sucesso,left(p_detalhe,1000),p_provedor);
 update public.email_fila set estado=case when p_sucesso then 'enviado' when tentativas>=5 then 'falhou' else 'pendente' end,
 proxima_tentativa=now()+make_interval(mins=>least(120,power(2,tentativas)::integer)),lease_ate=null,lease_token=null,
 enviado_em=case when p_sucesso then now() else null end,provedor_id=p_provedor,ultimo_erro=case when p_sucesso then null else left(p_detalhe,1000) end where id=p_id;
end $$;

create function public.criar_reposicao(p_insumo uuid,p_quantidade integer,p_providencia text,p_prazo date,p_responsavel uuid default null,p_alerta uuid default null) returns uuid
language plpgsql security definer set search_path='' as $$ declare v uuid; begin
 if not public.papel_autorizado(array['admin','estoquista','profissional']) then raise exception 'Acesso negado'; end if;
 if not exists(select 1 from public.insumos where id=p_insumo and ativo) then raise exception 'Insumo inativo'; end if;
 if p_alerta is not null and not exists(select 1 from public.notificacoes where id=p_alerta and insumo_id=p_insumo and not demonstracao) then raise exception 'Alerta não corresponde ao material operacional'; end if;
 insert into public.reposicoes(insumo_id,quantidade,providencia,prazo,responsavel,criado_por,alerta_id) values(p_insumo,p_quantidade,p_providencia,p_prazo,p_responsavel,auth.uid(),p_alerta) returning id into v;
 return v;
end $$;
create function public.atualizar_reposicao(p_id uuid,p_status text,p_observacao text) returns void language plpgsql security definer set search_path='' as $$ begin
 if not public.papel_autorizado(array['admin','estoquista']) then raise exception 'Acesso negado'; end if;
 if length(btrim(p_observacao))<3 then raise exception 'Informe a providência ou justificativa'; end if;
 update public.reposicoes set status=p_status,observacao=p_observacao,resolvido_em=case when p_status='resolvida' then now() else null end where id=p_id;
end $$;
create function public.administrar_perfil(p_id uuid,p_nome text,p_papel text,p_ativo boolean) returns void language plpgsql security definer set search_path='' as $$ begin
 if not public.papel_autorizado(array['admin']) then raise exception 'Acesso negado'; end if;
 perform pg_catalog.pg_advisory_xact_lock(730203);
 if exists(select 1 from public.profiles where id=p_id and papel='admin' and ativo) and (p_papel<>'admin' or not p_ativo)
 and (select count(*) from public.profiles where papel='admin' and ativo)<=1 then raise exception 'É necessário manter pelo menos um administrador ativo'; end if;
 update public.profiles set nome=btrim(p_nome),papel=p_papel,ativo=p_ativo where id=p_id;
 if not found then raise exception 'Perfil não encontrado'; end if;
end $$;

-- Explicit grants, including all internal security-definer functions.
revoke all on all functions in schema estoque_private from public,anon,authenticated;
do $$ declare f record; begin
 for f in select p.oid::regprocedure as signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and p.proname in ('avaliar_alertas','reconhecer_alerta','simular_alerta','resolver_demo','configurar_alertas','autorizar_destinatario','enfileirar_demo','criar_reposicao','atualizar_reposicao','administrar_perfil') loop
 execute 'revoke all on function '||f.signature||' from public,anon';
 execute 'grant execute on function '||f.signature||' to authenticated';
 end loop;
 for f in select p.oid::regprocedure as signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and p.proname in ('preparar_alertas_worker','reservar_emails','finalizar_email') loop
 execute 'revoke all on function '||f.signature||' from public,anon,authenticated';
 execute 'grant execute on function '||f.signature||' to service_role';
 end loop;
end $$;

create table public.notificacao_eventos (
 id bigint generated always as identity primary key, notificacao_id uuid not null references public.notificacoes(id),
 estado text not null, severidade text not null, descricao text not null, criado_em timestamptz not null default now(), usuario_id uuid references auth.users(id)
);
alter table public.notificacao_eventos enable row level security;
revoke all on public.notificacao_eventos from anon,authenticated;
grant select on public.notificacao_eventos to authenticated;
create policy events_read on public.notificacao_eventos for select to authenticated using(exists(select 1 from public.notificacoes n where n.id=notificacao_id));
create function estoque_private.alert_event() returns trigger language plpgsql security definer set search_path='' as $$ begin
 if TG_OP='INSERT' or old.estado is distinct from new.estado or old.geracao is distinct from new.geracao then
 insert into public.notificacao_eventos(notificacao_id,estado,severidade,descricao,usuario_id) values(new.id,new.estado,new.severidade,new.descricao,auth.uid());
 end if;
 return new;
end $$;
create trigger notification_events after insert or update on public.notificacoes for each row execute function estoque_private.alert_event();
revoke all on function estoque_private.alert_event() from public,anon,authenticated;
select estoque_private.evaluate_alerts();
-- Recheck authorization immediately before a provider request, not only when claiming a batch.
create function public.validar_reserva_email(p_id uuid,p_token uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare f public.email_fila%rowtype; allowed boolean; begin
 select * into f from public.email_fila where id=p_id and lease_token=p_token and estado='processando' and lease_ate>now() for update;
 if not found then return false; end if;
 allowed:=exists(select 1 from public.alerta_destinatarios d where d.email=f.destinatario and d.ativo and case when f.demonstracao then d.demonstracao else d.operacional end)
 and exists(select 1 from public.notificacoes n where n.id=f.alerta_id and n.estado<>'resolvido' and n.geracao=f.geracao)
 and (f.demonstracao or (select email_ativo from public.estoque_config where id));
 if not allowed then update public.email_fila set estado='cancelado',lease_ate=null,lease_token=null,ultimo_erro='Autorização revogada antes do envio' where id=p_id;end if;
 return allowed;
end $$;
revoke all on function public.validar_reserva_email(uuid,uuid) from public,anon,authenticated;
grant execute on function public.validar_reserva_email(uuid,uuid) to service_role;
