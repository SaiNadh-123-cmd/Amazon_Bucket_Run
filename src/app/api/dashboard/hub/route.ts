import { NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/auth";
import {
  findCompanyById,
  getApiModeStatus,
  listInventory,
  listReliefRequests,
  listTasks,
  listFleet,
  listWorkersWithAvailability,
  listScopedNotifications,
} from "@/lib/data";
import { getWinterWeatherAdvisory } from "@/lib/services/weather";
import { generatePredictiveInsights } from "@/lib/services/gemini";

export async function GET() {
  try {
    const session = await getSupabaseUser();
    if (!session) {
      return NextResponse.json(
        { error: "Not signed in (no active Supabase session)." },
        { status: 401 }
      );
    }
    if (session.role !== "volunteer_donor") {
      return NextResponse.json(
        { error: `Access denied: signed in as "${session.role}", expected "volunteer_donor".` },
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
      inventoryRes,
      requestsRes,
      tasksRes,
      fleetRes,
      workersRes,
      notificationsRes,
      weatherRes,
    ] = await Promise.allSettled([
      findCompanyById(session.companyId),
      listInventory(session.companyId),
      listReliefRequests(session.companyId),
      listTasks(session.companyId),
      listFleet(session.companyId),
      listWorkersWithAvailability(session.companyId),
      listScopedNotifications(session.companyId, "volunteer_donor", session.id),
      getWinterWeatherAdvisory("Snoqualmie Pass, WA"),
    ]);

    const company = safe(companyRes, "companies", null);
    const inventory = safe(inventoryRes, "inventory_items", []);
    const rawRequests = safe(requestsRes, "relief_requests", []);
    const tasks = safe(tasksRes, "tasks", []);
    const rawFleet = safe(fleetRes, "fleet_vehicles", []);
    const rawWorkers = safe(workersRes, "drivers/workers", []);
    const notifications = safe(notificationsRes, "notifications", []);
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

    const activeRequestsCount = rawRequests.filter((r) => r.status !== "delivered").length;
    const activeFleetCount = rawFleet.filter(
      (v) => v.status === "Available" || v.status === "En Route" || v.status === "Returning"
    ).length;
    const lowStockItems = inventory.filter((i) => i.status !== "In Stock");
    const openEscalationsCount =
      lowStockItems.length +
      notifications.filter((n) => !n.is_read && n.severity !== "info").length;

    let insights: Awaited<ReturnType<typeof generatePredictiveInsights>> = [];
    try {
      insights = await generatePredictiveInsights({
        companyName: company?.name ?? session.companyName,
        lowStockNames: lowStockItems.map((i) => i.name),
        pendingOrdersCount: rawRequests.filter((r) => r.status === "pending").length,
        maintenanceVehiclesCount: rawFleet.filter((v) => v.status === "Maintenance Required").length,
        weather,
      });
    } catch (e) {
      warnings.push(`insights: ${e instanceof Error ? e.message : "Generation failed"}`);
    }

    const apiStatus = await getApiModeStatus();

    return NextResponse.json({
      user: {
        ...session,
        companyName: company?.name ?? session.companyName,
        companyCode: company?.company_code ?? session.companyCode ?? "988573",
      },
      kpis: {
        activeRequests: activeRequestsCount,
        lowStockAlerts: lowStockItems.length,
        activeFleet: activeFleetCount,
        openEscalations: openEscalationsCount,
      },
      inventory,
      requests: rawRequests,
      tasks,
      fleet: rawFleet,
      workers: rawWorkers,
      notifications,
      weather,
      insights,
      apiStatus,
      warnings,
    });
  } catch (err) {
    console.error("/api/dashboard/hub error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Unexpected error loading Volunteer Operations Hub.",
      },
      { status: 500 }
    );
  }
}
