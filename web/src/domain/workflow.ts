/**
 * MEDNEXUS Transfer State Machine
 * Pure, immutable simulation workflow enforcing closed-loop supply-chain invariants:
 * PROPOSED -> APPROVED -> RESERVED -> DISPATCHED -> RECEIVED -> RECONCILED
 * with valid REJECTED and CANCELLED paths.
 *
 * NOTE: Pure simulation logic only; does not provide database-level concurrency or auth enforcement.
 */

import {
  getBatchUnreservedUnits,
  isBatchExpired,
  sortBatchesFefo,
} from "./expiry";
import { assessTransferableStock } from "./transfer-eligibility";
import type {
  AuditAction,
  AuditEvent,
  BatchAllocation,
  FacilityId,
  InventoryBatch,
  InventoryReservation,
  MedicineId,
  SimulationNetworkState,
  TransferId,
  TransferProposal,
  TransferStatus,
} from "./types";

export type WorkflowErrorCode =
  | "TRANSFER_NOT_FOUND"
  | "INVALID_TRANSITION"
  | "MISSING_HUMAN_ACTOR"
  | "INVALID_QUANTITY"
  | "SAME_FACILITY"
  | "MEDICINE_NOT_FOUND"
  | "FACILITY_NOT_FOUND"
  | "DUPLICATE_RESERVATION"
  | "DUPLICATE_TRANSFER"
  | "INVALID_TRANSFER_ID"
  | "MISSING_DONOR_POLICY"
  | "INCOMPATIBLE_STORAGE"
  | "SAFETY_STOCK_VIOLATION"
  | "INVALID_BATCH_ALLOCATION"
  | "BATCH_NO_LONGER_USABLE"
  | "INSUFFICIENT_USABLE_INVENTORY"
  | "NEGATIVE_INVENTORY_PREVENTED"
  | "MISSING_RESERVATION"
  | "MISSING_REASON";

export type WorkflowResult =
  | {
      readonly ok: true;
      readonly state: SimulationNetworkState;
      readonly transfer: TransferProposal;
      readonly auditEvent: AuditEvent;
    }
  | {
      readonly ok: false;
      readonly code: WorkflowErrorCode;
      readonly error: string;
    };

function makeAuditEvent(params: {
  state: SimulationNetworkState;
  actor: string;
  action: AuditAction;
  transferId: TransferId;
  fromStatus: TransferStatus | null;
  toStatus: TransferStatus;
  medicineId: MedicineId;
  units: number;
  note: string;
  timestampIso: string;
}): AuditEvent {
  return {
    id: `audit-${params.state.auditEvents.length + 1}-${params.transferId}`,
    timestampIso: params.timestampIso,
    actor: params.actor,
    action: params.action,
    transferId: params.transferId,
    fromStatus: params.fromStatus,
    toStatus: params.toStatus,
    medicineId: params.medicineId,
    units: params.units,
    note: params.note,
    isSimulated: true,
  };
}

function fail(code: WorkflowErrorCode, error: string): WorkflowResult {
  return { ok: false, code, error };
}

function requireActor(actor: string): string | null {
  const trimmed = actor.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function replaceTransfer(
  transfers: readonly TransferProposal[],
  updated: TransferProposal
): readonly TransferProposal[] {
  return transfers.map((t) => (t.id === updated.id ? updated : t));
}

export function getTotalNetworkInventoryForMedicine(
  state: SimulationNetworkState,
  medicineId: MedicineId
): {
  readonly facilityPhysicalUnits: number;
  readonly inTransitUnits: number;
  readonly totalConservedUnits: number;
} {
  const facilityPhysicalUnits = state.batches
    .filter((b) => b.medicineId === medicineId)
    .reduce((sum, b) => sum + b.quantity, 0);

  const inTransitUnits = state.transfers
    .filter((t) => t.medicineId === medicineId && t.status === "DISPATCHED")
    .reduce((sum, t) => sum + t.requestedUnits, 0);

  return {
    facilityPhysicalUnits,
    inTransitUnits,
    totalConservedUnits: facilityPhysicalUnits + inTransitUnits,
  };
}

export function createTransferProposal(params: {
  state: SimulationNetworkState;
  transferId: TransferId;
  medicineId: MedicineId;
  fromFacilityId: FacilityId;
  toFacilityId: FacilityId;
  requestedUnits: number;
  proposedBy: string;
  timestampIso?: string;
}): WorkflowResult {
  const {
    state,
    transferId,
    medicineId,
    fromFacilityId,
    toFacilityId,
    requestedUnits,
    proposedBy,
    timestampIso = state.simulationClockIso,
  } = params;

  const actor = requireActor(proposedBy);
  if (!actor) {
    return fail("MISSING_HUMAN_ACTOR", "A non-empty proposer identifier is required.");
  }
  if (!transferId.trim()) {
    return fail("INVALID_TRANSFER_ID", "A non-empty transfer identifier is required.");
  }
  if (state.transfers.some((transfer) => transfer.id === transferId)) {
    return fail("DUPLICATE_TRANSFER", `Transfer already exists: ${transferId}`);
  }
  if (!Number.isSafeInteger(requestedUnits) || requestedUnits <= 0) {
    return fail("INVALID_QUANTITY", "Requested transfer units must be a positive integer.");
  }
  if (fromFacilityId === toFacilityId) {
    return fail("SAME_FACILITY", "Donor and recipient facilities must be distinct.");
  }
  if (!state.medicines.some((m) => m.id === medicineId)) {
    return fail("MEDICINE_NOT_FOUND", `Unknown medicine: ${medicineId}`);
  }
  if (
    !state.facilities.some((f) => f.id === fromFacilityId) ||
    !state.facilities.some((f) => f.id === toFacilityId)
  ) {
    return fail("FACILITY_NOT_FOUND", "Unknown donor or recipient facility.");
  }

  const route = state.transportEstimates.find(
    (r) => r.fromFacilityId === fromFacilityId && r.toFacilityId === toFacilityId
  );

  const transfer: TransferProposal = {
    id: transferId,
    medicineId,
    fromFacilityId,
    toFacilityId,
    requestedUnits,
    status: "PROPOSED",
    proposedAtIso: timestampIso,
    proposedBy: actor,
    approvedBy: null,
    approvedAtIso: null,
    reservedAtIso: null,
    dispatchedAtIso: null,
    receivedAtIso: null,
    reconciledAtIso: null,
    closedBy: null,
    closedAtIso: null,
    closureReason: null,
    batchAllocations: [],
    simulatedEtaMinutes: route
      ? route.simulatedTransitMinutes + route.approvalAndPrepMinutes
      : null,
    isSimulated: true,
  };

  const auditEvent = makeAuditEvent({
    state,
    actor,
    action: "TRANSFER_PROPOSED",
    transferId,
    fromStatus: null,
    toStatus: "PROPOSED",
    medicineId,
    units: requestedUnits,
    note: `Proposed transfer of ${requestedUnits} units from ${fromFacilityId} to ${toFacilityId} (awaiting human approval).`,
    timestampIso,
  });

  return {
    ok: true,
    state: {
      ...state,
      transfers: [...state.transfers, transfer],
      auditEvents: [...state.auditEvents, auditEvent],
    },
    transfer,
    auditEvent,
  };
}

export function approveTransfer(params: {
  state: SimulationNetworkState;
  transferId: TransferId;
  approvedBy: string;
  timestampIso?: string;
}): WorkflowResult {
  const {
    state,
    transferId,
    approvedBy,
    timestampIso = state.simulationClockIso,
  } = params;

  const actor = requireActor(approvedBy);
  if (!actor) {
    return fail(
      "MISSING_HUMAN_ACTOR",
      "Explicit human approver identity is required to approve a transfer."
    );
  }

  const existing = state.transfers.find((t) => t.id === transferId);
  if (!existing) {
    return fail("TRANSFER_NOT_FOUND", `Transfer not found: ${transferId}`);
  }
  if (existing.status !== "PROPOSED") {
    return fail(
      "INVALID_TRANSITION",
      `Cannot approve transfer in status ${existing.status}; must be PROPOSED.`
    );
  }

  const updated: TransferProposal = {
    ...existing,
    status: "APPROVED",
    approvedBy: actor,
    approvedAtIso: timestampIso,
  };

  const auditEvent = makeAuditEvent({
    state,
    actor,
    action: "TRANSFER_APPROVED",
    transferId,
    fromStatus: "PROPOSED",
    toStatus: "APPROVED",
    medicineId: existing.medicineId,
    units: existing.requestedUnits,
    note: `Human approval recorded by ${actor}. Stock reservation and dispatch remain explicit subsequent steps.`,
    timestampIso,
  });

  return {
    ok: true,
    state: {
      ...state,
      transfers: replaceTransfer(state.transfers, updated),
      auditEvents: [...state.auditEvents, auditEvent],
    },
    transfer: updated,
    auditEvent,
  };
}

export function reserveTransferStock(params: {
  state: SimulationNetworkState;
  transferId: TransferId;
  actor: string;
  timestampIso?: string;
}): WorkflowResult {
  const {
    state,
    transferId,
    actor: rawActor,
    timestampIso = state.simulationClockIso,
  } = params;

  const actor = requireActor(rawActor);
  if (!actor) {
    return fail("MISSING_HUMAN_ACTOR", "Actor identifier is required to reserve stock.");
  }

  const existing = state.transfers.find((t) => t.id === transferId);
  if (!existing) {
    return fail("TRANSFER_NOT_FOUND", `Transfer not found: ${transferId}`);
  }
  if (existing.status !== "APPROVED") {
    return fail(
      "INVALID_TRANSITION",
      `Cannot reserve stock for transfer in status ${existing.status}; explicit APPROVED status is required first.`
    );
  }

  const alreadyReserved = state.reservations.some(
    (r) => r.transferId === transferId && r.active
  );
  if (alreadyReserved || existing.batchAllocations.length > 0) {
    return fail(
      "DUPLICATE_RESERVATION",
      `Active reservation already exists for transfer ${transferId}.`
    );
  }

  const medicine = state.medicines.find((m) => m.id === existing.medicineId);
  if (!medicine) {
    return fail("MEDICINE_NOT_FOUND", `Unknown medicine: ${existing.medicineId}`);
  }

  const donorFacility = state.facilities.find((f) => f.id === existing.fromFacilityId);
  const recipientFacility = state.facilities.find((f) => f.id === existing.toFacilityId);
  if (!donorFacility || !recipientFacility) {
    return fail("FACILITY_NOT_FOUND", "Unknown donor or recipient facility.");
  }
  if (!Number.isSafeInteger(existing.requestedUnits) || existing.requestedUnits <= 0) {
    return fail("INVALID_QUANTITY", "Requested transfer units must be a positive safe integer.");
  }
  const stock = assessTransferableStock({
    donorFacility, recipientFacility, medicine, batches: state.batches,
    policies: state.policies, evaluatedAtIso: timestampIso,
  });
  if (!stock.hasValidPolicy) {
    return fail("MISSING_DONOR_POLICY", "A valid donor safety-stock policy is required.");
  }
  if (!stock.compatibleStorage) {
    return fail("INCOMPATIBLE_STORAGE", "Donor and recipient must support the required medicine storage.");
  }
  if (stock.storageMatchedEligibleUnits < existing.requestedUnits) {
    return fail("INSUFFICIENT_USABLE_INVENTORY", "Insufficient eligible, storage-compatible unreserved stock.");
  }
  if (stock.eligibleTransferableUnits < existing.requestedUnits) {
    return fail("SAFETY_STOCK_VIOLATION", "Reservation would breach the donor's protected safety stock.");
  }
  const candidateBatches = sortBatchesFefo(stock.eligibleBatches);

  let remainingNeeded = existing.requestedUnits;
  const allocations: BatchAllocation[] = [];
  const allocationByBatchId = new Map<string, number>();

  for (const batch of candidateBatches) {
    if (remainingNeeded <= 0) {
      break;
    }
    const available = getBatchUnreservedUnits(batch);
    const take = Math.min(available, remainingNeeded);
    if (take > 0) {
      allocations.push({
        batchId: batch.id,
        lotNumber: batch.lotNumber,
        expiryDateIso: batch.expiryDateIso,
        units: take,
      });
      allocationByBatchId.set(batch.id, take);
      remainingNeeded -= take;
    }
  }

  if (remainingNeeded > 0) {
    return fail(
      "INSUFFICIENT_USABLE_INVENTORY",
      `Insufficient eligible unreserved stock at ${existing.fromFacilityId}: short by ${remainingNeeded} units.`
    );
  }

  const updatedBatches: InventoryBatch[] = state.batches.map((batch) => {
    const addReserved = allocationByBatchId.get(batch.id);
    if (!addReserved) {
      return batch;
    }
    return {
      ...batch,
      reservedQuantity: batch.reservedQuantity + addReserved,
    };
  });

  const reservation: InventoryReservation = {
    id: `res-${state.reservations.length + 1}-${transferId}`,
    transferId,
    facilityId: existing.fromFacilityId,
    medicineId: existing.medicineId,
    reservedUnits: existing.requestedUnits,
    batchAllocations: allocations,
    createdAtIso: timestampIso,
    active: true,
    isSimulated: true,
  };

  const updatedTransfer: TransferProposal = {
    ...existing,
    status: "RESERVED",
    reservedAtIso: timestampIso,
    batchAllocations: allocations,
  };

  const auditEvent = makeAuditEvent({
    state,
    actor,
    action: "STOCK_RESERVED",
    transferId,
    fromStatus: "APPROVED",
    toStatus: "RESERVED",
    medicineId: existing.medicineId,
    units: existing.requestedUnits,
    note: `Reserved ${existing.requestedUnits} units across ${allocations.length} FEFO batch(es) at ${existing.fromFacilityId}.`,
    timestampIso,
  });

  return {
    ok: true,
    state: {
      ...state,
      batches: updatedBatches,
      reservations: [...state.reservations, reservation],
      transfers: replaceTransfer(state.transfers, updatedTransfer),
      auditEvents: [...state.auditEvents, auditEvent],
    },
    transfer: updatedTransfer,
    auditEvent,
  };
}

export function dispatchTransfer(params: {
  state: SimulationNetworkState;
  transferId: TransferId;
  actor: string;
  timestampIso?: string;
}): WorkflowResult {
  const {
    state,
    transferId,
    actor: rawActor,
    timestampIso = state.simulationClockIso,
  } = params;

  const actor = requireActor(rawActor);
  if (!actor) {
    return fail("MISSING_HUMAN_ACTOR", "Actor identifier is required to dispatch.");
  }

  const existing = state.transfers.find((t) => t.id === transferId);
  if (!existing) {
    return fail("TRANSFER_NOT_FOUND", `Transfer not found: ${transferId}`);
  }
  if (existing.status !== "RESERVED") {
    return fail(
      "INVALID_TRANSITION",
      `Cannot dispatch transfer in status ${existing.status}; stock must be RESERVED first.`
    );
  }

  const reservation = state.reservations.find(
    (r) => r.transferId === transferId && r.active
  );
  if (!reservation || existing.batchAllocations.length === 0) {
    return fail(
      "MISSING_RESERVATION",
      `Cannot dispatch transfer ${transferId} without an active stock reservation.`
    );
  }

  const medicine = state.medicines.find((m) => m.id === existing.medicineId);
  if (!medicine) {
    return fail("MEDICINE_NOT_FOUND", `Unknown medicine: ${existing.medicineId}`);
  }
  const allocationByBatchId = new Map<string, number>();
  let allocatedUnits = 0;
  for (const alloc of existing.batchAllocations) {
    if (!Number.isSafeInteger(alloc.units) || alloc.units <= 0 || allocationByBatchId.has(alloc.batchId)) {
      return fail("INVALID_BATCH_ALLOCATION", "Dispatch requires unique batch allocations with positive integer quantities.");
    }
    allocationByBatchId.set(alloc.batchId, alloc.units);
    allocatedUnits += alloc.units;
  }
  if (allocatedUnits !== existing.requestedUnits || reservation.reservedUnits !== allocatedUnits ||
      reservation.batchAllocations.length !== allocationByBatchId.size ||
      new Set(reservation.batchAllocations.map((alloc) => alloc.batchId)).size !== allocationByBatchId.size ||
      reservation.batchAllocations.some((alloc) => allocationByBatchId.get(alloc.batchId) !== alloc.units)) {
    return fail("INVALID_BATCH_ALLOCATION", "Reserved and authorized allocation totals do not match.");
  }

  // Validate every allocation before mutating any stock (matches the transactional dispatch guard).
  const batchById = new Map(state.batches.map((batch) => [batch.id, batch]));
  for (const [batchId, deduct] of allocationByBatchId) {
    const batch = batchById.get(batchId);
    if (!batch || batch.facilityId !== existing.fromFacilityId || batch.medicineId !== existing.medicineId) {
      return fail("INVALID_BATCH_ALLOCATION", `Allocated batch ${batchId} is missing or does not belong to the donor and medicine.`);
    }
    if (batch.status !== "usable" || isBatchExpired(batch, timestampIso) ||
        batch.storageType !== medicine.storageRequirement) {
      return fail("BATCH_NO_LONGER_USABLE", `Allocated batch ${batch.lotNumber} is no longer usable for dispatch.`);
    }
    if (!Number.isSafeInteger(batch.quantity) || !Number.isSafeInteger(batch.reservedQuantity) ||
        batch.quantity < deduct || batch.reservedQuantity < deduct) {
      return fail("NEGATIVE_INVENTORY_PREVENTED", `Dispatch would produce an invalid balance on batch ${batch.id}.`);
    }
  }

  const updatedBatches = state.batches.map((batch) => {
    const deduct = allocationByBatchId.get(batch.id);
    if (!deduct) {
      return batch;
    }
    return {
      ...batch,
      quantity: batch.quantity - deduct,
      reservedQuantity: batch.reservedQuantity - deduct,
    };
  });

  const updatedReservations = state.reservations.map((r) =>
    r.id === reservation.id ? { ...r, active: false } : r
  );

  const updatedTransfer: TransferProposal = {
    ...existing,
    status: "DISPATCHED",
    dispatchedAtIso: timestampIso,
  };

  const auditEvent = makeAuditEvent({
    state,
    actor,
    action: "TRANSFER_DISPATCHED",
    transferId,
    fromStatus: "RESERVED",
    toStatus: "DISPATCHED",
    medicineId: existing.medicineId,
    units: existing.requestedUnits,
    note: `Simulated dispatch initiated from ${existing.fromFacilityId} to ${existing.toFacilityId}; donor physical stock decremented by ${existing.requestedUnits} units (now in transit).`,
    timestampIso,
  });

  return {
    ok: true,
    state: {
      ...state,
      batches: updatedBatches,
      reservations: updatedReservations,
      transfers: replaceTransfer(state.transfers, updatedTransfer),
      auditEvents: [...state.auditEvents, auditEvent],
    },
    transfer: updatedTransfer,
    auditEvent,
  };
}

export function confirmTransferReceipt(params: {
  state: SimulationNetworkState;
  transferId: TransferId;
  receivedBy: string;
  timestampIso?: string;
}): WorkflowResult {
  const {
    state,
    transferId,
    receivedBy,
    timestampIso = state.simulationClockIso,
  } = params;

  const actor = requireActor(receivedBy);
  if (!actor) {
    return fail("MISSING_HUMAN_ACTOR", "Receiver identity is required to confirm receipt.");
  }

  const existing = state.transfers.find((t) => t.id === transferId);
  if (!existing) {
    return fail("TRANSFER_NOT_FOUND", `Transfer not found: ${transferId}`);
  }
  if (existing.status !== "DISPATCHED") {
    return fail(
      "INVALID_TRANSITION",
      `Cannot confirm receipt for transfer in status ${existing.status}; must be DISPATCHED.`
    );
  }

  const medicine = state.medicines.find((m) => m.id === existing.medicineId);
  if (!medicine) {
    return fail("MEDICINE_NOT_FOUND", `Unknown medicine: ${existing.medicineId}`);
  }

  const inboundBatches: InventoryBatch[] = existing.batchAllocations.map(
    (alloc, idx) => ({
      id: `batch-rcvd-${existing.id}-${idx + 1}`,
      facilityId: existing.toFacilityId,
      medicineId: existing.medicineId,
      lotNumber: alloc.lotNumber,
      quantity: alloc.units,
      reservedQuantity: 0,
      expiryDateIso: alloc.expiryDateIso,
      storageType: medicine.storageRequirement,
      status: "usable",
      receivedAtIso: timestampIso,
      sourceTransferId: existing.id,
      isSimulated: true,
    })
  );

  const updatedTransfer: TransferProposal = {
    ...existing,
    status: "RECEIVED",
    receivedAtIso: timestampIso,
  };

  const auditEvent = makeAuditEvent({
    state,
    actor,
    action: "TRANSFER_RECEIVED",
    transferId,
    fromStatus: "DISPATCHED",
    toStatus: "RECEIVED",
    medicineId: existing.medicineId,
    units: existing.requestedUnits,
    note: `Receipt confirmed by ${actor} at ${existing.toFacilityId}; +${existing.requestedUnits} usable units added across ${inboundBatches.length} batch(es).`,
    timestampIso,
  });

  return {
    ok: true,
    state: {
      ...state,
      batches: [...state.batches, ...inboundBatches],
      transfers: replaceTransfer(state.transfers, updatedTransfer),
      auditEvents: [...state.auditEvents, auditEvent],
    },
    transfer: updatedTransfer,
    auditEvent,
  };
}

export function reconcileTransfer(params: {
  state: SimulationNetworkState;
  transferId: TransferId;
  reconciledBy: string;
  timestampIso?: string;
}): WorkflowResult {
  const {
    state,
    transferId,
    reconciledBy,
    timestampIso = state.simulationClockIso,
  } = params;

  const actor = requireActor(reconciledBy);
  if (!actor) {
    return fail("MISSING_HUMAN_ACTOR", "Reconciler identity is required.");
  }

  const existing = state.transfers.find((t) => t.id === transferId);
  if (!existing) {
    return fail("TRANSFER_NOT_FOUND", `Transfer not found: ${transferId}`);
  }
  if (existing.status !== "RECEIVED") {
    return fail(
      "INVALID_TRANSITION",
      `Cannot reconcile transfer in status ${existing.status}; must be RECEIVED first.`
    );
  }

  const updatedTransfer: TransferProposal = {
    ...existing,
    status: "RECONCILED",
    reconciledAtIso: timestampIso,
  };

  const auditEvent = makeAuditEvent({
    state,
    actor,
    action: "INVENTORY_RECONCILED",
    transferId,
    fromStatus: "RECEIVED",
    toStatus: "RECONCILED",
    medicineId: existing.medicineId,
    units: existing.requestedUnits,
    note: `Inventory reconciled by ${actor}; closed-loop transfer completed.`,
    timestampIso,
  });

  return {
    ok: true,
    state: {
      ...state,
      transfers: replaceTransfer(state.transfers, updatedTransfer),
      auditEvents: [...state.auditEvents, auditEvent],
    },
    transfer: updatedTransfer,
    auditEvent,
  };
}

export function rejectTransfer(params: {
  state: SimulationNetworkState;
  transferId: TransferId;
  rejectedBy: string;
  reason: string;
  timestampIso?: string;
}): WorkflowResult {
  const {
    state,
    transferId,
    rejectedBy,
    reason,
    timestampIso = state.simulationClockIso,
  } = params;

  const actor = requireActor(rejectedBy);
  if (!actor) {
    return fail("MISSING_HUMAN_ACTOR", "Actor identity is required to reject.");
  }
  if (!reason.trim()) {
    return fail("MISSING_REASON", "A rejection reason is required.");
  }

  const existing = state.transfers.find((t) => t.id === transferId);
  if (!existing) {
    return fail("TRANSFER_NOT_FOUND", `Transfer not found: ${transferId}`);
  }
  if (existing.status !== "PROPOSED") {
    return fail(
      "INVALID_TRANSITION",
      `Cannot reject transfer in status ${existing.status}; only PROPOSED transfers can be rejected.`
    );
  }

  const updatedTransfer: TransferProposal = {
    ...existing,
    status: "REJECTED",
    closedBy: actor,
    closedAtIso: timestampIso,
    closureReason: reason.trim(),
  };

  const auditEvent = makeAuditEvent({
    state,
    actor,
    action: "TRANSFER_REJECTED",
    transferId,
    fromStatus: "PROPOSED",
    toStatus: "REJECTED",
    medicineId: existing.medicineId,
    units: existing.requestedUnits,
    note: `Transfer proposal rejected by ${actor}: ${reason.trim()}`,
    timestampIso,
  });

  return {
    ok: true,
    state: {
      ...state,
      transfers: replaceTransfer(state.transfers, updatedTransfer),
      auditEvents: [...state.auditEvents, auditEvent],
    },
    transfer: updatedTransfer,
    auditEvent,
  };
}

export function cancelTransfer(params: {
  state: SimulationNetworkState;
  transferId: TransferId;
  cancelledBy: string;
  reason: string;
  timestampIso?: string;
}): WorkflowResult {
  const {
    state,
    transferId,
    cancelledBy,
    reason,
    timestampIso = state.simulationClockIso,
  } = params;

  const actor = requireActor(cancelledBy);
  if (!actor) {
    return fail("MISSING_HUMAN_ACTOR", "Actor identity is required to cancel.");
  }
  if (!reason.trim()) {
    return fail("MISSING_REASON", "A cancellation reason is required.");
  }

  const existing = state.transfers.find((t) => t.id === transferId);
  if (!existing) {
    return fail("TRANSFER_NOT_FOUND", `Transfer not found: ${transferId}`);
  }

  if (
    existing.status !== "PROPOSED" &&
    existing.status !== "APPROVED" &&
    existing.status !== "RESERVED"
  ) {
    return fail(
      "INVALID_TRANSITION",
      `Cannot cancel transfer in status ${existing.status}; cancellation is only allowed before DISPATCHED.`
    );
  }

  let updatedBatches = state.batches;
  let updatedReservations = state.reservations;

  if (existing.status === "RESERVED") {
    const releaseByBatchId = new Map<string, number>();
    for (const alloc of existing.batchAllocations) {
      releaseByBatchId.set(alloc.batchId, alloc.units);
    }

    for (const batch of state.batches) {
      const release = releaseByBatchId.get(batch.id);
      if (release && batch.reservedQuantity - release < 0) {
        return fail(
          "NEGATIVE_INVENTORY_PREVENTED",
          `Releasing reservation on batch ${batch.id} would yield negative reservedQuantity.`
        );
      }
    }

    updatedBatches = state.batches.map((batch) => {
      const release = releaseByBatchId.get(batch.id);
      if (!release) {
        return batch;
      }
      return {
        ...batch,
        reservedQuantity: batch.reservedQuantity - release,
      };
    });

    updatedReservations = state.reservations.map((r) =>
      r.transferId === transferId && r.active ? { ...r, active: false } : r
    );
  }

  const updatedTransfer: TransferProposal = {
    ...existing,
    status: "CANCELLED",
    closedBy: actor,
    closedAtIso: timestampIso,
    closureReason: reason.trim(),
  };

  const auditEvent = makeAuditEvent({
    state,
    actor,
    action: "TRANSFER_CANCELLED",
    transferId,
    fromStatus: existing.status,
    toStatus: "CANCELLED",
    medicineId: existing.medicineId,
    units: existing.requestedUnits,
    note:
      existing.status === "RESERVED"
        ? `Transfer cancelled by ${actor} (${reason.trim()}); reserved stock released back to donor.`
        : `Transfer cancelled by ${actor}: ${reason.trim()}`,
    timestampIso,
  });

  return {
    ok: true,
    state: {
      ...state,
      batches: updatedBatches,
      reservations: updatedReservations,
      transfers: replaceTransfer(state.transfers, updatedTransfer),
      auditEvents: [...state.auditEvents, auditEvent],
    },
    transfer: updatedTransfer,
    auditEvent,
  };
}

export function getTransferNextActionLabel(
  status: TransferStatus
): string | null {
  switch (status) {
    case "PROPOSED":
      return "Review and Approve";
    case "APPROVED":
      return "Reserve Stock";
    case "RESERVED":
      return "Dispatch";
    case "DISPATCHED":
      return "Confirm Receipt";
    case "RECEIVED":
      return "Reconcile";
    case "RECONCILED":
    case "REJECTED":
    case "CANCELLED":
      return null;
  }
}
