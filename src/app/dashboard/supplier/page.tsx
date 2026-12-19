"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  Boxes,
  Check,
  Copy,
  Loader2,
  Plus,
  ShieldAlert,
  Sparkles,
  Truck,
  Users,
} from "lucide-react";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { WeatherAdvisoryCard } from "@/components/dashboard/WeatherAdvisoryCard";
import { useToast } from "@/components/ToastProvider";
import type {
  ApiModeStatus,
  FleetVehicle,
  InventoryItem,
  OrderRecord,
  PredictiveInsight,
  SessionUser,
  TaskPriority,
  TaskRecord,
  WeatherAdvisory,
  WorkerSummary,
  WorkerTypeLower,
} from "@/types/domain";

interface SupplierPayload {
  user: SessionUser;
  kpis: {
    activeOrders: number;
    lowStockAlerts: number;
    activeFleet: number;
    openEscalations: number;
  };
  inventory: InventoryItem[];
  orders: OrderRecord[];
  tasks: TaskRecord[];
  fleet: FleetVehicle[];
  workers: WorkerSummary[];
  weather: WeatherAdvisory;
  insights: PredictiveInsight[];
  apiStatus: ApiModeStatus;
}

export default function SupplierDashboardPage() {
  const { showToast } = useToast();
  const [data, setData] = useState<SupplierPayload | null>(null);
  const [section, setSection] = useState("overview");
  const [copiedCode, setCopiedCode] = useState(false);

  // Add inventory form
  const [invName, setInvName] = useState("");
  const [invCat, setInvCat] = useState("Winter Essentials");
  const [invQty, setInvQty] = useState(25);
  const [invMin, setInvMin] = useState(15);

  // Create task form (Zero Double-Booking check enforced on API)
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDesc, setTaskDesc] = useState("");
  const [taskPriority, setTaskPriority] = useState<TaskPriority>("High");
  const [taskWorkerType, setTaskWorkerType] = useState<WorkerTypeLower>("driver");
  const [taskWorkerId, setTaskWorkerId] = useState("");

  const loadData = async () => {
    const res = await fetch("/api/dashboard/supplier", { cache: "no-store" });
    if (!res.ok) return;
    setData(await res.json());
  };

  useEffect(() => {
    loadData();
  }, []);

  const copyCompanyCode = async () => {
    const code = data?.user.companyCode;
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      showToast({
        variant: "info",
        title: "Company code copied",
        description: `Share ${code} with workers & consumers joining ${data.user.companyName}.`,
      });
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Ignore
    }
  };

  const handleAddInventory = async (e: FormEvent) => {
    e.preventDefault();
    if (!invName.trim()) return;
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
      showToast({ variant: "error", title: "Failed to save item" });
      return;
    }
    showToast({ variant: "success", title: "Inventory updated", description: `${invName} saved.` });
    setInvName("");
    await loadData();
  };

  const handleAdjustStock = async (item: InventoryItem, delta: number) => {
    const res = await fetch(`/api/inventory/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ quantity: Math.max(0, item.quantity + delta) }),
    });
    if (res.ok) await loadData();
  };

  const handleAssignOrder = async (orderId: string, workerId: string) => {
    const res = await fetch(`/api/orders/${orderId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        assignedWorkerId: workerId || null,
        status: workerId ? "Dispatched" : "Pending",
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast({
        variant: "error",
        title: res.status === 409 ? "Zero Double-Booking Blocked" : "Assignment failed",
        description: json.error,
      });
      return;
    }
    showToast({
      variant: "success",
      title: "Order dispatched",
      description: "Worker assigned successfully.",
    });
    await loadData();
  };

  const handleCreateTask = async (e: FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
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
      title: "Task created",
      description: taskWorkerId ? "Worker assigned and notified." : "Task queued in Open status.",
    });
    setTaskTitle("");
    setTaskDesc("");
    setTaskWorkerId("");
    await loadData();
  };

  if (!data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#050b18] text-sm text-sky-200">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Loading Supplier Command Center...
      </div>
    );
  }

  return (
    <DashboardShell
      user={data.user}
      apiStatus={data.apiStatus}
      title="Supplier Command Center"
      subtitle="Manage inventory, assign orders/tasks with Zero Double-Booking, and review AI predictive insights."
      activeSection={section}
      onSelectNav={setSection}
      navItems={[
        { id: "overview", label: "Command Overview" },
        { id: "inventory", label: "Inventory" },
        { id: "dispatch", label: "Dispatch & Tasks" },
        { id: "insights", label: "Predictive Insights" },
      ]}
    >
      {/* Company Code Onboarding Banner */}
      <div className="hud-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-4">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-wider text-sky-300">
            Company Onboarding Code
          </p>
          <p className="text-lg font-bold text-white">{data.user.companyName}</p>
        </div>
        <button
          type="button"
          onClick={copyCompanyCode}
          className="inline-flex items-center gap-2 rounded-xl border border-sky-400/50 bg-[#061224] px-4 py-2 font-mono text-sm font-bold text-sky-300 transition hover:bg-[#0e2a4d] hover:text-white"
        >
          <span>Code: {data.user.companyCode || "988573"}</span>
          {copiedCode ? (
            <Check className="h-4 w-4 text-emerald-400" />
          ) : (
            <Copy className="h-4 w-4" />
          )}
        </button>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="hud-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span>Active Orders</span>
            <Truck className="h-4 w-4 text-sky-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-white">{data.kpis.activeOrders}</p>
        </div>
        <div className="hud-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span>Low-Stock Alerts</span>
            <AlertTriangle className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-300">{data.kpis.lowStockAlerts}</p>
        </div>
        <div className="hud-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span>Active Fleet</span>
            <Boxes className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-400">{data.kpis.activeFleet}</p>
        </div>
        <div className="hud-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span>Open Escalations</span>
            <ShieldAlert className="h-4 w-4 text-rose-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-rose-300">{data.kpis.openEscalations}</p>
        </div>
      </div>

      {/* Inventory Management Table */}
      <section className="hud-card rounded-2xl p-5 space-y-4">
        <h2 className="text-sm font-bold text-white">Inventory Management</h2>

        <form onSubmit={handleAddInventory} className="grid gap-2.5 sm:grid-cols-5">
          <input
            type="text"
            placeholder="Item name (e.g., Thermal Gloves)"
            value={invName}
            onChange={(e) => setInvName(e.target.value)}
            className="auth-input rounded-xl px-3 py-2 text-xs sm:col-span-2"
          />
          <input
            type="text"
            placeholder="Category"
            value={invCat}
            onChange={(e) => setInvCat(e.target.value)}
            className="auth-input rounded-xl px-3 py-2 text-xs"
          />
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
            className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#007CC3] px-3 py-2 text-xs font-semibold text-white hover:bg-[#008be0]"
          >
            <Plus className="h-3.5 w-3.5" />
            Save Item
          </button>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[640px]">
            <thead className="border-b border-sky-500/25 text-[10px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="py-2 pr-3">Name</th>
                <th className="py-2 pr-3">Category</th>
                <th className="py-2 pr-3">Qty</th>
                <th className="py-2 pr-3">Threshold</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2">Adjust</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sky-500/15 text-slate-200">
              {data.inventory.map((item) => (
                <tr key={item.id}>
                  <td className="py-2.5 pr-3 font-semibold text-white">{item.name}</td>
                  <td className="py-2.5 pr-3 text-slate-300">{item.category}</td>
                  <td className="py-2.5 pr-3 font-mono font-bold">{item.quantity}</td>
                  <td className="py-2.5 pr-3 font-mono text-slate-400">{item.min_threshold}</td>
                  <td className="py-2.5 pr-3">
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
                  <td className="py-2.5 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleAdjustStock(item, -5)}
                      className="rounded-lg border border-sky-500/30 bg-[#061224] px-2 py-1 font-mono text-[10px] text-slate-200 hover:bg-[#102b4f]"
                    >
                      -5
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAdjustStock(item, 10)}
                      className="rounded-lg border border-sky-500/30 bg-[#061224] px-2 py-1 font-mono text-[10px] text-sky-300 hover:bg-[#102b4f]"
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

      {/* Order & Task Dispatch Panel (Zero Double-Booking) */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="hud-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-white">Order Dispatch Queue</h2>
            <span className="rounded-md border border-emerald-500/40 bg-[#06232a] px-2 py-0.5 font-mono text-[10px] text-emerald-300">
              Zero Double-Booking
            </span>
          </div>
          <div className="space-y-3">
            {data.orders.map((order) => (
              <div
                key={order.id}
                className="rounded-xl border border-sky-500/25 bg-[#061224] p-3.5 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-white">
                      {order.item_name} (×{order.quantity})
                    </p>
                    <p className="text-[11px] text-slate-400">{order.delivery_address}</p>
                  </div>
                  <span className="rounded-md border border-sky-500/35 bg-[#0b2342] px-2 py-0.5 text-[10px] font-bold text-sky-300">
                    {order.status}
                  </span>
                </div>
                {order.status !== "Delivered" && (
                  <select
                    value={order.assigned_worker_id || ""}
                    onChange={(e) => handleAssignOrder(order.id, e.target.value)}
                    className="auth-input w-full rounded-lg px-2.5 py-1.5 text-xs bg-[#081529]"
                  >
                    <option value="" className="bg-[#07182e]">
                      Unassigned — select driver/worker...
                    </option>
                    {data.workers.map((w) => (
                      <option key={w.id} value={w.id} className="bg-[#07182e]">
                        {w.full_name} ({w.worker_type}) {w.is_busy ? "— BUSY" : "— Available"}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            ))}
          </div>
        </section>

        <section className="hud-card rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Users className="h-4 w-4 text-sky-400" />
            Assign Worker Task
          </h2>
          <form onSubmit={handleCreateTask} className="space-y-2.5">
            <input
              type="text"
              placeholder="Task title (e.g., Inspect snow chains)"
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              className="auth-input w-full rounded-xl px-3 py-2 text-xs"
            />
            <input
              type="text"
              placeholder="Brief instructions"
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
                  {w.full_name} ({w.worker_type}) {w.is_busy ? `— BUSY: ${w.active_assignment_label}` : "— Available"}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="w-full rounded-xl bg-sky-600 py-2 text-xs font-semibold text-white transition hover:bg-sky-500"
            >
              Assign Task (Zero Double-Booking Checked)
            </button>
          </form>
        </section>
      </div>

      {/* Predictive Insights & Weather */}
      <div className="grid gap-5 lg:grid-cols-3">
        <section className="hud-card rounded-2xl p-5 lg:col-span-2 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-sky-400" />
              AI Predictive Insights &amp; Escalation Audit
            </h2>
            {data.apiStatus.gemini !== "live" && (
              <span className="font-mono text-[10px] text-amber-300">
                Demo Mode (Add GEMINI_API_KEY in .env)
              </span>
            )}
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {data.insights.map((ins) => (
              <div
                key={ins.id}
                className="rounded-xl border border-sky-500/25 bg-[#061224] p-3.5 space-y-2"
              >
                <span
                  className={`inline-block rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold ${
                    ins.severity === "critical"
                      ? "border-rose-500/50 bg-[#2a0c18] text-rose-300"
                      : ins.severity === "warning"
                      ? "border-amber-500/50 bg-[#261a06] text-amber-300"
                      : "border-sky-500/40 bg-[#0b2342] text-sky-300"
                  }`}
                >
                  {ins.metric}
                </span>
                <p className="text-xs font-bold text-white">{ins.title}</p>
                <p className="text-[11px] leading-relaxed text-slate-300">{ins.detail}</p>
              </div>
            ))}
          </div>
        </section>

        <WeatherAdvisoryCard weather={data.weather} />
      </div>
    </DashboardShell>
  );
}
