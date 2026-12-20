import { NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/auth";
import {
  findCompanyById,
  getApiModeStatus,
  listInventory,
  listReliefRequests,
} from "@/lib/data";
import { getGeoapifyRouteData, getStandbyHubMapData } from "@/lib/services/maps";
import { getWinterWeatherAdvisory } from "@/lib/services/weather";

export async function GET() {
  try {
    const session = await getSupabaseUser();
    if (!session) {
      return NextResponse.json(
        { error: "Not signed in (no active Supabase session)." },
        { status: 401 }
      );
    }
    if (session.role !== "shelter_recipient") {
      return NextResponse.json(
        { error: `Access denied: signed in as "${session.role}", expected "shelter_recipient".` },
        { status: 403 }
      );
    }

    const warnings: string[] = [];
    const safe = <T,>(
      result: PromiseSettledResult<T>,
      label: string,
      fallback: T
    ): T => {
      if (result.status === "fulfilled") return result.value;
      const reason =
        result.reason instanceof Error
          ? result.reason.message
          : typeof result.reason === "object" && result.reason !== null && "message" in result.reason
          ? `${"code" in result.reason && result.reason.code ? `${String(result.reason.code)}: ` : ""}${String(result.reason.message)}`
          : String(result.reason || "Query failed");
      warnings.push(`${label}: ${reason}`);
      return fallback;
    };

    const [companyRes, inventoryRes, requestsRes, weatherRes] = await Promise.allSettled([
      findCompanyById(session.companyId),
      listInventory(session.companyId),
      listReliefRequests(session.companyId),
      getWinterWeatherAdvisory("Snoqualmie Pass, WA"),
    ]);

    const company = safe(companyRes, "companies", null);
    const inventory = safe(inventoryRes, "inventory_items", []);
    const allRequests = safe(requestsRes, "relief_requests", []);
    const weather = safe(weatherRes, "weather", {
      location: "Snoqualmie Pass, WA",
      temperatureC: 0,
      feelsLikeC: 0,
      condition: "Unavailable",
      windKmh: 0,
      roadRisk: "Low" as const,
      advisory: "Weather advisory unavailable.",
      isDemoMode: true,
      updatedAt: new Date().toISOString(),
    });

    const myRequests = allRequests.filter((o) => o.consumer_id === session.id);
    const activeRequests = myRequests.filter((o) => o.status !== "delivered");
    const focusRequest =
      activeRequests.find((o) => o.status === "in_transit" || o.status === "accepted") ??
      activeRequests[0] ??
      null;

    const mapData = focusRequest
      ? await getGeoapifyRouteData({
          destLat: focusRequest.lat,
          destLng: focusRequest.lng,
          destLabel: focusRequest.delivery_address,
          driverName: focusRequest.assigned_driver_name,
        })
      : getStandbyHubMapData();

    const apiStatus = await getApiModeStatus();

    return NextResponse.json({
      user: {
        ...session,
        companyName: company?.name ?? session.companyName,
      },
      inventory,
      requests: myRequests,
      weather,
      mapData,
      apiStatus,
      warnings,
    });
  } catch (err) {
    console.error("/api/dashboard/shelter error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Unexpected error loading Relief Shelter Console.",
      },
      { status: 500 }
    );
  }
}
