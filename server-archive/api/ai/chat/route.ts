import { NextResponse } from "next/server";
import { getSessionFromCookies } from "@/lib/auth";
import { listFleet, listInventory, listReliefRequests, listTasks } from "@/lib/data";
import { generateChatReply } from "@/lib/services/gemini";

export async function POST(req: Request) {
  const session = await getSessionFromCookies();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const message = String(body.message || "").trim();
    if (!message) {
      return NextResponse.json({ error: "Message is required." }, { status: 400 });
    }

    const [inventory, requests, tasks, fleet] = await Promise.all([
      listInventory(session.companyId),
      listReliefRequests(session.companyId),
      listTasks(session.companyId),
      listFleet(session.companyId),
    ]);

    const lowStock = inventory.filter((i) => i.status !== "In Stock").length;
    const activeRequests = requests.filter((o) => o.status !== "delivered").length;
    const openTasks = tasks.filter((t) => t.status !== "Completed").length;
    const maintVehicles = fleet.filter((v) => v.status === "In Maintenance").length;

    const contextSummary = `${activeRequests} active request(s), ${lowStock} low/out-of-stock SKU(s), ${openTasks} open task(s), ${maintVehicles} vehicle(s) in maintenance.`;

    const result = await generateChatReply({
      message,
      role: session.role,
      workerType: session.workerType,
      companyName: session.companyName,
      contextSummary,
    });

    return NextResponse.json(result);
  } catch (err) {
    console.error("AI chat error:", err);
    return NextResponse.json({ error: "AI assistant unavailable." }, { status: 500 });
  }
}
