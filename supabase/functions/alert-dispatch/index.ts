import { createClient } from 'npm:@supabase/supabase-js@2.57.0';
import { sendMail } from '../_shared/email.ts';
import type { MailJob } from '../_shared/email.ts';

Deno.serve(async (req: Request) => {
  const origin = req.headers.get('origin');
  const allowed = (Deno.env.get('ALLOWED_ORIGINS') || 'https://camillylarissa.github.io').split(
    ',',
  );
  const allowedOrigin =
    origin && (allowed.includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin));
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': allowedOrigin ? origin! : allowed[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    Vary: 'Origin',
  };
  const reply = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers });
  if (origin && !allowedOrigin) return reply({ error: 'Origem não autorizada' }, 403);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (req.method !== 'POST') return reply({ error: 'Use POST' }, 405);
  try {
    const client = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
      { auth: { persistSession: false } },
    );
    const cronSecret = Deno.env.get('ALERT_CRON_SECRET');
    const cron = Boolean(cronSecret && req.headers.get('x-alert-cron-secret') === cronSecret);
    if (!cron) {
      const token = (req.headers.get('Authorization') || '').replace(/^Bearer /, '');
      const { data, error } = await client.auth.getUser(token);
      if (error || !data.user) return reply({ error: 'Sessão inválida' }, 401);
      const { data: profile } = await client
        .from('profiles')
        .select('papel,ativo')
        .eq('id', data.user.id)
        .single();
      if (!profile?.ativo || profile.papel !== 'admin')
        return reply({ error: 'Apenas administrador' }, 403);
    }
    const body = (await req.json().catch(() => ({}))) as { action?: string };
    const missing = ['RESEND_API_KEY', 'ALERT_FROM'].filter((key) => !Deno.env.get(key));
    if (body.action === 'health')
      return reply({
        configured: missing.length === 0,
        missing,
        scheduled_secret_configured: Boolean(cronSecret),
      });
    if (missing.length) return reply({ error: 'Envio não configurado', missing }, 503);
    const evaluated = await client.rpc('preparar_alertas_worker');
    if (evaluated.error) throw evaluated.error;
    const { data, error } = await client.rpc('reservar_emails', { p_limite: 5 });
    if (error) throw error;
    const results: { id: string; state: string }[] = [];
    for (const job of (data || []) as MailJob[]) {
      const permission = await client.rpc('validar_reserva_email',{p_id:job.id,p_token:job.lease_token});
      if(permission.error) throw permission.error;
      if(!permission.data){results.push({id:job.id,state:'cancelado'});continue;}
      let providerId: string | null = null;
      let detail = 'Aceito pelo provedor (a entrega à caixa postal não está confirmada).';
      try {
        providerId = await sendMail(
          job,
          Deno.env.get('RESEND_API_KEY')!,
          Deno.env.get('ALERT_FROM')!,
        );
      } catch (error) {
        detail = error instanceof Error ? error.message : 'Falha ao enviar';
      }
      const finished = await client.rpc('finalizar_email', {
        p_id: job.id,
        p_token: job.lease_token,
        p_sucesso: Boolean(providerId),
        p_detalhe: detail,
        p_provedor: providerId,
      });
      // If recording fails, keep the lease: retries reuse the same provider idempotency key.
      if (finished.error) throw finished.error;
      results.push({ id: job.id, state: providerId ? 'enviado' : 'pendente_ou_falhou' });
      await new Promise((resolve) => setTimeout(resolve, 600));
    }
    return reply({ processed: results.length, results });
  } catch (error) {
    console.error('alert-dispatch failed', error instanceof Error ? error.message : 'unknown');
    return reply(
      { error: 'Falha no processamento. Consulte as tentativas e os logs da função.' },
      500,
    );
  }
});
