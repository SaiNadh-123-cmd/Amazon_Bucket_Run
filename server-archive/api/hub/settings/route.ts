import { NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase";

declare global {
  // eslint-disable-next-line no-var
  var __aroHubSettings:
    | { ai_auto_accept: boolean; hub_lat: number; hub_lng: number; hub_name: string }
    | undefined;
}

function getFallback() {
  if (!globalThis.__aroHubSettings) {
    globalThis.__aroHubSettings = {
      ai_auto_accept: false,
      hub_lat: 47.4167,
      hub_lng: -122.2448,
      hub_name: "Amazon Fulfillment Hub BFI4",
    };
  }
  return globalThis.__aroHubSettings;
}

export async function GET() {
  try {
    const admin = createSupabaseAdminClient();
    const { data } = await admin
      .from("hub_settings")
      .select("ai_auto_accept, hub_lat, hub_lng, hub_name")
      .eq("key", "volunteer_hub")
      .maybeSingle();

    if (data) {
      globalThis.__aroHubSettings = {
        ai_auto_accept: Boolean(data.ai_auto_accept),
        hub_lat: Number(data.hub_lat ?? 47.4167),
        hub_lng: Number(data.hub_lng ?? -122.2448),
        hub_name: String(data.hub_name || "Amazon Fulfillment Hub BFI4"),
      };
    }
  } catch {
    // Use in-memory persisted toggle when table not yet provisioned
  }

  return NextResponse.json({ settings: getFallback() });
}

export async function PATCH(req: Request) {
  const session = await getSupabaseUser();
  if (!session || session.role !== "volunteer_donor") {
    return NextResponse.json({ error: "Only Volunteer Hub can update hub settings." }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const current = getFallback();
  const next = {
    ai_auto_accept:
      typeof body.ai_auto_accept === "boolean" ? body.ai_auto_accept : current.ai_auto_accept,
    hub_lat: Number.isFinite(Number(body.hub_lat)) ? Number(body.hub_lat) : current.hub_lat,
    hub_lng: Number.isFinite(Number(body.hub_lng)) ? Number(body.hub_lng) : current.hub_lng,
    hub_name: typeof body.hub_name === "string" && body.hub_name.trim() ? body.hub_name.trim() : current.hub_name,
  };
  globalThis.__aroHubSettings = next;

  try {
    const admin = createSupabaseAdminClient();
    await admin.from("hub_settings").upsert(
      {
        key: "volunteer_hub",
        ...next,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "key" }
    );
  } catch {
    // In-memory state stays authoritative when table not present
  }

  return NextResponse.json({ ok: true, settings: next });
}
