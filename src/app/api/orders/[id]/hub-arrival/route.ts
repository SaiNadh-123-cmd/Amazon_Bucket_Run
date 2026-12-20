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

const HUB_LAT = 47.4167;
const HUB_LNG = -122.2448;

export async function POST() {
  const session = await getSupabaseUser();
  if (!session || session.role !== "fleet_operator") {
    return NextResponse.json({ error: "Only drivers can confirm hub arrival." }, { status: 403 });
  }

  try {
    const [requests, drivers] = await Promise.all([
      listReliefRequests(session.companyId),
      listDrivers(session.companyId),
    ]);
    const myDriver = drivers.find((d) => d.user_id === session.id || d.id === session.id);
    const driverId = myDriver?.id ?? session.id;

    // Reset driver to hub & available
    await updateDriverStatus(driverId, "available", {
      current_lat: HUB_LAT,
      current_lng: HUB_LNG,
    });

    // Check for oldest queued 'accepted' request and auto-dispatch immediately
    const queued = requests
      .filter((r) => r.status === "accepted")
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())[0];

    let autoAssignedId: string | null = null;
    if (queued) {
      const avgSpeed = myDriver?.avg_speed_kmh || 30;
      const distKm = haversineKm(HUB_LAT, HUB_LNG, queued.lat, queued.lng);
      const durationSec = Math.max(60, Math.round((distKm / avgSpeed) * 3600));
      const startedAt = new Date().toISOString();

      await updateDriverStatus(driverId, "busy", {
        current_lat: HUB_LAT,
        current_lng: HUB_LNG,
      });

      await updateReliefRequest({
        id: queued.id,
        companyId: session.companyId,
        assignedDriverId: driverId,
        status: "in_transit",
        distanceKm: distKm,
        estimatedDurationSec: durationSec,
        startedAt,
      });
      autoAssignedId = queued.id;

      await Promise.allSettled([
        createNotification({
          companyId: session.companyId,
          userId: myDriver?.user_id ?? session.id,
          targetRole: "fleet_operator",
          title: `Auto-Dispatched Queued Request: ${queued.item_name}`,
          message: `You returned to hub and were auto-assigned ${queued.item_name} to ${queued.delivery_address}.`,
          severity: "warning",
        }),
        createNotification({
          companyId: session.companyId,
          targetRole: "volunteer_donor",
          title: `Driver Returned & Auto-Dispatched`,
          message: `${session.fullName} returned to hub and picked up queued request ${queued.item_name}.`,
          severity: "info",
        }),
      ]);
    } else {
      await createNotification({
        companyId: session.companyId,
        targetRole: "volunteer_donor",
        title: `Driver Arrived at Hub: ${session.fullName}`,
        message: `${session.fullName} is back at the hub and now Available for dispatch.`,
        severity: "info",
      });
    }

    return NextResponse.json({
      ok: true,
      status: autoAssignedId ? "busy" : "available",
      autoAssignedId,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unable to update hub arrival." },
      { status: 500 }
    );
  }
}
