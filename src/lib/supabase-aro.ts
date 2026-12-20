"use client";

import { createSupabaseBrowserClient } from "@/lib/supabase-browser";

export interface SurvivalBundleRow {
  id: string;
  name: string;
  category: string;
  description?: string | null;
  available_quantity: number;
  unit_weight_kg?: number | null;
  updated_at?: string | null;
}

export interface DriverRow {
  id: string;
  profile_id?: string | null;
  email?: string | null;
  name: string;
  vehicle_number?: string | null;
  vehicle_type?: string | null;
  avg_speed_kmh?: number | null;
  status: string;
  shift_status?: string | null;
  condition?: string | null;
  engine_temp_c?: number | null;
  cargo_units?: number | null;
  hub_name?: string | null;
  max_capacity_units?: number | null;
  current_lat?: number | null;
  current_lng?: number | null;
}

export interface ReliefRequestRow {
  id: string;
  title: string;
  description?: string | null;
  category?: string | null;
  priority?: string | null;
  status: string;
  requester_id?: string | null;
  requester_name?: string | null;
  volunteer_id?: string | null;
  assigned_driver_id?: string | null;
  bundle_id?: string | null;
  requested_quantity?: number | null;
  approved_quantity?: number | null;
  acknowledgment_reason?: string | null;
  acknowledged_at?: string | null;
  auto_processed_by_ai?: boolean | null;
  pickup_lat?: number | null;
  pickup_lng?: number | null;
  dropoff_lat?: number | null;
  dropoff_lng?: number | null;
  dropoff_address?: string | null;
  distance_km?: number | null;
  estimated_duration_sec?: number | null;
  started_at?: string | null;
  delivered_at?: string | null;
  created_at?: string | null;
}

export async function fetchSurvivalBundles(): Promise<{
  bundles: SurvivalBundleRow[];
  error: string | null;
}> {
  const supabase = createSupabaseBrowserClient();
  const { data, error } = await supabase
    .from("survival_bundles")
    .select("id, name, category, description, available_quantity, unit_weight_kg, updated_at")
    .order("name", { ascending: true });

  if (error) {
    console.error("[ARO] survival_bundles query error:", error);
    return { bundles: [], error: `${error.code || "ERR"}: ${error.message}` };
  }
  return { bundles: (data as SurvivalBundleRow[]) ?? [], error: null };
}

export async function fetchDrivers(): Promise<{
  drivers: DriverRow[];
  error: string | null;
}> {
  const supabase = createSupabaseBrowserClient();
  const { data, error } = await supabase
    .from("drivers")
    .select(
      "id, profile_id, email, name, vehicle_number, vehicle_type, avg_speed_kmh, status, shift_status, condition, engine_temp_c, cargo_units, hub_name, max_capacity_units, current_lat, current_lng"
    )
    .order("name", { ascending: true });

  if (error) {
    console.error("[ARO] drivers query error:", error);
    return { drivers: [], error: `${error.code || "ERR"}: ${error.message}` };
  }
  return { drivers: (data as DriverRow[]) ?? [], error: null };
}

export async function fetchReliefRequests(): Promise<{
  requests: ReliefRequestRow[];
  error: string | null;
}> {
  const supabase = createSupabaseBrowserClient();
  const { data, error } = await supabase
    .from("relief_requests")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("[ARO] relief_requests query error:", error);
    return { requests: [], error: `${error.code || "ERR"}: ${error.message}` };
  }
  return { requests: (data as ReliefRequestRow[]) ?? [], error: null };
}

export async function createReliefRequestDirect(input: {
  bundle: SurvivalBundleRow;
  requestedQuantity: number;
  dropoffAddress: string;
  dropoffLat: number;
  dropoffLng: number;
  requesterId?: string | null;
  requesterName?: string | null;
}): Promise<{ request: ReliefRequestRow | null; error: string | null }> {
  const supabase = createSupabaseBrowserClient();
  const payload = {
    title: input.bundle.name,
    description: input.bundle.description || `Requested ${input.requestedQuantity} units of ${input.bundle.name}`,
    category: input.bundle.category,
    priority: "high",
    status: "acceptance_pending",
    bundle_id: input.bundle.id,
    requested_quantity: input.requestedQuantity,
    dropoff_address: input.dropoffAddress,
    dropoff_lat: input.dropoffLat,
    dropoff_lng: input.dropoffLng,
    pickup_lat: 47.4167,
    pickup_lng: -122.2448,
    requester_id: input.requesterId || null,
    requester_name: input.requesterName || "Partner Shelter",
  };

  const { data, error } = await supabase
    .from("relief_requests")
    .insert(payload)
    .select("*")
    .single();

  if (error) {
    console.error("[ARO] relief_requests insert error:", error);
    return { request: null, error: `${error.code || "ERR"}: ${error.message}` };
  }

  // Push live notification to Volunteer Hub (best effort)
  await supabase.from("notifications").insert({
    target_role: "volunteer_donor",
    title: `New Relief Request: ${input.bundle.name}`,
    message: `${input.requesterName || "Partner Shelter"} requested ${input.requestedQuantity} × ${input.bundle.name} for ${input.dropoffAddress}.`,
    severity: "warning",
    is_read: false,
  });

  return { request: data as ReliefRequestRow, error: null };
}
