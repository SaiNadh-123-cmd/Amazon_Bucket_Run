import { NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/auth";
import {
  createNotification,
  listDrivers,
  listReliefRequests,
  updateDriverStatus,
  updateReliefRequest,
} from "@/lib/data";
import { haversineKm } from "@/lib/services/maps";

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSupabaseUser();
  if (!session || session.role !== "fleet_operator") {
    return NextResponse.json({ error: "Only drivers can start deliveries." }, { status: 403 });
  }

  try {
    const { id } = await context.params;
    const [requests, drivers] = await Promise.all([
      listReliefRequests(session.companyId),
      listDrivers(session.companyId),
    ]);
    const request = requests.find((r) => r.id === id);
    if (!request) {
      return NextResponse.json({ error: "Relief request not found." }, { status: 404 });
    }

    const driver = drivers.find(
      (d) => d.user_id === session.id || d.id === session.id || d.id === request.assigned_driver_id
    );
    const avgSpeed = driver?.avg_speed_kmh || 30;
    const distKm =
      request.distance_km || haversineKm(47.4167, -122.2448, request.lat, request.lng);
    const durationSec =
      request.estimated_duration_sec || Math.max(60, Math.round((distKm / avgSpeed) * 3600));
    const startedAt = new Date().toISOString();

    await updateReliefRequest({
      id: request.id,
      companyId: session.companyId,
      status: "in_transit",
      distanceKm: distKm,
      estimatedDurationSec: durationSec,
      startedAt,
    });

    if (driver) {
      await updateDriverStatus(driver.id, "busy", {
        current_lat: driver.current_lat || 47.4167,
        current_lng: driver.current_lng || -122.2448,
      });
    }

    await Promise.allSettled([
      createNotification({
        companyId: session.companyId,
        userId: request.consumer_id,
        targetRole: "shelter_recipient",
        title: `In Transit: ${request.item_name}`,
        message: `${session.fullName} started delivery to ${request.delivery_address}. ETA ~${Math.round(durationSec / 60)} mins at ${avgSpeed} km/h.`,
        severity: "info",
      }),
      createNotification({
        companyId: session.companyId,
        targetRole: "volunteer_donor",
        title: `Delivery Started: ${request.item_name}`,
        message: `${session.fullName} departed hub for ${request.delivery_address} (${distKm.toFixed(1)} km).`,
        severity: "info",
      }),
    ]);

    return NextResponse.json({
      ok: true,
      status: "in_transit",
      startedAt,
      distanceKm: distKm,
      estimatedDurationSec: durationSec,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unable to start delivery." },
      { status: 500 }
    );
  }
}
