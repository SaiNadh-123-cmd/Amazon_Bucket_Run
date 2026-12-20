"use client";

import type { AmazonHub, GeoapifyMapData } from "@/types/domain";

const OSM_TILE_URL = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
const ESRI_SATELLITE_URL =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
const CARTO_DARK_URL =
  "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png";

export const AMAZON_RELIEF_HUBS: AmazonHub[] = [
  { id: "hub-bfi4", name: "Amazon Fulfillment Hub BFI4", code: "BFI4", city: "Kent / Seattle, WA", lat: 47.417, lng: -122.245 },
  { id: "hub-sea8", name: "Amazon Fulfillment Hub SEA8", code: "SEA8", city: "Bellevue, WA", lat: 47.6101, lng: -122.2015 },
  { id: "hub-pdx9", name: "Amazon Fulfillment Hub PDX9", code: "PDX9", city: "Troutdale, OR", lat: 45.5419, lng: -122.3887 },
  { id: "hub-sjc7", name: "Amazon Fulfillment Hub SJC7", code: "SJC7", city: "Tracy, CA", lat: 37.7397, lng: -121.4252 },
  { id: "hub-ord5", name: "Amazon Fulfillment Hub ORD5", code: "ORD5", city: "Chicago, IL", lat: 41.8781, lng: -87.6298 },
  { id: "hub-hyd8", name: "Amazon Fulfillment Hub HYD8", code: "HYD8", city: "Shamshabad / Hyderabad, IN", lat: 17.2403, lng: 78.4294 },
  { id: "hub-vja1", name: "Amazon Relief Node VJA1", code: "VJA1", city: "Vijayawada / Guntur, IN", lat: 16.5062, lng: 80.648 },
  { id: "hub-blr7", name: "Amazon Fulfillment Hub BLR7", code: "BLR7", city: "Bengaluru, IN", lat: 12.9716, lng: 77.5946 },
  { id: "hub-bom5", name: "Amazon Fulfillment Hub BOM5", code: "BOM5", city: "Mumbai / Bhiwandi, IN", lat: 19.2813, lng: 73.0483 },
  { id: "hub-del4", name: "Amazon Fulfillment Hub DEL4", code: "DEL4", city: "Gurugram / Delhi NCR, IN", lat: 28.4595, lng: 77.0266 },
];

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function findNearestHub(lat: number, lng: number): AmazonHub & { straightLineKm: number } {
  let best = AMAZON_RELIEF_HUBS[0];
  let bestDist = haversineKm(lat, lng, best.lat, best.lng);
  for (const hub of AMAZON_RELIEF_HUBS.slice(1)) {
    const d = haversineKm(lat, lng, hub.lat, hub.lng);
    if (d < bestDist) {
      best = hub;
      bestDist = d;
    }
  }
  return { ...best, straightLineKm: Math.round(bestDist * 10) / 10 };
}

export function getBrowserTileUrls() {
  const key = (
    process.env.NEXT_PUBLIC_GEOAPIFY_KEY ||
    process.env.NEXT_PUBLIC_GEOAPIFY_API_KEY ||
    process.env.NEXT_PUBLIC_MAPS_API_KEY ||
    ""
  ).trim();
  if (key) {
    return {
      general: `https://maps.geoapify.com/v1/tile/osm-bright/{z}/{x}/{y}.png?apiKey=${encodeURIComponent(key)}`,
      satellite: ESRI_SATELLITE_URL,
      shortest: `https://maps.geoapify.com/v1/tile/dark-matter/{z}/{x}/{y}.png?apiKey=${encodeURIComponent(key)}`,
    };
  }
  return {
    general: OSM_TILE_URL,
    satellite: ESRI_SATELLITE_URL,
    shortest: CARTO_DARK_URL,
  };
}

function interpolateLine(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
  steps = 12
): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    pts.push([lat1 + (lat2 - lat1) * t, lng1 + (lng2 - lng1) * t]);
  }
  return pts;
}

/**
 * Dynamic browser-side routing (zero /api/* proxy needed on static Amplify hosting).
 * Finds the nearest Amazon hub via Haversine and fetches a real driving polyline via OSRM.
 */
export async function computeClientRouteData(input: {
  destLat: number;
  destLng: number;
  destLabel: string;
  hasActiveDelivery?: boolean;
  driverName?: string;
}): Promise<GeoapifyMapData> {
  const nearestHub = findNearestHub(input.destLat, input.destLng);
  let routeLine: [number, number][] = [];
  let distanceKm = nearestHub.straightLineKm;

  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${nearestHub.lng},${nearestHub.lat};${input.destLng},${input.destLat}?overview=full&geometries=geojson`;
    const res = await fetch(url, { cache: "no-store" });
    if (res.ok) {
      const json = (await res.json()) as {
        routes?: { distance?: number; geometry?: { coordinates?: [number, number][] } }[];
      };
      const route = json.routes?.[0];
      if (route?.geometry?.coordinates?.length) {
        routeLine = route.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
      }
      if (typeof route?.distance === "number" && route.distance > 0) {
        distanceKm = Math.round((route.distance / 1000) * 10) / 10;
      }
    }
  } catch {
    // Graceful interpolated fallback below
  }

  if (routeLine.length < 2) {
    routeLine = interpolateLine(nearestHub.lat, nearestHub.lng, input.destLat, input.destLng);
  }

  const durationMin = Math.max(2, Math.round((distanceKm / 30) * 60));

  return {
    hasActiveDelivery: input.hasActiveDelivery ?? true,
    tileUrls: getBrowserTileUrls(),
    nearestHub,
    origin: {
      label: `${nearestHub.name} (${nearestHub.code})`,
      lat: nearestHub.lat,
      lng: nearestHub.lng,
    },
    destination: {
      label: input.destLabel,
      lat: input.destLat,
      lng: input.destLng,
    },
    routeLine,
    distanceKm,
    durationMin,
    driver: {
      name: input.driverName || "Elena Vance",
      initials: (input.driverName || "EV")
        .split(" ")
        .map((p) => p[0])
        .join("")
        .slice(0, 2)
        .toUpperCase(),
      vehicleId: "ARO-TRK-01",
      plateNumber: "WA-ARO-104",
      phone: "+1 (206) 555-0148",
      dispatchStatus: input.hasActiveDelivery === false ? "Standby" : "En Route",
    },
    isDemoMode: false,
  };
}
