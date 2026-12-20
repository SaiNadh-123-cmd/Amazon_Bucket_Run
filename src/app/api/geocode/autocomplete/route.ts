import { NextResponse } from "next/server";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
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

  if (!key) {
    return NextResponse.json(
      { error: "Missing Geoapify API key in server .env (GEOAPIFY_API_KEY or MAPS_API_KEY).", results: [] },
      { status: 400 }
    );
  }

  try {
    const url = `https://api.geoapify.com/v1/geocode/autocomplete?text=${encodeURIComponent(
      text
    )}&limit=5&apiKey=${encodeURIComponent(key)}`;

    const res = await fetch(url, { cache: "no-store" });
    if (res.status === 401 || res.status === 403) {
      return NextResponse.json(
        { error: `Geoapify API key rejected (HTTP ${res.status}). Check your key in .env.`, results: [] },
        { status: res.status }
      );
    }
    if (!res.ok) {
      return NextResponse.json(
        { error: `Location lookup failed (HTTP ${res.status}).`, results: [] },
        { status: 502 }
      );
    }

    const data = await res.json();
    const features = Array.isArray(data.features) ? data.features : [];
    const results = features
      .map((f: { properties?: { formatted?: string; place_id?: string; city?: string; country?: string; lat?: number; lon?: number } }) => {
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
        };
      })
      .filter(Boolean);

    return NextResponse.json({ results });
  } catch {
    return NextResponse.json(
      { error: "Network error contacting Geoapify autocomplete service.", results: [] },
      { status: 502 }
    );
  }
}
