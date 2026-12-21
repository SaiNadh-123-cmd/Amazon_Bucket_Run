"use client";

import { CloudSnow, Loader2, ThermometerSnowflake, Wind } from "lucide-react";
import type { WeatherAdvisory } from "@/types/domain";

export function WeatherAdvisoryCard({
  weather,
  loading = false,
}: {
  weather: WeatherAdvisory | null;
  loading?: boolean;
}) {
  if (loading || !weather) {
    return (
      <div className="rounded-2xl border border-sky-400/35 bg-[#07162a] p-4 space-y-2.5 self-start">
        <div className="flex items-center gap-2">
          <ThermometerSnowflake className="h-4 w-4 text-sky-400" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-sky-100">
            Relief Center Weather
          </h3>
        </div>
        <div className="flex items-center gap-2 py-4 text-xs text-sky-300">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Fetching location &amp; relief center temperature...</span>
        </div>
      </div>
    );
  }

  const riskColor =
    weather.roadRisk === "Severe"
      ? "border-rose-500/50 bg-[#2a0c18] text-rose-300"
      : weather.roadRisk === "High"
      ? "border-amber-500/50 bg-[#261b08] text-amber-300"
      : weather.roadRisk === "Moderate"
      ? "border-sky-500/40 bg-[#0b2342] text-sky-300"
      : "border-emerald-500/40 bg-[#06232a] text-emerald-300";

  return (
    <div className="rounded-2xl border border-sky-400/35 bg-[#07162a] p-4 space-y-2.5 self-start">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ThermometerSnowflake className="h-4 w-4 text-sky-400" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-sky-100">
            Winter Weather
          </h3>
        </div>
        <span className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${riskColor}`}>
          {weather.roadRisk} Risk
        </span>
      </div>

      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-2xl font-bold text-white">{weather.temperatureC}°C</p>
          <p className="text-[11px] text-slate-300">
            Feels {weather.feelsLikeC}°C • {weather.location}
          </p>
        </div>
        <div className="space-y-0.5 text-right text-[11px] text-slate-300">
          <p className="flex items-center justify-end gap-1">
            <CloudSnow className="h-3.5 w-3.5 text-sky-300" />
            {weather.condition}
          </p>
          <p className="flex items-center justify-end gap-1">
            <Wind className="h-3.5 w-3.5 text-slate-400" />
            {weather.windKmh} km/h
          </p>
        </div>
      </div>

      <p className="rounded-xl border border-sky-400/25 bg-[#0b1f3a] px-3 py-2 text-[11px] leading-relaxed text-slate-200">
        {weather.advisory}
      </p>
    </div>
  );
}
