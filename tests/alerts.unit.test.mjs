import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadPureTS } from './helpers/load-ts.mjs';
const { renderAlertEmail, sendMail } = loadPureTS('supabase/functions/_shared/email.ts');
const { csvCell, toCSV } = loadPureTS('src/features/reports/csv.ts');
test('demo email is explicit and escapes untrusted HTML', () => {
  const mail = renderAlertEmail({
    titulo: '<img src=x onerror=alert(1)>',
    descricao: 'A & B <script>bad</script>',
    demonstracao: true,
  });
  assert.match(mail.subject, /DEMONSTRAÇÃO/);
  assert.ok(!mail.html.includes('<script>'));
  assert.match(mail.html, /&lt;script&gt;/);
  assert.match(mail.text, /isolado/);
});
test('provider retries preserve the exact idempotency key and authorized recipient', async () => {
  const calls = [];
  const mock = async (url, options) => {
    calls.push({ url, options });
    return new Response(JSON.stringify({ id: 'provider-test-id' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  const job = {
    id: 'delivery-123',
    destinatario: 'authorized@example.invalid',
    lease_token: 'test-token',
    conteudo: { titulo: 'Teste', descricao: 'Simulação', demonstracao: true },
  };
  await sendMail(job, 'test-secret', 'PET <test@example.invalid>', mock);
  await sendMail(job, 'test-secret', 'PET <test@example.invalid>', mock);
  assert.equal(
    calls[0].options.headers['Idempotency-Key'],
    calls[1].options.headers['Idempotency-Key'],
  );
  assert.deepEqual(JSON.parse(calls[0].options.body).to, ['authorized@example.invalid']);
});
test('provider rejection is not reported as sent', async () => {
  await assert.rejects(
    sendMail(
      {
        id: 'x',
        destinatario: 'authorized@example.invalid',
        conteudo: { titulo: 'T', descricao: 'D', demonstracao: true },
      },
      'test-key',
      'test@example.invalid',
      async () => new Response(JSON.stringify({ message: 'rate limited' }), { status: 429 }),
    ),
    /429/,
  );
});
test('CSV neutralizes spreadsheet formulas, quotes cells and preserves numeric quantities', () => {
  assert.equal(csvCell('=WEBSERVICE("https://invalid")'), '"\'=WEBSERVICE(""https://invalid"")"');
  assert.equal(csvCell('  +malicious'), '"\'  +malicious"');
  assert.equal(csvCell(-4), '"-4"');
  assert.match(toCSV([['a;b', 'one\ntwo']]), /^\uFEFF"a;b";"one\ntwo"/);
});

test('Excel export creates a readable workbook and keeps text as text',async()=>{
 const {createExcelBuffer}=loadPureTS('src/features/reports/excel.ts');
 const imported=await import('exceljs');const {Workbook}=imported.default||imported;
 const data=await createExcelBuffer(
   [['Material','Quantidade'],['=2+2',8]],
   [['Material','Sala de curativo','Total de saídas'],['Gaze',8,8]],
 );
 const book=new Workbook();await book.xlsx.load(data);
 const sheet=book.getWorksheet('Movimentações');assert.equal(sheet.rowCount,2);assert.equal(sheet.getCell('A2').value,'=2+2');assert.equal(sheet.getCell('B2').value,8);assert.equal(sheet.views[0].state,'frozen');
 const consumption = book.getWorksheet('Consumo por setor');
 assert.equal(consumption.getCell('B1').value, 'Sala de curativo');
 assert.equal(consumption.getCell('C2').value, 8);
});
