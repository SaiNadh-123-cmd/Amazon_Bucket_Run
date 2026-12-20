"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Crosshair, Loader2, MapPin, Package, RefreshCw, X } from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import {
  createReliefRequestDirect,
  type SurvivalBundleRow,
} from "@/lib/supabase-aro";

interface RequestSurvivalBundleModalProps {
  open: boolean;
  bundles: SurvivalBundleRow[];
  bundlesLoading: boolean;
  bundlesError: string | null;
  onRetryBundles: () => void;
  onClose: () => void;
  onCreated: () => Promise<void>;
  requesterId?: string | null;
  requesterName?: string | null;
  initialBundleId?: string | null;
  gpsLat?: number;
  gpsLng?: number;
}

const DEFAULT_HUB_LAT = 47.417;
const DEFAULT_HUB_LNG = -122.245;

export function RequestSurvivalBundleModal({
  open,
  bundles,
  bundlesLoading,
  bundlesError,
  onRetryBundles,
  onClose,
  onCreated,
  requesterId,
  requesterName,
  initialBundleId,
  gpsLat,
  gpsLng,
}: RequestSurvivalBundleModalProps) {
  const { showToast } = useToast();
  const [selectedBundleId, setSelectedBundleId] = useState<string>("");
  const [quantityText, setQuantityText] = useState<string>("5");
  const [address, setAddress] = useState<string>("");
  const [dropoffLat, setDropoffLat] = useState<number | null>(null);
  const [dropoffLng, setDropoffLng] = useState<number | null>(null);

  const [suggestions, setSuggestions] = useState<
    { id: string; formatted: string; lat: number; lng: number }[]
  >([]);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [searchingAddr, setSearchingAddr] = useState(false);
  const [locating, setLocating] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<{
    bundle?: string;
    quantity?: string;
    address?: string;
  }>({});

  // Auto-select first bundle (or initialBundleId) as soon as bundles load
  useEffect(() => {
    if (!open) return;
    if (initialBundleId && bundles.some((b) => b.id === initialBundleId)) {
      setSelectedBundleId(initialBundleId);
      return;
    }
    if ((!selectedBundleId || !bundles.some((b) => b.id === selectedBundleId)) && bundles.length > 0) {
      const firstAvail = bundles.find((b) => b.available_quantity > 0) ?? bundles[0];
      setSelectedBundleId(firstAvail.id);
    }
  }, [open, bundles, initialBundleId, selectedBundleId]);

  // Debounced live address autocomplete via OpenStreetMap Nominatim (works in static export too)
  useEffect(() => {
    const q = address.trim();
    if (!open || q.length < 3 || dropoffLat !== null) {
      setSuggestions([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      setSearchingAddr(true);
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(q)}&limit=5`,
          { headers: { Accept: "application/json" } }
        );
        if (!res.ok) return;
        const rows = (await res.json()) as {
          place_id?: number;
          display_name?: string;
          lat?: string;
          lon?: string;
        }[];
        const items = (Array.isArray(rows) ? rows : [])
          .map((r) => {
            const lat = Number(r.lat);
            const lng = Number(r.lon);
            if (!r.display_name || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
            return { id: String(r.place_id || `${lat},${lng}`), formatted: r.display_name, lat, lng };
          })
          .filter(Boolean) as { id: string; formatted: string; lat: number; lng: number }[];
        setSuggestions(items);
        setSuggestionsOpen(items.length > 0);
      } catch {
        setSuggestions([]);
      } finally {
        setSearchingAddr(false);
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [address, open, dropoffLat]);

  if (!open) return null;

  const selectedBundle = bundles.find((b) => b.id === selectedBundleId) ?? null;

  const reverseGeocodeCoords = async (latitude: number, longitude: number) => {
    setDropoffLat(latitude);
    setDropoffLng(longitude);
    setFieldErrors((prev) => ({ ...prev, address: undefined }));
    const fallbackText = `Live GPS (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`;
    try {
      const r = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`
      );
      if (r.ok) {
        const j = await r.json();
        setAddress(j.display_name || fallbackText);
      } else {
        setAddress(fallbackText);
      }
    } catch {
      setAddress(fallbackText);
      showToast({
        variant: "info",
        title: "Coordinates populated",
        description: "Address lookup unavailable — using formatted GPS coordinates.",
      });
    } finally {
      setLocating(false);
      setSuggestionsOpen(false);
    }
  };

  const handleUseLiveLocation = () => {
    setLocating(true);
    // Reuse already-locked GPS coordinates immediately if present
    if (
      typeof gpsLat === "number" &&
      typeof gpsLng === "number" &&
      Number.isFinite(gpsLat) &&
      Number.isFinite(gpsLng)
    ) {
      void reverseGeocodeCoords(gpsLat, gpsLng);
      return;
    }

    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setLocating(false);
      showToast({
        variant: "error",
        title: "GPS unavailable",
        description: "Your browser does not support geolocation — type your shelter address manually.",
      });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        void reverseGeocodeCoords(pos.coords.latitude, pos.coords.longitude);
      },
      (err) => {
        setLocating(false);
        let title = "Location lookup failed";
        let description = "Please type your shelter address manually.";
        if (err.code === err.PERMISSION_DENIED) {
          title = "Location permission blocked";
          description = "Allow location access in browser settings or type your address manually.";
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          title = "Location unavailable";
          description = "Could not obtain GPS signal — enter your address manually.";
        } else if (err.code === err.TIMEOUT) {
          title = "Location request timed out";
          description = "GPS took too long to respond — please retry or enter your address manually.";
        }
        showToast({ variant: "error", title, description });
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const qty = Math.floor(Number(quantityText));
    const trimmedAddr = address.trim();

    const nextErrs: typeof fieldErrors = {};
    if (!selectedBundle) {
      nextErrs.bundle = "Please select a survival bundle card above.";
    }
    if (!quantityText.trim() || !Number.isFinite(qty) || qty < 1) {
      nextErrs.quantity = "Enter a whole number quantity of at least 1.";
    }
    if (!trimmedAddr) {
      nextErrs.address = "Enter a shelter / distribution address or click Use My Live Location.";
    }

    setFieldErrors(nextErrs);
    if (Object.keys(nextErrs).length > 0 || !selectedBundle) {
      return;
    }

    setSubmitting(true);
    try {
      // Do NOT block submit if user typed manually without clicking a suggestion:
      let lat = dropoffLat;
      let lng = dropoffLng;
      if (lat === null || lng === null) {
        try {
          const gRes = await fetch(
            `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(trimmedAddr)}&limit=1`
          );
          if (gRes.ok) {
            const gRows = await gRes.json();
            if (Array.isArray(gRows) && gRows[0]) {
              lat = Number(gRows[0].lat);
              lng = Number(gRows[0].lon);
            }
          }
        } catch {
          // Fallback to hub coords below
        }
      }

      const finalLat = Number.isFinite(lat) ? (lat as number) : DEFAULT_HUB_LAT;
      const finalLng = Number.isFinite(lng) ? (lng as number) : DEFAULT_HUB_LNG;

      const { error } = await createReliefRequestDirect({
        bundle: selectedBundle,
        requestedQuantity: qty,
        dropoffAddress: trimmedAddr,
        dropoffLat: finalLat,
        dropoffLng: finalLng,
        requesterId,
        requesterName,
      });

      if (error) {
        showToast({
          variant: "error",
          title: "Could not submit relief request",
          description: error,
        });
        return;
      }

      showToast({
        variant: "success",
        title: "Relief Request Sent (Acceptance Pending)",
        description: `${qty} × ${selectedBundle.name} sent to Volunteer Hub for ${trimmedAddr}.`,
      });

      setQuantityText("5");
      setAddress("");
      setDropoffLat(null);
      setDropoffLng(null);
      setSuggestions([]);
      setSuggestionsOpen(false);
      setFieldErrors({});
      onClose();
      await onCreated();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Request Survival Bundle"
    >
      <div className="relative w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-2xl border border-sky-400/45 bg-slate-950 p-5 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between border-b border-sky-500/20 pb-3">
          <div className="flex items-center gap-2">
            <Package className="h-5 w-5 text-sky-400" />
            <div>
              <h2 className="text-base font-bold text-white">Request Survival Bundle</h2>
              <p className="text-[11px] text-slate-400">Live stock from public.survival_bundles</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {/* 1. Clickable Goods Cards */}
          <div>
            <label className="mb-2 block text-xs font-semibold text-slate-200">
              Relief Bundle (Click to Select)
            </label>

            {bundlesLoading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="h-16 animate-pulse rounded-xl border border-slate-800 bg-slate-900"
                  />
                ))}
              </div>
            ) : bundlesError ? (
              <div className="rounded-xl border border-rose-500/45 bg-rose-950/50 p-3 text-xs text-rose-200 flex items-center justify-between gap-2">
                <span>Supabase error: {bundlesError}</span>
                <button
                  type="button"
                  onClick={onRetryBundles}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-rose-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-600"
                >
                  <RefreshCw className="h-3 w-3" />
                  Retry
                </button>
              </div>
            ) : bundles.length === 0 ? (
              <p className="rounded-xl border border-amber-500/35 bg-amber-950/40 px-3 py-2 text-xs text-amber-200">
                No rows found in public.survival_bundles yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-52 overflow-y-auto pr-1">
                {bundles.map((b) => {
                  const active = b.id === selectedBundleId;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        setSelectedBundleId(b.id);
                        setFieldErrors((prev) => ({ ...prev, bundle: undefined }));
                      }}
                      className={`rounded-xl border p-3 text-left transition ${
                        active
                          ? "border-sky-300 bg-sky-950/80 shadow-[0_0_16px_rgba(56,189,248,0.28)]"
                          : "border-slate-700 bg-slate-900 hover:border-sky-400/50"
                      }`}
                    >
                      <p className="text-xs font-bold text-white leading-snug">{b.name}</p>
                      <div className="mt-1 flex items-center justify-between text-[10px]">
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-300">
                          {b.category}
                        </span>
                        <span className="font-mono font-semibold text-emerald-400">
                          {b.available_quantity} available
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
            {fieldErrors.bundle && (
              <p className="mt-1 text-[11px] font-medium text-rose-400">{fieldErrors.bundle}</p>
            )}
          </div>

          {/* 2. Always-Editable Bundle Quantity */}
          <div>
            <label
              htmlFor="bundle-qty-input"
              className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-200"
            >
              <span>Bundle Quantity</span>
              {selectedBundle && (
                <span className="font-mono text-[10px] text-sky-300">
                  Hub stock: {selectedBundle.available_quantity} units
                </span>
              )}
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Decrease quantity"
                onClick={() => {
                  const n = Math.max(1, (parseInt(quantityText, 10) || 1) - 1);
                  setQuantityText(String(n));
                  setFieldErrors((prev) => ({ ...prev, quantity: undefined }));
                }}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-lg font-bold text-white hover:border-sky-400 hover:bg-sky-900"
              >
                −
              </button>
              <input
                id="bundle-qty-input"
                type="text"
                inputMode="numeric"
                value={quantityText}
                onChange={(e) => {
                  setQuantityText(e.target.value.replace(/[^0-9]/g, ""));
                  setFieldErrors((prev) => ({ ...prev, quantity: undefined }));
                }}
                placeholder="Enter quantity"
                className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-center text-sm font-mono font-bold text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
              />
              <button
                type="button"
                aria-label="Increase quantity"
                onClick={() => {
                  const n = (parseInt(quantityText, 10) || 0) + 1;
                  setQuantityText(String(n));
                  setFieldErrors((prev) => ({ ...prev, quantity: undefined }));
                }}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-lg font-bold text-white hover:border-sky-400 hover:bg-sky-900"
              >
                +
              </button>
            </div>
            {fieldErrors.quantity && (
              <p className="mt-1 text-[11px] font-medium text-rose-400">{fieldErrors.quantity}</p>
            )}
          </div>

          {/* 3. Free-Typing Shelter Address + Autocomplete + Live GPS */}
          <div className="relative z-40">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="shelter-address-input"
                className="text-xs font-semibold text-slate-200"
              >
                Shelter / Distribution Address
              </label>
              <button
                type="button"
                disabled={locating}
                onClick={handleUseLiveLocation}
                className="inline-flex items-center gap-1 rounded-lg border border-sky-400/40 bg-sky-950/70 px-2.5 py-1 text-[10.5px] font-semibold text-sky-200 hover:bg-sky-800 disabled:opacity-60"
              >
                {locating ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Crosshair className="h-3 w-3" />
                )}
                Use My Live Location
              </button>
            </div>
            <input
              id="shelter-address-input"
              type="text"
              autoComplete="off"
              value={address}
              onChange={(e) => {
                setAddress(e.target.value);
                setDropoffLat(null);
                setDropoffLng(null);
                setFieldErrors((prev) => ({ ...prev, address: undefined }));
              }}
              onFocus={() => {
                if (suggestions.length > 0) setSuggestionsOpen(true);
              }}
              placeholder="Type shelter name, city, or street address..."
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
            />
            {searchingAddr && (
              <p className="mt-1 text-[11px] text-sky-300">Searching locations...</p>
            )}
            {suggestionsOpen && suggestions.length > 0 && (
              <div className="absolute left-0 top-full z-50 mt-1 w-full overflow-hidden rounded-xl border border-sky-400/50 bg-slate-900 shadow-2xl">
                {suggestions.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setAddress(s.formatted);
                      setDropoffLat(s.lat);
                      setDropoffLng(s.lng);
                      setSuggestions([]);
                      setSuggestionsOpen(false);
                      setFieldErrors((prev) => ({ ...prev, address: undefined }));
                    }}
                    className="flex w-full items-center gap-2 border-b border-slate-800 px-3 py-2 text-left text-xs text-slate-100 hover:bg-sky-950 last:border-b-0"
                  >
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                    <span className="truncate">{s.formatted}</span>
                  </button>
                ))}
              </div>
            )}
            {fieldErrors.address && (
              <p className="mt-1 text-[11px] font-medium text-rose-400">{fieldErrors.address}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#007CC3] py-2.5 text-sm font-bold text-white transition hover:bg-[#008be0] disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Submit Relief Request
          </button>
        </form>
      </div>
    </div>
  );
}
