-- Hosted Supabase only. Local embedded PostgreSQL tests deliberately skip this file.
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;
create function estoque_private.dispatch_tick() returns void language plpgsql security definer set search_path='' as $$
declare base text; secret text; begin
 select decrypted_secret into base from vault.decrypted_secrets where name='pet_estoque_project_url' limit 1;
 select decrypted_secret into secret from vault.decrypted_secrets where name='pet_estoque_cron_secret' limit 1;
 if base is null or secret is null then return; end if;
 perform net.http_post(url:=base||'/functions/v1/alert-dispatch',headers:=jsonb_build_object('Content-Type','application/json','x-alert-cron-secret',secret),body:='{}'::jsonb,timeout_milliseconds:=120000);
end $$;
revoke all on function estoque_private.dispatch_tick() from public,anon,authenticated;
select cron.schedule('pet-estoque-evaluate','*/5 * * * *',$$select estoque_private.evaluate_alerts();$$);
select cron.schedule('pet-estoque-email','* * * * *',$$select estoque_private.dispatch_tick();$$);
