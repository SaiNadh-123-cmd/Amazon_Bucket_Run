import { NextResponse } from "next/server";
import { getSessionFromCookies } from "@/lib/auth";
import {
  findCompanyById,
  getApiModeStatus,
  listFleet,
  listInventory,
  listOrders,
  listScopedNotifications,
  listTasks,
  listWorkersWithAvailability,
} from "@/lib/data";
import { generatePredictiveInsights } from "@/lib/services/gemini";
import { getWinterWeatherAdvisory } from "@/lib/services/weather";

export async function GET() {
  const session = await getSessionFromCookies();
  if (!session || session.role !== "supplier") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [company, inventory, orders, tasks, fleet, workers, notifications, weather, apiStatus] =
    await Promise.all([
      findCompanyById(session.companyId),
      listInventory(session.companyId),
      listOrders(session.companyId),
      listTasks(session.companyId),
      listFleet(session.companyId),
      listWorkersWithAvailability(session.companyId),
      listScopedNotifications(session.companyId, "supplier", session.id),
      getWinterWeatherAdvisory("Snoqualmie Pass, WA"),
      getApiModeStatus(),
    ]);

  const lowStockItems = inventory.filter((i) => i.status !== "In Stock");
  const activeOrdersCount = orders.filter((o) => o.status !== "Delivered").length;
  const activeFleetCount = fleet.filter((v) => v.status === "Active").length;
  const openEscalationsCount =
    lowStockItems.length +
    notifications.filter((n) => !n.is_read && n.severity !== "info").length;

  const insights = await generatePredictiveInsights({
    companyName: company?.name ?? session.companyName,
    lowStockNames: lowStockItems.map((i) => i.name),
    pendingOrdersCount: orders.filter((o) => o.status === "Pending").length,
    maintenanceVehiclesCount: fleet.filter((v) => v.status === "In Maintenance").length,
    weather,
  });

  return NextResponse.json({
    user: {
      ...session,
      companyName: company?.name ?? session.companyName,
      companyCode: company?.company_code,
    },
    kpis: {
      activeOrders: activeOrdersCount,
      lowStockAlerts: lowStockItems.length,
      activeFleet: activeFleetCount,
      openEscalations: openEscalationsCount,
    },
    inventory,
    orders,
    tasks,
    fleet,
    workers,
    weather,
    insights,
    apiStatus,
  });
}
