import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getPgPool, isPostgresAvailable } from "@/lib/db";
import { isAwsSyncLive } from "@/lib/services/aws-sync";
import { isGeminiLive } from "@/lib/services/gemini";
import { isMapsLive } from "@/lib/services/maps";
import { isWeatherLive } from "@/lib/services/weather";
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

interface LocalStore {
  companies: Company[];
  users: DbUser[];
  inventory_items: InventoryItem[];
  orders: OrderRecord[];
  tasks: TaskRecord[];
  fleet_vehicles: FleetVehicle[];
  notifications: NotificationRecord[];
}

const STORE_DIR = path.join(process.cwd(), ".data");
const STORE_PATH = path.join(STORE_DIR, "ags-store.json");

function buildInitialStore(): LocalStore {
  const now = new Date().toISOString();
  const agsId = "comp-ags-988573";
  const hash = bcrypt.hashSync("GoodsRun!2026", 8);

  const uDriver = "usr-demo-driver";
  const uMaint = "usr-demo-maintainer";
  const uDist = "usr-demo-distributor";
  const uCons = "usr-demo-consumer";
  const uSupp = "usr-demo-supplier";

  return {
    companies: [
      { id: agsId, name: "AGS", company_code: "988573", created_at: now },
    ],
    users: [
      {
        id: uDriver,
        full_name: "Elena Vance",
        email: "driver.demo@amazongoods.io",
        password_hash: hash,
        role: "worker",
        worker_type: "driver",
        company_id: agsId,
        created_at: now,
      },
      {
        id: uMaint,
        full_name: "Marcus Sterling",
        email: "maintainer.demo@amazongoods.io",
        password_hash: hash,
        role: "worker",
        worker_type: "maintainer",
        company_id: agsId,
        created_at: now,
      },
      {
        id: uDist,
        full_name: "Priya Nair",
        email: "distributor.demo@amazongoods.io",
        password_hash: hash,
        role: "worker",
        worker_type: "distributor",
        company_id: agsId,
        created_at: now,
      },
      {
        id: uCons,
        full_name: "Daniel Brooks",
        email: "consumer.demo@amazongoods.io",
        password_hash: hash,
        role: "consumer",
        worker_type: null,
        company_id: agsId,
        created_at: now,
      },
      {
        id: uSupp,
        full_name: "Hannah Lindqvist",
        email: "supplier.demo@amazongoods.io",
        password_hash: hash,
        role: "supplier",
        worker_type: null,
        company_id: agsId,
        created_at: now,
      },
    ],
    inventory_items: [
      {
        id: "inv-1",
        company_id: agsId,
        name: "Thermal Blanket Bundle (12-pack)",
        category: "Thermal Gear",
        quantity: 140,
        min_threshold: 30,
        status: "In Stock",
        updated_at: now,
      },
      {
        id: "inv-2",
        company_id: agsId,
        name: "Emergency Shelter Heating Kit",
        category: "Heating",
        quantity: 18,
        min_threshold: 25,
        status: "Low Stock",
        updated_at: now,
      },
      {
        id: "inv-3",
        company_id: agsId,
        name: "Insulated Winter Supply Bucket",
        category: "Core Buckets",
        quantity: 95,
        min_threshold: 20,
        status: "In Stock",
        updated_at: now,
      },
      {
        id: "inv-4",
        company_id: agsId,
        name: "Heavy-Duty Tire Chain Set",
        category: "Fleet Safety",
        quantity: 11,
        min_threshold: 15,
        status: "Low Stock",
        updated_at: now,
      },
      {
        id: "inv-5",
        company_id: agsId,
        name: "Arctic First-Aid Trauma Pack",
        category: "Medical",
        quantity: 62,
        min_threshold: 15,
        status: "In Stock",
        updated_at: now,
      },
      {
        id: "inv-6",
        company_id: agsId,
        name: "Portable Solar Lantern Crate",
        category: "Power & Light",
        quantity: 0,
        min_threshold: 12,
        status: "Out of Stock",
        updated_at: now,
      },
    ],
    orders: [
      {
        id: "ord-1001",
        consumer_id: uCons,
        company_id: agsId,
        assigned_worker_id: uDriver,
        item_name: "Thermal Blanket Bundle (12-pack)",
        quantity: 4,
        delivery_address: "410 Alpine Ridge Rd, North Bend, WA",
        lat: 47.4957,
        lng: -121.7868,
        status: "In Transit",
        eta: "28 mins",
        created_at: new Date(Date.now() - 45 * 60_000).toISOString(),
      },
      {
        id: "ord-1002",
        consumer_id: uCons,
        company_id: agsId,
        assigned_worker_id: null,
        item_name: "Insulated Winter Supply Bucket",
        quantity: 2,
        delivery_address: "1250 Pinecrest Way, Snoqualmie, WA",
        lat: 47.5287,
        lng: -121.8254,
        status: "Pending",
        eta: "Pending dispatch",
        created_at: new Date(Date.now() - 18 * 60_000).toISOString(),
      },
      {
        id: "ord-1003",
        consumer_id: uCons,
        company_id: agsId,
        assigned_worker_id: uDriver,
        item_name: "Arctic First-Aid Trauma Pack",
        quantity: 3,
        delivery_address: "88 Glacier View Ct, Issaquah, WA",
        lat: 47.5301,
        lng: -122.0326,
        status: "Delivered",
        eta: "Delivered",
        created_at: new Date(Date.now() - 240 * 60_000).toISOString(),
      },
    ],
    tasks: [
      {
        id: "tsk-2001",
        company_id: agsId,
        assigned_worker_id: uMaint,
        worker_type: "maintainer",
        title: "Service Heater Core & Chains on AGS-VAN-208",
        description:
          "Inspect auxiliary cabin heater valve, coolant freeze point, and mount reinforced snow chains.",
        priority: "Critical",
        status: "In Progress",
        due_at: new Date(Date.now() + 4 * 3600_000).toISOString(),
        created_at: now,
      },
      {
        id: "tsk-2002",
        company_id: agsId,
        assigned_worker_id: uDist,
        worker_type: "distributor",
        title: "Stage Outbound Crate #B-88 (Heating Kits)",
        description:
          "Verify seal tags and load emergency shelter kits into Lane 4 for evening convoy pickup.",
        priority: "High",
        status: "Open",
        due_at: new Date(Date.now() + 6 * 3600_000).toISOString(),
        created_at: now,
      },
    ],
    fleet_vehicles: [
      {
        id: "flt-104",
        company_id: agsId,
        driver_id: uDriver,
        vehicle_code: "AGS-TRK-104",
        status: "Active",
        current_lat: 47.428,
        current_lng: -121.416,
        last_service_date: "2026-11-28",
      },
      {
        id: "flt-208",
        company_id: agsId,
        driver_id: null,
        vehicle_code: "AGS-VAN-208",
        status: "In Maintenance",
        current_lat: 47.6101,
        current_lng: -122.2015,
        last_service_date: "2026-10-14",
      },
      {
        id: "flt-312",
        company_id: agsId,
        driver_id: null,
        vehicle_code: "AGS-SPR-312",
        status: "Idle",
        current_lat: 47.6588,
        current_lng: -122.313,
        last_service_date: "2026-12-03",
      },
    ],
    notifications: [
      {
        id: "ntf-1",
        company_id: agsId,
        user_id: null,
        target_role: "supplier",
        title: "Low-Stock Escalation: Heating Kits",
        message:
          "Emergency Shelter Heating Kit dropped to 18 units (threshold: 25). Reorder advised before storm peak.",
        severity: "critical",
        is_read: false,
        created_at: new Date(Date.now() - 25 * 60_000).toISOString(),
      },
      {
        id: "ntf-2",
        company_id: agsId,
        user_id: null,
        target_role: "supplier",
        title: "Out of Stock: Portable Solar Lantern Crate",
        message:
          "Zero units available in AGS depot. Restock dispatch recommended.",
        severity: "warning",
        is_read: false,
        created_at: new Date(Date.now() - 50 * 60_000).toISOString(),
      },
      {
        id: "ntf-3",
        company_id: agsId,
        user_id: null,
        target_role: "worker",
        title: "Black-Ice Advisory on I-90 East",
        message:
          "Surface temperatures dropping to -4°C near Snoqualmie Pass. Use AI Winter Rerouting before departure.",
        severity: "warning",
        is_read: false,
        created_at: new Date(Date.now() - 12 * 60_000).toISOString(),
      },
      {
        id: "ntf-4",
        company_id: agsId,
        user_id: null,
        target_role: "consumer",
        title: "Order En Route — ETA 28 mins",
        message:
          "Your Thermal Blanket Bundle (12-pack) is actively moving via AGS-TRK-104.",
        severity: "info",
        is_read: false,
        created_at: new Date(Date.now() - 10 * 60_000).toISOString(),
      },
    ],
  };
}

function readLocalStore(): LocalStore {
  try {
    if (!fs.existsSync(STORE_PATH)) {
      fs.mkdirSync(STORE_DIR, { recursive: true });
      const initial = buildInitialStore();
      fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), "utf8");
      return initial;
    }
    const raw = fs.readFileSync(STORE_PATH, "utf8");
    return JSON.parse(raw) as LocalStore;
  } catch {
    return buildInitialStore();
  }
}

function writeLocalStore(store: LocalStore) {
  try {
    fs.mkdirSync(STORE_DIR, { recursive: true });
    fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), "utf8");
  } catch {
    // Ignore read-only filesystem edge cases
  }
}

export async function getApiModeStatus(): Promise<ApiModeStatus> {
  const pgOk = await isPostgresAvailable();
  return {
    database: pgOk ? "postgres" : "demo",
    weather: isWeatherLive() ? "live" : "demo",
    gemini: isGeminiLive() ? "live" : "demo",
    maps: isMapsLive() ? "live" : "demo",
    awsSync: isAwsSyncLive() ? "live" : "demo",
  };
}

/* ============================================================================
 * COMPANIES
 * ============================================================================ */

export async function listPublicCompanies(): Promise<PublicCompany[]> {
  if (await isPostgresAvailable()) {
    const pool = getPgPool()!;
    const { rows } = await pool.query(
      "select id, name, created_at from companies order by case when company_code = '988573' then 0 else 1 end, name asc"
    );
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      created_at: new Date(r.created_at).toISOString(),
    }));
  }

  const store = readLocalStore();
  return [...store.companies]
    .sort((a, b) => (a.company_code === "988573" ? -1 : b.company_code === "988573" ? 1 : a.name.localeCompare(b.name)))
    .map(({ id, name, created_at }) => ({ id, name, created_at }));
}

export async function findCompanyById(id: string): Promise<Company | null> {
  if (await isPostgresAvailable()) {
    const pool = getPgPool()!;
    const { rows } = await pool.query(
      "select id, name, company_code, created_at from companies where id = $1 limit 1",
      [id]
    );
    if (!rows[0]) return null;
    return {
      id: rows[0].id,
      name: rows[0].name,
      company_code: rows[0].company_code,
      created_at: new Date(rows[0].created_at).toISOString(),
    };
  }
  const store = readLocalStore();
  return store.companies.find((c) => c.id === id) ?? null;
}

export async function findCompanyByCode(code: string): Promise<Company | null> {
  const normalized = code.trim();
  if (await isPostgresAvailable()) {
    const pool = getPgPool()!;
    const { rows } = await pool.query(
      "select id, name, company_code, created_at from companies where company_code = $1 limit 1",
      [normalized]
    );
    if (!rows[0]) return null;
    return {
      id: rows[0].id,
      name: rows[0].name,
      company_code: rows[0].company_code,
      created_at: new Date(rows[0].created_at).toISOString(),
    };
  }
  const store = readLocalStore();
  return store.companies.find((c) => c.company_code === normalized) ?? null;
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

  if (await isPostgresAvailable()) {
    const pool = getPgPool()!;
    try {
      const { rows } = await pool.query(
        "insert into companies (name, company_code) values ($1, $2) returning id, name, company_code, created_at",
        [cleanName, cleanCode]
      );
      return {
        id: rows[0].id,
        name: rows[0].name,
        company_code: rows[0].company_code,
        created_at: new Date(rows[0].created_at).toISOString(),
      };
    } catch (err: unknown) {
      const pgErr = err as { code?: string };
      if (pgErr?.code === "23505") {
        throw new ConflictError("A company with that name or 6-digit code already exists.");
      }
      throw err;
    }
  }

  const store = readLocalStore();
  if (store.companies.some((c) => c.name.toLowerCase() === cleanName.toLowerCase())) {
    throw new ConflictError("A company with that name already exists.");
  }
  if (store.companies.some((c) => c.company_code === cleanCode)) {
    throw new ConflictError("That 6-digit company code is already taken.");
  }

  const created: Company = {
    id: `comp-${crypto.randomUUID()}`,
    name: cleanName,
    company_code: cleanCode,
    created_at: new Date().toISOString(),
  };
  store.companies.push(created);

  // Seed starter winter item for newly onboarded companies so Consumer/Supplier views aren't blank
  store.inventory_items.push({
    id: `inv-${crypto.randomUUID()}`,
    company_id: created.id,
    name: "Thermal Blanket Bundle (12-pack)",
    category: "Thermal Gear",
    quantity: 40,
    min_threshold: 15,
    status: "In Stock",
    updated_at: created.created_at,
  });

  writeLocalStore(store);
  return created;
}

/* ============================================================================
 * USERS & AUTH
 * ============================================================================ */

export async function findUserByEmail(email: string): Promise<(DbUser & { company_name: string; company_code: string }) | null> {
  const normalized = email.trim().toLowerCase();
  if (await isPostgresAvailable()) {
    const pool = getPgPool()!;
    const { rows } = await pool.query(
      `select u.id, u.full_name, u.email, u.password_hash, u.role, u.worker_type, u.company_id, u.created_at,
              c.name as company_name, c.company_code
       from users u
       join companies c on c.id = u.company_id
       where lower(u.email) = $1
       limit 1`,
      [normalized]
    );
    if (!rows[0]) return null;
    return {
      ...rows[0],
      created_at: new Date(rows[0].created_at).toISOString(),
    };
  }

  const store = readLocalStore();
  const user = store.users.find((u) => u.email.toLowerCase() === normalized);
  if (!user) return null;
  const company = store.companies.find((c) => c.id === user.company_id);
  return {
    ...user,
    company_name: company?.name ?? "AGS",
    company_code: company?.company_code ?? "988573",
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
  const passwordHash = await bcrypt.hash(params.password, 10);
  const workerType = params.role === "worker" ? params.workerType ?? "driver" : null;

  if (await isPostgresAvailable()) {
    const pool = getPgPool()!;
    try {
      const { rows } = await pool.query(
        `insert into users (full_name, email, password_hash, role, worker_type, company_id)
         values ($1, $2, $3, $4, $5, $6)
         returning id, full_name, email, password_hash, role, worker_type, company_id, created_at`,
        [params.fullName.trim(), email, passwordHash, params.role, workerType, params.companyId]
      );
      const user: DbUser = {
        ...rows[0],
        created_at: new Date(rows[0].created_at).toISOString(),
      };
      if (user.role === "worker") {
        await createNotification({
          companyId: user.company_id,
          targetRole: "supplier",
          title: `New Worker Registered: ${user.worker_type?.toUpperCase()}`,
          message: `${user.full_name} (${user.email}) joined your company fleet as a ${user.worker_type}.`,
          severity: "info",
        });
      }
      return user;
    } catch (err: unknown) {
      const pgErr = err as { code?: string };
      if (pgErr?.code === "23505") {
        throw new ConflictError("An account with this email already exists.");
      }
      throw err;
    }
  }

  const store = readLocalStore();
  if (store.users.some((u) => u.email.toLowerCase() === email)) {
    throw new ConflictError("An account with this email already exists.");
  }

  const user: DbUser = {
    id: `usr-${crypto.randomUUID()}`,
    full_name: params.fullName.trim(),
    email,
    password_hash: passwordHash,
    role: params.role,
    worker_type: workerType,
    company_id: params.companyId,
    created_at: new Date().toISOString(),
  };
  store.users.push(user);

  if (user.role === "worker") {
    store.notifications.unshift({
      id: `ntf-${crypto.randomUUID()}`,
      company_id: user.company_id,
      user_id: null,
      target_role: "supplier",
      title: `New Worker Registered: ${user.worker_type?.toUpperCase()}`,
      message: `${user.full_name} (${user.email}) joined your company fleet as a ${user.worker_type}.`,
      severity: "info",
      is_read: false,
      created_at: new Date().toISOString(),
    });
  }

  writeLocalStore(store);
  return user;
}

export async function listWorkersWithAvailability(companyId: string): Promise<WorkerSummary[]> {
  if (await isPostgresAvailable()) {
    const pool = getPgPool()!;
    const { rows } = await pool.query(
      `select u.id, u.full_name, u.email, u.worker_type,
              (select 'Order: ' || o.item_name from orders o
               where o.assigned_worker_id = u.id and o.status in ('Dispatched', 'In Transit') limit 1) as active_order,
              (select 'Task: ' || t.title from tasks t
               where t.assigned_worker_id = u.id and t.status = 'In Progress' limit 1) as active_task
       from users u
       where u.company_id = $1 and u.role = 'worker'
       order by u.worker_type asc, u.full_name asc`,
      [companyId]
    );
    return rows.map((r) => {
      const label = r.active_order || r.active_task || null;
      return {
        id: r.id,
        full_name: r.full_name,
        email: r.email,
        worker_type: (r.worker_type || "driver") as WorkerTypeLower,
        is_busy: Boolean(label),
        active_assignment_label: label,
      };
    });
  }

  const store = readLocalStore();
  return store.users
    .filter((u) => u.company_id === companyId && u.role === "worker")
    .map((u) => {
      const activeOrder = store.orders.find(
        (o) =>
          o.assigned_worker_id === u.id &&
          (o.status === "Dispatched" || o.status === "In Transit")
      );
      const activeTask = store.tasks.find(
        (t) => t.assigned_worker_id === u.id && t.status === "In Progress"
      );
      const label = activeOrder
        ? `Order: ${activeOrder.item_name}`
        : activeTask
        ? `Task: ${activeTask.title}`
        : null;
      return {
        id: u.id,
        full_name: u.full_name,
        email: u.email,
        worker_type: (u.worker_type || "driver") as WorkerTypeLower,
        is_busy: Boolean(label),
        active_assignment_label: label,
      };
    });
}

async function assertWorkerAvailable(
  companyId: string,
  workerId: string,
  excludeOrderId?: string,
  excludeTaskId?: string
) {
  const workers = await listWorkersWithAvailability(companyId);
  const target = workers.find((w) => w.id === workerId);
  if (!target) {
    throw new NotFoundError("Selected worker was not found in this company.");
  }

  if (await isPostgresAvailable()) {
    const pool = getPgPool()!;
    const orderCheck = await pool.query(
      `select id, item_name from orders
       where assigned_worker_id = $1 and status in ('Dispatched', 'In Transit')
         and ($2::uuid is null or id <> $2::uuid) limit 1`,
      [workerId, excludeOrderId ?? null]
    );
    if (orderCheck.rowCount && orderCheck.rowCount > 0) {
      throw new ConflictError(
        `Zero Double-Booking: ${target.full_name} already has an active delivery (${orderCheck.rows[0].item_name}). Complete or reassign it first.`
      );
    }

    const taskCheck = await pool.query(
      `select id, title from tasks
       where assigned_worker_id = $1 and status = 'In Progress'
         and ($2::uuid is null or id <> $2::uuid) limit 1`,
      [workerId, excludeTaskId ?? null]
    );
    if (taskCheck.rowCount && taskCheck.rowCount > 0) {
      throw new ConflictError(
        `Zero Double-Booking: ${target.full_name} already has an In Progress task (${taskCheck.rows[0].title}).`
      );
    }
    return;
  }

  const store = readLocalStore();
  const busyOrder = store.orders.find(
    (o) =>
      o.assigned_worker_id === workerId &&
      o.id !== excludeOrderId &&
      (o.status === "Dispatched" || o.status === "In Transit")
  );
  if (busyOrder) {
    throw new ConflictError(
      `Zero Double-Booking: ${target.full_name} already has an active delivery (${busyOrder.item_name}). Complete or reassign it first.`
    );
  }
  const busyTask = store.tasks.find(
    (t) =>
      t.assigned_worker_id === workerId &&
      t.id !== excludeTaskId &&
      t.status === "In Progress"
  );
  if (busyTask) {
    throw new ConflictError(
      `Zero Double-Booking: ${target.full_name} already has an In Progress task (${busyTask.title}).`
    );
  }
}

/* ============================================================================
 * INVENTORY
 * ============================================================================ */

export async function listInventory(companyId: string): Promise<InventoryItem[]> {
  if (await isPostgresAvailable()) {
    const pool = getPgPool()!;
    const { rows } = await pool.query(
      "select * from inventory_items where company_id = $1 order by status desc, name asc",
      [companyId]
    );
    return rows.map((r) => ({ ...r, updated_at: new Date(r.updated_at).toISOString() }));
  }
  return readLocalStore().inventory_items.filter((i) => i.company_id === companyId);
}

export async function upsertInventoryItem(params: {
  companyId: string;
  name: string;
  category: string;
  quantity: number;
  minThreshold: number;
}): Promise<InventoryItem> {
  const status = computeInventoryStatus(params.quantity, params.minThreshold);

  if (await isPostgresAvailable()) {
    const pool = getPgPool()!;
    const { rows } = await pool.query(
      `insert into inventory_items (company_id, name, category, quantity, min_threshold, status, updated_at)
       values ($1, $2, $3, $4, $5, $6, now())
       on conflict (company_id, name) do update
         set category = excluded.category,
             quantity = excluded.quantity,
             min_threshold = excluded.min_threshold,
             status = excluded.status,
             updated_at = now()
       returning *`,
      [params.companyId, params.name.trim(), params.category.trim(), params.quantity, params.minThreshold, status]
    );
    const item: InventoryItem = { ...rows[0], updated_at: new Date(rows[0].updated_at).toISOString() };
    if (status !== "In Stock") {
      await createNotification({
        companyId: params.companyId,
        targetRole: "supplier",
        title: `${status}: ${item.name}`,
        message: `Current quantity is ${item.quantity} (threshold: ${item.min_threshold}).`,
        severity: status === "Out of Stock" ? "critical" : "warning",
      });
    }
    return item;
  }

  const store = readLocalStore();
  const existing = store.inventory_items.find(
    (i) => i.company_id === params.companyId && i.name.toLowerCase() === params.name.trim().toLowerCase()
  );
  const now = new Date().toISOString();
  let saved: InventoryItem;
  if (existing) {
    existing.category = params.category.trim();
    existing.quantity = params.quantity;
    existing.min_threshold = params.minThreshold;
    existing.status = status;
    existing.updated_at = now;
    saved = existing;
  } else {
    saved = {
      id: `inv-${crypto.randomUUID()}`,
      company_id: params.companyId,
      name: params.name.trim(),
      category: params.category.trim() || "Winter Essentials",
      quantity: params.quantity,
      min_threshold: params.minThreshold,
      status,
      updated_at: now,
    };
    store.inventory_items.push(saved);
  }
  if (status !== "In Stock") {
    store.notifications.unshift({
      id: `ntf-${crypto.randomUUID()}`,
      company_id: params.companyId,
      user_id: null,
      target_role: "supplier",
      title: `${status}: ${saved.name}`,
      message: `Current quantity is ${saved.quantity} (threshold: ${saved.min_threshold}).`,
      severity: status === "Out of Stock" ? "critical" : "warning",
      is_read: false,
      created_at: now,
    });
  }
  writeLocalStore(store);
  return saved;
}

export async function updateInventoryItem(params: {
  id: string;
  companyId: string;
  quantity?: number;
  minThreshold?: number;
  category?: string;
}): Promise<InventoryItem> {
  if (await isPostgresAvailable()) {
    const pool = getPgPool()!;
    const currentRes = await pool.query(
      "select * from inventory_items where id = $1 and company_id = $2 limit 1",
      [params.id, params.companyId]
    );
    if (!currentRes.rows[0]) throw new NotFoundError("Inventory item not found.");
    const curr = currentRes.rows[0];
    const nextQty = params.quantity ?? curr.quantity;
    const nextThr = params.minThreshold ?? curr.min_threshold;
    const nextCat = params.category ?? curr.category;
    const status = computeInventoryStatus(nextQty, nextThr);
    const { rows } = await pool.query(
      `update inventory_items
       set quantity = $1, min_threshold = $2, category = $3, status = $4, updated_at = now()
       where id = $5 and company_id = $6 returning *`,
      [nextQty, nextThr, nextCat, status, params.id, params.companyId]
    );
    return { ...rows[0], updated_at: new Date(rows[0].updated_at).toISOString() };
  }

  const store = readLocalStore();
  const item = store.inventory_items.find(
    (i) => i.id === params.id && i.company_id === params.companyId
  );
  if (!item) throw new NotFoundError("Inventory item not found.");
  if (params.quantity !== undefined) item.quantity = Math.max(0, params.quantity);
  if (params.minThreshold !== undefined) item.min_threshold = Math.max(0, params.minThreshold);
  if (params.category !== undefined) item.category = params.category.trim();
  item.status = computeInventoryStatus(item.quantity, item.min_threshold);
  item.updated_at = new Date().toISOString();
  writeLocalStore(store);
  return item;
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
 * ORDERS
 * ============================================================================ */

export async function listOrders(companyId: string): Promise<OrderRecord[]> {
  if (await isPostgresAvailable()) {
    const pool = getPgPool()!;
    const { rows } = await pool.query(
      `select o.*, cu.full_name as consumer_name, wu.full_name as assigned_worker_name
       from orders o
       left join users cu on cu.id = o.consumer_id
       left join users wu on wu.id = o.assigned_worker_id
       where o.company_id = $1
       order by o.created_at desc`,
      [companyId]
    );
    return rows.map((r) => ({ ...r, created_at: new Date(r.created_at).toISOString() }));
  }

  const store = readLocalStore();
  return store.orders
    .filter((o) => o.company_id === companyId)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((o) => ({
      ...o,
      consumer_name: store.users.find((u) => u.id === o.consumer_id)?.full_name ?? "Consumer",
      assigned_worker_name:
        store.users.find((u) => u.id === o.assigned_worker_id)?.full_name ?? null,
    }));
}

export async function createOrder(params: {
  consumerId: string;
  companyId: string;
  itemName: string;
  quantity: number;
  deliveryAddress: string;
}): Promise<OrderRecord> {
  if (params.quantity <= 0) {
    throw new ValidationError("Order quantity must be at least 1.");
  }
  if (!params.deliveryAddress.trim()) {
    throw new ValidationError("Delivery address is required.");
  }

  // Real-time stock check (does not deduct until Distributor dispatches, OR deducts cleanly on dispatch)
  const items = await listInventory(params.companyId);
  const invMatch = items.find((i) => i.name.toLowerCase() === params.itemName.trim().toLowerCase());
  if (invMatch && invMatch.quantity < params.quantity) {
    throw new ConflictError(
      `Only ${invMatch.quantity} unit(s) of "${invMatch.name}" currently in stock.`
    );
  }

  if (await isPostgresAvailable()) {
    const pool = getPgPool()!;
    const { rows } = await pool.query(
      `insert into orders (consumer_id, company_id, item_name, quantity, delivery_address, status, eta)
       values ($1, $2, $3, $4, $5, 'Pending', 'Pending dispatch')
       returning *`,
      [params.consumerId, params.companyId, params.itemName.trim(), params.quantity, params.deliveryAddress.trim()]
    );
    await createNotification({
      companyId: params.companyId,
      targetRole: "supplier",
      title: `New Order: ${params.itemName}`,
      message: `Quantity ${params.quantity} requested for ${params.deliveryAddress.trim()}. Ready for dispatch assignment.`,
      severity: "info",
    });
    return { ...rows[0], created_at: new Date(rows[0].created_at).toISOString() };
  }

  const store = readLocalStore();
  const order: OrderRecord = {
    id: `ord-${Math.floor(1000 + Math.random() * 9000)}`,
    consumer_id: params.consumerId,
    company_id: params.companyId,
    assigned_worker_id: null,
    item_name: params.itemName.trim(),
    quantity: params.quantity,
    delivery_address: params.deliveryAddress.trim(),
    lat: 47.51 + (Math.random() - 0.5) * 0.08,
    lng: -121.84 + (Math.random() - 0.5) * 0.14,
    status: "Pending",
    eta: "Pending dispatch",
    created_at: new Date().toISOString(),
  };
  store.orders.unshift(order);
  store.notifications.unshift({
    id: `ntf-${crypto.randomUUID()}`,
    company_id: params.companyId,
    user_id: null,
    target_role: "supplier",
    title: `New Order: ${order.item_name}`,
    message: `Quantity ${order.quantity} requested for ${order.delivery_address}. Ready for dispatch.`,
    severity: "info",
    is_read: false,
    created_at: order.created_at,
  });
  writeLocalStore(store);
  return order;
}

export async function updateOrder(params: {
  id: string;
  companyId: string;
  assignedWorkerId?: string | null;
  status?: OrderStatus;
  eta?: string;
  deductStock?: boolean;
}): Promise<OrderRecord> {
  if (params.assignedWorkerId && params.status !== "Delivered") {
    await assertWorkerAvailable(params.companyId, params.assignedWorkerId, params.id);
  }

  if (await isPostgresAvailable()) {
    const pool = getPgPool()!;
    const currRes = await pool.query(
      "select * from orders where id = $1 and company_id = $2 limit 1",
      [params.id, params.companyId]
    );
    if (!currRes.rows[0]) throw new NotFoundError("Order not found.");
    const curr = currRes.rows[0] as OrderRecord;

    const nextWorker =
      params.assignedWorkerId !== undefined ? params.assignedWorkerId : curr.assigned_worker_id;
    const nextStatus: OrderStatus = params.status ?? curr.status;
    const nextEta =
      params.eta ??
      (nextStatus === "Delivered"
        ? "Delivered"
        : nextStatus === "In Transit"
        ? "26 mins"
        : nextStatus === "Dispatched"
        ? "42 mins"
        : curr.eta);

    if (params.deductStock && curr.status === "Pending" && nextStatus !== "Pending") {
      await deductStockForItem(params.companyId, curr.item_name, curr.quantity);
    }

    const { rows } = await pool.query(
      `update orders
       set assigned_worker_id = $1, status = $2, eta = $3
       where id = $4 and company_id = $5 returning *`,
      [nextWorker, nextStatus, nextEta, params.id, params.companyId]
    );
    await createNotification({
      companyId: params.companyId,
      targetRole: "consumer",
      userId: curr.consumer_id,
      title: `Order Updated: ${nextStatus}`,
      message: `${curr.item_name} (x${curr.quantity}) is now ${nextStatus}. ETA: ${nextEta}.`,
      severity: "info",
    });
    return { ...rows[0], created_at: new Date(rows[0].created_at).toISOString() };
  }

  const store = readLocalStore();
  const order = store.orders.find(
    (o) => o.id === params.id && o.company_id === params.companyId
  );
  if (!order) throw new NotFoundError("Order not found.");

  const prevStatus = order.status;
  if (params.assignedWorkerId !== undefined) {
    order.assigned_worker_id = params.assignedWorkerId;
  }
  if (params.status) order.status = params.status;
  order.eta =
    params.eta ??
    (order.status === "Delivered"
      ? "Delivered"
      : order.status === "In Transit"
      ? "26 mins"
      : order.status === "Dispatched"
      ? "42 mins"
      : order.eta);

  if (params.deductStock && prevStatus === "Pending" && order.status !== "Pending") {
    const inv = store.inventory_items.find(
      (i) =>
        i.company_id === params.companyId &&
        i.name.toLowerCase() === order.item_name.toLowerCase()
    );
    if (inv) {
      if (inv.quantity < order.quantity) {
        throw new ConflictError(
          `Insufficient stock for "${inv.name}". Available: ${inv.quantity}.`
        );
      }
      inv.quantity -= order.quantity;
      inv.status = computeInventoryStatus(inv.quantity, inv.min_threshold);
      inv.updated_at = new Date().toISOString();
    }
  }

  store.notifications.unshift({
    id: `ntf-${crypto.randomUUID()}`,
    company_id: params.companyId,
    user_id: order.consumer_id,
    target_role: "consumer",
    title: `Order Updated: ${order.status}`,
    message: `${order.item_name} (x${order.quantity}) is now ${order.status}. ETA: ${order.eta}.`,
    severity: "info",
    is_read: false,
    created_at: new Date().toISOString(),
  });
  writeLocalStore(store);
  return order;
}

/* ============================================================================
 * TASKS
 * ============================================================================ */

export async function listTasks(companyId: string): Promise<TaskRecord[]> {
  if (await isPostgresAvailable()) {
    const pool = getPgPool()!;
    const { rows } = await pool.query(
      `select t.*, u.full_name as assigned_worker_name
       from tasks t
       left join users u on u.id = t.assigned_worker_id
       where t.company_id = $1
       order by t.created_at desc`,
      [companyId]
    );
    return rows.map((r) => ({
      ...r,
      due_at: r.due_at ? new Date(r.due_at).toISOString() : null,
      created_at: new Date(r.created_at).toISOString(),
    }));
  }

  const store = readLocalStore();
  return store.tasks
    .filter((t) => t.company_id === companyId)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((t) => ({
      ...t,
      assigned_worker_name:
        store.users.find((u) => u.id === t.assigned_worker_id)?.full_name ?? null,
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
  if (params.assignedWorkerId && status === "In Progress") {
    await assertWorkerAvailable(params.companyId, params.assignedWorkerId);
  }

  if (await isPostgresAvailable()) {
    const pool = getPgPool()!;
    const { rows } = await pool.query(
      `insert into tasks (company_id, assigned_worker_id, worker_type, title, description, priority, status, due_at)
       values ($1, $2, $3, $4, $5, $6, $7, now() + interval '6 hours')
       returning *`,
      [
        params.companyId,
        params.assignedWorkerId,
        params.workerType,
        params.title.trim(),
        params.description.trim(),
        params.priority,
        status,
      ]
    );
    if (params.assignedWorkerId) {
      await createNotification({
        companyId: params.companyId,
        userId: params.assignedWorkerId,
        targetRole: "worker",
        title: `New Task Assigned: ${params.title.trim()}`,
        message: `Priority ${params.priority} task assigned for ${params.workerType}.`,
        severity: params.priority === "Critical" ? "critical" : "info",
      });
    }
    return {
      ...rows[0],
      due_at: rows[0].due_at ? new Date(rows[0].due_at).toISOString() : null,
      created_at: new Date(rows[0].created_at).toISOString(),
    };
  }

  const store = readLocalStore();
  const task: TaskRecord = {
    id: `tsk-${crypto.randomUUID().slice(0, 8)}`,
    company_id: params.companyId,
    assigned_worker_id: params.assignedWorkerId,
    worker_type: params.workerType,
    title: params.title.trim(),
    description: params.description.trim(),
    priority: params.priority,
    status,
    due_at: new Date(Date.now() + 6 * 3600_000).toISOString(),
    created_at: new Date().toISOString(),
  };
  store.tasks.unshift(task);
  if (params.assignedWorkerId) {
    store.notifications.unshift({
      id: `ntf-${crypto.randomUUID()}`,
      company_id: params.companyId,
      user_id: params.assignedWorkerId,
      target_role: "worker",
      title: `New Task Assigned: ${task.title}`,
      message: `Priority ${task.priority} task assigned for ${task.worker_type}.`,
      severity: task.priority === "Critical" ? "critical" : "info",
      is_read: false,
      created_at: task.created_at,
    });
  }
  writeLocalStore(store);
  return task;
}

export async function updateTaskStatus(params: {
  id: string;
  companyId: string;
  status: TaskStatus;
  assignedWorkerId?: string | null;
}): Promise<TaskRecord> {
  if (params.assignedWorkerId && params.status === "In Progress") {
    await assertWorkerAvailable(params.companyId, params.assignedWorkerId, undefined, params.id);
  }

  if (await isPostgresAvailable()) {
    const pool = getPgPool()!;
    const { rows } = await pool.query(
      `update tasks
       set status = $1, assigned_worker_id = coalesce($2, assigned_worker_id)
       where id = $3 and company_id = $4 returning *`,
      [params.status, params.assignedWorkerId ?? null, params.id, params.companyId]
    );
    if (!rows[0]) throw new NotFoundError("Task not found.");
    return {
      ...rows[0],
      due_at: rows[0].due_at ? new Date(rows[0].due_at).toISOString() : null,
      created_at: new Date(rows[0].created_at).toISOString(),
    };
  }

  const store = readLocalStore();
  const task = store.tasks.find((t) => t.id === params.id && t.company_id === params.companyId);
  if (!task) throw new NotFoundError("Task not found.");
  task.status = params.status;
  if (params.assignedWorkerId !== undefined) task.assigned_worker_id = params.assignedWorkerId;
  writeLocalStore(store);
  return task;
}

/* ============================================================================
 * FLEET VEHICLES
 * ============================================================================ */

export async function listFleet(companyId: string): Promise<FleetVehicle[]> {
  if (await isPostgresAvailable()) {
    const pool = getPgPool()!;
    const { rows } = await pool.query(
      `select f.*, u.full_name as driver_name
       from fleet_vehicles f
       left join users u on u.id = f.driver_id
       where f.company_id = $1
       order by f.vehicle_code asc`,
      [companyId]
    );
    return rows.map((r) => ({
      ...r,
      last_service_date: r.last_service_date ? String(r.last_service_date).slice(0, 10) : null,
    }));
  }

  const store = readLocalStore();
  return store.fleet_vehicles
    .filter((f) => f.company_id === companyId)
    .map((f) => ({
      ...f,
      driver_name: store.users.find((u) => u.id === f.driver_id)?.full_name ?? null,
    }));
}

export async function updateVehicle(params: {
  id: string;
  companyId: string;
  status: VehicleStatus;
  repairNote?: string;
}): Promise<FleetVehicle> {
  const today = new Date().toISOString().slice(0, 10);

  if (await isPostgresAvailable()) {
    const pool = getPgPool()!;
    const { rows } = await pool.query(
      `update fleet_vehicles
       set status = $1, last_service_date = case when $1 = 'Active' then $2::date else last_service_date end
       where id = $3 and company_id = $4 returning *`,
      [params.status, today, params.id, params.companyId]
    );
    if (!rows[0]) throw new NotFoundError("Vehicle not found.");
    if (params.repairNote?.trim()) {
      await createNotification({
        companyId: params.companyId,
        targetRole: "supplier",
        title: `Fleet Update: ${rows[0].vehicle_code} → ${params.status}`,
        message: params.repairNote.trim(),
        severity: params.status === "In Maintenance" ? "warning" : "info",
      });
    }
    return {
      ...rows[0],
      last_service_date: rows[0].last_service_date ? String(rows[0].last_service_date).slice(0, 10) : null,
    };
  }

  const store = readLocalStore();
  const vehicle = store.fleet_vehicles.find(
    (v) => v.id === params.id && v.company_id === params.companyId
  );
  if (!vehicle) throw new NotFoundError("Vehicle not found.");
  vehicle.status = params.status;
  if (params.status === "Active") vehicle.last_service_date = today;
  if (params.repairNote?.trim()) {
    store.notifications.unshift({
      id: `ntf-${crypto.randomUUID()}`,
      company_id: params.companyId,
      user_id: null,
      target_role: "supplier",
      title: `Fleet Update: ${vehicle.vehicle_code} → ${params.status}`,
      message: params.repairNote.trim(),
      severity: params.status === "In Maintenance" ? "warning" : "info",
      is_read: false,
      created_at: new Date().toISOString(),
    });
  }
  writeLocalStore(store);
  return vehicle;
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
  if (await isPostgresAvailable()) {
    const pool = getPgPool()!;
    const { rows } = await pool.query(
      `insert into notifications (company_id, user_id, target_role, title, message, severity)
       values ($1, $2, $3, $4, $5, $6) returning *`,
      [params.companyId, params.userId ?? null, params.targetRole, params.title, params.message, params.severity]
    );
    return { ...rows[0], created_at: new Date(rows[0].created_at).toISOString() };
  }

  const store = readLocalStore();
  const notif: NotificationRecord = {
    id: `ntf-${crypto.randomUUID()}`,
    company_id: params.companyId,
    user_id: params.userId ?? null,
    target_role: params.targetRole,
    title: params.title,
    message: params.message,
    severity: params.severity,
    is_read: false,
    created_at: new Date().toISOString(),
  };
  store.notifications.unshift(notif);
  writeLocalStore(store);
  return notif;
}

export async function listScopedNotifications(
  companyId: string,
  role: Role,
  userId: string
): Promise<NotificationRecord[]> {
  if (await isPostgresAvailable()) {
    const pool = getPgPool()!;
    const { rows } = await pool.query(
      `select * from notifications
       where company_id = $1
         and (target_role = $2 or target_role = 'all')
         and (user_id is null or user_id = $3)
       order by created_at desc
       limit 30`,
      [companyId, role, userId]
    );
    return rows.map((r) => ({ ...r, created_at: new Date(r.created_at).toISOString() }));
  }

  return readLocalStore()
    .notifications.filter(
      (n) =>
        n.company_id === companyId &&
        (n.target_role === role || n.target_role === "all") &&
        (n.user_id === null || n.user_id === userId)
    )
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 30);
}

export async function markNotificationRead(id: string, companyId: string): Promise<void> {
  if (await isPostgresAvailable()) {
    const pool = getPgPool()!;
    await pool.query("update notifications set is_read = true where id = $1 and company_id = $2", [
      id,
      companyId,
    ]);
    return;
  }
  const store = readLocalStore();
  const n = store.notifications.find((item) => item.id === id && item.company_id === companyId);
  if (n) {
    n.is_read = true;
    writeLocalStore(store);
  }
}

export async function markAllNotificationsRead(companyId: string, role: Role, userId: string): Promise<void> {
  if (await isPostgresAvailable()) {
    const pool = getPgPool()!;
    await pool.query(
      `update notifications set is_read = true
       where company_id = $1
         and (target_role = $2 or target_role = 'all')
         and (user_id is null or user_id = $3)`,
      [companyId, role, userId]
    );
    return;
  }
  const store = readLocalStore();
  store.notifications.forEach((n) => {
    if (
      n.company_id === companyId &&
      (n.target_role === role || n.target_role === "all") &&
      (n.user_id === null || n.user_id === userId)
    ) {
      n.is_read = true;
    }
  });
  writeLocalStore(store);
}
