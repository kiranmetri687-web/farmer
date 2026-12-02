import { createClient } from '@supabase/supabase-js';

const SUPABASE_PROJECT_ID = 'qpdueelgllwryucbbhdp';
const SUPABASE_URL = `https://${SUPABASE_PROJECT_ID}.supabase.co`;
const SUPABASE_ANON_KEY = 'sb_publishable_Cxyv5lTtyPVUDITSOaWBSg__WmA2tAh';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
