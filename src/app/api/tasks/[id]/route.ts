import { NextResponse } from "next/server";
import { getSessionFromCookies } from "@/lib/auth";
import { ConflictError, NotFoundError, updateTaskStatus } from "@/lib/data";
import type { TaskStatus } from "@/types/domain";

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
    const task = await updateTaskStatus({
      id,
      companyId: session.companyId,
      status: (body.status || "Completed") as TaskStatus,
      assignedWorkerId: body.assignedWorkerId,
    });
    return NextResponse.json({ task });
  } catch (err) {
    if (err instanceof ConflictError || err instanceof NotFoundError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to update task." }, { status: 500 });
  }
}
