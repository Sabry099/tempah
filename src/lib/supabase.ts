import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
// Supabase now calls this the "publishable" key; older projects call it the "anon" key. Either works.
const key =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const isConfigured = Boolean(url && key);

let browserClient: SupabaseClient | null = null;

/** Client for use in the browser (keeps the seller logged in). */
export function supabase(): SupabaseClient {
  if (!isConfigured) throw new Error("Supabase is not configured. See README → Setup.");
  if (typeof window === "undefined") return serverSupabase();
  browserClient ??= createClient(url!, key!);
  return browserClient;
}

/** Stateless client for server components (public data only). */
export function serverSupabase(): SupabaseClient {
  if (!isConfigured) throw new Error("Supabase is not configured. See README → Setup.");
  return createClient(url!, key!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
