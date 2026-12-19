"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Bell, Check, CheckCheck, Info } from "lucide-react";
import type { NotificationRecord } from "@/types/domain";

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const loadNotifications = async () => {
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setItems(data.notifications ?? []);
      setUnreadCount(data.unreadCount ?? 0);
    } catch {
      // Ignore transient errors
    }
  };

  useEffect(() => {
    loadNotifications();
    const timer = window.setInterval(loadNotifications, 20_000);
    return () => window.clearInterval(timer);
  }, []);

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
    await fetch(`/api/notifications/${id}`, { method: "PATCH" });
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    setUnreadCount((c) => Math.max(0, c - 1));
  };

  const markAll = async () => {
    await fetch("/api/notifications", { method: "PATCH" });
    setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadCount(0);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          if (!open) loadNotifications();
        }}
        aria-label="Open notifications"
        className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-sky-400/35 bg-[#081529] text-sky-200 transition hover:border-sky-300/60 hover:bg-[#0d2240]"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4.5 min-w-[18px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
            {unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 z-50 w-[340px] sm:w-[370px] overflow-hidden rounded-2xl border border-sky-400/45 bg-[#07162a] shadow-2xl">
          <div className="flex items-center justify-between border-b border-sky-500/25 px-4 py-3">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                Smart Notifications
              </h3>
              <p className="text-[11px] text-slate-400">
                Scoped to your company &amp; role
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAll}
                className="inline-flex items-center gap-1 rounded-lg border border-sky-400/30 bg-[#0b1f3a] px-2 py-1 text-[11px] font-medium text-sky-300 hover:bg-[#112e54]"
              >
                <CheckCheck className="h-3 w-3" />
                Read all
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-sky-500/15">
            {items.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-slate-400">
                No alerts for your role yet.
              </p>
            ) : (
              items.map((n) => {
                const Icon =
                  n.severity === "critical" || n.severity === "warning"
                    ? AlertTriangle
                    : Info;
                const badgeClass =
                  n.severity === "critical"
                    ? "text-rose-400"
                    : n.severity === "warning"
                    ? "text-amber-400"
                    : "text-sky-400";

                return (
                  <div
                    key={n.id}
                    className={`flex items-start gap-2.5 px-4 py-3 ${
                      n.is_read ? "bg-[#07162a]" : "bg-[#0c223f]"
                    }`}
                  >
                    <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${badgeClass}`} />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-white">{n.title}</p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-slate-300">
                        {n.message}
                      </p>
                    </div>
                    {!n.is_read && (
                      <button
                        type="button"
                        onClick={() => markOne(n.id)}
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
