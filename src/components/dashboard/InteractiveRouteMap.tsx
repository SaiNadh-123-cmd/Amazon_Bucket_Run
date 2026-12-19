"use client";

import { MapPin, Navigation, Sparkles } from "lucide-react";
import type { ReroutePlan } from "@/types/domain";

interface InteractiveRouteMapProps {
  embedUrl: string | null;
  destination: string;
  vehicleCode?: string;
  eta?: string | null;
  reroute?: ReroutePlan | null;
  isDemoMode: boolean;
}

export function InteractiveRouteMap({
  embedUrl,
  destination,
  vehicleCode = "AGS-TRK-104",
  eta = "28 mins",
  reroute,
  isDemoMode,
}: InteractiveRouteMapProps) {
  return (
    <div className="overflow-hidden rounded-2xl border border-sky-400/35 bg-[#061224]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-500/25 bg-[#0b1f3a] px-4 py-2.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-white">
          <Navigation className="h-3.5 w-3.5 text-sky-400" />
          <span>Live Route Tracker — {vehicleCode}</span>
        </div>
        <span className="rounded-md border border-sky-400/30 bg-[#061224] px-2 py-0.5 font-mono text-[10px] text-sky-300">
          {isDemoMode ? "Demo Mode (Add MAPS_API_KEY in .env)" : "Live Maps API"}
        </span>
      </div>

      {embedUrl ? (
        <iframe
          src={embedUrl}
          title="Live Delivery Route Map"
          className="h-60 w-full border-0"
          loading="lazy"
        />
      ) : (
        <div className="relative h-60 w-full bg-[#051020] p-4">
          {/* Clean Blue Ice SVG telemetry route diagram */}
          <svg viewBox="0 0 600 190" className="h-full w-full" aria-label="Route corridor diagram">
            <defs>
              <linearGradient id="routeActive" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#38bdf8" />
                <stop offset="100%" stopColor="#10b981" />
              </linearGradient>
            </defs>
            {/* Subtle contour grid */}
            <path
              d="M0 40 H600 M0 95 H600 M0 150 H600 M120 0 V190 M240 0 V190 M360 0 V190 M480 0 V190"
              stroke="rgba(56,189,248,0.12)"
              strokeWidth="1"
            />
            {/* Original icy highway path */}
            <path
              d="M60 135 C 165 135, 225 48, 345 55 C 430 60, 480 95, 540 82"
              fill="none"
              stroke={reroute ? "rgba(244,63,94,0.65)" : "url(#routeActive)"}
              strokeWidth={reroute ? "3" : "4"}
              strokeDasharray={reroute ? "6 6" : "0"}
            />
            {/* AI Recommended Safe Bypass */}
            {reroute && (
              <path
                d="M60 135 C 175 155, 290 150, 395 128 C 460 115, 505 95, 540 82"
                fill="none"
                stroke="#10b981"
                strokeWidth="4.5"
                strokeLinecap="round"
              />
            )}
            {/* Depot Hub */}
            <circle cx="60" cy="135" r="8" fill="#0b1f3a" stroke="#38bdf8" strokeWidth="3" />
            <text x="60" y="162" textAnchor="middle" fill="#cbd5e1" fontSize="11" fontWeight="600">
              AGS Depot
            </text>
            {/* Black-ice hazard zone */}
            <circle cx="305" cy="60" r="22" fill="rgba(245,158,11,0.18)" stroke="#f59e0b" strokeWidth="1.5" strokeDasharray="3 3" />
            <text x="305" y="28" textAnchor="middle" fill="#fbbf24" fontSize="10" fontWeight="600">
              I-90 Ice Zone (-3.4°C)
            </text>
            {/* Live Truck marker */}
            <circle cx={reroute ? "295" : "220"} cy={reroute ? "144" : "88"} r="7" fill="#38bdf8" />
            <circle cx={reroute ? "295" : "220"} cy={reroute ? "144" : "88"} r="13" fill="none" stroke="#38bdf8" strokeOpacity="0.45" strokeWidth="2" />
            {/* Destination Pin */}
            <circle cx="540" cy="82" r="8" fill="#10b981" stroke="#051020" strokeWidth="2" />
            <text x="516" y="110" textAnchor="middle" fill="#e2e8f0" fontSize="11" fontWeight="600">
              Destination
            </text>
          </svg>

          <div className="absolute bottom-3 left-4 right-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-500/30 bg-[#0b1f3a] px-3 py-2 text-[11px]">
            <span className="flex items-center gap-1.5 text-slate-200 truncate">
              <MapPin className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
              {destination}
            </span>
            <span className="font-mono font-semibold text-sky-300 shrink-0">
              {reroute ? `AI Route ETA: ${reroute.etaMinutesNew} mins` : `ETA: ${eta ?? "Pending"}`}
            </span>
          </div>
        </div>
      )}

      {reroute && (
        <div className="border-t border-emerald-500/30 bg-[#06232a] px-4 py-3 text-xs text-emerald-100">
          <div className="flex items-center gap-1.5 font-semibold text-emerald-300">
            <Sparkles className="h-3.5 w-3.5" />
            AI Reroute Active: {reroute.recommendedRoute} (-{reroute.riskReductionPct}% risk)
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-200">
            {reroute.rationale}
          </p>
        </div>
      )}
    </div>
  );
}
