"use client";

import { useEffect, useState, type DragEvent } from "react";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Loader2,
  Sparkles,
  UploadCloud,
} from "lucide-react";
import type { ReliefForecastReport } from "@/types/domain";

export function PredictiveReliefForecast() {
  const [report, setReport] = useState<ReliefForecastReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [dragging, setDragging] = useState(false);

  const runForecast = async (csvText?: string) => {
    setLoading(true);
    try {
      const res = await fetch("/api/hub/forecast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csvText: csvText ?? "" }),
      });
      if (!res.ok) return;
      const json = await res.json();
      setReport(json.report);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void runForecast();
  }, []);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    await runForecast(text);
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    void handleFile(e.dataTransfer.files?.[0]);
  };

  return (
    <div className="space-y-4">
      {/* Drag-and-Drop CSV Ingestion Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl border-2 border-dashed p-5 transition ${
          dragging
            ? "border-sky-300 bg-[#0d2a4f]"
            : "border-sky-400/40 bg-[#07162a]"
        }`}
      >
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-sky-400/40 bg-[#0b1f3a] text-sky-300">
            <UploadCloud className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-white">
              Historical Relief CSV Ingestion
            </h2>
            <p className="text-xs text-slate-300">
              Drag &amp; drop CSV (relief_funds, distributed_units, complaints, regional_gdp, birth_index) to refine AI forecasts.
            </p>
          </div>
        </div>

        <label className="cursor-pointer rounded-xl bg-[#007CC3] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#008be0]">
          Upload CSV
          <input
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => void handleFile(e.target.files?.[0])}
          />
        </label>
      </div>

      {loading || !report ? (
        <div className="flex items-center justify-center rounded-2xl border border-sky-400/35 bg-[#07162a] p-10 text-sm text-sky-200">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Generating Predictive Relief Forecast...
        </div>
      ) : (
        <>
          {/* Summary Banner */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-sky-400/35 bg-[#07162a] px-4 py-3">
            <p className="flex items-center gap-2 text-xs text-slate-200">
              <Sparkles className="h-4 w-4 text-sky-400 shrink-0" />
              {report.summary}
            </p>
            <span className="rounded-md border border-sky-400/35 bg-[#0b1f3a] px-2.5 py-0.5 font-mono text-[10px] font-bold text-sky-300">
              {report.hasCsvDataset
                ? `${report.datasetRowCount} CSV Rows Loaded`
                : "Live Baseline"}
            </span>
          </div>

          {/* 3 High-Contrast 3D-Style Analytics Charts */}
          <div className="grid gap-4 lg:grid-cols-3 items-start">
            {/* 1. 3D Isometric Bar Chart: Projected vs Actual Depletion */}
            <div className="rounded-2xl border border-sky-400/35 bg-[#07162a] p-4 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-sky-200">
                Projected vs. Actual Depletion (3D)
              </h3>
              <svg viewBox="0 0 320 190" className="w-full h-44" aria-label="3D depletion bar chart">
                <line x1="20" y1="158" x2="305" y2="158" stroke="#38bdf8" strokeOpacity="0.35" />
                {report.depletionBars.map((bar, i) => {
                  const x = 32 + i * 56;
                  const pH = Math.max(12, bar.projected * 1.2);
                  const aH = Math.max(12, bar.actual * 1.2);
                  return (
                    <g key={bar.label}>
                      {/* Projected 3D Bar */}
                      <rect x={x} y={158 - pH} width="16" height={pH} fill="#0284c7" />
                      <polygon
                        points={`${x},${158 - pH} ${x + 6},${152 - pH} ${x + 22},${152 - pH} ${x + 16},${158 - pH}`}
                        fill="#38bdf8"
                      />
                      <polygon
                        points={`${x + 16},${158 - pH} ${x + 22},${152 - pH} ${x + 22},152 ${x + 16},158`}
                        fill="#0369a1"
                      />
                      {/* Actual 3D Bar */}
                      <rect x={x + 19} y={158 - aH} width="16" height={aH} fill="#10b981" />
                      <polygon
                        points={`${x + 19},${158 - aH} ${x + 25},${152 - aH} ${x + 41},${152 - aH} ${x + 35},${158 - aH}`}
                        fill="#6ee7b7"
                      />
                      <polygon
                        points={`${x + 35},${158 - aH} ${x + 41},${152 - aH} ${x + 41},152 ${x + 35},158`}
                        fill="#047857"
                      />
                      <text x={x + 18} y="176" textAnchor="middle" fill="#cbd5e1" fontSize="8.5">
                        {bar.label.slice(0, 8)}
                      </text>
                    </g>
                  );
                })}
              </svg>
              <div className="flex items-center gap-4 text-[10px] text-slate-300">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm bg-sky-400" /> Projected
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" /> Actual
                </span>
              </div>
            </div>

            {/* 2. Volumetric Donut Plot: Resource Allocation Efficiency Index */}
            <div className="rounded-2xl border border-sky-400/35 bg-[#07162a] p-4 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-sky-200">
                Allocation Efficiency Index
              </h3>
              <div className="flex items-center justify-center py-1">
                <svg viewBox="0 0 180 180" className="w-40 h-40">
                  <defs>
                    <linearGradient id="aroDonutGrad" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#38bdf8" />
                      <stop offset="100%" stopColor="#10b981" />
                    </linearGradient>
                  </defs>
                  {/* 3D shadow rim */}
                  <circle cx="90" cy="98" r="62" fill="none" stroke="#050b18" strokeWidth="22" />
                  {/* Track */}
                  <circle cx="90" cy="90" r="62" fill="none" stroke="#102542" strokeWidth="20" />
                  {/* Active Arc */}
                  <circle
                    cx="90"
                    cy="90"
                    r="62"
                    fill="none"
                    stroke="url(#aroDonutGrad)"
                    strokeWidth="20"
                    strokeLinecap="round"
                    strokeDasharray={`${(report.efficiencyIndex / 100) * 389.5} 389.5`}
                    transform="rotate(-90 90 90)"
                  />
                  <text x="90" y="88" textAnchor="middle" fill="#ffffff" fontSize="30" fontWeight="800">
                    {report.efficiencyIndex}%
                  </text>
                  <text x="90" y="109" textAnchor="middle" fill="#93c5fd" fontSize="10" fontWeight="600">
                    EFFICIENCY
                  </text>
                </svg>
              </div>
              <p className="text-center text-[11px] text-slate-300">
                Combined timeliness, fleet readiness &amp; stock turnover score.
              </p>
            </div>

            {/* 3. Multi-factor Demand Forecasting Curves */}
            <div className="rounded-2xl border border-sky-400/35 bg-[#07162a] p-4 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-sky-200">
                Multi-Factor Demand Curves
              </h3>
              <svg viewBox="0 0 320 190" className="w-full h-44" aria-label="Demand forecast curves">
                {[40, 80, 120, 155].map((y) => (
                  <line key={y} x1="22" y1={y} x2="305" y2={y} stroke="#38bdf8" strokeOpacity="0.16" />
                ))}
                {/* Weather Severity */}
                <polyline
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="3"
                  points={report.demandCurve
                    .map((p, i) => `${30 + i * 66},${160 - p.weatherIndex * 1.25}`)
                    .join(" ")}
                />
                {/* Economic Indicator */}
                <polyline
                  fill="none"
                  stroke="#f59e0b"
                  strokeWidth="2.5"
                  strokeDasharray="5 4"
                  points={report.demandCurve
                    .map((p, i) => `${30 + i * 66},${160 - p.economicIndex * 1.25}`)
                    .join(" ")}
                />
                {/* Projected Demand */}
                <polyline
                  fill="none"
                  stroke="#10b981"
                  strokeWidth="3.5"
                  points={report.demandCurve
                    .map((p, i) => `${30 + i * 66},${160 - p.projectedDemand * 1.25}`)
                    .join(" ")}
                />
                {report.demandCurve.map((p, i) => (
                  <text key={p.period} x={30 + i * 66} y="178" textAnchor="middle" fill="#cbd5e1" fontSize="9">
                    {p.period}
                  </text>
                ))}
              </svg>
              <div className="flex flex-wrap items-center gap-3 text-[10px] text-slate-300">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" /> Demand
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-sky-400" /> Weather
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-amber-400" /> Economic
                </span>
              </div>
            </div>
          </div>

          {/* Corridor Directives & Efficiency / Loss Audit */}
          <div className="grid gap-4 lg:grid-cols-2 items-start">
            <div className="rounded-2xl border border-sky-400/35 bg-[#07162a] p-4 space-y-2.5">
              <h3 className="text-sm font-bold text-white">
                Relief Funds &amp; Bundle Directives
              </h3>
              {report.directives.map((d) => (
                <div
                  key={d.corridor}
                  className="rounded-xl border border-sky-400/25 bg-[#0b1f3a] p-3 flex items-start justify-between gap-3"
                >
                  <div>
                    <p className="text-xs font-bold text-white">{d.corridor}</p>
                    <p className="mt-0.5 text-[11px] text-slate-300">{d.reason}</p>
                  </div>
                  <span
                    className={`shrink-0 inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold ${
                      d.action === "Increase"
                        ? "border-emerald-500/45 bg-[#06232a] text-emerald-300"
                        : d.action === "Decrease"
                        ? "border-amber-500/45 bg-[#261a06] text-amber-300"
                        : "border-sky-400/40 bg-[#07162a] text-sky-300"
                    }`}
                  >
                    {d.action === "Increase" && <ArrowUpRight className="h-3 w-3" />}
                    {d.action === "Decrease" && <ArrowDownRight className="h-3 w-3" />}
                    {d.action} ({d.fundsChangePct >= 0 ? "+" : ""}
                    {d.fundsChangePct}% $)
                  </span>
                </div>
              ))}
            </div>

            <div className="rounded-2xl border border-sky-400/35 bg-[#07162a] p-4 space-y-2.5">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-400" />
                Efficiency &amp; Loss Audit
              </h3>
              {report.bottlenecks.map((b) => (
                <div
                  key={b.area}
                  className="rounded-xl border border-sky-400/25 bg-[#0b1f3a] p-3 space-y-1"
                >
                  <p className="text-xs font-bold text-white">{b.area}</p>
                  <p className="text-[11px] text-amber-200">{b.impact}</p>
                  <p className="text-[11px] text-emerald-300">
                    Action: {b.correctiveAction}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
