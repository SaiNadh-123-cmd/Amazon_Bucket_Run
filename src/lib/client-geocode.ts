export interface GeocodeResult {
  id: string;
  formatted: string;
  lat: number;
  lng: number;
  source: "geoapify" | "nominatim";
}

function getGeoapifyKey(): string {
  return (
    process.env.NEXT_PUBLIC_GEOAPIFY_KEY ||
    process.env.NEXT_PUBLIC_GEOAPIFY_API_KEY ||
    process.env.NEXT_PUBLIC_MAPS_API_KEY ||
    ""
  ).trim();
}

export async function autocompleteLocationClient(text: string): Promise<GeocodeResult[]> {
  const q = text.trim();
  if (q.length < 2) return [];

  const key = getGeoapifyKey();
  if (key) {
    try {
      const res = await fetch(
        `https://api.geoapify.com/v1/geocode/autocomplete?text=${encodeURIComponent(q)}&limit=5&apiKey=${encodeURIComponent(key)}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const json = (await res.json()) as {
          features?: {
            properties?: {
              place_id?: string;
              formatted?: string;
              lat?: number;
              lon?: number;
            };
          }[];
        };
        const results = (json.features || [])
          .filter((f) => f.properties?.formatted && typeof f.properties?.lat === "number" && typeof f.properties?.lon === "number")
          .map((f, idx) => ({
            id: f.properties?.place_id || `geo-${idx}`,
            formatted: String(f.properties?.formatted),
            lat: Number(f.properties?.lat),
            lng: Number(f.properties?.lon),
            source: "geoapify" as const,
          }));
        if (results.length > 0) return results;
      }
    } catch {
      // Fallback to Nominatim
    }
  }

  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(q)}`,
      { cache: "no-store" }
    );
    if (res.ok) {
      const json = (await res.json()) as {
        place_id?: number;
        display_name?: string;
        lat?: string;
        lon?: string;
      }[];
      return json
        .map((item, idx) => ({
          id: String(item.place_id || `nom-${idx}`),
          formatted: String(item.display_name || q),
          lat: Number(item.lat),
          lng: Number(item.lon),
          source: "nominatim" as const,
        }))
        .filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lng));
    }
  } catch {
    // Ignore transient network errors
  }

  return [];
}

export async function reverseGeocodeClient(lat: number, lng: number): Promise<string> {
  const key = getGeoapifyKey();
  if (key) {
    try {
      const res = await fetch(
        `https://api.geoapify.com/v1/geocode/reverse?lat=${lat}&lon=${lng}&apiKey=${encodeURIComponent(key)}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const json = (await res.json()) as {
          features?: { properties?: { formatted?: string } }[];
        };
        const formatted = json.features?.[0]?.properties?.formatted;
        if (formatted) return formatted;
      }
    } catch {
      // Fallback to Nominatim
    }
  }

  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`,
      { cache: "no-store" }
    );
    if (res.ok) {
      const json = (await res.json()) as { display_name?: string };
      if (json.display_name) return json.display_name;
    }
  } catch {
    // Ignore
  }

  return `GPS (${lat.toFixed(3)}, ${lng.toFixed(3)})`;
}
