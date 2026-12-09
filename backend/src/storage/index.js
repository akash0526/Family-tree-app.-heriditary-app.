/* Picks the storage backend at startup:
   - Supabase  → SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY (or ANON) set
   - memory    → otherwise (in-memory demo store)                    */

import * as supabaseStore from './supabase.js';
import * as memoryStore from './memory.js';
import { supabase } from './supabase.js';

export const store = supabase ? supabaseStore : memoryStore;
export const storageMode = supabase ? 'supabase' : 'memory';
