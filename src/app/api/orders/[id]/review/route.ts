import { NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/auth";
import {
  createNotification,
  getAvailableDrivers,
  listInventory,
  listReliefRequests,
  updateDriverStatus,
  updateInventoryItem,
  updateReliefRequest,
} from "@/lib/data";
import { haversineKm } from "@/lib/services/maps";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSupabaseUser();
  if (!session || session.role !== "volunteer_donor") {
    return NextResponse.json({ error: "Only Volunteer Hub can review orders." }, { status: 403 });
  }

  try {
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const approvedQty = Math.max(1, Math.floor(Number(body.approvedQuantity ?? 1)));
    const reason = String(body.reason || "").trim() || `Approved ${approvedQty} units by Volunteer Hub.`;

    const [requests, inventory, availableDrivers] = await Promise.all([
      listReliefRequests(session.companyId),
      listInventory(session.companyId),
      getAvailableDrivers(session.companyId),
    ]);

    const request = requests.find((r) => r.id === id);
    if (!request) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    const bundle = inventory.find(
      (i) => i.name.toLowerCase() === request.item_name.toLowerCase()
    );
    if (bundle) {
      await updateInventoryItem({
        id: bundle.id,
        companyId: session.companyId,
        quantity: Math.max(0, bundle.quantity - approvedQty),
      }).catch(() => {});
    }

    const driver = availableDrivers[0];
    if (!driver) {
      await updateReliefRequest({
        id: request.id,
        companyId: session.companyId,
        status: "accepted",
      });
      await createNotification({
        companyId: session.companyId,
        userId: request.consumer_id,
        targetRole: "shelter_recipient",
        title: `Order Acknowledged (${approvedQty} × ${request.item_name})`,
        message: `Reason: ${reason} — Queued for next available driver.`,
        severity: "warning",
      });
      return NextResponse.json({
        ok: true,
        queued: true,
        approvedQuantity: approvedQty,
        reason,
      });
    }

    const distKm = haversineKm(47.4167, -122.2448, request.lat, request.lng);
    const durationSec = Math.max(60, Math.round((distKm / (driver.avg_speed_kmh || 30)) * 3600));
    const startedAt = new Date().toISOString();

    await updateDriverStatus(driver.id, "busy", {
      current_lat: driver.current_lat || 47.4167,
      current_lng: driver.current_lng || -122.2448,
    });

    await updateReliefRequest({
      id: request.id,
      companyId: session.companyId,
      assignedDriverId: driver.id,
      status: "in_transit",
      distanceKm: distKm,
      estimatedDurationSec: durationSec,
      startedAt,
    });

    await Promise.allSettled([
      createNotification({
        companyId: session.companyId,
        userId: request.consumer_id,
        targetRole: "shelter_recipient",
        title: `Acknowledgment: ${approvedQty} × ${request.item_name}`,
        message: `Reason: ${reason} • Dispatched with ${driver.full_name} (ETA ~${Math.round(durationSec / 60)} mins).`,
        severity: approvedQty < request.quantity ? "warning" : "info",
      }),
      createNotification({
        companyId: session.companyId,
        userId: driver.user_id,
        targetRole: "fleet_operator",
        title: `Dispatched: ${approvedQty} × ${request.item_name}`,
        message: `Deliver to ${request.delivery_address}. ${distKm.toFixed(1)} km.`,
        severity: "info",
      }),
    ]);

    return NextResponse.json({
      ok: true,
      queued: false,
      approvedQuantity: approvedQty,
      reason,
      assignedDriverName: driver.full_name,
      distanceKm: distKm,
      estimatedDurationSec: durationSec,
      startedAt,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to review order." },
      { status: 500 }
    );
  }
}
