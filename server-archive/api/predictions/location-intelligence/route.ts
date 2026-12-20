import { NextResponse } from "next/server";
import { haversineKm } from "@/lib/services/maps";

export interface NearbyFacility {
  id: string;
  name: string;
  type: "Old Age Home" | "Orphanage / Child Home" | "Shelter / Relief Camp" | "Clinic / Health Center";
  distanceKm: number;
  estimatedNeedUnits: number;
  priority: "Critical" | "High" | "Medium";
  lat: number;
  lng: number;
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const lat = Number(body.lat ?? 47.6062);
    const lng = Number(body.lng ?? -122.3321);
    const locationName = String(body.locationName || `${lat.toFixed(3)}, ${lng.toFixed(3)}`).trim();
    const radiusKm = Math.max(5, Math.min(50, Number(body.radiusKm || 25)));
    const radiusM = radiusKm * 1000;

    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return NextResponse.json({ error: "Invalid coordinates." }, { status: 400 });
    }

    // 1. Live weather via Open-Meteo
    let tempC = 14;
    let windKmh = 10;
    let humidity = 62;
    let precipMm = 0;
    try {
      const wRes = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation&timezone=auto`,
        { cache: "no-store" }
      );
      if (wRes.ok) {
        const wJson = await wRes.json();
        tempC = Math.round(Number(wJson?.current?.temperature_2m ?? tempC) * 10) / 10;
        windKmh = Math.round(Number(wJson?.current?.wind_speed_10m ?? windKmh));
        humidity = Math.round(Number(wJson?.current?.relative_humidity_2m ?? humidity));
        precipMm = Number(wJson?.current?.precipitation ?? 0);
      }
    } catch {
      // Non-fatal
    }

    // 2. Real nearby vulnerable facilities via OpenStreetMap Overpass API
    const facilities: NearbyFacility[] = [];
    try {
      const query = `[out:json][timeout:12];
(
  node["amenity"="social_facility"](around:${radiusM},${lat},${lng});
  node["social_facility"~"nursing_home|assisted_living|group_home|shelter"](around:${radiusM},${lat},${lng});
  node["amenity"~"shelter|community_centre|clinic"](around:${radiusM},${lat},${lng});
);
out body 25;`;
      const ovRes = await fetch("https://overpass-api.de/api/interpreter", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: `data=${encodeURIComponent(query)}`,
        cache: "no-store",
      });
      if (ovRes.ok) {
        const ovJson = await ovRes.json();
        for (const el of Array.isArray(ovJson?.elements) ? ovJson.elements : []) {
          const tags = el.tags || {};
          const name = String(tags.name || "").trim();
          if (!name || typeof el.lat !== "number" || typeof el.lon !== "number") continue;

          const sf = `${tags.social_facility || ""} ${tags["social_facility:for"] || ""} ${tags.amenity || ""} ${name}`.toLowerCase();
          let type: NearbyFacility["type"] = "Shelter / Relief Camp";
          if (sf.includes("senior") || sf.includes("nursing") || sf.includes("assisted") || sf.includes("old age") || sf.includes("elder")) {
            type = "Old Age Home";
          } else if (sf.includes("orphan") || sf.includes("child") || sf.includes("kids")) {
            type = "Orphanage / Child Home";
          } else if (sf.includes("clinic") || sf.includes("health") || sf.includes("hospital")) {
            type = "Clinic / Health Center";
          }

          const dist = Math.round(haversineKm(lat, lng, el.lat, el.lon) * 10) / 10;
          const need = type === "Old Age Home" ? 55 : type === "Orphanage / Child Home" ? 48 : type === "Clinic / Health Center" ? 40 : 62;
          facilities.push({
            id: `ov-${el.id}`,
            name,
            type,
            distanceKm: dist,
            estimatedNeedUnits: need,
            priority: dist <= 6 || type === "Old Age Home" ? "Critical" : dist <= 15 ? "High" : "Medium",
            lat: el.lat,
            lng: el.lon,
          });
        }
      }
    } catch {
      // Non-fatal; fallback to Geoapify Places below
    }

    // Fallback via Geoapify Places if Overpass returned few/no named facilities
    const geoKey = (
      process.env.GEOAPIFY_API_KEY ||
      process.env.NEXT_PUBLIC_GEOAPIFY_API_KEY ||
      process.env.MAPS_API_KEY ||
      ""
    ).trim();
    if (facilities.length < 3 && geoKey) {
      try {
        const gpRes = await fetch(
          `https://api.geoapify.com/v2/places?categories=service.social_facility,healthcare.clinic_or_praxis,office.charity&filter=circle:${lng},${lat},${radiusM}&limit=10&apiKey=${encodeURIComponent(
            geoKey
          )}`,
          { cache: "no-store" }
        );
        if (gpRes.ok) {
          const gpJson = await gpRes.json();
          for (const feat of gpJson?.features || []) {
            const p = feat.properties || {};
            if (!p.name || typeof p.lat !== "number" || typeof p.lon !== "number") continue;
            if (facilities.some((f) => f.name.toLowerCase() === p.name.toLowerCase())) continue;
            const n = String(p.name).toLowerCase();
            const type: NearbyFacility["type"] =
              n.includes("senior") || n.includes("old") || n.includes("nursing")
                ? "Old Age Home"
                : n.includes("orphan") || n.includes("child")
                ? "Orphanage / Child Home"
                : n.includes("clinic") || n.includes("health")
                ? "Clinic / Health Center"
                : "Shelter / Relief Camp";
            const dist = Math.round(haversineKm(lat, lng, p.lat, p.lon) * 10) / 10;
            facilities.push({
              id: `gp-${p.place_id || p.name}`,
              name: p.name,
              type,
              distanceKm: dist,
              estimatedNeedUnits: type === "Old Age Home" ? 54 : 46,
              priority: dist <= 8 ? "Critical" : "High",
              lat: p.lat,
              lng: p.lon,
            });
          }
        }
      } catch {
        // Ignore
      }
    }

    facilities.sort((a, b) => a.distanceKm - b.distanceKm);

    const coldRisk = tempC <= 5 ? 28 : tempC <= 14 ? 14 : 10;
    const stormRisk = precipMm > 0 ? 14 : windKmh > 25 ? 12 : 4;
    const surge7d = Math.min(65, coldRisk + Math.round(facilities.length * 1.4));
    const surge14d = Math.min(78, surge7d + stormRisk + 6);
    const surge20d = Math.min(92, surge14d + 8);

    const totalNeedUnits = Math.max(
      180,
      facilities.reduce((sum, f) => sum + f.estimatedNeedUnits, 0)
    );
    const reliefFundsTotal = 125000;
    const reliefFundsAllocated = Math.min(reliefFundsTotal - 18000, Math.round(totalNeedUnits * 14.5));
    const reliefFundsAvailable = reliefFundsTotal - reliefFundsAllocated;

    const topFacility = facilities[0];
    const suggestions = [
      {
        step: "STEP 01",
        priority: "CRITICAL",
        title: topFacility
          ? `Pre-stage 60 Blanket & Hygiene Bundles near ${topFacility.name} (${topFacility.distanceKm} km)`
          : `Pre-stage 60 Blanket & Hygiene Bundles in ${locationName}`,
        detail: `Current temp ${tempC}°C with ${humidity}% humidity indicates +${surge20d}% 20-day demand growth.`,
      },
      {
        step: "STEP 02",
        priority: "CRITICAL",
        title: `Allocate $${Math.round(totalNeedUnits * 12).toLocaleString()} from Unallocated Relief Funds`,
        detail: `Closes projected 20-day shortfall across ${Math.max(1, facilities.length)} identified regional facilities.`,
      },
      {
        step: "STEP 03",
        priority: "MEDIUM",
        title: `Assign Round-Trip Driver Buffer for ${locationName}`,
        detail: `Maintain online backup driver to prevent queuing while trucks execute return legs.`,
      },
      {
        step: "STEP 04",
        priority: "MEDIUM",
        title: `Rebalance Thermal, Water & Medical Kits (+${surge14d}%)`,
        detail: `Prioritize senior/nursing homes and child care facilities within ${radiusKm} km radius.`,
      },
    ];

    return NextResponse.json({
      location: { name: locationName, lat, lng, radiusKm },
      weather: { tempC, windKmh, humidity, precipMm },
      funds: {
        total: reliefFundsTotal,
        allocated: reliefFundsAllocated,
        available: reliefFundsAvailable,
        kitCapacity: Math.floor(reliefFundsAvailable / 14),
      },
      forecast: {
        surge7d,
        surge14d,
        surge20d,
        totalNeedUnits,
        categoryBreakdown: {
          Blankets: Math.round(totalNeedUnits * 0.34),
          Water: Math.round(totalNeedUnits * 0.24),
          Medical: Math.round(totalNeedUnits * 0.18),
          Food: Math.round(totalNeedUnits * 0.14),
          ShelterKits: Math.round(totalNeedUnits * 0.1),
        },
      },
      facilities: facilities.slice(0, 12),
      suggestions,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Location intelligence error." },
      { status: 500 }
    );
  }
}
