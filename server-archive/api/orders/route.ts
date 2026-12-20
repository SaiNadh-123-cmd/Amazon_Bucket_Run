import { NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/auth";
import {
  ConflictError,
  ValidationError,
  createReliefRequest,
  listReliefRequests,
} from "@/lib/data";

export async function GET() {
  const session = await getSupabaseUser();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const requests = await listReliefRequests(session.companyId);
  return NextResponse.json({
    orders:
      session.role === "shelter_recipient"
        ? requests.filter((o) => o.consumer_id === session.id)
        : requests,
  });
}

export async function POST(req: Request) {
  const session = await getSupabaseUser();
  if (!session || session.role !== "shelter_recipient") {
    return NextResponse.json(
      { error: "Only Partner Shelter accounts can request relief bundles." },
      { status: 403 }
    );
  }
  try {
    const body = await req.json();
    const deliveryAddress = String(body.deliveryAddress || "");
    const providedLat = typeof body.lat === "number" && Number.isFinite(body.lat) ? body.lat : undefined;
    const providedLng = typeof body.lng === "number" && Number.isFinite(body.lng) ? body.lng : undefined;
    const request = await createReliefRequest({
      consumerId: session.id,
      companyId: session.companyId,
      itemName: String(body.itemName || ""),
      quantity: Number(body.quantity ?? 1),
      deliveryAddress,
      lat: providedLat,
      lng: providedLng,
    });
    return NextResponse.json({ order: request }, { status: 201 });
  } catch (err) {
    if (err instanceof ConflictError || err instanceof ValidationError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to place request." }, { status: 500 });
  }
}
