import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type {
  FleetVehicle,
  OnboardingInvite,
  OrderRecord,
  WorkerTypeLower,
} from "@/types/domain";

export interface ExtendedState {
  driverOnline: Record<string, boolean>; // userId -> online
  invites: OnboardingInvite[];
  fleetSeededForCompany: Record<string, boolean>;
  customTrucks: FleetVehicle[];
  orderMeta: Record<
    string,
    {
      assigned_vehicle_id?: string | null;
      assigned_vehicle_code?: string | null;
      distance_km?: number | null;
      eta_minutes?: number | null;
      queue_reason?: string | null;
      dispatched_at?: string | null;
      arrived_at?: string | null;
      accepted_at?: string | null;
      returning_until?: string | null;
    }
  >;
  vehicleMeta: Record<
    string,
    {
      health_pct?: number;
      returning_until?: string | null;
      override_status?: FleetVehicle["status"];
    }
  >;
  csvDatasets: Record<string, Record<string, string>[]>; // companyId -> parsed rows
}

const IS_SERVERLESS = Boolean(
  process.env.VERCEL ||
    process.env.AWS_LAMBDA_FUNCTION_NAME ||
    process.env.AWS_EXECUTION_ENV ||
    process.env.AMPLIFY_MONOREPO_APP_ROOT
);
const STATE_DIR = IS_SERVERLESS
  ? path.join(os.tmpdir(), "aro-data")
  : path.join(process.cwd(), ".data");
const STATE_PATH = path.join(STATE_DIR, "aro-lifecycle.json");

declare global {
  // eslint-disable-next-line no-var
  var __aroLifecycleState: ExtendedState | undefined;
}

function defaultState(): ExtendedState {
  return {
    driverOnline: {
      "usr-demo-driver": true,
    },
    invites: [],
    fleetSeededForCompany: {},
    customTrucks: [],
    orderMeta: {},
    vehicleMeta: {},
    csvDatasets: {},
  };
}

export function readLifecycleState(): ExtendedState {
  if (globalThis.__aroLifecycleState && IS_SERVERLESS) {
    return globalThis.__aroLifecycleState;
  }
  try {
    if (!fs.existsSync(STATE_PATH)) {
      fs.mkdirSync(STATE_DIR, { recursive: true });
      const init = defaultState();
      fs.writeFileSync(STATE_PATH, JSON.stringify(init, null, 2), "utf8");
      globalThis.__aroLifecycleState = init;
      return init;
    }
    const parsed = JSON.parse(fs.readFileSync(STATE_PATH, "utf8")) as ExtendedState;
    globalThis.__aroLifecycleState = parsed;
    return parsed;
  } catch {
    const fallback = globalThis.__aroLifecycleState ?? defaultState();
    globalThis.__aroLifecycleState = fallback;
    return fallback;
  }
}

export function writeLifecycleState(state: ExtendedState) {
  globalThis.__aroLifecycleState = state;
  try {
    fs.mkdirSync(STATE_DIR, { recursive: true });
    fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2), "utf8");
  } catch {
    // Ignore storage issues; in-memory state stays updated
  }
}

export function getDefaultFiveTrucks(companyId: string): FleetVehicle[] {
  return [1, 2, 3, 4, 5].map((num) => ({
    id: `trk-${companyId}-0${num}`,
    company_id: companyId,
    driver_id: null,
    driver_name: null,
    vehicle_code: `ARO-TRK-0${num}`,
    status: num === 5 ? "Maintenance Required" : "Available",
    health_pct: num === 5 ? 64 : 92 + (num % 3) * 2,
    current_lat: 47.4167,
    current_lng: -122.2448,
    last_service_date: num === 5 ? "2026-10-12" : "2026-12-01",
    returning_until: null,
  }));
}

export function mergeFleetWithFiveTrucks(
  companyId: string,
  baseFleet: FleetVehicle[]
): FleetVehicle[] {
  const state = readLifecycleState();
  const now = Date.now();
  let dirty = false;

  const existingCodes = new Set(baseFleet.map((v) => v.vehicle_code));
  const merged: FleetVehicle[] = [...baseFleet];

  for (const truck of getDefaultFiveTrucks(companyId)) {
    if (!existingCodes.has(truck.vehicle_code)) {
      merged.push(truck);
      existingCodes.add(truck.vehicle_code);
    }
  }
  for (const truck of state.customTrucks.filter((t) => t.company_id === companyId)) {
    if (!existingCodes.has(truck.vehicle_code)) {
      merged.push(truck);
      existingCodes.add(truck.vehicle_code);
    }
  }

  const normalized = merged.map((v) => {
    const meta = state.vehicleMeta[v.id];
    let status: FleetVehicle["status"] = meta?.override_status || v.status;
    // Normalize legacy status strings
    if (status === "Active" || status === "Idle") status = "Available";
    if (status === "In Maintenance") status = "Maintenance Required";

    let returningUntil = meta?.returning_until || null;
    if (status === "Returning" && returningUntil) {
      if (new Date(returningUntil).getTime() <= now) {
        status = "Available";
        returningUntil = null;
        state.vehicleMeta[v.id] = {
          ...meta,
          override_status: "Available",
          returning_until: null,
        };
        dirty = true;
      }
    }

    return {
      ...v,
      status,
      health_pct: meta?.health_pct ?? v.health_pct ?? (status === "Maintenance Required" ? 64 : 95),
      returning_until: returningUntil,
    };
  });

  if (dirty) writeLifecycleState(state);
  return normalized.sort((a, b) => a.vehicle_code.localeCompare(b.vehicle_code));
}

export function enrichOrder(order: OrderRecord): OrderRecord {
  const state = readLifecycleState();
  const meta = state.orderMeta[order.id];
  if (!meta) return order;
  return {
    ...order,
    assigned_vehicle_id: meta.assigned_vehicle_id ?? order.assigned_vehicle_id,
    assigned_vehicle_code: meta.assigned_vehicle_code ?? order.assigned_vehicle_code,
    distance_km: meta.distance_km ?? order.distance_km,
    eta_minutes: meta.eta_minutes ?? order.eta_minutes,
    queue_reason: meta.queue_reason ?? order.queue_reason,
    dispatched_at: meta.dispatched_at ?? order.dispatched_at,
    arrived_at: meta.arrived_at ?? order.arrived_at,
    accepted_at: meta.accepted_at ?? order.accepted_at,
    returning_until: meta.returning_until ?? order.returning_until,
  };
}

export function isDriverOnline(userId: string): boolean {
  const state = readLifecycleState();
  return state.driverOnline[userId] !== false; // default true for demo ease
}

export function setDriverOnline(userId: string, online: boolean): boolean {
  const state = readLifecycleState();
  state.driverOnline[userId] = online;
  writeLifecycleState(state);
  return online;
}

export function addOnboardingInvite(params: {
  companyId: string;
  fullName: string;
  email: string;
  workerType: WorkerTypeLower;
  orgCode: string;
}): OnboardingInvite {
  const state = readLifecycleState();
  const existing = state.invites.find(
    (i) => i.company_id === params.companyId && i.email.toLowerCase() === params.email.toLowerCase()
  );
  if (existing) return existing;

  const invite: OnboardingInvite = {
    id: `inv-${crypto.randomUUID().slice(0, 8)}`,
    company_id: params.companyId,
    full_name: params.fullName,
    email: params.email.toLowerCase(),
    worker_type: params.workerType,
    org_code: params.orgCode,
    status: "Pending",
    created_at: new Date().toISOString(),
  };
  state.invites.unshift(invite);
  writeLifecycleState(state);
  return invite;
}

export function listOnboardingInvites(companyId: string): OnboardingInvite[] {
  return readLifecycleState().invites.filter((i) => i.company_id === companyId);
}

export function addCustomTruck(params: {
  companyId: string;
  vehicleCode: string;
  healthPct?: number;
  status?: FleetVehicle["status"];
}): FleetVehicle {
  const state = readLifecycleState();
  const code = params.vehicleCode.trim().toUpperCase();
  const existing = state.customTrucks.find(
    (t) => t.company_id === params.companyId && t.vehicle_code === code
  );
  if (existing) {
    existing.health_pct = params.healthPct ?? existing.health_pct;
    existing.status = params.status ?? existing.status;
    writeLifecycleState(state);
    return existing;
  }

  const truck: FleetVehicle = {
    id: `trk-${crypto.randomUUID().slice(0, 8)}`,
    company_id: params.companyId,
    driver_id: null,
    driver_name: null,
    vehicle_code: code,
    status: params.status || "Available",
    health_pct: params.healthPct ?? 96,
    current_lat: 47.4167,
    current_lng: -122.2448,
    last_service_date: new Date().toISOString().slice(0, 10),
    returning_until: null,
  };
  state.customTrucks.push(truck);
  writeLifecycleState(state);
  return truck;
}

export function computeEtaMinutesAt30Kmh(distanceKm: number): number {
  return Math.max(2, Math.round((distanceKm / 30) * 60));
}

export function formatApproxEta(distanceKm: number): string {
  const mins = computeEtaMinutesAt30Kmh(distanceKm);
  return `~${mins} mins (avg 30 km/h)`;
}

export function parseCsvRows(csvText: string): Record<string, string>[] {
  const lines = csvText
    .replace(/\r/g, "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const splitLine = (line: string) =>
    line.split(",").map((cell) => cell.trim().replace(/^"|"$/g, ""));

  const headers = splitLine(lines[0]).map((h) => h.toLowerCase().replace(/\s+/g, "_"));
  return lines.slice(1).map((line) => {
    const vals = splitLine(line);
    const row: Record<string, string> = {};
    headers.forEach((h, i) => {
      row[h] = vals[i] ?? "";
    });
    return row;
  });
}
