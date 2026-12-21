"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  Bell,
  Boxes,
  CheckCheck,
  CheckCircle2,
  MapPin,
  PackagePlus,
  RefreshCw,
  ShieldCheck,
  Truck,
  UserPlus,
  X,
  Zap,
} from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import {
  getActionsLastReadTs,
  listVolunteerActions,
  listVolunteers,
  markAllActionsRead,
  subscribeVolunteerSync,
  type VolunteerActionRecord,
  type VolunteerRecord,
} from "@/lib/volunteer-store";

function formatRelative(iso: string): string {
  const diffSec = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

function getActionIcon(type: VolunteerActionRecord["actionType"]) {
  switch (type) {
    case "donation_added":
    case "goods_updated":
      return PackagePlus;
    case "bundle_created":
    case "bundle_claimed":
      return Boxes;
    case "bundle_delivered":
    case "order_accepted":
      return CheckCircle2;
    case "truck_dispatched":
      return Truck;
    case "race_test":
      return Zap;
    case "volunteer_registered":
      return UserPlus;
    case "volunteer_login":
      return ShieldCheck;
    default:
      return Activity;
  }
}

export function VolunteerActivityPanel({
  currentActorName,
}: {
  currentActorName?: string;
}) {
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const [actions, setActions] = useState<VolunteerActionRecord[]>([]);
  const [volunteers, setVolunteers] = useState<VolunteerRecord[]>([]);
  const [filterActor, setFilterActor] = useState<string>("All");
  const [readTs, setReadTs] = useState<number>(0);
  const seenIdsRef = useRef<Set<string>>(new Set());

  const loadData = useCallback(
    async (announce = false) => {
      try {
        const [acts, volRes] = await Promise.all([listVolunteerActions(), listVolunteers()]);
        setVolunteers(volRes.volunteers);
        setReadTs(getActionsLastReadTs());

        if (announce && seenIdsRef.current.size > 0) {
          const fresh = acts.find(
            (a) =>
              !seenIdsRef.current.has(a.id) &&
              (!currentActorName ||
                a.actorName.toLowerCase() !== currentActorName.toLowerCase())
          );
          if (fresh) {
            showToast({
              variant: "info",
              title: `${fresh.actorName}: ${fresh.title}`,
              description: fresh.details,
            });
          }
        }
        for (const a of acts) seenIdsRef.current.add(a.id);
        setActions(acts);
      } catch {
        // ignore transient errors
      }
    },
    [currentActorName, showToast]
  );

  useEffect(() => {
    void loadData(false);
    const poll = window.setInterval(() => void loadData(true), 4000);
    const unsub = subscribeVolunteerSync((type) => {
      if (type === "actions" || type === "volunteers" || type === "all") {
        void loadData(true);
      }
    });
    return () => {
      window.clearInterval(poll);
      unsub();
    };
  }, [loadData]);

  const unreadCount = useMemo(
    () => actions.filter((a) => new Date(a.createdAt).getTime() > readTs).length,
    [actions, readTs]
  );

  const actorPills = useMemo(() => {
    const names = new Set<string>(["All"]);
    for (const v of volunteers) names.add(v.fullName);
    for (const a of actions) {
      if (a.actorName) names.add(a.actorName);
    }
    return Array.from(names);
  }, [volunteers, actions]);

  const filteredActions = useMemo(() => {
    if (filterActor === "All") return actions;
    return actions.filter((a) => a.actorName.toLowerCase() === filterActor.toLowerCase());
  }, [actions, filterActor]);

  const handleMarkAllRead = () => {
    markAllActionsRead();
    setReadTs(Date.now());
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          void loadData(false);
        }}
        className="relative inline-flex items-center gap-1.5 rounded-xl border border-sky-400/35 bg-[#0b1f3a] px-2.5 py-1.5 text-xs font-semibold text-sky-200 transition hover:border-sky-300/60 hover:text-white"
        aria-label="Open volunteer activity notifications"
        title="Volunteer Notifications & Activity Panel"
      >
        <Bell className="h-3.5 w-3.5 text-sky-300" />
        <span className="hidden sm:inline">Activity</span>
        {unreadCount > 0 && (
          <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-0 z-[110] flex justify-end bg-[#020813]/60 backdrop-blur-[2px]">
          <div
            className="flex h-full w-full max-w-md flex-col border-l border-sky-400/35 bg-[#07162a] shadow-2xl"
            role="dialog"
            aria-label="Volunteer Notifications and Activity Panel"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-sky-400/25 bg-[#0b1f3a] px-4 py-3.5">
              <div>
                <h2 className="flex items-center gap-1.5 text-sm font-bold text-white">
                  <Activity className="h-4 w-4 text-sky-400" />
                  Volunteer Activity & Alerts
                </h2>
                <p className="text-[11px] text-slate-300">
                  Live feed • Auto-syncing every 4s
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void loadData(false)}
                  className="rounded-lg border border-sky-400/30 bg-[#07162a] p-1.5 text-sky-300 hover:text-white"
                  title="Refresh feed"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="inline-flex items-center gap-1 rounded-lg border border-sky-400/30 bg-[#07162a] px-2 py-1 text-[11px] font-semibold text-sky-300 hover:text-white"
                >
                  <CheckCheck className="h-3 w-3" />
                  Mark All Read
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-[#07162a] hover:text-white"
                  aria-label="Close activity panel"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Volunteer filter pills */}
            <div className="flex flex-wrap gap-1.5 border-b border-sky-400/20 bg-[#061326] px-4 py-2.5">
              {actorPills.map((name) => {
                const active = filterActor === name;
                return (
                  <button
                    key={name}
                    type="button"
                    onClick={() => setFilterActor(name)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                      active
                        ? "bg-[#007CC3] text-white"
                        : "border border-sky-400/25 bg-[#0b1f3a] text-slate-300 hover:text-white"
                    }`}
                  >
                    {name}
                  </button>
                );
              })}
            </div>

            {/* Chronological Feed */}
            <div className="flex-1 overflow-y-auto divide-y divide-sky-500/15">
              {filteredActions.length === 0 ? (
                <div className="px-6 py-12 text-center text-xs text-slate-400">
                  No volunteer activity logged yet for{" "}
                  <span className="font-semibold text-slate-200">{filterActor}</span>.
                  Perform a donation, bundle claim, or sign-in to see live entries.
                </div>
              ) : (
                filteredActions.map((act) => {
                  const Icon = getActionIcon(act.actionType);
                  const isUnread = new Date(act.createdAt).getTime() > readTs;
                  return (
                    <div
                      key={act.id}
                      className={`flex items-start gap-3 px-4 py-3 transition ${
                        isUnread ? "bg-[#0c223f]" : "bg-[#07162a]"
                      }`}
                    >
                      <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-sky-400/30 bg-[#050f20] text-sky-300">
                        <Icon className="h-3.5 w-3.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-semibold text-white leading-snug">
                            <span className="text-sky-300">{act.actorName}</span> ·{" "}
                            {act.title}
                          </p>
                          <span className="shrink-0 font-mono text-[10px] text-slate-400">
                            {formatRelative(act.createdAt)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-300 leading-relaxed">
                          {act.details}
                        </p>
                        {act.location && (
                          <p className="mt-1 flex items-center gap-1 text-[10px] text-cyan-300">
                            <MapPin className="h-3 w-3" />
                            {act.location}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
          <div className="flex-1" onClick={() => setOpen(false)} />
        </div>
      )}
    </>
  );
}
