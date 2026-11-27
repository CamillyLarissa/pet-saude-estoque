import assert from 'node:assert/strict';
import { test, after, afterEach, beforeEach } from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import React, { act } from 'react';
import ts from 'typescript';
import { JSDOM } from 'jsdom';
const dom = new JSDOM('<div id="root"></div>');
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { createRoot } = await import('react-dom/client');
const require = createRequire(import.meta.url);
const calls = [];
const exports = {};
const source = ts.transpileModule(
  readFileSync('src/features/operations/InitialCountForm.tsx', 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } },
).outputText;
new Function('require', 'exports', source)(
  (name) =>
    name.includes('ActionDialogProvider')
      ? { useActionDialog: () => ({ notify: () => {}, confirmAction: async () => true }) }
      : name.endsWith('/client')
        ? {
            supabase: {
              rpc: async (name, args) => {
                calls.push({ name, args });
                return { error: null };
              },
            },
          }
        : name.endsWith('/userMessage')
          ? { userMessage: () => 'Confira os dados' }
          : require(name),
  exports,
);
let root;
beforeEach(() => {
  calls.length = 0;
  root = createRoot(document.getElementById('root'));
});
afterEach(async () => {
  await act(() => root.unmount());
});
after(() => dom.window.close());
const item = { id: 'material', nome: 'Luvas', unidade: 'caixas', controla_lote: true };
async function input(element, value) {
  await act(() => {
    const prototype =
      element.tagName === 'TEXTAREA'
        ? dom.window.HTMLTextAreaElement.prototype
        : dom.window.HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, 'value').set.call(element, value);
    element.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  });
}
test('zero physical count submits no lots, never runs automatically and cannot be submitted twice from the completed view', async () => {
  let refreshed = 0;
  await act(() =>
    root.render(
      React.createElement(exports.InitialCountForm, {
        item,
        onChange: async () => {
          refreshed++;
        },
      }),
    ),
  );
  assert.equal(calls.length, 0);
  await input(document.querySelector('input[type="number"]'), '0');
  await input(document.querySelector('textarea'), 'Conferência: armário vazio');
  await act(async () => {
    document
      .querySelector('form')
      .dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].name, 'registrar_contagem_inicial');
  assert.equal(calls[0].args.p_quantidade, 0);
  assert.deepEqual(calls[0].args.p_lotes, []);
  assert.equal(refreshed, 1);
  assert.ok(document.querySelector('[data-initial-count-complete]'));
  assert.equal(document.querySelector('form'), null);
});
test('initial count requires distribution between lots before confirmation', async () => {
  await act(() =>
    root.render(React.createElement(exports.InitialCountForm, { item, onChange: async () => {} })),
  );
  await input(document.querySelector('input[type="number"]'), '10');
  assert.equal(document.querySelector('button.primary').disabled, true);
  const numbers = document.querySelectorAll('input[type="number"]');
  await input(numbers[1], '10');
  assert.equal(document.querySelector('button.primary').disabled, false);
  await input(numbers[1], '11');
  assert.equal(document.querySelector('button.primary').disabled, true);
  assert.equal(calls.length, 0);
});
