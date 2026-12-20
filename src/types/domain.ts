export type Role = "shelter_recipient" | "volunteer_donor" | "fleet_operator";
export type WorkerTypeLower = "driver" | "maintainer" | "distributor";

export type InventoryStatus = "In Stock" | "Low Stock" | "Out of Stock";
export type OrderStatus =
  | "Pending"
  | "Queued"
  | "Approved / Preparing"
  | "Dispatched"
  | "In Transit"
  | "Arrived"
  | "Delivered";
export type TaskPriority = "Low" | "Medium" | "High" | "Critical";
export type TaskStatus = "Open" | "In Progress" | "Completed";
export type VehicleStatus =
  | "Available"
  | "En Route"
  | "Returning"
  | "Maintenance Required"
  | "Active"
  | "In Maintenance"
  | "Idle";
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
  is_online?: boolean;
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
  assigned_vehicle_id?: string | null;
  assigned_vehicle_code?: string | null;
  item_name: string;
  quantity: number;
  delivery_address: string;
  lat: number;
  lng: number;
  status: OrderStatus;
  distance_km?: number | null;
  eta_minutes?: number | null;
  eta: string | null;
  queue_reason?: string | null;
  dispatched_at?: string | null;
  arrived_at?: string | null;
  accepted_at?: string | null;
  returning_until?: string | null;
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
  health_pct?: number;
  current_lat: number;
  current_lng: number;
  last_service_date: string | null;
  returning_until?: string | null;
}

export interface OnboardingInvite {
  id: string;
  company_id: string;
  full_name: string;
  email: string;
  worker_type: WorkerTypeLower;
  org_code: string;
  status: "Pending" | "Joined";
  created_at: string;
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
  is_online: boolean;
  is_busy: boolean;
  active_assignment_label: string | null;
}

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

export interface AmazonHub {
  id: string;
  name: string;
  code: string;
  city: string;
  lat: number;
  lng: number;
}

export interface DriverDetails {
  name: string;
  initials: string;
  vehicleId: string;
  plateNumber: string;
  phone: string;
  dispatchStatus: string;
}

export interface GeoapifyMapData {
  hasActiveDelivery: boolean;
  tileUrls: {
    satellite: string;
    general: string | null;
    shortest: string | null;
  };
  nearestHub: AmazonHub & { straightLineKm: number };
  origin: { label: string; lat: number; lng: number };
  destination: { label: string; lat: number; lng: number };
  routeLine: [number, number][];
  distanceKm: number | null;
  durationMin: number | null;
  driver: DriverDetails;
  isDemoMode: boolean;
  warning?: string | null;
}

export type ProblemIntent =
  | "route_blocked"
  | "vehicle_repair"
  | "general_escalation"
  | "inquiry";

export interface ProblemActionLog {
  id: string;
  label: string;
  detail: string;
  status: "applied" | "notified" | "created";
}

export interface ProblemReportResponse {
  intent: ProblemIntent;
  reply: string;
  actions: ProblemActionLog[];
  reroutePlan?: ReroutePlan | null;
  isDemoMode: boolean;
}

export interface ReliefForecastDirective {
  corridor: string;
  action: "Increase" | "Decrease" | "Hold";
  fundsChangePct: number;
  unitsChangePct: number;
  reason: string;
}

export interface ReliefForecastReport {
  generatedAt: string;
  isDemoMode: boolean;
  hasCsvDataset: boolean;
  datasetRowCount: number;
  summary: string;
  efficiencyIndex: number;
  depletionBars: {
    label: string;
    projected: number;
    actual: number;
  }[];
  demandCurve: {
    period: string;
    weatherIndex: number;
    economicIndex: number;
    projectedDemand: number;
  }[];
  directives: ReliefForecastDirective[];
  bottlenecks: {
    area: string;
    impact: string;
    correctiveAction: string;
  }[];
}
