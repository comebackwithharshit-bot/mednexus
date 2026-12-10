/** Shared donor-stock eligibility for recommendations and simulated reservations. */
import { calculateDaysRemaining, getBatchUnreservedUnits, isBatchExpired } from "./expiry";
import type { HospitalFacility, InventoryBatch, MedicineDefinition, FacilityMedicinePolicy } from "./types";

export function assessTransferableStock(params: {
  donorFacility: HospitalFacility;
  recipientFacility: HospitalFacility;
  medicine: MedicineDefinition;
  batches: readonly InventoryBatch[];
  policies: readonly FacilityMedicinePolicy[];
  evaluatedAtIso: string;
}) {
  const { donorFacility, recipientFacility, medicine, batches, policies, evaluatedAtIso } = params;
  const compatibleStorage =
    donorFacility.storageCapabilities.includes(medicine.storageRequirement) &&
    recipientFacility.storageCapabilities.includes(medicine.storageRequirement);
  const policy = policies.find(
    (p) => p.facilityId === donorFacility.id && p.medicineId === medicine.id
  );
  const hasValidPolicy = policy !== undefined &&
    Number.isSafeInteger(policy.safetyStockUnits) && policy.safetyStockUnits >= 0;
  const safetyStockUnits = hasValidPolicy ? policy.safetyStockUnits : 0;
  let usableUnreservedUnits = 0;
  let shelfLifeEligibleUnits = 0;
  let storageMatchedEligibleUnits = 0;
  let excludedShortShelfLifeUnits = 0;
  const eligibleBatches: InventoryBatch[] = [];

  for (const batch of batches) {
    if (batch.facilityId !== donorFacility.id || batch.medicineId !== medicine.id ||
        batch.status !== "usable" || isBatchExpired(batch, evaluatedAtIso)) continue;
    if (!Number.isSafeInteger(batch.quantity) || !Number.isSafeInteger(batch.reservedQuantity) ||
        batch.reservedQuantity < 0 || batch.quantity < batch.reservedQuantity) continue;
    const units = getBatchUnreservedUnits(batch);
    if (units <= 0) continue;
    usableUnreservedUnits += units;
    if (calculateDaysRemaining(batch.expiryDateIso, evaluatedAtIso) < medicine.minShelfLifeDaysForTransfer) {
      excludedShortShelfLifeUnits += units;
      continue;
    }
    shelfLifeEligibleUnits += units;
    if (batch.storageType !== medicine.storageRequirement) continue;
    storageMatchedEligibleUnits += units;
    eligibleBatches.push(batch);
  }

  const eligibleTransferableUnits = hasValidPolicy && compatibleStorage
    ? Math.max(0, storageMatchedEligibleUnits - safetyStockUnits)
    : 0;
  return {
    compatibleStorage, hasValidPolicy, safetyStockUnits, usableUnreservedUnits,
    shelfLifeEligibleUnits, storageMatchedEligibleUnits, excludedShortShelfLifeUnits,
    eligibleTransferableUnits, eligibleBatches,
  };
}
