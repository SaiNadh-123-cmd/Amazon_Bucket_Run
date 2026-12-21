"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  AlertOctagon,
  Building2,
  Database,
  LogOut,
  PackageSearch,
  Truck,
} from "lucide-react";
import { AiChatbotWidget } from "@/components/dashboard/AiChatbotWidget";
import { NotificationBell } from "@/components/dashboard/NotificationBell";
import { ProblemReportConsole } from "@/components/dashboard/ProblemReportConsole";
import { VolunteerActivityPanel } from "@/components/dashboard/VolunteerActivityPanel";
import type { ApiModeStatus, ReroutePlan, Role, SessionUser } from "@/types/domain";

interface DashboardShellProps {
  user: SessionUser;
  apiStatus?: ApiModeStatus;
  title: string;
  subtitle: string;
  activeSection?: string;
  navItems: { id: string; label: string }[];
  onSelectNav?: (id: string) => void;
  onProblemReroute?: (plan: ReroutePlan) => void;
  onStateMutated?: () => void;
  children: ReactNode;
}

const ROLE_BADGE: Record<Role, { label: string; style: string }> = {
  shelter_recipient: {
    label: "PARTNER SHELTER",
    style: "border-sky-400/45 bg-[#0b1f3a] text-sky-300",
  },
  volunteer_donor: {
    label: "VOLUNTEER HUB",
    style: "border-amber-400/45 bg-[#261a06] text-amber-300",
  },
  fleet_operator: {
    label: "FLEET OPS",
    style: "border-emerald-400/45 bg-[#062421] text-emerald-300",
  },
};

function getRoleBackgroundAsset(user: SessionUser): {
  type: "video" | "image";
  src: string;
} {
  if (user.role === "shelter_recipient") {
    return { type: "image", src: "/backgrounds/consumer-bg.png" };
  }
  if (user.role === "volunteer_donor") {
    return { type: "image", src: "/backgrounds/supplier-bg.png" };
  }
  if (user.workerType === "driver") {
    return { type: "video", src: "/backgrounds/driver-bg.mp4" };
  }
  return { type: "image", src: "/backgrounds/maintainer-distributor-bg.png" };
}

export function DashboardShell({
  user,
  apiStatus,
  title,
  subtitle,
  activeSection,
  navItems,
  onSelectNav,
  onProblemReroute,
  onStateMutated,
  children,
}: DashboardShellProps) {
  const router = useRouter();
  const [bgFailed, setBgFailed] = useState(false);
  const bgVideoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const v = bgVideoRef.current;
    if (!v) return;
    v.muted = true;
    void v.play().catch(() => {});
  }, []);

  const badge = ROLE_BADGE[user.role];
  const bgAsset = getRoleBackgroundAsset(user);
  const RoleIcon =
    user.role === "volunteer_donor"
      ? Building2
      : user.role === "fleet_operator"
      ? Truck
      : PackageSearch;

  const fleetLabel =
    user.workerType === "driver"
      ? "DRIVER"
      : user.workerType === "maintainer"
      ? "MAINTAINER"
      : user.workerType === "distributor"
      ? "DISTRIBUTOR"
      : "";

  const handleLogout = async () => {
    try {
      const { createSupabaseBrowserClient } = await import("@/lib/supabase-browser");
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
    } catch {
      // Proceed to sign-in even if signOut errors
    }
    router.push("/");
    router.refresh();
  };

  return (
    <div className="relative min-h-screen w-full bg-[#050b18] text-slate-100 flex flex-col">
      {/* Fixed Role-Based Background Image or Continuous Video Loop */}
      {!bgFailed && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
        >
          {bgAsset.type === "video" ? (
            <video
              ref={bgVideoRef}
              autoPlay
              loop
              muted
              playsInline
              preload="auto"
              onLoadedMetadata={() => void bgVideoRef.current?.play().catch(() => {})}
              onLoadedData={() => void bgVideoRef.current?.play().catch(() => {})}
              onError={() => setBgFailed(true)}
              style={{ transform: "translateZ(0)", willChange: "transform" }}
              className="h-full w-full object-cover opacity-100"
            >
              <source src={bgAsset.src} type="video/mp4" />
            </video>
          ) : (
            <img
              src={bgAsset.src}
              alt=""
              onError={() => setBgFailed(true)}
              className="h-full w-full object-cover"
            />
          )}
          {/* Subtle dark-blue scrim keeping background clearly visible while preserving contrast */}
          <div
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(180deg, rgba(5, 11, 24, 0.56) 0%, rgba(5, 11, 24, 0.45) 50%, rgba(5, 11, 24, 0.68) 100%)",
            }}
          />
        </div>
      )}

      {/* Single Fixed Solid Top Navigation Bar */}
      <header className="fixed top-0 left-0 right-0 z-50 w-full border-b border-sky-400/25 bg-[#07162a] px-3 py-2 sm:px-5">
        <div className="mx-auto flex max-w-[1440px] flex-nowrap items-center justify-between gap-2 overflow-x-auto no-scrollbar">
          {/* Left: Brand + Role Badge */}
          <div className="flex shrink-0 items-center gap-2 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white p-1">
              <img
                src="/images/ags-logo.png"
                alt="Amazon Relief Operations"
                className="h-full w-full object-contain"
              />
            </div>
            <div className="leading-tight shrink-0">
              <p className="text-xs sm:text-sm font-bold text-white whitespace-nowrap">
                Amazon Relief Operations
              </p>
              <p className="text-[10px] font-medium text-sky-300 whitespace-nowrap">
                {user.companyName}
              </p>
            </div>

            <span
              className={`hidden md:inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider whitespace-nowrap ${badge.style}`}
            >
              <RoleIcon className="h-3 w-3 shrink-0" />
              {badge.label}
              {fleetLabel ? ` • ${fleetLabel}` : ""}
            </span>
          </div>

          {/* Center: Primary View Tabs (Single Line) */}
          <nav
            aria-label="Dashboard views"
            className="flex shrink-0 flex-nowrap items-center gap-1 rounded-xl border border-sky-400/30 bg-[#050f20] p-1"
          >
            {navItems.map((item) => {
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectNav?.(item.id)}
                  className={`shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                    active
                      ? "bg-[#007CC3] text-white"
                      : "text-slate-300 hover:bg-[#0b1f3a] hover:text-white"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => onSelectNav?.("problem-report")}
              className={`inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                activeSection === "problem-report"
                  ? "bg-amber-600 text-white"
                  : "text-amber-300 hover:bg-[#261a06] hover:text-amber-200"
              }`}
            >
              <AlertOctagon className="h-3.5 w-3.5 shrink-0" />
              Problem Report Console
            </button>
          </nav>

          {/* Right: DB Indicator + User + Notifications + Logout */}
          <div className="flex shrink-0 items-center gap-1.5">
            <span
              title={
                apiStatus?.database === "postgres"
                  ? "Connected to Supabase PostgreSQL"
                  : "Connected to Supabase"
              }
              className="hidden xl:inline-flex shrink-0 items-center gap-1 rounded-lg border border-sky-400/30 bg-[#0b1f3a] px-2 py-1 font-mono text-[10px] font-semibold text-slate-200 whitespace-nowrap"
            >
              <Database className="h-3 w-3 text-sky-400" />
              {apiStatus?.database === "postgres" ? "LIVE" : "SYNC"}
            </span>
            <div className="hidden 2xl:block text-right mr-1 whitespace-nowrap">
              <p className="text-xs font-semibold text-white leading-tight">
                {user.fullName}
              </p>
              <p className="text-[10px] text-slate-300 leading-tight">{user.email}</p>
            </div>
            <VolunteerActivityPanel currentActorName={user.fullName} />
            <NotificationBell />
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl border border-rose-500/45 bg-[#2a0c18] px-2.5 py-1.5 text-[11px] font-semibold text-rose-200 transition hover:bg-rose-600 hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content — Generous top offset clears fixed single-row navbar cleanly */}
      <main className="relative z-10 flex-1 w-full max-w-[1440px] mx-auto px-4 pt-24 pb-20 sm:px-6 space-y-4">
        <div className="inline-block rounded-2xl border border-sky-400/35 bg-[#07162a] px-4 py-3 shadow-lg">
          <h1 className="text-xl font-bold tracking-tight text-white">{title}</h1>
          <p className="mt-0.5 text-xs text-slate-300">{subtitle}</p>
        </div>

        {activeSection === "problem-report" ? (
          <ProblemReportConsole
            user={user}
            geminiLive={apiStatus?.gemini === "live"}
            onRerouteApplied={onProblemReroute}
            onStateMutated={onStateMutated}
          />
        ) : (
          children
        )}
      </main>

      {/* Floating Shared AI Chatbot */}
      <AiChatbotWidget
        role={user.role}
        workerType={user.workerType}
        companyName={user.companyName}
        geminiLive={apiStatus?.gemini === "live"}
      />
    </div>
  );
}
