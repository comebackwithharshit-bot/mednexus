/**
 * MEDNEXUS Inventory Mutations Engine
 * Pure, deterministic handlers for Add Medicine and Receive Stock operations.
 * Enforces duplicate identity checks, non-negative quantities, valid expiry dates,
 * storage compatibility, and audit event generation without fabricating history.
 */

import type {
  AuditEvent,
  BatchStatus,
  CriticalityTier,
  FacilityId,
  FacilityMedicinePolicy,
  InventoryBatch,
  MedicineDefinition,
  MedicineUnit,
  SimulationNetworkState,
  StorageRequirement,
} from "./types";

export type InventoryMutationErrorCode =
  | "VALIDATION_ERROR"
  | "DUPLICATE_MEDICINE"
  | "MEDICINE_NOT_FOUND"
  | "FACILITY_NOT_FOUND"
  | "DUPLICATE_BATCH"
  | "STORAGE_INCOMPATIBLE";

export type InventoryMutationResult =
  | {
      readonly ok: true;
      readonly state: SimulationNetworkState;
      readonly medicine: MedicineDefinition;
      readonly batch: InventoryBatch | null;
      readonly auditEvent: AuditEvent;
    }
  | {
      readonly ok: false;
      readonly code: InventoryMutationErrorCode;
      readonly error: string;
    };

function failMutation(
  code: InventoryMutationErrorCode,
  error: string
): InventoryMutationResult {
  return { ok: false, code, error };
}

function slugifyId(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);
}

export interface AddMedicineInput {
  readonly state: SimulationNetworkState;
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
  readonly actor: string;
}

export function addMedicineWithInitialStock(
  input: AddMedicineInput
): InventoryMutationResult {
  const name = input.name.trim();
  const skuCode = input.skuCode.trim().toUpperCase();
  const strength = input.strength.trim();
  const formulation = input.formulation.trim();
  const genericName = (input.genericName ?? name).trim();
  const category = (input.category ?? "General Formulary").trim();
  const actor = input.actor.trim() || "Inventory Manager (Demo)";

  if (!name || !skuCode || !strength || !formulation) {
    return failMutation(
      "VALIDATION_ERROR",
      "Medicine name, SKU, strength, and formulation are required."
    );
  }

  const facility = input.state.facilities.find(
    (f) => f.id === input.facilityId
  );
  if (!facility) {
    return failMutation(
      "FACILITY_NOT_FOUND",
      `Unknown facility: ${input.facilityId}`
    );
  }

  if (!facility.storageCapabilities.includes(input.storageRequirement)) {
    return failMutation(
      "STORAGE_INCOMPATIBLE",
      `${facility.name} does not support ${input.storageRequirement} storage.`
    );
  }

  if (
    !Number.isFinite(input.safetyStockUnits) ||
    input.safetyStockUnits < 0 ||
    !Number.isInteger(input.safetyStockUnits)
  ) {
    return failMutation(
      "VALIDATION_ERROR",
      "Safety stock threshold must be a non-negative whole number."
    );
  }

  const duplicateSku = input.state.medicines.find(
    (m) => m.skuCode.toLowerCase() === skuCode.toLowerCase()
  );
  if (duplicateSku) {
    return failMutation(
      "DUPLICATE_MEDICINE",
      `SKU ${skuCode} already exists for ${duplicateSku.name}. Use Receive Stock to add a batch instead.`
    );
  }

  const duplicateIdentity = input.state.medicines.find(
    (m) =>
      m.name.toLowerCase() === name.toLowerCase() &&
      m.strength.toLowerCase() === strength.toLowerCase() &&
      m.formulation.toLowerCase() === formulation.toLowerCase() &&
      m.unit === input.unit
  );
  if (duplicateIdentity) {
    return failMutation(
      "DUPLICATE_MEDICINE",
      `${name} (${strength}, ${formulation}, ${input.unit}) is already cataloged as ${duplicateIdentity.skuCode}.`
    );
  }

  const initialQty = input.initialQuantity ?? 0;
  if (!Number.isInteger(initialQty) || initialQty < 0) {
    return failMutation(
      "VALIDATION_ERROR",
      "Initial stock quantity cannot be negative."
    );
  }

  let initialBatch: InventoryBatch | null = null;
  const lotNumber = (input.lotNumber ?? "").trim().toUpperCase();
  const expiryDateIso = (input.expiryDateIso ?? "").trim();

  if (initialQty > 0 || lotNumber.length > 0) {
    if (initialQty <= 0) {
      return failMutation(
        "VALIDATION_ERROR",
        "Initial stock quantity must be greater than 0 when adding an initial batch."
      );
    }
    if (!lotNumber) {
      return failMutation(
        "VALIDATION_ERROR",
        "Batch / lot number is required when initial stock quantity is greater than 0."
      );
    }
    const parsedExpiry = Date.parse(expiryDateIso);
    const clockMs = Date.parse(input.state.simulationClockIso);
    if (!expiryDateIso || Number.isNaN(parsedExpiry)) {
      return failMutation(
        "VALIDATION_ERROR",
        "A valid expiry date is required for the initial batch."
      );
    }
    if (parsedExpiry <= clockMs) {
      return failMutation(
        "VALIDATION_ERROR",
        "Initial batch expiry date must be later than the current operational date."
      );
    }
  }

  const medId = `med-${slugifyId(skuCode) || slugifyId(name)}-${input.state.medicines.length + 1}`;
  const medicine: MedicineDefinition = {
    id: medId,
    skuCode,
    name,
    genericName,
    strength,
    formulation,
    unit: input.unit,
    storageRequirement: input.storageRequirement,
    criticalityTier: input.criticalityTier ?? "essential",
    category,
    minShelfLifeDaysForTransfer: input.minShelfLifeDaysForTransfer ?? 14,
    isSimulated: true,
  };

  if (initialQty > 0) {
    initialBatch = {
      id: `batch-${medId}-${input.state.batches.length + 1}`,
      facilityId: facility.id,
      medicineId: medId,
      lotNumber,
      quantity: initialQty,
      reservedQuantity: 0,
      expiryDateIso: expiryDateIso.includes("T")
        ? expiryDateIso
        : `${expiryDateIso}T00:00:00+05:30`,
      storageType: input.storageRequirement,
      status: "usable",
      receivedAtIso: input.state.simulationClockIso,
      isSimulated: true,
    };
  }

  const policy: FacilityMedicinePolicy = {
    facilityId: facility.id,
    medicineId: medId,
    safetyStockUnits: input.safetyStockUnits,
    immediateRequirementUnits: Math.max(
      0,
      input.immediateRequirementUnits ?? input.safetyStockUnits
    ),
    supplierLeadTimeDays: 3,
    planningPeriodDays: 7,
    isSimulated: true,
  };

  const auditEvent: AuditEvent = {
    id: `audit-${input.state.auditEvents.length + 1}-${medId}`,
    timestampIso: input.state.simulationClockIso,
    actor,
    action: "MEDICINE_ADDED",
    transferId: medId,
    fromStatus: null,
    toStatus: "RECONCILED",
    medicineId: medId,
    units: initialQty,
    note: initialBatch
      ? `Added medicine ${medicine.name} (${medicine.skuCode}) at ${facility.name} with initial batch ${initialBatch.lotNumber} (${initialQty} ${medicine.unit}s).`
      : `Added medicine ${medicine.name} (${medicine.skuCode}) at ${facility.name} with 0 initial stock.`,
    isSimulated: true,
  };

  return {
    ok: true,
    state: {
      ...input.state,
      medicines: [...input.state.medicines, medicine],
      policies: [...input.state.policies, policy],
      batches: initialBatch
        ? [...input.state.batches, initialBatch]
        : input.state.batches,
      auditEvents: [...input.state.auditEvents, auditEvent],
    },
    medicine,
    batch: initialBatch,
    auditEvent,
  };
}

export interface ReceiveStockInput {
  readonly state: SimulationNetworkState;
  readonly medicineId: string;
  readonly facilityId: FacilityId;
  readonly lotNumber: string;
  readonly quantity: number;
  readonly expiryDateIso: string;
  readonly supplierReference?: string;
  readonly status?: BatchStatus;
  readonly actor: string;
}

export function receiveMedicineBatch(
  input: ReceiveStockInput
): InventoryMutationResult {
  const medicine = input.state.medicines.find(
    (m) => m.id === input.medicineId
  );
  if (!medicine) {
    return failMutation(
      "MEDICINE_NOT_FOUND",
      `Unknown medicine: ${input.medicineId}`
    );
  }

  const facility = input.state.facilities.find(
    (f) => f.id === input.facilityId
  );
  if (!facility) {
    return failMutation(
      "FACILITY_NOT_FOUND",
      `Unknown facility: ${input.facilityId}`
    );
  }

  if (!facility.storageCapabilities.includes(medicine.storageRequirement)) {
    return failMutation(
      "STORAGE_INCOMPATIBLE",
      `${facility.name} lacks ${medicine.storageRequirement} storage for ${medicine.name}.`
    );
  }

  const lotNumber = input.lotNumber.trim().toUpperCase();
  if (!lotNumber) {
    return failMutation("VALIDATION_ERROR", "Batch identifier is required.");
  }

  if (!Number.isInteger(input.quantity) || input.quantity <= 0) {
    return failMutation(
      "VALIDATION_ERROR",
      "Quantity received must be a positive whole number."
    );
  }

  const duplicateBatch = input.state.batches.find(
    (b) =>
      b.facilityId === facility.id &&
      b.medicineId === medicine.id &&
      b.lotNumber.toLowerCase() === lotNumber.toLowerCase()
  );
  if (duplicateBatch) {
    return failMutation(
      "DUPLICATE_BATCH",
      `Batch ${lotNumber} already exists for ${medicine.name} at ${facility.name}. Enter a distinct batch identifier.`
    );
  }

  const expiryRaw = input.expiryDateIso.trim();
  const parsedExpiry = Date.parse(expiryRaw);
  const clockMs = Date.parse(input.state.simulationClockIso);
  if (!expiryRaw || Number.isNaN(parsedExpiry)) {
    return failMutation(
      "VALIDATION_ERROR",
      "A valid batch expiry date is required."
    );
  }
  if (parsedExpiry <= clockMs) {
    return failMutation(
      "VALIDATION_ERROR",
      "Cannot receive an already-expired batch into usable inventory."
    );
  }

  const actor = input.actor.trim() || "Receiving Desk (Demo)";
  const supplierRef = (input.supplierReference ?? "").trim();

  const newBatch: InventoryBatch = {
    id: `batch-rcvd-${medicine.id}-${input.state.batches.length + 1}`,
    facilityId: facility.id,
    medicineId: medicine.id,
    lotNumber,
    quantity: input.quantity,
    reservedQuantity: 0,
    expiryDateIso: expiryRaw.includes("T")
      ? expiryRaw
      : `${expiryRaw}T00:00:00+05:30`,
    storageType: medicine.storageRequirement,
    status: input.status ?? "usable",
    receivedAtIso: input.state.simulationClockIso,
    isSimulated: true,
  };

  const hasPolicy = input.state.policies.some(
    (p) => p.facilityId === facility.id && p.medicineId === medicine.id
  );
  const policies = hasPolicy
    ? input.state.policies
    : [
        ...input.state.policies,
        {
          facilityId: facility.id,
          medicineId: medicine.id,
          safetyStockUnits: 15,
          immediateRequirementUnits: 15,
          supplierLeadTimeDays: 3,
          planningPeriodDays: 7,
          isSimulated: true as const,
        },
      ];

  const auditEvent: AuditEvent = {
    id: `audit-${input.state.auditEvents.length + 1}-${newBatch.id}`,
    timestampIso: input.state.simulationClockIso,
    actor,
    action: "STOCK_RECEIVED",
    transferId: newBatch.id,
    fromStatus: null,
    toStatus: "RECEIVED",
    medicineId: medicine.id,
    units: input.quantity,
    note: supplierRef
      ? `Received ${input.quantity} ${medicine.unit}s of ${medicine.name} (Batch ${lotNumber}) at ${facility.name} · Ref: ${supplierRef}.`
      : `Received ${input.quantity} ${medicine.unit}s of ${medicine.name} (Batch ${lotNumber}) at ${facility.name}.`,
    isSimulated: true,
  };

  return {
    ok: true,
    state: {
      ...input.state,
      batches: [...input.state.batches, newBatch],
      policies,
      auditEvents: [...input.state.auditEvents, auditEvent],
    },
    medicine,
    batch: newBatch,
    auditEvent,
  };
}
