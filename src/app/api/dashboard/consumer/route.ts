import { NextResponse } from "next/server";
import { getSessionFromCookies } from "@/lib/auth";
import {
  findCompanyById,
  getApiModeStatus,
  listInventory,
  listOrders,
} from "@/lib/data";
import { getEmbedMapUrl } from "@/lib/services/maps";
import { getWinterWeatherAdvisory } from "@/lib/services/weather";

export async function GET() {
  const session = await getSessionFromCookies();
  if (!session || session.role !== "consumer") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [company, inventory, allOrders, weather, apiStatus] = await Promise.all([
    findCompanyById(session.companyId),
    listInventory(session.companyId),
    listOrders(session.companyId),
    getWinterWeatherAdvisory("Snoqualmie Pass, WA"),
    getApiModeStatus(),
  ]);

  const myOrders = allOrders.filter((o) => o.consumer_id === session.id);
  const focusOrder =
    myOrders.find((o) => o.status === "In Transit" || o.status === "Dispatched") ??
    myOrders[0] ??
    null;

  return NextResponse.json({
    user: {
      ...session,
      companyName: company?.name ?? session.companyName,
    },
    inventory,
    orders: myOrders,
    weather,
    mapEmbedUrl: focusOrder
      ? getEmbedMapUrl(focusOrder.lat, focusOrder.lng, focusOrder.delivery_address)
      : null,
    apiStatus,
  });
}
