export type UserRole = "consumer" | "supplier" | "worker";

export type WorkerType = "Driver" | "Maintainer" | "Distributor";

export interface DemoAccount {
  id: string;
  label: string;
  category: "worker" | "portal";
  role: UserRole;
  workerType?: WorkerType;
  companyName?: string;
  fullName: string;
  email: string;
  password: string;
  badge: string;
  description: string;
}
