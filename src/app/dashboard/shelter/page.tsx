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
import { FactoryGuardPredictions } from "@/components/dashboard/FactoryGuardPredictions";
import { InteractiveRouteMap } from "@/components/dashboard/InteractiveRouteMap";
import { ReliefProvidersPanel } from "@/components/dashboard/ReliefProvidersPanel";
import { ShelterAiRequestConsole } from "@/components/dashboard/ShelterAiRequestConsole";
import { WeatherAdvisoryCard } from "@/components/dashboard/WeatherAdvisoryCard";
import { useToast } from "@/components/ToastProvider";
import { useSupabaseRealtime } from "@/lib/use-supabase-realtime";
import type {
  ApiModeStatus,
  GeoapifyMapData,
  InventoryItem,
  ReliefRequestRecord,
  ReroutePlan,
  SessionUser,
  WeatherAdvisory,
} from "@/types/domain";

interface ShelterPayload {
  user: SessionUser;
  inventory: InventoryItem[];
  requests: ReliefRequestRecord[];
  weather: WeatherAdvisory;
  mapData: GeoapifyMapData | null;
  apiStatus: ApiModeStatus;
}

const TIMELINE_STEPS = [
  "Request Sent",
  "Waiting for Approval",
  "Approved / Preparing",
  "In Transit",
  "Delivered",
] as const;

function getOrderStepIndex(order: ReliefRequestRecord): number {
  switch (order.status) {
    case "pending":
      return 1; // Request Sent & Waiting for Approval
    case "accepted":
      return 2;
    case "in_transit":
      return 3;
    case "delivered":
      return 4;
    default:
      return 0;
  }
}

function formatRequestEta(order: ReliefRequestRecord): string {
  if (order.estimated_duration_sec != null) {
    return `~${Math.round(order.estimated_duration_sec / 60)} min`;
  }
  if (order.distance_km != null) {
    return `~${Math.round((order.distance_km / 30) * 60)} min`;
  }
  return "—";
}

const FALLBACK_BUNDLES: InventoryItem[] = [
  {
    id: "bnd-blankets",
    company_id: "comp-aro-988573",
    name: "Winter Thermal Blanket Bundle",
    category: "Blanket Bundles",
    quantity: 140,
    min_threshold: 30,
    status: "In Stock",
    updated_at: new Date().toISOString(),
  },
  {
    id: "bnd-water",
    company_id: "comp-aro-988573",
    name: "Emergency Hydration Pack (24L)",
    category: "Water & Hydration",
    quantity: 95,
    min_threshold: 25,
    status: "In Stock",
    updated_at: new Date().toISOString(),
  },
  {
    id: "bnd-medical",
    company_id: "comp-aro-988573",
    name: "Arctic First-Aid & Medical Kit",
    category: "Medical Kits",
    quantity: 62,
    min_threshold: 15,
    status: "In Stock",
    updated_at: new Date().toISOString(),
  },
  {
    id: "bnd-food",
    company_id: "comp-aro-988573",
    name: "High-Calorie Ration Food Box",
    category: "Food Boxes",
    quantity: 84,
    min_threshold: 20,
    status: "In Stock",
    updated_at: new Date().toISOString(),
  },
  {
    id: "bnd-shelter",
    company_id: "comp-aro-988573",
    name: "Solar Lantern & Shelter Kit",
    category: "Shelter & Solar",
    quantity: 48,
    min_threshold: 12,
    status: "In Stock",
    updated_at: new Date().toISOString(),
  },
];

export default function ShelterDashboardPage() {
  const { showToast } = useToast();
  const [data, setData] = useState<ShelterPayload | null>(null);
  const [section, setSection] = useState<
    "tracker" | "history" | "catalog" | "providers" | "predictions" | "problem-report"
  >("tracker");
  const [reroute, setReroute] = useState<ReroutePlan | null>(null);
  const [orderModalOpen, setOrderModalOpen] = useState(false);

  const [itemName, setItemName] = useState("");
  const [quantityInput, setQuantityInput] = useState("1");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [selectedAddressLat, setSelectedAddressLat] = useState<number | undefined>(undefined);
  const [selectedAddressLng, setSelectedAddressLng] = useState<number | undefined>(undefined);
  const [suggestions, setSuggestions] = useState<
    { id: string; formatted: string; lat: number; lng: number }[]
  >([]);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [suggestionsError, setSuggestionsError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [acceptingOrderId, setAcceptingOrderId] = useState<string | null>(null);
  const [gpsLat, setGpsLat] = useState<number | undefined>(undefined);
  const [gpsLng, setGpsLng] = useState<number | undefined>(undefined);
  const [gpsLabel, setGpsLabel] = useState<string | undefined>(undefined);
  const [acquiringLocation, setAcquiringLocation] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    const query = deliveryAddress.trim();
    if (!orderModalOpen || query.length < 3 || selectedAddressLat !== undefined) {
      setSuggestions([]);
      setSuggestionsError(null);
      return;
    }

    const timer = window.setTimeout(async () => {
      setSuggestionsLoading(true);
      setSuggestionsError(null);
      try {
        const res = await fetch(
          `/api/geocode/autocomplete?text=${encodeURIComponent(query)}`,
          { cache: "no-store" }
        );
        const json = await res.json();
        if (!res.ok) {
          setSuggestions([]);
          setSuggestionsError(json.error || "Unable to fetch address suggestions.");
          setSuggestionsOpen(true);
          return;
        }
        const items = Array.isArray(json.results) ? json.results : [];
        setSuggestions(items);
        setSuggestionsError(items.length === 0 ? "No matching locations found." : null);
        setSuggestionsOpen(true);
      } catch {
        setSuggestions([]);
        setSuggestionsError("Network error while looking up address.");
        setSuggestionsOpen(true);
      } finally {
        setSuggestionsLoading(false);
      }
    }, 300);

    return () => window.clearTimeout(timer);
  }, [deliveryAddress, orderModalOpen, selectedAddressLat]);

  const loadData = async () => {
    try {
      setLoadError(null);
      const res = await fetch("/api/dashboard/shelter", { cache: "no-store" });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setLoadError(
          json.error || `Failed to load Relief Shelter Console (HTTP ${res.status}).`
        );
        return;
      }
      const json: ShelterPayload = await res.json();
      setData(json);
      if (json.inventory.length > 0 && !itemName) {
        const firstAvailable = json.inventory.find((i) => i.quantity > 0) ?? json.inventory[0];
        setItemName(firstAvailable.name);
      }
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Network error loading dashboard data."
      );
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useSupabaseRealtime(() => {
    void loadData();
  }, "aro-shelter-realtime");

  const handleRequestBundle = async (e: FormEvent) => {
    e.preventDefault();
    const parsedQty = Math.floor(Number(quantityInput));
    const selectedItem = data?.inventory.find((i) => i.name === itemName);
    if (!itemName || !deliveryAddress.trim()) {
      showToast({
        variant: "error",
        title: "Missing details",
        description: "Select a relief bundle and enter your shelter address.",
      });
      return;
    }
    if (!Number.isFinite(parsedQty) || parsedQty < 1) {
      showToast({
        variant: "error",
        title: "Invalid quantity",
        description: "Enter a positive whole number quantity (at least 1).",
      });
      return;
    }
    if (selectedItem && parsedQty > selectedItem.quantity) {
      showToast({
        variant: "error",
        title: "Exceeds available stock",
        description: `Only ${selectedItem.quantity} units of ${selectedItem.name} are available.`,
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
          quantity: parsedQty,
          deliveryAddress: deliveryAddress.trim(),
          lat: selectedAddressLat,
          lng: selectedAddressLng,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast({
          variant: "error",
          title: "Request failed",
          description: json.error || "Unable to submit relief request.",
        });
        return;
      }
      if (json.order) {
        setData((prev) =>
          prev ? { ...prev, requests: [json.order, ...prev.requests] } : prev
        );
      }
      showToast({
        variant: "success",
        title: "Relief bundle requested!",
        description: `${itemName} (×${parsedQty}) queued at ${data?.user.companyName} Hub.`,
      });
      setDeliveryAddress("");
      setSelectedAddressLat(undefined);
      setSelectedAddressLng(undefined);
      setSuggestions([]);
      setSuggestionsOpen(false);
      setSuggestionsError(null);
      setQuantityInput("1");
      setOrderModalOpen(false);
      await loadData();
    } finally {
      setSubmitting(false);
    }
  };

  if (!data) {
    if (loadError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#050b18] p-4">
          <div className="w-full max-w-md rounded-2xl border border-rose-500/45 bg-[#07162a] p-6 text-center space-y-4">
            <p className="text-sm font-bold text-rose-300">
              Unable to Load Relief Shelter Console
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
        Loading Relief Shelter Console...
      </div>
    );
  }

  const activeRequests = data.requests.filter((o) => o.status !== "delivered");
  const focusOrder =
    activeRequests.find((o) => o.status === "in_transit") ??
    activeRequests[0] ??
    null;

  const handleLocationUpdate = async (lat: number, lng: number, label: string) => {
    setAcquiringLocation(true);
    setGpsLat(lat);
    setGpsLng(lng);
    setGpsLabel(label);
    try {
      const [routeRes, weatherRes] = await Promise.allSettled([
        fetch("/api/route-tracker", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            consumerLat: lat,
            consumerLng: lng,
            consumerLabel: label,
            driverName: focusOrder?.assigned_driver_name,
          }),
        }),
        fetch(
          `/api/weather?lat=${lat}&lng=${lng}&location=${encodeURIComponent(label)}`,
          { cache: "no-store" }
        ),
      ]);

      if (routeRes.status === "fulfilled" && routeRes.value.ok) {
        const json = await routeRes.value.json();
        setData((prev) => (prev ? { ...prev, mapData: json.mapData } : prev));
      }
      if (weatherRes.status === "fulfilled" && weatherRes.value.ok) {
        const wJson = await weatherRes.value.json();
        if (wJson.weather) {
          setData((prev) => (prev ? { ...prev, weather: wJson.weather } : prev));
        }
      }
    } finally {
      setAcquiringLocation(false);
    }
  };

  const handleEnableGps = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      showToast({
        variant: "error",
        title: "Geolocation unavailable",
        description: "Your browser does not support GPS location.",
      });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        void handleLocationUpdate(
          latitude,
          longitude,
          `Shelter GPS (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`
        );
        showToast({
          variant: "success",
          title: "GPS location enabled",
          description: "Nearest Amazon Relief Hub calculated.",
        });
      },
      () => {
        showToast({
          variant: "error",
          title: "Location permission denied",
          description: "Please allow browser location access to compute nearest hub routing.",
        });
      }
    );
  };

  const handleAcceptDelivery = async (orderId: string) => {
    if (acceptingOrderId) return;
    setAcceptingOrderId(orderId);
    try {
      const res = await fetch(`/api/orders/${orderId}/accept`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        showToast({
          variant: "error",
          title: "Unable to accept delivery",
          description: json.error || "Please try again.",
        });
        return;
      }
      showToast({
        variant: "success",
        title: "Delivery Accepted",
        description:
          json.message ||
          "Volunteer Hub notified. Driver and truck are now returning to hub.",
      });
      await loadData();
    } finally {
      setAcceptingOrderId(null);
    }
  };

  const availableBundles = data.inventory.length > 0 ? data.inventory : FALLBACK_BUNDLES;
  const activeBundleName =
    itemName && availableBundles.some((b) => b.name === itemName)
      ? itemName
      : availableBundles[0]?.name || "";

  return (
    <DashboardShell
      user={data.user}
      apiStatus={data.apiStatus}
      title="Relief Shelter Console"
      subtitle={`Request survival bundles from ${data.user.companyName}, track inbound relief missions, and view corridor weather.`}
      activeSection={section}
      onSelectNav={(id) =>
        setSection(
          id as
            | "tracker"
            | "history"
            | "catalog"
            | "providers"
            | "predictions"
            | "problem-report"
        )
      }
      onProblemReroute={(plan) => {
        setReroute(plan);
        setSection("tracker");
      }}
      onStateMutated={() => void loadData()}
      navItems={[
        { id: "tracker", label: "Relief Map" },
        { id: "history", label: "History" },
        { id: "catalog", label: "Bundles" },
        { id: "providers", label: "Relief Providers" },
        { id: "predictions", label: "Predictions" },
      ]}
    >
      <div className="flex flex-wrap items-center gap-3">
        <div className="rounded-xl border border-sky-400/35 bg-[#07162a] px-4 py-2.5">
          <p className="font-mono text-[10px] uppercase tracking-wider text-slate-300">
            Inbound Missions
          </p>
          <p className="text-lg font-bold text-white">{activeRequests.length}</p>
        </div>
        <div className="rounded-xl border border-sky-400/35 bg-[#07162a] px-4 py-2.5">
          <p className="font-mono text-[10px] uppercase tracking-wider text-slate-300">
            Next Arrival ETA
          </p>
          <p className="text-lg font-bold text-emerald-400">{focusOrder ? formatRequestEta(focusOrder) : "Standby"}</p>
        </div>
        <div className="rounded-xl border border-sky-400/35 bg-[#07162a] px-4 py-2.5">
          <p className="font-mono text-[10px] uppercase tracking-wider text-slate-300">
            Bundles Available
          </p>
          <p className="text-lg font-bold text-sky-300">
            {availableBundles.filter((i) => i.quantity > 0).length} Ready
          </p>
        </div>

        <button
          type="button"
          onClick={() => setOrderModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#007CC3] px-4 py-2.5 text-xs font-bold text-white shadow-lg transition hover:bg-[#008be0]"
        >
          <Plus className="h-4 w-4" />
          Request Survival Bundle
        </button>

        {acquiringLocation && (
          <div className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/50 bg-slate-950/80 px-3.5 py-2 text-xs font-semibold text-cyan-200">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-300" />
            Acquiring live GPS location &amp; weather telemetry...
          </div>
        )}
      </div>

      {section === "tracker" && (
        <>
          <div className="grid gap-4 lg:grid-cols-3 items-start">
            <div className="lg:col-span-2">
              <InteractiveRouteMap
                mapData={data.mapData}
                destination={
                  data.mapData?.destination.label ||
                  focusOrder?.delivery_address ||
                  "Standby Hub"
                }
                eta={focusOrder ? formatRequestEta(focusOrder) : undefined}
                reroute={reroute}
                isDemoMode={data.apiStatus.maps !== "live"}
                showDriverDetails
                allowLocationDetection
                locationEnabled={gpsLat !== undefined && gpsLng !== undefined}
                onLocationUpdate={handleLocationUpdate}
                standbyPromptLabel="Request Survival Bundle"
                onStandbyAction={() => setOrderModalOpen(true)}
              />
            </div>
            <div className="space-y-4">
              <ShelterAiRequestConsole
                gpsLat={gpsLat}
                gpsLng={gpsLng}
                locationLabel={gpsLabel}
                onEnableGps={handleEnableGps}
                onOrderCreated={loadData}
              />
              <WeatherAdvisoryCard weather={data.weather} />
            </div>
          </div>

          <section className="rounded-2xl border border-sky-400/35 bg-[#07162a] p-4 space-y-3">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Truck className="h-4 w-4 text-sky-400" />
              Inbound Relief Missions &amp; Request Status
            </h2>

            {activeRequests.length === 0 ? (
              <p className="text-xs text-slate-300">
                No active inbound missions. Use the AI Relief Request Console or click &ldquo;Request Survival Bundle&rdquo; to initiate a blanket run.
              </p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {activeRequests.map((order) => {
                  const stepIdx = getOrderStepIndex(order);
                  const canAccept = order.status === "in_transit";
                  return (
                    <div
                      key={order.id}
                      className="rounded-xl border border-sky-400/30 bg-[#0b1f3a] p-3.5 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold text-white">
                            {order.item_name}{" "}
                            <span className="text-sky-300">×{order.quantity}</span>
                          </p>
                          <p className="text-[11px] text-slate-300">{order.delivery_address}</p>
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-lg border border-sky-400/35 bg-[#07162a] px-2 py-0.5 font-mono text-[10px] font-semibold text-sky-300">
                          <Clock className="h-3 w-3" />
                          {formatRequestEta(order)}
                        </span>
                      </div>

                      {order.status === "accepted" && (
                        <p className="rounded-lg border border-amber-500/40 bg-[#261a06] px-2.5 py-1.5 text-[11px] font-semibold text-amber-300">
                          All drivers busy — awaiting return
                        </p>
                      )}

                      {order.assigned_driver_name && (
                        <p className="text-[11px] text-sky-200 font-mono">
                          Driver: {order.assigned_driver_name}
                        </p>
                      )}

                      <div className="grid grid-cols-5 gap-1.5">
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
                                className={`text-[9px] leading-tight font-semibold ${
                                  done ? "text-emerald-300" : "text-slate-400"
                                }`}
                              >
                                {st}
                              </p>
                            </div>
                          );
                        })}
                      </div>

                      {canAccept && (
                        <div className="pt-1">
                          <button
                            type="button"
                            disabled={acceptingOrderId === order.id}
                            onClick={() => void handleAcceptDelivery(order.id)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-emerald-500 disabled:opacity-60"
                          >
                            {acceptingOrderId === order.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            )}
                            Accept Delivery
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}

      {section === "providers" && (
        <ReliefProvidersPanel gpsLat={gpsLat} gpsLng={gpsLng} />
      )}

      {section === "predictions" && (
        <FactoryGuardPredictions
          variant="shelter"
          onQuickDispatch={() => setOrderModalOpen(true)}
        />
      )}

      {section === "history" && (
        <section className="rounded-2xl border border-sky-400/35 bg-[#07162a] p-4 space-y-3 overflow-x-auto">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Package className="h-4 w-4 text-sky-400" />
            Shelter Relief Mission History
          </h2>
          <table className="w-full text-left text-xs min-w-[580px]">
            <thead className="border-b border-sky-500/25 text-[10px] uppercase tracking-wider text-slate-300">
              <tr>
                <th className="py-2 pr-3">Bundle</th>
                <th className="py-2 pr-3">Qty</th>
                <th className="py-2 pr-3">Shelter Address</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2">ETA</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sky-500/15 text-slate-200">
              {data.requests.map((order) => (
                <tr key={order.id}>
                  <td className="py-2 pr-3 font-semibold text-white">{order.item_name}</td>
                  <td className="py-2 pr-3 font-mono">{order.quantity}</td>
                  <td className="py-2 pr-3 text-slate-300">{order.delivery_address}</td>
                    <td className="py-2 pr-3">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                        order.status === "delivered"
                          ? "border-emerald-500/40 bg-[#06232a] text-emerald-300"
                          : "border-sky-500/40 bg-[#0b2342] text-sky-300"
                      }`}
                    >
                      {order.status === "delivered" && <CheckCircle2 className="h-3 w-3" />}
                      {order.status.replace("_", " ").toUpperCase()}
                    </span>
                  </td>
                  <td className="py-2 font-mono text-slate-300">{formatRequestEta(order)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {section === "catalog" && (
        <section className="rounded-2xl border border-sky-400/35 bg-[#07162a] p-4 space-y-3">
          <h2 className="text-sm font-bold text-white">
            Available Survival Bundles — {data.user.companyName}
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {availableBundles.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-sky-400/30 bg-[#0b1f3a] p-3.5 flex items-center justify-between gap-3 transition hover:-translate-y-0.5 hover:border-sky-300/60"
              >
                <div>
                  <p className="text-xs font-bold text-white">{item.name}</p>
                  <p className="text-[11px] text-slate-300">
                    {item.category} • {item.quantity} units
                  </p>
                </div>
                <button
                  type="button"
                  disabled={item.quantity === 0}
                  onClick={() => {
                    setItemName(item.name);
                    setOrderModalOpen(true);
                  }}
                  className="rounded-lg bg-[#007CC3] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#008be0] disabled:opacity-40"
                >
                  {item.quantity === 0 ? "Out" : "Request"}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {orderModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-2xl border border-sky-400/45 bg-[#07162a] p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white">Request Survival Bundle</h2>
              <button
                type="button"
                onClick={() => setOrderModalOpen(false)}
                className="rounded-lg p-1 text-slate-300 hover:bg-[#0b1f3a] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleRequestBundle} className="space-y-3">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-200">
                  Select Relief Bundle ({data.user.companyName})
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                  {availableBundles.map((item) => {
                    const selected = activeBundleName === item.name;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={item.quantity === 0}
                        onClick={() => setItemName(item.name)}
                        className={`rounded-xl border p-2.5 text-left transition ${
                          selected
                            ? "border-sky-300 bg-[#0d2e57] shadow-[0_0_14px_rgba(56,189,248,0.28)]"
                            : "border-sky-400/25 bg-[#061224] hover:border-sky-400/55"
                        } disabled:opacity-45`}
                      >
                        <div className="flex items-start justify-between gap-1.5">
                          <span className="text-[11px] font-bold text-white leading-snug">
                            {item.name}
                          </span>
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[10px]">
                          <span className="text-slate-400 truncate">{item.category}</span>
                          <span className="font-mono font-semibold text-emerald-300">
                            {item.quantity} avail
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-200">
                  <span>Bundle Quantity</span>
                  {(() => {
                    const sel = availableBundles.find((i) => i.name === activeBundleName);
                    return sel ? (
                      <span className="font-mono text-[10px] text-sky-300">
                        Available stock: {sel.quantity}
                      </span>
                    ) : null;
                  })()}
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    onClick={() => {
                      const n = Math.max(1, (parseInt(quantityInput, 10) || 1) - 1);
                      setQuantityInput(String(n));
                    }}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-sky-400/40 bg-[#0b1f3a] text-base font-bold text-white hover:bg-[#007CC3]"
                  >
                    −
                  </button>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={quantityInput}
                    onChange={(e) => {
                      const cleaned = e.target.value.replace(/[^\d]/g, "");
                      setQuantityInput(cleaned);
                    }}
                    onBlur={() => {
                      if (!quantityInput || parseInt(quantityInput, 10) < 1) {
                        setQuantityInput("1");
                      }
                    }}
                    className="auth-input flex-1 rounded-xl px-3 py-2 text-center text-sm font-mono font-bold"
                  />
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    onClick={() => {
                      const n = (parseInt(quantityInput, 10) || 0) + 1;
                      setQuantityInput(String(n));
                    }}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-sky-400/40 bg-[#0b1f3a] text-base font-bold text-white hover:bg-[#007CC3]"
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="relative z-40">
                <label className="mb-1 block text-xs font-semibold text-slate-200">
                  Shelter / Distribution Address
                </label>
                <input
                  type="text"
                  autoComplete="off"
                  placeholder="Start typing city or street address..."
                  value={deliveryAddress}
                  onChange={(e) => {
                    setDeliveryAddress(e.target.value);
                    setSelectedAddressLat(undefined);
                    setSelectedAddressLng(undefined);
                  }}
                  onFocus={() => {
                    if (suggestions.length > 0 || suggestionsError) {
                      setSuggestionsOpen(true);
                    }
                  }}
                  className="auth-input w-full rounded-xl px-3 py-2 text-sm"
                />
                {suggestionsLoading && (
                  <p className="mt-1 text-[11px] text-sky-300">Searching addresses...</p>
                )}
                {suggestionsOpen && (suggestions.length > 0 || suggestionsError) && (
                  <div className="absolute left-0 top-full z-50 mt-1 w-full overflow-hidden rounded-xl border border-sky-400/50 bg-[#07182e] shadow-2xl">
                    {suggestionsError && suggestions.length === 0 ? (
                      <p className="px-3 py-2 text-[11px] text-amber-300">
                        {suggestionsError}
                      </p>
                    ) : (
                      suggestions.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            setDeliveryAddress(s.formatted);
                            setSelectedAddressLat(s.lat);
                            setSelectedAddressLng(s.lng);
                            setSuggestions([]);
                            setSuggestionsOpen(false);
                            setSuggestionsError(null);
                            void handleLocationUpdate(s.lat, s.lng, s.formatted);
                          }}
                          className="block w-full border-b border-sky-500/15 px-3 py-2 text-left text-xs text-slate-100 transition hover:bg-[#0b2a4d] last:border-b-0"
                        >
                          {s.formatted}
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#007CC3] py-2.5 text-sm font-semibold text-white transition hover:bg-[#008be0] disabled:opacity-60"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Submit Relief Request
              </button>
            </form>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
