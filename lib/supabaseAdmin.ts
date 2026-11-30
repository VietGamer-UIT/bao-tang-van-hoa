import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Server-only Supabase client for the admin page (/admin).
 *
 * Uses the secret key, which bypasses RLS: it can read every status and write.
 * Import it only from app/api/admin/* route handlers, plus app/api/contribute
 * (which can only insert PENDING artifacts). The env var has no
 * NEXT_PUBLIC_ prefix, so it never reaches the browser bundle.
 */
let client: SupabaseClient | null = null;

export function getSupabaseAdmin(): SupabaseClient {
  if (client) return client;

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    throw new Error("Missing SUPABASE_URL or SUPABASE_SECRET_KEY environment variable");
  }

  client = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  return client;
}
