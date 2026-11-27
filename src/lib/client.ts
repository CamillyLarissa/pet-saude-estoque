import { endBrowserSession } from './endBrowserSession';
import { createClient } from '@supabase/supabase-js';
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const isConfigured = Boolean(url && key && !key.includes('COLE_'));
const authStorageKey = `sb-${new URL(url || 'https://example.supabase.co').hostname.split('.')[0]}-auth-token`;
export const supabase = createClient(
  url || 'https://example.supabase.co',
  key || 'missing-public-key',
  { auth: { storageKey: authStorageKey } },
);

export function signOutCurrentBrowser() {
  return endBrowserSession({
    auth: supabase.auth,
    storage: window.localStorage,
    storageKey: authStorageKey,
    reload: () => window.location.replace(import.meta.env.BASE_URL),
  });
}
