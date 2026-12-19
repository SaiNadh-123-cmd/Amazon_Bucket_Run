import { NextResponse } from "next/server";
import { getSessionFromCookies } from "@/lib/auth";
import { generateReroutePlan } from "@/lib/services/gemini";
import { getWinterWeatherAdvisory } from "@/lib/services/weather";

export async function POST(req: Request) {
  const session = await getSessionFromCookies();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const orderId = String(body.orderId || "active-route");
  const destination = String(body.destination || "410 Alpine Ridge Rd, North Bend, WA");
  const weather = await getWinterWeatherAdvisory("Snoqualmie Pass, WA");

  const plan = await generateReroutePlan({
    orderId,
    destination,
    weather,
    companyName: session.companyName,
  });

  return NextResponse.json({ plan, weather });
}
