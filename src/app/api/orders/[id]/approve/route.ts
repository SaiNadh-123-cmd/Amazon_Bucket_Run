import { NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/auth";
import {
  createNotification,
  getAvailableDrivers,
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
  if (!session || session.role !== "volunteer_donor") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  const requests = await listReliefRequests(session.companyId);
  const request = requests.find((o) => o.id === id);
  if (!request) {
    return NextResponse.json({ error: "Relief request not found." }, { status: 404 });
  }

  // Notify Maintainer & Distributor immediately upon Volunteer Hub approval
  await createNotification({
    companyId: session.companyId,
    targetRole: "fleet_operator",
    title: `Prepare & Allocate: ${request.item_name} (×${request.quantity})`,
    message: `Approved by Volunteer Hub. Maintainer: verify truck readiness. Distributor: prepare ${request.quantity} units for ${request.delivery_address}.`,
    severity: "info",
  });

  // Find an available ONLINE Driver
  const availableDrivers = await getAvailableDrivers(session.companyId);
  const availableDriver = availableDrivers[0];

  // Calculate distance and ETA using Haversine from Amazon hub BFI4
  const distKm = haversineKm(47.4167, -122.2448, request.lat, request.lng);
  const etaMins = Math.max(2, Math.round((distKm / (availableDriver?.avg_speed_kmh || 30)) * 60));
  const etaText = `~${etaMins} mins (avg 30 km/h)`;

  if (!availableDriver) {
    // Queue as accepted
    await updateReliefRequest({
      id: request.id,
      companyId: session.companyId,
      status: "accepted",
    });

    await createNotification({
      companyId: session.companyId,
      targetRole: "shelter_recipient",
      userId: request.consumer_id,
      title: "Request Approved — Queued for Next Driver",
      message: `All drivers busy — awaiting return. Your ${request.item_name} (×${request.quantity}) will dispatch automatically once a truck returns.`,
      severity: "warning",
    });

    return NextResponse.json({
      queued: true,
      message: "All drivers busy — awaiting return",
      orderId: request.id,
    });
  }

  // Automatic Driver Dispatch
  const dispatchedAt = new Date().toISOString();

  // Mark driver as busy
  await updateDriverStatus(availableDriver.id, "busy", {
    current_lat: availableDriver.current_lat,
    current_lng: availableDriver.current_lng,
  });

  await updateReliefRequest({
    id: request.id,
    companyId: session.companyId,
    assignedDriverId: availableDriver.id,
    status: "in_transit",
    distanceKm: distKm,
    estimatedDurationSec: Math.round((distKm / (availableDriver.avg_speed_kmh || 30)) * 3600),
    startedAt: dispatchedAt,
  });

  await Promise.all([
    createNotification({
      companyId: session.companyId,
      userId: availableDriver.user_id,
      targetRole: "fleet_operator",
      title: `AUTO-DISPATCH: Depart Now`,
      message: `Assigned ${request.item_name} (×${request.quantity}) to ${request.delivery_address}. Estimated arrival: ${etaText}.`,
      severity: "warning",
    }),
    createNotification({
      companyId: session.companyId,
      userId: request.consumer_id,
      targetRole: "shelter_recipient",
      title: `Dispatched`,
      message: `${availableDriver.full_name} is en route with ${request.item_name} (×${request.quantity}). Estimated arrival: ${etaText}.`,
      severity: "info",
    }),
  ]);

  return NextResponse.json({
    queued: false,
    dispatched: true,
    driver: availableDriver.full_name,
    truck: "ARO-TRK",
    eta: etaText,
    distanceKm: distKm,
  });
}
