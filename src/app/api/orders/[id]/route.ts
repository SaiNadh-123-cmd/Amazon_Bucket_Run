import { NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/auth";
import { ConflictError, NotFoundError, updateReliefRequest } from "@/lib/data";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSupabaseUser();
  if (!session || (session.role !== "volunteer_donor" && session.role !== "fleet_operator")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  try {
    const { id } = await context.params;
    const body = await req.json();
    const order = await updateReliefRequest({
      id,
      companyId: session.companyId,
      assignedDriverId:
        body.assignedDriverId !== undefined ? (body.assignedDriverId as string | null) : undefined,
      status: body.status ? (body.status as "pending" | "accepted" | "in_transit" | "delivered") : undefined,
    });
    return NextResponse.json({ order });
  } catch (err) {
    if (err instanceof ConflictError || err instanceof NotFoundError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to update request." }, { status: 500 });
  }
}
