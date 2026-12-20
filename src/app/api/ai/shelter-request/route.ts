import { NextResponse } from "next/server";
import { getSessionFromCookies } from "@/lib/auth";
import { createReliefRequest, listInventory } from "@/lib/data";
import { geocodeAddress } from "@/lib/services/maps";

export async function POST(req: Request) {
  const session = await getSessionFromCookies();
  if (!session || session.role !== "shelter_recipient") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const message = String(body.message || "").trim();
  const lat = Number.isFinite(Number(body.lat)) ? Number(body.lat) : undefined;
  const lng = Number.isFinite(Number(body.lng)) ? Number(body.lng) : undefined;
  const locationLabel = String(body.locationLabel || "").trim();

  if (!message) {
    return NextResponse.json({ error: "Message is required." }, { status: 400 });
  }

  const inventory = await listInventory(session.companyId);
  const q = message.toLowerCase();

  // Extract quantity if mentioned
  const qtyMatch = message.match(/\b(\d{1,3})\b/);
  const qty = qtyMatch ? Math.min(50, Math.max(1, Number(qtyMatch[1]))) : null;

  // Match requested relief bundle
  const matchedItem =
    inventory.find((i) => q.includes("blanket") && i.name.toLowerCase().includes("blanket")) ??
    inventory.find((i) => q.includes("heat") && i.name.toLowerCase().includes("heat")) ??
    inventory.find((i) => q.includes("outer") && i.name.toLowerCase().includes("outer")) ??
    inventory.find((i) => q.includes("first") && i.name.toLowerCase().includes("first")) ??
    inventory.find((i) => q.includes("bucket") && i.name.toLowerCase().includes("bucket")) ??
    inventory.find((i) => i.quantity > 0) ??
    inventory[0];

  if (!qty) {
    return NextResponse.json({
      submitted: false,
      reply: `I can submit your request for **${matchedItem?.name || "Blanket Bundles"}**. How many units/bundles do you need?`,
    });
  }

  if (!lat || !lng) {
    return NextResponse.json({
      submitted: false,
      needsLocation: true,
      reply: `Got it — **${qty} × ${matchedItem?.name || "Blanket Bundles"}**. Please enable your browser location (GPS) using the button above so I can locate the nearest Amazon Relief Hub and calculate the route.`,
    });
  }

  let address = locationLabel || `GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
  if (!locationLabel) {
    const geo = await geocodeAddress(`${lat},${lng}`);
    if (geo) address = `Shelter GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
  }

  const request = await createReliefRequest({
    consumerId: session.id,
    companyId: session.companyId,
    itemName: matchedItem?.name || "Blanket Bundles (12-pack)",
    quantity: qty,
    deliveryAddress: address,
    lat,
    lng,
  });

  return NextResponse.json({
    submitted: true,
    order: request,
    reply: `Relief request sent! **${qty} × ${request.item_name}** for **${request.delivery_address}** is now **Waiting for Approval** at ${session.companyName}. Once approved, a Driver & truck will dispatch automatically.`,
  });
}
