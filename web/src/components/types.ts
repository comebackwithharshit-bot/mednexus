import type { FacilityId, MedicineId } from "@/domain/types";

export type NavModuleId =
  | "overview"
  | "hospital-network"
  | "medicine-inventory"
  | "predictive-intelligence"
  | "procurement"
  | "risk-calendar"
  | "transfers"
  | "emergency-centre";

export type OperatingMode = "Preventive" | "Emergency" | "Simulation";

export type ThemeAppearance = "light" | "dark";

export type NodeFilterMode = "all" | "donors" | "shortage";

export type NotificationSeverityFilter = "all" | "critical" | "warning" | "info";

export interface NotificationItem {
  readonly id: string;
  readonly severity: "critical" | "warning" | "info";
  readonly facilityName: string;
  readonly title: string;
  readonly detail: string;
  readonly timestampLabel: string;
  readonly actionLabel: string;
  readonly targetFacilityId?: FacilityId;
  readonly targetMedicineId?: MedicineId;
  readonly targetModule?: NavModuleId;
  readonly targetSubTab?: string;
}
