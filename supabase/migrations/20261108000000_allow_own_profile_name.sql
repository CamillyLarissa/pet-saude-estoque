create function public.alterar_meu_nome(p_nome text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  nome_limpo text := btrim(p_nome);
begin
  if nome_limpo is null or length(nome_limpo) not between 2 and 100
     or strpos(nome_limpo, '@') > 0 then
    raise exception 'Informe um nome válido de 2 a 100 caracteres.';
  end if;

  update public.profiles
  set nome = nome_limpo
  where id = (select auth.uid()) and ativo;

  if not found then
    raise exception 'Perfil ativo não encontrado.';
  end if;

  return nome_limpo;
end;
$$;

revoke all on function public.alterar_meu_nome(text) from public;
grant execute on function public.alterar_meu_nome(text) to authenticated;
