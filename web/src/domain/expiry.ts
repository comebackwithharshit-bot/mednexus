/**
 * MEDNEXUS Expiry Intelligence Engine
 * Pure deterministic FEFO ordering, batch exclusion, and preventive redistribution analysis.
 */

import type {
  BatchExpiryAnalysis,
  ExpiryRiskClassification,
  FacilityId,
  InventoryBatch,
  MedicineDefinition,
  MedicineExpiryReport,
} from "./types";

const MS_PER_DAY = 86_400_000;
const CRITICAL_EXPIRY_DAYS = 7;
const NEAR_EXPIRY_DAYS = 30;
const WATCH_EXPIRY_DAYS = 60;

export function calculateDaysRemaining(
  expiryDateIso: string,
  evaluatedAtIso: string
): number {
  const expiryMs = Date.parse(expiryDateIso);
  const evaluatedMs = Date.parse(evaluatedAtIso);
  if (Number.isNaN(expiryMs) || Number.isNaN(evaluatedMs)) {
    return -1;
  }
  return Math.round(((expiryMs - evaluatedMs) / MS_PER_DAY) * 100) / 100;
}

export function isBatchExpired(
  batch: InventoryBatch,
  evaluatedAtIso: string
): boolean {
  if (batch.status === "expired") {
    return true;
  }
  const expiryMs = Date.parse(batch.expiryDateIso);
  const evaluatedMs = Date.parse(evaluatedAtIso);
  if (Number.isNaN(expiryMs) || Number.isNaN(evaluatedMs)) {
    return true;
  }
  return expiryMs <= evaluatedMs;
}

export function getBatchUnreservedUnits(batch: InventoryBatch): number {
  return Math.max(0, batch.quantity - batch.reservedQuantity);
}

export function classifyExpiryRisk(
  daysRemaining: number,
  expired: boolean
): ExpiryRiskClassification {
  if (expired || daysRemaining <= 0) {
    return "expired";
  }
  if (daysRemaining <= CRITICAL_EXPIRY_DAYS) {
    return "critical_expiry";
  }
  if (daysRemaining <= NEAR_EXPIRY_DAYS) {
    return "near_expiry";
  }
  if (daysRemaining <= WATCH_EXPIRY_DAYS) {
    return "watch";
  }
  return "healthy";
}

export function sortBatchesFefo(
  batches: readonly InventoryBatch[]
): readonly InventoryBatch[] {
  return [...batches].sort((a, b) => {
    const aMs = Date.parse(a.expiryDateIso);
    const bMs = Date.parse(b.expiryDateIso);
    if (aMs !== bMs) {
      return aMs - bMs;
    }
    return a.lotNumber.localeCompare(b.lotNumber);
  });
}

export function analyzeMedicineExpiry(params: {
  facilityId: FacilityId;
  medicine: MedicineDefinition;
  batches: readonly InventoryBatch[];
  averageDailyConsumption: number;
  evaluatedAtIso: string;
}): MedicineExpiryReport {
  const {
    facilityId,
    medicine,
    batches,
    averageDailyConsumption,
    evaluatedAtIso,
  } = params;

  const facilityMedicineBatches = sortBatchesFefo(
    batches.filter(
      (b) => b.facilityId === facilityId && b.medicineId === medicine.id
    )
  );

  const fefoBatches: BatchExpiryAnalysis[] = [];
  const excludedBatches: BatchExpiryAnalysis[] = [];

  let usableUnreservedUnits = 0;
  let expiredExcludedUnits = 0;
  let quarantinedExcludedUnits = 0;
  let nearExpiryUnreservedUnits = 0;
  let preventiveRedistributionEligibleUnits = 0;

  for (const batch of facilityMedicineBatches) {
    const daysRemaining = calculateDaysRemaining(
      batch.expiryDateIso,
      evaluatedAtIso
    );
    const expired = isBatchExpired(batch, evaluatedAtIso);
    const quarantined = batch.status === "quarantined";
    const unreservedQuantity = getBatchUnreservedUnits(batch);
    const riskClassification = classifyExpiryRisk(daysRemaining, expired);

    const excludedFromUse = expired || quarantined;
    let exclusionReason: string | null = null;
    if (expired) {
      exclusionReason = "Batch is expired and strictly excluded from use or redistribution.";
      expiredExcludedUnits += batch.quantity;
    } else if (quarantined) {
      exclusionReason = "Batch is quarantined and excluded from use or redistribution.";
      quarantinedExcludedUnits += batch.quantity;
    }

    const meetsTransferShelfLife =
      !excludedFromUse && daysRemaining >= medicine.minShelfLifeDaysForTransfer;

    const eligibleForPreventiveRedistribution =
      meetsTransferShelfLife &&
      (riskClassification === "critical_expiry" ||
        riskClassification === "near_expiry") &&
      unreservedQuantity > 0;

    const analysis: BatchExpiryAnalysis = {
      batchId: batch.id,
      lotNumber: batch.lotNumber,
      facilityId: batch.facilityId,
      medicineId: batch.medicineId,
      expiryDateIso: batch.expiryDateIso,
      daysRemaining,
      totalQuantity: batch.quantity,
      unreservedQuantity,
      status: expired ? "expired" : batch.status,
      excludedFromUse,
      exclusionReason,
      riskClassification,
      eligibleForPreventiveRedistribution,
    };

    if (excludedFromUse) {
      excludedBatches.push(analysis);
    } else {
      fefoBatches.push(analysis);
      usableUnreservedUnits += unreservedQuantity;
      if (
        riskClassification === "critical_expiry" ||
        riskClassification === "near_expiry"
      ) {
        nearExpiryUnreservedUnits += unreservedQuantity;
      }
      if (eligibleForPreventiveRedistribution) {
        preventiveRedistributionEligibleUnits += unreservedQuantity;
      }
    }
  }

  // Estimate excess unreserved units likely to expire before consumption following FEFO depletion.
  const safeDailyBurn = Math.max(0, averageDailyConsumption);
  let cumulativeConsumedBeforeBatchDays = 0;
  let estimatedUnitsExpiringBeforeConsumption = 0;

  for (const batch of fefoBatches) {
    if (batch.unreservedQuantity <= 0) {
      continue;
    }
    if (safeDailyBurn === 0) {
      // With zero observed consumption, only near/critical expiry batches are flagged as excess expiry risk.
      if (
        batch.riskClassification === "critical_expiry" ||
        batch.riskClassification === "near_expiry"
      ) {
        estimatedUnitsExpiringBeforeConsumption += batch.unreservedQuantity;
      }
      continue;
    }

    const maxConsumableBeforeExpiry = Math.max(
      0,
      Math.floor(batch.daysRemaining * safeDailyBurn) -
        cumulativeConsumedBeforeBatchDays
    );
    const consumedFromBatch = Math.min(
      batch.unreservedQuantity,
      maxConsumableBeforeExpiry
    );
    const excessInBatch = batch.unreservedQuantity - consumedFromBatch;
    estimatedUnitsExpiringBeforeConsumption += excessInBatch;
    cumulativeConsumedBeforeBatchDays += consumedFromBatch;
  }

  const assumptions: string[] = [
    "FEFO (First Expiry, First Out) ordering prioritizes earliest-expiring usable batches.",
    "Expired and quarantined batches are strictly excluded from usable stock and redistribution.",
    `Preventive redistribution requires >= ${medicine.minShelfLifeDaysForTransfer} days remaining shelf life.`,
  ];
  if (safeDailyBurn === 0) {
    assumptions.push(
      "Average daily consumption is 0; near-expiry unreserved batches (<= 30 days) are counted as at-risk of expiring unused."
    );
  }

  return {
    facilityId,
    medicineId: medicine.id,
    evaluatedAtIso,
    fefoBatches,
    excludedBatches,
    usableUnreservedUnits,
    expiredExcludedUnits,
    quarantinedExcludedUnits,
    nearExpiryUnreservedUnits,
    averageDailyConsumption: safeDailyBurn,
    estimatedUnitsExpiringBeforeConsumption,
    preventiveRedistributionEligibleUnits,
    preventiveRedistributionRecommended:
      estimatedUnitsExpiringBeforeConsumption > 0 &&
      preventiveRedistributionEligibleUnits > 0,
    assumptions,
    isSimulated: true,
  };
}
