import { NextResponse } from "next/server";
import { awsFetch, type AwsBundle, type AwsPlacesResponse } from "@/lib/aws-blanket-run";

export async function GET() {
  try {
    const [health, placesRes, bundlesRes] = await Promise.all([
      awsFetch<{ ok: boolean; app?: string }>("/"),
      awsFetch<AwsPlacesResponse>("/places"),
      awsFetch<AwsBundle[]>("/bundles"),
    ]);

    return NextResponse.json({
      ok: health.ok && placesRes.ok && bundlesRes.ok,
      health: health.data,
      collectionPoints: placesRes.data?.collectionPoints ?? [],
      shelters: placesRes.data?.shelters ?? [],
      bundles: Array.isArray(bundlesRes.data) ? bundlesRes.data : [],
      fetchedAt: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to reach AWS_DB" },
      { status: 502 }
    );
  }
}
