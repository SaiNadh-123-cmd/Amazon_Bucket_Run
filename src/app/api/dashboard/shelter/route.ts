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
  const session = await getSupabaseUser();
  if (!session || session.role !== "shelter_recipient") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [company, inventory, allRequests, weather] = await Promise.all([
    findCompanyById(session.companyId),
    listInventory(session.companyId),
    listReliefRequests(session.companyId),
    getWinterWeatherAdvisory("Snoqualmie Pass, WA"),
  ]);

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
  });
}
