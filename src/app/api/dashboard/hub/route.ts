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
  const session = await getSupabaseUser();
  if (!session || session.role !== "volunteer_donor") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [company, inventory, rawRequests, tasks, rawFleet, rawWorkers, notifications, weather] =
    await Promise.all([
      findCompanyById(session.companyId),
      listInventory(session.companyId),
      listReliefRequests(session.companyId),
      listTasks(session.companyId),
      listFleet(session.companyId),
      listWorkersWithAvailability(session.companyId),
      listScopedNotifications(session.companyId, "volunteer_donor", session.id),
      getWinterWeatherAdvisory("Snoqualmie Pass, WA"),
    ]);

  const activeRequestsCount = rawRequests.filter((r) => r.status !== "delivered").length;
  const activeFleetCount = rawFleet.filter(
    (v) => v.status === "Available" || v.status === "En Route" || v.status === "Returning"
  ).length;
  const lowStockItems = inventory.filter((i) => i.status !== "In Stock");
  const openEscalationsCount =
    lowStockItems.length +
    notifications.filter((n) => !n.is_read && n.severity !== "info").length;

  const insights = await generatePredictiveInsights({
    companyName: company?.name ?? session.companyName,
    lowStockNames: lowStockItems.map((i) => i.name),
    pendingOrdersCount: rawRequests.filter((r) => r.status === "pending").length,
    maintenanceVehiclesCount: rawFleet.filter((v) => v.status === "Maintenance Required").length,
    weather,
  });

  const apiStatus = await getApiModeStatus();

  return NextResponse.json({
    user: {
      ...session,
      companyName: company?.name ?? session.companyName,
      companyCode: company?.company_code,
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
  });
}
