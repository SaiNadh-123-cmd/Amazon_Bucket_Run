"use client";

import { CloudSnow, ThermometerSnowflake, Wind } from "lucide-react";
import type { WeatherAdvisory } from "@/types/domain";

export function WeatherAdvisoryCard({ weather }: { weather: WeatherAdvisory }) {
  const riskColor =
    weather.roadRisk === "Severe"
      ? "border-rose-500/50 bg-[#2a0c18] text-rose-300"
      : weather.roadRisk === "High"
      ? "border-amber-500/50 bg-[#261b08] text-amber-300"
      : weather.roadRisk === "Moderate"
      ? "border-sky-500/40 bg-[#0b2342] text-sky-300"
      : "border-emerald-500/40 bg-[#06232a] text-emerald-300";

  return (
    <div className="hud-card rounded-2xl p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ThermometerSnowflake className="h-4 w-4 text-sky-400" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-sky-100">
            Winter Weather Advisory
          </h3>
        </div>
        <span className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${riskColor}`}>
          {weather.roadRisk} Risk
        </span>
      </div>

      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-3xl font-bold text-white">{weather.temperatureC}°C</p>
          <p className="text-xs text-slate-300">
            Feels like {weather.feelsLikeC}°C • {weather.location}
          </p>
        </div>
        <div className="space-y-1 text-right text-xs text-slate-300">
          <p className="flex items-center justify-end gap-1.5">
            <CloudSnow className="h-3.5 w-3.5 text-sky-300" />
            {weather.condition}
          </p>
          <p className="flex items-center justify-end gap-1.5">
            <Wind className="h-3.5 w-3.5 text-slate-400" />
            {weather.windKmh} km/h wind
          </p>
        </div>
      </div>

      <p className="rounded-xl border border-sky-500/25 bg-[#061224] px-3 py-2 text-xs leading-relaxed text-slate-200">
        {weather.advisory}
      </p>

      {weather.isDemoMode && (
        <p className="font-mono text-[10px] text-amber-300/90">
          Demo Mode (Add TEMPERATURE_API_KEY in .env)
        </p>
      )}
    </div>
  );
}
