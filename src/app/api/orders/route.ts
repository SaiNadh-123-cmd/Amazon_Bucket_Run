import { NextResponse } from "next/server";
import { getSessionFromCookies } from "@/lib/auth";
import {
  ConflictError,
  ValidationError,
  createOrder,
  listOrders,
} from "@/lib/data";
import { syncEventToAwsBackend } from "@/lib/services/aws-sync";

export async function GET() {
  const session = await getSessionFromCookies();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const orders = await listOrders(session.companyId);
  return NextResponse.json({
    orders:
      session.role === "consumer"
        ? orders.filter((o) => o.consumer_id === session.id)
        : orders,
  });
}

export async function POST(req: Request) {
  const session = await getSessionFromCookies();
  if (!session || session.role !== "consumer") {
    return NextResponse.json(
      { error: "Only Consumer accounts can place new orders." },
      { status: 403 }
    );
  }
  try {
    const body = await req.json();
    const order = await createOrder({
      consumerId: session.id,
      companyId: session.companyId,
      itemName: String(body.itemName || ""),
      quantity: Number(body.quantity ?? 1),
      deliveryAddress: String(body.deliveryAddress || ""),
    });
    void syncEventToAwsBackend("order_created", { orderId: order.id, companyId: session.companyId });
    return NextResponse.json({ order }, { status: 201 });
  } catch (err) {
    if (err instanceof ConflictError || err instanceof ValidationError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to place order." }, { status: 500 });
  }
}
