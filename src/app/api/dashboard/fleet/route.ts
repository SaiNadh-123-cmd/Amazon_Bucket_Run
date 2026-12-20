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
  const session = await getSupabaseUser();
  if (!session || session.role !== "fleet_operator") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [company, rawRequests, tasks, rawFleet, inventory, rawWorkers, weather] =
    await Promise.all([
      findCompanyById(session.companyId),
      listReliefRequests(session.companyId),
      listTasks(session.companyId),
      listFleet(session.companyId),
      listInventory(session.companyId),
      listWorkersWithAvailability(session.companyId),
      getWinterWeatherAdvisory("Snoqualmie Pass, WA"),
    ]);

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
    isOnline: rawWorkers.find((w) => w.id === session.id)?.is_online ?? false,
    requests: workerType === "distributor" ? rawRequests : myRequests,
    allRequests: rawRequests,
    tasks: myTasks,
    fleet: rawFleet,
    inventory,
    drivers: rawWorkers.filter((w) => w.worker_type === "driver"),
    weather,
    mapData,
    apiStatus,
  });
}
