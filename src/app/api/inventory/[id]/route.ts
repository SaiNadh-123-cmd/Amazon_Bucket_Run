import { NextResponse } from "next/server";
import { getSessionFromCookies } from "@/lib/auth";
import { NotFoundError, updateInventoryItem } from "@/lib/data";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionFromCookies();
  if (!session || (session.role !== "volunteer_donor" && session.workerType !== "distributor")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  try {
    const { id } = await context.params;
    const body = await req.json();
    const item = await updateInventoryItem({
      id,
      companyId: session.companyId,
      quantity: body.quantity !== undefined ? Number(body.quantity) : undefined,
      minThreshold: body.minThreshold !== undefined ? Number(body.minThreshold) : undefined,
      category: body.category !== undefined ? String(body.category) : undefined,
    });
    return NextResponse.json({ item });
  } catch (err) {
    if (err instanceof NotFoundError) {
      return NextResponse.json({ error: err.message }, { status: 404 });
    }
    return NextResponse.json({ error: "Failed to update inventory item." }, { status: 500 });
  }
}
