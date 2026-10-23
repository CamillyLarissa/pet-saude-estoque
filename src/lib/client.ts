import { createClient } from '@supabase/supabase-js';
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const isConfigured = Boolean(url && key && !key.includes('COLE_'));
export const supabase = createClient(
  url || 'https://example.supabase.co',
  key || 'missing-public-key',
);
