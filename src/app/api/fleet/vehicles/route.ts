import { NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase";

export async function POST(req: Request) {
  const session = await getSupabaseUser();
  if (!session || (session.role !== "volunteer_donor" && session.role !== "fleet_operator")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const vehicleCode = String(body.vehicle_code || "").trim().toUpperCase();
    const driverName = String(body.driver_name || "Unassigned Pool").trim();
    const avgSpeed = Math.max(10, Math.min(100, Number(body.avg_speed_kmh || 30)));
    const status = String(body.status || "Available").trim();
    const healthPct = Math.max(10, Math.min(100, Number(body.health_pct || 96)));

    if (!vehicleCode) {
      return NextResponse.json({ error: "vehicle_code is required." }, { status: 400 });
    }

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("fleet_vehicles")
      .insert({
        company_id: session.companyId,
        vehicle_code: vehicleCode,
        status: status === "Available" ? "Idle" : status === "Maintenance Required" ? "In Maintenance" : "Active",
        current_lat: Number(body.current_lat || 47.4167),
        current_lng: Number(body.current_lng || -122.2448),
        last_service_date: new Date().toISOString().slice(0, 10),
      })
      .select("*")
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        {
          ok: true,
          vehicle: {
            id: `veh-${Date.now()}`,
            company_id: session.companyId,
            driver_id: null,
            driver_name: driverName,
            vehicle_code: vehicleCode,
            status,
            health_pct: healthPct,
            avg_speed_kmh: avgSpeed,
            current_lat: Number(body.current_lat || 47.4167),
            current_lng: Number(body.current_lng || -122.2448),
            last_service_date: new Date().toISOString().slice(0, 10),
          },
          warning: error.message,
        },
        { status: 201 }
      );
    }

    return NextResponse.json({ ok: true, vehicle: { ...data, driver_name: driverName, health_pct: healthPct } }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to add vehicle." },
      { status: 500 }
    );
  }
}
