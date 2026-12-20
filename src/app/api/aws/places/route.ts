import { NextResponse } from "next/server";
import { awsFetch } from "@/lib/aws-blanket-run";

export async function POST(req: Request) {
  const body = await req.json();
  const { status, data } = await awsFetch("/places", {
    method: "POST",
    body: JSON.stringify(body),
  });
  return NextResponse.json(data, { status });
}
