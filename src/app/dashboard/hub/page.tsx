"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  Boxes,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  Plus,
  ShieldAlert,
  Truck,
  UploadCloud,
  Users,
} from "lucide-react";
import { ActiveVolunteerBar } from "@/components/dashboard/ActiveVolunteerBar";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { FactoryGuardPredictions } from "@/components/dashboard/FactoryGuardPredictions";
import { PredictiveReliefForecast } from "@/components/dashboard/PredictiveReliefForecast";
import { TrucksFleetHealth } from "@/components/dashboard/TrucksFleetHealth";
import { VolunteerLoginModal } from "@/components/dashboard/VolunteerLoginModal";
import { WeatherAdvisoryCard } from "@/components/dashboard/WeatherAdvisoryCard";
import { useToast } from "@/components/ToastProvider";
import {
  getLoggedInVolunteer,
  getViewedVolunteerName,
  listVolunteers,
  setViewedVolunteerName,
  subscribeVolunteerSync,
  type VolunteerRecord,
} from "@/lib/volunteer-store";
import { createSupabaseBrowserClient } from "@/lib/supabase-browser";
import {
  fetchDrivers,
  fetchReliefRequests,
  fetchSurvivalBundles,
} from "@/lib/supabase-aro";
import { useSupabaseRealtime } from "@/lib/use-supabase-realtime";
import type {
  ApiModeStatus,
  FleetVehicle,
  InventoryItem,
  OnboardingInvite,
  PredictiveInsight,
  ReliefRequestRecord,
  SessionUser,
  TaskPriority,
  TaskRecord,
  WeatherAdvisory,
  WorkerSummary,
  WorkerTypeLower,
} from "@/types/domain";

interface HubPayload {
  user: SessionUser;
  kpis: {
    activeRequests: number;
    lowStockAlerts: number;
    activeFleet: number;
    openEscalations: number;
  };
  inventory: InventoryItem[];
  requests: ReliefRequestRecord[];
  tasks: TaskRecord[];
  fleet: FleetVehicle[];
  workers: WorkerSummary[];
  invites?: OnboardingInvite[];
  weather: WeatherAdvisory;
  insights: PredictiveInsight[];
  apiStatus: ApiModeStatus;
}

const BUNDLE_CATEGORIES = [
  "Blanket Bundles",
  "Thermal Outerwear",
  "First-Aid Kits",
  "Heating Elements",
];

const FLEET_ROLE_LABEL: Record<WorkerTypeLower, string> = {
  driver: "Driver",
  maintainer: "Maintainer",
  distributor: "Distributor",
};

export default function VolunteerHubDashboardPage() {
  const { showToast } = useToast();
  const [data, setData] = useState<HubPayload | null>(null);
  const [volunteers, setVolunteers] = useState<VolunteerRecord[]>([]);
  const [loggedInVol, setLoggedInVol] = useState<VolunteerRecord | null>(null);
  const [viewedVolName, setViewedVolName] = useState<string>("Riya Sharma");
  const [volLoginOpen, setVolLoginOpen] = useState(false);

  useEffect(() => {
    const syncVols = async () => {
      const res = await listVolunteers();
      setVolunteers(res.volunteers);
      const sess = getLoggedInVolunteer();
      setLoggedInVol(sess);
      const saved = getViewedVolunteerName();
      if (saved && res.volunteers.some((v) => v.fullName.toLowerCase() === saved.toLowerCase())) {
        setViewedVolName(saved);
      } else if (sess) {
        setViewedVolName(sess.fullName);
      } else if (res.volunteers[0]) {
        setViewedVolName(res.volunteers[0].fullName);
      }
    };
    void syncVols();
    const unsub = subscribeVolunteerSync(() => void syncVols());
    return () => unsub();
  }, []);

  const viewedVol =
    volunteers.find((v) => v.fullName.toLowerCase() === viewedVolName.toLowerCase()) ||
    volunteers[0] ||
    null;
  const isVolReadOnly =
    Boolean(viewedVol) &&
    (!loggedInVol || loggedInVol.email.toLowerCase() !== viewedVol!.email.toLowerCase());

  const [section, setSection] = useState<
    "overview" | "inventory" | "dispatch" | "trucks" | "insights" | "problem-report"
  >("overview");
  const [copiedCode, setCopiedCode] = useState(false);

  const [invName, setInvName] = useState("");
  const [invCat, setInvCat] = useState(BUNDLE_CATEGORIES[0]);
  const [invQty, setInvQty] = useState(25);
  const [invMin, setInvMin] = useState(15);
  const [savingInv, setSavingInv] = useState(false);
  const [adjustingId, setAdjustingId] = useState<string | null>(null);
  const [assigningRequestId, setAssigningRequestId] = useState<string | null>(null);
  const [approvingRequestId, setApprovingRequestId] = useState<string | null>(null);
  const [importingCsv, setImportingCsv] = useState(false);

  const [taskTitle, setTaskTitle] = useState("");
  const [taskDesc, setTaskDesc] = useState("");
  const [taskPriority, setTaskPriority] = useState<TaskPriority>("High");
  const [taskWorkerType, setTaskWorkerType] = useState<WorkerTypeLower>("driver");
  const [taskWorkerId, setTaskWorkerId] = useState("");
  const [creatingTask, setCreatingTask] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [aiAutoPilot, setAiAutoPilot] = useState(false);
  const [togglingAutoPilot, setTogglingAutoPilot] = useState(false);

  useEffect(() => {
    try {
      const supabase = createSupabaseBrowserClient();
      void supabase
        .from("hub_settings")
        .select("ai_auto_accept")
        .limit(1)
        .maybeSingle()
        .then(({ data: row }: { data: { ai_auto_accept?: boolean } | null }) => {
          if (row && typeof row.ai_auto_accept === "boolean") {
            setAiAutoPilot(row.ai_auto_accept);
          }
        });
    } catch {
      // Ignore if unauthenticated
    }
  }, []);

  const handleToggleAutoPilot = async () => {
    if (togglingAutoPilot) return;
    setTogglingAutoPilot(true);
    const next = !aiAutoPilot;
    try {
      try {
        const supabase = createSupabaseBrowserClient();
        await supabase.from("hub_settings").update({ ai_auto_accept: next }).neq("id", "");
      } catch {
        // Optimistic local toggle
      }
      setAiAutoPilot(next);
      showToast({
        variant: next ? "success" : "info",
        title: next ? "AI Auto-Pilot Enabled" : "AI Auto-Pilot Disabled",
        description: next
          ? "New shelter orders will auto-accept (adjusting to live stock) & auto-dispatch online drivers."
          : "Orders will wait for manual Volunteer Hub approval.",
      });
    } finally {
      setTogglingAutoPilot(false);
    }
  };

  const loadData = async () => {
    try {
      setLoadError(null);
      const [bundlesRes, driversRes, reqRes] = await Promise.all([
        fetchSurvivalBundles(),
        fetchDrivers(),
        fetchReliefRequests(),
      ]);

      const mappedInventory: InventoryItem[] = bundlesRes.bundles.map((b) => ({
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
      }));

      const mappedFleet: FleetVehicle[] = driversRes.drivers.map((d) => ({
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
      }));

      const mappedRequests: ReliefRequestRecord[] = reqRes.requests.map((r) => ({
        id: r.id,
        consumer_id: r.requester_id || "",
        company_id: "comp-aro-988573",
        item_name: r.title,
        quantity: r.approved_quantity ?? r.requested_quantity ?? 1,
        delivery_address: r.dropoff_address || "Shelter Address",
        lat: r.dropoff_lat ?? 47.4957,
        lng: r.dropoff_lng ?? -121.7868,
        status: (r.status === "acceptance_pending" ? "pending" : r.status) as ReliefRequestRecord["status"],
        distance_km: r.distance_km ?? null,
        estimated_duration_sec: r.estimated_duration_sec ?? null,
        started_at: r.started_at ?? null,
        delivered_at: r.delivered_at ?? null,
        assigned_driver_id: r.assigned_driver_id ?? null,
        created_at: r.created_at || new Date().toISOString(),
      }));

      setData({
        user: {
          id: "hub-session",
          fullName: "Volunteer Hub",
          email: "hub.demo@amazonrelief.org",
          role: "volunteer_donor",
          workerType: null,
          companyId: "comp-aro-988573",
          companyName: "ARO",
          companyCode: "988573",
        },
        kpis: {
          activeRequests: mappedRequests.filter((r) => r.status !== "delivered").length,
          lowStockAlerts: mappedInventory.filter((i) => i.status !== "In Stock").length,
          activeFleet: mappedFleet.filter((v) => v.status !== "Maintenance Required").length,
          openEscalations: mappedFleet.filter((v) => v.status === "Maintenance Required").length,
        },
        inventory: mappedInventory,
        requests: mappedRequests,
        tasks: [],
        fleet: mappedFleet,
        workers: driversRes.drivers.map((d) => ({
          id: d.id,
          full_name: d.name,
          email: d.email || "",
          worker_type: "driver" as WorkerTypeLower,
          is_online: d.shift_status === "online",
          is_busy: d.status === "busy" || d.status === "returning",
          active_assignment_label: d.status === "busy" ? "En Route" : null,
        })),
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
        insights: [],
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
  }, "aro-hub-realtime");

  const copyHubCode = async () => {
    const code = data?.user.companyCode;
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      showToast({
        variant: "info",
        title: "Hub code copied",
        description: `Share ${code} with Fleet Operators & Partner Shelters joining ${data.user.companyName}.`,
      });
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Ignore
    }
  };

  const handleAddInventory = async (e: FormEvent) => {
    e.preventDefault();
    if (!invName.trim() || savingInv) return;
    setSavingInv(true);
    try {
      const res = await fetch("/api/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: invName,
          category: invCat,
          quantity: Number(invQty),
          minThreshold: Number(invMin),
        }),
      });
      if (!res.ok) {
        showToast({ variant: "error", title: "Failed to save bundle" });
        return;
      }
      showToast({ variant: "success", title: "Donated inventory updated", description: `${invName} saved.` });
      setInvName("");
      await loadData();
    } finally {
      setSavingInv(false);
    }
  };

  const handleAdjustStock = async (item: InventoryItem, delta: number) => {
    if (adjustingId) return;
    const nextQty = Math.max(0, item.quantity + delta);
    setData((prev) =>
      prev
        ? {
            ...prev,
            inventory: prev.inventory.map((i) =>
              i.id === item.id
                ? {
                    ...i,
                    quantity: nextQty,
                    status:
                      nextQty <= 0
                        ? "Out of Stock"
                        : nextQty <= i.min_threshold
                        ? "Low Stock"
                        : "In Stock",
                  }
                : i
            ),
          }
        : prev
    );
    setAdjustingId(item.id);
    try {
      const res = await fetch(`/api/inventory/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quantity: nextQty }),
      });
      if (res.ok) await loadData();
    } finally {
      setAdjustingId(null);
    }
  };

  const handleApproveOrder = async (requestId: string) => {
    if (approvingRequestId) return;
    setApprovingRequestId(requestId);
    try {
      const res = await fetch(`/api/orders/${requestId}/approve`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        showToast({
          variant: "error",
          title: "Approval failed",
          description: json.error || "Unable to approve request.",
        });
        return;
      }
      if (json.queued) {
        showToast({
          variant: "info",
          title: "Queued — All drivers busy",
          description:
            json.reason || "All drivers busy — awaiting return. Maintainer & Distributor notified.",
        });
      } else {
        showToast({
          variant: "success",
          title: "Approved & Auto-Dispatched",
          description: json.message || "Driver dispatched automatically.",
        });
      }
      await loadData();
    } finally {
      setApprovingRequestId(null);
    }
  };

  const handleCsvUpload = async (file: File | undefined) => {
    if (!file || importingCsv) return;
    setImportingCsv(true);
    try {
      const csvText = await file.text();
      const res = await fetch("/api/hub/import-csv", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csvText }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast({
          variant: "error",
          title: "CSV import failed",
          description: json.error || "Check CSV headers and try again.",
        });
        return;
      }
      showToast({
        variant: "success",
        title: "CSV Bulk Onboarding Complete",
        description: `Added ${json.trucksAdded ?? 0} trucks and ${json.workersInvited ?? 0} worker invites.`,
      });
      await loadData();
    } finally {
      setImportingCsv(false);
    }
  };

  const handleAssignOrder = async (requestId: string, workerId: string) => {
    setAssigningRequestId(requestId);
    try {
      const res = await fetch(`/api/orders/${requestId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assignedDriverId: workerId || null,
          status: workerId ? "in_transit" : "pending",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast({
          variant: "error",
          title: res.status === 409 ? "Zero Double-Booking Blocked" : "Dispatch failed",
          description: json.error,
        });
        return;
      }
      showToast({
        variant: "success",
        title: "Relief manifest dispatched",
        description: "Fleet Operator assigned cleanly.",
      });
      await loadData();
    } finally {
      setAssigningRequestId(null);
    }
  };

  const handleCreateTask = async (e: FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim() || creatingTask) return;
    setCreatingTask(true);
    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: taskTitle,
          description: taskDesc,
          priority: taskPriority,
          workerType: taskWorkerType,
          assignedWorkerId: taskWorkerId || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast({
          variant: "error",
          title: res.status === 409 ? "Zero Double-Booking Blocked" : "Task creation failed",
          description: json.error,
        });
        return;
      }
      showToast({
        variant: "success",
        title: "Fleet mission task created",
        description: taskWorkerId ? "Operator assigned and notified." : "Queued in Open status.",
      });
      setTaskTitle("");
      setTaskDesc("");
      setTaskWorkerId("");
      await loadData();
    } finally {
      setCreatingTask(false);
    }
  };

  if (!data) {
    if (loadError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#050b18] p-4">
          <div className="w-full max-w-md rounded-2xl border border-rose-500/45 bg-[#07162a] p-6 text-center space-y-4">
            <p className="text-sm font-bold text-rose-300">
              Unable to Load Volunteer Operations Hub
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
        Loading Volunteer Operations Hub...
      </div>
    );
  }

  return (
    <DashboardShell
      user={data.user}
      apiStatus={data.apiStatus}
      title="Volunteer Operations Hub"
      subtitle="Manage donated relief bundles, dispatch manifests with Zero Double-Booking, and monitor cold-snap depletion forecasts."
      activeSection={section}
      onSelectNav={(id) =>
        setSection(
          id as
            | "overview"
            | "inventory"
            | "dispatch"
            | "trucks"
            | "insights"
            | "problem-report"
        )
      }
      onStateMutated={() => void loadData()}
      navItems={[
        { id: "overview", label: "Hub Overview" },
        { id: "inventory", label: "Bundles" },
        { id: "dispatch", label: "Dispatch" },
        { id: "trucks", label: "Trucks" },
        { id: "insights", label: "Predictions" },
      ]}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ActiveVolunteerBar
          volunteers={volunteers}
          loggedInVolunteer={loggedInVol}
          viewedVolunteerName={viewedVolName}
          onSelectVolunteer={(vol) => {
            setViewedVolName(vol.fullName);
            setViewedVolunteerName(vol.fullName);
          }}
        />
        <a
          href="/dashboard/blanket-run/"
          className="rounded-xl border border-sky-400/35 bg-[#0b1f3a] px-3 py-2 text-xs font-semibold text-sky-200 hover:text-white"
        >
          Open AWS Blanket Run →
        </a>
      </div>

      {isVolReadOnly && viewedVol && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/50 bg-[#261a06] px-4 py-2.5 text-xs text-amber-100">
          <span>
            Viewing <strong>{viewedVol.fullName}&apos;s</strong> dashboard{" "}
            <strong className="text-amber-300">(Read-Only)</strong>. Sign in as{" "}
            <strong>{viewedVol.fullName}</strong> to make changes.
          </span>
          <button
            type="button"
            onClick={() => setVolLoginOpen(true)}
            className="rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-bold text-[#050b18] hover:bg-amber-400"
          >
            Sign in as {viewedVol.fullName.split(" ")[0]}
          </button>
        </div>
      )}

      <VolunteerLoginModal
        open={volLoginOpen}
        targetVolunteer={viewedVol}
        onClose={() => setVolLoginOpen(false)}
        onAuthenticated={(vol) => {
          setLoggedInVol(vol);
          setViewedVolName(vol.fullName);
        }}
      />

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={copyHubCode}
          className="inline-flex items-center gap-2 rounded-xl border border-sky-400/45 bg-[#07162a] px-3.5 py-2.5 font-mono text-xs font-bold text-sky-300 transition hover:bg-[#0b1f3a] hover:text-white"
        >
          <span>
            {data.user.companyName} Hub Code: {data.user.companyCode || "988573"}
          </span>
          {copiedCode ? (
            <Check className="h-3.5 w-3.5 text-emerald-400" />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
        </button>

        <div className="rounded-xl border border-sky-400/35 bg-[#07162a] px-3.5 py-2 flex items-center gap-2">
          <Truck className="h-4 w-4 text-sky-400" />
          <span className="text-xs text-slate-300">Active Missions:</span>
          <span className="text-sm font-bold text-white">{data.kpis.activeRequests}</span>
        </div>

        <div className="rounded-xl border border-sky-400/35 bg-[#07162a] px-3.5 py-2 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-amber-400" />
          <span className="text-xs text-slate-300">Depletion Alerts:</span>
          <span className="text-sm font-bold text-amber-300">{data.kpis.lowStockAlerts}</span>
        </div>

        <div className="rounded-xl border border-sky-400/35 bg-[#07162a] px-3.5 py-2 flex items-center gap-2">
          <Boxes className="h-4 w-4 text-emerald-400" />
          <span className="text-xs text-slate-300">Active Fleet:</span>
          <span className="text-sm font-bold text-emerald-400">{data.kpis.activeFleet}</span>
        </div>

        <div className="rounded-xl border border-sky-400/35 bg-[#07162a] px-3.5 py-2 flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-rose-400" />
          <span className="text-xs text-slate-300">Escalations:</span>
          <span className="text-sm font-bold text-rose-300">{data.kpis.openEscalations}</span>
        </div>

        <button
          type="button"
          disabled={togglingAutoPilot}
          onClick={() => void handleToggleAutoPilot()}
          className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
            aiAutoPilot
              ? "border-violet-400/70 bg-violet-950/80 text-violet-100 shadow-[0_0_20px_rgba(139,92,246,0.35)]"
              : "border-sky-400/35 bg-[#07162a] text-slate-300 hover:border-violet-400/50 hover:text-white"
          }`}
        >
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              aiAutoPilot ? "bg-violet-400 animate-pulse" : "bg-slate-500"
            }`}
          />
          {aiAutoPilot ? "AI Auto-Pilot: ON" : "AI Auto-Pilot: OFF"}
        </button>
      </div>

      {(section === "overview" || section === "inventory") && (
        <section className="rounded-2xl border border-sky-400/35 bg-[#07162a] p-4 space-y-3">
          <h2 className="text-sm font-bold text-white">
            Donated Inventory &amp; Standardized Relief Bundles
          </h2>

          <form onSubmit={handleAddInventory} className="grid gap-2 sm:grid-cols-5">
            <input
              type="text"
              placeholder="Bundle name (e.g., Wool Blanket 10-pack)"
              value={invName}
              onChange={(e) => setInvName(e.target.value)}
              className="auth-input rounded-xl px-3 py-2 text-xs sm:col-span-2"
            />
            <select
              value={invCat}
              onChange={(e) => setInvCat(e.target.value)}
              className="auth-input rounded-xl px-3 py-2 text-xs bg-[#061224]"
            >
              {BUNDLE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat} className="bg-[#07182e]">
                  {cat}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={0}
                title="Quantity"
                value={invQty}
                onChange={(e) => setInvQty(Number(e.target.value))}
                className="auth-input rounded-xl px-2 py-2 text-xs"
              />
              <input
                type="number"
                min={0}
                title="Min Threshold"
                value={invMin}
                onChange={(e) => setInvMin(Number(e.target.value))}
                className="auth-input rounded-xl px-2 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={savingInv}
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#007CC3] px-3 py-2 text-xs font-semibold text-white hover:bg-[#008be0] disabled:opacity-60"
            >
              {savingInv ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
              Save Bundle
            </button>
          </form>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[620px]">
              <thead className="border-b border-sky-500/25 text-[10px] uppercase tracking-wider text-slate-300">
                <tr>
                  <th className="py-2 pr-3">Bundle Name</th>
                  <th className="py-2 pr-3">Category</th>
                  <th className="py-2 pr-3">Qty</th>
                  <th className="py-2 pr-3">Min</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Adjust</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sky-500/15 text-slate-200">
                {data.inventory.map((item) => (
                  <tr key={item.id}>
                    <td className="py-2 pr-3 font-semibold text-white">{item.name}</td>
                    <td className="py-2 pr-3 text-slate-300">{item.category}</td>
                    <td className="py-2 pr-3 font-mono font-bold">{item.quantity}</td>
                    <td className="py-2 pr-3 font-mono text-slate-400">{item.min_threshold}</td>
                    <td className="py-2 pr-3">
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                          item.status === "Out of Stock"
                            ? "border-rose-500/50 bg-[#2a0c18] text-rose-300"
                            : item.status === "Low Stock"
                            ? "border-amber-500/50 bg-[#261a06] text-amber-300"
                            : "border-emerald-500/40 bg-[#06232a] text-emerald-300"
                        }`}
                      >
                        {item.status}
                      </span>
                    </td>
                    <td className="py-2 flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={adjustingId === item.id}
                        onClick={() => handleAdjustStock(item, -5)}
                        className="rounded-lg border border-sky-500/35 bg-[#0b1f3a] px-2 py-1 font-mono text-[10px] text-slate-200 hover:bg-[#102b4f] disabled:opacity-50"
                      >
                        -5
                      </button>
                      <button
                        type="button"
                        disabled={adjustingId === item.id}
                        onClick={() => handleAdjustStock(item, 10)}
                        className="rounded-lg border border-sky-500/35 bg-[#0b1f3a] px-2 py-1 font-mono text-[10px] text-sky-300 hover:bg-[#102b4f] disabled:opacity-50"
                      >
                        +10
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {(section === "overview" || section === "dispatch") && (
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2 items-start">
            <section className="rounded-2xl border border-sky-400/35 bg-[#07162a] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-white">Relief Manifest Dispatch</h2>
                <span className="rounded-md border border-emerald-500/40 bg-[#06232a] px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                  Zero Double-Booking
                </span>
              </div>
              <div className="space-y-2.5">
                {data.requests.map((order) => (
                  <div
                    key={order.id}
                    className="rounded-xl border border-sky-400/25 bg-[#0b1f3a] p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-white">
                          {order.item_name} (×{order.quantity})
                        </p>
                        <p className="text-[11px] text-slate-300">{order.delivery_address}</p>
                      </div>
                      <span className="rounded-md border border-sky-400/35 bg-[#07162a] px-2 py-0.5 text-[10px] font-bold text-sky-300">
                        {order.status.replace("_", " ").toUpperCase()}
                      </span>
                    </div>

                    {(order.status === "pending" || order.status === "accepted") && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={approvingRequestId === order.id}
                          onClick={() => void handleApproveOrder(order.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-emerald-500 disabled:opacity-60"
                        >
                          {approvingRequestId === order.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-3 w-3" />
                          )}
                          Approve &amp; Auto-Dispatch
                        </button>
                        {order.status === "accepted" && (
                          <span className="text-[10px] font-semibold text-amber-300">
                            All drivers busy — awaiting return
                          </span>
                        )}
                      </div>
                    )}

                    {order.status !== "delivered" && (
                      <select
                        disabled={assigningRequestId === order.id}
                        value={order.assigned_driver_id || ""}
                        onChange={(e) => handleAssignOrder(order.id, e.target.value)}
                        className="auth-input w-full rounded-lg px-2.5 py-1.5 text-xs bg-[#061224]"
                      >
                        <option value="" className="bg-[#07182e]">
                          Unassigned — select Driver / Worker...
                        </option>
                        {data.workers.map((w) => (
                          <option key={w.id} value={w.id} className="bg-[#07182e]">
                            {w.full_name} ({FLEET_ROLE_LABEL[w.worker_type]}){" "}
                            {w.is_busy
                              ? "— BUSY"
                              : w.worker_type === "driver"
                              ? w.is_online
                                ? "— Online & Available"
                                : "— Offline"
                              : "— Available"}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-2xl border border-sky-400/35 bg-[#07162a] p-4 space-y-3">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <Users className="h-4 w-4 text-sky-400" />
                Assign Fleet Task
              </h2>
              <form onSubmit={handleCreateTask} className="space-y-2.5">
                <input
                  type="text"
                  placeholder="Task title (e.g., Stage 40 Blanket Bundles)"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  className="auth-input w-full rounded-xl px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  placeholder="Mission instructions"
                  value={taskDesc}
                  onChange={(e) => setTaskDesc(e.target.value)}
                  className="auth-input w-full rounded-xl px-3 py-2 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={taskWorkerType}
                    onChange={(e) => setTaskWorkerType(e.target.value as WorkerTypeLower)}
                    className="auth-input rounded-xl px-2.5 py-2 text-xs bg-[#061224]"
                  >
                    <option value="driver" className="bg-[#07182e]">Driver</option>
                    <option value="maintainer" className="bg-[#07182e]">Maintainer</option>
                    <option value="distributor" className="bg-[#07182e]">Distributor</option>
                  </select>
                  <select
                    value={taskPriority}
                    onChange={(e) => setTaskPriority(e.target.value as TaskPriority)}
                    className="auth-input rounded-xl px-2.5 py-2 text-xs bg-[#061224]"
                  >
                    <option value="Low" className="bg-[#07182e]">Low</option>
                    <option value="Medium" className="bg-[#07182e]">Medium</option>
                    <option value="High" className="bg-[#07182e]">High</option>
                    <option value="Critical" className="bg-[#07182e]">Critical</option>
                  </select>
                </div>
                <select
                  value={taskWorkerId}
                  onChange={(e) => setTaskWorkerId(e.target.value)}
                  className="auth-input w-full rounded-xl px-2.5 py-2 text-xs bg-[#061224]"
                >
                  <option value="" className="bg-[#07182e]">Leave Open (Unassigned)</option>
                  {data.workers.map((w) => (
                    <option key={w.id} value={w.id} className="bg-[#07182e]">
                      {w.full_name} ({FLEET_ROLE_LABEL[w.worker_type]}){" "}
                      {w.is_busy ? `— BUSY: ${w.active_assignment_label}` : "— Available"}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  disabled={creatingTask}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#007CC3] py-2 text-xs font-semibold text-white transition hover:bg-[#008be0] disabled:opacity-60"
                >
                  {creatingTask && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Assign Task (Zero Double-Booking Checked)
                </button>
              </form>
            </section>
          </div>

          {/* 5-Truck Fleet Status + CSV Bulk Onboarding */}
          <div className="grid gap-4 lg:grid-cols-3 items-start">
            <section className="rounded-2xl border border-sky-400/35 bg-[#07162a] p-4 lg:col-span-2 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <Truck className="h-4 w-4 text-sky-400" />
                  Default 5-Truck Fleet ({data.fleet.length} Total)
                </h2>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#007CC3] px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[#008be0]">
                  {importingCsv ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <UploadCloud className="h-3.5 w-3.5" />
                  )}
                  Upload Trucks / Workers CSV
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    className="hidden"
                    onChange={(e) => void handleCsvUpload(e.target.files?.[0])}
                  />
                </label>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {data.fleet.map((v) => (
                  <div
                    key={v.id}
                    className="rounded-xl border border-sky-400/30 bg-[#0b1f3a] p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-white">
                        {v.vehicle_code}
                      </span>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                          v.status === "Maintenance Required" || v.status === "In Maintenance"
                            ? "border-rose-500/50 bg-[#2a0c18] text-rose-300"
                            : v.status === "Returning"
                            ? "border-amber-500/50 bg-[#261a06] text-amber-300"
                            : v.status === "En Route"
                            ? "border-sky-400/50 bg-[#07162a] text-sky-300"
                            : "border-emerald-500/40 bg-[#06232a] text-emerald-300"
                        }`}
                      >
                        {v.status}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300">
                      Driver: {v.driver_name || "Unassigned"}
                    </p>
                    <p className="font-mono text-[10px] text-sky-200">
                      Health: {v.health_pct ?? 95}%
                    </p>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-2xl border border-sky-400/35 bg-[#07162a] p-4 space-y-3">
              <h2 className="text-sm font-bold text-white">
                Pending Worker Invites ({data.invites?.length ?? 0})
              </h2>
              <p className="text-[11px] text-slate-300">
                CSV-imported workers are invited to create an account using Hub Code{" "}
                <span className="font-mono font-bold text-sky-300">
                  {data.user.companyCode || "988573"}
                </span>
                .
              </p>
              {(!data.invites || data.invites.length === 0) ? (
                <p className="text-xs text-slate-400">
                  No pending invites yet. Upload a CSV with columns: name, email, role (driver/maintainer/distributor) or vehicle_code.
                </p>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {data.invites.map((inv) => (
                    <div
                      key={inv.id}
                      className="rounded-xl border border-sky-400/25 bg-[#0b1f3a] p-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-white">{inv.full_name}</span>
                        <span className="rounded bg-[#07162a] px-1.5 py-0.5 font-mono text-[10px] text-sky-300">
                          {FLEET_ROLE_LABEL[inv.worker_type]}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-300">{inv.email}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {section === "trucks" && (
        <TrucksFleetHealth fleet={data.fleet} canManage onRefresh={loadData} />
      )}

      {(section === "overview" || section === "insights") && (
        <div className="space-y-4">
          <FactoryGuardPredictions variant="hub" />
          <PredictiveReliefForecast />
          <div className="grid gap-4 lg:grid-cols-3 items-start">
            <div className="lg:col-span-2 rounded-2xl border border-sky-400/35 bg-[#07162a] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-white">
                  Live Corridor Alerts
                </h2>
                <span className="font-mono text-[10px] text-emerald-300">
                  Live AI Monitoring
                </span>
              </div>
              <div className="grid gap-3 md:grid-cols-3">
                {data.insights.map((ins) => (
                  <div
                    key={ins.id}
                    className="rounded-xl border border-sky-400/25 bg-[#0b1f3a] p-3 space-y-1.5"
                  >
                    <span
                      className={`inline-block rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold ${
                        ins.severity === "critical"
                          ? "border-rose-500/50 bg-[#2a0c18] text-rose-300"
                          : ins.severity === "warning"
                          ? "border-amber-500/50 bg-[#261a06] text-amber-300"
                          : "border-sky-500/40 bg-[#07162a] text-sky-300"
                      }`}
                    >
                      {ins.metric}
                    </span>
                    <p className="text-xs font-bold text-white">{ins.title}</p>
                    <p className="text-[11px] leading-relaxed text-slate-300">{ins.detail}</p>
                  </div>
                ))}
              </div>
            </div>
            <WeatherAdvisoryCard weather={data.weather} />
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
