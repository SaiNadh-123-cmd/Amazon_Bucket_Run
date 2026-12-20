import { NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/auth";
import { getGeoapifyRouteData } from "@/lib/services/maps";

export async function POST(req: Request) {
  const session = await getSupabaseUser();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const lat = Number(body.consumerLat);
    const lng = Number(body.consumerLng);
    const label = String(body.consumerLabel || "Your Current Location").trim();

    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return NextResponse.json(
        { error: "Valid latitude and longitude coordinates are required." },
        { status: 400 }
      );
    }

    const mapData = await getGeoapifyRouteData({
      destLat: lat,
      destLng: lng,
      destLabel: label,
      driverName: body.driverName ? String(body.driverName) : undefined,
    });

    return NextResponse.json({ mapData });
  } catch {
    return NextResponse.json(
      { error: "Unable to compute nearest Amazon hub route." },
      { status: 500 }
    );
  }
}
