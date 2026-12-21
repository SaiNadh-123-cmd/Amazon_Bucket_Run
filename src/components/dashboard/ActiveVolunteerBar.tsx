"use client";

import { Lock, UserCheck } from "lucide-react";
import type { VolunteerRecord } from "@/lib/volunteer-store";

interface ActiveVolunteerBarProps {
  volunteers: VolunteerRecord[];
  loggedInVolunteer: VolunteerRecord | null;
  viewedVolunteerName: string;
  onSelectVolunteer: (volunteer: VolunteerRecord) => void;
  compact?: boolean;
}

export function ActiveVolunteerBar({
  volunteers,
  loggedInVolunteer,
  viewedVolunteerName,
  onSelectVolunteer,
  compact = false,
}: ActiveVolunteerBarProps) {
  return (
    <div
      className={`flex flex-wrap items-center gap-1.5 rounded-xl border border-sky-400/30 bg-[#050f20] ${
        compact ? "p-1" : "p-1.5"
      }`}
    >
      <span className="px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
        Active Volunteer:
      </span>
      {volunteers.map((v) => {
        const isViewed = v.fullName.toLowerCase() === viewedVolunteerName.toLowerCase();
        const isAuthenticated =
          loggedInVolunteer?.email.toLowerCase() === v.email.toLowerCase();
        return (
          <button
            key={v.volunteerId}
            type="button"
            onClick={() => onSelectVolunteer(v)}
            title={
              isAuthenticated
                ? `${v.fullName} (Authenticated — Full Edit Access)`
                : `View ${v.fullName}'s dashboard (Read-Only until signed in)`
            }
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
              isViewed
                ? isAuthenticated
                  ? "bg-[#007CC3] text-white shadow-sm"
                  : "bg-amber-600/85 text-white shadow-sm"
                : "text-slate-300 hover:bg-[#0b1f3a]"
            }`}
          >
            {isAuthenticated ? (
              <UserCheck className="h-3 w-3 text-emerald-300" />
            ) : (
              <Lock className="h-3 w-3 text-amber-300/80" />
            )}
            <span>{v.fullName}</span>
            {isAuthenticated && (
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" aria-label="Signed in" />
            )}
          </button>
        );
      })}
    </div>
  );
}
