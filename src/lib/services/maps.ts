import type { AmazonHub, DriverDetails, GeoapifyMapData } from "@/types/domain";

export const AMAZON_HUBS: AmazonHub[] = [
  {
    id: "hub-bfi4",
    name: "Amazon Fulfillment Hub BFI4",
    code: "BFI4",
    city: "Kent / Bellevue Corridor, WA",
    lat: 47.4167,
    lng: -122.2448,
  },
  {
    id: "hub-sea-hq",
    name: "Amazon Day 1 Headquarters",
    code: "SEA-HQ",
    city: "Seattle, WA",
    lat: 47.6156,
    lng: -122.3396,
  },
  {
    id: "hub-bfi3",
    name: "Amazon Logistics Hub BFI3",
    code: "BFI3",
    city: "DuPont, WA",
    lat: 47.0942,
    lng: -122.6345,
  },
  {
    id: "hub-pdx9",
    name: "Amazon Regional Hub PDX9",
    code: "PDX9",
    city: "Troutdale / Portland, OR",
    lat: 45.5544,
    lng: -122.4041,
  },
  {
    id: "hub-sfo",
    name: "Amazon Bay Area Hub OAK4",
    code: "OAK4",
    city: "Tracy / Bay Area, CA",
    lat: 37.7397,
    lng: -121.4252,
  },
  {
    id: "hub-dfw7",
    name: "Amazon South Central Hub DFW7",
    code: "DFW7",
    city: "Fort Worth, TX",
    lat: 32.9876,
    lng: -97.3188,
  },
  {
    id: "hub-jfk8",
    name: "Amazon Northeast Hub JFK8",
    code: "JFK8",
    city: "Staten Island, NY",
    lat: 40.6061,
    lng: -74.1856,
  },
  {
    id: "hub-hyd1",
    name: "Amazon Campus HYD13",
    code: "HYD13",
    city: "Hyderabad, India",
    lat: 17.4205,
    lng: 78.3422,
  },
  {
    id: "hub-blr",
    name: "Amazon Fulfillment BLR7",
    code: "BLR7",
    city: "Bengaluru, India",
    lat: 13.0827,
    lng: 77.5946,
  },
  {
    id: "hub-lhr",
    name: "Amazon UK Hub LTN4",
    code: "LTN4",
    city: "Dunstable / London, UK",
    lat: 51.8942,
    lng: -0.5256,
  },
];

export const DEFAULT_DRIVER: DriverDetails = {
  name: "Elena Vance",
  initials: "EV",
  vehicleId: "ARO-TRK-104",
  plateNumber: "WA-884-KLR",
  phone: "+1 (206) 555-0148",
  dispatchStatus: "En Route • Winter Relief Priority",
};

export function getGeoapifyApiKey(): string | null {
  const key =
    process.env.GEOAPIFY_API_KEY?.trim() ||
    process.env.NEXT_PUBLIC_GEOAPIFY_API_KEY?.trim() ||
    process.env.MAPS_API_KEY?.trim();
  return key || null;
}

export function isMapsLive(): boolean {
  return Boolean(getGeoapifyApiKey());
}

export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function findNearestAmazonHub(lat: number, lng: number) {
  let best = AMAZON_HUBS[0];
  let bestDist = haversineKm(lat, lng, best.lat, best.lng);

  for (let i = 1; i < AMAZON_HUBS.length; i++) {
    const hub = AMAZON_HUBS[i];
    const dist = haversineKm(lat, lng, hub.lat, hub.lng);
    if (dist < bestDist) {
      best = hub;
      bestDist = dist;
    }
  }

  return { ...best, straightLineKm: bestDist };
}

export function getTileUrls(apiKey: string | null) {
  return {
    satellite:
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    general: apiKey
      ? `https://maps.geoapify.com/v1/tile/osm-bright/{z}/{x}/{y}.png?apiKey=${apiKey}`
      : "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    shortest: apiKey
      ? `https://maps.geoapify.com/v1/tile/dark-matter/{z}/{x}/{y}.png?apiKey=${apiKey}`
      : "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
  };
}

export async function geocodeAddress(
  address: string
): Promise<{ lat: number; lng: number } | null> {
  const apiKey = getGeoapifyApiKey();
  if (!apiKey || !address.trim()) return null;

  try {
    const res = await fetch(
      `https://api.geoapify.com/v1/geocode/search?text=${encodeURIComponent(
        address.trim()
      )}&limit=1&apiKey=${apiKey}`,
      { cache: "no-store" }
    );
    if (!res.ok) return null;
    const json = await res.json();
    const coords = json?.features?.[0]?.geometry?.coordinates;
    if (Array.isArray(coords) && coords.length >= 2) {
      return { lat: Number(coords[1]), lng: Number(coords[0]) };
    }
    return null;
  } catch {
    return null;
  }
}

export function getStandbyHubMapData(params?: {
  lat?: number;
  lng?: number;
  driverName?: string | null;
}): GeoapifyMapData {
  const apiKey = getGeoapifyApiKey();
  const hub =
    params?.lat !== undefined && params?.lng !== undefined
      ? findNearestAmazonHub(params.lat, params.lng)
      : { ...AMAZON_HUBS[0], straightLineKm: 0 };

  const tileUrls = getTileUrls(apiKey);
  const driver: DriverDetails = params?.driverName
    ? {
        ...DEFAULT_DRIVER,
        name: params.driverName,
        initials: params.driverName
          .split(" ")
          .map((p) => p[0])
          .join("")
          .slice(0, 2)
          .toUpperCase(),
      }
    : DEFAULT_DRIVER;

  return {
    hasActiveDelivery: false,
    tileUrls,
    nearestHub: hub,
    origin: { label: `${hub.name} (${hub.code})`, lat: hub.lat, lng: hub.lng },
    destination: { label: `${hub.name} (${hub.code})`, lat: hub.lat, lng: hub.lng },
    routeLine: [],
    distanceKm: null,
    durationMin: null,
    driver,
    isDemoMode: !apiKey,
    warning: apiKey ? null : "GEOAPIFY_API_KEY not configured.",
  };
}

export async function getGeoapifyRouteData(params: {
  destLat: number;
  destLng: number;
  destLabel: string;
  driverName?: string | null;
  viaWaypoint?: { lat: number; lng: number } | null;
}): Promise<GeoapifyMapData> {
  const apiKey = getGeoapifyApiKey();
  const nearestHub = findNearestAmazonHub(params.destLat, params.destLng);
  const origin = {
    label: `${nearestHub.name} (${nearestHub.code})`,
    lat: nearestHub.lat,
    lng: nearestHub.lng,
  };
  const destination = {
    label: params.destLabel,
    lat: params.destLat,
    lng: params.destLng,
  };
  const driver: DriverDetails = params.driverName
    ? {
        ...DEFAULT_DRIVER,
        name: params.driverName,
        initials: params.driverName
          .split(" ")
          .map((p) => p[0])
          .join("")
          .slice(0, 2)
          .toUpperCase(),
      }
    : DEFAULT_DRIVER;

  const tileUrls = getTileUrls(apiKey);

  if (!apiKey) {
    return {
      hasActiveDelivery: true,
      tileUrls,
      nearestHub,
      origin,
      destination,
      routeLine: [],
      distanceKm: null,
      durationMin: null,
      driver,
      isDemoMode: true,
      warning: "GEOAPIFY_API_KEY not configured — live map tiles and routing require a valid key.",
    };
  }

  try {
    const waypoints = params.viaWaypoint
      ? `${origin.lat},${origin.lng}|${params.viaWaypoint.lat},${params.viaWaypoint.lng}|${destination.lat},${destination.lng}`
      : `${origin.lat},${origin.lng}|${destination.lat},${destination.lng}`;

    const res = await fetch(
      `https://api.geoapify.com/v1/routing?waypoints=${encodeURIComponent(
        waypoints
      )}&mode=drive&apiKey=${apiKey}`,
      { cache: "no-store" }
    );

    if (res.ok) {
      const json = await res.json();
      const feature = json?.features?.[0];
      const rawCoords = feature?.geometry?.coordinates?.[0];
      const routeLine: [number, number][] = Array.isArray(rawCoords)
        ? rawCoords
            .filter((pt: unknown) => Array.isArray(pt) && pt.length >= 2)
            .map((pt: number[]) => [pt[1], pt[0]] as [number, number])
        : [];

      const props = feature?.properties;
      const distanceKm =
        typeof props?.distance === "number"
          ? Math.round((props.distance / 1000) * 10) / 10
          : null;
      // Compute ETA strictly using average speed of 30 km/h
      const durationMin =
        distanceKm !== null
          ? Math.max(2, Math.round((distanceKm / 30) * 60))
          : typeof props?.time === "number"
          ? Math.max(2, Math.round(props.time / 60))
          : null;

      return {
        hasActiveDelivery: true,
        tileUrls,
        nearestHub,
        origin,
        destination,
        routeLine,
        distanceKm,
        durationMin,
        driver,
        isDemoMode: false,
        warning: routeLine.length < 2 ? "Geoapify returned no drivable polyline for these coordinates." : null,
      };
    }

    return {
      hasActiveDelivery: true,
      tileUrls,
      nearestHub,
      origin,
      destination,
      routeLine: [],
      distanceKm: null,
      durationMin: null,
      driver,
      isDemoMode: false,
      warning: `Geoapify Routing returned HTTP ${res.status}.`,
    };
  } catch {
    return {
      hasActiveDelivery: true,
      tileUrls,
      nearestHub,
      origin,
      destination,
      routeLine: [],
      distanceKm: null,
      durationMin: null,
      driver,
      isDemoMode: false,
      warning: "Geoapify network error while fetching live route.",
    };
  }
}
