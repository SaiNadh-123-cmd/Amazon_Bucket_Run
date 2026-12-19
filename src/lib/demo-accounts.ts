import type { DemoAccount, UserRole, WorkerType } from "@/types/auth";

export const WORKER_TYPES: {
  value: WorkerType;
  label: string;
  summary: string;
}[] = [
  {
    value: "Driver",
    label: "Driver",
    summary: "Fleet transit & last-mile delivery",
  },
  {
    value: "Maintainer",
    label: "Maintainer",
    summary: "Vehicle diagnostics & winter upkeep",
  },
  {
    value: "Distributor",
    label: "Distributor",
    summary: "Crate staging & dispatch handoffs",
  },
];

export const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    id: "demo-driver",
    label: "Driver Account",
    category: "worker",
    role: "worker",
    workerType: "Driver",
    fullName: "Elena Vance",
    email: "driver.demo@amazongoods.io",
    password: "GoodsRun!2026",
    badge: "Driver",
    description: "Assigned route pickups, live ETA telemetry & AI rerouting.",
  },
  {
    id: "demo-maintainer",
    label: "Maintainer Account",
    category: "worker",
    role: "worker",
    workerType: "Maintainer",
    fullName: "Marcus Sterling",
    email: "maintainer.demo@amazongoods.io",
    password: "GoodsRun!2026",
    badge: "Maintainer",
    description: "Fleet cold-weather diagnostics & depot maintenance queues.",
  },
  {
    id: "demo-distributor",
    label: "Distributor Account",
    category: "worker",
    role: "worker",
    workerType: "Distributor",
    fullName: "Priya Nair",
    email: "distributor.demo@amazongoods.io",
    password: "GoodsRun!2026",
    badge: "Distributor",
    description: "Supply staging, inventory checks & outbound handoffs.",
  },
  {
    id: "demo-consumer",
    label: "Consumer Sample",
    category: "portal",
    role: "consumer",
    fullName: "Daniel Brooks",
    email: "consumer.demo@amazongoods.io",
    password: "GoodsRun!2026",
    badge: "Consumer",
    description: "Track orders, browse suppliers & live arrival ETAs.",
  },
  {
    id: "demo-supplier",
    label: "Supplier Sample",
    category: "portal",
    role: "supplier",
    companyName: "NorthRidge Logistics Co.",
    fullName: "Hannah Lindqvist",
    email: "supplier.demo@amazongoods.io",
    password: "GoodsRun!2026",
    badge: "Supplier",
    description: "Predictive demand insights, task assignment & AI alerts.",
  },
];

export const ROLE_META: Record<
  UserRole,
  {
    label: string;
    portalName: string;
    accentText: string;
    accentBorder: string;
    accentBg: string;
  }
> = {
  consumer: {
    label: "Consumer",
    portalName: "Consumer Access",
    accentText: "text-sky-300",
    accentBorder: "border-sky-400/50",
    accentBg: "bg-sky-500/15",
  },
  supplier: {
    label: "Supplier",
    portalName: "Supplier Access",
    accentText: "text-amber-300",
    accentBorder: "border-amber-400/50",
    accentBg: "bg-amber-500/15",
  },
  worker: {
    label: "Worker",
    portalName: "Worker Access",
    accentText: "text-emerald-300",
    accentBorder: "border-emerald-400/50",
    accentBg: "bg-emerald-500/15",
  },
};
