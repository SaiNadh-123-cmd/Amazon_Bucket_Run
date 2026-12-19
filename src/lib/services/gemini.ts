import type {
  PredictiveInsight,
  ReroutePlan,
  WeatherAdvisory,
} from "@/types/domain";

export function isGeminiLive(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

async function callGeminiText(prompt: string): Promise<string | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.4,
            maxOutputTokens: 420,
          },
        }),
      }
    );

    if (!res.ok) return null;
    const json = await res.json();
    const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
    return typeof text === "string" && text.trim().length > 0 ? text.trim() : null;
  } catch {
    return null;
  }
}

export async function generateChatReply(params: {
  message: string;
  role: string;
  workerType?: string | null;
  companyName: string;
  contextSummary: string;
}): Promise<{ reply: string; isDemoMode: boolean }> {
  const systemPrompt = [
    `You are the Amazon Goods Services AI Logistics Assistant.`,
    `Logged-in user role: ${params.role}${params.workerType ? ` (${params.workerType})` : ""}.`,
    `Company: ${params.companyName}.`,
    `Live dashboard snapshot: ${params.contextSummary}`,
    `Respond concisely, accurately, and practically in 2-5 short sentences. Focus on winter logistics, routing, stock, tasks, or safety.`,
    `User question: ${params.message}`,
  ].join("\n");

  const live = await callGeminiText(systemPrompt);
  if (live) {
    return { reply: live, isDemoMode: false };
  }

  // Context-aware Demo Mode response
  const q = params.message.toLowerCase();
  if (q.includes("weather") || q.includes("ice") || q.includes("snow") || q.includes("temp")) {
    return {
      reply: `Current Demo Mode winter feed for ${params.companyName} shows -3.4°C with high black-ice risk on I-90 East. Drivers should use Exit 34 bypass and confirm tire chain readiness before departure.`,
      isDemoMode: true,
    };
  }
  if (q.includes("stock") || q.includes("inventory") || q.includes("low")) {
    return {
      reply: `Live snapshot for ${params.companyName}: ${params.contextSummary} Prioritize replenishing Emergency Shelter Heating Kits and Portable Solar Lantern Crates before overnight temperature drops.`,
      isDemoMode: true,
    };
  }
  if (q.includes("route") || q.includes("reroute") || q.includes("eta")) {
    return {
      reply: `I recommend rerouting active mountain deliveries via the Highway 2 / Exit 34 valley corridor. That trims black-ice exposure by ~41% while adding only ~6 minutes to the ETA.`,
      isDemoMode: true,
    };
  }
  if (q.includes("book") || q.includes("assign") || q.includes("worker")) {
    return {
      reply: `Zero Double-Booking is enforced across ${params.companyName}: each worker can hold only one active delivery or In Progress task at a time. Check the availability badges in the Dispatch panel before assigning.`,
      isDemoMode: true,
    };
  }

  return {
    reply: `I'm tracking ${params.companyName} (${params.role}${params.workerType ? ` / ${params.workerType}` : ""}). Snapshot: ${params.contextSummary} Ask me about low stock, active routes, weather advisories, or task assignments. (Add GEMINI_API_KEY in .env for live Gemini responses.)`,
    isDemoMode: true,
  };
}

export async function generateReroutePlan(params: {
  orderId: string;
  destination: string;
  weather: WeatherAdvisory;
  companyName: string;
}): Promise<ReroutePlan> {
  const prompt = [
    `Generate a concise winter delivery reroute recommendation as plain text (max 2 sentences).`,
    `Company: ${params.companyName}, Order: ${params.orderId}, Destination: ${params.destination}.`,
    `Weather: ${params.weather.temperatureC}°C, ${params.weather.condition}, risk ${params.weather.roadRisk}.`,
  ].join(" ");

  const liveRationale = await callGeminiText(prompt);

  return {
    orderId: params.orderId,
    currentRoute: "I-90 East Main Pass (elev. 3,022 ft • high black-ice exposure)",
    recommendedRoute: "WA-18 Valley Bypass → Exit 34 Lower Ridge",
    etaMinutesOriginal: 28,
    etaMinutesNew: 34,
    riskReductionPct: 42,
    rationale:
      liveRationale ||
      `Diverting around the elevated I-90 East ice zone via WA-18 adds 6 minutes but cuts slip/closure probability by 42% at ${params.weather.temperatureC}°C.`,
    waypoints: [
      { label: "AGS Depot Hub", lat: 47.6101, lng: -122.2015 },
      { label: "WA-18 Bypass Checkpoint", lat: 47.5295, lng: -121.925 },
      { label: "Exit 34 Lower Ridge", lat: 47.498, lng: -121.815 },
      { label: params.destination, lat: 47.4957, lng: -121.7868 },
    ],
    isDemoMode: !liveRationale,
  };
}

export async function generatePredictiveInsights(params: {
  companyName: string;
  lowStockNames: string[];
  pendingOrdersCount: number;
  maintenanceVehiclesCount: number;
  weather: WeatherAdvisory;
}): Promise<PredictiveInsight[]> {
  const prompt = [
    `As a winter logistics AI for ${params.companyName}, write 1 crisp operational recommendation (max 2 sentences).`,
    `Low stock: ${params.lowStockNames.join(", ") || "none"}.`,
    `Pending orders: ${params.pendingOrdersCount}. Vehicles in maintenance: ${params.maintenanceVehiclesCount}.`,
    `Weather: ${params.weather.temperatureC}°C (${params.weather.roadRisk} risk).`,
  ].join(" ");

  const liveSummary = await callGeminiText(prompt);

  return [
    {
      id: "ins-demand",
      title: "Overnight Blanket & Heating Surge Forecast",
      detail:
        liveSummary ||
        `With temps near ${params.weather.temperatureC}°C (${params.weather.roadRisk} road risk), thermal bundle demand is projected to spike overnight across alpine zones.`,
      severity: params.weather.roadRisk === "Severe" || params.weather.roadRisk === "High" ? "critical" : "warning",
      metric: "+38% Demand",
      action: "Pre-stage thermal crates in Lane 4",
      isDemoMode: !liveSummary,
    },
    {
      id: "ins-stock",
      title: "Replenishment Priority Alert",
      detail:
        params.lowStockNames.length > 0
          ? `${params.lowStockNames.join(", ")} are below safety thresholds with ${params.pendingOrdersCount} pending order(s) awaiting dispatch.`
          : "All tracked SKUs are currently above minimum safety thresholds.",
      severity: params.lowStockNames.length > 0 ? "warning" : "info",
      metric: `${params.lowStockNames.length} SKU${params.lowStockNames.length === 1 ? "" : "s"} Flagged`,
      action: "Raise stock thresholds or trigger restock",
      isDemoMode: !isGeminiLive(),
    },
    {
      id: "ins-fleet",
      title: "Fleet Readiness & Double-Booking Guard",
      detail:
        params.maintenanceVehiclesCount > 0
          ? `${params.maintenanceVehiclesCount} vehicle(s) currently in maintenance. Zero Double-Booking ensures active drivers stay focused on one route at a time.`
          : "Full fleet is operational with zero scheduling conflicts.",
      severity: params.maintenanceVehiclesCount > 0 ? "warning" : "info",
      metric: `${params.maintenanceVehiclesCount} In Service`,
      action: "Monitor Maintainer repair queue",
      isDemoMode: !isGeminiLive(),
    },
  ];
}
