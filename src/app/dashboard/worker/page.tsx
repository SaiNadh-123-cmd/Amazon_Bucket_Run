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
import { WeatherAdvisoryCard } from "@/components/dashboard/WeatherAdvisoryCard";
import { useToast } from "@/components/ToastProvider";
import type {
  ApiModeStatus,
  FleetVehicle,
  InventoryItem,
  OrderRecord,
  OrderStatus,
  ReroutePlan,
  SessionUser,
  TaskRecord,
  VehicleStatus,
  WeatherAdvisory,
  WorkerSummary,
  WorkerTypeLower,
} from "@/types/domain";

interface WorkerPayload {
  user: SessionUser;
  workerType: WorkerTypeLower;
  orders: OrderRecord[];
  allOrders: OrderRecord[];
  tasks: TaskRecord[];
  fleet: FleetVehicle[];
  inventory: InventoryItem[];
  drivers: WorkerSummary[];
  weather: WeatherAdvisory;
  mapEmbedUrl: string | null;
  apiStatus: ApiModeStatus;
}

export default function WorkerDashboardPage() {
  const { showToast } = useToast();
  const [data, setData] = useState<WorkerPayload | null>(null);
  const [section, setSection] = useState("workspace");
  const [reroute, setReroute] = useState<ReroutePlan | null>(null);
  const [rerouting, setRerouting] = useState(false);
  const [repairNotes, setRepairNotes] = useState<Record<string, string>>({});
  const [selectedDriver, setSelectedDriver] = useState<Record<string, string>>({});

  const loadData = async () => {
    const res = await fetch("/api/dashboard/worker", { cache: "no-store" });
    if (!res.ok) return;
    setData(await res.json());
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleReroute = async (order: OrderRecord) => {
    setRerouting(true);
    try {
      const res = await fetch("/api/ai/reroute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: order.id,
          destination: order.delivery_address,
        }),
      });
      const json = await res.json();
      setReroute(json.plan);
      showToast({
        variant: "info",
        title: "AI Winter Reroute Ready",
        description: `${json.plan.recommendedRoute} (-${json.plan.riskReductionPct}% ice risk)`,
      });
    } finally {
      setRerouting(false);
    }
  };

  const handleOrderStatus = async (orderId: string, status: OrderStatus, deductStock = false) => {
    const res = await fetch(`/api/orders/${orderId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, deductStock }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast({ variant: "error", title: "Update failed", description: json.error });
      return;
    }
    showToast({ variant: "success", title: `Order marked ${status}` });
    await loadData();
  };

  const handleHandoffToDriver = async (orderId: string) => {
    const driverId = selectedDriver[orderId];
    if (!driverId) {
      showToast({ variant: "error", title: "Select a Driver first" });
      return;
    }
    const res = await fetch(`/api/orders/${orderId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        assignedWorkerId: driverId,
        status: "Dispatched",
        deductStock: true,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast({
        variant: "error",
        title: res.status === 409 ? "Zero Double-Booking Blocked" : "Handoff failed",
        description: json.error,
      });
      return;
    }
    showToast({
      variant: "success",
      title: "Handoff complete & stock deducted",
      description: "Order dispatched to driver.",
    });
    await loadData();
  };

  const handleVehicleUpdate = async (vehicleId: string, status: VehicleStatus) => {
    const res = await fetch(`/api/fleet/${vehicleId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status,
        repairNote: repairNotes[vehicleId] || `Vehicle set to ${status} by maintainer.`,
      }),
    });
    if (res.ok) {
      showToast({ variant: "success", title: `Vehicle set to ${status}` });
      setRepairNotes((prev) => ({ ...prev, [vehicleId]: "" }));
      await loadData();
    }
  };

  const handleTaskComplete = async (taskId: string) => {
    const res = await fetch(`/api/tasks/${taskId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "Completed" }),
    });
    if (res.ok) {
      showToast({ variant: "success", title: "Task completed" });
      await loadData();
    }
  };

  if (!data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#050b18] text-sm text-sky-200">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Loading Worker Operations Console...
      </div>
    );
  }

  const focusOrder = data.orders.find((o) => o.status !== "Delivered") ?? data.orders[0];
  const titleMap: Record<WorkerTypeLower, { title: string; subtitle: string }> = {
    driver: {
      title: "Driver Route & Delivery Console",
      subtitle: "Live assigned pickups, winter road advisories, and AI-assisted delivery rerouting.",
    },
    maintainer: {
      title: "Fleet Maintenance & Diagnostics",
      subtitle: "Monitor vehicle health, complete service queues, and log winter repair notes.",
    },
    distributor: {
      title: "Warehouse Distribution & Handoff",
      subtitle: "Pack incoming orders, hand off to available drivers, and deduct stock in real time.",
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
      onSelectNav={setSection}
      navItems={[
        { id: "workspace", label: `${data.workerType.charAt(0).toUpperCase() + data.workerType.slice(1)} View` },
        { id: "tasks", label: "Assigned Tasks" },
      ]}
    >
      {/* DRIVER VIEW */}
      {data.workerType === "driver" && (
        <div className="space-y-5">
          <div className="grid gap-5 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <InteractiveRouteMap
                embedUrl={data.mapEmbedUrl}
                destination={focusOrder?.delivery_address || "AGS Depot"}
                eta={focusOrder?.eta}
                reroute={reroute}
                isDemoMode={data.apiStatus.maps !== "live"}
              />
            </div>
            <WeatherAdvisoryCard weather={data.weather} />
          </div>

          <section className="hud-card rounded-2xl p-5 space-y-3">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Truck className="h-4 w-4 text-emerald-400" />
              Assigned Delivery Routes
            </h2>
            <div className="space-y-3">
              {data.orders.map((order) => (
                <div
                  key={order.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-500/25 bg-[#061224] p-4"
                >
                  <div>
                    <p className="text-sm font-bold text-white">
                      {order.item_name} (×{order.quantity})
                    </p>
                    <p className="text-xs text-slate-300">{order.delivery_address}</p>
                    <span className="mt-1 inline-block rounded-md border border-sky-500/35 bg-[#0b2342] px-2 py-0.5 font-mono text-[10px] font-bold text-sky-300">
                      Status: {order.status}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={rerouting}
                      onClick={() => handleReroute(order)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/50 bg-[#261a06] px-3 py-2 text-xs font-semibold text-amber-300 hover:bg-[#38270a]"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {rerouting ? "Computing..." : "AI Winter Reroute"}
                    </button>

                    {order.status === "Dispatched" && (
                      <button
                        type="button"
                        onClick={() => handleOrderStatus(order.id, "In Transit")}
                        className="rounded-xl bg-[#007CC3] px-3 py-2 text-xs font-semibold text-white hover:bg-[#008be0]"
                      >
                        Picked Up → In Transit
                      </button>
                    )}
                    {order.status === "In Transit" && (
                      <button
                        type="button"
                        onClick={() => handleOrderStatus(order.id, "Delivered")}
                        className="rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                      >
                        Mark Delivered
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* MAINTAINER VIEW */}
      {data.workerType === "maintainer" && (
        <div className="grid gap-5 lg:grid-cols-3">
          <section className="hud-card rounded-2xl p-5 lg:col-span-2 space-y-3">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Wrench className="h-4 w-4 text-violet-400" />
              Fleet Health &amp; Service Monitor
            </h2>
            <div className="space-y-3">
              {data.fleet.map((vehicle) => (
                <div
                  key={vehicle.id}
                  className="rounded-xl border border-sky-500/25 bg-[#061224] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-mono text-sm font-bold text-white">
                        {vehicle.vehicle_code}
                      </p>
                      <p className="text-xs text-slate-400">
                        Last service: {vehicle.last_service_date || "Not logged"} • Driver:{" "}
                        {vehicle.driver_name || "Unassigned"}
                      </p>
                    </div>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                        vehicle.status === "In Maintenance"
                          ? "border-rose-500/50 bg-[#2a0c18] text-rose-300"
                          : vehicle.status === "Active"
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
                      placeholder="Log repair / inspection note..."
                      value={repairNotes[vehicle.id] || ""}
                      onChange={(e) =>
                        setRepairNotes((prev) => ({ ...prev, [vehicle.id]: e.target.value }))
                      }
                      className="auth-input flex-1 min-w-[180px] rounded-xl px-3 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => handleVehicleUpdate(vehicle.id, "Active")}
                      className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                    >
                      Mark Active
                    </button>
                    <button
                      type="button"
                      onClick={() => handleVehicleUpdate(vehicle.id, "In Maintenance")}
                      className="rounded-xl border border-amber-500/50 bg-[#261a06] px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-[#38270a]"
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

      {/* DISTRIBUTOR VIEW */}
      {data.workerType === "distributor" && (
        <div className="space-y-5">
          <section className="hud-card rounded-2xl p-5 space-y-3">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Package className="h-4 w-4 text-cyan-400" />
              Warehouse Dispatch &amp; Driver Handoff Queue
            </h2>
            <p className="text-xs text-slate-300">
              Handing off a Pending order to a Driver automatically deducts stock from your company inventory.
            </p>
            <div className="space-y-3">
              {data.allOrders.map((order) => (
                <div
                  key={order.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-500/25 bg-[#061224] p-4"
                >
                  <div>
                    <p className="text-sm font-bold text-white">
                      {order.item_name} (×{order.quantity})
                    </p>
                    <p className="text-xs text-slate-300">{order.delivery_address}</p>
                    <span className="mt-1 inline-block rounded-md border border-sky-500/35 bg-[#0b2342] px-2 py-0.5 font-mono text-[10px] font-bold text-sky-300">
                      {order.status}
                    </span>
                  </div>

                  {order.status === "Pending" && (
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={selectedDriver[order.id] || ""}
                        onChange={(e) =>
                          setSelectedDriver((prev) => ({
                            ...prev,
                            [order.id]: e.target.value,
                          }))
                        }
                        className="auth-input rounded-xl px-2.5 py-2 text-xs bg-[#081529]"
                      >
                        <option value="" className="bg-[#07182e]">Select Driver...</option>
                        {data.drivers.map((d) => (
                          <option key={d.id} value={d.id} className="bg-[#07182e]">
                            {d.full_name} {d.is_busy ? "(BUSY)" : "(Available)"}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => handleHandoffToDriver(order.id)}
                        className="rounded-xl bg-[#007CC3] px-3 py-2 text-xs font-semibold text-white hover:bg-[#008be0]"
                      >
                        Pack, Deduct Stock &amp; Handoff
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section className="hud-card rounded-2xl p-5">
            <h3 className="mb-3 text-sm font-bold text-white">Live Depot Stock</h3>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {data.inventory.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-sky-500/25 bg-[#061224] p-3.5"
                >
                  <p className="text-xs font-bold text-white">{item.name}</p>
                  <div className="mt-1.5 flex items-center justify-between text-xs">
                    <span className="font-mono font-bold text-sky-300">
                      {item.quantity} units
                    </span>
                    <span className="text-[10px] text-slate-400">{item.status}</span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Shared Worker Task Queue */}
      <section className="hud-card rounded-2xl p-5 space-y-3">
        <h2 className="text-sm font-bold text-white">Assigned Tasks</h2>
        {data.tasks.length === 0 ? (
          <p className="text-xs text-slate-400">No tasks currently assigned to your role.</p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {data.tasks.map((task) => (
              <div
                key={task.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-sky-500/25 bg-[#061224] p-4"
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
                  <span className="font-mono text-[10px] text-sky-300">{task.status}</span>
                  {task.status !== "Completed" && (
                    <button
                      type="button"
                      onClick={() => handleTaskComplete(task.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500"
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      Complete
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </DashboardShell>
  );
}
