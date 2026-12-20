import { createClient } from "@supabase/supabase-js";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import { headers as nextHeaders } from "next/headers";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

/**
 * Server-side Supabase client with cookie support (for Server Components / API Routes).
 */
export async function createSupabaseServerClient() {
  const cookieStore = await cookies();
  const headerList = await nextHeaders();

  return createServerClient(supabaseUrl || "", supabaseAnonKey || "", {
    cookies: {
      get(name: string) {
        return cookieStore.get(name)?.value;
      },
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      set(name: string, value: string, options: CookieOptions) {
        // Server Components cannot set cookies; ignore
      },
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      remove(name: string, options: CookieOptions) {
        // Server Components cannot remove cookies; ignore
      },
    },
  });
}

/**
 * Admin Supabase client (service role) — bypasses Row Level Security.
 * Use only in API Routes / Server Components for trusted operations.
 */
export function createSupabaseAdminClient() {
  return createClient(supabaseUrl || "", supabaseServiceKey || supabaseAnonKey || "", {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

/**
 * Browser-side Supabase client (for Client Components).
 */
export function createSupabaseBrowserClient() {
  if (typeof window === "undefined") {
    throw new Error("createSupabaseBrowserClient must only be called on the client.");
  }
  return createClient(supabaseUrl || "", supabaseAnonKey || "");
}
