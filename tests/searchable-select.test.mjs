import assert from 'node:assert/strict';
import { after, afterEach, beforeEach, test } from 'node:test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import React, { act } from 'react';
import { JSDOM } from 'jsdom';
import ts from 'typescript';

const dom = new JSDOM('<!doctype html><div id="root"></div>');
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
dom.window.HTMLElement.prototype.scrollIntoView = function () {};
const { createRoot } = await import('react-dom/client');
const runtime = mkdtempSync(path.join(import.meta.dirname, '.dialog-runtime-'));
const target = path.join(runtime, 'select.cjs');
writeFileSync(
  target,
  ts.transpileModule(readFileSync('src/components/SearchableSelect.tsx', 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText,
);
const { SearchableSelect } = createRequire(import.meta.url)(target);
let root;
let selected;
beforeEach(async () => {
  selected = '';
  root = createRoot(document.getElementById('root'));
  await act(() =>
    root.render(
      React.createElement(
        'form',
        null,
        React.createElement(
          SearchableSelect,
          {
            name: 'material',
            defaultValue: '',
            required: true,
            onChange: (event) => {
              selected = event.target.value;
            },
          },
          React.createElement('option', { value: '' }, 'Selecione'),
          React.createElement('option', { value: 'gaze' }, 'Gaze estéril'),
          React.createElement(
            React.Fragment,
            null,
            React.createElement('option', { value: 'mask' }, 'Máscara cirúrgica'),
          ),
        ),
      ),
    ),
  );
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
const trigger = () => document.querySelector('[role="combobox"]');
const key = async (element, name) =>
  act(() =>
    element.dispatchEvent(
      new dom.window.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }),
    ),
  );

test('search ignores accents and a selected material keeps its ID in FormData', async () => {
  await act(() => trigger().click());
  const search = document.querySelector('input');
  await act(() => {
    Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set.call(
      search,
      'mascara',
    );
    search.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  });
  assert.equal(document.querySelectorAll('[role="option"]').length, 1);
  assert.match(document.querySelector('[role="option"]').textContent, /Máscara/);
  await key(search, 'Enter');
  assert.equal(selected, 'mask');
  assert.equal(new dom.window.FormData(document.querySelector('form')).get('material'), 'mask');
  assert.equal(document.activeElement, trigger());
  assert.equal(trigger().getAttribute('aria-expanded'), 'false');
});

test('keyboard selection supports fragment options and Escape cancels without changing the field', async () => {
  await act(() => trigger().click());
  await key(document.querySelector('input'), 'ArrowDown');
  await key(document.querySelector('input'), 'Enter');
  assert.equal(selected, 'gaze');
  await act(() => trigger().click());
  await key(document.querySelector('input'), 'Escape');
  assert.equal(selected, 'gaze');
  assert.equal(document.querySelector('[role="listbox"]'), null);
});

test('required selection remains invalid until a real option is chosen', async () => {
  assert.equal(document.querySelector('select').checkValidity(), false);
  await act(() => trigger().click());
  await act(() =>
    [...document.querySelectorAll('[role="option"]')]
      .find((option) => option.textContent.includes('Gaze'))
      .click(),
  );
  assert.equal(document.querySelector('select').checkValidity(), true);
});

test('picker stays within the visible viewport when the mobile keyboard opens', async () => {
  const viewport = new dom.window.EventTarget();
  Object.assign(viewport, { width: 320, height: 640, offsetTop: 0, offsetLeft: 0 });
  Object.defineProperty(window, 'visualViewport', { configurable: true, value: viewport });
  trigger().getBoundingClientRect = () => ({ left: 16, top: 260, bottom: 308, width: 288 });
  try {
    await act(() => trigger().click());
    const menu = document.querySelector('.select-picker-menu');
    const initialTop = Number.parseFloat(menu.style.top);
    viewport.height = 350;
    viewport.offsetTop = 20;
    await act(() => viewport.dispatchEvent(new dom.window.Event('resize')));
    const top = Number.parseFloat(menu.style.top);
    const height = Number.parseFloat(menu.style.maxHeight);
    assert.ok(top < initialTop, 'picker moves above the trigger when the keyboard opens');
    assert.ok(top >= viewport.offsetTop);
    assert.ok(top + height <= viewport.offsetTop + viewport.height);
    assert.ok(Number.parseFloat(menu.style.left) + Number.parseFloat(menu.style.width) <= 320);
    viewport.height = 80;
    await act(() => viewport.dispatchEvent(new dom.window.Event('resize')));
    assert.ok(Number.parseFloat(menu.style.maxHeight) >= 0);
    assert.ok(
      Number.parseFloat(document.querySelector('.select-picker-options').style.maxHeight) >= 0,
    );
  } finally {
    delete window.visualViewport;
  }
});
