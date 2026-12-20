"use client";

import { createBrowserClient } from "@supabase/ssr";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

let browserClient: ReturnType<typeof createBrowserClient> | null = null;

/**
 * Singleton browser-side Supabase client using @supabase/ssr so session cookies
 * match what Next.js middleware and server routes read.
 */
export function createSupabaseBrowserClient() {
  if (typeof window === "undefined") {
    throw new Error("createSupabaseBrowserClient must only be called on the client.");
  }
  if (!browserClient) {
    browserClient = createBrowserClient(supabaseUrl || "", supabaseAnonKey || "");
  }
  return browserClient;
}
