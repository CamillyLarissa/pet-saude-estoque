import assert from 'node:assert/strict';
import { after, afterEach, beforeEach, test } from 'node:test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JSDOM } from 'jsdom';
import ts from 'typescript';

// Exercise application decisions; native browser modal behavior is not simulated here.
const runtime = mkdtempSync(path.join(import.meta.dirname, '.dialog-runtime-'));
const compiled = ts.transpileModule(
  readFileSync(new URL('../src/components/ActionDialogProvider.tsx', import.meta.url), 'utf8'),
  {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2022,
    },
  },
).outputText;
const modulePath = path.join(runtime, 'provider.cjs');
writeFileSync(modulePath, compiled);
const { ActionDialogProvider, useActionDialog } = createRequire(import.meta.url)(modulePath);
after(() => {
  assert.equal(path.dirname(path.resolve(runtime)), path.resolve(import.meta.dirname));
  assert.ok(path.basename(runtime).startsWith('.dialog-runtime-'));
  rmSync(runtime, { recursive: true, force: true });
});

let dom;
let root;
let api;
function Harness() {
  api = useActionDialog();
  return React.createElement('button', { id: 'origin' }, 'Iniciar');
}
const options = {
  title: 'Tem certeza?',
  description: 'Esta saída altera o estoque.',
  confirmLabel: 'Sim, registrar saída',
  variant: 'danger',
};
const button = (label) =>
  Array.from(document.querySelectorAll('button')).find((node) => node.textContent.trim() === label);

beforeEach(async () => {
  dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>');
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.HTMLElement = dom.window.HTMLElement;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  dom.window.HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  dom.window.HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
  root = createRoot(document.getElementById('root'));
  await act(() =>
    root.render(
      React.createElement(
        React.StrictMode,
        null,
        React.createElement(ActionDialogProvider, null, React.createElement(Harness)),
      ),
    ),
  );
});
afterEach(async () => {
  await act(() => root.unmount());
  dom.window.close();
});

test('a critical action waits for explicit approval and initially focuses Cancelar', async () => {
  let result;
  document.getElementById('origin').focus();
  await act(() => {
    void api.confirmAction(options).then((value) => {
      result = value;
    });
  });
  assert.equal(result, undefined);
  assert.equal(document.activeElement, button('Cancelar'));
  assert.equal(document.querySelector('dialog').getAttribute('role'), 'alertdialog');
  await act(() => button('Sim, registrar saída').click());
  assert.equal(result, true);
  assert.equal(document.querySelector('dialog'), null);
  assert.equal(document.activeElement.id, 'origin');
});

test('Cancelar declines the action without approving it', async () => {
  let result;
  await act(() => {
    void api.confirmAction(options).then((value) => {
      result = value;
    });
  });
  await act(() => button('Cancelar').click());
  assert.equal(result, false);
});

test('the native cancel event declines rather than confirms', async () => {
  let result;
  await act(() => {
    void api.confirmAction(options).then((value) => {
      result = value;
    });
  });
  const cancel = new dom.window.Event('cancel', { cancelable: true });
  await act(() => {
    document.querySelector('dialog').dispatchEvent(cancel);
  });
  assert.equal(cancel.defaultPrevented, true);
  assert.equal(result, false);
});

test('feedback is queued one popup at a time', async () => {
  await act(() => {
    api.notify('Material salvo.', 'success');
    api.notify('Falha ao atualizar.', 'error');
  });
  assert.equal(document.querySelectorAll('dialog').length, 1);
  assert.match(document.querySelector('dialog').textContent, /Material salvo/);
  await act(() => button('Entendi').click());
  assert.match(document.querySelector('dialog').textContent, /Falha ao atualizar/);
  await act(() => button('Entendi').click());
  assert.equal(document.querySelector('dialog'), null);
});

test('a repeated confirmation click cannot approve the following action', async () => {
  let first;
  let second;
  await act(() => {
    void api.confirmAction(options).then((value) => {
      first = value;
    });
    void api.confirmAction({ ...options, title: 'Segunda ação' }).then((value) => {
      second = value;
    });
  });
  const confirm = button('Sim, registrar saída');
  await act(() => {
    confirm.click();
    confirm.click();
  });
  assert.equal(first, true);
  assert.equal(second, undefined);
  assert.match(document.querySelector('dialog').textContent, /Segunda ação/);
  await act(() => button('Cancelar').click());
  assert.equal(second, false);
});
