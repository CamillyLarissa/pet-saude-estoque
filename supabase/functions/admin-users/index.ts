import { createClient } from 'npm:@supabase/supabase-js@2.57.0';
Deno.serve(async (req: Request) => {
  const origin = req.headers.get('origin') || '';
  const allowed = (Deno.env.get('ALLOWED_ORIGINS') || 'https://camillylarissa.github.io').split(
    ',',
  );
  const ok = allowed.includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin);
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': ok ? origin : allowed[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    Vary: 'Origin',
  };
  const reply = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers });
  if (origin && !ok) return reply({ error: 'Origem não autorizada' }, 403);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (req.method !== 'POST') return reply({ error: 'Use POST' }, 405);
  try {
    const client = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
      { auth: { persistSession: false } },
    );
    const { data, error } = await client.auth.getUser(
      (req.headers.get('Authorization') || '').replace(/^Bearer /, ''),
    );
    if (error || !data.user) return reply({ error: 'Sessão inválida' }, 401);
    const { data: profile } = await client
      .from('profiles')
      .select('papel,ativo')
      .eq('id', data.user.id)
      .single();
    if (!profile?.ativo || profile.papel !== 'admin')
      return reply({ error: 'Apenas administrador' }, 403);
    const body = await req.json();
    if (
      typeof body.email !== 'string' ||
      body.email.length > 254 ||
      !/^\S+@\S+\.\S+$/.test(body.email)
    )
      return reply({ error: 'E-mail inválido' }, 400);
    const redirect = Deno.env.get('APP_URL');
    if (!redirect)
      return reply({ error: 'Configure APP_URL e SMTP antes de convidar usuários' }, 503);
    const invited = await client.auth.admin.inviteUserByEmail(body.email.trim().toLowerCase(), {
      redirectTo: redirect,
    });
    if (invited.error)
      return reply(
        { error: 'Não foi possível convidar. Confira os limites e a configuração do Auth.' },
        400,
      );
    return reply({ invited: true });
  } catch {
    return reply({ error: 'Falha ao convidar profissional' }, 500);
  }
});
