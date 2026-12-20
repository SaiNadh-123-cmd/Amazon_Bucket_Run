import { NextResponse } from "next/server";
import { getSessionFromCookies } from "@/lib/auth";
import { createNotification, listInventory, upsertInventoryItem } from "@/lib/data";

export async function GET() {
  const session = await getSessionFromCookies();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const items = await listInventory(session.companyId);
  return NextResponse.json({ items });
}

export async function POST(req: Request) {
  const session = await getSessionFromCookies();
  if (!session || session.role !== "volunteer_donor") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  try {
    const body = await req.json();
    const item = await upsertInventoryItem({
      companyId: session.companyId,
      name: String(body.name || ""),
      category: String(body.category || "Blanket Bundles"),
      quantity: Math.max(0, Number(body.quantity ?? 0)),
      minThreshold: Math.max(0, Number(body.minThreshold ?? 15)),
    });
    await createNotification({
      companyId: session.companyId,
      targetRole: "shelter_recipient",
      title: `Relief Goods Updated: ${item.name}`,
      message: `Volunteer Hub updated ${item.name} (${item.category}) — ${item.quantity} units now available for request.`,
      severity: "info",
    }).catch(() => {});
    return NextResponse.json({ item }, { status: 201 });
  } catch (err) {
    console.error("Inventory create error:", err);
    return NextResponse.json({ error: "Failed to save inventory item." }, { status: 500 });
  }
}
