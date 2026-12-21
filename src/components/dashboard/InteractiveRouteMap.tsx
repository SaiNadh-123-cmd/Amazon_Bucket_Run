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
  gpsLoading?: boolean;
  onRequestGps?: () => void;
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

const OSM_FALLBACK_TILE_URL = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
const ESRI_SATELLITE_TILE_URL =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
const CARTO_DARK_TILE_URL =
  "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png";

const DEFAULT_HUB_LAT = 47.417;
const DEFAULT_HUB_LNG = -122.245;

let warnedMissingGeoapifyKey = false;

function getClientMapsApiKey(): string {
  const key = (
    process.env.NEXT_PUBLIC_GEOAPIFY_KEY ||
    process.env.NEXT_PUBLIC_GEOAPIFY_API_KEY ||
    process.env.NEXT_PUBLIC_MAPS_API_KEY ||
    ""
  ).trim();
  if (!key && typeof window !== "undefined" && !warnedMissingGeoapifyKey) {
    warnedMissingGeoapifyKey = true;
    console.warn(
      "[ARO Map] NEXT_PUBLIC_GEOAPIFY_KEY / NEXT_PUBLIC_MAPS_API_KEY not set — falling back to OpenStreetMap & ESRI Satellite tiles."
    );
  }
  return key;
}

function getClientTileUrls() {
  const apiKey = getClientMapsApiKey();
  if (apiKey) {
    return {
      general: `https://maps.geoapify.com/v1/tile/osm-bright/{z}/{x}/{y}.png?apiKey=${encodeURIComponent(apiKey)}`,
      satellite: ESRI_SATELLITE_TILE_URL,
      shortest: `https://maps.geoapify.com/v1/tile/dark-matter/{z}/{x}/{y}.png?apiKey=${encodeURIComponent(apiKey)}`,
    };
  }
  return {
    general: OSM_FALLBACK_TILE_URL,
    satellite: ESRI_SATELLITE_TILE_URL,
    shortest: CARTO_DARK_TILE_URL,
  };
}

function getFallbackTileUrl(viewMode: MapViewMode): string {
  return viewMode === "satellite" ? ESRI_SATELLITE_TILE_URL : OSM_FALLBACK_TILE_URL;
}

function buildDefaultStandbyMapData(): GeoapifyMapData {
  return {
    origin: {
      label: "Amazon Fulfillment Hub BFI4",
      lat: DEFAULT_HUB_LAT,
      lng: DEFAULT_HUB_LNG,
    },
    destination: {
      label: "Partner Shelter Zone",
      lat: DEFAULT_HUB_LAT,
      lng: DEFAULT_HUB_LNG,
    },
    nearestHub: {
      id: "hub-bfi4",
      name: "Amazon Fulfillment Hub BFI4",
      code: "BFI4",
      city: "Seattle / Kent, WA",
      lat: DEFAULT_HUB_LAT,
      lng: DEFAULT_HUB_LNG,
      straightLineKm: 0,
    },
    routeLine: [],
    distanceKm: null,
    durationMin: null,
    hasActiveDelivery: false,
    tileUrls: getClientTileUrls(),
    driver: {
      name: "Elena Vance",
      initials: "EV",
      vehicleId: "ARO-TRK-01",
      plateNumber: "WA-ARO-104",
      phone: "+1 (206) 555-0148",
      dispatchStatus: "Standby",
    },
    isDemoMode: !getClientMapsApiKey(),
  };
}

function normalizeMapData(input: GeoapifyMapData | null): GeoapifyMapData {
  const base = buildDefaultStandbyMapData();
  if (!input) return base;
  const hubLat = Number.isFinite(input.nearestHub?.lat) ? input.nearestHub.lat : DEFAULT_HUB_LAT;
  const hubLng = Number.isFinite(input.nearestHub?.lng) ? input.nearestHub.lng : DEFAULT_HUB_LNG;
  const originLat = Number.isFinite(input.origin?.lat) ? input.origin.lat : hubLat;
  const originLng = Number.isFinite(input.origin?.lng) ? input.origin.lng : hubLng;
  const destLat = Number.isFinite(input.destination?.lat) ? input.destination.lat : hubLat;
  const destLng = Number.isFinite(input.destination?.lng) ? input.destination.lng : hubLng;
  const clientTiles = getClientTileUrls();
  return {
    ...base,
    ...input,
    origin: { ...base.origin, ...input.origin, lat: originLat, lng: originLng },
    destination: { ...base.destination, ...input.destination, lat: destLat, lng: destLng },
    nearestHub: {
      ...base.nearestHub,
      ...input.nearestHub,
      name: input.nearestHub?.name || base.nearestHub.name,
      code: input.nearestHub?.code || base.nearestHub.code,
      lat: hubLat,
      lng: hubLng,
    },
    tileUrls: {
      general: input.tileUrls?.general || clientTiles.general,
      satellite: input.tileUrls?.satellite || clientTiles.satellite,
      shortest: input.tileUrls?.shortest || clientTiles.shortest,
    },
  };
}

function GeoapifyLeafletCanvas({
  mapData,
  viewMode,
  showWorldDefault,
  userLocated,
  reroute,
  onTileError,
}: {
  mapData: GeoapifyMapData;
  viewMode: MapViewMode;
  showWorldDefault: boolean;
  userLocated: boolean;
  reroute?: ReroutePlan | null;
  onTileError: (msg: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const tileLayerRef = useRef<import("leaflet").TileLayer | null>(null);
  const [useFallbackTiles, setUseFallbackTiles] = useState(false);

  const activeLine = useMemo<[number, number][]>(() => {
    if (!mapData.hasActiveDelivery || showWorldDefault) return [];
    if (reroute && reroute.waypoints.length >= 2) {
      return reroute.waypoints.map((w) => [w.lat, w.lng] as [number, number]);
    }
    return mapData.routeLine;
  }, [mapData.hasActiveDelivery, mapData.routeLine, reroute, showWorldDefault]);

  const activeTileUrl = useMemo(() => {
    if (useFallbackTiles) return getFallbackTileUrl(viewMode);
    if (viewMode === "satellite") return mapData.tileUrls.satellite || ESRI_SATELLITE_TILE_URL;
    if (viewMode === "general") {
      return mapData.tileUrls.general || OSM_FALLBACK_TILE_URL;
    }
    return mapData.tileUrls.shortest || CARTO_DARK_TILE_URL;
  }, [mapData.tileUrls, useFallbackTiles, viewMode]);

  useEffect(() => {
    setUseFallbackTiles(false);
  }, [viewMode]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let cancelled = false;
    let resizeObserver: ResizeObserver | null = null;

    async function init() {
      const L = (await import("leaflet")).default;
      if (cancelled || !el) return;

      const hubLat = Number.isFinite(mapData.nearestHub.lat) ? mapData.nearestHub.lat : DEFAULT_HUB_LAT;
      const hubLng = Number.isFinite(mapData.nearestHub.lng) ? mapData.nearestHub.lng : DEFAULT_HUB_LNG;
      const destLat = Number.isFinite(mapData.destination.lat) ? mapData.destination.lat : hubLat;
      const destLng = Number.isFinite(mapData.destination.lng) ? mapData.destination.lng : hubLng;

      const centerLat = mapData.hasActiveDelivery
        ? (mapData.origin.lat + destLat) / 2
        : userLocated
        ? destLat
        : hubLat;
      const centerLng = mapData.hasActiveDelivery
        ? (mapData.origin.lng + destLng) / 2
        : userLocated
        ? destLng
        : hubLng;

      const map = L.map(el, {
        center: [centerLat, centerLng],
        zoom: mapData.hasActiveDelivery ? 11 : userLocated ? 13 : 12,
        minZoom: 2,
        zoomControl: true,
        attributionControl: false,
      });
      mapRef.current = map;

      if (activeTileUrl) {
        let initialTileErrors = 0;
        let swapped = false;
        const initialLayer = L.tileLayer(activeTileUrl, {
          maxZoom: 19,
          crossOrigin: true,
        });
        initialLayer.on("tileerror", () => {
          initialTileErrors += 1;
          if (initialTileErrors >= 3 && !swapped) {
            const fallbackUrl = getFallbackTileUrl(viewMode);
            if (activeTileUrl !== fallbackUrl) {
              swapped = true;
              setUseFallbackTiles(true);
            } else if (initialTileErrors >= 10) {
              onTileError("Map tile feed could not be reached. Check network connection.");
            }
          }
        });
        initialLayer.addTo(map);
        tileLayerRef.current = initialLayer;
      }

      const triggerResize = () => {
        if (!cancelled && mapRef.current) {
          mapRef.current.invalidateSize();
        }
      };
      window.setTimeout(triggerResize, 120);
      window.setTimeout(triggerResize, 450);
      if (typeof ResizeObserver !== "undefined") {
        resizeObserver = new ResizeObserver(triggerResize);
        resizeObserver.observe(el);
      }

      // Always plot the active Hub / Standby Pin (BFI4 by default)
      L.circleMarker([hubLat, hubLng], {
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

      // Plot user's live GPS location marker when enabled
      if (userLocated && !mapData.hasActiveDelivery) {
        L.circleMarker([destLat, destLng], {
          radius: 8,
          color: "#ffffff",
          fillColor: "#10b981",
          fillOpacity: 1,
          weight: 2,
        })
          .bindTooltip(mapData.destination.label || "Your Location", { direction: "top" })
          .addTo(map);
      }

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

          // Animated truck/car marker driven by real elapsed time & distance
          const totalKm = Math.max(0.5, mapData.distanceKm ?? 5);
          const avgSpeedKmh = 30;
          const durationSec = Math.max(60, Math.round((totalKm / avgSpeedKmh) * 3600));
          const routeKey = `aws_br_route_start_${mapData.nearestHub.code}_${mapData.destination.lat.toFixed(3)}_${mapData.destination.lng.toFixed(3)}`;
          let startedAtMs = Date.now();
          if (typeof window !== "undefined") {
            const existing = Number(window.localStorage.getItem(routeKey) || "0");
            if (existing > 0 && Date.now() - existing < durationSec * 1000) {
              startedAtMs = existing;
            } else {
              window.localStorage.setItem(routeKey, String(startedAtMs));
            }
          }

          const truckIcon = L.divIcon({
            className: "aws-br-animated-truck",
            html: `<div style="width:28px;height:28px;border-radius:9999px;background:#007CC3;border:2px solid #e0f2fe;box-shadow:0 0 14px rgba(56,189,248,0.85);display:flex;align-items:center;justify-content:center;font-size:14px;transition:transform 0.6s linear;">🚚</div>`,
            iconSize: [28, 28],
            iconAnchor: [14, 14],
          });

          const vehicleMarker = L.marker(activeLine[0], { icon: truckIcon }).addTo(map);

          const updateTruckPosition = () => {
            if (cancelled || !mapRef.current) return;
            const elapsedMs = Math.max(0, Date.now() - startedAtMs);
            const rawProgress = Math.min(elapsedMs / (durationSec * 1000), 1);
            // Smooth visual progress loop if trip hasn't completed or stays at dest at 100%
            const exactIdx = rawProgress * (activeLine.length - 1);
            const i0 = Math.floor(exactIdx);
            const i1 = Math.min(i0 + 1, activeLine.length - 1);
            const frac = exactIdx - i0;
            const [lat0, lng0] = activeLine[i0];
            const [lat1, lng1] = activeLine[i1];
            const lat = lat0 + (lat1 - lat0) * frac;
            const lng = lng0 + (lng1 - lng0) * frac;
            const bearing = (Math.atan2(lng1 - lng0, lat1 - lat0) * 180) / Math.PI;
            const remainingKm = Math.max(0, totalKm * (1 - rawProgress));
            const remainingMin = Math.max(0, Math.ceil((durationSec * (1 - rawProgress)) / 60));

            vehicleMarker.setLatLng([lat, lng]);
            vehicleMarker.setIcon(
              L.divIcon({
                className: "aws-br-animated-truck",
                html: `<div style="width:28px;height:28px;border-radius:9999px;background:#007CC3;border:2px solid #e0f2fe;box-shadow:0 0 14px rgba(56,189,248,0.85);display:flex;align-items:center;justify-content:center;font-size:13px;transform:rotate(${Math.round(bearing * 0.15)}deg);">🚚</div>`,
                iconSize: [28, 28],
                iconAnchor: [14, 14],
              })
            );
            vehicleMarker.bindTooltip(
              `${mapData.driver?.vehicleId || "ARO-TRK-01"} • ${remainingKm.toFixed(1)} km left • ${avgSpeedKmh} km/h • ETA ${remainingMin}m`,
              { direction: "top" }
            );
          };

          updateTruckPosition();
          const animTimer = window.setInterval(updateTruckPosition, 1000);
          map.on("remove", () => window.clearInterval(animTimer));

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
      resizeObserver?.disconnect();
      tileLayerRef.current = null;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapData, reroute, showWorldDefault, userLocated]);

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
      let swapped = false;
      const layer = L.tileLayer(activeTileUrl, {
        maxZoom: 19,
        crossOrigin: true,
      });

      layer.on("tileerror", () => {
        tileErrors += 1;
        if (tileErrors >= 3 && !swapped) {
          const fallbackUrl = getFallbackTileUrl(viewMode);
          if (activeTileUrl !== fallbackUrl) {
            swapped = true;
            setUseFallbackTiles(true);
          } else if (tileErrors >= 10) {
            onTileError("Map tile feed could not be reached. Check network connection.");
          }
        }
      });

      layer.addTo(map);
      tileLayerRef.current = layer;
    }

    updateTiles();
    return () => {
      cancelled = true;
    };
  }, [activeTileUrl, onTileError, viewMode]);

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
  gpsLoading = false,
  onRequestGps,
  onLocationUpdate,
  standbyPromptLabel,
  onStandbyAction,
}: InteractiveRouteMapProps) {
  // Default strictly to General View
  const [viewMode, setViewMode] = useState<MapViewMode>("general");
  const [tileErrorMsg, setTileErrorMsg] = useState<string | null>(null);
  const [localLocated, setLocalLocated] = useState(false);

  const resolvedMapData = useMemo(() => normalizeMapData(mapData), [mapData]);
  const [detectingLoc, setDetectingLoc] = useState(false);
  const [locNotice, setLocNotice] = useState<string | null>(null);
  const [showManualCoords, setShowManualCoords] = useState(false);
  const [manualLat, setManualLat] = useState(
    String(resolvedMapData.destination.lat)
  );
  const [manualLng, setManualLng] = useState(
    String(resolvedMapData.destination.lng)
  );

  const hasActiveDelivery = Boolean(resolvedMapData.hasActiveDelivery);
  const isLocated = Boolean(locationEnabled || localLocated || hasActiveDelivery);
  const showWorldDefault = allowLocationDetection && !isLocated;

  useEffect(() => {
    if (mapData?.destination) {
      setManualLat(String(Math.round(mapData.destination.lat * 10000) / 10000));
      setManualLng(String(Math.round(mapData.destination.lng * 10000) / 10000));
    }
  }, [mapData?.destination]);

  const isDetectingGps = gpsLoading || detectingLoc;

  const handleDetectLocation = () => {
    if (onRequestGps) {
      onRequestGps();
      return;
    }
    if (!onLocationUpdate) return;
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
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
            `Shelter GPS (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`
          );
          setLocalLocated(true);
          setLocNotice("GPS locked — map centered on your location.");
        } catch {
          setLocNotice("Could not compute route for detected location.");
        } finally {
          setDetectingLoc(false);
        }
      },
      (err) => {
        setDetectingLoc(false);
        if (err.code === err.PERMISSION_DENIED) {
          setLocNotice("Location permission blocked — please allow location in browser settings.");
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setLocNotice("Location unavailable — check device GPS or network connection.");
        } else if (err.code === err.TIMEOUT) {
          setLocNotice("Location request timed out — please retry or enter coordinates manually.");
        } else {
          setLocNotice("Unable to detect location — enter coordinates manually.");
        }
        setShowManualCoords(true);
      },
      { enableHighAccuracy: true, timeout: 10000 }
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
        "Map tiles are refreshing. Check network connection or retry."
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

        <span className="rounded-md border border-emerald-400/30 bg-[#06232a] px-2 py-0.5 font-mono text-[10px] text-emerald-300">
          {isDemoMode && viewMode !== "satellite" ? "Live Map" : "Live Geoapify"}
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
              disabled={isDetectingGps}
              onClick={handleDetectLocation}
              className="inline-flex items-center gap-1 rounded-lg border border-sky-400/40 bg-[#0b2342] px-2.5 py-1 text-[11px] font-semibold text-sky-200 transition hover:bg-[#007CC3] hover:text-white disabled:opacity-60"
            >
              <Crosshair className="h-3 w-3" />
              {isDetectingGps ? "Locating..." : "Enable GPS Location"}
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
        {tileErrorMsg ? (
          fallbackBanner
        ) : (
          <div className="relative">
            <GeoapifyLeafletCanvas
              mapData={resolvedMapData}
              viewMode={viewMode}
              showWorldDefault={showWorldDefault}
              userLocated={isLocated}
              reroute={reroute}
              onTileError={setTileErrorMsg}
            />
            {showWorldDefault && onLocationUpdate && (
              <div className="pointer-events-none absolute inset-x-0 bottom-4 z-[400] flex justify-center px-4">
                <button
                  type="button"
                  disabled={isDetectingGps}
                  onClick={handleDetectLocation}
                  className="pointer-events-auto inline-flex items-center gap-2 rounded-xl border border-sky-300/60 bg-[#07162a] px-5 py-2.5 text-xs font-bold text-white shadow-2xl transition hover:bg-[#007CC3] disabled:opacity-60"
                >
                  <Crosshair className="h-4 w-4 text-sky-300" />
                  {isDetectingGps ? "Detecting Location..." : "Enable My Location"}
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
                  {resolvedMapData.nearestHub.name} ({resolvedMapData.nearestHub.code})
                </p>
                <span className="rounded-md border border-sky-400/40 bg-[#0b2342] px-2 py-0.5 font-mono text-[10px] font-bold text-sky-300">
                  Status: Standby
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-slate-300">
                Coordinates:{" "}
                <span className="font-mono text-slate-200">
                  {resolvedMapData.nearestHub.lat.toFixed(4)},{" "}
                  {resolvedMapData.nearestHub.lng.toFixed(4)}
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
