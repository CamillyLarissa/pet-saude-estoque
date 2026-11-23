-- Supabase default privileges can grant anon access separately from PUBLIC.
revoke all on function public.alterar_meu_nome(text) from public, anon;
grant execute on function public.alterar_meu_nome(text) to authenticated;
