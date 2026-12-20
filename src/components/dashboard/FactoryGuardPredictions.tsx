"use client";

import dynamic from "next/dynamic";
import { useState, type ComponentType, type DragEvent } from "react";
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  Globe,
  Loader2,
  UploadCloud,
} from "lucide-react";
import { useToast } from "@/components/ToastProvider";

// Dynamically load react-plotly.js strictly client-side (no SSR)
const Plot = dynamic(() => import("react-plotly.js"), {
  ssr: false,
  loading: () => (
    <div className="flex h-64 items-center justify-center rounded-xl border border-sky-400/20 bg-[#050f20] text-xs text-sky-300">
      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
      Loading interactive 3D plot...
    </div>
  ),
}) as ComponentType<{
  data: Record<string, unknown>[];
  layout: Record<string, unknown>;
  config?: Record<string, unknown>;
  style?: React.CSSProperties;
  useResizeHandler?: boolean;
}>;

interface FactoryGuardPredictionsProps {
  variant: "hub" | "shelter";
  onQuickDispatch?: (title: string) => void;
}

export function FactoryGuardPredictions({
  variant,
  onQuickDispatch,
}: FactoryGuardPredictionsProps) {
  const { showToast } = useToast();
  const [mode, setMode] = useState<"live" | "csv">("live");
  const [csvRows, setCsvRows] = useState<number>(0);
  const [dragging, setDragging] = useState(false);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    setCsvRows(Math.max(0, lines.length - 1));
    setMode("csv");
    showToast({
      variant: "success",
      title: "CSV Dataset Ingested",
      description: `Loaded ${Math.max(0, lines.length - 1)} historical rows into 3D forecasting engine.`,
    });
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    void handleFile(e.dataTransfer.files?.[0]);
  };

  const kpis =
    variant === "hub"
      ? [
          { code: "01 //", label: "20-Day Projected Demand", value: "+38.4%", sub: "Cold-snap surge forecast", accent: "text-sky-300" },
          { code: "02 //", label: "Required vs Active Drivers", value: "6 / 5", sub: "1 standby driver advised", accent: "text-amber-300" },
          { code: "03 //", label: "Dispatch Run-Rate", value: "84.2%", sub: "Fleet utilization index", accent: "text-emerald-300" },
          { code: "04 //", label: "Cost-per-Kit / SLA", value: "$14.20", sub: "28m avg response SLA", accent: "text-cyan-300" },
        ]
      : [
          { code: "01 //", label: "20-Day Shelter Need", value: "420 Kits", sub: "+29% overnight surge", accent: "text-sky-300" },
          { code: "02 //", label: "Nearby Active Hubs", value: "3 Hubs", sub: "BFI4 nearest (11.4 km)", accent: "text-emerald-300" },
          { code: "03 //", label: "On-Time Fill Rate", value: "91.8%", sub: "Last 14 winter missions", accent: "text-cyan-300" },
          { code: "04 //", label: "Avg Inbound ETA", value: "~26 mins", sub: "At 30 km/h snow speed", accent: "text-amber-300" },
        ];

  const actions = [
    {
      step: "STEP 01",
      priority: "CRITICAL",
      title: "Pre-stage 80 Blanket Bundles on I-90 East",
      detail: "Sub-zero wind chill forecast increases overnight demand in North Bend & Snoqualmie.",
    },
    {
      step: "STEP 02",
      priority: "CRITICAL",
      title: "Prioritize ARO-TRK-03 Heater & Chain Repair",
      detail: "Restore Truck 3 to Optimal before peak evening shift to prevent queue spillover.",
    },
    {
      step: "STEP 03",
      priority: "MEDIUM",
      title: "Rebalance Thermal Outerwear Allocation (+22%)",
      detail: "Shift reserve crates from low-risk urban zones to elevated alpine shelters.",
    },
    {
      step: "STEP 04",
      priority: "MEDIUM",
      title: "Activate Round-Trip Driver 2 Standby Window",
      detail: "Maintain zero double-booking while Driver 1 executes return legs.",
    },
  ];

  return (
    <section className="space-y-4">
      {/* Header + Dual Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-400/35 bg-[#07162a] p-4">
        <div>
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-sky-400" />
            {variant === "hub"
              ? "Volunteer Hub Predictions Panel (3D Analytics)"
              : "Partner Shelter Predictions Panel (3D Analytics)"}
          </h2>
          <p className="text-[11px] text-slate-300">
            Interactive 2D + mouse-rotatable 3D Plotly forecasts (hover, orbit rotate, zoom)
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-sky-400/30 bg-[#050f20] p-1">
          <button
            type="button"
            onClick={() => setMode("live")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold transition ${
              mode === "live" ? "bg-[#007CC3] text-white" : "text-slate-300 hover:text-white"
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            Live Location &amp; 20-Day Forecast
          </button>
          <button
            type="button"
            onClick={() => setMode("csv")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold transition ${
              mode === "csv" ? "bg-[#007CC3] text-white" : "text-slate-300 hover:text-white"
            }`}
          >
            <UploadCloud className="h-3.5 w-3.5" />
            CSV Upload &amp; Data Analytics
          </button>
        </div>
      </div>

      {mode === "csv" && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-dashed p-4 transition ${
            dragging ? "border-sky-300 bg-[#0d2a4f]" : "border-sky-400/40 bg-[#07162a]"
          }`}
        >
          <div>
            <p className="text-xs font-bold text-white">
              Historical Relief CSV Ingestion {csvRows > 0 ? `(${csvRows} rows active)` : ""}
            </p>
            <p className="text-[11px] text-slate-300">
              Drag &amp; drop a CSV dataset to recalibrate 3D demand surge surfaces and risk tables.
            </p>
          </div>
          <label className="cursor-pointer rounded-xl bg-[#007CC3] px-4 py-2 text-xs font-semibold text-white hover:bg-[#008be0]">
            Upload CSV
            <input
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => void handleFile(e.target.files?.[0])}
            />
          </label>
        </div>
      )}

      {/* Top 4 Numbered KPI Cards */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((k) => (
          <div
            key={k.code}
            className="rounded-2xl border border-sky-400/35 bg-[#07162a] p-4 space-y-1"
          >
            <span className="font-mono text-[10px] font-bold tracking-widest text-slate-400">
              {k.code}
            </span>
            <p className="text-xs font-semibold text-slate-200">{k.label}</p>
            <p className={`text-2xl font-extrabold ${k.accent}`}>{k.value}</p>
            <p className="text-[11px] text-slate-400">{k.sub}</p>
          </div>
        ))}
      </div>

      {/* Interactive 3D Plotly Charts */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-sky-400/35 bg-[#07162a] p-4 space-y-2">
          <p className="text-xs font-bold text-white flex items-center gap-1.5">
            <Activity className="h-3.5 w-3.5 text-sky-400" />
            3D Demand Surge Surface (Zone × Category × Increase %)
          </p>
          <Plot
            data={[
              {
                type: "surface",
                z: [
                  [18, 24, 38, 42],
                  [22, 31, 46, 51],
                  [14, 19, 29, 34],
                  [28, 36, 52, 61],
                ],
                x: ["Blankets", "Outerwear", "First-Aid", "Heaters"],
                y: ["North Bend", "Snoqualmie", "Issaquah", "Alpine Pass"],
                colorscale: "YlGnBu",
              },
            ]}
            layout={{
              autosize: true,
              height: 290,
              margin: { l: 0, r: 0, b: 0, t: 10 },
              paper_bgcolor: "#050f20",
              font: { color: "#cbd5e1", size: 10 },
              scene: {
                xaxis: { title: "Category", color: "#94a3b8" },
                yaxis: { title: "Zone", color: "#94a3b8" },
                zaxis: { title: "Surge %", color: "#94a3b8" },
              },
            }}
            config={{ displayModeBar: false, responsive: true }}
            style={{ width: "100%", height: "290px" }}
            useResizeHandler
          />
        </div>

        <div className="rounded-2xl border border-sky-400/35 bg-[#07162a] p-4 space-y-2">
          <p className="text-xs font-bold text-white">
            3D Shelter Urgency &amp; Proximity Scatter (Distance × Unmet × Risk)
          </p>
          <Plot
            data={[
              {
                type: "scatter3d",
                mode: "markers+text",
                x: [8.4, 19.2, 27.6, 12.1, 34.0],
                y: [18, 42, 65, 24, 58],
                z: [40, 74, 92, 51, 86],
                text: ["Issaquah", "North Bend", "Snoqualmie", "Bellevue", "Alpine Ridge"],
                textposition: "top center",
                marker: {
                  size: 8,
                  color: [40, 74, 92, 51, 86],
                  colorscale: "Turbo",
                  opacity: 0.92,
                },
              },
            ]}
            layout={{
              autosize: true,
              height: 290,
              margin: { l: 0, r: 0, b: 0, t: 10 },
              paper_bgcolor: "#050f20",
              font: { color: "#cbd5e1", size: 10 },
              scene: {
                xaxis: { title: "Distance (km)", color: "#94a3b8" },
                yaxis: { title: "Unmet Units", color: "#94a3b8" },
                zaxis: { title: "Surge Risk", color: "#94a3b8" },
              },
            }}
            config={{ displayModeBar: false, responsive: true }}
            style={{ width: "100%", height: "290px" }}
            useResizeHandler
          />
        </div>
      </div>

      {/* 2D Demand Bar + Category Donut */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-2xl border border-sky-400/35 bg-[#07162a] p-4 space-y-2">
          <p className="text-xs font-bold text-white">20-Day Demand vs Hub Capacity</p>
          <Plot
            data={[
              {
                type: "bar",
                name: "Projected Demand",
                x: ["Day 1-5", "Day 6-10", "Day 11-15", "Day 16-20"],
                y: [110, 148, 172, 136],
                marker: { color: "#38bdf8" },
              },
              {
                type: "bar",
                name: "Current Capacity",
                x: ["Day 1-5", "Day 6-10", "Day 11-15", "Day 16-20"],
                y: [130, 130, 150, 150],
                marker: { color: "#10b981" },
              },
            ]}
            layout={{
              barmode: "group",
              autosize: true,
              height: 220,
              margin: { l: 36, r: 16, b: 32, t: 10 },
              paper_bgcolor: "#050f20",
              plot_bgcolor: "#050f20",
              font: { color: "#cbd5e1", size: 10 },
              legend: { orientation: "h", y: -0.22 },
            }}
            config={{ displayModeBar: false, responsive: true }}
            style={{ width: "100%", height: "220px" }}
            useResizeHandler
          />
        </div>

        <div className="rounded-2xl border border-sky-400/35 bg-[#07162a] p-4 space-y-2">
          <p className="text-xs font-bold text-white">Resource Allocation</p>
          <Plot
            data={[
              {
                type: "pie",
                hole: 0.56,
                labels: ["Blankets", "Outerwear", "First-Aid", "Heaters"],
                values: [44, 24, 18, 14],
                marker: { colors: ["#38bdf8", "#0ea5e9", "#10b981", "#f59e0b"] },
              },
            ]}
            layout={{
              autosize: true,
              height: 220,
              margin: { l: 10, r: 10, b: 10, t: 10 },
              paper_bgcolor: "#050f20",
              font: { color: "#cbd5e1", size: 10 },
              showlegend: true,
              legend: { orientation: "h", y: -0.1 },
            }}
            config={{ displayModeBar: false, responsive: true }}
            style={{ width: "100%", height: "220px" }}
            useResizeHandler
          />
        </div>
      </div>

      {/* AI Recommended Actions */}
      <div className="grid gap-3 md:grid-cols-2">
        {actions.map((a) => (
          <div
            key={a.step}
            className="rounded-2xl border border-sky-400/30 bg-[#07162a] p-3.5 flex items-start justify-between gap-3"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] font-bold text-sky-400">{a.step}</span>
                <span
                  className={`rounded px-1.5 py-0.5 font-mono text-[9.5px] font-bold ${
                    a.priority === "CRITICAL"
                      ? "bg-[#2a0c18] text-rose-300 border border-rose-500/40"
                      : "bg-[#261a06] text-amber-300 border border-amber-500/40"
                  }`}
                >
                  {a.priority}
                </span>
              </div>
              <p className="text-xs font-bold text-white">{a.title}</p>
              <p className="text-[11px] text-slate-300">{a.detail}</p>
            </div>
            {onQuickDispatch && (
              <button
                type="button"
                onClick={() => onQuickDispatch(a.title)}
                className="shrink-0 inline-flex items-center gap-1 rounded-xl bg-[#007CC3] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#008be0]"
              >
                Dispatch
                <ArrowUpRight className="h-3 w-3" />
              </button>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
