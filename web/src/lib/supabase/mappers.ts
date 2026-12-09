/**
 * MEDNEXUS PostgreSQL <-> Domain Model Mappers
 * Strict TypeScript mappings (zero `any`) between Supabase relational rows
 * and pure MEDNEXUS domain interfaces in `web/src/domain/types.ts`.
 */

import type { OperationalCalendarEvent } from "../../domain/calendar";
import type { DerivedNotification } from "../../domain/notifications";
import type {
  AuditAction,
  AuditEvent,
  BatchAllocation,
  BatchStatus,
  CriticalityTier,
  FacilityMedicinePolicy,
  HistoricalConsumption,
  HospitalFacility,
  IncomingShipment,
  IncomingShipmentConfidence,
  IncomingShipmentStatus,
  InventoryBatch,
  InventoryReservation,
  MedicineDefinition,
  MedicineUnit,
  SimulatedTransportEstimate,
  SimulationNetworkState,
  StorageRequirement,
  TransferProposal,
  TransferStatus,
} from "../../domain/types";

export type MembershipRole =
  | "inventory_manager"
  | "approver"
  | "network_coordinator"
  | "viewer";

export interface ScenarioConfigRow {
  readonly id: string;
  readonly simulation_clock_iso: string;
  readonly simulation_label: string;
  readonly default_delivery_deadline_minutes: number;
  readonly is_simulated: boolean;
}

export interface FacilityRow {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly zone: string;
  readonly svg_x: number;
  readonly svg_y: number;
  readonly simulated_lat: number;
  readonly simulated_lng: number;
  readonly storage_capabilities: readonly StorageRequirement[];
  readonly pharmacy_desk_phone: string;
  readonly coordinator_name: string;
  readonly extension: string;
  readonly is_simulated: boolean;
}

export interface MedicineRow {
  readonly id: string;
  readonly sku_code: string;
  readonly name: string;
  readonly generic_name: string;
  readonly strength: string;
  readonly formulation: string;
  readonly unit: MedicineUnit;
  readonly storage_requirement: StorageRequirement;
  readonly criticality_tier: CriticalityTier;
  readonly category: string | null;
  readonly min_shelf_life_days_for_transfer: number;
  readonly is_simulated: boolean;
}

export interface InventoryBatchRow {
  readonly id: string;
  readonly facility_id: string;
  readonly medicine_id: string;
  readonly lot_number: string;
  readonly quantity: number;
  readonly reserved_quantity: number;
  readonly expiry_date_iso: string;
  readonly storage_type: StorageRequirement;
  readonly status: BatchStatus;
  readonly received_at_iso: string;
  readonly supplier_reference: string | null;
  readonly source_transfer_id: string | null;
  readonly is_simulated: boolean;
}

export interface InventoryPolicyRow {
  readonly facility_id: string;
  readonly medicine_id: string;
  readonly safety_stock_units: number;
  readonly immediate_requirement_units: number;
  readonly reorder_threshold_units: number | null;
  readonly supplier_lead_time_days: number;
  readonly planning_period_days: number;
  readonly min_remaining_shelf_life_days: number | null;
  readonly is_simulated: boolean;
}

export interface ConsumptionHistoryRow {
  readonly id: string;
  readonly facility_id: string;
  readonly medicine_id: string;
  readonly consumption_date: string;
  readonly units_consumed: number;
  readonly lookback_window_days: number;
  readonly is_simulated: boolean;
}

export interface IncomingShipmentRow {
  readonly id: string;
  readonly facility_id: string;
  readonly medicine_id: string;
  readonly supplier_name: string;
  readonly supplier_reference: string | null;
  readonly quantity: number;
  readonly expected_arrival_iso: string;
  readonly confidence: IncomingShipmentConfidence;
  readonly status: IncomingShipmentStatus;
  readonly received_batch_id: string | null;
  readonly is_simulated: boolean;
}

export interface TransportEstimateRow {
  readonly from_facility_id: string;
  readonly to_facility_id: string;
  readonly simulated_transit_minutes: number;
  readonly approval_and_prep_minutes: number;
  readonly distance_km: number | string;
  readonly disclaimer: string;
  readonly is_simulated: boolean;
}

export interface TransferRow {
  readonly id: string;
  readonly emergency_request_id: string | null;
  readonly medicine_id: string;
  readonly from_facility_id: string;
  readonly to_facility_id: string;
  readonly requested_units: number;
  readonly approved_units: number | null;
  readonly in_transit_units: number;
  readonly status: TransferStatus;
  readonly version: number;
  readonly proposed_at_iso: string;
  readonly proposed_by_name: string;
  readonly approved_by_name: string | null;
  readonly approved_at_iso: string | null;
  readonly reserved_at_iso: string | null;
  readonly dispatched_at_iso: string | null;
  readonly received_at_iso: string | null;
  readonly reconciled_at_iso: string | null;
  readonly closed_by_name: string | null;
  readonly closed_at_iso: string | null;
  readonly closure_reason: string | null;
  readonly simulated_eta_minutes: number | null;
  readonly is_simulated: boolean;
}

export interface TransferAllocationRow {
  readonly id: string;
  readonly transfer_id: string;
  readonly batch_id: string;
  readonly lot_number: string;
  readonly expiry_date_iso: string;
  readonly allocated_units: number;
  readonly allocation_state: "ACTIVE" | "DISPATCHED" | "RECEIVED" | "RELEASED";
  readonly created_at: string;
}

export interface AuditEventRow {
  readonly id: string;
  readonly timestamp_iso: string;
  readonly actor_name: string;
  readonly facility_id: string | null;
  readonly action: string;
  readonly entity_type: string;
  readonly entity_id: string;
  readonly transfer_id: string | null;
  readonly from_status: TransferStatus | null;
  readonly to_status: TransferStatus | null;
  readonly medicine_id: string | null;
  readonly units: number;
  readonly note: string;
  readonly is_simulated: boolean;
}

export interface EmergencyRequestRow {
  readonly id: string;
  readonly facility_id: string;
  readonly medicine_id: string;
  readonly requested_units: number;
  readonly delivery_deadline_minutes: number;
  readonly status: "OPEN" | "IN_PROGRESS" | "FULFILLED" | "CANCELLED";
  readonly requested_by_name: string;
  readonly notes: string | null;
  readonly created_at: string;
}

export interface NotificationRow {
  readonly id: string;
  readonly dedupe_key: string;
  readonly facility_id: string | null;
  readonly medicine_id: string | null;
  readonly severity: "critical" | "warning" | "info";
  readonly category:
    | "critical_shortage"
    | "upcoming_shortage"
    | "expiring_batch"
    | "eligible_surplus"
    | "transfer_update"
    | "supply_delay"
    | "procurement_recommendation";
  readonly title: string;
  readonly message: string;
  readonly recommended_action: string | null;
  readonly related_entity_type: string | null;
  readonly related_entity_id: string | null;
  readonly resolved_at: string | null;
  readonly created_at: string;
}

export interface OperationalEventRow {
  readonly id: string;
  readonly facility_id: string;
  readonly medicine_id: string | null;
  readonly event_type:
    | "scheduled_delivery"
    | "procurement_review"
    | "transfer_milestone"
    | "demand_event";
  readonly severity: "critical" | "warning" | "info";
  readonly title: string;
  readonly reason: string;
  readonly recommended_action: string;
  readonly scheduled_date: string;
  readonly scheduled_time_label: string;
}

export interface DatabaseNetworkSnapshot {
  readonly scenarioConfig: ScenarioConfigRow;
  readonly facilities: readonly FacilityRow[];
  readonly medicines: readonly MedicineRow[];
  readonly batches: readonly InventoryBatchRow[];
  readonly policies: readonly InventoryPolicyRow[];
  readonly consumptionHistory: readonly ConsumptionHistoryRow[];
  readonly incomingShipments: readonly IncomingShipmentRow[];
  readonly transportEstimates: readonly TransportEstimateRow[];
  readonly transfers: readonly TransferRow[];
  readonly transferAllocations: readonly TransferAllocationRow[];
  readonly auditEvents: readonly AuditEventRow[];
}

const DOMAIN_AUDIT_ACTIONS: ReadonlySet<string> = new Set<AuditAction>([
  "TRANSFER_PROPOSED",
  "TRANSFER_APPROVED",
  "STOCK_RESERVED",
  "TRANSFER_DISPATCHED",
  "TRANSFER_RECEIVED",
  "INVENTORY_RECONCILED",
  "TRANSFER_REJECTED",
  "TRANSFER_CANCELLED",
  "MEDICINE_ADDED",
  "STOCK_RECEIVED",
]);

export function mapFacilityRowToDomain(row: FacilityRow): HospitalFacility {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    zone: row.zone,
    coordinates: {
      svgX: row.svg_x,
      svgY: row.svg_y,
      simulatedLat: Number(row.simulated_lat),
      simulatedLng: Number(row.simulated_lng),
    },
    storageCapabilities: [...row.storage_capabilities],
    contact: {
      pharmacyDeskPhone: row.pharmacy_desk_phone,
      coordinatorName: row.coordinator_name,
      extension: row.extension,
    },
    isSimulated: true,
  };
}

export function mapMedicineRowToDomain(row: MedicineRow): MedicineDefinition {
  return {
    id: row.id,
    skuCode: row.sku_code,
    name: row.name,
    genericName: row.generic_name,
    strength: row.strength,
    formulation: row.formulation,
    unit: row.unit,
    storageRequirement: row.storage_requirement,
    criticalityTier: row.criticality_tier,
    ...(row.category ? { category: row.category } : {}),
    minShelfLifeDaysForTransfer: row.min_shelf_life_days_for_transfer,
    isSimulated: true,
  };
}

export function mapBatchRowToDomain(row: InventoryBatchRow): InventoryBatch {
  return {
    id: row.id,
    facilityId: row.facility_id,
    medicineId: row.medicine_id,
    lotNumber: row.lot_number,
    quantity: row.quantity,
    reservedQuantity: row.reserved_quantity,
    expiryDateIso: row.expiry_date_iso,
    storageType: row.storage_type,
    status: row.status,
    receivedAtIso: row.received_at_iso,
    ...(row.source_transfer_id
      ? { sourceTransferId: row.source_transfer_id }
      : {}),
    isSimulated: true,
  };
}

export function mapPolicyRowToDomain(
  row: InventoryPolicyRow
): FacilityMedicinePolicy {
  return {
    facilityId: row.facility_id,
    medicineId: row.medicine_id,
    safetyStockUnits: row.safety_stock_units,
    immediateRequirementUnits: row.immediate_requirement_units,
    supplierLeadTimeDays: row.supplier_lead_time_days,
    planningPeriodDays: row.planning_period_days,
    isSimulated: true,
  };
}

export function mapConsumptionRowsToDomain(
  rows: readonly ConsumptionHistoryRow[]
): HistoricalConsumption[] {
  const grouped = new Map<
    string,
    {
      facilityId: string;
      medicineId: string;
      lookbackDays: number;
      dailyRecords: { dateIso: string; unitsConsumed: number }[];
    }
  >();

  for (const row of rows) {
    const key = `${row.facility_id}::${row.medicine_id}`;
    const existing = grouped.get(key);
    const point = {
      dateIso: row.consumption_date.slice(0, 10),
      unitsConsumed: row.units_consumed,
    };

    if (existing) {
      existing.dailyRecords.push(point);
      existing.lookbackDays = Math.max(
        existing.lookbackDays,
        row.lookback_window_days
      );
    } else {
      grouped.set(key, {
        facilityId: row.facility_id,
        medicineId: row.medicine_id,
        lookbackDays: row.lookback_window_days,
        dailyRecords: [point],
      });
    }
  }

  return Array.from(grouped.values()).map((entry) => ({
    facilityId: entry.facilityId,
    medicineId: entry.medicineId,
    lookbackDays: Math.max(entry.lookbackDays, entry.dailyRecords.length),
    dailyRecords: [...entry.dailyRecords].sort((a, b) =>
      a.dateIso.localeCompare(b.dateIso)
    ),
    isSimulated: true,
  }));
}

export function mapIncomingShipmentRowToDomain(
  row: IncomingShipmentRow
): IncomingShipment {
  return {
    id: row.id,
    facilityId: row.facility_id,
    medicineId: row.medicine_id,
    supplierName: row.supplier_name,
    quantity: row.quantity,
    expectedArrivalIso: row.expected_arrival_iso,
    confidence: row.confidence,
    status: row.status,
    isSimulated: true,
  };
}

export function mapTransportEstimateRowToDomain(
  row: TransportEstimateRow
): SimulatedTransportEstimate {
  return {
    fromFacilityId: row.from_facility_id,
    toFacilityId: row.to_facility_id,
    simulatedTransitMinutes: row.simulated_transit_minutes,
    approvalAndPrepMinutes: row.approval_and_prep_minutes,
    distanceKm: Number(row.distance_km),
    disclaimer: row.disclaimer,
    isSimulated: true,
  };
}

export function mapTransferRowToDomain(
  row: TransferRow,
  allocations: readonly TransferAllocationRow[]
): TransferProposal {
  const matching = allocations
    .filter(
      (a) => a.transfer_id === row.id && a.allocation_state !== "RELEASED"
    )
    .map<BatchAllocation>((a) => ({
      batchId: a.batch_id,
      lotNumber: a.lot_number,
      expiryDateIso: a.expiry_date_iso,
      units: a.allocated_units,
    }));

  return {
    id: row.id,
    medicineId: row.medicine_id,
    fromFacilityId: row.from_facility_id,
    toFacilityId: row.to_facility_id,
    requestedUnits: row.approved_units ?? row.requested_units,
    status: row.status,
    proposedAtIso: row.proposed_at_iso,
    proposedBy: row.proposed_by_name,
    approvedBy: row.approved_by_name,
    approvedAtIso: row.approved_at_iso,
    reservedAtIso: row.reserved_at_iso,
    dispatchedAtIso: row.dispatched_at_iso,
    receivedAtIso: row.received_at_iso,
    reconciledAtIso: row.reconciled_at_iso,
    closedBy: row.closed_by_name,
    closedAtIso: row.closed_at_iso,
    closureReason: row.closure_reason,
    batchAllocations: matching,
    simulatedEtaMinutes: row.simulated_eta_minutes,
    isSimulated: true,
  };
}

export function mapTransferAllocationsToReservations(
  transfers: readonly TransferRow[],
  allocations: readonly TransferAllocationRow[]
): InventoryReservation[] {
  const transferById = new Map(transfers.map((t) => [t.id, t]));
  const grouped = new Map<string, TransferAllocationRow[]>();

  for (const row of allocations) {
    const list = grouped.get(row.transfer_id);
    if (list) {
      list.push(row);
    } else {
      grouped.set(row.transfer_id, [row]);
    }
  }

  const reservations: InventoryReservation[] = [];

  for (const [transferId, rows] of grouped.entries()) {
    const transfer = transferById.get(transferId);
    if (!transfer) continue;

    const batchAllocations: BatchAllocation[] = rows.map((r) => ({
      batchId: r.batch_id,
      lotNumber: r.lot_number,
      expiryDateIso: r.expiry_date_iso,
      units: r.allocated_units,
    }));

    const active = rows.some((r) => r.allocation_state === "ACTIVE");
    const reservedUnits = rows.reduce((sum, r) => sum + r.allocated_units, 0);

    reservations.push({
      id: `res-${transfer.id}`,
      transferId: transfer.id,
      facilityId: transfer.from_facility_id,
      medicineId: transfer.medicine_id,
      reservedUnits,
      batchAllocations,
      createdAtIso: transfer.reserved_at_iso ?? rows[0].created_at,
      active,
      isSimulated: true,
    });
  }

  return reservations;
}

export function mapAuditEventRowToDomain(
  row: AuditEventRow
): AuditEvent | null {
  if (!DOMAIN_AUDIT_ACTIONS.has(row.action)) {
    return null;
  }

  return {
    id: row.id,
    timestampIso: row.timestamp_iso,
    actor: row.actor_name,
    action: row.action as AuditAction,
    transferId: row.transfer_id ?? row.entity_id ?? row.medicine_id ?? "",
    fromStatus: row.from_status,
    toStatus: row.to_status ?? "RECONCILED",
    medicineId: row.medicine_id ?? "",
    units: row.units,
    note: row.note,
    isSimulated: true,
  };
}

export interface NotificationReadRow {
  readonly notification_id: string;
  readonly user_id: string;
  readonly read_at: string;
}

export interface PersistedNotificationItem extends DerivedNotification {
  readonly dedupeKey: string;
  readonly isPersisted: true;
}

export function mapNotificationRowToDerived(
  row: NotificationRow,
  facilities: readonly HospitalFacility[],
  medicines: readonly MedicineDefinition[]
): PersistedNotificationItem {
  const facility = row.facility_id
    ? facilities.find((f) => f.id === row.facility_id)
    : undefined;
  const medicine = row.medicine_id
    ? medicines.find((m) => m.id === row.medicine_id)
    : undefined;

  let targetWorkspace: DerivedNotification["targetWorkspace"] = "overview";
  let targetSubTab: string | undefined;
  switch (row.category) {
    case "critical_shortage":
      targetWorkspace = "emergency-centre";
      break;
    case "upcoming_shortage":
      targetWorkspace = "predictive-intelligence";
      break;
    case "expiring_batch":
      targetWorkspace = "medicine-inventory";
      targetSubTab = "expiring-soon";
      break;
    case "eligible_surplus":
      targetWorkspace = "hospital-network";
      break;
    case "transfer_update":
      targetWorkspace = "transfers";
      break;
    case "supply_delay":
    case "procurement_recommendation":
      targetWorkspace = "procurement";
      break;
  }

  return {
    id: row.id,
    dedupeKey: row.dedupe_key,
    isPersisted: true,
    category: row.category,
    severity: row.severity,
    ...(row.facility_id ? { facilityId: row.facility_id } : {}),
    facilityName: facility?.name ?? "Regional Network",
    ...(row.medicine_id ? { medicineId: row.medicine_id } : {}),
    ...(medicine ? { medicineName: medicine.name } : {}),
    title: row.title,
    detail: row.message,
    recommendedAction: row.recommended_action ?? "Review in workspace",
    timestampLabel: row.created_at.slice(0, 16).replace("T", " "),
    targetWorkspace,
    ...(targetSubTab ? { targetSubTab } : {}),
  };
}

export function mapOperationalEventRowToCalendar(
  row: OperationalEventRow,
  facilities: readonly HospitalFacility[],
  medicines: readonly MedicineDefinition[]
): OperationalCalendarEvent {
  const facility = facilities.find((f) => f.id === row.facility_id);
  const medicine = row.medicine_id
    ? medicines.find((m) => m.id === row.medicine_id)
    : undefined;

  let targetWorkspace: OperationalCalendarEvent["targetWorkspace"] =
    "medicine-inventory";
  switch (row.event_type) {
    case "scheduled_delivery":
      targetWorkspace = "procurement";
      break;
    case "procurement_review":
      targetWorkspace = "procurement";
      break;
    case "transfer_milestone":
      targetWorkspace = "transfers";
      break;
    case "demand_event":
      targetWorkspace = "emergency-centre";
      break;
  }

  return {
    id: row.id,
    dateKey: row.scheduled_date.slice(0, 10),
    timeLabel: row.scheduled_time_label,
    type: row.event_type,
    scheduleKind: "scheduled",
    severity: row.severity,
    title: row.title,
    facilityId: row.facility_id,
    facilityName: facility?.name ?? row.facility_id,
    ...(row.medicine_id ? { medicineId: row.medicine_id } : {}),
    ...(medicine ? { medicineName: medicine.name } : {}),
    reason: row.reason,
    recommendedAction: row.recommended_action,
    targetWorkspace,
  };
}

export function mapDatabaseSnapshotToNetworkState(
  snapshot: DatabaseNetworkSnapshot
): SimulationNetworkState {
  const auditEvents = snapshot.auditEvents
    .map(mapAuditEventRowToDomain)
    .filter((event): event is AuditEvent => event !== null)
    .sort((a, b) => a.timestampIso.localeCompare(b.timestampIso));

  return {
    simulationClockIso: snapshot.scenarioConfig.simulation_clock_iso,
    simulationLabel: snapshot.scenarioConfig.simulation_label,
    facilities: snapshot.facilities.map(mapFacilityRowToDomain),
    medicines: snapshot.medicines.map(mapMedicineRowToDomain),
    batches: snapshot.batches.map(mapBatchRowToDomain),
    policies: snapshot.policies.map(mapPolicyRowToDomain),
    consumptionHistories: mapConsumptionRowsToDomain(
      snapshot.consumptionHistory
    ),
    incomingShipments: snapshot.incomingShipments.map(
      mapIncomingShipmentRowToDomain
    ),
    transportEstimates: snapshot.transportEstimates.map(
      mapTransportEstimateRowToDomain
    ),
    reservations: mapTransferAllocationsToReservations(
      snapshot.transfers,
      snapshot.transferAllocations
    ),
    transfers: snapshot.transfers.map((t) =>
      mapTransferRowToDomain(t, snapshot.transferAllocations)
    ),
    auditEvents,
    isSimulated: true,
  };
}
