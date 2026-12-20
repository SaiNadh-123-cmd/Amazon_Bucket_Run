import { NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/auth";
import {
  findCompanyById,
  getApiModeStatus,
  listFleet,
  listInventory,
  listReliefRequests,
  listTasks,
  listWorkersWithAvailability,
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
    if (session.role !== "fleet_operator") {
      return NextResponse.json(
        { error: `Access denied: signed in as "${session.role}", expected "fleet_operator".` },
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

    const [
      companyRes,
      requestsRes,
      tasksRes,
      fleetRes,
      inventoryRes,
      workersRes,
      weatherRes,
    ] = await Promise.allSettled([
      findCompanyById(session.companyId),
      listReliefRequests(session.companyId),
      listTasks(session.companyId),
      listFleet(session.companyId),
      listInventory(session.companyId),
      listWorkersWithAvailability(session.companyId),
      getWinterWeatherAdvisory("Snoqualmie Pass, WA"),
    ]);

    const company = safe(companyRes, "companies", null);
    const rawRequests = safe(requestsRes, "relief_requests", []);
    const tasks = safe(tasksRes, "tasks", []);
    const rawFleet = safe(fleetRes, "fleet_vehicles", []);
    const inventory = safe(inventoryRes, "inventory_items", []);
    const rawWorkers = safe(workersRes, "drivers/workers", []);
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

    const workerType = session.workerType || "driver";
    const myRequests = rawRequests.filter((r) => r.assigned_driver_id === session.id);
    const activeRequests = myRequests.filter((r) => r.status !== "delivered");
    const myTasks = tasks.filter(
      (t) => t.assigned_worker_id === session.id || t.worker_type === workerType
    );
    const focusRequest = activeRequests[0] ?? null;

    const mapData = focusRequest
      ? await getGeoapifyRouteData({
          destLat: focusRequest.lat,
          destLng: focusRequest.lng,
          destLabel: focusRequest.delivery_address,
          driverName: focusRequest.assigned_driver_name || session.fullName,
        })
      : getStandbyHubMapData({ driverName: session.fullName });

    const apiStatus = await getApiModeStatus();

    return NextResponse.json({
      user: {
        ...session,
        companyName: company?.name ?? session.companyName,
      },
      workerType,
      isOnline: rawWorkers.find((w) => w.id === session.id)?.is_online ?? true,
      requests: workerType === "distributor" ? rawRequests : myRequests,
      allRequests: rawRequests,
      tasks: myTasks,
      fleet: rawFleet,
      inventory,
      drivers: rawWorkers.filter((w) => w.worker_type === "driver"),
      weather,
      mapData,
      apiStatus,
      warnings,
    });
  } catch (err) {
    console.error("/api/dashboard/fleet error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Unexpected error loading Fleet Operations Terminal.",
      },
      { status: 500 }
    );
  }
}
