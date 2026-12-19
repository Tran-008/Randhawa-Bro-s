import { createClient } from "@supabase/supabase-js";

// Vite inlines these at build time. If they were missing when the site was built, `configured` is false.
const url = import.meta.env.VITE_SUPABASE_URL || "";
const key = import.meta.env.VITE_SUPABASE_ANON_KEY || "";
export const configured = Boolean(url && key);

// Only the public anon key is used in the browser. Row security blocks direct table access.
export const supabase = configured
  ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
  : null;
