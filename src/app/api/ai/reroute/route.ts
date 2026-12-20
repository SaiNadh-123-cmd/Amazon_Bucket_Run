import { NextResponse } from "next/server";
import { getSessionFromCookies } from "@/lib/auth";
import { generateReroutePlan } from "@/lib/services/gemini";
import { getGeoapifyRouteData } from "@/lib/services/maps";
import { getWinterWeatherAdvisory } from "@/lib/services/weather";

export async function POST(req: Request) {
  const session = await getSessionFromCookies();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const orderId = String(body.orderId || "active-route");
  const destination = String(body.destination || "410 Alpine Ridge Rd, North Bend, WA");
  const destLat = Number.isFinite(Number(body.destLat)) ? Number(body.destLat) : 47.4957;
  const destLng = Number.isFinite(Number(body.destLng)) ? Number(body.destLng) : -121.7868;

  const weather = await getWinterWeatherAdvisory("Snoqualmie Pass, WA");
  const [plan, altMapData] = await Promise.all([
    generateReroutePlan({
      orderId,
      destination,
      weather,
      companyName: session.companyName,
    }),
    getGeoapifyRouteData({
      destLat,
      destLng,
      destLabel: destination,
      viaWaypoint: { lat: 47.5295, lng: -121.925 }, // WA-18 alternate valley corridor
    }),
  ]);

  if (altMapData.routeLine.length >= 2) {
    plan.waypoints = altMapData.routeLine
      .filter((_, idx) => idx % Math.max(1, Math.floor(altMapData.routeLine.length / 24)) === 0)
      .map(([lat, lng], idx) => ({ label: `Alt-${idx + 1}`, lat, lng }));
    if (altMapData.durationMin) {
      plan.etaMinutesNew = altMapData.durationMin;
    }
  }

  return NextResponse.json({ plan, weather, altMapData });
}
