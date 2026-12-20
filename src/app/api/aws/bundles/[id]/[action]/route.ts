import { NextResponse } from "next/server";
import { awsFetch } from "@/lib/aws-blanket-run";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string; action: string }> }
) {
  const { id, action } = await context.params;
  if (!["claim", "release", "deliver"].includes(action)) {
    return NextResponse.json({ error: "Invalid bundle action." }, { status: 400 });
  }
  const body = await req.json();
  const { status, data } = await awsFetch(`/bundles/${id}/${action}`, {
    method: "POST",
    body: JSON.stringify(body),
  });
  return NextResponse.json(data, { status });
}
