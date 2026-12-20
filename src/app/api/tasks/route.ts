import { NextResponse } from "next/server";
import { getSessionFromCookies } from "@/lib/auth";
import { ConflictError, NotFoundError, createTask, listTasks } from "@/lib/data";
import type { TaskPriority, TaskStatus, WorkerTypeLower } from "@/types/domain";

export async function GET() {
  const session = await getSessionFromCookies();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const tasks = await listTasks(session.companyId);
  return NextResponse.json({ tasks });
}

export async function POST(req: Request) {
  const session = await getSessionFromCookies();
  if (!session || session.role !== "volunteer_donor") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  try {
    const body = await req.json();
    const task = await createTask({
      companyId: session.companyId,
      assignedWorkerId: body.assignedWorkerId || null,
      workerType: String(body.workerType || "driver").toLowerCase() as WorkerTypeLower,
      title: String(body.title || ""),
      description: String(body.description || ""),
      priority: (body.priority || "Medium") as TaskPriority,
      status: body.status as TaskStatus | undefined,
    });
    return NextResponse.json({ task }, { status: 201 });
  } catch (err) {
    if (err instanceof ConflictError || err instanceof NotFoundError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to create task." }, { status: 500 });
  }
}
