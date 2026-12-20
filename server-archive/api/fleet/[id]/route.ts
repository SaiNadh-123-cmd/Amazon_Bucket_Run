import { NextResponse } from "next/server";
import { getSessionFromCookies } from "@/lib/auth";
import { NotFoundError, updateVehicle } from "@/lib/data";
import type { VehicleStatus } from "@/types/domain";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionFromCookies();
  if (!session || (session.role !== "volunteer_donor" && session.role !== "fleet_operator")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  try {
    const { id } = await context.params;
    const body = await req.json();
    const vehicle = await updateVehicle({
      id,
      companyId: session.companyId,
      status: (body.status || "Active") as VehicleStatus,
      repairNote: body.repairNote ? String(body.repairNote) : undefined,
    });
    return NextResponse.json({ vehicle });
  } catch (err) {
    if (err instanceof NotFoundError) {
      return NextResponse.json({ error: err.message }, { status: 404 });
    }
    return NextResponse.json({ error: "Failed to update vehicle." }, { status: 500 });
  }
}
