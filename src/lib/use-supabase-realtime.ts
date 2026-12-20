"use client";

import { useEffect } from "react";
import { createSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase-browser";

/**
 * Subscribes to Supabase Realtime postgres_changes on `public.drivers` and
 * `public.relief_requests` and invokes `onChange` whenever any row changes.
 */
export function useSupabaseRealtime(onChange: () => void, channelName: string) {
  useEffect(() => {
    if (!isSupabaseConfigured || typeof window === "undefined") return;

    const supabase = createSupabaseBrowserClient();
    const channel = supabase
      .channel(channelName)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "relief_requests" },
        () => {
          onChange();
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "drivers" },
        () => {
          onChange();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [channelName, onChange]);
}
