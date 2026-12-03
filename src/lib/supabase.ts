import "server-only";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { env } from "./env";

let admin: SupabaseClient | null = null;

/**
 * Server-only client with the service role key. All Phase 1 data access goes
 * through API routes / server components that check the signed session cookie
 * first, so the browser never talks to tables directly.
 */
export function db(): SupabaseClient {
  if (!admin) {
    admin = createClient(env.supabaseUrl, env.supabaseServiceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return admin;
}
