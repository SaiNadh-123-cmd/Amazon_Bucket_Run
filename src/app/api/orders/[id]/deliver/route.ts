import { NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/auth";
import {
  updateReliefRequest,
  updateDriverStatus,
  createNotification,
  listReliefRequests,
  listDrivers,
} from "@/lib/data";

export async function POST(req: Request) {
  const session = await getSupabaseUser();
  if (!session || session.role !== "fleet_operator") {
    return NextResponse.json(
      { error: "Only fleet operators can mark deliveries." },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
    const { requestId } = body;

    if (!requestId) {
      return NextResponse.json({ error: "Request ID is required." }, { status: 400 });
    }

    // Fetch the relief request
    const requests = await listReliefRequests(session.companyId);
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

    if (!request.assigned_driver_id || request.assigned_driver_id !== session.id) {
      return NextResponse.json(
        { error: "You are not the assigned driver for this request." },
        { status: 403 }
      );
    }

    // Update relief request to delivered
    await updateReliefRequest({
      id: request.id,
      companyId: session.companyId,
      status: "delivered",
      deliveredAt: new Date().toISOString(),
    });

    // Reset driver to available and update location to dropoff
    await updateDriverStatus(session.id, "available", {
      current_lat: request.lat,
      current_lng: request.lng,
    });

    // Notify the shelter/consumer
    await createNotification({
      companyId: session.companyId,
      userId: request.consumer_id,
      targetRole: "shelter_recipient",
      title: `Delivery Completed: ${request.item_name}`,
      message: `Your ${request.item_name} (×${request.quantity}) has been delivered to ${request.delivery_address}.`,
      severity: "info",
    });

    // Notify the hub
    await createNotification({
      companyId: session.companyId,
      targetRole: "volunteer_donor",
      title: `Driver Available: ${session.fullName}`,
      message: `Delivery of ${request.item_name} completed. ${session.fullName} is now available for new assignments.`,
      severity: "info",
    });

    return NextResponse.json({
      ok: true,
      status: "delivered",
      driverId: session.id,
      deliveredAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error("Mark delivered error:", err);
    return NextResponse.json(
      { error: "Unable to mark delivery as completed." },
      { status: 500 }
    );
  }
}
