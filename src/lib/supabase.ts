import { createClient } from '@supabase/supabase-js';

const DEFAULT_SUPABASE_URL = 'https://qpdueelgllwryucbbhdp.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'sb_publishable_Cxyv5lTtyPVUDITSOaWBSg__WmA2tAh';

export const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL).trim();
export const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY || DEFAULT_SUPABASE_ANON_KEY).trim();

// Guard against accidentally placing a secret/service_role key in client-side env vars
if (
  SUPABASE_ANON_KEY.startsWith('sb_secret_') ||
  SUPABASE_ANON_KEY.toLowerCase().includes('service_role')
) {
  throw new Error('Security Error: Secret Supabase keys must never be exposed in frontend code.');
}

export const isSupabaseConfigured = Boolean(
  SUPABASE_URL &&
  SUPABASE_URL.startsWith('https://') &&
  SUPABASE_ANON_KEY
);

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
