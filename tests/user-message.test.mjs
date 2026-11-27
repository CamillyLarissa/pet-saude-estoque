import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

const source = readFileSync('src/lib/userMessage.ts', 'utf8');
const output = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText;
const compiled = {};
new Function('exports', output)(compiled);
const { userMessage } = compiled;

test('technical and unknown failures never expose database internals', () => {
  for (const error of [
    { message: 'relation private_table does not exist', code: '42P01' },
    new Error('PostgREST unexpected failure'),
    null,
    undefined,
    { details: 'sensitive internal information' },
  ]) {
    const message = userMessage(error);
    assert.match(message, /administrador da UBS/);
    assert.doesNotMatch(message, /private_table|PostgREST|sensitive|undefined|null/);
  }
});

test('connection and timeout messages avoid instructing users to blindly repeat a write', () => {
  for (const error of [new TypeError('Failed to fetch'), new Error('A consulta demorou demais.')]) {
    assert.match(userMessage(error), /histórico/);
    assert.match(userMessage(error), /se ele foi salvo/);
  }
});

test('stock, lot and permission errors give the relevant next action', () => {
  assert.match(userMessage({ message: 'Saldo insuficiente' }), /unidade e o lote/);
  assert.match(
    userMessage({ message: 'A soma dos lotes precisa corresponder ao saldo atual (20)' }),
    /soma dos lotes/,
  );
  assert.match(
    userMessage({ code: '42501', message: 'permission denied for table insumos' }),
    /responsável pelo estoque/,
  );
  assert.match(
    userMessage({
      code: '23505',
      message: 'duplicate key value violates unique constraint secret_idx',
    }),
    /Confira a lista/,
  );
  assert.doesNotMatch(userMessage({ code: '23505' }), /constraint|secret_idx/);
});

test('replenishment errors distinguish receiving from sending the request', () => {
  assert.match(
    userMessage(new Error('Marque a reposição como solicitada antes de registrar a entrega')),
    /registre o envio/,
  );
  assert.match(
    userMessage(new Error('Informe uma quantidade dentro do saldo a receber')),
    /falta entregar/,
  );
});
