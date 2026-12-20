import { NextResponse } from "next/server";
import { listPublicCompanies } from "@/lib/data";

export async function GET() {
  try {
    const companies = await listPublicCompanies();
    return NextResponse.json({ companies });
  } catch (err) {
    console.error("Companies fetch error:", err);
    return NextResponse.json({ error: "Failed to load companies." }, { status: 500 });
  }
}
