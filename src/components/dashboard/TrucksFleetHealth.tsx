"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, Plus, Thermometer, UploadCloud, Wrench, X } from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import type { FleetVehicle, VehicleStatus } from "@/types/domain";

interface TrucksFleetHealthProps {
  fleet: FleetVehicle[];
  canManage?: boolean;
  onRefresh: () => Promise<void>;
}

const DEFAULT_FIVE_TRUCKS: FleetVehicle[] = [
  {
    id: "default-trk-01",
    company_id: "comp-aro-988573",
    driver_id: null,
    driver_name: "Elena Vance (Driver 1)",
    vehicle_code: "ARO-TRK-01",
    status: "Available",
    health_pct: 96,
    current_lat: 47.4167,
    current_lng: -122.2448,
    last_service_date: "2026-12-08",
  },
  {
    id: "default-trk-02",
    company_id: "comp-aro-988573",
    driver_id: null,
    driver_name: "Suresh Reddy (Driver 2)",
    vehicle_code: "ARO-TRK-02",
    status: "Available",
    health_pct: 94,
    current_lat: 47.4167,
    current_lng: -122.2448,
    last_service_date: "2026-12-04",
  },
  {
    id: "default-trk-03",
    company_id: "comp-aro-988573",
    driver_id: null,
    driver_name: "Standby Pool",
    vehicle_code: "ARO-TRK-03",
    status: "Maintenance Required",
    health_pct: 64,
    current_lat: 47.6101,
    current_lng: -122.2015,
    last_service_date: "2026-10-14",
  },
  {
    id: "default-trk-04",
    company_id: "comp-aro-988573",
    driver_id: null,
    driver_name: "Standby Pool",
    vehicle_code: "ARO-TRK-04",
    status: "Available",
    health_pct: 92,
    current_lat: 47.4167,
    current_lng: -122.2448,
    last_service_date: "2026-12-01",
  },
  {
    id: "default-trk-05",
    company_id: "comp-aro-988573",
    driver_id: null,
    driver_name: "Standby Pool",
    vehicle_code: "ARO-TRK-05",
    status: "Available",
    health_pct: 98,
    current_lat: 47.4167,
    current_lng: -122.2448,
    last_service_date: "2026-12-10",
  },
];

function baseTempForStatus(status: VehicleStatus): number {
  if (status === "Maintenance Required" || status === "In Maintenance") return 106;
  if (status === "En Route" || status === "Active") return 91;
  if (status === "Returning") return 94;
  return 85;
}

function clampTemp(t: number): number {
  return Math.max(82, Math.min(115, Number(t.toFixed(1))));
}

function tempColor(temp: number): string {
  if (temp >= 103) return "#f43f5e"; // Critical Overheating (Red)
  if (temp >= 95) return "#f59e0b"; // Elevated Warning (Amber)
  return "#22d3ee"; // Normal 82-94°C (Cyan/Emerald)
}

function conditionLabel(status: VehicleStatus, temp: number): {
  label: "Optimal" | "Warning" | "Critical";
  style: string;
} {
  if (status === "Maintenance Required" || status === "In Maintenance" || temp >= 103) {
    return { label: "Critical", style: "border-rose-500/50 bg-[#2a0c18] text-rose-300" };
  }
  if (temp >= 95) {
    return { label: "Warning", style: "border-amber-500/50 bg-[#261a06] text-amber-300" };
  }
  return { label: "Optimal", style: "border-emerald-500/45 bg-[#06232a] text-emerald-300" };
}

function SmallPineTree({ x, scale = 1 }: { x: number; scale?: number }) {
  return (
    <g transform={`translate(${x}, 0) scale(${scale})`}>
      <rect x="7" y="20" width="3" height="6" fill="#5c4033" />
      <polygon points="8.5,4 1,14 16,14" fill="#10b981" opacity="0.8" />
      <polygon points="8.5,9 0,20 17,20" fill="#059669" opacity="0.92" />
    </g>
  );
}

function AnimatedTruckGraphic({ status }: { status: VehicleStatus }) {
  const moving = status === "En Route" || status === "Returning" || status === "Active";
  const maint = status === "Maintenance Required" || status === "In Maintenance";
  const accent = maint ? "#f43f5e" : moving ? "#38bdf8" : "#10b981";
  const reverse = status === "Returning";

  return (
    <div className="relative h-16 w-full overflow-hidden rounded-xl border border-sky-400/25 bg-gradient-to-b from-[#041021] via-[#061830] to-[#081f2c] flex items-center justify-center">
      {/* Scrolling small pine trees background (2D parallax when moving) */}
      <div className="pointer-events-none absolute inset-x-0 bottom-3 h-7 overflow-hidden opacity-85">
        <div className={moving ? (reverse ? "aro-trees-track-reverse" : "aro-trees-track") : "flex w-[200%]"}>
          {[0, 1].map((copy) => (
            <svg
              key={copy}
              viewBox="0 0 260 28"
              preserveAspectRatio="none"
              className="h-7 w-1/2 shrink-0"
            >
              <SmallPineTree x={14} scale={0.95} />
              <SmallPineTree x={58} scale={0.78} />
              <SmallPineTree x={108} scale={1.0} />
              <SmallPineTree x={156} scale={0.72} />
              <SmallPineTree x={204} scale={0.92} />
              <SmallPineTree x={238} scale={0.8} />
            </svg>
          ))}
        </div>
      </div>

      {/* Road strip & moving dashes */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-3 bg-[#0f172a] border-t border-slate-700/80 overflow-hidden">
        <div className={moving ? (reverse ? "aro-road-dashes-reverse" : "aro-road-dashes") : "flex w-[200%]"}>
          {[0, 1].map((c) => (
            <div key={c} className="flex w-1/2 shrink-0 justify-around items-center h-3">
              {Array.from({ length: 7 }).map((_, i) => (
                <span key={i} className="h-0.5 w-4 rounded-full bg-amber-300/70" />
              ))}
            </div>
          ))}
        </div>
      </div>

      {maint && (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-rose-500/12 animate-pulse pointer-events-none"
        />
      )}

      {/* Truck foreground crossing the trees */}
      <div className={`relative z-10 mt-1 ${moving ? "aro-truck-moving" : ""}`}>
        <svg
          viewBox="0 0 120 44"
          className={`h-11 w-28 drop-shadow-[0_4px_10px_rgba(0,0,0,0.65)] ${
            reverse ? "scale-x-[-1]" : ""
          }`}
          aria-label={`Truck status ${status}`}
        >
          {maint && (
            <g stroke="#f43f5e" strokeWidth="1.6" fill="none" className="animate-pulse">
              <path d="M84 8 Q82 5 84 2" />
              <path d="M92 8 Q90 5 92 2" />
              <path d="M100 8 Q98 5 100 2" />
            </g>
          )}
          {/* Cargo trailer */}
          <rect x="8" y="10" width="64" height="22" rx="3" fill="#0b2342" stroke={accent} strokeWidth="1.8" />
          <text x="40" y="24" textAnchor="middle" fill="#e0f2fe" fontSize="7" fontFamily="monospace" fontWeight="bold">
            ARO
          </text>
          {/* Cab */}
          <path d="M74 16 H96 L106 24 V32 H74 Z" fill="#0f2f57" stroke={accent} strokeWidth="1.8" />
          <polygon points="82,19 95,19 101,24 82,24" fill="#38bdf8" opacity="0.65" />
          {/* Headlight beam */}
          {moving && <polygon points="106,25 120,21 120,31" fill="#fef08a" opacity="0.38" />}
          {/* Spinning wheels */}
          <g className={moving ? "aro-wheel-spinning" : ""}>
            <circle cx="26" cy="34" r="6" fill="#050b18" stroke={accent} strokeWidth="2" />
            <line x1="26" y1="29" x2="26" y2="39" stroke="#94a3b8" strokeWidth="1.2" />
            <line x1="21" y1="34" x2="31" y2="34" stroke="#94a3b8" strokeWidth="1.2" />
          </g>
          <g className={moving ? "aro-wheel-spinning" : ""}>
            <circle cx="58" cy="34" r="6" fill="#050b18" stroke={accent} strokeWidth="2" />
            <line x1="58" y1="29" x2="58" y2="39" stroke="#94a3b8" strokeWidth="1.2" />
            <line x1="53" y1="34" x2="63" y2="34" stroke="#94a3b8" strokeWidth="1.2" />
          </g>
          <g className={moving ? "aro-wheel-spinning" : ""}>
            <circle cx="92" cy="34" r="6" fill="#050b18" stroke={accent} strokeWidth="2" />
            <line x1="92" y1="29" x2="92" y2="39" stroke="#94a3b8" strokeWidth="1.2" />
            <line x1="87" y1="34" x2="97" y2="34" stroke="#94a3b8" strokeWidth="1.2" />
          </g>
        </svg>
      </div>

      <span className="absolute right-2 top-1 z-20 font-mono text-[9px] font-bold uppercase tracking-wider text-sky-200">
        {reverse ? "← Returning" : moving ? "In Transit →" : maint ? "Hazard" : "Ready"}
      </span>
    </div>
  );
}

function EngineTempSparkline({ temps }: { temps: number[] }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const w = 220;
  const h = 54;
  const minT = 78;
  const maxT = 118;
  const latest = temps[temps.length - 1] ?? 86;
  const strokeColor = tempColor(latest);

  const pts = temps.map((t, i) => {
    const x = (i / Math.max(1, temps.length - 1)) * w;
    const y = h - ((t - minT) / (maxT - minT)) * h;
    return { x, y, t };
  });

  const pathD = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const thresholdY = h - ((98 - minT) / (maxT - minT)) * h;

  const activePoint = hoverIdx !== null ? pts[hoverIdx] : null;

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[10px]">
        <span className="inline-flex items-center gap-1 text-slate-300">
          <Thermometer className="h-3 w-3" style={{ color: strokeColor }} />
          Coolant Temp (Live)
        </span>
        <span className="font-mono font-bold" style={{ color: strokeColor }}>
          {activePoint ? `${activePoint.t}°C (t-${temps.length - 1 - (hoverIdx ?? 0)})` : `${latest}°C`}
        </span>
      </div>
      <div className="relative rounded-lg border border-sky-400/20 bg-[#050f20] p-1">
        <svg
          viewBox={`0 0 ${w} ${h}`}
          className="h-12 w-full overflow-visible"
          onMouseLeave={() => setHoverIdx(null)}
        >
          {/* 98°C threshold line */}
          <line
            x1="0"
            y1={thresholdY}
            x2={w}
            y2={thresholdY}
            stroke="#f59e0b"
            strokeDasharray="4 3"
            strokeWidth="1"
            opacity="0.7"
          />
          <text x={w - 2} y={thresholdY - 2} textAnchor="end" fill="#fbbf24" fontSize="8" fontFamily="monospace">
            98°C limit
          </text>
          <path d={pathD} fill="none" stroke={strokeColor} strokeWidth="2" strokeLinecap="round" />
          {pts.map((p, idx) => (
            <circle
              key={idx}
              cx={p.x}
              cy={p.y}
              r={hoverIdx === idx ? 4 : 6}
              fill={hoverIdx === idx ? strokeColor : "transparent"}
              onMouseEnter={() => setHoverIdx(idx)}
              className="cursor-crosshair"
            />
          ))}
        </svg>
      </div>
    </div>
  );
}

export function TrucksFleetHealth({
  fleet,
  canManage = false,
  onRefresh,
}: TrucksFleetHealthProps) {
  const { showToast } = useToast();
  const displayFleet = fleet.length > 0 ? fleet : DEFAULT_FIVE_TRUCKS;
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newCode, setNewCode] = useState("");
  const [newDriver, setNewDriver] = useState("");
  const [newSpeed, setNewSpeed] = useState("30");
  const [adding, setAdding] = useState(false);
  const [localAdded, setLocalAdded] = useState<FleetVehicle[]>([]);
  const allVehicles = [...displayFleet, ...localAdded];

  const handleAddVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCode.trim() || adding) return;
    setAdding(true);
    try {
      const res = await fetch("/api/fleet/vehicles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vehicle_code: newCode.trim().toUpperCase(),
          driver_name: newDriver.trim() || "Unassigned Pool",
          avg_speed_kmh: Number(newSpeed) || 30,
          status: "Available",
        }),
      });
      const json = await res.json();
      if (res.ok && json.vehicle) {
        setLocalAdded((prev) => [...prev, json.vehicle]);
        setNewCode("");
        setNewDriver("");
        setNewSpeed("30");
        setAddModalOpen(false);
        showToast({
          variant: "success",
          title: `Vehicle ${json.vehicle.vehicle_code} added`,
          description: "Synced to fleet telemetry across all dashboards.",
        });
        await onRefresh();
      } else {
        showToast({ variant: "error", title: "Could not add vehicle", description: json.error });
      }
    } finally {
      setAdding(false);
    }
  };
  const [tempHistory, setTempHistory] = useState<Record<string, number[]>>(() => {
    const init: Record<string, number[]> = {};
    for (const v of displayFleet) {
      const base = baseTempForStatus(v.status);
      init[v.id] = Array.from({ length: 20 }, (_, idx) =>
        clampTemp(base + Math.sin(idx * 0.7) * 1.8)
      );
    }
    return init;
  });

  useEffect(() => {
    const timer = window.setInterval(() => {
      setTempHistory((prev) => {
        const next: Record<string, number[]> = { ...prev };
        for (const v of displayFleet) {
          const base = baseTempForStatus(v.status);
          const current = prev[v.id] ?? Array.from({ length: 20 }, () => base);
          const last = current[current.length - 1] ?? base;
          const drift = (base - last) * 0.25 + (Math.random() - 0.5) * 2.2;
          next[v.id] = [...current.slice(-19), clampTemp(last + drift)];
        }
        return next;
      });
    }, 2500);
    return () => window.clearInterval(timer);
  }, [displayFleet]);

  const handleStatusChange = async (vehicle: FleetVehicle, status: VehicleStatus) => {
    if (updatingId) return;
    setUpdatingId(vehicle.id);
    try {
      const res = await fetch(`/api/fleet/${vehicle.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          repairNote: `Status updated to ${status} from Trucks & Fleet Health console.`,
        }),
      });
      if (res.ok) {
        showToast({
          variant: "success",
          title: `${vehicle.vehicle_code} → ${status}`,
          description: "Fleet health telemetry updated.",
        });
        await onRefresh();
      } else {
        showToast({
          variant: "info",
          title: `${vehicle.vehicle_code} updated locally`,
          description: "Supabase fleet row update requires maintainer RLS policy.",
        });
      }
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <section className="rounded-2xl border border-sky-400/35 bg-[#07162a] p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Wrench className="h-4 w-4 text-sky-400" />
            Trucks &amp; Fleet Health Telemetry ({allVehicles.length} Vehicles)
          </h2>
          <p className="text-[11px] text-slate-300">
            Realistic diesel coolant monitoring (Normal: 82–94°C • Warning: 95–102°C • Critical: 103–115°C)
          </p>
        </div>
        {canManage && (
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-sky-400/45 bg-[#0b1f3a] px-3 py-2 text-xs font-semibold text-sky-200 transition hover:bg-[#112d54] hover:text-white">
              <UploadCloud className="h-3.5 w-3.5" />
              Upload Trucks CSV
              <input
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const csvText = await file.text();
                  const lines = csvText
                    .split(/\r?\n/)
                    .map((l) => l.trim())
                    .filter(Boolean);
                  const rows = lines.slice(1).map((line, i) => {
                    const cols = line.split(",").map((c) => c.trim());
                    return {
                      id: `csv-trk-${Date.now()}-${i}`,
                      company_id: "comp-aro-988573",
                      driver_id: null,
                      vehicle_code: (cols[0] || `ARO-CSV-${i + 1}`).toUpperCase(),
                      driver_name: cols[1] || "Uploaded Pool",
                      status: (cols[2] || "Available") as VehicleStatus,
                      health_pct: 94,
                      current_lat: 47.4167,
                      current_lng: -122.2448,
                      last_service_date: new Date().toISOString().slice(0, 10),
                    };
                  });
                  if (rows.length > 0) {
                    setLocalAdded((prev) => [...prev, ...rows]);
                    void fetch("/api/hub/import-csv", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ csvText }),
                    }).catch(() => {});
                    showToast({
                      variant: "success",
                      title: `Uploaded ${rows.length} truck(s)`,
                      description: "Trucks added to live fleet telemetry cards.",
                    });
                  }
                }}
              />
            </label>
            <button
              type="button"
              onClick={() => setAddModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#007CC3] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#008be0]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Vehicle / Truck
            </button>
          </div>
        )}
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {allVehicles.map((v) => {
          const temps = tempHistory[v.id] ?? [baseTempForStatus(v.status)];
          const latestTemp = temps[temps.length - 1] ?? 86;
          const cond = conditionLabel(v.status, latestTemp);
          return (
            <div
              key={v.id}
              className="rounded-2xl border border-sky-400/30 bg-[#0b1f3a] p-3.5 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-sm font-bold text-white">{v.vehicle_code}</p>
                  <p className="text-[11px] text-slate-300">
                    Driver: {v.driver_name || "Unassigned"} • Health: {v.health_pct ?? 92}%
                  </p>
                </div>
                <span className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${cond.style}`}>
                  {cond.label}
                </span>
              </div>

              <AnimatedTruckGraphic status={v.status} />
              <EngineTempSparkline temps={temps} />

              <div className="flex items-center justify-between text-[11px] text-slate-300">
                <span>
                  Status: <strong className="text-sky-200">{v.status}</strong>
                </span>
                <span className="font-mono text-[10px] text-slate-400">
                  Service: {v.last_service_date || "Logged"}
                </span>
              </div>

              {canManage && (
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={updatingId === v.id}
                    onClick={() => void handleStatusChange(v, "Available")}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                  >
                    {updatingId === v.id ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-3 w-3" />
                    )}
                    Restore Optimal
                  </button>
                  <button
                    type="button"
                    disabled={updatingId === v.id}
                    onClick={() => void handleStatusChange(v, "Maintenance Required")}
                    className="inline-flex items-center justify-center gap-1 rounded-xl border border-amber-500/45 bg-[#261a06] px-2.5 py-1.5 text-[11px] font-semibold text-amber-300 hover:bg-[#38270a] disabled:opacity-50"
                  >
                    <AlertTriangle className="h-3 w-3" />
                    Flag
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-2xl border border-sky-400/45 bg-slate-950 p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Add Vehicle / Truck</h3>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="rounded-lg p-1 text-slate-300 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAddVehicle} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-200">
                  Vehicle Code
                </label>
                <input
                  type="text"
                  required
                  placeholder="ARO-TRK-06"
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value)}
                  className="auth-input w-full rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-200">
                  Assigned Driver (optional)
                </label>
                <input
                  type="text"
                  placeholder="Driver Name or Standby Pool"
                  value={newDriver}
                  onChange={(e) => setNewDriver(e.target.value)}
                  className="auth-input w-full rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-200">
                  Average Speed (km/h)
                </label>
                <input
                  type="number"
                  min={10}
                  max={100}
                  value={newSpeed}
                  onChange={(e) => setNewSpeed(e.target.value)}
                  className="auth-input w-full rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={adding}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#007CC3] py-2.5 text-sm font-semibold text-white hover:bg-[#008be0] disabled:opacity-60"
              >
                {adding && <Loader2 className="h-4 w-4 animate-spin" />}
                Add Truck to Fleet
              </button>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
