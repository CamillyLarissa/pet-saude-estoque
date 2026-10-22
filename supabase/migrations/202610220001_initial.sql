-- PET Estoque: prototype schema using fictitious inventory only.
create table public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 nome text not null default '',
 papel text not null default 'profissional' check (papel in ('admin','estoquista','profissional')),
 ativo boolean not null default false,
 criado_em timestamptz not null default now()
);
create table public.insumos (
 id uuid primary key default gen_random_uuid(),
 nome text not null check (char_length(btrim(nome)) between 2 and 180),
 categoria text not null check (char_length(btrim(categoria)) between 2 and 100),
 unidade text not null check (char_length(btrim(unidade)) between 1 and 40),
 estoque_minimo integer not null default 0 check (estoque_minimo >= 0),
 saldo integer not null default 0 check (saldo >= 0),
 ativo boolean not null default true,
 criado_em timestamptz not null default now()
);
create table public.movimentacoes (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null unique,
 payload_hash text not null,
 insumo_id uuid not null references public.insumos(id),
 usuario_id uuid not null references auth.users(id),
 tipo text not null check (tipo in ('entrada','saida')),
 quantidade integer not null check (quantidade > 0),
 setor text not null default '',
 observacao text not null default '',
 criado_em timestamptz not null default now()
);
create index movimentacoes_insumo_idx on public.movimentacoes(insumo_id,criado_em desc);
create table public.lotes (
 id uuid primary key default gen_random_uuid(),
 insumo_id uuid not null references public.insumos(id),
 numero text not null,
 validade date,
 saldo integer not null default 0 check (saldo >= 0),
 bloqueado boolean not null default false,
 unique(insumo_id,numero)
);
-- Create an inactive profile on registration. Never trust user_metadata for roles.
create function public.criar_perfil() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.profiles(id,nome) values(new.id,coalesce(new.email,''));
 return new;
end $$;
create trigger novo_usuario after insert on auth.users for each row execute function public.criar_perfil();
revoke all on function public.criar_perfil() from public,anon,authenticated;
-- Limit helper to rows in profiles; creator has controlled bypass for lookup.
create function public.papel_autorizado(p_papeis text[]) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.profiles p where p.id = (select auth.uid()) and p.ativo and p.papel=any(p_papeis));
$$;
revoke all on function public.papel_autorizado(text[]) from public, anon;
grant execute on function public.papel_autorizado(text[]) to authenticated;
alter table public.profiles enable row level security;
alter table public.insumos enable row level security;
alter table public.movimentacoes enable row level security;
alter table public.lotes enable row level security;
create policy profiles_read on public.profiles for select to authenticated using (id=(select auth.uid()) or public.papel_autorizado(array['admin']));
create policy insumos_read on public.insumos for select to authenticated using (public.papel_autorizado(array['admin','estoquista','profissional']));
create policy insumos_insert on public.insumos for insert to authenticated with check (public.papel_autorizado(array['admin','estoquista']) and saldo=0);
create policy insumos_update on public.insumos for update to authenticated using (public.papel_autorizado(array['admin','estoquista'])) with check (public.papel_autorizado(array['admin','estoquista']));
create policy movimentacoes_read on public.movimentacoes for select to authenticated using (public.papel_autorizado(array['admin','estoquista','profissional']));
create policy lotes_read on public.lotes for select to authenticated using (public.papel_autorizado(array['admin','estoquista','profissional']));
-- No direct access to protected balances or append-only ledger for browser accounts.
revoke all on public.profiles, public.insumos, public.movimentacoes, public.lotes from anon,authenticated;
grant select on public.profiles, public.insumos, public.movimentacoes, public.lotes to authenticated;
grant insert(nome,categoria,unidade,estoque_minimo) on public.insumos to authenticated;
grant update(nome,categoria,unidade,estoque_minimo,ativo) on public.insumos to authenticated;
-- Single atomic RPC: idempotency and conditional balance update.
create function public.registrar_movimentacao(
 p_request_id uuid,p_insumo_id uuid,p_tipo text,p_quantidade integer,
 p_setor text default '',p_observacao text default ''
) returns uuid language plpgsql security definer set search_path='' as $$
declare
 v_user uuid := auth.uid();
 v_hash text;
 v_anterior public.movimentacoes%rowtype;
 v_id uuid;
begin
 if v_user is null or not public.papel_autorizado(array['admin','estoquista','profissional']) then
  raise exception 'Usuário não autorizado';
 end if;
 if p_request_id is null or p_insumo_id is null or p_tipo is null or p_tipo not in ('entrada','saida') or p_quantidade is null or p_quantidade <= 0 then
  raise exception 'Dados inválidos';
 end if;
 if char_length(coalesce(p_setor,''))>120 or char_length(coalesce(p_observacao,''))>1000 then
  raise exception 'Texto excede tamanho permitido';
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_request_id::text,0));
 v_hash := pg_catalog.md5(pg_catalog.jsonb_build_array(v_user,p_insumo_id,p_tipo,p_quantidade,coalesce(p_setor,''),coalesce(p_observacao,''))::text);
 select * into v_anterior from public.movimentacoes where request_id=p_request_id;
 if found then
  if v_anterior.payload_hash<>v_hash then raise exception 'Chave de idempotência utilizada com parâmetros diferentes'; end if;
  return v_anterior.id;
 end if;
 if p_tipo='saida' then
  update public.insumos set saldo=saldo-p_quantidade where id=p_insumo_id and ativo and saldo>=p_quantidade;
 else
  update public.insumos set saldo=saldo+p_quantidade where id=p_insumo_id and ativo;
 end if;
 if not found then raise exception 'Saldo insuficiente ou insumo indisponível'; end if;
 insert into public.movimentacoes(request_id,payload_hash,insumo_id,usuario_id,tipo,quantidade,setor,observacao)
 values (p_request_id,v_hash,p_insumo_id,v_user,p_tipo,p_quantidade,coalesce(p_setor,''),coalesce(p_observacao,'')) returning id into v_id;
 return v_id;
end $$;
revoke all on function public.registrar_movimentacao(uuid,uuid,text,integer,text,text) from public,anon;
grant execute on function public.registrar_movimentacao(uuid,uuid,text,integer,text,text) to authenticated;
