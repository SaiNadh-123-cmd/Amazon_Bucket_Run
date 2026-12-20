import { NextResponse } from "next/server";

function mapWmoCode(code: number): { condition: string; roadRisk: "Low" | "Moderate" | "High" | "Severe" } {
  if (code >= 71 && code <= 77) return { condition: "Snowfall", roadRisk: "High" };
  if (code >= 85 && code <= 86) return { condition: "Heavy Snow Showers", roadRisk: "Severe" };
  if (code >= 95) return { condition: "Thunderstorm", roadRisk: "Severe" };
  if (code >= 61 && code <= 67) return { condition: "Rain / Freezing Rain", roadRisk: "High" };
  if (code >= 51 && code <= 57) return { condition: "Drizzle / Mist", roadRisk: "Moderate" };
  if (code >= 45 && code <= 48) return { condition: "Fog / Low Visibility", roadRisk: "Moderate" };
  if (code >= 1 && code <= 3) return { condition: "Partly Cloudy", roadRisk: "Low" };
  return { condition: "Clear Sky", roadRisk: "Low" };
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const lat = Number(searchParams.get("lat") ?? 47.4167);
  const lng = Number(searchParams.get("lng") ?? -122.2448);
  const label = (searchParams.get("location") || "").trim();

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return NextResponse.json({ error: "Invalid lat/lng coordinates." }, { status: 400 });
  }

  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,weather_code&timezone=auto`;
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) {
      return NextResponse.json(
        { error: `Weather telemetry error (HTTP ${res.status}).` },
        { status: 502 }
      );
    }
    const json = await res.json();
    const cur = json?.current || {};
    const tempC = Math.round(Number(cur.temperature_2m ?? 0) * 10) / 10;
    const feelsLikeC = Math.round(Number(cur.apparent_temperature ?? tempC) * 10) / 10;
    const windKmh = Math.round(Number(cur.wind_speed_10m ?? 0));
    const humidity = Math.round(Number(cur.relative_humidity_2m ?? 0));
    const code = Number(cur.weather_code ?? 0);
    const mapped = mapWmoCode(code);

    const roadRisk: "Low" | "Moderate" | "High" | "Severe" =
      tempC <= -5 || windKmh >= 42
        ? "Severe"
        : tempC <= 0 || windKmh >= 28
        ? "High"
        : mapped.roadRisk;

    const advisory =
      roadRisk === "Severe" || roadRisk === "High"
        ? `Caution: ${mapped.condition} (${tempC}°C, wind ${windKmh} km/h). Tire chains and winter corridor buffers recommended.`
        : roadRisk === "Moderate"
        ? `Moderate conditions: ${mapped.condition} (${humidity}% humidity). Monitor road surface temps.`
        : `Clear corridor conditions: ${mapped.condition}, ${humidity}% humidity, wind ${windKmh} km/h.`;

    return NextResponse.json({
      weather: {
        location: label || `${lat.toFixed(3)}, ${lng.toFixed(3)}`,
        temperatureC: tempC,
        feelsLikeC,
        humidity,
        condition: mapped.condition,
        windKmh,
        roadRisk,
        advisory,
        isDemoMode: false,
        updatedAt: new Date().toISOString(),
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to reach Open-Meteo weather telemetry service." },
      { status: 502 }
    );
  }
}
