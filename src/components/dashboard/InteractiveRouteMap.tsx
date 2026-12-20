"use client";

import "leaflet/dist/leaflet.css";
import {
  Component,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  AlertTriangle,
  Building2,
  Crosshair,
  Globe,
  Layers,
  MapPin,
  Navigation,
  Phone,
  Route,
  Satellite,
  Sparkles,
  Truck,
} from "lucide-react";
import type { GeoapifyMapData, ReroutePlan } from "@/types/domain";

type MapViewMode = "satellite" | "general" | "shortest";

interface InteractiveRouteMapProps {
  mapData: GeoapifyMapData | null;
  destination: string;
  vehicleCode?: string;
  eta?: string | null;
  reroute?: ReroutePlan | null;
  isDemoMode: boolean;
  showDriverDetails?: boolean;
  allowLocationDetection?: boolean;
  locationEnabled?: boolean;
  onLocationUpdate?: (lat: number, lng: number, label: string) => Promise<void>;
  standbyPromptLabel?: string;
  onStandbyAction?: () => void;
}

class MapErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: ReactNode; children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

function MapUnavailableBanner({
  message,
  hubLabel,
}: {
  message: string;
  hubLabel: string;
}) {
  return (
    <div className="flex h-72 w-full flex-col items-center justify-center gap-2 bg-[#061224] px-6 text-center">
      <AlertTriangle className="h-6 w-6 text-amber-400" />
      <p className="text-xs font-bold text-white">Geoapify Map Temporarily Unavailable</p>
      <p className="max-w-md text-[11px] text-slate-300">{message}</p>
      <span className="rounded-lg border border-sky-400/35 bg-[#0b1f3a] px-3 py-1 font-mono text-[11px] text-sky-300">
        Hub Reference: {hubLabel}
      </span>
    </div>
  );
}

function GeoapifyLeafletCanvas({
  mapData,
  viewMode,
  showWorldDefault,
  reroute,
  onTileError,
}: {
  mapData: GeoapifyMapData;
  viewMode: MapViewMode;
  showWorldDefault: boolean;
  reroute?: ReroutePlan | null;
  onTileError: (msg: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const tileLayerRef = useRef<import("leaflet").TileLayer | null>(null);

  const activeLine = useMemo<[number, number][]>(() => {
    if (!mapData.hasActiveDelivery || showWorldDefault) return [];
    if (reroute && reroute.waypoints.length >= 2) {
      return reroute.waypoints.map((w) => [w.lat, w.lng] as [number, number]);
    }
    return mapData.routeLine;
  }, [mapData.hasActiveDelivery, mapData.routeLine, reroute, showWorldDefault]);

  const activeTileUrl = useMemo(() => {
    if (viewMode === "satellite") return mapData.tileUrls.satellite;
    if (viewMode === "general") {
      return mapData.tileUrls.general || mapData.tileUrls.shortest || mapData.tileUrls.satellite;
    }
    return mapData.tileUrls.shortest || mapData.tileUrls.general || mapData.tileUrls.satellite;
  }, [mapData.tileUrls, viewMode]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let cancelled = false;

    async function init() {
      const L = (await import("leaflet")).default;
      if (cancelled || !el) return;

      const centerLat = showWorldDefault
        ? 20
        : mapData.hasActiveDelivery
        ? (mapData.origin.lat + mapData.destination.lat) / 2
        : mapData.nearestHub.lat;
      const centerLng = showWorldDefault
        ? 0
        : mapData.hasActiveDelivery
        ? (mapData.origin.lng + mapData.destination.lng) / 2
        : mapData.nearestHub.lng;

      const map = L.map(el, {
        center: [centerLat, centerLng],
        zoom: showWorldDefault ? 2 : mapData.hasActiveDelivery ? 10 : 12,
        minZoom: 2,
        zoomControl: true,
        attributionControl: false,
      });
      mapRef.current = map;

      if (activeTileUrl) {
        let initialTileErrors = 0;
        const initialLayer = L.tileLayer(activeTileUrl, {
          maxZoom: 19,
          crossOrigin: true,
        });
        initialLayer.on("tileerror", () => {
          initialTileErrors += 1;
          if (initialTileErrors >= 6) {
            onTileError("Geoapify tile feed returned an error or rate limit.");
          }
        });
        initialLayer.addTo(map);
        tileLayerRef.current = initialLayer;
      }

      window.setTimeout(() => {
        if (!cancelled && mapRef.current) {
          mapRef.current.invalidateSize();
        }
      }, 120);

      // Do not plot hardcoded hub pins or routes while in default World Map view
      if (showWorldDefault) {
        return;
      }

      // Hub / Standby Pin
      L.circleMarker([mapData.nearestHub.lat, mapData.nearestHub.lng], {
        radius: 9,
        color: "#007CC3",
        fillColor: "#0b1f3a",
        fillOpacity: 1,
        weight: 3,
      })
        .bindTooltip(
          `${mapData.nearestHub.name} (${mapData.nearestHub.code})${
            mapData.hasActiveDelivery ? "" : " • Standby"
          }`,
          { direction: "top" }
        )
        .addTo(map);

      if (mapData.hasActiveDelivery) {
        // Partner Shelter Destination Pin
        L.circleMarker([mapData.destination.lat, mapData.destination.lng], {
          radius: 9,
          color: "#10b981",
          fillColor: "#10b981",
          fillOpacity: 1,
          weight: 2,
        })
          .bindTooltip(mapData.destination.label, { direction: "top" })
          .addTo(map);

        if (activeLine.length >= 2) {
          const polyline = L.polyline(activeLine, {
            color:
              viewMode === "shortest"
                ? "#10b981"
                : viewMode === "satellite"
                ? "#38bdf8"
                : "#0284c7",
            weight: viewMode === "shortest" ? 5 : 4.5,
            opacity: 0.95,
          }).addTo(map);

          map.fitBounds(polyline.getBounds(), { padding: [34, 34] });
        } else {
          map.fitBounds(
            [
              [mapData.origin.lat, mapData.origin.lng],
              [mapData.destination.lat, mapData.destination.lng],
            ],
            { padding: [36, 36] }
          );
        }
      }
    }

    init().catch(() => {
      onTileError("Unable to initialize Geoapify map canvas.");
    });

    return () => {
      cancelled = true;
      tileLayerRef.current = null;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapData, reroute, showWorldDefault]);

  useEffect(() => {
    let cancelled = false;

    async function updateTiles() {
      const map = mapRef.current;
      if (!map || !activeTileUrl) return;
      const L = (await import("leaflet")).default;
      if (cancelled || !mapRef.current) return;

      if (tileLayerRef.current) {
        map.removeLayer(tileLayerRef.current);
      }

      let tileErrors = 0;
      const layer = L.tileLayer(activeTileUrl, {
        maxZoom: 19,
        crossOrigin: true,
      });

      layer.on("tileerror", () => {
        tileErrors += 1;
        if (tileErrors >= 6) {
          onTileError("Geoapify tile feed returned an error or rate limit.");
        }
      });

      layer.addTo(map);
      tileLayerRef.current = layer;
    }

    updateTiles();
    return () => {
      cancelled = true;
    };
  }, [activeTileUrl, onTileError]);

  return <div ref={containerRef} className="h-72 w-full z-10 bg-[#0b1f3a]" />;
}

export function InteractiveRouteMap({
  mapData,
  destination,
  vehicleCode = "ARO-TRK-01",
  eta,
  reroute,
  isDemoMode,
  showDriverDetails = false,
  allowLocationDetection = false,
  locationEnabled = false,
  onLocationUpdate,
  standbyPromptLabel,
  onStandbyAction,
}: InteractiveRouteMapProps) {
  // Default strictly to General View
  const [viewMode, setViewMode] = useState<MapViewMode>("general");
  const [tileErrorMsg, setTileErrorMsg] = useState<string | null>(null);
  const [localLocated, setLocalLocated] = useState(false);

  const [detectingLoc, setDetectingLoc] = useState(false);
  const [locNotice, setLocNotice] = useState<string | null>(null);
  const [showManualCoords, setShowManualCoords] = useState(false);
  const [manualLat, setManualLat] = useState(
    String(mapData?.destination.lat ?? 47.4167)
  );
  const [manualLng, setManualLng] = useState(
    String(mapData?.destination.lng ?? -122.2448)
  );

  const hasActiveDelivery = Boolean(mapData?.hasActiveDelivery);
  const isLocated = Boolean(locationEnabled || localLocated || hasActiveDelivery);
  const showWorldDefault = allowLocationDetection && !isLocated;

  useEffect(() => {
    if (mapData?.destination) {
      setManualLat(String(Math.round(mapData.destination.lat * 10000) / 10000));
      setManualLng(String(Math.round(mapData.destination.lng * 10000) / 10000));
    }
  }, [mapData?.destination]);

  const handleDetectLocation = () => {
    if (!onLocationUpdate) return;
    if (!("geolocation" in navigator)) {
      setLocNotice("Browser geolocation unavailable. Enter coordinates manually.");
      setShowManualCoords(true);
      return;
    }

    setDetectingLoc(true);
    setLocNotice(null);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          await onLocationUpdate(
            pos.coords.latitude,
            pos.coords.longitude,
            "Your Detected Shelter Location"
          );
          setLocalLocated(true);
          setLocNotice("GPS locked — nearest Amazon Relief Hub recalculated.");
        } catch {
          setLocNotice("Could not compute route for detected location.");
        } finally {
          setDetectingLoc(false);
        }
      },
      () => {
        setDetectingLoc(false);
        setLocNotice("Location permission denied — enter coordinates manually.");
        setShowManualCoords(true);
      },
      { enableHighAccuracy: false, timeout: 7000 }
    );
  };

  const handleManualSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!onLocationUpdate) return;
    const lat = Number(manualLat);
    const lng = Number(manualLng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      setLocNotice("Enter valid numeric latitude & longitude.");
      return;
    }
    setDetectingLoc(true);
    try {
      await onLocationUpdate(lat, lng, `Custom (${lat.toFixed(3)}, ${lng.toFixed(3)})`);
      setLocalLocated(true);
      setLocNotice("Nearest Amazon Relief Hub updated.");
      setShowManualCoords(false);
    } finally {
      setDetectingLoc(false);
    }
  };

  // Dynamic travel time strictly at 30 km/h average speed
  const approxEtaMin = useMemo(() => {
    if (reroute?.etaMinutesNew) return reroute.etaMinutesNew;
    if (mapData?.distanceKm) return Math.max(2, Math.round((mapData.distanceKm / 30) * 60));
    if (mapData?.durationMin) return mapData.durationMin;
    return null;
  }, [mapData?.distanceKm, mapData?.durationMin, reroute?.etaMinutesNew]);

  const warningText = tileErrorMsg || mapData?.warning || null;
  const fallbackBanner = (
    <MapUnavailableBanner
      message={
        warningText ||
        "Add GEOAPIFY_API_KEY in .env to stream live Geoapify street & route tiles."
      }
      hubLabel={`${mapData?.nearestHub.name || "Amazon Fulfillment Hub BFI4"} (${
        mapData?.nearestHub.code || "BFI4"
      })`}
    />
  );

  return (
    <div className="overflow-hidden rounded-2xl border border-sky-400/35 bg-[#07162a]">
      {/* Map Toolbar — Defaults to General View */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-400/25 bg-[#0b1f3a] px-4 py-2.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-white">
          <Navigation className="h-3.5 w-3.5 text-sky-400" />
          <span>
            {hasActiveDelivery
              ? `Active Corridor — ${mapData?.driver.vehicleId || vehicleCode}`
              : `Hub Standby Map — ${mapData?.nearestHub.code || "BFI4"}`}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-sky-400/30 bg-[#061224] p-1">
          <button
            type="button"
            onClick={() => {
              setTileErrorMsg(null);
              setViewMode("general");
            }}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
              viewMode === "general"
                ? "bg-[#007CC3] text-white"
                : "text-slate-300 hover:text-white"
            }`}
          >
            <Globe className="h-3 w-3" />
            General
          </button>
          <button
            type="button"
            onClick={() => {
              setTileErrorMsg(null);
              setViewMode("satellite");
            }}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
              viewMode === "satellite"
                ? "bg-[#007CC3] text-white"
                : "text-slate-300 hover:text-white"
            }`}
          >
            <Satellite className="h-3 w-3" />
            Satellite
          </button>
          <button
            type="button"
            onClick={() => {
              setTileErrorMsg(null);
              setViewMode("shortest");
            }}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
              viewMode === "shortest"
                ? "bg-emerald-600 text-white"
                : "text-slate-300 hover:text-white"
            }`}
          >
            <Route className="h-3 w-3" />
            Shortest Route
          </button>
        </div>

        <span className="rounded-md border border-sky-400/30 bg-[#061224] px-2 py-0.5 font-mono text-[10px] text-sky-300">
          {isDemoMode && viewMode !== "satellite"
            ? "Add GEOAPIFY_API_KEY"
            : "Live Geoapify"}
        </span>
      </div>

      {/* Nearest Hub & Location Gate */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-400/20 bg-[#08192f] px-4 py-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-2 text-slate-200">
          <span className="inline-flex items-center gap-1 rounded-md border border-sky-400/35 bg-[#0b2342] px-2 py-0.5 font-mono text-[10px] font-bold text-sky-300">
            <Layers className="h-3 w-3" />
            {hasActiveDelivery ? "Nearest Hub" : "Standby Hub"}:{" "}
            {mapData?.nearestHub.code || "BFI4"}
          </span>
          <span className="text-slate-300">
            {mapData?.nearestHub.name || "Amazon Fulfillment Hub BFI4"}
          </span>
          {hasActiveDelivery && mapData?.distanceKm && approxEtaMin && (
            <span className="font-mono font-semibold text-emerald-300">
              • {mapData.distanceKm} km — Estimated arrival: ~{approxEtaMin} mins (avg 30 km/h)
            </span>
          )}
        </div>

        {allowLocationDetection && onLocationUpdate && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={detectingLoc}
              onClick={handleDetectLocation}
              className="inline-flex items-center gap-1 rounded-lg border border-sky-400/40 bg-[#0b2342] px-2.5 py-1 text-[11px] font-semibold text-sky-200 transition hover:bg-[#007CC3] hover:text-white disabled:opacity-60"
            >
              <Crosshair className="h-3 w-3" />
              {detectingLoc ? "Locating..." : "Enable GPS Location"}
            </button>
            <button
              type="button"
              onClick={() => setShowManualCoords((v) => !v)}
              className="rounded-lg border border-sky-500/30 bg-[#061224] px-2 py-1 text-[11px] text-slate-300 hover:text-white"
            >
              Coords
            </button>
          </div>
        )}
      </div>

      {showManualCoords && onLocationUpdate && (
        <form
          onSubmit={handleManualSubmit}
          className="flex flex-wrap items-center gap-2 border-b border-sky-400/20 bg-[#061224] px-4 py-2 text-xs"
        >
          <input
            type="text"
            value={manualLat}
            onChange={(e) => setManualLat(e.target.value)}
            placeholder="Lat (e.g. 47.4957)"
            className="auth-input w-32 rounded-lg px-2.5 py-1 text-xs font-mono"
          />
          <input
            type="text"
            value={manualLng}
            onChange={(e) => setManualLng(e.target.value)}
            placeholder="Lng (e.g. -121.7868)"
            className="auth-input w-32 rounded-lg px-2.5 py-1 text-xs font-mono"
          />
          <button
            type="submit"
            disabled={detectingLoc}
            className="rounded-lg bg-[#007CC3] px-3 py-1 text-xs font-semibold text-white hover:bg-[#008be0]"
          >
            Update Hub
          </button>
        </form>
      )}

      {locNotice && (
        <div className="border-b border-sky-400/20 bg-[#071a33] px-4 py-1.5 text-[11px] text-sky-200">
          {locNotice}
        </div>
      )}

      {warningText && !tileErrorMsg && (
        <div className="flex items-center gap-2 border-b border-amber-500/30 bg-[#261a06] px-4 py-1.5 text-[11px] text-amber-200">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
          <span>{warningText}</span>
        </div>
      )}

      <MapErrorBoundary fallback={fallbackBanner}>
        {!mapData || tileErrorMsg ? (
          fallbackBanner
        ) : (
          <div className="relative">
            <GeoapifyLeafletCanvas
              mapData={mapData}
              viewMode={viewMode}
              showWorldDefault={showWorldDefault}
              reroute={reroute}
              onTileError={setTileErrorMsg}
            />
            {showWorldDefault && onLocationUpdate && (
              <div className="pointer-events-none absolute inset-x-0 bottom-4 z-[400] flex justify-center px-4">
                <button
                  type="button"
                  disabled={detectingLoc}
                  onClick={handleDetectLocation}
                  className="pointer-events-auto inline-flex items-center gap-2 rounded-xl border border-sky-300/60 bg-[#07162a] px-5 py-2.5 text-xs font-bold text-white shadow-2xl transition hover:bg-[#007CC3] disabled:opacity-60"
                >
                  <Crosshair className="h-4 w-4 text-sky-300" />
                  {detectingLoc ? "Detecting Location..." : "Enable My Location"}
                </button>
              </div>
            )}
          </div>
        )}
      </MapErrorBoundary>

      {/* Conditional Footer: Idle Standby vs Active Real-Time Route Summary */}
      {!hasActiveDelivery ? (
        <div className="border-t border-sky-400/25 bg-[#081529] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-sky-400/35 bg-[#0b1f3a] text-sky-300">
              <Building2 className="h-4 w-4" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-xs font-bold text-white">
                  {mapData?.nearestHub.name || "Amazon Fulfillment Hub BFI4"} (
                  {mapData?.nearestHub.code || "BFI4"})
                </p>
                <span className="rounded-md border border-sky-400/40 bg-[#0b2342] px-2 py-0.5 font-mono text-[10px] font-bold text-sky-300">
                  Status: Standby
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-slate-300">
                Coordinates:{" "}
                <span className="font-mono text-slate-200">
                  {mapData?.nearestHub.lat.toFixed(4)},{" "}
                  {mapData?.nearestHub.lng.toFixed(4)}
                </span>{" "}
                • No active dispatch on the road.
              </p>
            </div>
          </div>

          {onStandbyAction && standbyPromptLabel && (
            <button
              type="button"
              onClick={onStandbyAction}
              className="rounded-xl bg-[#007CC3] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#008be0]"
            >
              {standbyPromptLabel}
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="border-t border-sky-400/25 bg-[#081529] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="flex items-center gap-1.5 text-slate-200">
              <MapPin className="h-3.5 w-3.5 text-emerald-400" />
              {destination}
            </span>
            <span className="font-mono font-semibold text-sky-300">
              {approxEtaMin
                ? `Estimated arrival: ~${approxEtaMin} mins (avg 30 km/h)`
                : eta || "Awaiting route calculation"}
            </span>
          </div>

          {showDriverDetails && mapData?.driver && (
            <div className="border-t border-sky-400/25 bg-[#071326] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-sky-400/50 bg-[#0b2342] font-bold text-xs text-sky-200">
                  {mapData.driver.initials}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-xs font-bold text-white">{mapData.driver.name}</p>
                    <span className="rounded bg-[#06232a] border border-emerald-500/40 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                      Driver • {mapData.driver.dispatchStatus}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-300 flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1">
                      <Truck className="h-3 w-3 text-sky-400" />
                      {mapData.driver.vehicleId} ({mapData.driver.plateNumber})
                    </span>
                    <span className="inline-flex items-center gap-1 text-slate-400">
                      <Phone className="h-3 w-3" />
                      {mapData.driver.phone}
                    </span>
                  </p>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {reroute && hasActiveDelivery && (
        <div className="border-t border-emerald-500/30 bg-[#06232a] px-4 py-3 text-xs text-emerald-100">
          <div className="flex items-center gap-1.5 font-semibold text-emerald-300">
            <Sparkles className="h-3.5 w-3.5" />
            AI Reroute Active: {reroute.recommendedRoute} (-{reroute.riskReductionPct}% risk)
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-200">
            {reroute.rationale}
          </p>
        </div>
      )}
    </div>
  );
}
