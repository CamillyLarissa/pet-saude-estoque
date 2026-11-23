create function public.materiais_com_entrada() returns uuid[]
language sql stable security invoker set search_path = '' as $$
  select coalesce(array_agg(distinct insumo_id), '{}'::uuid[])
  from public.movimentacoes
  where tipo in ('entrada', 'ajuste_positivo');
$$;

revoke all on function public.materiais_com_entrada() from public, anon;
grant execute on function public.materiais_com_entrada() to authenticated;
