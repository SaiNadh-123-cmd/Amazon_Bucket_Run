import { NextResponse } from "next/server";
import { getSessionFromCookies } from "@/lib/auth";
import { ConflictError, NotFoundError, updateOrder } from "@/lib/data";
import type { OrderStatus } from "@/types/domain";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionFromCookies();
  if (!session || (session.role !== "supplier" && session.role !== "worker")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  try {
    const { id } = await context.params;
    const body = await req.json();
    const order = await updateOrder({
      id,
      companyId: session.companyId,
      assignedWorkerId:
        body.assignedWorkerId !== undefined ? (body.assignedWorkerId as string | null) : undefined,
      status: body.status ? (body.status as OrderStatus) : undefined,
      eta: body.eta ? String(body.eta) : undefined,
      deductStock: Boolean(body.deductStock),
    });
    return NextResponse.json({ order });
  } catch (err) {
    if (err instanceof ConflictError || err instanceof NotFoundError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to update order." }, { status: 500 });
  }
}
