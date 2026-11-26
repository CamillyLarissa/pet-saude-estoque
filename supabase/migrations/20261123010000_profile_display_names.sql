-- Keep display names separate from the email used for authentication.
create or replace function public.criar_perfil() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  nome_informado text := btrim(coalesce(
    new.raw_user_meta_data->>'nome',
    new.raw_user_meta_data->>'full_name',
    new.raw_user_meta_data->>'name',
    ''
  ));
begin
  if length(nome_informado) not between 2 and 100 or strpos(nome_informado, '@') > 0 then
    nome_informado := '';
  end if;
  insert into public.profiles(id, nome) values (new.id, nome_informado);
  return new;
end;
$$;
revoke all on function public.criar_perfil() from public, anon, authenticated;

update public.profiles p
set nome = case
  when length(u.nome) between 2 and 100 and strpos(u.nome, '@') = 0
  then u.nome
  else ''
end
from (
  select id, btrim(coalesce(
    raw_user_meta_data->>'nome',
    raw_user_meta_data->>'full_name',
    raw_user_meta_data->>'name',
    ''
  )) as nome
  from auth.users
) u
where u.id = p.id and strpos(p.nome, '@') > 0;

alter table public.profiles
  add constraint profiles_display_name_not_email check (strpos(nome, '@') = 0);
