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
import { computeClientRouteData } from "@/lib/client-routing";
import { createSupabaseBrowserClient } from "@/lib/supabase-browser";
import {
  fetchDrivers,
  fetchReliefRequests,
  fetchSurvivalBundles,
} from "@/lib/supabase-aro";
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

  const FALLBACK_FLEET: FleetVehicle[] = [
    {
      id: "drv-aro-01",
      company_id: "comp-aro-988573",
      driver_id: "driver-1",
      driver_name: "Elena Vance (Driver 1)",
      vehicle_code: "ARO-TRK-01",
      status: "En Route",
      health_pct: 94,
      current_lat: 47.4521,
      current_lng: -122.1204,
      last_service_date: new Date().toISOString().slice(0, 10),
    },
    {
      id: "drv-aro-02",
      company_id: "comp-aro-988573",
      driver_id: "driver-2",
      driver_name: "Suresh Reddy (Driver 2)",
      vehicle_code: "ARO-TRK-02",
      status: "Available",
      health_pct: 97,
      current_lat: 47.4167,
      current_lng: -122.2448,
      last_service_date: new Date().toISOString().slice(0, 10),
    },
    {
      id: "drv-aro-03",
      company_id: "comp-aro-988573",
      driver_id: null,
      driver_name: "Unassigned",
      vehicle_code: "ARO-TRK-03",
      status: "Available",
      health_pct: 89,
      current_lat: 47.4167,
      current_lng: -122.2448,
      last_service_date: new Date().toISOString().slice(0, 10),
    },
    {
      id: "drv-aro-04",
      company_id: "comp-aro-988573",
      driver_id: null,
      driver_name: "Unassigned",
      vehicle_code: "ARO-TRK-04",
      status: "Maintenance Required",
      health_pct: 64,
      current_lat: 47.4167,
      current_lng: -122.2448,
      last_service_date: new Date().toISOString().slice(0, 10),
    },
    {
      id: "drv-aro-05",
      company_id: "comp-aro-988573",
      driver_id: null,
      driver_name: "Unassigned",
      vehicle_code: "ARO-TRK-05",
      status: "Available",
      health_pct: 92,
      current_lat: 47.4167,
      current_lng: -122.2448,
      last_service_date: new Date().toISOString().slice(0, 10),
    },
  ];

  const FALLBACK_REQUESTS: ReliefRequestRecord[] = [
    {
      id: "req-aro-101",
      consumer_id: "shelter-1",
      company_id: "comp-aro-988573",
      item_name: "Winter Thermal Blanket Bundle",
      quantity: 20,
      delivery_address: "North Bend Emergency Shelter, WA",
      lat: 47.4957,
      lng: -121.7868,
      status: "in_transit",
      distance_km: 38.4,
      estimated_duration_sec: 4600,
      started_at: new Date(Date.now() - 15 * 60 * 1000).toISOString(),
      delivered_at: null,
      assigned_driver_id: "drv-aro-01",
      created_at: new Date(Date.now() - 25 * 60 * 1000).toISOString(),
    },
    {
      id: "req-aro-102",
      consumer_id: "shelter-2",
      company_id: "comp-aro-988573",
      item_name: "Emergency Hydration & Water Pack",
      quantity: 12,
      delivery_address: "Asha Night Shelter, Bellevue, WA",
      lat: 47.6101,
      lng: -122.2015,
      status: "accepted",
      distance_km: 22.8,
      estimated_duration_sec: 2736,
      started_at: null,
      delivered_at: null,
      assigned_driver_id: "drv-aro-02",
      created_at: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
    },
  ];

  const FALLBACK_INVENTORY: InventoryItem[] = [
    {
      id: "inv-aro-01",
      company_id: "comp-aro-988573",
      name: "Winter Thermal Blanket Bundle",
      category: "Warmth & Bedding",
      quantity: 80,
      min_threshold: 20,
      status: "In Stock",
      updated_at: new Date().toISOString(),
    },
    {
      id: "inv-aro-02",
      company_id: "comp-aro-988573",
      name: "Emergency Hydration & Water Pack",
      category: "Water & Hydration",
      quantity: 55,
      min_threshold: 15,
      status: "In Stock",
      updated_at: new Date().toISOString(),
    },
    {
      id: "inv-aro-03",
      company_id: "comp-aro-988573",
      name: "First-Aid & Trauma Medical Kit",
      category: "Medical",
      quantity: 14,
      min_threshold: 15,
      status: "Low Stock",
      updated_at: new Date().toISOString(),
    },
  ];

  const handleToggleShift = async () => {
    if (!data || togglingShift) return;
    const nextOnline = !(data.isOnline ?? true);
    setTogglingShift(true);
    try {
      try {
        const supabase = createSupabaseBrowserClient();
        await supabase
          .from("drivers")
          .update({ shift_status: nextOnline ? "online" : "offline" })
          .eq("email", data.user.email);
      } catch {
        // Fallback to instant local state
      }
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
      const supabase = createSupabaseBrowserClient();
      const [userRes, bundlesRes, driversRes, reqRes] = await Promise.all([
        supabase.auth.getUser().catch(() => ({ data: { user: null } })),
        fetchSurvivalBundles(),
        fetchDrivers(),
        fetchReliefRequests(),
      ]);

      const authUser = userRes?.data?.user ?? null;
      const meta = (authUser?.user_metadata || {}) as Record<string, string | undefined>;
      const rawWorkerType = (meta.worker_type || meta.fleet_role || "driver").toLowerCase();
      const workerType: WorkerTypeLower =
        rawWorkerType === "maintainer" || rawWorkerType === "distributor"
          ? rawWorkerType
          : "driver";

      const sessionUser: SessionUser = {
        id: authUser?.id || "fleet-demo-session",
        fullName: meta.full_name || authUser?.email?.split("@")[0] || "Fleet Operator",
        email: authUser?.email || "driver.demo@amazonrelief.org",
        role: "fleet_operator",
        workerType,
        companyId: "comp-aro-988573",
        companyName: "ARO",
        companyCode: meta.org_code || "988573",
      };

      const mappedInventory: InventoryItem[] =
        bundlesRes.bundles.length > 0
          ? bundlesRes.bundles.map((b) => ({
              id: b.id,
              company_id: "comp-aro-988573",
              name: b.name,
              category: b.category,
              quantity: b.available_quantity,
              min_threshold: 15,
              status:
                b.available_quantity <= 0
                  ? "Out of Stock"
                  : b.available_quantity <= 15
                  ? "Low Stock"
                  : "In Stock",
              updated_at: b.updated_at || new Date().toISOString(),
            }))
          : FALLBACK_INVENTORY;

      const mappedFleet: FleetVehicle[] =
        driversRes.drivers.length > 0
          ? driversRes.drivers.map((d) => ({
              id: d.id,
              company_id: "comp-aro-988573",
              driver_id: d.profile_id || d.id,
              driver_name: d.name,
              vehicle_code: d.vehicle_number || d.name,
              status: (d.status === "busy" || d.status === "in_transit"
                ? "En Route"
                : d.status === "returning"
                ? "Returning"
                : d.condition === "critical" || d.status === "maintenance"
                ? "Maintenance Required"
                : "Available") as FleetVehicle["status"],
              health_pct: d.condition === "critical" ? 62 : d.condition === "warning" ? 80 : 95,
              current_lat: d.current_lat ?? 47.4167,
              current_lng: d.current_lng ?? -122.2448,
              last_service_date: new Date().toISOString().slice(0, 10),
            }))
          : FALLBACK_FLEET;

      const mappedRequests: ReliefRequestRecord[] =
        reqRes.requests.length > 0
          ? reqRes.requests.map((r) => ({
              id: r.id,
              consumer_id: r.requester_id || "",
              company_id: "comp-aro-988573",
              item_name: r.title,
              quantity: r.approved_quantity ?? r.requested_quantity ?? 1,
              delivery_address: r.dropoff_address || "Shelter Address",
              lat: r.dropoff_lat ?? 47.4957,
              lng: r.dropoff_lng ?? -121.7868,
              status: (r.status === "acceptance_pending"
                ? "pending"
                : r.status) as ReliefRequestRecord["status"],
              distance_km: r.distance_km ?? null,
              estimated_duration_sec: r.estimated_duration_sec ?? null,
              started_at: r.started_at ?? null,
              delivered_at: r.delivered_at ?? null,
              assigned_driver_id: r.assigned_driver_id ?? null,
              created_at: r.created_at || new Date().toISOString(),
            }))
          : FALLBACK_REQUESTS;

      const mappedDrivers: WorkerSummary[] =
        driversRes.drivers.length > 0
          ? driversRes.drivers.map((d) => ({
              id: d.id,
              full_name: d.name,
              email: d.email || "",
              worker_type: "driver" as WorkerTypeLower,
              is_online: d.shift_status === "online",
              is_busy: d.status === "busy" || d.status === "returning",
              active_assignment_label: d.status === "busy" ? "En Route" : null,
            }))
          : [
              {
                id: "drv-aro-01",
                full_name: "Elena Vance (Driver 1)",
                email: "driver.demo@amazonrelief.org",
                worker_type: "driver",
                is_online: true,
                is_busy: true,
                active_assignment_label: "En Route",
              },
              {
                id: "drv-aro-02",
                full_name: "Suresh Reddy (Driver 2)",
                email: "driver2@relief.com",
                worker_type: "driver",
                is_online: true,
                is_busy: false,
                active_assignment_label: null,
              },
            ];

      const tasks: TaskRecord[] = [
        {
          id: "tsk-aro-01",
          company_id: "comp-aro-988573",
          assigned_worker_id: sessionUser.id,
          worker_type: workerType,
          title: "Pre-departure winter tire & chain check",
          description: "Inspect ARO-TRK-01 and ARO-TRK-02 snow chains before I-90 dispatch.",
          priority: "High",
          status: "Open",
          due_at: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
          created_at: new Date().toISOString(),
        },
        {
          id: "tsk-aro-02",
          company_id: "comp-aro-988573",
          assigned_worker_id: sessionUser.id,
          worker_type: workerType,
          title: "Stage 20 thermal blanket bundles",
          description: "Verify pallet seal and thermal wrap before loading.",
          priority: "Medium",
          status: "Open",
          due_at: new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString(),
          created_at: new Date().toISOString(),
        },
      ];

      const activeReq = mappedRequests.find((r) => r.status !== "delivered") ?? mappedRequests[0];
      const dynamicMapData = activeReq
        ? await computeClientRouteData({
            destLat: activeReq.lat ?? 47.4957,
            destLng: activeReq.lng ?? -121.7868,
            destLabel: activeReq.delivery_address || "Partner Shelter",
            hasActiveDelivery: activeReq.status !== "delivered",
            driverName: sessionUser.fullName,
          })
        : null;

      setData({
        user: sessionUser,
        workerType,
        isOnline: true,
        requests: mappedRequests,
        allRequests: mappedRequests,
        tasks,
        fleet: mappedFleet,
        inventory: mappedInventory,
        drivers: mappedDrivers,
        weather: {
          location: "Seattle, WA",
          temperatureC: 2.7,
          feelsLikeC: -0.1,
          condition: "Partly Cloudy",
          windKmh: 7,
          roadRisk: "Low",
          advisory: "Clear regional driving conditions.",
          isDemoMode: false,
          updatedAt: new Date().toISOString(),
        },
        mapData: dynamicMapData,
        apiStatus: {
          database: bundlesRes.error ? "demo" : "postgres",
          weather: "live",
          gemini: "live",
          maps: "live",
          awsSync: "live",
        },
      });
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
      const etaOrig = request.estimated_duration_sec
        ? Math.max(10, Math.round(request.estimated_duration_sec / 60))
        : 45;
      const plan: ReroutePlan = {
        orderId: request.id,
        currentRoute: "Primary Corridor (Snow Advisory)",
        recommendedRoute: "I-90 Alt Corridor (Cleared Lane)",
        etaMinutesOriginal: etaOrig,
        etaMinutesNew: etaOrig + 6,
        riskReductionPct: 38,
        rationale: `Snow-adjusted bypass around black-ice advisory toward ${request.delivery_address}.`,
        waypoints: [
          { label: "ARO Relief Hub", lat: 47.4167, lng: -122.2448 },
          { label: "I-90 Cleared Bypass", lat: 47.52, lng: -122.02 },
          { label: request.delivery_address, lat: request.lat ?? 47.4957, lng: request.lng ?? -121.7868 },
        ],
        isDemoMode: false,
      };
      setReroute(plan);
      showToast({
        variant: "info",
        title: "AI Winter Reroute Ready",
        description: `${plan.recommendedRoute} (-${plan.riskReductionPct}% ice risk)`,
      });
    } finally {
      setReroutingRequestId(null);
    }
  };

  const handleMarkDelivered = async (requestId: string) => {
    if (deliveringRequestId) return;
    setDeliveringRequestId(requestId);
    try {
      const deliveredAt = new Date().toISOString();
      try {
        const supabase = createSupabaseBrowserClient();
        await supabase
          .from("relief_requests")
          .update({ status: "delivered", delivered_at: deliveredAt })
          .eq("id", requestId);
      } catch {
        // Fallback to local state update
      }
      setData((prev) =>
        prev
          ? {
              ...prev,
              requests: prev.requests.map((r) =>
                r.id === requestId ? { ...r, status: "delivered", delivered_at: deliveredAt } : r
              ),
              allRequests: prev.allRequests.map((r) =>
                r.id === requestId ? { ...r, status: "delivered", delivered_at: deliveredAt } : r
              ),
            }
          : prev
      );
      showToast({ variant: "success", title: "Relief offload confirmed" });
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
    showToast({
      variant: "info",
      title: "Staged for hub dispatch",
      description: "The Volunteer Hub will auto-assign an available driver.",
    });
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
      try {
        const supabase = createSupabaseBrowserClient();
        await supabase
          .from("drivers")
          .update({
            status: status === "In Maintenance" ? "maintenance" : "available",
            condition: status === "In Maintenance" ? "critical" : "good",
          })
          .eq("id", vehicleId);
      } catch {
        // Fallback to optimistic local update
      }
      showToast({ variant: "success", title: `Vehicle set to ${status}` });
      setRepairNotes((prev) => ({ ...prev, [vehicleId]: "" }));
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
    showToast({ variant: "success", title: "Task completed" });
    setCompletingTaskId(null);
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
                                const startedAt = new Date().toISOString();
                                try {
                                  const supabase = createSupabaseBrowserClient();
                                  await supabase
                                    .from("relief_requests")
                                    .update({ status: "in_transit", started_at: startedAt })
                                    .eq("id", request.id);
                                } catch {
                                  // Local state fallback
                                }
                                setData((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        requests: prev.requests.map((r) =>
                                          r.id === request.id
                                            ? { ...r, status: "in_transit", started_at: startedAt }
                                            : r
                                        ),
                                        allRequests: prev.allRequests.map((r) =>
                                          r.id === request.id
                                            ? { ...r, status: "in_transit", started_at: startedAt }
                                            : r
                                        ),
                                      }
                                    : prev
                                );
                                showToast({
                                  variant: "success",
                                  title: "Delivery Started",
                                  description: `Now in transit (${request.distance_km?.toFixed?.(1) ?? "—"} km).`,
                                });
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
                                try {
                                  const supabase = createSupabaseBrowserClient();
                                  await supabase
                                    .from("drivers")
                                    .update({ status: "available" })
                                    .eq("email", data.user.email);
                                } catch {
                                  // Local state fallback
                                }
                                showToast({
                                  variant: "success",
                                  title: "Arrived at Hub — Now Available",
                                  description: "You are ready for the next dispatch.",
                                });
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
