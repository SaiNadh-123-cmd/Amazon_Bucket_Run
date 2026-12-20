import { NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/auth";
import {
  updateReliefRequest,
  updateDriverStatus,
  createNotification,
  listReliefRequests,
  listDrivers,
} from "@/lib/data";
import { haversineKm } from "@/lib/services/maps";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSupabaseUser();
  if (!session || session.role !== "fleet_operator") {
    return NextResponse.json(
      { error: "Only fleet operators can mark deliveries." },
      { status: 403 }
    );
  }

  try {
    const { id: paramId } = await context.params;
    const body = await req.json().catch(() => ({}));
    const requestId = body.requestId || paramId;

    if (!requestId) {
      return NextResponse.json({ error: "Request ID is required." }, { status: 400 });
    }

    const [requests, drivers] = await Promise.all([
      listReliefRequests(session.companyId),
      listDrivers(session.companyId),
    ]);

    const request = requests.find((r) => r.id === requestId);
    if (!request) {
      return NextResponse.json({ error: "Relief request not found." }, { status: 404 });
    }

    if (request.status !== "in_transit") {
      return NextResponse.json(
        { error: `Request is ${request.status}, not in_transit.` },
        { status: 400 }
      );
    }

    const myDriver = drivers.find(
      (d) => d.user_id === session.id || d.id === session.id || d.id === request.assigned_driver_id
    );
    const driverId = myDriver?.id ?? request.assigned_driver_id ?? session.id;

    const deliveredAt = new Date().toISOString();

    // 1. Mark current request as delivered
    await updateReliefRequest({
      id: request.id,
      companyId: session.companyId,
      status: "delivered",
      deliveredAt,
    });

    // 2. Reset driver to available & move coordinates to the dropoff point
    await updateDriverStatus(driverId, "available", {
      current_lat: request.lat,
      current_lng: request.lng,
    });

    // 3. Notify shelter + hub
    await Promise.all([
      createNotification({
        companyId: session.companyId,
        userId: request.consumer_id,
        targetRole: "shelter_recipient",
        title: `Delivery Completed: ${request.item_name}`,
        message: `Your ${request.item_name} (×${request.quantity}) has been delivered to ${request.delivery_address}.`,
        severity: "info",
      }),
      createNotification({
        companyId: session.companyId,
        targetRole: "volunteer_donor",
        title: `Driver Available: ${session.fullName}`,
        message: `Delivery of ${request.item_name} completed. ${session.fullName} is now available for new assignments.`,
        severity: "info",
      }),
    ]);

    // 4. Auto-assign the oldest queued ('accepted') request to this newly-available driver
    const queuedRequest = requests
      .filter((r) => r.status === "accepted" && r.id !== request.id)
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())[0];

    let autoAssignedRequestId: string | null = null;
    if (queuedRequest) {
      const avgSpeedKmh = myDriver?.avg_speed_kmh || 30;
      const distKm = haversineKm(request.lat, request.lng, queuedRequest.lat, queuedRequest.lng);
      const durationSec = Math.max(60, Math.round((distKm / avgSpeedKmh) * 3600));
      const nextStartedAt = new Date().toISOString();

      await updateDriverStatus(driverId, "busy", {
        current_lat: request.lat,
        current_lng: request.lng,
      });

      await updateReliefRequest({
        id: queuedRequest.id,
        companyId: session.companyId,
        assignedDriverId: driverId,
        status: "in_transit",
        distanceKm: distKm,
        estimatedDurationSec: durationSec,
        startedAt: nextStartedAt,
      });

      autoAssignedRequestId = queuedRequest.id;

      await Promise.all([
        createNotification({
          companyId: session.companyId,
          userId: myDriver?.user_id ?? session.id,
          targetRole: "fleet_operator",
          title: `Auto-Assigned Queued Delivery: ${queuedRequest.item_name}`,
          message: `You were immediately dispatched to ${queuedRequest.delivery_address} (${distKm} km, ETA ~${Math.round(durationSec / 60)} mins at ${avgSpeedKmh} km/h).`,
          severity: "warning",
        }),
        createNotification({
          companyId: session.companyId,
          userId: queuedRequest.consumer_id,
          targetRole: "shelter_recipient",
          title: `Queued Request Dispatched: ${queuedRequest.item_name}`,
          message: `${session.fullName} is now en route to ${queuedRequest.delivery_address}.`,
          severity: "info",
        }),
      ]);
    }

    return NextResponse.json({
      ok: true,
      status: "delivered",
      driverId,
      deliveredAt,
      autoAssignedRequestId,
    });
  } catch (err) {
    console.error("Mark delivered error:", err);
    return NextResponse.json(
      { error: "Unable to mark delivery as completed." },
      { status: 500 }
    );
  }
}
