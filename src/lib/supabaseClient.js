import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

/* When both env vars are present the app talks to Supabase.
   Otherwise it falls back to Demo mode (localStorage). */
export const supabase = url && key ? createClient(url, key) : null;
export const isCloudMode = Boolean(supabase);
