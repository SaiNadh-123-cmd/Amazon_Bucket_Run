import type {
  PredictiveInsight,
  ProblemIntent,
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
    `You are the Amazon Relief Operations (ARO) AI Logistics Assistant.`,
    `Logged-in user role: ${params.role}${params.workerType ? ` (${params.workerType})` : ""}.`,
    `Organization / Hub: ${params.companyName}.`,
    `Live dashboard snapshot: ${params.contextSummary}`,
    `Respond concisely, accurately, and practically in 2-5 short sentences. Focus on winter relief logistics, blanket bundle intake, shelter distribution, routing, or fleet safety.`,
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

export interface AnalyzedProblem {
  intent: ProblemIntent;
  title: string;
  summary: string;
  severity: "info" | "warning" | "critical";
  reply: string;
  isDemoMode: boolean;
}

export async function analyzeProblemReport(params: {
  message: string;
  history: { sender: "user" | "assistant"; text: string }[];
  role: string;
  workerType?: string | null;
  companyName: string;
  contextSummary: string;
}): Promise<AnalyzedProblem> {
  const historyText = params.history
    .slice(-6)
    .map((m) => `${m.sender.toUpperCase()}: ${m.text}`)
    .join("\n");

  const prompt = [
    `You are the Amazon Relief Operations (ARO) Incident Triage AI.`,
    `User role: ${params.role}${params.workerType ? ` (${params.workerType})` : ""}, Hub: ${params.companyName}.`,
    `Context: ${params.contextSummary}`,
    `Recent conversation:\n${historyText}`,
    `New user message: ${params.message}`,
    `Classify into one intent: "route_blocked" (road closure, snowstorm, ice, traffic blockage, weather reroute needed), "vehicle_repair" (truck breakdown, chains, heater failure, engine/tire/equipment repair), "general_escalation" (delayed pickup, damaged crate, missing item, consumer complaint, general incident), or "inquiry" (just asking a question without reporting an incident).`,
    `Respond ONLY with valid JSON (no markdown fences): {"intent":"...","severity":"info|warning|critical","title":"short title","summary":"1 sentence incident summary","reply":"helpful 2-sentence operations response"}`,
  ].join("\n");

  const raw = await callGeminiText(prompt);
  if (raw) {
    try {
      const cleaned = raw.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
      const parsed = JSON.parse(cleaned) as Partial<AnalyzedProblem>;
      if (
        parsed.intent &&
        ["route_blocked", "vehicle_repair", "general_escalation", "inquiry"].includes(
          parsed.intent
        )
      ) {
        return {
          intent: parsed.intent as ProblemIntent,
          title: parsed.title?.trim() || "Operations Incident Logged",
          summary: parsed.summary?.trim() || params.message,
          severity:
            parsed.severity === "critical" || parsed.severity === "warning"
              ? parsed.severity
              : "info",
          reply: parsed.reply?.trim() || "Incident triaged and logged.",
          isDemoMode: false,
        };
      }
    } catch {
      // Fall through to deterministic classifier
    }
  }

  const q = params.message.toLowerCase();
  if (
    q.includes("block") ||
    q.includes("road") ||
    q.includes("snow") ||
    q.includes("ice") ||
    q.includes("weather") ||
    q.includes("hazard") ||
    q.includes("closure") ||
    q.includes("reroute")
  ) {
    return {
      intent: "route_blocked",
      title: "Route Hazard & Alternate Reroute Triggered",
      summary: params.message,
      severity: "warning",
      reply:
        "I detected a road/weather hazard and requested an alternate Geoapify route. Affected parties in your company have been alerted.",
      isDemoMode: true,
    };
  }

  if (
    q.includes("truck") ||
    q.includes("vehicle") ||
    q.includes("repair") ||
    q.includes("break") ||
    q.includes("engine") ||
    q.includes("tire") ||
    q.includes("chain") ||
    q.includes("heater") ||
    q.includes("maintenance")
  ) {
    return {
      intent: "vehicle_repair",
      title: "Equipment / Vehicle Maintenance Escalation",
      summary: params.message,
      severity: "critical",
      reply:
        "I flagged the vehicle for maintenance, created a repair ticket for your Maintainer queue, and notified the Supplier panel.",
      isDemoMode: true,
    };
  }

  if (
    q.includes("delay") ||
    q.includes("late") ||
    q.includes("missing") ||
    q.includes("damage") ||
    q.includes("issue") ||
    q.includes("problem") ||
    q.includes("help") ||
    q.includes("report")
  ) {
    return {
      intent: "general_escalation",
      title: "Operations Incident Escalation",
      summary: params.message,
      severity: "warning",
      reply:
        "Your incident has been logged and escalated to your company's notification center for immediate follow-up.",
      isDemoMode: true,
    };
  }

  return {
    intent: "inquiry",
    title: "Operations Assistant",
    summary: params.message,
    severity: "info",
    reply: `I'm monitoring ${params.companyName} (${params.contextSummary}). Describe any blocked road, vehicle issue, or delivery problem and I will automatically dispatch the right workflow.`,
    isDemoMode: true,
  };
}
