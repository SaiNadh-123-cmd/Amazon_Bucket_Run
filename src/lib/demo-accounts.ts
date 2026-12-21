import type { DemoAccount, FleetRoleKey, FleetRoleLabel, UserRole } from "@/types/auth";

export const FLEET_ROLES: {
  key: FleetRoleKey;
  label: FleetRoleLabel;
  summary: string;
}[] = [
  {
    key: "driver",
    label: "Driver",
    summary: "Corridor routing, active deliveries & return transit",
  },
  {
    key: "maintainer",
    label: "Maintainer",
    summary: "Truck health, winterization & repair tickets",
  },
  {
    key: "distributor",
    label: "Distributor",
    summary: "Blanket bundle kitting, staging & loadouts",
  },
];

export const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    id: "demo-volunteer-1",
    label: "Volunteer 1 (Riya Sharma)",
    category: "portal",
    role: "volunteer_donor",
    orgName: "AWS Blanket Run",
    fullName: "Riya Sharma",
    email: "riya.sharma@amazonrelief.org",
    password: "Volunteer1@2026",
    badge: "Volunteer 1",
    description: "Claim bundles, test atomic race locks & deliver to shelters.",
  },
  {
    id: "demo-volunteer-2",
    label: "Volunteer 2 (Aman Sharma)",
    category: "portal",
    role: "volunteer_donor",
    orgName: "AWS Blanket Run",
    fullName: "Aman Sharma",
    email: "aman.sharma@amazonrelief.org",
    password: "Volunteer2@2026",
    badge: "Volunteer 2",
    description: "Second volunteer account for concurrent bundle claim race testing.",
  },
  {
    id: "demo-driver",
    label: "Driver Account",
    category: "fleet",
    role: "fleet_operator",
    fleetRoleKey: "driver",
    fleetRoleLabel: "Driver",
    fullName: "Elena Vance",
    email: "driver.demo@amazonrelief.org",
    password: "ReliefRun!2026",
    badge: "Driver",
    description: "Online shift dispatch, live routes & AI rerouting.",
  },
  {
    id: "demo-maintainer",
    label: "Maintainer Account",
    category: "fleet",
    role: "fleet_operator",
    fleetRoleKey: "maintainer",
    fleetRoleLabel: "Maintainer",
    fullName: "Marcus Sterling",
    email: "maintainer.demo@amazonrelief.org",
    password: "ReliefRun!2026",
    badge: "Maintainer",
    description: "5-truck fleet readiness, winter checks & repair tickets.",
  },
  {
    id: "demo-distributor",
    label: "Distributor Account",
    category: "fleet",
    role: "fleet_operator",
    fleetRoleKey: "distributor",
    fleetRoleLabel: "Distributor",
    fullName: "Priya Nair",
    email: "distributor.demo@amazonrelief.org",
    password: "ReliefRun!2026",
    badge: "Distributor",
    description: "Bundle staging, stock allocation & loadout confirmation.",
  },
  {
    id: "demo-shelter",
    label: "Partner Shelter Sample",
    category: "portal",
    role: "shelter_recipient",
    fullName: "Daniel Brooks",
    email: "shelter.demo@amazonrelief.org",
    password: "ReliefRun!2026",
    badge: "Partner Shelter",
    description: "AI relief request console, live GPS tracker & receipt acceptance.",
  },
  {
    id: "demo-hub",
    label: "Volunteer Hub Sample",
    category: "portal",
    role: "volunteer_donor",
    orgName: "ARO",
    fullName: "Hannah Lindqvist",
    email: "hub.demo@amazonrelief.org",
    password: "ReliefRun!2026",
    badge: "Volunteer Hub",
    description: "Approve requests, manage 5-truck fleet, CSV onboarding & forecasts.",
  },
  {
    id: "demo-driver-2",
    label: "Driver 2 Account",
    category: "fleet",
    role: "fleet_operator",
    fleetRoleKey: "driver",
    fleetRoleLabel: "Driver",
    fullName: "Suresh Reddy (Driver 2)",
    email: "driver2@relief.com",
    password: "Driver2@2026",
    badge: "Driver 2",
    description: "Second fleet driver (org code 988573) for load-balanced dispatch.",
  },
];

export const ROLE_META: Record<
  UserRole,
  {
    label: string;
    shortLabel: string;
    portalName: string;
    accentText: string;
    accentBorder: string;
    accentBg: string;
  }
> = {
  shelter_recipient: {
    label: "Partner Shelter",
    shortLabel: "Partner Shelter",
    portalName: "Partner Shelter Console",
    accentText: "text-sky-300",
    accentBorder: "border-sky-400/50",
    accentBg: "bg-sky-500/15",
  },
  volunteer_donor: {
    label: "Volunteer Hub",
    shortLabel: "Volunteer Hub",
    portalName: "Volunteer Hub Console",
    accentText: "text-amber-300",
    accentBorder: "border-amber-400/50",
    accentBg: "bg-amber-500/15",
  },
  fleet_operator: {
    label: "Driver / Fleet",
    shortLabel: "Fleet",
    portalName: "Fleet Operations Console",
    accentText: "text-emerald-300",
    accentBorder: "border-emerald-400/50",
    accentBg: "bg-emerald-500/15",
  },
};
