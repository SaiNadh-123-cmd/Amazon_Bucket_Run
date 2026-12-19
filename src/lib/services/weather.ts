import type { WeatherAdvisory } from "@/types/domain";

export function isWeatherLive(): boolean {
  return Boolean(process.env.TEMPERATURE_API_KEY?.trim());
}

function classifyRoadRisk(tempC: number, windKmh: number): WeatherAdvisory["roadRisk"] {
  if (tempC <= -6 || windKmh >= 42) return "Severe";
  if (tempC <= -2 || windKmh >= 28) return "High";
  if (tempC <= 2) return "Moderate";
  return "Low";
}

function buildAdvisoryText(roadRisk: WeatherAdvisory["roadRisk"]): string {
  if (roadRisk === "Severe" || roadRisk === "High") {
    return "Black-ice & low-visibility alert. Tire chains and AI rerouting recommended on mountain corridors.";
  }
  if (roadRisk === "Moderate") {
    return "Cold pavement conditions near freezing. Monitor bridge decks and dispatch buffers.";
  }
  return "Clear regional driving conditions across active corridors.";
}

export async function getWinterWeatherAdvisory(
  location = "Snoqualmie Pass, WA"
): Promise<WeatherAdvisory> {
  const apiKey = process.env.TEMPERATURE_API_KEY?.trim();

  if (apiKey) {
    // 1. Try WeatherAPI.com
    try {
      const encoded = encodeURIComponent(location);
      const res = await fetch(
        `https://api.weatherapi.com/v1/current.json?key=${apiKey}&q=${encoded}&aqi=no`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const json = await res.json();
        const tempC = Math.round(Number(json.current?.temp_c ?? -2) * 10) / 10;
        const feelsLikeC = Math.round(Number(json.current?.feelslike_c ?? tempC) * 10) / 10;
        const windKmh = Math.round(Number(json.current?.wind_kph ?? 10));
        const condition = String(json.current?.condition?.text ?? "Clear");
        const roadRisk = classifyRoadRisk(tempC, windKmh);
        const locName = json.location?.name
          ? `${json.location.name}${json.location.region ? `, ${json.location.region}` : ""}`
          : location;

        return {
          location: locName,
          temperatureC: tempC,
          feelsLikeC,
          condition,
          windKmh,
          roadRisk,
          advisory: buildAdvisoryText(roadRisk),
          isDemoMode: false,
          updatedAt: new Date().toISOString(),
        };
      }
    } catch {
      // Fall through to OpenWeatherMap check
    }

    // 2. Try OpenWeatherMap
    try {
      const encoded = encodeURIComponent(location);
      const res = await fetch(
        `https://api.openweathermap.org/data/2.5/weather?q=${encoded}&units=metric&appid=${apiKey}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const json = await res.json();
        const tempC = Math.round(Number(json.main?.temp ?? -2) * 10) / 10;
        const feelsLikeC = Math.round(Number(json.main?.feels_like ?? tempC - 3) * 10) / 10;
        const windKmh = Math.round(Number(json.wind?.speed ?? 4) * 3.6);
        const condition = String(json.weather?.[0]?.description ?? "Light snow");
        const roadRisk = classifyRoadRisk(tempC, windKmh);

        return {
          location: json.name ? `${json.name}` : location,
          temperatureC: tempC,
          feelsLikeC,
          condition: condition.charAt(0).toUpperCase() + condition.slice(1),
          windKmh,
          roadRisk,
          advisory: buildAdvisoryText(roadRisk),
          isDemoMode: false,
          updatedAt: new Date().toISOString(),
        };
      }
    } catch {
      // Fall through cleanly to Demo Mode fallback
    }
  }

  return {
    location,
    temperatureC: -3.4,
    feelsLikeC: -8.1,
    condition: "Moderate Snowfall • Blowing Drift",
    windKmh: 29,
    roadRisk: "High",
    advisory:
      "Black-ice density rising on I-90 East near Snoqualmie Pass. Activate tire chains on heavy trucks and trigger AI Winter Rerouting prior to dispatch.",
    isDemoMode: true,
    updatedAt: new Date().toISOString(),
  };
}
