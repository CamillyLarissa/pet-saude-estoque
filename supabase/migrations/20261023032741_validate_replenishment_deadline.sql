-- Validate new requests only; existing overdue requests keep their original deadlines.
create or replace function public.criar_reposicao(p_insumo uuid,p_quantidade integer,p_providencia text,p_prazo date,p_responsavel uuid default null,p_alerta uuid default null) returns uuid
language plpgsql security definer set search_path='' as $$ declare v uuid; begin
 if not public.papel_autorizado(array['admin','estoquista','profissional']) then raise exception 'Acesso negado'; end if;
 if p_prazo is null or p_prazo < (now() at time zone 'America/Fortaleza')::date then
  raise exception 'O prazo da reposição deve ser hoje ou uma data futura.' using errcode='22023';
 end if;
 if not exists(select 1 from public.insumos where id=p_insumo and ativo) then raise exception 'Insumo inativo'; end if;
 if p_alerta is not null and not exists(select 1 from public.notificacoes where id=p_alerta and insumo_id=p_insumo and not demonstracao) then raise exception 'Alerta não corresponde ao material operacional'; end if;
 insert into public.reposicoes(insumo_id,quantidade,providencia,prazo,responsavel,criado_por,alerta_id) values(p_insumo,p_quantidade,p_providencia,p_prazo,p_responsavel,auth.uid(),p_alerta) returning id into v;
 return v;
end $$;
