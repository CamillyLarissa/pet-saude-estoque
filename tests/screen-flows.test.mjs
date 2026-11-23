import assert from 'node:assert/strict';
import { after, afterEach, beforeEach, test } from 'node:test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import React, { act, useState } from 'react';
import { JSDOM } from 'jsdom';
import ts from 'typescript';

// Component integration tests; these do not emulate browser layout or a live login.
const dom = new JSDOM('<!doctype html><div id="root"></div>');
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { createRoot } = await import('react-dom/client');
const runtime = mkdtempSync(path.join(import.meta.dirname, '.dialog-runtime-'));
function compile(source, target, replacements = []) {
  let text = readFileSync(source, 'utf8');
  for (const [from, to] of replacements) text = text.replace(from, to);
  writeFileSync(
    path.join(runtime, target),
    ts.transpileModule(text, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
  );
}
compile('src/components/LoginScreen.tsx', 'login.cjs', [
  ["import conectaSaudeLogo from '../assets/logo.png';", "const conectaSaudeLogo = '/logo.png';"],
]);
compile('src/domain/stock.ts', 'stock.cjs');
compile('src/components/MaterialIcon.tsx', 'material-icon.cjs');
compile('src/components/ItemList.tsx', 'items.cjs', [
  ["'../domain/stock'", "'./stock.cjs'"],
  ["'./MaterialIcon'", "'./material-icon.cjs'"],
]);
const require = createRequire(import.meta.url);
const { LoginScreen } = require(path.join(runtime, 'login.cjs'));
const { ItemList } = require(path.join(runtime, 'items.cjs'));
let root;
beforeEach(() => {
  root = createRoot(document.getElementById('root'));
});
afterEach(async () => {
  await act(() => root.unmount());
});
after(() => {
  dom.window.close();
  assert.equal(path.dirname(path.resolve(runtime)), path.resolve(import.meta.dirname));
  assert.ok(path.basename(runtime).startsWith('.dialog-runtime-'));
  rmSync(runtime, { recursive: true, force: true });
});
async function input(id, value) {
  await act(() => {
    const element = document.getElementById(id);
    Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set.call(
      element,
      value,
    );
    element.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  });
}
test('login validates credentials, preserves the password when toggled and submits entered values', async () => {
  let submitted;
  function Harness() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    return React.createElement(LoginScreen, {
      email,
      password,
      busy: false,
      onEmailChange: setEmail,
      onPasswordChange: setPassword,
      onSubmit: (event) => {
        event.preventDefault();
        submitted = { email, password };
      },
    });
  }
  await act(() => root.render(React.createElement(Harness)));
  const form = document.querySelector('form');
  assert.equal(form.checkValidity(), false);
  await input('login-email', 'invalid');
  await input('login-password', 'test-password');
  assert.equal(form.checkValidity(), false);
  await input('login-email', 'tester@example.com');
  await act(() => document.querySelector('[aria-controls="login-password"]').click());
  assert.equal(document.getElementById('login-password').type, 'text');
  assert.equal(document.getElementById('login-password').value, 'test-password');
  await act(() => document.querySelector('[aria-controls="login-password"]').click());
  assert.equal(document.getElementById('login-password').type, 'password');
  assert.equal(form.checkValidity(), true);
  await act(() => form.requestSubmit());
  assert.deepEqual(submitted, { email: 'tester@example.com', password: 'test-password' });
});
test('login prevents a second submission while authentication is pending', async () => {
  let calls = 0;
  await act(() =>
    root.render(
      React.createElement(LoginScreen, {
        email: 'tester@example.com',
        password: 'test-password',
        busy: true,
        onEmailChange() {},
        onPasswordChange() {},
        onSubmit(event) {
          event.preventDefault();
          calls++;
        },
      }),
    ),
  );
  const submit = document.querySelector('[type="submit"]');
  assert.equal(submit.matches(':disabled'), true);
  assert.equal(document.getElementById('login-email').matches(':disabled'), true);
  await act(() => submit.click());
  assert.equal(calls, 0);
});
const material = {
  id: 'gaze',
  nome: 'Gaze estéril',
  categoria: 'Curativo',
  unidade: 'pacotes',
  saldo: 3,
  estoque_minimo: 5,
  ativo: true,
  criado_em: '2026-10-23',
};
test('material names open details without row actions', async () => {
  let inspected;
  await act(() => root.render(React.createElement(ItemList, {
    rows: [material],
    onInspect(item) { inspected = item; },
  })));
  const buttons = document.querySelectorAll('button');
  assert.equal(buttons.length, 1);
  await act(() => buttons[0].click());
  assert.equal(inspected, material);
  assert.equal(material.saldo, 3);
  assert.match(document.querySelector('.tag').textContent, /Estoque baixo/);
});
test('material list distinguishes usable stock from unverified lots', async () => {
  const tracked = { ...material, id: 'tracked', controla_lote: true };
  await act(() => root.render(React.createElement(ItemList, {
    rows: [tracked, material, { ...tracked, id: 'new', saldo: 0 }, { ...tracked, id: 'depleted', saldo: 0 }],
    usableBalance: new Map(),
    materialsWithReceipts: new Set(['tracked', 'depleted']),
  })));
  const rows = document.querySelectorAll('tbody tr');
  assert.match(rows[0].querySelector('.tag').textContent, /Sem saldo para retirada/);
  assert.match(rows[0].textContent, /3 .* fora de uso/);
  assert.match(rows[1].querySelector('.tag').textContent, /Saldo sem lote/);
  assert.match(rows[2].querySelector('.tag').textContent, /Aguardando primeira entrada/);
  assert.match(rows[3].querySelector('.tag').textContent, /Sem estoque/);
  assert.equal(rows[1].querySelector('button'), null);
});
test('read-only material list exposes stock statuses without edit or deactivate actions', async () => {
  await act(() =>
    root.render(
      React.createElement(ItemList, {
        rows: [
          material,
          { ...material, id: 'empty', saldo: 0 },
          { ...material, id: 'unknown', estoque_minimo: null },
        ],
        canEdit: false,
        onEdit() {
          assert.fail('read-only edit');
        },
        onRemove() {
          assert.fail('read-only removal');
        },
      }),
    ),
  );
  assert.equal(document.querySelectorAll('button').length, 0);
  assert.deepEqual(
    [...document.querySelectorAll('.tag')].map((tag) => tag.textContent.trim()),
    ['Estoque baixo', 'Sem estoque', 'Sem mínimo'],
  );
});
