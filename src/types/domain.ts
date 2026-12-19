export type Role = "consumer" | "supplier" | "worker";
export type WorkerTypeLower = "driver" | "maintainer" | "distributor";

export type InventoryStatus = "In Stock" | "Low Stock" | "Out of Stock";
export type OrderStatus = "Pending" | "Dispatched" | "In Transit" | "Delivered";
export type TaskPriority = "Low" | "Medium" | "High" | "Critical";
export type TaskStatus = "Open" | "In Progress" | "Completed";
export type VehicleStatus = "Active" | "In Maintenance" | "Idle";
export type NotificationSeverity = "info" | "warning" | "critical";
export type NotificationTargetRole = Role | "all";

export interface Company {
  id: string;
  name: string;
  company_code: string;
  created_at: string;
}

export interface PublicCompany {
  id: string;
  name: string;
  created_at: string;
}

export interface DbUser {
  id: string;
  full_name: string;
  email: string;
  password_hash: string;
  role: Role;
  worker_type: WorkerTypeLower | null;
  company_id: string;
  created_at: string;
}

export interface SessionUser {
  id: string;
  fullName: string;
  email: string;
  role: Role;
  workerType: WorkerTypeLower | null;
  companyId: string;
  companyName: string;
  companyCode?: string;
}

export interface InventoryItem {
  id: string;
  company_id: string;
  name: string;
  category: string;
  quantity: number;
  min_threshold: number;
  status: InventoryStatus;
  updated_at: string;
}

export interface OrderRecord {
  id: string;
  consumer_id: string;
  consumer_name?: string;
  company_id: string;
  assigned_worker_id: string | null;
  assigned_worker_name?: string | null;
  item_name: string;
  quantity: number;
  delivery_address: string;
  lat: number;
  lng: number;
  status: OrderStatus;
  eta: string | null;
  created_at: string;
}

export interface TaskRecord {
  id: string;
  company_id: string;
  assigned_worker_id: string | null;
  assigned_worker_name?: string | null;
  worker_type: WorkerTypeLower;
  title: string;
  description: string;
  priority: TaskPriority;
  status: TaskStatus;
  due_at: string | null;
  created_at: string;
}

export interface FleetVehicle {
  id: string;
  company_id: string;
  driver_id: string | null;
  driver_name?: string | null;
  vehicle_code: string;
  status: VehicleStatus;
  current_lat: number;
  current_lng: number;
  last_service_date: string | null;
}

export interface NotificationRecord {
  id: string;
  company_id: string;
  user_id: string | null;
  target_role: NotificationTargetRole;
  title: string;
  message: string;
  severity: NotificationSeverity;
  is_read: boolean;
  created_at: string;
}

export interface WorkerSummary {
  id: string;
  full_name: string;
  email: string;
  worker_type: WorkerTypeLower;
  is_busy: boolean;
  active_assignment_label: string | null;
}

export interface ApiModeStatus {
  database: "postgres" | "demo";
  weather: "live" | "demo";
  gemini: "live" | "demo";
  maps: "live" | "demo";
  awsSync: "live" | "demo";
}

export interface WeatherAdvisory {
  location: string;
  temperatureC: number;
  feelsLikeC: number;
  condition: string;
  windKmh: number;
  roadRisk: "Low" | "Moderate" | "High" | "Severe";
  advisory: string;
  isDemoMode: boolean;
  updatedAt: string;
}

export interface ReroutePlan {
  orderId: string;
  currentRoute: string;
  recommendedRoute: string;
  etaMinutesOriginal: number;
  etaMinutesNew: number;
  riskReductionPct: number;
  rationale: string;
  waypoints: { label: string; lat: number; lng: number }[];
  isDemoMode: boolean;
}

export interface PredictiveInsight {
  id: string;
  title: string;
  detail: string;
  severity: NotificationSeverity;
  metric: string;
  action: string;
  isDemoMode: boolean;
}
