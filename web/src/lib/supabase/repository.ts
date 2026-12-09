/**
 * MEDNEXUS Persistence Repository Abstraction
 *
 * Isolates business workflows from storage transport:
 * - DemoMednexusRepository wraps existing deterministic local state for preview mode.
 * - SupabaseMednexusRepository queries RLS-protected PostgreSQL views/tables and
 *   performs all state transitions strictly through atomic PostgreSQL RPCs.
 *
 * IMPORTANT: Connected Supabase repositories NEVER silently fall back to demo
 * state when an authenticated write or schema check fails. Errors propagate
 * explicitly with typed error metadata.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { createInitialSimulationState } from "../../data/simulated-network";
import {
  addMedicineWithInitialStock,
  receiveMedicineBatch,
} from "../../domain/inventory-mutations";
import type {
  CriticalityTier,
  FacilityId,
  MedicineId,
  MedicineUnit,
  SimulationNetworkState,
  StorageRequirement,
  TransferId,
} from "../../domain/types";
import {
  approveTransfer,
  cancelTransfer,
  confirmTransferReceipt,
  createTransferProposal,
  dispatchTransfer,
  reconcileTransfer,
  rejectTransfer,
  reserveTransferStock,
} from "../../domain/workflow";
import type { OperationalCalendarEvent } from "../../domain/calendar";
import {
  mapDatabaseSnapshotToNetworkState,
  mapNotificationRowToDerived,
  mapOperationalEventRowToCalendar,
  type AuditEventRow,
  type ConsumptionHistoryRow,
  type EmergencyRequestRow,
  type FacilityRow,
  type IncomingShipmentRow,
  type InventoryBatchRow,
  type InventoryPolicyRow,
  type MedicineRow,
  type NotificationReadRow,
  type NotificationRow,
  type OperationalEventRow,
  type PersistedNotificationItem,
  type ScenarioConfigRow,
  type TransferAllocationRow,
  type TransferRow,
  type TransportEstimateRow,
} from "./mappers";

export interface EmergencyRequestRecord {
  readonly id: string;
  readonly facilityId: FacilityId;
  readonly medicineId: MedicineId;
  readonly requestedUnits: number;
  readonly deliveryDeadlineMinutes: number;
  readonly status: "OPEN" | "IN_PROGRESS" | "FULFILLED" | "CANCELLED";
  readonly requestedByName: string;
  readonly notes: string | null;
  readonly createdAtIso: string;
}

export interface ConnectedWorkspaceSnapshot {
  readonly networkState: SimulationNetworkState;
  readonly transferVersions: Readonly<Record<string, number>>;
  readonly emergencyRequests: readonly EmergencyRequestRecord[];
  readonly persistedNotifications: readonly PersistedNotificationItem[];
  readonly readNotificationIds: readonly string[];
  readonly persistedCalendarEvents: readonly OperationalCalendarEvent[];
}

export type RepositoryErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "VALIDATION_ERROR"
  | "SCHEMA_MISSING"
  | "PERSISTENCE_ERROR";

export type RepositoryResult<T> =
  | { readonly ok: true; readonly data: T }
  | {
      readonly ok: false;
      readonly code: RepositoryErrorCode;
      readonly message: string;
    };

export interface CreateMedicineCommand {
  readonly name: string;
  readonly genericName?: string;
  readonly skuCode: string;
  readonly strength: string;
  readonly formulation: string;
  readonly unit: MedicineUnit;
  readonly category?: string;
  readonly storageRequirement: StorageRequirement;
  readonly criticalityTier?: CriticalityTier;
  readonly minShelfLifeDaysForTransfer?: number;
  readonly facilityId: FacilityId;
  readonly safetyStockUnits: number;
  readonly immediateRequirementUnits?: number;
  readonly initialQuantity?: number;
  readonly lotNumber?: string;
  readonly expiryDateIso?: string;
  readonly actorName: string;
}

export interface ReceiveStockCommand {
  readonly medicineId: MedicineId;
  readonly facilityId: FacilityId;
  readonly lotNumber: string;
  readonly quantity: number;
  readonly expiryDateIso: string;
  readonly supplierReference?: string;
  readonly incomingShipmentId?: string;
  readonly idempotencyKey?: string;
  readonly actorName: string;
}

export interface CreateEmergencyRequestCommand {
  readonly facilityId: FacilityId;
  readonly medicineId: MedicineId;
  readonly requestedUnits: number;
  readonly deliveryDeadlineMinutes?: number;
  readonly notes?: string;
}

export interface CreateTransferProposalCommand {
  readonly medicineId: MedicineId;
  readonly fromFacilityId: FacilityId;
  readonly toFacilityId: FacilityId;
  readonly requestedUnits: number;
  readonly emergencyRequestId?: string;
  readonly idempotencyKey?: string;
  readonly actorName: string;
  readonly simulatedEtaMinutes?: number | null;
}

export interface TransferTransitionCommand {
  readonly transferId: TransferId;
  readonly expectedVersion?: number;
  readonly approvedUnits?: number;
  readonly actorName: string;
  readonly reason?: string;
}

export interface MednexusRepository {
  readonly mode: "demo" | "supabase";
  loadNetworkState(): Promise<RepositoryResult<SimulationNetworkState>>;
  createMedicine(
    command: CreateMedicineCommand
  ): Promise<RepositoryResult<{ medicineId: string; batchId: string | null }>>;
  receiveStock(
    command: ReceiveStockCommand
  ): Promise<RepositoryResult<{ batchId: string }>>;
  createEmergencyRequest(
    command: CreateEmergencyRequestCommand
  ): Promise<RepositoryResult<{ requestId: string }>>;
  createTransferProposal(
    command: CreateTransferProposalCommand
  ): Promise<RepositoryResult<{ transferId: string }>>;
  approveTransfer(
    command: TransferTransitionCommand
  ): Promise<RepositoryResult<{ status: string }>>;
  reserveTransfer(
    command: TransferTransitionCommand
  ): Promise<RepositoryResult<{ status: string }>>;
  dispatchTransfer(
    command: TransferTransitionCommand
  ): Promise<RepositoryResult<{ status: string }>>;
  confirmTransferReceipt(
    command: TransferTransitionCommand
  ): Promise<RepositoryResult<{ status: string }>>;
  reconcileTransfer(
    command: TransferTransitionCommand
  ): Promise<RepositoryResult<{ status: string }>>;
  rejectTransfer(
    command: TransferTransitionCommand
  ): Promise<RepositoryResult<{ status: string }>>;
  cancelTransfer(
    command: TransferTransitionCommand
  ): Promise<RepositoryResult<{ status: string }>>;
  markNotificationRead(notificationId: string): Promise<RepositoryResult<void>>;
}

function classifyPostgresError(error: {
  code?: string;
  message: string;
}): { code: RepositoryErrorCode; message: string } {
  const pgCode = error.code ?? "";
  const msg = error.message;

  if (pgCode === "PGRST205" || pgCode === "42P01" || pgCode === "PGRST202") {
    return { code: "SCHEMA_MISSING", message: msg };
  }
  if (pgCode === "42501" || msg.toLowerCase().includes("not authorized")) {
    return { code: "FORBIDDEN", message: msg };
  }
  if (pgCode === "P0002" || msg.toLowerCase().includes("not found")) {
    return { code: "NOT_FOUND", message: msg };
  }
  if (
    pgCode === "40001" ||
    pgCode === "23505" ||
    msg.toLowerCase().includes("conflict") ||
    msg.toLowerCase().includes("already")
  ) {
    return { code: "CONFLICT", message: msg };
  }
  if (pgCode === "22023" || pgCode === "23514") {
    return { code: "VALIDATION_ERROR", message: msg };
  }
  if (msg.toLowerCase().includes("authentication")) {
    return { code: "UNAUTHENTICATED", message: msg };
  }

  return { code: "PERSISTENCE_ERROR", message: msg };
}

export class SupabaseMednexusRepository implements MednexusRepository {
  public readonly mode = "supabase" as const;

  constructor(private readonly supabase: SupabaseClient) {}

  public async loadNetworkState(): Promise<
    RepositoryResult<SimulationNetworkState>
  > {
    const [
      scenarioRes,
      facilitiesRes,
      medicinesRes,
      batchesRes,
      policiesRes,
      consumptionRes,
      shipmentsRes,
      transportRes,
      transfersRes,
      allocationsRes,
      auditRes,
    ] = await Promise.all([
      this.supabase.from("scenario_config").select("*").eq("id", "default").single(),
      this.supabase.from("facilities").select("*").order("id"),
      this.supabase.from("medicines").select("*").order("sku_code"),
      this.supabase.from("inventory_batches").select("*").order("expiry_date_iso"),
      this.supabase.from("inventory_policies").select("*"),
      this.supabase
        .from("consumption_history")
        .select("*")
        .order("consumption_date"),
      this.supabase.from("incoming_shipments").select("*"),
      this.supabase.from("transport_estimates").select("*"),
      this.supabase.from("transfers").select("*").order("proposed_at_iso"),
      this.supabase.from("transfer_allocations").select("*"),
      this.supabase.from("audit_events").select("*").order("timestamp_iso"),
    ]);

    const errors = [
      scenarioRes.error,
      facilitiesRes.error,
      medicinesRes.error,
      batchesRes.error,
      policiesRes.error,
      consumptionRes.error,
      shipmentsRes.error,
      transportRes.error,
      transfersRes.error,
      allocationsRes.error,
      auditRes.error,
    ].filter((err): err is NonNullable<typeof err> => err !== null);

    if (errors.length > 0) {
      const classified = classifyPostgresError(errors[0]);
      return { ok: false, ...classified };
    }

    const state = mapDatabaseSnapshotToNetworkState({
      scenarioConfig: scenarioRes.data as ScenarioConfigRow,
      facilities: (facilitiesRes.data ?? []) as FacilityRow[],
      medicines: (medicinesRes.data ?? []) as MedicineRow[],
      batches: (batchesRes.data ?? []) as InventoryBatchRow[],
      policies: (policiesRes.data ?? []) as InventoryPolicyRow[],
      consumptionHistory: (consumptionRes.data ?? []) as ConsumptionHistoryRow[],
      incomingShipments: (shipmentsRes.data ?? []) as IncomingShipmentRow[],
      transportEstimates: (transportRes.data ?? []) as TransportEstimateRow[],
      transfers: (transfersRes.data ?? []) as TransferRow[],
      transferAllocations: (allocationsRes.data ?? []) as TransferAllocationRow[],
      auditEvents: (auditRes.data ?? []) as AuditEventRow[],
    });

    return { ok: true, data: state };
  }

  public async loadWorkspaceSnapshot(): Promise<
    RepositoryResult<ConnectedWorkspaceSnapshot>
  > {
    const [
      scenarioRes,
      facilitiesRes,
      medicinesRes,
      batchesRes,
      policiesRes,
      consumptionRes,
      shipmentsRes,
      transportRes,
      transfersRes,
      allocationsRes,
      auditRes,
      emergencyRes,
      notifRes,
      notifReadsRes,
      opEventsRes,
    ] = await Promise.all([
      this.supabase.from("scenario_config").select("*").eq("id", "default").single(),
      this.supabase.from("facilities").select("*").order("id"),
      this.supabase.from("medicines").select("*").order("sku_code"),
      this.supabase.from("inventory_batches").select("*").order("expiry_date_iso"),
      this.supabase.from("inventory_policies").select("*"),
      this.supabase
        .from("consumption_history")
        .select("*")
        .order("consumption_date"),
      this.supabase.from("incoming_shipments").select("*"),
      this.supabase.from("transport_estimates").select("*"),
      this.supabase.from("transfers").select("*").order("proposed_at_iso"),
      this.supabase.from("transfer_allocations").select("*"),
      this.supabase.from("audit_events").select("*").order("timestamp_iso"),
      this.supabase
        .from("emergency_requests")
        .select("*")
        .order("created_at", { ascending: false }),
      this.supabase
        .from("notifications")
        .select("*")
        .is("resolved_at", null)
        .order("created_at", { ascending: false }),
      this.supabase.from("notification_reads").select("*"),
      this.supabase
        .from("operational_events")
        .select("*")
        .order("scheduled_date"),
    ]);

    const errors = [
      scenarioRes.error,
      facilitiesRes.error,
      medicinesRes.error,
      batchesRes.error,
      policiesRes.error,
      consumptionRes.error,
      shipmentsRes.error,
      transportRes.error,
      transfersRes.error,
      allocationsRes.error,
      auditRes.error,
      emergencyRes.error,
      notifRes.error,
      notifReadsRes.error,
      opEventsRes.error,
    ].filter((err): err is NonNullable<typeof err> => err !== null);

    if (errors.length > 0) {
      const classified = classifyPostgresError(errors[0]);
      return { ok: false, ...classified };
    }

    const transferRows = (transfersRes.data ?? []) as TransferRow[];
    const networkState = mapDatabaseSnapshotToNetworkState({
      scenarioConfig: scenarioRes.data as ScenarioConfigRow,
      facilities: (facilitiesRes.data ?? []) as FacilityRow[],
      medicines: (medicinesRes.data ?? []) as MedicineRow[],
      batches: (batchesRes.data ?? []) as InventoryBatchRow[],
      policies: (policiesRes.data ?? []) as InventoryPolicyRow[],
      consumptionHistory: (consumptionRes.data ?? []) as ConsumptionHistoryRow[],
      incomingShipments: (shipmentsRes.data ?? []) as IncomingShipmentRow[],
      transportEstimates: (transportRes.data ?? []) as TransportEstimateRow[],
      transfers: transferRows,
      transferAllocations: (allocationsRes.data ?? []) as TransferAllocationRow[],
      auditEvents: (auditRes.data ?? []) as AuditEventRow[],
    });

    const transferVersions: Record<string, number> = {};
    for (const tr of transferRows) {
      transferVersions[tr.id] = tr.version;
    }

    const emergencyRequests = ((emergencyRes.data ?? []) as EmergencyRequestRow[]).map<EmergencyRequestRecord>(
      (r) => ({
        id: r.id,
        facilityId: r.facility_id,
        medicineId: r.medicine_id,
        requestedUnits: r.requested_units,
        deliveryDeadlineMinutes: r.delivery_deadline_minutes,
        status: r.status,
        requestedByName: r.requested_by_name,
        notes: r.notes,
        createdAtIso: r.created_at,
      })
    );

    const persistedNotifications = ((notifRes.data ?? []) as NotificationRow[]).map(
      (row) =>
        mapNotificationRowToDerived(
          row,
          networkState.facilities,
          networkState.medicines
        )
    );

    const readNotificationIds = (
      (notifReadsRes.data ?? []) as NotificationReadRow[]
    ).map((r) => r.notification_id);

    const persistedCalendarEvents = (
      (opEventsRes.data ?? []) as OperationalEventRow[]
    ).map((row) =>
      mapOperationalEventRowToCalendar(
        row,
        networkState.facilities,
        networkState.medicines
      )
    );

    return {
      ok: true,
      data: {
        networkState,
        transferVersions,
        emergencyRequests,
        persistedNotifications,
        readNotificationIds,
        persistedCalendarEvents,
      },
    };
  }

  public async createMedicine(
    command: CreateMedicineCommand
  ): Promise<RepositoryResult<{ medicineId: string; batchId: string | null }>> {
    const { data, error } = await this.supabase.rpc("rpc_create_medicine", {
      p_name: command.name,
      p_sku_code: command.skuCode,
      p_strength: command.strength,
      p_formulation: command.formulation,
      p_unit: command.unit,
      p_storage_requirement: command.storageRequirement,
      p_facility_id: command.facilityId,
      p_safety_stock_units: command.safetyStockUnits,
      p_immediate_requirement_units: command.immediateRequirementUnits ?? null,
      p_category: command.category ?? "General Formulary",
      p_criticality_tier: command.criticalityTier ?? "essential",
      p_min_shelf_life_days: command.minShelfLifeDaysForTransfer ?? 14,
      p_generic_name: command.genericName ?? null,
      p_initial_quantity: command.initialQuantity ?? 0,
      p_lot_number: command.lotNumber ?? null,
      p_expiry_date_iso: command.expiryDateIso ?? null,
    });

    if (error) {
      return { ok: false, ...classifyPostgresError(error) };
    }

    const payload = (data ?? {}) as {
      medicine_id?: string;
      batch_id?: string | null;
    };
    return {
      ok: true,
      data: {
        medicineId: payload.medicine_id ?? "",
        batchId: payload.batch_id ?? null,
      },
    };
  }

  public async receiveStock(
    command: ReceiveStockCommand
  ): Promise<RepositoryResult<{ batchId: string }>> {
    const { data, error } = await this.supabase.rpc("rpc_receive_stock", {
      p_medicine_id: command.medicineId,
      p_facility_id: command.facilityId,
      p_lot_number: command.lotNumber,
      p_quantity: command.quantity,
      p_expiry_date_iso: command.expiryDateIso,
      p_supplier_reference: command.supplierReference ?? null,
      p_incoming_shipment_id: command.incomingShipmentId ?? null,
      p_idempotency_key: command.idempotencyKey ?? null,
    });

    if (error) {
      return { ok: false, ...classifyPostgresError(error) };
    }

    const payload = (data ?? {}) as { batch_id?: string };
    return { ok: true, data: { batchId: payload.batch_id ?? "" } };
  }

  public async createEmergencyRequest(
    command: CreateEmergencyRequestCommand
  ): Promise<RepositoryResult<{ requestId: string }>> {
    const { data, error } = await this.supabase.rpc(
      "rpc_create_emergency_request",
      {
        p_facility_id: command.facilityId,
        p_medicine_id: command.medicineId,
        p_requested_units: command.requestedUnits,
        p_delivery_deadline_minutes: command.deliveryDeadlineMinutes ?? 60,
        p_notes: command.notes ?? null,
      }
    );

    if (error) {
      return { ok: false, ...classifyPostgresError(error) };
    }

    const payload = (data ?? {}) as {
      emergency_request_id?: string;
      id?: string;
    };
    return {
      ok: true,
      data: { requestId: payload.emergency_request_id ?? payload.id ?? "" },
    };
  }

  public async createTransferProposal(
    command: CreateTransferProposalCommand
  ): Promise<RepositoryResult<{ transferId: string }>> {
    const { data, error } = await this.supabase.rpc(
      "rpc_create_transfer_proposal",
      {
        p_medicine_id: command.medicineId,
        p_from_facility_id: command.fromFacilityId,
        p_to_facility_id: command.toFacilityId,
        p_requested_units: command.requestedUnits,
        p_emergency_request_id: command.emergencyRequestId ?? null,
        p_idempotency_key: command.idempotencyKey ?? null,
      }
    );

    if (error) {
      return { ok: false, ...classifyPostgresError(error) };
    }

    const payload = (data ?? {}) as { transfer_id?: string; id?: string };
    return {
      ok: true,
      data: { transferId: payload.transfer_id ?? payload.id ?? "" },
    };
  }

  private async runTransferRpc(
    rpcName: string,
    params: Record<string, unknown>
  ): Promise<RepositoryResult<{ status: string }>> {
    const { data, error } = await this.supabase.rpc(rpcName, params);
    if (error) {
      return { ok: false, ...classifyPostgresError(error) };
    }
    const payload = (data ?? {}) as { status?: string };
    return { ok: true, data: { status: payload.status ?? "" } };
  }

  public async approveTransfer(command: TransferTransitionCommand) {
    return this.runTransferRpc("rpc_approve_transfer", {
      p_transfer_id: command.transferId,
      p_expected_version: command.expectedVersion ?? null,
      p_approved_units: command.approvedUnits ?? null,
    });
  }

  public async reserveTransfer(command: TransferTransitionCommand) {
    return this.runTransferRpc("rpc_reserve_transfer", {
      p_transfer_id: command.transferId,
      p_expected_version: command.expectedVersion ?? null,
    });
  }

  public async dispatchTransfer(command: TransferTransitionCommand) {
    return this.runTransferRpc("rpc_dispatch_transfer", {
      p_transfer_id: command.transferId,
      p_expected_version: command.expectedVersion ?? null,
    });
  }

  public async confirmTransferReceipt(command: TransferTransitionCommand) {
    return this.runTransferRpc("rpc_confirm_transfer_receipt", {
      p_transfer_id: command.transferId,
      p_expected_version: command.expectedVersion ?? null,
    });
  }

  public async reconcileTransfer(command: TransferTransitionCommand) {
    return this.runTransferRpc("rpc_reconcile_transfer", {
      p_transfer_id: command.transferId,
      p_expected_version: command.expectedVersion ?? null,
    });
  }

  public async rejectTransfer(command: TransferTransitionCommand) {
    return this.runTransferRpc("rpc_reject_transfer", {
      p_transfer_id: command.transferId,
      p_reason: command.reason ?? "Rejected by approver",
      p_expected_version: command.expectedVersion ?? null,
    });
  }

  public async cancelTransfer(command: TransferTransitionCommand) {
    return this.runTransferRpc("rpc_cancel_transfer", {
      p_transfer_id: command.transferId,
      p_reason: command.reason ?? "Cancelled by coordinator",
      p_expected_version: command.expectedVersion ?? null,
    });
  }

  public async markNotificationRead(
    notificationId: string
  ): Promise<RepositoryResult<void>> {
    const { error } = await this.supabase.rpc("rpc_mark_notification_read", {
      p_notification_id: notificationId,
    });
    if (error) {
      return { ok: false, ...classifyPostgresError(error) };
    }
    return { ok: true, data: undefined };
  }
}

export class DemoMednexusRepository implements MednexusRepository {
  public readonly mode = "demo" as const;
  private state: SimulationNetworkState;
  private readNotifications = new Set<string>();

  constructor(initialState: SimulationNetworkState = createInitialSimulationState()) {
    this.state = initialState;
  }

  public async loadNetworkState(): Promise<
    RepositoryResult<SimulationNetworkState>
  > {
    return { ok: true, data: this.state };
  }

  public async createMedicine(
    command: CreateMedicineCommand
  ): Promise<RepositoryResult<{ medicineId: string; batchId: string | null }>> {
    const result = addMedicineWithInitialStock({
      state: this.state,
      name: command.name,
      genericName: command.genericName,
      skuCode: command.skuCode,
      strength: command.strength,
      formulation: command.formulation,
      unit: command.unit,
      category: command.category,
      storageRequirement: command.storageRequirement,
      criticalityTier: command.criticalityTier,
      minShelfLifeDaysForTransfer: command.minShelfLifeDaysForTransfer,
      facilityId: command.facilityId,
      safetyStockUnits: command.safetyStockUnits,
      immediateRequirementUnits: command.immediateRequirementUnits,
      initialQuantity: command.initialQuantity,
      lotNumber: command.lotNumber,
      expiryDateIso: command.expiryDateIso,
      actor: command.actorName,
    });

    if (!result.ok) {
      return { ok: false, code: "VALIDATION_ERROR", message: result.error };
    }

    this.state = result.state;
    return {
      ok: true,
      data: {
        medicineId: result.medicine.id,
        batchId: result.batch?.id ?? null,
      },
    };
  }

  public async receiveStock(
    command: ReceiveStockCommand
  ): Promise<RepositoryResult<{ batchId: string }>> {
    const result = receiveMedicineBatch({
      state: this.state,
      medicineId: command.medicineId,
      facilityId: command.facilityId,
      lotNumber: command.lotNumber,
      quantity: command.quantity,
      expiryDateIso: command.expiryDateIso,
      supplierReference: command.supplierReference,
      actor: command.actorName,
    });

    if (!result.ok || !result.batch) {
      return {
        ok: false,
        code: "VALIDATION_ERROR",
        message: result.ok ? "No batch updated" : result.error,
      };
    }

    this.state = result.state;
    return { ok: true, data: { batchId: result.batch.id } };
  }

  public async createEmergencyRequest(
    command: CreateEmergencyRequestCommand
  ): Promise<RepositoryResult<{ requestId: string }>> {
    if (command.requestedUnits <= 0) {
      return {
        ok: false,
        code: "VALIDATION_ERROR",
        message: "Requested units must be a positive integer.",
      };
    }
    return {
      ok: true,
      data: { requestId: `req-demo-${this.state.transfers.length + 1}` },
    };
  }

  public async createTransferProposal(
    command: CreateTransferProposalCommand
  ): Promise<RepositoryResult<{ transferId: string }>> {
    const result = createTransferProposal({
      state: this.state,
      transferId: `tr-demo-${this.state.transfers.length + 1}`,
      medicineId: command.medicineId,
      fromFacilityId: command.fromFacilityId,
      toFacilityId: command.toFacilityId,
      requestedUnits: command.requestedUnits,
      proposedBy: command.actorName,
    });
    if (!result.ok) {
      return { ok: false, code: "VALIDATION_ERROR", message: result.error };
    }
    this.state = result.state;
    return { ok: true, data: { transferId: result.transfer.id } };
  }

  public async approveTransfer(command: TransferTransitionCommand) {
    const res = approveTransfer({
      state: this.state,
      transferId: command.transferId,
      approvedBy: command.actorName,
    });
    if (!res.ok) {
      return { ok: false as const, code: "CONFLICT" as const, message: res.error };
    }
    this.state = res.state;
    return { ok: true as const, data: { status: res.transfer.status } };
  }

  public async reserveTransfer(command: TransferTransitionCommand) {
    const res = reserveTransferStock({
      state: this.state,
      transferId: command.transferId,
      actor: command.actorName,
    });
    if (!res.ok) {
      return { ok: false as const, code: "CONFLICT" as const, message: res.error };
    }
    this.state = res.state;
    return { ok: true as const, data: { status: res.transfer.status } };
  }

  public async dispatchTransfer(command: TransferTransitionCommand) {
    const res = dispatchTransfer({
      state: this.state,
      transferId: command.transferId,
      actor: command.actorName,
    });
    if (!res.ok) {
      return { ok: false as const, code: "CONFLICT" as const, message: res.error };
    }
    this.state = res.state;
    return { ok: true as const, data: { status: res.transfer.status } };
  }

  public async confirmTransferReceipt(command: TransferTransitionCommand) {
    const res = confirmTransferReceipt({
      state: this.state,
      transferId: command.transferId,
      receivedBy: command.actorName,
    });
    if (!res.ok) {
      return { ok: false as const, code: "CONFLICT" as const, message: res.error };
    }
    this.state = res.state;
    return { ok: true as const, data: { status: res.transfer.status } };
  }

  public async reconcileTransfer(command: TransferTransitionCommand) {
    const res = reconcileTransfer({
      state: this.state,
      transferId: command.transferId,
      reconciledBy: command.actorName,
    });
    if (!res.ok) {
      return { ok: false as const, code: "CONFLICT" as const, message: res.error };
    }
    this.state = res.state;
    return { ok: true as const, data: { status: res.transfer.status } };
  }

  public async rejectTransfer(command: TransferTransitionCommand) {
    const res = rejectTransfer({
      state: this.state,
      transferId: command.transferId,
      rejectedBy: command.actorName,
      reason: command.reason ?? "Rejected",
    });
    if (!res.ok) {
      return { ok: false as const, code: "CONFLICT" as const, message: res.error };
    }
    this.state = res.state;
    return { ok: true as const, data: { status: res.transfer.status } };
  }

  public async cancelTransfer(command: TransferTransitionCommand) {
    const res = cancelTransfer({
      state: this.state,
      transferId: command.transferId,
      cancelledBy: command.actorName,
      reason: command.reason ?? "Cancelled",
    });
    if (!res.ok) {
      return { ok: false as const, code: "CONFLICT" as const, message: res.error };
    }
    this.state = res.state;
    return { ok: true as const, data: { status: res.transfer.status } };
  }

  public async markNotificationRead(
    notificationId: string
  ): Promise<RepositoryResult<void>> {
    this.readNotifications.add(notificationId);
    return { ok: true, data: undefined };
  }
}
