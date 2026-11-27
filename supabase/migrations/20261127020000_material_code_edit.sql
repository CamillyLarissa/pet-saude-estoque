-- Edit identification independently of stock and lot-control settings.
create function public.atualizar_codigo_insumo(p_id uuid,p_codigo text,p_anterior text)
returns void language plpgsql security definer set search_path='' as $$
declare material public.insumos%rowtype; novo_codigo text:=nullif(btrim(p_codigo),'');
begin
 if not public.papel_autorizado(array['admin','estoquista']) then raise exception 'Acesso negado'; end if;
 if novo_codigo is not null and length(novo_codigo)>120 then raise exception 'O código deve ter até 120 caracteres'; end if;
 -- Use the same lock ordering as inventory writes and their alert triggers.
 perform pg_catalog.pg_advisory_xact_lock(730201);
 select * into material from public.insumos where id=p_id for update;
 if not found then raise exception 'Material não encontrado'; end if;
 if material.codigo is not distinct from novo_codigo then return; end if;
 if material.codigo is distinct from p_anterior then raise exception 'O código foi atualizado. Confira os dados antes de editar novamente'; end if;
 update public.insumos set codigo=novo_codigo where id=p_id;
end $$;
revoke all on function public.atualizar_codigo_insumo(uuid,text,text) from public,anon;
grant execute on function public.atualizar_codigo_insumo(uuid,text,text) to authenticated;
