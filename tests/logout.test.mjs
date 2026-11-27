import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createClient } from '@supabase/supabase-js';
import { loadPureTS } from './helpers/load-ts.mjs';

const { endBrowserSession } = loadPureTS('src/lib/endBrowserSession.ts');
const storageKey = 'sb-logout-test-auth-token';
function fixture(status) {
  const values = new Map([
    [
      storageKey,
      JSON.stringify({
        access_token: 'test-access',
        refresh_token: 'test-refresh',
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        expires_in: 3600,
        token_type: 'bearer',
        user: { id: 'test-user' },
      }),
    ],
    [storageKey + '-code-verifier', 'test-verifier'],
    [storageKey + '-user', 'test-user'],
    ['unrelated-setting', 'keep'],
  ]);
  const requests = [];
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
  const options = {
    auth: { storageKey, storage, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: async (url) => {
        requests.push(String(url));
        return new Response(JSON.stringify({ message: 'Test response' }), {
          status,
          headers: { 'Content-Type': 'application/json' },
        });
      },
    },
  };
  const client = createClient('https://logout-test.supabase.co', 'test-key', options);
  return { client, storage, values, requests, options };
}

for (const status of [200, 500, 401, 403, 404]) {
  test(`logout clears stored credentials and returns to login with server status ${status}`, async () => {
    const { client, storage, values, requests, options } = fixture(status);
    assert.ok((await client.auth.getSession()).data.session);
    let reloaded = false;
    await endBrowserSession({
      auth: client.auth,
      storage,
      storageKey,
      reload: () => {
        assert.equal(values.has(storageKey), false);
        assert.equal(values.has(storageKey + '-code-verifier'), false);
        assert.equal(values.has(storageKey + '-user'), false);
        reloaded = true;
      },
    });
    assert.equal(reloaded, true);
    assert.equal(values.get('unrelated-setting'), 'keep');
    assert.ok(requests.some((url) => url.includes('/logout?scope=local')));
    const afterReload = createClient('https://logout-test.supabase.co', 'test-key', options);
    assert.equal((await afterReload.auth.getSession()).data.session, null);
  });
}

test('logout still clears credentials when the auth client throws', async () => {
  let removed = false;
  let reloaded = false;
  await endBrowserSession({
    auth: {
      stopAutoRefresh: async () => {},
      signOut: async () => {
        throw new Error('Offline');
      },
    },
    storage: {
      removeItem: () => {
        removed = true;
      },
    },
    storageKey,
    reload: () => {
      reloaded = true;
    },
  });
  assert.ok(removed && reloaded);
});

test('logout does not wait indefinitely for an unresponsive server', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let reloaded = false;
  const pending = endBrowserSession({
    auth: { stopAutoRefresh: async () => {}, signOut: () => new Promise(() => {}) },
    storage: { removeItem: () => {} },
    storageKey,
    reload: () => {
      reloaded = true;
    },
  });
  t.mock.timers.tick(5000);
  await pending;
  assert.equal(reloaded, true);
});

test('logout reports a storage failure instead of claiming the session was cleared', async () => {
  let reloaded = false;
  await assert.rejects(
    endBrowserSession({
      auth: { stopAutoRefresh: async () => {}, signOut: async () => ({ error: null }) },
      storage: {
        removeItem: () => {
          throw new Error('Storage unavailable');
        },
      },
      storageKey,
      reload: () => {
        reloaded = true;
      },
    }),
    /Storage unavailable/,
  );
  assert.equal(reloaded, false);
});
