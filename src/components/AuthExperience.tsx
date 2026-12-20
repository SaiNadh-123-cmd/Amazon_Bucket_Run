"use client";

import { useEffect, useRef, useState } from "react";
import { Building2, Check, Copy } from "lucide-react";
import { AuthCard, type AuthMode } from "@/components/AuthCard";
import { DemoAccountsDrawer } from "@/components/DemoAccountsDrawer";
import { ViewportSnowTop } from "@/components/SnowAccumulation";
import { SnowfallCanvas } from "@/components/SnowfallCanvas";
import { useToast } from "@/components/ToastProvider";
import type { DemoAccount, FleetRoleKey, UserRole } from "@/types/auth";

export function AuthExperience() {
  const { showToast } = useToast();

  const [mode, setMode] = useState<AuthMode>("signin");
  const [role, setRole] = useState<UserRole>("shelter_recipient");
  const [fleetRoleKey, setFleetRoleKey] = useState<FleetRoleKey>("driver");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [lastFilledAccount, setLastFilledAccount] = useState<DemoAccount | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = true;
    void v.play().catch(() => {});
  }, []);

  const handleCopyDemoCode = async () => {
    try {
      await navigator.clipboard.writeText("988573");
      setCopiedCode(true);
      showToast({
        variant: "info",
        title: "Copied organization code",
        description: "ARO Hub code 988573 copied to clipboard.",
      });
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Ignore clipboard restriction
    }
  };

  const handleAutoFill = (account: DemoAccount) => {
    setMode("signin");
    setRole(account.role);
    if (account.fleetRoleKey) {
      setFleetRoleKey(account.fleetRoleKey);
    }
    setEmail(account.email);
    setPassword(account.password);
    setLastFilledAccount(account);

    showToast({
      variant: "info",
      title: `Auto-filled ${account.label}`,
      description: `${account.email} (${account.badge}) loaded into Sign In.`,
    });
  };

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden">
      {/* Solid dark-navy base behind video — video renders immediately visible (no opacity-0 stall) */}
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 bg-gradient-to-br from-[#040914] via-[#07162a] to-[#051020] pointer-events-none"
      />
      <video
        ref={videoRef}
        aria-hidden="true"
        autoPlay
        loop
        muted
        playsInline
        preload="auto"
        onLoadedMetadata={() => void videoRef.current?.play().catch(() => {})}
        onLoadedData={() => void videoRef.current?.play().catch(() => {})}
        style={{ transform: "translateZ(0)", willChange: "transform" }}
        className="fixed inset-0 w-full h-full object-cover z-0 pointer-events-none opacity-100"
      >
        <source src="/gemini_generated_video_57a0bc0c.mp4" type="video/mp4" />
      </video>

      {/* Readability overlay */}
      <div
        aria-hidden="true"
        className="fixed inset-0 z-10 bg-[#051020]/55 pointer-events-none"
      />

      {/* Mouse-reactive foreground snowfall */}
      <SnowfallCanvas />

      {/* Static snow accumulation along upper viewport edge */}
      <ViewportSnowTop />

      {/* Top-Right Collapsible Demo Credentials Drawer */}
      <DemoAccountsDrawer onAutoFill={handleAutoFill} />

      {/* Static Foreground Content Container */}
      <div className="relative z-30 w-full min-h-screen flex flex-col justify-center">
        <main className="relative z-10 w-full max-w-6xl mx-auto pt-16 pb-8 px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Column: Amazon Relief Operations Showcase */}
            <section
              id="auth-hero-col"
              className="hidden lg:flex lg:col-span-7 flex-col space-y-6 relative"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-x-8 -inset-y-6 z-0 rounded-3xl"
                style={{
                  background:
                    "radial-gradient(ellipse 85% 75% at 32% 38%, rgba(5, 16, 32, 0.88) 0%, rgba(5, 16, 32, 0.58) 60%, rgba(5, 16, 32, 0) 100%)",
                }}
              />

              <div className="relative z-10 flex items-start gap-5">
                <div className="showcase-logo-card w-24 h-24 shrink-0 rounded-2xl flex items-center justify-center p-1.5 overflow-hidden">
                  <img
                    src="/images/ags-logo.png"
                    alt="Amazon Relief Operations Logo"
                    className="w-full h-full object-contain rounded-xl bg-white p-1"
                  />
                </div>
                <div className="space-y-3">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#0a1d37] border border-sky-400/40 shadow-[0_0_16px_rgba(56,189,248,0.16)]">
                    <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                    <span className="text-xs font-medium text-sky-100 drop-shadow-sm">
                      AWS Blanket Run • Amplify + Lambda + DynamoDB
                    </span>
                  </div>
                  <h2 className="text-3xl xl:text-4xl font-extrabold tracking-tight leading-[1.12] text-white drop-shadow-md">
                    AWS Blanket Run
                    <br />
                    <span className="text-[#38bdf8] drop-shadow-md">
                      Atomic Relief Coordination
                    </span>
                  </h2>
                </div>
              </div>

              <p className="relative z-10 text-sm text-slate-200 leading-relaxed max-w-xl drop-shadow-md">
                Turn donated blankets and jackets into verified deliveries. See what each collection point has, what nearby shelters need, and which pickups volunteers have claimed — powered by AWS Amplify, Lambda, and DynamoDB.
              </p>

              <div className="relative z-10 flex items-center gap-3">
                <a
                  href="/dashboard/blanket-run"
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#007CC3] to-cyan-500 px-5 py-2.5 text-xs font-bold text-white shadow-lg shadow-sky-500/30 transition hover:from-[#008be0] hover:to-cyan-400"
                >
                  Open Live AWS Blanket Run →
                </a>
              </div>

              {/* 3 Solid Blue Ice HUD Cards */}
              <div className="relative z-10 grid grid-cols-3 gap-4 pt-2">
                <div className="hud-card rounded-2xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] tracking-[0.12em] uppercase text-sky-100 font-semibold">
                      Blanket Run
                    </span>
                    <span className="font-mono text-[10px] text-emerald-400 font-semibold">
                      Active Ops
                    </span>
                  </div>
                  <svg viewBox="0 0 120 34" className="w-full h-8 overflow-visible" aria-hidden="true">
                    <defs>
                      <linearGradient id="aroSparkGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#10b981" stopOpacity="0.35" />
                        <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    <path
                      d="M0 28 C 22 25, 36 19, 52 21 C 70 23, 86 11, 102 12 L 116 5 L 116 34 L 0 34 Z"
                      fill="url(#aroSparkGrad)"
                    />
                    <path
                      d="M0 28 C 22 25, 36 19, 52 21 C 70 23, 86 11, 102 12 L 116 5"
                      fill="none"
                      stroke="#10b981"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                    <circle cx="116" cy="5" r="3" fill="#34d399" />
                  </svg>
                  <div className="text-[11px] text-slate-300 leading-snug">
                    Corridor routing &amp; shelter relief intake
                  </div>
                </div>
                <div className="hud-card rounded-2xl p-4 flex flex-col justify-between space-y-2">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono text-[10px] tracking-[0.12em] uppercase text-sky-100 font-semibold">
                      Freeze Forecasts
                    </span>
                    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#0e2d52] text-sky-300 border border-sky-400/40">
                      AI Ready
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-300 leading-snug">
                    Cold-snap depletion &amp; manifest dispatch
                  </div>
                  <div className="font-mono text-[10px] text-[#38bdf8] font-semibold">
                    Zero Double-Booking
                  </div>
                </div>
                <div className="hud-card rounded-2xl p-4 flex flex-col justify-between space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] tracking-[0.12em] uppercase text-sky-100 font-semibold">
                      Crisis Triage
                    </span>
                    <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                  </div>
                  <div className="text-[11px] text-slate-300 leading-snug">
                    RBAC portals &amp; live escalation console
                  </div>
                  <div className="font-mono text-[10px] text-emerald-400 font-semibold">
                    Isolated DB
                  </div>
                </div>
              </div>
            </section>

            {/* Right Column: Single Login / Sign Up Card */}
            <section className="lg:col-span-5 w-full max-w-md mx-auto">
              <AuthCard
                mode={mode}
                onModeChange={setMode}
                role={role}
                onRoleChange={setRole}
                fleetRoleKey={fleetRoleKey}
                onFleetRoleChange={setFleetRoleKey}
                email={email}
                onEmailChange={setEmail}
                password={password}
                onPasswordChange={setPassword}
                lastFilledAccount={lastFilledAccount}
                onClearFilledBanner={() => setLastFilledAccount(null)}
              />
            </section>
          </div>
        </main>
      </div>

      {/* Bottom-Right Floating Demo Hub Code Badge */}
      <button
        type="button"
        onClick={handleCopyDemoCode}
        title="Click to copy demo hub code 988573"
        className="fixed bottom-4 right-4 z-40 inline-flex items-center gap-2 rounded-xl border border-sky-400/40 bg-[#081529] px-3 py-2 text-xs text-slate-200 shadow-[0_0_20px_rgba(56,189,248,0.2)] transition hover:border-sky-300/70 hover:bg-[#0b1f3a]"
      >
        <Building2 className="h-3.5 w-3.5 text-sky-400 shrink-0" />
        <span className="font-medium">
          Demo Hub: <strong className="text-white">ARO</strong>
          <span className="mx-1.5 text-slate-500">|</span>
          Code: <strong className="font-mono text-sky-300">988573</strong>
        </span>
        {copiedCode ? (
          <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
        ) : (
          <Copy className="h-3.5 w-3.5 text-slate-400 shrink-0" />
        )}
      </button>
    </div>
  );
}
