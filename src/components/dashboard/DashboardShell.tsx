"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  Database,
  LogOut,
  PackageSearch,
  ShieldCheck,
  Truck,
} from "lucide-react";
import { AiChatbotWidget } from "@/components/dashboard/AiChatbotWidget";
import { NotificationBell } from "@/components/dashboard/NotificationBell";
import type { ApiModeStatus, Role, SessionUser } from "@/types/domain";

interface DashboardShellProps {
  user: SessionUser;
  apiStatus?: ApiModeStatus;
  title: string;
  subtitle: string;
  activeSection?: string;
  navItems: { id: string; label: string }[];
  onSelectNav?: (id: string) => void;
  children: ReactNode;
}

const ROLE_BADGE: Record<Role, { label: string; style: string }> = {
  consumer: {
    label: "CONSUMER",
    style: "border-sky-500/50 bg-[#0c2648] text-sky-300",
  },
  supplier: {
    label: "SUPPLIER",
    style: "border-amber-500/50 bg-[#261a06] text-amber-300",
  },
  worker: {
    label: "WORKER",
    style: "border-emerald-500/50 bg-[#062421] text-emerald-300",
  },
};

export function DashboardShell({
  user,
  apiStatus,
  title,
  subtitle,
  activeSection,
  navItems,
  onSelectNav,
  children,
}: DashboardShellProps) {
  const router = useRouter();
  const badge = ROLE_BADGE[user.role];
  const RoleIcon =
    user.role === "supplier" ? Building2 : user.role === "worker" ? Truck : PackageSearch;

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  };

  return (
    <div className="min-h-screen w-full bg-[#050b18] text-slate-100 flex">
      {/* Solid Blue Ice Left Sidebar */}
      <aside className="hidden md:flex w-64 shrink-0 flex-col border-r border-sky-500/25 bg-[#071326]">
        <div className="flex items-center gap-3 border-b border-sky-500/20 px-5 py-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white p-1">
            <img
              src="/images/ags-logo.png"
              alt="Amazon Goods Services"
              className="h-full w-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-white">Amazon Goods</p>
            <p className="truncate text-[11px] font-medium text-sky-400">
              {user.companyName}
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {navItems.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectNav?.(item.id)}
                className={`flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-xs font-semibold transition ${
                  active
                    ? "bg-[#007CC3] text-white"
                    : "text-slate-300 hover:bg-[#0d2140] hover:text-white"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    active ? "bg-white" : "bg-sky-500/50"
                  }`}
                />
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Connection Mode Status */}
        <div className="m-3 rounded-xl border border-sky-500/25 bg-[#050f20] p-3 text-[11px] space-y-1.5">
          <div className="flex items-center justify-between text-slate-300">
            <span className="flex items-center gap-1.5 font-semibold">
              <Database className="h-3.5 w-3.5 text-sky-400" />
              Database
            </span>
            <span
              className={`font-mono text-[10px] font-bold uppercase ${
                apiStatus?.database === "postgres" ? "text-emerald-400" : "text-amber-300"
              }`}
            >
              {apiStatus?.database === "postgres" ? "PostgreSQL" : "Demo Mode"}
            </span>
          </div>
          <p className="text-[10px] leading-relaxed text-slate-400">
            {apiStatus?.database === "postgres"
              ? "Connected to amazon_goods_services."
              : "Set DATABASE_URL in .env & run npm run db:setup for live PostgreSQL."}
          </p>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Navbar */}
        <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b border-sky-500/25 bg-[#081529] px-5 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-[10px] font-bold tracking-wider ${badge.style}`}
            >
              <RoleIcon className="h-3 w-3" />
              {badge.label}
              {user.workerType ? ` • ${user.workerType.toUpperCase()}` : ""}
            </span>
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-sky-500/25 bg-[#061224] px-2.5 py-1 text-xs font-semibold text-white">
              <ShieldCheck className="h-3.5 w-3.5 text-sky-400" />
              {user.companyName}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="hidden sm:block text-right mr-1">
              <p className="text-xs font-semibold text-white">{user.fullName}</p>
              <p className="text-[11px] text-slate-400">{user.email}</p>
            </div>
            <NotificationBell />
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-[#1e0e18] px-3 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-600 hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-5 sm:p-7 max-w-[1440px] w-full mx-auto space-y-6 pb-24">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">{title}</h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-300">{subtitle}</p>
          </div>

          {children}
        </main>
      </div>

      {/* Floating Shared AI Chatbot across all dashboards */}
      <AiChatbotWidget
        role={user.role}
        workerType={user.workerType}
        companyName={user.companyName}
        geminiLive={apiStatus?.gemini === "live"}
      />
    </div>
  );
}
