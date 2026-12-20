import { createClient } from "@supabase/supabase-js";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

/**
 * Server-side Supabase client with cookie support (for Server Components / API Routes).
 * In Route Handlers (login, signup, logout), cookieStore.set() persists Supabase session cookies.
 * In read-only Server Components, set/remove safely no-op inside try/catch.
 */
export async function createSupabaseServerClient() {
  const cookieStore = await cookies();

  return createServerClient(supabaseUrl || "", supabaseAnonKey || "", {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Called from a Server Component where cookies are read-only; middleware handles refresh.
        }
      },
    },
  });
}

/**
 * Admin Supabase client (service role) — bypasses Row Level Security.
 * Falls back to anon key only when SUPABASE_SERVICE_ROLE_KEY is not set.
 */
export function createSupabaseAdminClient() {
  return createClient(supabaseUrl || "", supabaseServiceKey || supabaseAnonKey || "", {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

let browserClient: ReturnType<typeof createClient> | null = null;

/**
 * Singleton browser-side Supabase client (for Client Components & Realtime subscriptions).
 */
export function createSupabaseBrowserClient() {
  if (typeof window === "undefined") {
    throw new Error("createSupabaseBrowserClient must only be called on the client.");
  }
  if (!browserClient) {
    browserClient = createClient(supabaseUrl || "", supabaseAnonKey || "", {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    });
  }
  return browserClient;
}
