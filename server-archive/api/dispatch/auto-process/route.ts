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

export async function POST(req: Request) {
  const session = await getSupabaseUser();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const requestId = String(body.requestId || "").trim();
    if (!requestId) {
      return NextResponse.json({ error: "requestId is required." }, { status: 400 });
    }

    const [requests, inventory, availableDrivers] = await Promise.all([
      listReliefRequests(session.companyId),
      listInventory(session.companyId),
      getAvailableDrivers(session.companyId),
    ]);

    const request = requests.find((r) => r.id === requestId);
    if (!request) {
      return NextResponse.json({ error: "Request not found." }, { status: 404 });
    }

    if (request.status === "in_transit" || request.status === "delivered") {
      return NextResponse.json({ ok: true, skipped: true, status: request.status });
    }

    const bundle = inventory.find(
      (i) => i.name.toLowerCase() === request.item_name.toLowerCase()
    );
    const availableStock = bundle ? bundle.quantity : request.quantity;
    const requestedQty = request.quantity;
    const approvedQty = Math.min(requestedQty, Math.max(0, availableStock));

    if (approvedQty <= 0) {
      await createNotification({
        companyId: session.companyId,
        targetRole: "shelter_recipient",
        userId: request.consumer_id,
        title: `Stockout Alert: ${request.item_name}`,
        message: `AI Auto-Pilot could not dispatch ${request.item_name} — currently 0 units available at hub. Restock prioritized.`,
        severity: "critical",
      });
      return NextResponse.json({
        ok: true,
        stockout: true,
        approvedQuantity: 0,
        reason: "Zero units available at hub. Restock prioritized.",
      });
    }

    const reason =
      approvedQty < requestedQty
        ? `AI Auto-Pilot adjusted quantity from ${requestedQty} to ${approvedQty} units due to live hub stock (${availableStock} available). Remaining ${requestedQty - approvedQty} prioritized for restock.`
        : `AI Auto-Accepted: Full quantity (${approvedQty} units) confirmed and dispatched.`;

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
        title: `Acknowledged (${approvedQty} units) — Queued`,
        message: `${reason} All drivers are currently en route/returning; will auto-dispatch next available driver.`,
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
        title: `AI Auto-Dispatched: ${approvedQty} × ${request.item_name}`,
        message: `${reason} Assigned driver: ${driver.full_name}. ETA ~${Math.round(durationSec / 60)} mins.`,
        severity: "info",
      }),
      createNotification({
        companyId: session.companyId,
        userId: driver.user_id,
        targetRole: "fleet_operator",
        title: `AI AUTO-DISPATCH: ${request.item_name}`,
        message: `Depart immediately with ${approvedQty} units to ${request.delivery_address} (${distKm.toFixed(1)} km).`,
        severity: "warning",
      }),
    ]);

    return NextResponse.json({
      ok: true,
      autoProcessed: true,
      approvedQuantity: approvedQty,
      reason,
      assignedDriverName: driver.full_name,
      distanceKm: distKm,
      estimatedDurationSec: durationSec,
      startedAt,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Auto-process failed." },
      { status: 500 }
    );
  }
}
