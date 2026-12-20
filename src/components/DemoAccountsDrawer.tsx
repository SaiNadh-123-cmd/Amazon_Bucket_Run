"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Building2,
  Check,
  Copy,
  KeyRound,
  Package,
  PackageSearch,
  ShieldCheck,
  Sparkles,
  Truck,
  Wrench,
  X,
} from "lucide-react";
import { DEMO_ACCOUNTS } from "@/lib/demo-accounts";
import { PillSnowCap } from "@/components/SnowAccumulation";
import type { DemoAccount } from "@/types/auth";

interface DemoAccountsDrawerProps {
  onAutoFill: (account: DemoAccount) => void;
}

function getAccountIcon(account: DemoAccount) {
  if (account.role === "shelter_recipient") return PackageSearch;
  if (account.role === "volunteer_donor") return Building2;
  if (account.fleetRoleKey === "maintainer") return Wrench;
  if (account.fleetRoleKey === "distributor") return Package;
  return Truck;
}

function getBadgeStyle(account: DemoAccount) {
  if (account.role === "shelter_recipient")
    return "border-sky-800 bg-sky-950 text-sky-300";
  if (account.role === "volunteer_donor")
    return "border-amber-800 bg-amber-950 text-amber-300";
  if (account.fleetRoleKey === "maintainer")
    return "border-violet-800 bg-violet-950 text-violet-300";
  if (account.fleetRoleKey === "distributor")
    return "border-cyan-800 bg-cyan-950 text-cyan-300";
  return "border-emerald-800 bg-emerald-950 text-emerald-300";
}

export function DemoAccountsDrawer({ onAutoFill }: DemoAccountsDrawerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsOpen(false);
    };
    if (isOpen) {
      window.addEventListener("keydown", onKeyDown);
    }
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen]);

  const workerAccounts = DEMO_ACCOUNTS.filter((a) => a.category === "fleet");
  const portalAccounts = DEMO_ACCOUNTS.filter((a) => a.category === "portal");

  const handleCopy = async (account: DemoAccount) => {
    try {
      await navigator.clipboard.writeText(
        `Email: ${account.email}\nPassword: ${account.password}`
      );
      setCopiedId(account.id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Clipboard API may be unavailable in restricted contexts.
    }
  };

  const renderCard = (account: DemoAccount) => {
    const Icon = getAccountIcon(account);
    const isCopied = copiedId === account.id;

    return (
      <div
        key={account.id}
        className="group rounded-xl border border-slate-800 bg-[#0e131f] p-3 transition-all duration-200 hover:border-sky-500/40"
      >
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-[#060911] text-sky-300">
            <Icon className="h-3.5 w-3.5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="text-[13px] font-semibold text-white truncate">
                {account.fullName}
              </p>
              <span
                className={`inline-flex items-center rounded-full border px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide ${getBadgeStyle(
                  account
                )}`}
              >
                {account.badge}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-400 leading-snug line-clamp-1">
              {account.description}
            </p>
          </div>
        </div>

        <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#05070b] px-2.5 py-1.5 font-mono text-[10.5px]">
          <span className="truncate text-slate-300">{account.email}</span>
          <span className="shrink-0 text-slate-400">{account.password}</span>
        </div>

        <div className="mt-2 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              onAutoFill(account);
              setIsOpen(false);
            }}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-sky-500 active:scale-[0.99]"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Auto-Fill
          </button>
          <button
            type="button"
            onClick={() => handleCopy(account)}
            title="Copy credentials"
            aria-label={`Copy credentials for ${account.label}`}
            className="flex h-7 w-7 items-center justify-center rounded-xl border border-slate-700 bg-[#060911] text-slate-400 transition hover:border-sky-500/40 hover:bg-slate-800 hover:text-white"
          >
            {isCopied ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Floating Collapsed Toggle Button (Top-Right Corner) */}
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        aria-expanded={isOpen}
        aria-controls="demo-accounts-drawer"
        className="fixed right-5 top-6 z-40 inline-flex items-center gap-2 rounded-full border border-slate-200/60 bg-white/90 px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-lg backdrop-blur-xl transition-all duration-200 hover:border-blue-300/70 hover:bg-blue-50 hover:text-blue-700 hover:shadow-blue-200/40 active:scale-[0.98]"
      >
        <PillSnowCap />
        <KeyRound className="h-3.5 w-3.5 text-amber-500" />
        <span>Demo Accounts</span>
        <span className="ml-0.5 rounded-full bg-blue-100 px-1.5 py-0.5 font-mono text-[10px] text-blue-700">
          {DEMO_ACCOUNTS.length}
        </span>
      </button>

      {/* Slide-out Solid Black Panel */}
      <AnimatePresence>
        {isOpen && (
          <>
            <motion.div
              key="drawer-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setIsOpen(false)}
              className="fixed inset-0 z-50 bg-black/60"
            />

            <motion.aside
              key="drawer-panel"
              id="demo-accounts-drawer"
              role="dialog"
              aria-modal="true"
              aria-label="Demo Accounts"
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 280 }}
              className="fixed right-0 top-0 z-50 flex h-full w-full max-w-[390px] flex-col border-l border-slate-800 bg-[#05070b] shadow-2xl"
            >
              <div className="flex items-start justify-between border-b border-slate-800 px-5 py-4">
                <div>
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-sky-400" />
                    <h2 className="text-sm font-semibold text-white">Demo Accounts</h2>
                  </div>
                  <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                    Click <strong className="text-white">Auto-Fill</strong> to
                    populate the Sign In form instantly.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Close demo accounts drawer"
                  className="rounded-xl p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
                <section>
                  <div className="mb-2 flex items-center justify-between px-1">
                    <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                      Fleet Operations Roles
                    </h3>
                    <span className="font-mono text-[10px] text-emerald-400">
                      {workerAccounts.length}
                    </span>
                  </div>
                  <div className="space-y-2">{workerAccounts.map(renderCard)}</div>
                </section>

                <section>
                  <div className="mb-2 flex items-center justify-between px-1">
                    <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                      Shelter &amp; Volunteer Hub
                    </h3>
                    <span className="font-mono text-[10px] text-sky-400">
                      {portalAccounts.length}
                    </span>
                  </div>
                  <div className="space-y-2">{portalAccounts.map(renderCard)}</div>
                </section>
              </div>

              <div className="flex items-center justify-between border-t border-slate-800 px-5 py-3 text-[11px] text-slate-400">
                <span>Press Esc to close</span>
                <span className="font-mono text-slate-300">
                  {DEMO_ACCOUNTS.length} Accounts
                </span>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
