/**
 * MEDNEXUS Smart Redistribution Engine
 * Evaluates and ranks eligible donor hospitals using strict clinical,
 * inventory, shelf-life, storage, safety-stock, and delivery-deadline constraints.
 */

import {
  calculateDaysRemaining,
  getBatchUnreservedUnits,
  isBatchExpired,
} from "./expiry";
import type {
  DonorCandidateEvaluation,
  DonorConstraintCheck,
  DonorFulfillmentTier,
  FacilityId,
  FacilityMedicinePolicy,
  HospitalFacility,
  InventoryBatch,
  MedicineDefinition,
  RedistributionEvaluationResult,
  SimulatedTransportEstimate,
} from "./types";

export function areMedicinesCompatible(
  requested: MedicineDefinition,
  candidate: MedicineDefinition
): { compatible: boolean; reason: string } {
  const matches =
    requested.id === candidate.id &&
    requested.skuCode === candidate.skuCode &&
    requested.strength === candidate.strength &&
    requested.formulation === candidate.formulation &&
    requested.unit === candidate.unit;

  if (!matches) {
    return {
      compatible: false,
      reason: `Medicine mismatch: requested ${requested.skuCode} (${requested.strength}, ${requested.formulation}, ${requested.unit}) vs ${candidate.skuCode} (${candidate.strength}, ${candidate.formulation}, ${candidate.unit}).`,
    };
  }
  return {
    compatible: true,
    reason: `Exact match confirmed (${requested.skuCode}, ${requested.strength}, ${requested.formulation}, ${requested.unit}).`,
  };
}

export function evaluateDonorCandidate(params: {
  donorFacility: HospitalFacility;
  recipientFacility: HospitalFacility;
  requestedMedicine: MedicineDefinition;
  donorMedicine?: MedicineDefinition;
  requiredUnits: number;
  deliveryDeadlineMinutes: number;
  batches: readonly InventoryBatch[];
  policies: readonly FacilityMedicinePolicy[];
  transportEstimates: readonly SimulatedTransportEstimate[];
  evaluatedAtIso: string;
}): DonorCandidateEvaluation {
  const {
    donorFacility,
    recipientFacility,
    requestedMedicine,
    donorMedicine = requestedMedicine,
    requiredUnits,
    deliveryDeadlineMinutes,
    batches,
    policies,
    transportEstimates,
    evaluatedAtIso,
  } = params;

  const medicineCheck = areMedicinesCompatible(requestedMedicine, donorMedicine);
  const compatibleStorage =
    donorFacility.storageCapabilities.includes(
      requestedMedicine.storageRequirement
    ) &&
    recipientFacility.storageCapabilities.includes(
      requestedMedicine.storageRequirement
    );

  const donorPolicy = policies.find(
    (p) =>
      p.facilityId === donorFacility.id &&
      p.medicineId === requestedMedicine.id
  );
  const safetyStockUnits = Math.max(0, donorPolicy?.safetyStockUnits ?? 0);

  let usableUnreservedUnits = 0;
  let shelfLifeEligibleUnits = 0;
  let storageMatchedEligibleUnits = 0;
  let excludedShortShelfLifeUnits = 0;

  for (const batch of batches) {
    if (
      batch.facilityId !== donorFacility.id ||
      batch.medicineId !== donorMedicine.id
    ) {
      continue;
    }
    if (isBatchExpired(batch, evaluatedAtIso) || batch.status === "quarantined") {
      continue;
    }

    const unreserved = getBatchUnreservedUnits(batch);
    if (unreserved <= 0) {
      continue;
    }

    usableUnreservedUnits += unreserved;

    const daysRemaining = calculateDaysRemaining(
      batch.expiryDateIso,
      evaluatedAtIso
    );
    if (daysRemaining < requestedMedicine.minShelfLifeDaysForTransfer) {
      excludedShortShelfLifeUnits += unreserved;
      continue;
    }
    shelfLifeEligibleUnits += unreserved;

    if (batch.storageType === requestedMedicine.storageRequirement) {
      storageMatchedEligibleUnits += unreserved;
    }
  }

  const eligibleTransferableUnits = medicineCheck.compatible
    ? Math.max(0, storageMatchedEligibleUnits - safetyStockUnits)
    : 0;

  const route = transportEstimates.find(
    (t) =>
      t.fromFacilityId === donorFacility.id &&
      t.toFacilityId === recipientFacility.id
  );

  const simulatedTransitMinutes = route?.simulatedTransitMinutes ?? null;
  const approvalAndPrepMinutes = route?.approvalAndPrepMinutes ?? null;
  const totalSimulatedArrivalMinutes =
    simulatedTransitMinutes !== null && approvalAndPrepMinutes !== null
      ? simulatedTransitMinutes + approvalAndPrepMinutes
      : null;

  const deadlineMarginMinutes =
    totalSimulatedArrivalMinutes !== null
      ? deliveryDeadlineMinutes - totalSimulatedArrivalMinutes
      : null;

  const meetsDeadline =
    totalSimulatedArrivalMinutes !== null &&
    totalSimulatedArrivalMinutes <= deliveryDeadlineMinutes;

  const constraintChecks: DonorConstraintCheck[] = [
    {
      constraint: "Medicine Identity, Strength, Formulation & Unit",
      passed: medicineCheck.compatible,
      detail: medicineCheck.reason,
    },
    {
      constraint: "Storage Capability Compatibility",
      passed:
        compatibleStorage &&
        (storageMatchedEligibleUnits > 0 || usableUnreservedUnits === 0),
      detail: compatibleStorage
        ? `Both facilities support ${requestedMedicine.storageRequirement} storage.`
        : `Storage incompatibility for ${requestedMedicine.storageRequirement} requirement.`,
    },
    {
      constraint: "Minimum Remaining Shelf Life & Usable Batches",
      passed: shelfLifeEligibleUnits > 0,
      detail:
        shelfLifeEligibleUnits > 0
          ? `${shelfLifeEligibleUnits} usable unreserved units meet >= ${requestedMedicine.minShelfLifeDaysForTransfer} days shelf-life requirement.`
          : excludedShortShelfLifeUnits > 0
            ? `${excludedShortShelfLifeUnits} units failed minimum ${requestedMedicine.minShelfLifeDaysForTransfer}-day shelf-life rule.`
            : "No usable unreserved batches available.",
    },
    {
      constraint: "Donor Safety Stock Protection",
      passed: eligibleTransferableUnits > 0,
      detail: `Usable unreserved (${usableUnreservedUnits}) - safety stock (${safetyStockUnits}) = ${eligibleTransferableUnits} eligible transferable units.`,
    },
    {
      constraint: "Simulated Delivery Deadline (Transit + Approval/Prep)",
      passed: meetsDeadline,
      detail:
        totalSimulatedArrivalMinutes !== null
          ? `Simulated ${simulatedTransitMinutes}m transit + ${approvalAndPrepMinutes}m prep = ${totalSimulatedArrivalMinutes}m total vs ${deliveryDeadlineMinutes}m deadline.`
          : "No simulated transport corridor estimate available.",
    },
  ];

  const rejectionReasons = constraintChecks
    .filter((c) => !c.passed)
    .map((c) => `${c.constraint}: ${c.detail}`);

  const allHardConstraintsPassed = rejectionReasons.length === 0;

  let fulfillmentTier: DonorFulfillmentTier = "ineligible";
  if (allHardConstraintsPassed && eligibleTransferableUnits >= requiredUnits && requiredUnits > 0) {
    fulfillmentTier = "full";
  } else if (allHardConstraintsPassed && eligibleTransferableUnits > 0) {
    fulfillmentTier = "partial";
  }

  const eligible = fulfillmentTier !== "ineligible";
  const recommendedTransferUnits = eligible
    ? Math.min(requiredUnits, eligibleTransferableUnits)
    : 0;

  const postTransferDonorRemainingUnreserved =
    usableUnreservedUnits - recommendedTransferUnits;
  const postTransferRemainingSurplusAboveSafety = Math.max(
    0,
    eligibleTransferableUnits - recommendedTransferUnits
  );

  const recommendationReasons: string[] = [];
  if (fulfillmentTier === "full") {
    recommendationReasons.push(
      `Covers full ${requiredUnits}-unit requirement while protecting ${safetyStockUnits} safety-stock units (${postTransferRemainingSurplusAboveSafety} transferable surplus units remain).`
    );
    if (deadlineMarginMinutes !== null) {
      recommendationReasons.push(
        `Simulated arrival in ${totalSimulatedArrivalMinutes} min (${simulatedTransitMinutes}m transit + ${approvalAndPrepMinutes}m prep), leaving a ${deadlineMarginMinutes} min margin before the ${deliveryDeadlineMinutes} min deadline (simulated estimate, not live navigation).`
      );
    }
  } else if (fulfillmentTier === "partial") {
    recommendationReasons.push(
      `Eligible for partial fulfillment only: ${eligibleTransferableUnits} of ${requiredUnits} units available above ${safetyStockUnits}-unit safety stock.`
    );
  }

  return {
    donorFacility,
    recipientFacilityId: recipientFacility.id,
    medicineId: requestedMedicine.id,
    compatibleMedicine: medicineCheck.compatible,
    compatibleStorage,
    usableUnreservedUnits,
    safetyStockUnits,
    eligibleTransferableUnits,
    recommendedTransferUnits,
    postTransferDonorRemainingUnreserved,
    postTransferRemainingSurplusAboveSafety,
    simulatedTransitMinutes,
    approvalAndPrepMinutes,
    totalSimulatedArrivalMinutes,
    deadlineMarginMinutes,
    fulfillmentTier,
    eligible,
    rank: null,
    constraintChecks,
    recommendationReasons,
    rejectionReasons,
    isSimulatedEta: true,
  };
}

export function evaluateRedistributionOptions(params: {
  recipientFacilityId: FacilityId;
  medicine: MedicineDefinition;
  requiredUnits: number;
  deliveryDeadlineMinutes: number;
  facilities: readonly HospitalFacility[];
  batches: readonly InventoryBatch[];
  policies: readonly FacilityMedicinePolicy[];
  transportEstimates: readonly SimulatedTransportEstimate[];
  evaluatedAtIso: string;
}): RedistributionEvaluationResult {
  const {
    recipientFacilityId,
    medicine,
    requiredUnits,
    deliveryDeadlineMinutes,
    facilities,
    batches,
    policies,
    transportEstimates,
    evaluatedAtIso,
  } = params;

  const recipientFacility = facilities.find(
    (f) => f.id === recipientFacilityId
  );
  if (!recipientFacility) {
    throw new Error(`Recipient facility not found: ${recipientFacilityId}`);
  }

  const evaluations = facilities
    .filter((f) => f.id !== recipientFacilityId)
    .map((donorFacility) =>
      evaluateDonorCandidate({
        donorFacility,
        recipientFacility,
        requestedMedicine: medicine,
        requiredUnits,
        deliveryDeadlineMinutes,
        batches,
        policies,
        transportEstimates,
        evaluatedAtIso,
      })
    );

  const tierPriority: Record<DonorFulfillmentTier, number> = {
    full: 0,
    partial: 1,
    ineligible: 2,
  };

  const sorted = [...evaluations].sort((a, b) => {
    const tierDiff =
      tierPriority[a.fulfillmentTier] - tierPriority[b.fulfillmentTier];
    if (tierDiff !== 0) {
      return tierDiff;
    }

    if (a.fulfillmentTier === "full") {
      const aEta = a.totalSimulatedArrivalMinutes ?? Number.MAX_SAFE_INTEGER;
      const bEta = b.totalSimulatedArrivalMinutes ?? Number.MAX_SAFE_INTEGER;
      if (aEta !== bEta) {
        return aEta - bEta;
      }
      return b.eligibleTransferableUnits - a.eligibleTransferableUnits;
    }

    if (a.fulfillmentTier === "partial") {
      if (a.eligibleTransferableUnits !== b.eligibleTransferableUnits) {
        return b.eligibleTransferableUnits - a.eligibleTransferableUnits;
      }
      const aEta = a.totalSimulatedArrivalMinutes ?? Number.MAX_SAFE_INTEGER;
      const bEta = b.totalSimulatedArrivalMinutes ?? Number.MAX_SAFE_INTEGER;
      return aEta - bEta;
    }

    return a.donorFacility.name.localeCompare(b.donorFacility.name);
  });

  const rankedCandidates: DonorCandidateEvaluation[] = sorted.map(
    (candidate, index) => ({
      ...candidate,
      rank: candidate.eligible ? index + 1 : null,
    })
  );

  const recommendedDonor =
    rankedCandidates.find((c) => c.eligible) ?? null;

  const eligibleCandidates = rankedCandidates.filter((c) => c.eligible);
  const maxSingleDonorUnits = eligibleCandidates.reduce(
    (max, c) => Math.max(max, c.eligibleTransferableUnits),
    0
  );
  const combinedEligibleUnitsWithinDeadline = eligibleCandidates.reduce(
    (sum, c) => sum + c.eligibleTransferableUnits,
    0
  );

  return {
    evaluatedAtIso,
    recipientFacilityId,
    medicine,
    requiredUnits,
    deliveryDeadlineMinutes,
    recommendedDonor,
    rankedCandidates,
    partialFulfillmentPossible:
      recommendedDonor !== null &&
      recommendedDonor.fulfillmentTier === "partial",
    maxSingleDonorUnits,
    combinedEligibleUnitsWithinDeadline,
    isSimulated: true,
  };
}
