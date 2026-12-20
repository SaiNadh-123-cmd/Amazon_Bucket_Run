"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Loader2,
  Package,
  Sparkles,
  Truck,
  Wrench,
} from "lucide-react";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { InteractiveRouteMap } from "@/components/dashboard/InteractiveRouteMap";
import { TrucksFleetHealth } from "@/components/dashboard/TrucksFleetHealth";
import { WeatherAdvisoryCard } from "@/components/dashboard/WeatherAdvisoryCard";
import { useToast } from "@/components/ToastProvider";
import { useSupabaseRealtime } from "@/lib/use-supabase-realtime";
import type {
  ApiModeStatus,
  FleetVehicle,
  GeoapifyMapData,
  InventoryItem,
  ReliefRequestRecord,
  ReroutePlan,
  SessionUser,
  TaskRecord,
  VehicleStatus,
  WeatherAdvisory,
  WorkerSummary,
  WorkerTypeLower,
} from "@/types/domain";

interface FleetPayload {
  user: SessionUser;
  workerType: WorkerTypeLower;
  isOnline?: boolean;
  requests: ReliefRequestRecord[];
  allRequests: ReliefRequestRecord[];
  tasks: TaskRecord[];
  fleet: FleetVehicle[];
  inventory: InventoryItem[];
  drivers: WorkerSummary[];
  weather: WeatherAdvisory;
  mapData: GeoapifyMapData | null;
  apiStatus: ApiModeStatus;
}

export default function FleetOperationsDashboardPage() {
  const { showToast } = useToast();
  const [data, setData] = useState<FleetPayload | null>(null);
  const [section, setSection] = useState<
    "workspace" | "trucks" | "tasks" | "problem-report"
  >("workspace");
  const [reroute, setReroute] = useState<ReroutePlan | null>(null);
  const [reroutingRequestId, setReroutingRequestId] = useState<string | null>(null);
  const [deliveringRequestId, setDeliveringRequestId] = useState<string | null>(null);
  const [updatingVehicleId, setUpdatingVehicleId] = useState<string | null>(null);
  const [completingTaskId, setCompletingTaskId] = useState<string | null>(null);
  const [repairNotes, setRepairNotes] = useState<Record<string, string>>({});
  const [selectedDriver, setSelectedDriver] = useState<Record<string, string>>({});
  const [togglingShift, setTogglingShift] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const handleToggleShift = async () => {
    if (!data || togglingShift) return;
    const nextOnline = !(data.isOnline ?? true);
    setTogglingShift(true);
    try {
      const res = await fetch("/api/fleet/shift", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isOnline: nextOnline }),
      });
      if (!res.ok) return;
      setData((prev) => (prev ? { ...prev, isOnline: nextOnline } : prev));
      showToast({
        variant: nextOnline ? "success" : "info",
        title: nextOnline ? "Driver Shift: Online" : "Driver Shift: Offline",
        description: nextOnline
          ? "You are eligible for automatic dispatch."
          : "You will not be auto-dispatched while offline.",
      });
    } finally {
      setTogglingShift(false);
    }
  };

  const loadData = async () => {
    try {
      setLoadError(null);
      const res = await fetch("/api/dashboard/fleet", { cache: "no-store" });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setLoadError(
          json.error || `Failed to load Fleet Operations Terminal (HTTP ${res.status}).`
        );
        return;
      }
      setData(await res.json());
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Network error loading dashboard data."
      );
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useSupabaseRealtime(() => {
    void loadData();
  }, "aro-fleet-realtime");

  const handleReroute = async (request: ReliefRequestRecord) => {
    if (reroutingRequestId) return;
    setReroutingRequestId(request.id);
    try {
      const res = await fetch("/api/ai/reroute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: request.id,
          destination: request.delivery_address,
          destLat: request.lat,
          destLng: request.lng,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.plan) {
        showToast({ variant: "error", title: "Reroute failed", description: json.error });
        return;
      }
      setReroute(json.plan);
      showToast({
        variant: "info",
        title: "AI Winter Reroute Ready",
        description: `${json.plan.recommendedRoute} (-${json.plan.riskReductionPct}% ice risk)`,
      });
    } finally {
      setReroutingRequestId(null);
    }
  };

  const handleMarkDelivered = async (requestId: string) => {
    if (deliveringRequestId) return;
    setDeliveringRequestId(requestId);
    try {
      const res = await fetch(`/api/orders/${requestId}/deliver`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId }),
      });
      if (!res.ok) {
        const json = await res.json();
        showToast({ variant: "error", title: "Delivery failed", description: json.error });
        await loadData();
        return;
      }
      showToast({ variant: "success", title: "Relief offload confirmed" });
      await loadData();
    } finally {
      setDeliveringRequestId(null);
    }
  };

  const handleHandoffToDriver = async (requestId: string) => {
    const driverId = selectedDriver[requestId];
    if (!driverId) {
      showToast({ variant: "error", title: "Select a Driver first" });
      return;
    }
    // Hub assigns via /api/orders/[id]/accept — distributor just stages
    showToast({ variant: "info", title: "Staged for hub dispatch", description: "The Volunteer Hub will auto-assign an available driver." });
  };

  const handleVehicleUpdate = async (vehicleId: string, status: VehicleStatus) => {
    if (updatingVehicleId) return;
    setUpdatingVehicleId(vehicleId);
    setData((prev) =>
      prev
        ? {
            ...prev,
            fleet: prev.fleet.map((v) => (v.id === vehicleId ? { ...v, status } : v)),
          }
        : prev
    );
    try {
      const res = await fetch(`/api/fleet/${vehicleId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          repairNote: repairNotes[vehicleId] || `Vehicle set to ${status} by Fleet Technician.`,
        }),
      });
      if (res.ok) {
        showToast({ variant: "success", title: `Vehicle set to ${status}` });
        setRepairNotes((prev) => ({ ...prev, [vehicleId]: "" }));
        await loadData();
      }
    } finally {
      setUpdatingVehicleId(null);
    }
  };

  const handleTaskComplete = async (taskId: string) => {
    if (completingTaskId) return;
    setCompletingTaskId(taskId);
    setData((prev) =>
      prev
        ? {
            ...prev,
            tasks: prev.tasks.map((t) =>
              t.id === taskId ? { ...t, status: "Completed" } : t
            ),
          }
        : prev
    );
    try {
      const res = await fetch(`/api/tasks/${taskId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "Completed" }),
      });
      if (res.ok) {
        showToast({ variant: "success", title: "Task completed" });
        await loadData();
      }
    } finally {
      setCompletingTaskId(null);
    }
  };

  if (!data) {
    if (loadError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#050b18] p-4">
          <div className="w-full max-w-md rounded-2xl border border-rose-500/45 bg-[#07162a] p-6 text-center space-y-4">
            <p className="text-sm font-bold text-rose-300">
              Unable to Load Fleet Operations Terminal
            </p>
            <p className="text-xs text-slate-300 leading-relaxed">{loadError}</p>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => void loadData()}
                className="rounded-xl bg-[#007CC3] px-4 py-2 text-xs font-semibold text-white hover:bg-[#008be0]"
              >
                Retry
              </button>
              <a
                href="/"
                className="rounded-xl border border-sky-400/40 bg-[#0b1f3a] px-4 py-2 text-xs font-semibold text-sky-200 hover:text-white"
              >
                Back to Sign In
              </a>
            </div>
          </div>
        </div>
      );
    }
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#050b18] text-sm text-sky-200">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Loading Fleet Operations Terminal...
      </div>
    );
  }

  const focusRequest = data.requests.find((r) => r.status !== "delivered") ?? data.requests[0];
  const titleMap: Record<
    WorkerTypeLower,
    { navLabel: string; title: string; subtitle: string }
  > = {
    driver: {
      navLabel: "Driver View",
      title: "Driver Terminal",
      subtitle:
        "Severe-weather corridor routing, AI winter reroutes, shift status, and delivery confirmation.",
    },
    maintainer: {
      navLabel: "Maintainer View",
      title: "Maintainer Terminal",
      subtitle:
        "Fleet health, winterization checks, and repair ticket management across ARO-TRK-01..05.",
    },
    distributor: {
      navLabel: "Distributor View",
      title: "Distributor Terminal",
      subtitle:
        "Blanket bundle kitting, staging verification, and Driver handoffs.",
    },
  };

  const headerCopy = titleMap[data.workerType] ?? titleMap.driver;

  return (
    <DashboardShell
      user={data.user}
      apiStatus={data.apiStatus}
      title={headerCopy.title}
      subtitle={headerCopy.subtitle}
      activeSection={section}
      onSelectNav={(id) =>
        setSection(id as "workspace" | "trucks" | "tasks" | "problem-report")
      }
      onProblemReroute={(plan) => {
        setReroute(plan);
        setSection("workspace");
      }}
      onStateMutated={() => void loadData()}
      navItems={[
        { id: "workspace", label: headerCopy.navLabel },
        { id: "trucks", label: "Trucks & Health" },
        { id: "tasks", label: `Assigned Tasks (${data.tasks.length})` },
      ]}
    >
      {section === "workspace" && (
        <>
          {/* DRIVER VIEW */}
          {data.workerType === "driver" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-400/35 bg-[#07162a] px-4 py-3">
                <div>
                  <p className="text-xs font-bold text-white">Driver Shift Availability</p>
                  <p className="text-[11px] text-slate-300">
                    Online drivers are auto-dispatched immediately when the Volunteer Hub approves a request.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={togglingShift}
                  onClick={() => void handleToggleShift()}
                  className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold transition disabled:opacity-60 ${
                    (data.isOnline ?? true)
                      ? "border-emerald-500/50 bg-[#06232a] text-emerald-300 hover:bg-[#0a3540]"
                      : "border-slate-600 bg-[#0b1f3a] text-slate-300 hover:bg-[#102b4f]"
                  }`}
                >
                  {togglingShift ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <span
                      className={`h-2 w-2 rounded-full ${
                        (data.isOnline ?? true) ? "bg-emerald-400" : "bg-slate-400"
                      }`}
                    />
                  )}
                  {(data.isOnline ?? true) ? "Online (Auto-Dispatch Ready)" : "Offline"}
                </button>
              </div>

              <div className="grid gap-4 lg:grid-cols-3 items-start">
                <div className="lg:col-span-2">
                  <InteractiveRouteMap
                    mapData={data.mapData}
                    destination={focusRequest?.delivery_address || "Standby Hub"}
                    eta={focusRequest?.estimated_duration_sec
                      ? `~${Math.round(focusRequest.estimated_duration_sec / 60)} min`
                      : focusRequest?.distance_km != null
                        ? `~${Math.round((focusRequest.distance_km / 30) * 60)} min`
                        : "—"}
                    reroute={reroute}
                    isDemoMode={data.apiStatus.maps !== "live"}
                    showDriverDetails
                    standbyPromptLabel="View Assigned Tasks"
                    onStandbyAction={() => setSection("tasks")}
                  />
                </div>
                <WeatherAdvisoryCard weather={data.weather} />
              </div>

              <section className="rounded-2xl border border-sky-400/35 bg-[#07162a] p-4 space-y-3">
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <Truck className="h-4 w-4 text-emerald-400" />
                  Assigned Relief Missions
                </h2>
                <div className="grid gap-3 md:grid-cols-2">
                  {data.requests.map((request) => (
                    <div
                      key={request.id}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-sky-400/30 bg-[#0b1f3a] p-3.5"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-bold text-white">
                            {request.item_name} (×{request.quantity})
                          </p>
                          <span
                            className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold ${
                              request.status === "delivered"
                                ? "border-emerald-500/45 bg-[#06232a] text-emerald-300"
                                : request.status === "in_transit"
                                ? "border-sky-400/40 bg-[#07162a] text-sky-300"
                                : "border-amber-500/50 bg-[#261a06] text-amber-300"
                            }`}
                          >
                            {request.status.replace("_", " ").toUpperCase()}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-300">
                          {request.delivery_address}
                        </p>

                        <div className="mt-2.5 flex flex-wrap items-center gap-2">
                          {(request.status === "accepted" || request.status === "pending") && (
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await fetch(`/api/orders/${request.id}/start`, {
                                  method: "POST",
                                });
                                const json = await res.json();
                                if (res.ok) {
                                  showToast({
                                    variant: "success",
                                    title: "Delivery Started",
                                    description: `Now in transit (${json.distanceKm?.toFixed?.(1) ?? "—"} km). All dashboards notified.`,
                                  });
                                  await loadData();
                                } else {
                                  showToast({
                                    variant: "error",
                                    title: "Could not start delivery",
                                    description: json.error,
                                  });
                                }
                              }}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-[#007CC3] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#008be0]"
                            >
                              Start Delivery
                            </button>
                          )}

                          {request.status === "in_transit" && (
                            <button
                              type="button"
                              disabled={deliveringRequestId === request.id}
                              onClick={() => handleMarkDelivered(request.id)}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
                            >
                              {deliveringRequestId === request.id && (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              )}
                              Confirm Delivery Complete
                            </button>
                          )}

                          {request.status === "delivered" && (
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await fetch(`/api/orders/${request.id}/hub-arrival`, {
                                  method: "POST",
                                });
                                const json = await res.json();
                                if (res.ok) {
                                  showToast({
                                    variant: "success",
                                    title: json.autoAssignedId
                                      ? "Arrived at Hub — Auto-Dispatched Next!"
                                      : "Arrived at Hub — Now Available",
                                    description: json.autoAssignedId
                                      ? "Queued request was automatically assigned to you."
                                      : "You are ready for the next dispatch.",
                                  });
                                  await loadData();
                                }
                              }}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/45 bg-[#07162a] px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-[#0b2342]"
                            >
                              Arrived at Hub
                            </button>
                          )}

                          {reroute && (
                            <button
                              type="button"
                              disabled={reroutingRequestId === request.id}
                              onClick={() => handleReroute(request)}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/50 bg-[#261a06] px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-[#38270a] disabled:opacity-60"
                            >
                              {reroutingRequestId === request.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Sparkles className="h-3.5 w-3.5" />
                              )}
                              AI Winter Reroute
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}

          {/* WINTER FLEET TECHNICIAN VIEW */}
          {data.workerType === "maintainer" && (
            <div className="grid gap-4 lg:grid-cols-3 items-start">
              <section className="rounded-2xl border border-sky-400/35 bg-[#07162a] p-4 lg:col-span-2 space-y-3">
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <Wrench className="h-4 w-4 text-violet-400" />
                  Winterization Telemetry &amp; Fleet Repair Queue
                </h2>
                <div className="space-y-3">
                  {data.fleet.map((vehicle) => (
                    <div
                      key={vehicle.id}
                      className="rounded-xl border border-sky-400/30 bg-[#0b1f3a] p-3.5 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="font-mono text-sm font-bold text-white">
                            {vehicle.vehicle_code}
                          </p>
                          <p className="text-[11px] text-slate-300">
                            Last service: {vehicle.last_service_date || "Not logged"} • Operator:{" "}
                            {vehicle.driver_name || "Unassigned"}
                          </p>
                        </div>
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                            vehicle.status === "Maintenance Required" || vehicle.status === "In Maintenance"
                              ? "border-rose-500/50 bg-[#2a0c18] text-rose-300"
                              : vehicle.status === "Returning"
                              ? "border-amber-500/50 bg-[#261a06] text-amber-300"
                              : vehicle.status === "En Route"
                              ? "border-sky-400/50 bg-[#07162a] text-sky-300"
                              : vehicle.status === "Available" || vehicle.status === "Active"
                              ? "border-emerald-500/40 bg-[#06232a] text-emerald-300"
                              : "border-slate-600 bg-slate-800 text-slate-300"
                          }`}
                        >
                          {vehicle.status}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <input
                          type="text"
                          placeholder="Log winterization / repair ticket note..."
                          value={repairNotes[vehicle.id] || ""}
                          onChange={(e) =>
                            setRepairNotes((prev) => ({
                              ...prev,
                              [vehicle.id]: e.target.value,
                            }))
                          }
                          className="auth-input flex-1 min-w-[180px] rounded-xl px-3 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          disabled={updatingVehicleId === vehicle.id}
                          onClick={() => handleVehicleUpdate(vehicle.id, "Active")}
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
                        >
                          {updatingVehicleId === vehicle.id && (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          )}
                          Mark Active
                        </button>
                        <button
                          type="button"
                          disabled={updatingVehicleId === vehicle.id}
                          onClick={() => handleVehicleUpdate(vehicle.id, "In Maintenance")}
                          className="rounded-xl border border-amber-500/50 bg-[#261a06] px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-[#38270a] disabled:opacity-60"
                        >
                          Flag Service
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <WeatherAdvisoryCard weather={data.weather} />
            </div>
          )}

          {/* WAREHOUSE & STAGING COORDINATOR VIEW */}
          {data.workerType === "distributor" && (
            <div className="space-y-4">
              <section className="rounded-2xl border border-sky-400/35 bg-[#07162a] p-4 space-y-3">
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <Package className="h-4 w-4 text-cyan-400" />
                  Kitting, Staging &amp; Operator Handoff Queue
                </h2>
                <div className="grid gap-3 md:grid-cols-2">
                  {data.allRequests.map((request) => (
                    <div
                      key={request.id}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-sky-400/30 bg-[#0b1f3a] p-3.5"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-bold text-white">
                            {request.item_name} (×{request.quantity})
                          </p>
                          <span className="rounded-md border border-sky-400/35 bg-[#07162a] px-2 py-0.5 font-mono text-[10px] font-bold text-sky-300">
                            {request.status.replace("_", " ").toUpperCase()}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-300">{request.delivery_address}</p>
                      </div>

                      {request.status === "pending" && (
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            value={selectedDriver[request.id] || ""}
                            onChange={(e) =>
                              setSelectedDriver((prev) => ({
                                ...prev,
                                [request.id]: e.target.value,
                              }))
                            }
                            className="auth-input flex-1 rounded-xl px-2.5 py-1.5 text-xs bg-[#061224]"
                          >
                            <option value="" className="bg-[#07182e]">
                              Select Transit Operator...
                            </option>
                            {data.drivers.map((d) => (
                              <option key={d.id} value={d.id} className="bg-[#07182e]">
                                {d.full_name} {d.is_busy ? "(BUSY)" : "(Available)"}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={deliveringRequestId === request.id}
                            onClick={() => handleHandoffToDriver(request.id)}
                            className="inline-flex items-center gap-1 rounded-xl bg-[#007CC3] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#008be0] disabled:opacity-60"
                          >
                            {deliveringRequestId === request.id && (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            )}
                            Stage for Hub Dispatch
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>

              <section className="rounded-2xl border border-sky-400/35 bg-[#07162a] p-4">
                <h3 className="mb-3 text-sm font-bold text-white">Live Staging Inventory</h3>
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {data.inventory.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-sky-400/30 bg-[#0b1f3a] p-3"
                    >
                      <p className="text-xs font-bold text-white">{item.name}</p>
                      <div className="mt-1 flex items-center justify-between text-xs">
                        <span className="font-mono font-bold text-sky-300">
                          {item.quantity} units
                        </span>
                        <span className="text-[10px] text-slate-300">{item.status}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}
        </>
      )}

      {section === "trucks" && (
        <TrucksFleetHealth
          fleet={data.fleet}
          canManage={data.workerType === "maintainer"}
          onRefresh={loadData}
        />
      )}

      {section === "tasks" && (
        <section className="rounded-2xl border border-sky-400/35 bg-[#07162a] p-4 space-y-3">
          <h2 className="text-sm font-bold text-white">Assigned Fleet Tasks</h2>
          {data.tasks.length === 0 ? (
            <p className="text-xs text-slate-300">No tasks currently assigned to your role.</p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {data.tasks.map((task) => (
                <div
                  key={task.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-sky-400/30 bg-[#0b1f3a] p-3.5"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-white">{task.title}</p>
                      <span className="rounded-md border border-amber-500/40 bg-[#261a06] px-2 py-0.5 text-[10px] font-bold text-amber-300">
                        {task.priority}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-300">{task.description}</p>
                  </div>
                  <div className="flex items-center justify-between">
                    <span
                      className={`font-mono text-[10px] font-bold ${
                        task.status === "Completed" ? "text-emerald-300" : "text-sky-300"
                      }`}
                    >
                      {task.status}
                    </span>
                    {task.status !== "Completed" && (
                      <button
                        type="button"
                        disabled={completingTaskId === task.id}
                        onClick={() => handleTaskComplete(task.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
                      >
                        {completingTaskId === task.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-3 w-3" />
                        )}
                        Complete
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </DashboardShell>
  );
}
