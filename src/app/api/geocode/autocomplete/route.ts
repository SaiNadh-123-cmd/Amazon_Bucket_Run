import { NextResponse } from "next/server";

interface GeoResult {
  id: string;
  formatted: string;
  city: string;
  country: string;
  lat: number;
  lng: number;
  source: "geoapify" | "nominatim";
}

async function reverseGeocode(lat: number, lng: number): Promise<GeoResult | null> {
  const key = (
    process.env.GEOAPIFY_API_KEY ||
    process.env.NEXT_PUBLIC_GEOAPIFY_API_KEY ||
    process.env.MAPS_API_KEY ||
    ""
  ).trim();

  if (key) {
    try {
      const res = await fetch(
        `https://api.geoapify.com/v1/geocode/reverse?lat=${lat}&lon=${lng}&apiKey=${encodeURIComponent(key)}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const data = await res.json();
        const p = data?.features?.[0]?.properties;
        if (p?.formatted) {
          return {
            id: p.place_id || `${lat},${lng}`,
            formatted: p.formatted,
            city: p.city || "",
            country: p.country || "",
            lat,
            lng,
            source: "geoapify",
          };
        }
      }
    } catch {
      // Fall through to Nominatim
    }
  }

  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`,
      {
        cache: "no-store",
        headers: { "User-Agent": "AmazonReliefOperations/1.0" },
      }
    );
    if (res.ok) {
      const data = await res.json();
      if (data?.display_name) {
        return {
          id: String(data.place_id || `${lat},${lng}`),
          formatted: data.display_name,
          city: data.address?.city || data.address?.town || data.address?.village || "",
          country: data.address?.country || "",
          lat,
          lng,
          source: "nominatim",
        };
      }
    }
  } catch {
    // Ignore
  }

  return {
    id: `${lat.toFixed(4)},${lng.toFixed(4)}`,
    formatted: `Live GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
    city: "",
    country: "",
    lat,
    lng,
    source: "nominatim",
  };
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const latParam = searchParams.get("lat");
  const lngParam = searchParams.get("lng");

  if (latParam !== null && lngParam !== null) {
    const lat = Number(latParam);
    const lng = Number(lngParam);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return NextResponse.json({ error: "Invalid coordinates.", results: [] }, { status: 400 });
    }
    const rev = await reverseGeocode(lat, lng);
    return NextResponse.json({ result: rev, results: rev ? [rev] : [] });
  }

  const text = (searchParams.get("text") || "").trim();
  if (text.length < 2) {
    return NextResponse.json({ results: [] });
  }

  const key = (
    process.env.GEOAPIFY_API_KEY ||
    process.env.NEXT_PUBLIC_GEOAPIFY_API_KEY ||
    process.env.MAPS_API_KEY ||
    ""
  ).trim();

  // Primary: Geoapify Autocomplete
  if (key) {
    try {
      const url = `https://api.geoapify.com/v1/geocode/autocomplete?text=${encodeURIComponent(
        text
      )}&limit=6&apiKey=${encodeURIComponent(key)}`;

      const res = await fetch(url, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        const features = Array.isArray(data.features) ? data.features : [];
        const results: GeoResult[] = features
          .map(
            (f: {
              properties?: {
                formatted?: string;
                place_id?: string;
                city?: string;
                country?: string;
                lat?: number;
                lon?: number;
              };
            }) => {
              const p = f.properties || {};
              if (typeof p.lat !== "number" || typeof p.lon !== "number" || !p.formatted) {
                return null;
              }
              return {
                id: p.place_id || `${p.lat},${p.lon}`,
                formatted: p.formatted,
                city: p.city || "",
                country: p.country || "",
                lat: p.lat,
                lng: p.lon,
                source: "geoapify" as const,
              };
            }
          )
          .filter(Boolean) as GeoResult[];

        if (results.length > 0) {
          return NextResponse.json({ results });
        }
      }
    } catch {
      // Fall through to Nominatim
    }
  }

  // Fallback: OpenStreetMap Nominatim
  try {
    const nomUrl = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
      text
    )}&limit=5&addressdetails=1`;
    const res = await fetch(nomUrl, {
      cache: "no-store",
      headers: { "User-Agent": "AmazonReliefOperations/1.0" },
    });
    if (res.ok) {
      const rows = (await res.json()) as {
        place_id?: number;
        display_name?: string;
        lat?: string;
        lon?: string;
        address?: { city?: string; town?: string; village?: string; country?: string };
      }[];
      const results: GeoResult[] = (Array.isArray(rows) ? rows : [])
        .map((r) => {
          const lat = Number(r.lat);
          const lng = Number(r.lon);
          if (!Number.isFinite(lat) || !Number.isFinite(lng) || !r.display_name) return null;
          return {
            id: String(r.place_id || `${lat},${lng}`),
            formatted: r.display_name,
            city: r.address?.city || r.address?.town || r.address?.village || "",
            country: r.address?.country || "",
            lat,
            lng,
            source: "nominatim" as const,
          };
        })
        .filter(Boolean) as GeoResult[];

      return NextResponse.json({ results });
    }
  } catch {
    // Ignore
  }

  return NextResponse.json({ results: [], error: "No matching locations found." });
}
