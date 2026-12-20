import { NextResponse } from "next/server";
import { awsFetch } from "@/lib/aws-blanket-run";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = await req.json();
  const { status, data } = await awsFetch(`/places/${id}/stock`, {
    method: "POST",
    body: JSON.stringify(body),
  });
  return NextResponse.json(data, { status });
}
