import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
  isSupabaseConfigured,
} from "@/lib/supabase";
import type {
  ApiModeStatus,
  Company,
  DbUser,
  FleetVehicle,
  InventoryItem,
  InventoryStatus,
  NotificationRecord,
  NotificationSeverity,
  NotificationTargetRole,
  OrderRecord,
  OrderStatus,
  PublicCompany,
  Role,
  TaskPriority,
  TaskRecord,
  TaskStatus,
  VehicleStatus,
  WorkerSummary,
  WorkerTypeLower,
} from "@/types/domain";

export class ConflictError extends Error {
  status = 409;
  constructor(message: string) {
    super(message);
    this.name = "ConflictError";
  }
}

export class ValidationError extends Error {
  status = 400;
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

export class NotFoundError extends Error {
  status = 404;
  constructor(message: string) {
    super(message);
    this.name = "NotFoundError";
  }
}

function computeInventoryStatus(quantity: number, minThreshold: number): InventoryStatus {
  if (quantity <= 0) return "Out of Stock";
  if (quantity <= minThreshold) return "Low Stock";
  return "In Stock";
}

/**
 * Returns the admin (service-role) Supabase client for trusted server operations.
 * Falls back to the server client if no service key is configured.
 */
function admin() {
  return createSupabaseAdminClient();
}

function server() {
  return createSupabaseServerClient();
}

/* ============================================================================
 * COMPANIES
 * ============================================================================ */

export async function listPublicCompanies(): Promise<PublicCompany[]> {
  const sb = await server();
  const { data, error } = await sb
    .from("companies")
    .select("id, name, created_at")
    .order("name");

  if (error) throw error;
  return (data ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    created_at: new Date(r.created_at).toISOString(),
  }));
}

export async function findCompanyById(id: string): Promise<Company | null> {
  const sb = await server();
  const { data, error } = await sb
    .from("companies")
    .select("id, name, company_code, created_at")
    .eq("id", id)
    .single();

  if (error) return null;
  return {
    id: data.id,
    name: data.name,
    company_code: data.company_code,
    created_at: new Date(data.created_at).toISOString(),
  };
}

export async function findCompanyByCode(code: string): Promise<Company | null> {
  const sb = await server();
  const { data, error } = await sb
    .from("companies")
    .select("id, name, company_code, created_at")
    .eq("company_code", code)
    .single();

  if (error) return null;
  return {
    id: data.id,
    name: data.name,
    company_code: data.company_code,
    created_at: new Date(data.created_at).toISOString(),
  };
}

export async function createCompany(name: string, companyCode: string): Promise<Company> {
  const cleanName = name.trim();
  const cleanCode = companyCode.trim();

  if (!cleanName || cleanName.length < 2) {
    throw new ValidationError("Company name must be at least 2 characters.");
  }
  if (!/^\d{6}$/.test(cleanCode)) {
    throw new ValidationError("Company code must be exactly 6 digits.");
  }

  const sb = admin();
  const { data, error } = await sb
    .from("companies")
    .insert({ name: cleanName, company_code: cleanCode })
    .select("id, name, company_code, created_at")
    .single();

  if (error) {
    if (String(error.code) === "23505") {
      throw new ConflictError("A company with that name or 6-digit code already exists.");
    }
    throw error;
  }

  return {
    id: data.id,
    name: data.name,
    company_code: data.company_code,
    created_at: new Date(data.created_at).toISOString(),
  };
}

/* ============================================================================
 * USERS / PROFILES & AUTH
 * ============================================================================ */

export async function findUserByEmail(email: string): Promise<(DbUser & { company_name: string; company_code: string }) | null> {
  const normalized = email.trim().toLowerCase();
  const sb = await server();
  const { data, error } = await sb
    .from("profiles")
    .select(`
      id, full_name, email, role, worker_type, company_id, created_at,
      companies(name, company_code)
    `)
    .eq("email", normalized)
    .single();

  if (error || !data) return null;

  return {
    id: data.id,
    full_name: data.full_name,
    email: data.email,
    password_hash: "", // Supabase Auth manages passwords; not exposed via profiles
    role: data.role as Role,
    worker_type: (data.worker_type as WorkerTypeLower) ?? null,
    company_id: data.company_id,
    company_name: (data as any).companies?.name ?? "ARO",
    company_code: (data as any).companies?.company_code ?? "988573",
    created_at: new Date(data.created_at).toISOString(),
  };
}

export async function createUser(params: {
  fullName: string;
  email: string;
  password: string;
  role: Role;
  workerType: WorkerTypeLower | null;
  companyId: string;
}): Promise<DbUser> {
  const email = params.email.trim().toLowerCase();

  // Check if profile already exists
  const sb = await server();
  const { data: existing } = await sb
    .from("profiles")
    .select("id")
    .eq("email", email)
    .single();

  if (existing) {
    throw new ConflictError("An account with this email already exists.");
  }

  const workerType =
    params.role === "fleet_operator" ? params.workerType ?? "driver" : null;

  // Create the auth user via Supabase Auth (admin client so we can set password directly)
  const adminSb = admin();
  const { data: authData, error: authError } = await adminSb.auth.admin.createUser({
    email,
    password: params.password,
    email_confirm: true,
    user_metadata: {
      full_name: params.fullName.trim(),
      role: params.role,
      worker_type: workerType,
      company_id: params.companyId,
    },
  });

  if (authError || !authData.user) {
    throw new Error(authError?.message ?? "Unable to create account.");
  }

  // Insert the profile row
  const { data: profile, error: profileError } = await adminSb
    .from("profiles")
    .insert({
      id: authData.user.id,
      full_name: params.fullName.trim(),
      email,
      role: params.role,
      worker_type: workerType,
      company_id: params.companyId,
    })
    .select("id, full_name, email, role, worker_type, company_id, created_at")
    .single();

  if (profileError) {
    // Cleanup: delete the auth user if profile creation failed
    await adminSb.auth.admin.deleteUser(authData.user.id);
    throw profileError;
  }

  return {
    id: profile.id,
    full_name: profile.full_name,
    email: profile.email,
    password_hash: "",
    role: profile.role as Role,
    worker_type: (profile.worker_type as WorkerTypeLower) ?? null,
    company_id: profile.company_id,
    created_at: new Date(profile.created_at).toISOString(),
  };
}

/* ============================================================================
 * DRIVERS (public.drivers)
 * ============================================================================ */

export interface DriverRecord {
  id: string;
  user_id: string;
  full_name: string;
  email: string;
  status: "available" | "busy" | "off_duty";
  shift_status: "online" | "offline";
  avg_speed_kmh: number;
  current_lat: number;
  current_lng: number;
  company_id: string;
  created_at: string;
  updated_at: string;
}

export async function listDrivers(companyId: string): Promise<DriverRecord[]> {
  const sb = await server();
  const { data, error } = await sb
    .from("drivers")
    .select(`
      id, user_id, status, shift_status, avg_speed_kmh, current_lat, current_lng,
      company_id, created_at, updated_at,
      profiles(full_name, email)
    `)
    .eq("company_id", companyId)
    .order("created_at");

  if (error) throw error;

  return (data ?? []).map((r: any) => ({
    id: r.id,
    user_id: r.user_id,
    full_name: r.profiles?.full_name ?? "Driver",
    email: r.profiles?.email ?? "",
    status: r.status as "available" | "busy" | "off_duty",
    shift_status: r.shift_status as "online" | "offline",
    avg_speed_kmh: r.avg_speed_kmh ?? 30,
    current_lat: r.current_lat,
    current_lng: r.current_lng,
    company_id: r.company_id,
    created_at: new Date(r.created_at).toISOString(),
    updated_at: new Date(r.updated_at).toISOString(),
  }));
}

export async function getAvailableDrivers(companyId: string): Promise<DriverRecord[]> {
  const sb = await server();
  const { data, error } = await sb
    .from("drivers")
    .select(`
      id, user_id, status, shift_status, avg_speed_kmh, current_lat, current_lng,
      company_id, created_at, updated_at,
      profiles(full_name, email)
    `)
    .eq("company_id", companyId)
    .eq("status", "available")
    .eq("shift_status", "online")
    .order("created_at");

  if (error) throw error;

  return (data ?? []).map((r: any) => ({
    id: r.id,
    user_id: r.user_id,
    full_name: r.profiles?.full_name ?? "Driver",
    email: r.profiles?.email ?? "",
    status: r.status as "available" | "busy" | "off_duty",
    shift_status: r.shift_status as "online" | "offline",
    avg_speed_kmh: r.avg_speed_kmh ?? 30,
    current_lat: r.current_lat,
    current_lng: r.current_lng,
    company_id: r.company_id,
    created_at: new Date(r.created_at).toISOString(),
    updated_at: new Date(r.updated_at).toISOString(),
  }));
}

export async function updateDriverStatus(
  driverId: string,
  status: "available" | "busy" | "off_duty",
  updates: { current_lat?: number; current_lng?: number } = {}
): Promise<DriverRecord> {
  const sb = admin();
  const updateData: Record<string, unknown> = { status };

  if (updates.current_lat !== undefined) updateData.current_lat = updates.current_lat;
  if (updates.current_lng !== undefined) updateData.current_lng = updates.current_lng;
  updateData.updated_at = new Date().toISOString();

  const { data, error } = await sb
    .from("drivers")
    .update(updateData)
    .eq("id", driverId)
    .select(
      `id, user_id, status, shift_status, avg_speed_kmh, current_lat, current_lng,
       company_id, created_at, updated_at,
       profiles(full_name, email)`
    )
    .single();

  if (error) throw error;

  return {
    id: data.id,
    user_id: data.user_id,
    full_name: (data as any).profiles?.full_name ?? "Driver",
    email: (data as any).profiles?.email ?? "",
    status: data.status as "available" | "busy" | "off_duty",
    shift_status: data.shift_status as "online" | "offline",
    avg_speed_kmh: data.avg_speed_kmh ?? 30,
    current_lat: data.current_lat,
    current_lng: data.current_lng,
    company_id: data.company_id,
    created_at: new Date(data.created_at).toISOString(),
    updated_at: new Date(data.updated_at).toISOString(),
  };
}

/* ============================================================================
 * RELIEF REQUESTS (public.relief_requests) — replaces orders
 * ============================================================================ */

export interface ReliefRequestRecord {
  id: string;
  consumer_id: string;
  consumer_name?: string | null;
  company_id: string;
  assigned_driver_id: string | null;
  assigned_driver_name?: string | null;
  item_name: string;
  quantity: number;
  delivery_address: string;
  lat: number;
  lng: number;
  status: "pending" | "accepted" | "in_transit" | "delivered";
  distance_km?: number | null;
  estimated_duration_sec?: number | null;
  started_at?: string | null;
  delivered_at?: string | null;
  created_at: string;
}

export async function listReliefRequests(companyId: string): Promise<ReliefRequestRecord[]> {
  const sb = await server();
  const { data, error } = await sb
    .from("relief_requests")
    .select(`
      id, consumer_id, company_id, assigned_driver_id, item_name, quantity,
      delivery_address, lat, lng, status, distance_km, estimated_duration_sec,
      started_at, delivered_at, created_at,
      profiles!consumer_id(full_name),
      drivers!assigned_driver_id(full_name)
    `)
    .eq("company_id", companyId)
    .order("created_at", { ascending: false });

  if (error) throw error;

  return (data ?? []).map((r: any) => ({
    id: r.id,
    consumer_id: r.consumer_id,
    consumer_name: r.profiles?.full_name ?? "Consumer",
    company_id: r.company_id,
    assigned_driver_id: r.assigned_driver_id,
    assigned_driver_name: r.drivers?.full_name ?? null,
    item_name: r.item_name,
    quantity: r.quantity,
    delivery_address: r.delivery_address,
    lat: r.lat,
    lng: r.lng,
    status: r.status as "pending" | "accepted" | "in_transit" | "delivered",
    distance_km: r.distance_km,
    estimated_duration_sec: r.estimated_duration_sec,
    started_at: r.started_at ? new Date(r.started_at).toISOString() : null,
    delivered_at: r.delivered_at ? new Date(r.delivered_at).toISOString() : null,
    created_at: new Date(r.created_at).toISOString(),
  }));
}

export async function createReliefRequest(params: {
  consumerId: string;
  companyId: string;
  itemName: string;
  quantity: number;
  deliveryAddress: string;
  lat?: number;
  lng?: number;
}): Promise<ReliefRequestRecord> {
  if (params.quantity <= 0) {
    throw new ValidationError("Order quantity must be at least 1.");
  }
  if (!params.deliveryAddress.trim()) {
    throw new ValidationError("Delivery address is required.");
  }

  const destLat = params.lat ?? 47.4957;
  const destLng = params.lng ?? -121.7868;

  const sb = admin();
  const { data, error } = await sb
    .from("relief_requests")
    .insert({
      consumer_id: params.consumerId,
      company_id: params.companyId,
      item_name: params.itemName.trim(),
      quantity: params.quantity,
      delivery_address: params.deliveryAddress.trim(),
      lat: destLat,
      lng: destLng,
      status: "pending",
    })
    .select(
      `id, consumer_id, company_id, assigned_driver_id, item_name, quantity,
       delivery_address, lat, lng, status, distance_km, estimated_duration_sec,
       started_at, delivered_at, created_at`
    )
    .single();

  if (error) throw error;

  return {
    id: data.id,
    consumer_id: data.consumer_id,
    company_id: data.company_id,
    assigned_driver_id: data.assigned_driver_id,
    item_name: data.item_name,
    quantity: data.quantity,
    delivery_address: data.delivery_address,
    lat: data.lat,
    lng: data.lng,
    status: data.status as "pending" | "accepted" | "in_transit" | "delivered",
    distance_km: data.distance_km,
    estimated_duration_sec: data.estimated_duration_sec,
    started_at: data.started_at ? new Date(data.started_at).toISOString() : null,
    delivered_at: data.delivered_at ? new Date(data.delivered_at).toISOString() : null,
    created_at: new Date(data.created_at).toISOString(),
  };
}

export async function updateReliefRequest(params: {
  id: string;
  companyId: string;
  assignedDriverId?: string | null;
  status?: "pending" | "accepted" | "in_transit" | "delivered";
  distanceKm?: number | null;
  estimatedDurationSec?: number | null;
  startedAt?: string | null;
  deliveredAt?: string | null;
}): Promise<ReliefRequestRecord> {
  const sb = admin();

  const updateData: Record<string, unknown> = {};
  if (params.assignedDriverId !== undefined) updateData.assigned_driver_id = params.assignedDriverId;
  if (params.status !== undefined) updateData.status = params.status;
  if (params.distanceKm !== undefined) updateData.distance_km = params.distanceKm;
  if (params.estimatedDurationSec !== undefined) updateData.estimated_duration_sec = params.estimatedDurationSec;
  if (params.startedAt !== undefined) updateData.started_at = params.startedAt;
  if (params.deliveredAt !== undefined) updateData.delivered_at = params.deliveredAt;

  const { data, error } = await sb
    .from("relief_requests")
    .update(updateData)
    .eq("id", params.id)
    .eq("company_id", params.companyId)
    .select(
      `id, consumer_id, company_id, assigned_driver_id, item_name, quantity,
       delivery_address, lat, lng, status, distance_km, estimated_duration_sec,
       started_at, delivered_at, created_at`
    )
    .single();

  if (error) throw error;

  return {
    id: data.id,
    consumer_id: data.consumer_id,
    company_id: data.company_id,
    assigned_driver_id: data.assigned_driver_id,
    item_name: data.item_name,
    quantity: data.quantity,
    delivery_address: data.delivery_address,
    lat: data.lat,
    lng: data.lng,
    status: data.status as "pending" | "accepted" | "in_transit" | "delivered",
    distance_km: data.distance_km,
    estimated_duration_sec: data.estimated_duration_sec,
    started_at: data.started_at ? new Date(data.started_at).toISOString() : null,
    delivered_at: data.delivered_at ? new Date(data.delivered_at).toISOString() : null,
    created_at: new Date(data.created_at).toISOString(),
  };
}

/* ============================================================================
 * INVENTORY
 * ============================================================================ */

export async function listInventory(companyId: string): Promise<InventoryItem[]> {
  const sb = await server();
  const { data, error } = await sb
    .from("inventory_items")
    .select("*")
    .eq("company_id", companyId)
    .order("status", { ascending: false })
    .order("name");

  if (error) throw error;

  return (data ?? []).map((r) => ({
    id: r.id,
    company_id: r.company_id,
    name: r.name,
    category: r.category,
    quantity: r.quantity,
    min_threshold: r.min_threshold,
    status: computeInventoryStatus(r.quantity, r.min_threshold),
    updated_at: new Date(r.updated_at).toISOString(),
  }));
}

export async function upsertInventoryItem(params: {
  companyId: string;
  name: string;
  category: string;
  quantity: number;
  minThreshold: number;
}): Promise<InventoryItem> {
  const status = computeInventoryStatus(params.quantity, params.minThreshold);

  const sb = admin();
  const { data, error } = await sb
    .from("inventory_items")
    .upsert(
      {
        company_id: params.companyId,
        name: params.name.trim(),
        category: params.category.trim(),
        quantity: params.quantity,
        min_threshold: params.minThreshold,
        status,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "company_id, name" }
    )
    .select()
    .single();

  if (error) throw error;

  return {
    id: data.id,
    company_id: data.company_id,
    name: data.name,
    category: data.category,
    quantity: data.quantity,
    min_threshold: data.min_threshold,
    status: computeInventoryStatus(data.quantity, data.min_threshold),
    updated_at: new Date(data.updated_at).toISOString(),
  };
}

export async function updateInventoryItem(params: {
  id: string;
  companyId: string;
  quantity?: number;
  minThreshold?: number;
  category?: string;
}): Promise<InventoryItem> {
  const sb = admin();

  const currentRes = await sb
    .from("inventory_items")
    .select("*")
    .eq("id", params.id)
    .eq("company_id", params.companyId)
    .single();

  if (currentRes.error || !currentRes.data) throw new NotFoundError("Inventory item not found.");

  const curr = currentRes.data;
  const nextQty = params.quantity ?? curr.quantity;
  const nextThr = params.minThreshold ?? curr.min_threshold;
  const nextCat = params.category ?? curr.category;
  const status = computeInventoryStatus(nextQty, nextThr);

  const { data, error } = await sb
    .from("inventory_items")
    .update({ quantity: nextQty, min_threshold: nextThr, category: nextCat, status, updated_at: new Date().toISOString() })
    .eq("id", params.id)
    .eq("company_id", params.companyId)
    .select()
    .single();

  if (error) throw error;

  return {
    id: data.id,
    company_id: data.company_id,
    name: data.name,
    category: data.category,
    quantity: data.quantity,
    min_threshold: data.min_threshold,
    status: computeInventoryStatus(data.quantity, data.min_threshold),
    updated_at: new Date(data.updated_at).toISOString(),
  };
}

export async function deductStockForItem(
  companyId: string,
  itemName: string,
  qtyToDeduct: number
): Promise<InventoryItem | null> {
  const items = await listInventory(companyId);
  const match = items.find((i) => i.name.toLowerCase() === itemName.toLowerCase());
  if (!match) return null;
  if (match.quantity < qtyToDeduct) {
    throw new ConflictError(
      `Insufficient stock for "${match.name}". Available: ${match.quantity}, requested: ${qtyToDeduct}.`
    );
  }
  return updateInventoryItem({
    id: match.id,
    companyId,
    quantity: match.quantity - qtyToDeduct,
  });
}

/* ============================================================================
 * TASKS
 * ============================================================================ */

export async function listTasks(companyId: string): Promise<TaskRecord[]> {
  const sb = await server();
  const { data, error } = await sb
    .from("tasks")
    .select(`
      id, company_id, assigned_worker_id, worker_type, title, description,
      priority, status, due_at, created_at,
      profiles!assigned_worker_id(full_name)
    `)
    .eq("company_id", companyId)
    .order("created_at", { ascending: false });

  if (error) throw error;

  return (data ?? []).map((r: any) => ({
    id: r.id,
    company_id: r.company_id,
    assigned_worker_id: r.assigned_worker_id,
    assigned_worker_name: r.profiles?.full_name ?? null,
    worker_type: r.worker_type as WorkerTypeLower,
    title: r.title,
    description: r.description,
    priority: r.priority as TaskPriority,
    status: r.status as TaskStatus,
    due_at: r.due_at ? new Date(r.due_at).toISOString() : null,
    created_at: new Date(r.created_at).toISOString(),
  }));
}

export async function createTask(params: {
  companyId: string;
  assignedWorkerId: string | null;
  workerType: WorkerTypeLower;
  title: string;
  description: string;
  priority: TaskPriority;
  status?: TaskStatus;
}): Promise<TaskRecord> {
  const status: TaskStatus = params.status ?? (params.assignedWorkerId ? "In Progress" : "Open");

  const sb = admin();
  const { data, error } = await sb
    .from("tasks")
    .insert({
      company_id: params.companyId,
      assigned_worker_id: params.assignedWorkerId,
      worker_type: params.workerType,
      title: params.title.trim(),
      description: params.description.trim(),
      priority: params.priority,
      status,
      due_at: new Date(Date.now() + 6 * 3600_000).toISOString(),
    })
    .select(
      `id, company_id, assigned_worker_id, worker_type, title, description,
       priority, status, due_at, created_at,
       profiles!assigned_worker_id(full_name)`
    )
    .single();

  if (error) throw error;

  return {
    id: data.id,
    company_id: data.company_id,
    assigned_worker_id: data.assigned_worker_id,
    assigned_worker_name: (data as any).profiles?.full_name ?? null,
    worker_type: data.worker_type as WorkerTypeLower,
    title: data.title,
    description: data.description,
    priority: data.priority as TaskPriority,
    status: data.status as TaskStatus,
    due_at: data.due_at ? new Date(data.due_at).toISOString() : null,
    created_at: new Date(data.created_at).toISOString(),
  };
}

export async function updateTaskStatus(params: {
  id: string;
  companyId: string;
  status: TaskStatus;
  assignedWorkerId?: string | null;
}): Promise<TaskRecord> {
  const sb = admin();
  const { data, error } = await sb
    .from("tasks")
    .update({
      status: params.status,
      assigned_worker_id: params.assignedWorkerId ?? null,
    })
    .eq("id", params.id)
    .eq("company_id", params.companyId)
    .select(
      `id, company_id, assigned_worker_id, worker_type, title, description,
       priority, status, due_at, created_at,
       profiles!assigned_worker_id(full_name)`
    )
    .single();

  if (error) throw error;

  return {
    id: data.id,
    company_id: data.company_id,
    assigned_worker_id: data.assigned_worker_id,
    assigned_worker_name: (data as any).profiles?.full_name ?? null,
    worker_type: data.worker_type as WorkerTypeLower,
    title: data.title,
    description: data.description,
    priority: data.priority as TaskPriority,
    status: data.status as TaskStatus,
    due_at: data.due_at ? new Date(data.due_at).toISOString() : null,
    created_at: new Date(data.created_at).toISOString(),
  };
}

/* ============================================================================
 * FLEET VEHICLES
 * ============================================================================ */

export async function listFleet(companyId: string): Promise<FleetVehicle[]> {
  const sb = await server();
  const { data, error } = await sb
    .from("fleet_vehicles")
    .select(`
      id, company_id, driver_id, vehicle_code, status, health_pct,
      current_lat, current_lng, last_service_date,
      profiles!driver_id(full_name)
    `)
    .eq("company_id", companyId)
    .order("vehicle_code");

  if (error) throw error;

  return (data ?? []).map((r: any) => ({
    id: r.id,
    company_id: r.company_id,
    driver_id: r.driver_id,
    driver_name: r.profiles?.full_name ?? null,
    vehicle_code: r.vehicle_code,
    status: r.status as VehicleStatus,
    health_pct: r.health_pct,
    current_lat: r.current_lat,
    current_lng: r.current_lng,
    last_service_date: r.last_service_date ? String(r.last_service_date).slice(0, 10) : null,
  }));
}

export async function updateVehicle(params: {
  id: string;
  companyId: string;
  status: VehicleStatus;
  repairNote?: string;
}): Promise<FleetVehicle> {
  const today = new Date().toISOString().slice(0, 10);

  const sb = admin();
  const { data, error } = await sb
    .from("fleet_vehicles")
    .update({
      status: params.status,
      last_service_date: params.status === "Active" ? today : undefined,
    })
    .eq("id", params.id)
    .eq("company_id", params.companyId)
    .select(
      `id, company_id, driver_id, vehicle_code, status, health_pct,
       current_lat, current_lng, last_service_date,
       profiles!driver_id(full_name)`
    )
    .single();

  if (error) throw error;

  if (params.repairNote?.trim()) {
    await createNotification({
      companyId: params.companyId,
      targetRole: "volunteer_donor",
      title: `Fleet Update: ${data.vehicle_code} → ${params.status}`,
      message: params.repairNote.trim(),
      severity: params.status === "In Maintenance" ? "warning" : "info",
    });
  }

  return {
    id: data.id,
    company_id: data.company_id,
    driver_id: data.driver_id,
    driver_name: (data as any).profiles?.full_name ?? null,
    vehicle_code: data.vehicle_code,
    status: data.status as VehicleStatus,
    health_pct: data.health_pct,
    current_lat: data.current_lat,
    current_lng: data.current_lng,
    last_service_date: data.last_service_date ? String(data.last_service_date).slice(0, 10) : null,
  };
}

/* ============================================================================
 * WORKERS WITH AVAILABILITY
 * ============================================================================ */

export async function listWorkersWithAvailability(companyId: string): Promise<WorkerSummary[]> {
  const sb = await server();
  const { data, error } = await sb
    .from("profiles")
    .select(`
      id, full_name, email, worker_type, role,
      drivers(status, shift_status)
    `)
    .eq("company_id", companyId)
    .eq("role", "fleet_operator");

  if (error) throw error;

  return (data ?? []).map((r: any) => {
    const driver = r.drivers?.[0];
    const isBusy = driver?.status === "busy";
    return {
      id: r.id,
      full_name: r.full_name,
      email: r.email,
      worker_type: (r.worker_type || "driver") as WorkerTypeLower,
      is_online: driver?.shift_status === "online",
      is_busy: isBusy,
      active_assignment_label: isBusy ? "Active delivery" : null,
    };
  });
}

/* ============================================================================
 * NOTIFICATIONS
 * ============================================================================ */

export async function createNotification(params: {
  companyId: string;
  userId?: string | null;
  targetRole: NotificationTargetRole;
  title: string;
  message: string;
  severity: NotificationSeverity;
}): Promise<NotificationRecord> {
  const sb = admin();
  const { data, error } = await sb
    .from("notifications")
    .insert({
      company_id: params.companyId,
      user_id: params.userId ?? null,
      target_role: params.targetRole,
      title: params.title,
      message: params.message,
      severity: params.severity,
    })
    .select()
    .single();

  if (error) throw error;

  return {
    id: data.id,
    company_id: data.company_id,
    user_id: data.user_id,
    target_role: data.target_role,
    title: data.title,
    message: data.message,
    severity: data.severity,
    is_read: data.is_read,
    created_at: new Date(data.created_at).toISOString(),
  };
}

export async function listScopedNotifications(
  companyId: string,
  role: Role,
  userId: string
): Promise<NotificationRecord[]> {
  const sb = await server();
  const { data, error } = await sb
    .from("notifications")
    .select("*")
    .eq("company_id", companyId)
    .or(`target_role.eq.${role},target_role.eq.all`)
    .is("user_id", null)
    .or(`user_id.eq.${userId}`)
    .order("created_at", { ascending: false })
    .limit(30);

  if (error) throw error;

  return (data ?? []).map((r) => ({
    id: r.id,
    company_id: r.company_id,
    user_id: r.user_id,
    target_role: r.target_role,
    title: r.title,
    message: r.message,
    severity: r.severity,
    is_read: r.is_read,
    created_at: new Date(r.created_at).toISOString(),
  }));
}

export async function markNotificationRead(id: string, companyId: string): Promise<void> {
  const sb = admin();
  await sb.from("notifications").update({ is_read: true }).eq("id", id).eq("company_id", companyId);
}

export async function markAllNotificationsRead(companyId: string, role: Role, userId: string): Promise<void> {
  const sb = admin();
  await sb
    .from("notifications")
    .update({ is_read: true })
    .eq("company_id", companyId)
    .or(`target_role.eq.${role},target_role.eq.all`)
    .is("user_id", null)
    .or(`user_id.eq.${userId}`);
}

/* ============================================================================
 * API MODE STATUS
 * ============================================================================ */

export async function getApiModeStatus(): Promise<ApiModeStatus> {
  return {
    database: isSupabaseConfigured ? "postgres" : "demo",
    weather: "demo",
    gemini: "demo",
    maps: "demo",
    awsSync: "demo",
  };
}
