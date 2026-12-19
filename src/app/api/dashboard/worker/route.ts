import { NextResponse } from "next/server";
import { getSessionFromCookies } from "@/lib/auth";
import {
  findCompanyById,
  getApiModeStatus,
  listFleet,
  listInventory,
  listOrders,
  listTasks,
  listWorkersWithAvailability,
} from "@/lib/data";
import { getEmbedMapUrl } from "@/lib/services/maps";
import { getWinterWeatherAdvisory } from "@/lib/services/weather";

export async function GET() {
  const session = await getSessionFromCookies();
  if (!session || session.role !== "worker") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [company, orders, tasks, fleet, inventory, workers, weather, apiStatus] =
    await Promise.all([
      findCompanyById(session.companyId),
      listOrders(session.companyId),
      listTasks(session.companyId),
      listFleet(session.companyId),
      listInventory(session.companyId),
      listWorkersWithAvailability(session.companyId),
      getWinterWeatherAdvisory("Snoqualmie Pass, WA"),
      getApiModeStatus(),
    ]);

  const workerType = session.workerType || "driver";
  const myOrders = orders.filter((o) => o.assigned_worker_id === session.id);
  const myTasks = tasks.filter(
    (t) => t.assigned_worker_id === session.id || t.worker_type === workerType
  );
  const focusOrder =
    myOrders.find((o) => o.status !== "Delivered") ?? orders[0] ?? null;

  return NextResponse.json({
    user: {
      ...session,
      companyName: company?.name ?? session.companyName,
    },
    workerType,
    orders: workerType === "distributor" ? orders : myOrders.length > 0 ? myOrders : orders.slice(0, 2),
    allOrders: orders,
    tasks: myTasks,
    fleet,
    inventory,
    drivers: workers.filter((w) => w.worker_type === "driver"),
    weather,
    mapEmbedUrl: focusOrder
      ? getEmbedMapUrl(focusOrder.lat, focusOrder.lng, focusOrder.delivery_address)
      : null,
    apiStatus,
  });
}
