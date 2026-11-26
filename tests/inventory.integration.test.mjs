import assert from 'node:assert/strict';
import { before, after, beforeEach, test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';

let db;
const admin = '00000000-0000-4000-8000-000000000001';
const professional = '00000000-0000-4000-8000-000000000002';
before(async () => {
  db = new PGlite();
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
 create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema public,auth to anon,authenticated,service_role;grant execute on function auth.uid() to public;
 alter default privileges in schema public grant execute on functions to anon;`);
  for (const file of readdirSync('supabase/migrations')
    .filter((f) => f.endsWith('.sql') && !f.includes('scheduled'))
    .sort())
    await db.exec(readFileSync('supabase/migrations/' + file, 'utf8'));
  await db.query('insert into auth.users(id,email) values($1,$2),($3,$4)', [
    admin,
    'admin@example.invalid',
    professional,
    'professional@example.invalid',
  ]);
  await db.query(
    "update public.profiles set ativo=true,papel=case when id=$1 then 'admin' else 'profissional' end",
    [admin],
  );
});
beforeEach(async () => {
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [admin]);
});
after(async () => {
  await db?.close();
});
async function item(control = false) {
  return (
    await db.query(
      "insert into public.insumos(nome,categoria,unidade,estoque_minimo,controla_lote) values('Material de teste isolado','Teste','unidades',5,$1) returning id",
      [control],
    )
  ).rows[0].id;
}
async function op(id, type, qty, extra = {}) {
  const args = {
    request: randomUUID(),
    sector: type === 'saida' ? 'Setor de teste' : '',
    reason: '',
    number: null,
    expiry: null,
    lot: null,
    ...extra,
  };
  return (
    await db.query('select public.registrar_operacao($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) id', [
      args.request,
      id,
      type,
      qty,
      args.sector,
      '',
      args.reason,
      null,
      args.number,
      args.expiry,
      args.lot,
    ])
  ).rows[0].id;
}
async function saldo(id) {
  return (await db.query('select saldo from public.insumos where id=$1', [id])).rows[0].saldo;
}
async function sqlDate(days) {
  return (
    await db.query("select ((now() at time zone 'America/Fortaleza')::date+$1::integer)::text d", [
      days,
    ])
  ).rows[0].d;
}

test('all core migrations execute in PostgreSQL and direct balances remain protected', async () => {
  const id = await item();
  await db.exec('set role authenticated');
  await assert.rejects(
    db.query('update public.insumos set saldo=100 where id=$1', [id]),
    /permission denied/,
  );
  await db.exec('reset role');
  assert.equal(await saldo(id), 0);
});

test('profile name RPC rejects anonymous callers despite Supabase default grants', async () => {
  await db.exec('set role anon');
  await assert.rejects(db.query("select public.alterar_meu_nome('Outro nome')"), /permission denied/);
  await db.exec('reset role');
  await db.exec('set role authenticated');
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [professional]);
  const result = await db.query("select public.alterar_meu_nome('Nome profissional') as nome");
  assert.equal(result.rows[0].nome, 'Nome profissional');
  await db.exec('reset role');
  assert.equal((await db.query('select nome from public.profiles where id=$1', [admin])).rows[0].nome, '');
});

test('new profiles use a supplied name and never copy their authentication email', async () => {
  for (const [metadata, expected] of [
    [{ full_name: '  Maria Oliveira  ' }, 'Maria Oliveira'],
    [{ nome: 'João Silva' }, 'João Silva'],
    [{ name: 'Ana Souza' }, 'Ana Souza'],
    [{ nome: 'conta@example.invalid' }, ''],
    [{ nome: 'A' }, ''],
    [{}, ''],
  ]) {
    const id = randomUUID();
    await db.query('insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)', [
      id, 'cadastro@example.invalid', JSON.stringify(metadata),
    ]);
    const result = await db.query('select nome,ativo,papel from public.profiles where id=$1', [id]);
    assert.deepEqual(result.rows[0], { nome: expected, ativo: false, papel: 'profissional' });
    await assert.rejects(
      db.query('update public.profiles set nome=$1 where id=$2', ['exposto@example.invalid', id]),
      /profiles_display_name_not_email/,
    );
  }
});
test('idempotency replays exactly once and rejects changed payload', async () => {
  const id = await item(),
    request = randomUUID();
  const a = await op(id, 'entrada', 10, { request });
  const b = await op(id, 'entrada', 10, { request });
  assert.equal(a, b);
  assert.equal(await saldo(id), 10);
  await assert.rejects(op(id, 'entrada', 11, { request }), /idempotência/);
  assert.equal(await saldo(id), 10);
});
test('competing exits cannot make the balance negative', async () => {
  const id = await item();
  await op(id, 'entrada', 5);
  const results = await Promise.allSettled([op(id, 'saida', 4), op(id, 'saida', 4)]);
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal(await saldo(id), 1);
});
test('exit requires sector and adjustment requires justification and privileged role', async () => {
  const id = await item();
  await op(id, 'entrada', 10);
  await assert.rejects(op(id, 'saida', 1, { sector: '' }), /Setor obrigatório/);
  await assert.rejects(op(id, 'ajuste_negativo', 1), /motivo/);
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [professional]);
  await assert.rejects(
    op(id, 'ajuste_positivo', 2, { reason: 'Contagem física' }),
    /Ajustes exigem/,
  );
  assert.equal(await saldo(id), 10);
});
test('FEFO allocates lots atomically and expired lots do not leave for consumption', async () => {
  const id = await item(true);
  await op(id, 'entrada', 3, { number: 'B', expiry: await sqlDate(15) });
  await op(id, 'entrada', 4, { number: 'A', expiry: await sqlDate(7) });
  await op(id, 'entrada', 2, { number: 'VENCIDO', expiry: await sqlDate(-1) });
  const movement = await op(id, 'saida', 5);
  const lots = (
    await db.query(
      'select l.numero,ml.quantidade from public.movimentacao_lotes ml join public.lotes l on l.id=ml.lote_id where movimentacao_id=$1 order by l.numero',
      [movement],
    )
  ).rows;
  assert.deepEqual(lots, [
    { numero: 'A', quantidade: 4 },
    { numero: 'B', quantidade: 1 },
  ]);
  await assert.rejects(op(id, 'saida', 3), /lotes válidos insuficiente/);
  assert.equal(await saldo(id), 4);
  assert.equal(
    Number(
      (await db.query('select sum(saldo) total from public.lotes where insumo_id=$1', [id])).rows[0]
        .total,
    ),
    4,
  );
});
test('movement and audit history cannot be edited or deleted', async () => {
  const id = await item(),
    movement = await op(id, 'entrada', 1);
  await assert.rejects(
    db.query('delete from public.movimentacoes where id=$1', [movement]),
    /Histórico imutável/,
  );
  await assert.rejects(
    db.exec("update public.auditoria set acao='alterado'"),
    /Histórico imutável/,
  );
});
test('operational alerts deduplicate, resolve automatically and reopen in a new generation', async () => {
  const id = await item();
  await op(id, 'entrada', 10);
  await op(id, 'saida', 8);
  let alerts = (await db.query('select * from public.notificacoes where insumo_id=$1', [id])).rows;
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].estado, 'aberto');
  const generation = alerts[0].geracao;
  await db.exec('select public.avaliar_alertas();select public.avaliar_alertas()');
  assert.equal(
    (await db.query('select geracao from public.notificacoes where insumo_id=$1', [id])).rows[0]
      .geracao,
    generation,
  );
  await op(id, 'entrada', 10);
  assert.equal(
    (await db.query('select estado from public.notificacoes where insumo_id=$1', [id])).rows[0]
      .estado,
    'resolvido',
  );
  await op(id, 'saida', 12);
  assert.equal(
    (await db.query('select tipo from public.notificacoes where insumo_id=$1', [id])).rows[0].tipo,
    'zerado',
  );
});
test('demo does not change operational stock and requires authorized test recipient', async () => {
  const id = await item();
  const before = await saldo(id);
  const demo = (await db.query("select public.simular_alerta('Material DEMO','validade') id"))
    .rows[0].id;
  assert.equal(await saldo(id), before);
  await assert.rejects(
    db.query("select public.enfileirar_demo($1,'nobody@example.invalid')", [demo]),
    /não autorizado/,
  );
  await db.exec(
    "select public.autorizar_destinatario('authorized@example.invalid',true,false,true)",
  );
  const first = (
    await db.query("select public.enfileirar_demo($1,'authorized@example.invalid') id", [demo])
  ).rows[0].id;
  const repeated = (
    await db.query("select public.enfileirar_demo($1,'authorized@example.invalid') id", [demo])
  ).rows[0].id;
  assert.equal(first, repeated);
  await db.exec('set role service_role');
  const claimed = (await db.query('select * from public.reservar_emails(5)')).rows;
  assert.ok(claimed.some((j) => j.id === first));
  const job = claimed.find((j) => j.id === first);
  await db.query("select public.finalizar_email($1,$2,false,'Falha de rede',null)", [
    job.id,
    job.lease_token,
  ]);
  await db.exec('reset role');
  assert.equal(
    (await db.query('select tentativas from public.email_fila where id=$1', [first])).rows[0]
      .tentativas,
    1,
  );
  assert.equal(
    (
      await db.query('select count(*)::int total from public.email_tentativas where fila_id=$1', [
        first,
      ])
    ).rows[0].total,
    1,
  );
});
test('professional cannot generate demos, authorize recipients or call the delivery worker', async () => {
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [professional]);
  await db.exec('set role authenticated');
  await assert.rejects(
    db.exec("select public.simular_alerta('Demo proibida','baixo')"),
    /administrador/,
  );
  await assert.rejects(
    db.exec("select public.autorizar_destinatario('blocked@example.invalid',true,true,true)"),
    /negado/,
  );
  await assert.rejects(db.exec('select * from public.reservar_emails(1)'), /permission denied/);
});
test('the last active administrator cannot be disabled', async () => {
  await assert.rejects(
    db.query("select public.administrar_perfil($1,'Admin','profissional',false)", [admin]),
    /administrador ativo/,
  );
});

test('expiry milestones 30, 15 and 7 days and expired lots produce new alert episodes',async()=>{
 const id=await item(true);await op(id,'entrada',10,{number:'MILESTONE',expiry:await sqlDate(20)});
 const lot=(await db.query('select id from public.lotes where insumo_id=$1',[id])).rows[0].id;
 const read=async()=> (await db.query('select tipo,geracao from public.notificacoes where lote_id=$1',[lot])).rows[0];
 const first=await read();assert.equal(first.tipo,'validade_30');
 await db.query('update public.lotes set validade=$1 where id=$2',[await sqlDate(14),lot]);assert.equal((await read()).tipo,'validade_15');
 await db.query('update public.lotes set validade=$1 where id=$2',[await sqlDate(5),lot]);assert.equal((await read()).tipo,'validade_7');
 await db.query('update public.lotes set validade=$1 where id=$2',[await sqlDate(-1),lot]);const last=await read();assert.equal(last.tipo,'vencido');assert.equal(last.geracao,first.geracao+3);
});
test('operational email is opt-in and excludes nonvalidated legacy balances',async()=>{
 const id=await item();await db.exec("select public.autorizar_destinatario('operational@example.invalid',false,true,true)");
 await db.exec('select public.avaliar_alertas()');assert.equal((await db.query('select count(*)::int n from public.email_fila where alerta_id in(select id from public.notificacoes where insumo_id=$1)',[id])).rows[0].n,0);
 await db.exec('select public.configurar_alertas(array[30,15,7],true,60,7,30)');
 assert.equal((await db.query('select count(*)::int n from public.email_fila where alerta_id in(select id from public.notificacoes where insumo_id=$1)',[id])).rows[0].n,0);
 await db.query("select public.validar_contagem($1,'Teste de conferência física')",[id]);await db.exec('select public.avaliar_alertas()');
 assert.equal((await db.query('select count(*)::int n from public.email_fila where alerta_id in(select id from public.notificacoes where insumo_id=$1)',[id])).rows[0].n,1);
 await db.exec('select public.avaliar_alertas()');
 assert.equal((await db.query('select count(*)::int n from public.email_fila where alerta_id in(select id from public.notificacoes where insumo_id=$1)',[id])).rows[0].n,1);
 await db.exec('select public.configurar_alertas(array[30,15,7],false,60,7,30)');
});
test('revoked recipient cancels pending test deliveries',async()=>{
 await db.exec("select public.autorizar_destinatario('revoke@example.invalid',true,false,true)");
 const n=(await db.exec("select public.simular_alerta('Demo revogação','zerado') id"))[0].rows[0].id;
 const f=(await db.query("select public.enfileirar_demo($1,'revoke@example.invalid') id",[n])).rows[0].id;
 await db.exec("select public.autorizar_destinatario('revoke@example.invalid',true,false,false);set role service_role;select * from public.reservar_emails(5);reset role");
 assert.equal((await db.query('select estado from public.email_fila where id=$1',[f])).rows[0].estado,'cancelado');
});
test('stock control cannot be enabled with invented lot balances',async()=>{
 const id=await item();await op(id,'entrada',4);
 await assert.rejects(db.query("select public.configurar_insumo($1,'TEST-CODE',true)",[id]),/Concilie/);
 assert.equal((await db.query('select count(*)::int n from public.lotes where insumo_id=$1',[id])).rows[0].n,0);
});
test('unknown minimum is supported and invalid expiry parameters are rejected',async()=>{
 const id=await item();await db.query('update public.insumos set estoque_minimo=null where id=$1',[id]);await op(id,'entrada',1);
 assert.equal((await db.query('select estado from public.notificacoes where insumo_id=$1',[id])).rows[0].estado,'resolvido');
 await assert.rejects(db.exec('select public.configurar_alertas(array[30,null]::integer[],false,60,7,30)'),/check constraint/);
});

test('backward-compatible RPC keeps request idempotency for existing callers',async()=>{
 const id=await item(),request=randomUUID();
 const call=()=>db.query("select public.registrar_movimentacao($1,$2,'entrada',3,'','') id",[request,id]);
 const first=(await call()).rows[0].id;assert.equal((await call()).rows[0].id,first);assert.equal(await saldo(id),3);
});

test('linked receipts add stock once and close the request only when fully received', async () => {
  const id = await item(true);
  const alert = (await db.query('select id from public.notificacoes where insumo_id=$1', [id])).rows[0].id;
  const req = (await db.query(
    "select public.criar_reposicao($1,5,'Pedir ao almoxarifado',$2,$3,$4) id",
    [id, await sqlDate(0), admin, alert],
  )).rows[0].id;
  const state = async () => (await db.query(
    'select status, quantidade_recebida from public.reposicoes where id=$1', [req],
  )).rows[0];
  const expiry = await sqlDate(30);
  const receive = (requestId, qty) => db.query(
    "select public.receber_reposicao($1,$2,$3,'','','',null,'TESTE-REPOSICAO',$4) id",
    [req, requestId, qty, expiry],
  );
  const requestId = randomUUID();
  await assert.rejects(receive(requestId, 2), /solicitada/);
  await db.query("select public.atualizar_reposicao($1,'em_andamento','Pedido enviado')", [req]);
  await assert.rejects(db.query("select public.atualizar_reposicao($1,'resolvida','Encerrar pedido')", [req]), /recebimento/);
  const first = await receive(requestId, 2);
  assert.deepEqual((await receive(requestId, 2)).rows, first.rows);
  assert.equal(await saldo(id), 2);
  assert.deepEqual(await state(), { status: 'em_andamento', quantidade_recebida: 2 });
  await assert.rejects(receive(randomUUID(), 4), /saldo a receber/);
  await receive(randomUUID(), 3);
  assert.equal(await saldo(id), 5);
  assert.deepEqual(await state(), { status: 'resolvida', quantidade_recebida: 5 });
  assert.equal((await db.query('select estado from public.notificacoes where reposicao_id=$1', [req])).rows[0].estado, 'resolvido');
});
test('a claimed delivery rechecks revocation immediately before sending',async()=>{
 await db.exec("select public.autorizar_destinatario('late-revoke@example.invalid',true,false,true)");
 const alert=(await db.exec("select public.simular_alerta('Demo de revogação tardia','baixo') id"))[0].rows[0].id;
 const id=(await db.query("select public.enfileirar_demo($1,'late-revoke@example.invalid') id",[alert])).rows[0].id;
 await db.exec('set role service_role');const job=(await db.exec('select * from public.reservar_emails(10)'))[0].rows.find(r=>r.id===id);await db.exec('reset role');assert.ok(job);
 await db.exec("select public.autorizar_destinatario('late-revoke@example.invalid',true,false,false);set role service_role");
 const allowed=(await db.query('select public.validar_reserva_email($1,$2) allowed',[id,job.lease_token])).rows[0].allowed;assert.equal(allowed,false);
 await db.exec('reset role');assert.equal((await db.query('select estado from public.email_fila where id=$1',[id])).rows[0].estado,'cancelado');
});


test('new replenishments reject past deadlines and accept today or later', async () => {
 const id = await item();
 const create = (date) => db.query("select public.criar_reposicao($1,2,'Solicitar material ao estoque',$2,null,null) id", [id,date]);
 await assert.rejects(create(await sqlDate(-1)), /hoje ou uma data futura/);
 await assert.rejects(create(null), /hoje ou uma data futura/);
 assert.ok((await create(await sqlDate(0))).rows[0].id);
 assert.ok((await create(await sqlDate(1))).rows[0].id);
});

test('verified lots reconcile an existing balance without creating stock or a movement', async () => {
  const id = await item();
  await op(id, 'entrada', 10);
  const expiry = await sqlDate(30);
  const payload = [
    { numero: 'A', validade: expiry, quantidade: 6 },
    { numero: 'B', validade: expiry, quantidade: 4 },
  ];
  const reconcile = (lots) =>
    db.query('select public.conciliar_lotes($1,$2::jsonb)', [id, JSON.stringify(lots)]);

  await db.exec('set role authenticated');
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [professional]);
  await assert.rejects(reconcile(payload), /Acesso negado/);
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [admin]);
  await assert.rejects(reconcile(payload.slice(0, 1)), /soma dos lotes/);
  await reconcile(payload);
  await assert.rejects(reconcile(payload), /sem controle por lote/);
  await db.exec('reset role');

  const result = await db.query(
    'select saldo, controla_lote from public.insumos where id=$1',
    [id],
  );
  assert.deepEqual(result.rows[0], { saldo: 10, controla_lote: true });
  const lots = await db.query(
    'select numero, saldo from public.lotes where insumo_id=$1 order by numero',
    [id],
  );
  assert.deepEqual(lots.rows, [{ numero: 'A', saldo: 6 }, { numero: 'B', saldo: 4 }]);
  const movements = await db.query(
    'select count(*)::int as total from public.movimentacoes where insumo_id=$1',
    [id],
  );
  assert.equal(movements.rows[0].total, 1);
});
