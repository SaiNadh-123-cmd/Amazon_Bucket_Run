"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCheck,
  CheckCircle2,
  Info,
  Package,
  RotateCcw,
  Truck,
  Wrench,
  X,
} from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import { createSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase-browser";
import type { NotificationRecord } from "@/types/domain";

function formatRelative(iso: string): string {
  const diffSec = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

function getEventIcon(n: NotificationRecord) {
  const t = `${n.title} ${n.message}`.toLowerCase();
  if (t.includes("maintenance") || t.includes("ticket") || t.includes("repair")) return Wrench;
  if (t.includes("returning") || t.includes("hub")) return RotateCcw;
  if (t.includes("delivered") || t.includes("completed")) return CheckCircle2;
  if (t.includes("dispatch") || t.includes("transit") || t.includes("driver")) return Truck;
  if (t.includes("request") || t.includes("prepare") || t.includes("stock")) return Package;
  if (n.severity === "critical" || n.severity === "warning") return AlertTriangle;
  return Info;
}

export function NotificationBell() {
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const seenIdsRef = useRef<Set<string>>(new Set());

  const loadNotifications = useCallback(async (announceNew = false) => {
    try {
      if (!isSupabaseConfigured) return;
      const supabase = createSupabaseBrowserClient();
      const { data, error } = await supabase
        .from("notifications")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(20);
      if (error || !data) return;
      const nextItems = data as NotificationRecord[];
      if (announceNew && seenIdsRef.current.size > 0) {
        const fresh = nextItems.find((n) => !n.is_read && !seenIdsRef.current.has(n.id));
        if (fresh) {
          showToast({
            variant: fresh.severity === "critical" ? "error" : "info",
            title: fresh.title,
            description: fresh.message,
          });
        }
      }
      for (const n of nextItems) seenIdsRef.current.add(n.id);
      setItems(nextItems);
      setUnreadCount(nextItems.filter((n) => !n.is_read).length);
    } catch {
      // Ignore transient errors
    }
  }, [showToast]);

  useEffect(() => {
    void loadNotifications(false);
    const timer = window.setInterval(() => void loadNotifications(true), 15_000);
    return () => window.clearInterval(timer);
  }, [loadNotifications]);

  // Live Supabase Realtime subscription for incoming notifications
  useEffect(() => {
    if (!isSupabaseConfigured || typeof window === "undefined") return;
    const supabase = createSupabaseBrowserClient();
    const channel = supabase
      .channel("aro-notifications-live")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications" },
        () => {
          void loadNotifications(true);
        }
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [loadNotifications]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    if (open) document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [open]);

  const markOne = async (id: string) => {
    if (isSupabaseConfigured) {
      const supabase = createSupabaseBrowserClient();
      await supabase.from("notifications").update({ is_read: true }).eq("id", id);
    }
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    setUnreadCount((c) => Math.max(0, c - 1));
  };

  const markAll = async () => {
    if (isSupabaseConfigured) {
      const supabase = createSupabaseBrowserClient();
      await supabase.from("notifications").update({ is_read: true }).eq("is_read", false);
    }
    setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadCount(0);
  };

  const hasCritical = items.some((n) => !n.is_read && n.severity === "critical");

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          if (!open) void loadNotifications(false);
        }}
        aria-label="Open notifications panel"
        className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-sky-400/35 bg-[#081529] text-sky-200 transition hover:border-sky-300/60 hover:bg-[#0d2240]"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span
            className={`absolute -right-1 -top-1 flex h-4.5 min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-bold text-white ${
              hasCritical ? "bg-rose-500 animate-pulse" : "bg-[#007CC3]"
            }`}
          >
            {unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed right-3 top-14 z-[100] w-[350px] sm:w-[390px] overflow-hidden rounded-2xl border border-sky-400/45 bg-[#07162a] shadow-2xl">
          <div className="flex items-center justify-between border-b border-sky-500/25 bg-[#0b1f3a] px-4 py-3">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                Notification Panel
              </h3>
              <p className="text-[11px] text-slate-300">
                Real-time alerts scoped to your role
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => void markAll()}
                  className="inline-flex items-center gap-1 rounded-lg border border-sky-400/30 bg-[#07162a] px-2 py-1 text-[11px] font-medium text-sky-300 hover:bg-[#112e54]"
                >
                  <CheckCheck className="h-3 w-3" />
                  Mark all
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-[#07162a] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="max-h-[420px] overflow-y-auto divide-y divide-sky-500/15">
            {items.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-slate-400">
                No notifications for your role yet.
              </p>
            ) : (
              items.map((n) => {
                const Icon = getEventIcon(n);
                const badgeClass =
                  n.severity === "critical"
                    ? "text-rose-400"
                    : n.severity === "warning"
                    ? "text-amber-400"
                    : "text-sky-400";

                return (
                  <div
                    key={n.id}
                    className={`flex items-start gap-2.5 px-4 py-3 transition ${
                      n.is_read ? "bg-[#07162a]" : "bg-[#0c223f]"
                    }`}
                  >
                    <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${badgeClass}`} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-semibold text-white leading-snug">
                          {n.title}
                        </p>
                        <span className="shrink-0 font-mono text-[9.5px] text-slate-400">
                          {formatRelative(n.created_at)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-slate-300">
                        {n.message}
                      </p>
                    </div>
                    {!n.is_read && (
                      <button
                        type="button"
                        onClick={() => void markOne(n.id)}
                        title="Mark as read"
                        className="rounded-lg border border-sky-500/30 bg-[#061224] p-1 text-sky-300 hover:bg-[#102b4f]"
                      >
                        <Check className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
