import type { WeatherAdvisory } from "@/types/domain";

export interface LiveWeatherDetails extends WeatherAdvisory {
  lat: number;
  lng: number;
  humidityPct: number;
  precipMm: number;
  source: "open-meteo" | "fallback";
}

function wmoCodeToCondition(code: number): string {
  if (code === 0) return "Clear Sky";
  if (code === 1 || code === 2) return "Partly Cloudy";
  if (code === 3) return "Overcast";
  if (code === 45 || code === 48) return "Fog / Freezing Fog";
  if (code >= 51 && code <= 57) return "Drizzle / Freezing Drizzle";
  if (code >= 61 && code <= 67) return "Rain / Freezing Rain";
  if (code >= 71 && code <= 77) return "Snowfall";
  if (code >= 80 && code <= 82) return "Rain Showers";
  if (code >= 85 && code <= 86) return "Snow Showers";
  if (code >= 95) return "Thunderstorm";
  return "Clear";
}

function classifyRoadRisk(tempC: number, windKmh: number, weatherCode: number): WeatherAdvisory["roadRisk"] {
  if (tempC <= -6 || windKmh >= 42 || weatherCode >= 85) return "Severe";
  if (tempC <= -2 || windKmh >= 28 || (weatherCode >= 71 && weatherCode <= 77)) return "High";
  if (tempC <= 2 || weatherCode >= 61) return "Moderate";
  return "Low";
}

function buildAdvisory(risk: WeatherAdvisory["roadRisk"], location: string): string {
  if (risk === "Severe") {
    return `Severe cold/wind alert near ${location}. Deploy tire chains, prioritize heated blankets, and trigger AI rerouting.`;
  }
  if (risk === "High") {
    return `High road risk near ${location}. Monitor bridge decks for black ice and buffer convoy ETAs.`;
  }
  if (risk === "Moderate") {
    return `Cool/wet pavement near ${location}. Watch overnight freeze windows for shelter deliveries.`;
  }
  return `Clear regional driving conditions near ${location}. Standard relief dispatch active.`;
}

export async function fetchLiveWeatherOpenMeteo(
  lat: number,
  lng: number,
  locationLabel: string
): Promise<LiveWeatherDetails> {
  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}` +
      `&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,precipitation,weather_code&timezone=auto`;
    const res = await fetch(url, { cache: "no-store" });
    if (res.ok) {
      const json = (await res.json()) as {
        current?: {
          temperature_2m?: number;
          apparent_temperature?: number;
          relative_humidity_2m?: number;
          wind_speed_10m?: number;
          precipitation?: number;
          weather_code?: number;
        };
      };
      const cur = json.current || {};
      const tempC = Math.round(Number(cur.temperature_2m ?? 0) * 10) / 10;
      const feelsLikeC = Math.round(Number(cur.apparent_temperature ?? tempC) * 10) / 10;
      const windKmh = Math.round(Number(cur.wind_speed_10m ?? 8));
      const humidityPct = Math.round(Number(cur.relative_humidity_2m ?? 60));
      const precipMm = Math.round(Number(cur.precipitation ?? 0) * 10) / 10;
      const weatherCode = Number(cur.weather_code ?? 0);
      const condition = wmoCodeToCondition(weatherCode);
      const roadRisk = classifyRoadRisk(tempC, windKmh, weatherCode);

      return {
        lat,
        lng,
        location: locationLabel,
        temperatureC: tempC,
        feelsLikeC,
        humidityPct,
        precipMm,
        condition,
        windKmh,
        roadRisk,
        advisory: buildAdvisory(roadRisk, locationLabel),
        isDemoMode: false,
        source: "open-meteo",
        updatedAt: new Date().toISOString(),
      };
    }
  } catch {
    // Graceful fallback below
  }

  return {
    lat,
    lng,
    location: locationLabel,
    temperatureC: 14.2,
    feelsLikeC: 12.8,
    humidityPct: 58,
    precipMm: 0,
    condition: "Clear (Offline Estimate)",
    windKmh: 11,
    roadRisk: "Low",
    advisory: buildAdvisory("Low", locationLabel),
    isDemoMode: true,
    source: "fallback",
    updatedAt: new Date().toISOString(),
  };
}
