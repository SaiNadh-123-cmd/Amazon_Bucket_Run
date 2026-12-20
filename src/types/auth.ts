export type UserRole = "shelter_recipient" | "volunteer_donor" | "fleet_operator";

export type FleetRoleLabel = "Driver" | "Maintainer" | "Distributor";

export type FleetRoleKey = "driver" | "maintainer" | "distributor";

export interface DemoAccount {
  id: string;
  label: string;
  category: "fleet" | "portal";
  role: UserRole;
  fleetRoleKey?: FleetRoleKey;
  fleetRoleLabel?: FleetRoleLabel;
  orgName?: string;
  fullName: string;
  email: string;
  password: string;
  badge: string;
  description: string;
}
