"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  CheckCircle2,
  Clock,
  Loader2,
  Package,
  Plus,
  Truck,
  X,
} from "lucide-react";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { InteractiveRouteMap } from "@/components/dashboard/InteractiveRouteMap";
import { WeatherAdvisoryCard } from "@/components/dashboard/WeatherAdvisoryCard";
import { useToast } from "@/components/ToastProvider";
import type {
  ApiModeStatus,
  InventoryItem,
  OrderRecord,
  OrderStatus,
  SessionUser,
  WeatherAdvisory,
} from "@/types/domain";

interface ConsumerPayload {
  user: SessionUser;
  inventory: InventoryItem[];
  orders: OrderRecord[];
  weather: WeatherAdvisory;
  mapEmbedUrl: string | null;
  apiStatus: ApiModeStatus;
}

const TIMELINE_STEPS: OrderStatus[] = ["Pending", "Dispatched", "In Transit", "Delivered"];

export default function ConsumerDashboardPage() {
  const { showToast } = useToast();
  const [data, setData] = useState<ConsumerPayload | null>(null);
  const [section, setSection] = useState("overview");
  const [orderModalOpen, setOrderModalOpen] = useState(false);

  const [itemName, setItemName] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    const res = await fetch("/api/dashboard/consumer", { cache: "no-store" });
    if (!res.ok) return;
    const json: ConsumerPayload = await res.json();
    setData(json);
    if (json.inventory.length > 0 && !itemName) {
      const firstAvailable = json.inventory.find((i) => i.quantity > 0) ?? json.inventory[0];
      setItemName(firstAvailable.name);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePlaceOrder = async (e: FormEvent) => {
    e.preventDefault();
    if (!itemName || !deliveryAddress.trim()) {
      showToast({
        variant: "error",
        title: "Missing details",
        description: "Select a supply item and enter a delivery address.",
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemName,
          quantity: Number(quantity),
          deliveryAddress: deliveryAddress.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast({
          variant: "error",
          title: "Order failed",
          description: json.error || "Unable to place order.",
        });
        return;
      }
      showToast({
        variant: "success",
        title: "Order placed!",
        description: `${itemName} (x${quantity}) sent to ${data?.user.companyName} dispatch.`,
      });
      setDeliveryAddress("");
      setQuantity(1);
      setOrderModalOpen(false);
      await loadData();
    } finally {
      setSubmitting(false);
    }
  };

  if (!data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#050b18] text-sm text-sky-200">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Loading Consumer Dashboard...
      </div>
    );
  }

  const activeOrders = data.orders.filter((o) => o.status !== "Delivered");
  const focusOrder =
    activeOrders.find((o) => o.status === "In Transit" || o.status === "Dispatched") ??
    activeOrders[0] ??
    data.orders[0] ??
    null;

  return (
    <DashboardShell
      user={data.user}
      apiStatus={data.apiStatus}
      title="Consumer Supply & Tracking Hub"
      subtitle={`Track live deliveries from ${data.user.companyName}, monitor winter road conditions, and place supply orders.`}
      activeSection={section}
      onSelectNav={setSection}
      navItems={[
        { id: "overview", label: "Active Tracker" },
        { id: "history", label: "Order History" },
        { id: "catalog", label: "Available Supplies" },
      ]}
    >
      {/* Top Action & KPIs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 flex-1">
          <div className="hud-card rounded-2xl p-4">
            <p className="font-mono text-[10px] uppercase tracking-wider text-slate-300">
              Active Orders
            </p>
            <p className="mt-1 text-2xl font-bold text-white">{activeOrders.length}</p>
          </div>
          <div className="hud-card rounded-2xl p-4">
            <p className="font-mono text-[10px] uppercase tracking-wider text-slate-300">
              Next ETA
            </p>
            <p className="mt-1 text-2xl font-bold text-emerald-400">
              {focusOrder?.eta || "—"}
            </p>
          </div>
          <div className="hud-card rounded-2xl p-4 col-span-2 sm:col-span-1">
            <p className="font-mono text-[10px] uppercase tracking-wider text-slate-300">
              Catalog Items
            </p>
            <p className="mt-1 text-2xl font-bold text-sky-300">
              {data.inventory.filter((i) => i.quantity > 0).length} Ready
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setOrderModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#007CC3] px-4 py-3 text-xs font-bold text-white shadow-lg transition hover:bg-[#008be0]"
        >
          <Plus className="h-4 w-4" />
          Place New Order
        </button>
      </div>

      {/* Live Map + Weather Advisory */}
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <InteractiveRouteMap
            embedUrl={data.mapEmbedUrl}
            destination={focusOrder?.delivery_address || "No active destination"}
            eta={focusOrder?.eta}
            isDemoMode={data.apiStatus.maps !== "live"}
          />
        </div>
        <WeatherAdvisoryCard weather={data.weather} />
      </div>

      {/* Active Delivery Timeline */}
      <section className="hud-card rounded-2xl p-5 space-y-4">
        <h2 className="text-sm font-bold text-white flex items-center gap-2">
          <Truck className="h-4 w-4 text-sky-400" />
          Active Deliveries &amp; Status Timeline
        </h2>

        {activeOrders.length === 0 ? (
          <p className="text-xs text-slate-400">
            No active orders right now. Click &ldquo;Place New Order&rdquo; to request supplies.
          </p>
        ) : (
          <div className="space-y-4">
            {activeOrders.map((order) => {
              const stepIdx = TIMELINE_STEPS.indexOf(order.status);
              return (
                <div
                  key={order.id}
                  className="rounded-xl border border-sky-500/30 bg-[#061224] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-white">
                        {order.item_name} <span className="text-sky-300">×{order.quantity}</span>
                      </p>
                      <p className="text-xs text-slate-300">{order.delivery_address}</p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-[#0b2342] px-2.5 py-1 font-mono text-[11px] font-semibold text-sky-300">
                      <Clock className="h-3 w-3" />
                      {order.eta || order.status}
                    </span>
                  </div>

                  <div className="grid grid-cols-4 gap-2">
                    {TIMELINE_STEPS.map((st, idx) => {
                      const done = idx <= stepIdx;
                      return (
                        <div key={st} className="space-y-1">
                          <div
                            className={`h-1.5 rounded-full ${
                              done ? "bg-emerald-400" : "bg-slate-700"
                            }`}
                          />
                          <p
                            className={`text-[10px] font-semibold ${
                              done ? "text-emerald-300" : "text-slate-500"
                            }`}
                          >
                            {st}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Order History Table */}
      <section className="hud-card rounded-2xl p-5 space-y-3 overflow-x-auto">
        <h2 className="text-sm font-bold text-white flex items-center gap-2">
          <Package className="h-4 w-4 text-sky-400" />
          Order History
        </h2>
        <table className="w-full text-left text-xs min-w-[600px]">
          <thead className="border-b border-sky-500/25 text-[10px] uppercase tracking-wider text-slate-400">
            <tr>
              <th className="py-2 pr-3">Item</th>
              <th className="py-2 pr-3">Qty</th>
              <th className="py-2 pr-3">Delivery Address</th>
              <th className="py-2 pr-3">Status</th>
              <th className="py-2">ETA</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-sky-500/15 text-slate-200">
            {data.orders.map((order) => (
              <tr key={order.id}>
                <td className="py-2.5 pr-3 font-semibold text-white">{order.item_name}</td>
                <td className="py-2.5 pr-3 font-mono">{order.quantity}</td>
                <td className="py-2.5 pr-3 text-slate-300">{order.delivery_address}</td>
                <td className="py-2.5 pr-3">
                  <span
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                      order.status === "Delivered"
                        ? "border-emerald-500/40 bg-[#06232a] text-emerald-300"
                        : "border-sky-500/40 bg-[#0b2342] text-sky-300"
                    }`}
                  >
                    {order.status === "Delivered" && <CheckCircle2 className="h-3 w-3" />}
                    {order.status}
                  </span>
                </td>
                <td className="py-2.5 font-mono text-slate-300">{order.eta || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* Place New Order Modal */}
      {orderModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="hud-card w-full max-w-md rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white">Place New Supply Order</h2>
              <button
                type="button"
                onClick={() => setOrderModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-[#122e54] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handlePlaceOrder} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-200">
                  Supply Item ({data.user.companyName})
                </label>
                <select
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  className="auth-input w-full rounded-xl px-3 py-2.5 text-sm bg-[#061224]"
                >
                  {data.inventory.map((item) => (
                    <option
                      key={item.id}
                      value={item.name}
                      disabled={item.quantity === 0}
                      className="bg-[#07182e] text-white"
                    >
                      {item.name} ({item.quantity} in stock)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-200">
                  Quantity
                </label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={quantity}
                  onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))}
                  className="auth-input w-full rounded-xl px-3 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-200">
                  Delivery Address
                </label>
                <input
                  type="text"
                  placeholder="410 Alpine Ridge Rd, North Bend, WA"
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  className="auth-input w-full rounded-xl px-3 py-2.5 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#007CC3] py-2.5 text-sm font-semibold text-white transition hover:bg-[#008be0] disabled:opacity-60"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Submit Order
              </button>
            </form>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
