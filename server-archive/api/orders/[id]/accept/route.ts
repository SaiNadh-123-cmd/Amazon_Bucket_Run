import { NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/auth";
import {
  listReliefRequests,
  updateReliefRequest,
  getAvailableDrivers,
  updateDriverStatus,
  createNotification,
  listDrivers,
} from "@/lib/data";
import { haversineKm } from "@/lib/services/maps";

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSupabaseUser();
  if (!session || session.role !== "volunteer_donor") {
    return NextResponse.json(
      { error: "Only the Volunteer Hub can accept relief requests." },
      { status: 403 }
    );
  }

  const { id } = await context.params;

  // Fetch the relief request
  const requests = await listReliefRequests(session.companyId);
  const request = requests.find((r) => r.id === id);
  if (!request) {
    return NextResponse.json({ error: "Relief request not found." }, { status: 404 });
  }

  if (request.status !== "pending") {
    return NextResponse.json(
      { error: `Request is already ${request.status}.` },
      { status: 400 }
    );
  }

  // Find available drivers (status=available, shift_status=online)
  const availableDrivers = await getAvailableDrivers(session.companyId);

  let assignedDriverId: string | null = null;
  let newStatus: "pending" | "accepted" | "in_transit" = "accepted";

  if (availableDrivers.length > 0) {
    // Assign to the first available driver
    const driver = availableDrivers[0];
    assignedDriverId = driver.id;
    newStatus = "in_transit";

    // Mark driver as busy
    await updateDriverStatus(driver.id, "busy", {
      current_lat: driver.current_lat,
      current_lng: driver.current_lng,
    });

    // Calculate distance and ETA using Haversine
    const distanceKm = haversineKm(
      47.4167, // Amazon hub lat (BFI4)
      -122.2448, // Amazon hub lng
      request.lat,
      request.lng
    );
    const estimatedDurationSec = Math.round((distanceKm / (driver.avg_speed_kmh || 30)) * 3600);

    await updateReliefRequest({
      id: request.id,
      companyId: session.companyId,
      assignedDriverId,
      status: newStatus,
      distanceKm,
      estimatedDurationSec,
      startedAt: new Date().toISOString(),
    });

    await createNotification({
      companyId: session.companyId,
      userId: driver.user_id,
      targetRole: "fleet_operator",
      title: `New Delivery Assigned: ${request.item_name}`,
      message: `${request.quantity} × ${request.item_name} to ${request.delivery_address}. Distance: ${distanceKm} km, ETA ~${Math.round(estimatedDurationSec / 60)} mins at ${driver.avg_speed_kmh} km/h.`,
      severity: "info",
    });

    await createNotification({
      companyId: session.companyId,
      userId: request.consumer_id,
      targetRole: "shelter_recipient",
      title: `Mission Dispatched: ${request.item_name}`,
      message: `Driver ${driver.full_name} is en route to ${request.delivery_address}. ETA ~${Math.round(estimatedDurationSec / 60)} mins.`,
      severity: "info",
    });

    return NextResponse.json({
      ok: true,
      status: newStatus,
      assignedDriverId,
      assignedDriverName: driver.full_name,
      distanceKm,
      estimatedDurationSec,
      startedAt: new Date().toISOString(),
    });
  }

  // No available drivers — queue as accepted
  await updateReliefRequest({
    id: request.id,
    companyId: session.companyId,
    status: "accepted",
  });

  await createNotification({
    companyId: session.companyId,
    targetRole: "volunteer_donor",
    title: "All drivers busy — awaiting return",
    message: `Relief request ${request.item_name} (×${request.quantity}) is queued. It will be dispatched as soon as a driver becomes available.`,
    severity: "warning",
  });

  return NextResponse.json({
    ok: true,
    status: "accepted",
    assignedDriverId: null,
    message: "All drivers busy — awaiting return",
  });
}
