/**
 * MEDNEXUS Decision Intelligence Context Builder
 * Produces structured, deterministic operational decision contexts and
 * human-readable fallback explanations without calling any external AI service.
 */

import { evaluateRedistributionOptions } from "./redistribution";
import { assessStockoutRisk } from "./stockout";
import type {
  DecisionAlternativeSummary,
  DecisionConstraintSummary,
  DecisionContext,
  FacilityId,
  MedicineId,
  SimulationNetworkState,
} from "./types";

export function buildDecisionContext(params: {
  state: SimulationNetworkState;
  recipientFacilityId: FacilityId;
  medicineId: MedicineId;
  deliveryDeadlineMinutes: number;
  evaluatedAtIso?: string;
}): DecisionContext {
  const {
    state,
    recipientFacilityId,
    medicineId,
    deliveryDeadlineMinutes,
    evaluatedAtIso = state.simulationClockIso,
  } = params;

  const facility = state.facilities.find((f) => f.id === recipientFacilityId);
  if (!facility) {
    throw new Error(`Facility not found: ${recipientFacilityId}`);
  }

  const medicine = state.medicines.find((m) => m.id === medicineId);
  if (!medicine) {
    throw new Error(`Medicine not found: ${medicineId}`);
  }

  const policy = state.policies.find(
    (p) => p.facilityId === recipientFacilityId && p.medicineId === medicineId
  );

  const consumptionHistory = state.consumptionHistories.find(
    (h) => h.facilityId === recipientFacilityId && h.medicineId === medicineId
  );

  const stockout = assessStockoutRisk({
    facilityId: recipientFacilityId,
    medicineId,
    batches: state.batches,
    policy,
    consumptionHistory,
    incomingShipments: state.incomingShipments,
    evaluatedAtIso,
  });

  const requiredUnits =
    stockout.immediateDeficitUnits > 0
      ? stockout.immediateDeficitUnits
      : stockout.projectedShortageUnits;

  const redistribution = evaluateRedistributionOptions({
    recipientFacilityId,
    medicine,
    requiredUnits,
    deliveryDeadlineMinutes,
    facilities: state.facilities,
    batches: state.batches,
    policies: state.policies,
    transportEstimates: state.transportEstimates,
    evaluatedAtIso,
  });

  const shortageParts: string[] = [];
  if (stockout.immediateDeficitUnits > 0) {
    shortageParts.push(
      `${facility.name} holds ${stockout.usableUnreservedUnits} usable unreserved ${medicine.unit}s against an immediate requirement of ${stockout.immediateRequirementUnits} ${medicine.unit}s (deficit: ${stockout.immediateDeficitUnits}).`
    );
  } else {
    shortageParts.push(
      `${facility.name} holds ${stockout.usableUnreservedUnits} usable unreserved ${medicine.unit}s.`
    );
  }
  if (stockout.expiredExcludedUnits > 0) {
    shortageParts.push(
      `${stockout.expiredExcludedUnits} expired ${medicine.unit}s were excluded from usable inventory.`
    );
  }
  if (stockout.uncertainIncomingUnits > 0) {
    shortageParts.push(
      `${stockout.uncertainIncomingUnits} incoming ${medicine.unit}s are delayed/uncertain and cannot cover the ${deliveryDeadlineMinutes}-minute window.`
    );
  }
  const shortageReason = shortageParts.join(" ");

  const best = redistribution.recommendedDonor;
  const recommendedDonorSummary = best
    ? {
        facilityId: best.donorFacility.id,
        facilityName: best.donorFacility.name,
        eligibleTransferableUnits: best.eligibleTransferableUnits,
        recommendedTransferUnits: best.recommendedTransferUnits,
        postTransferRemainingSurplus:
          best.postTransferRemainingSurplusAboveSafety,
        safetyStockProtectedUnits: best.safetyStockUnits,
        simulatedTransitMinutes: best.simulatedTransitMinutes,
        totalSimulatedArrivalMinutes: best.totalSimulatedArrivalMinutes,
      }
    : null;

  const alternatives: DecisionAlternativeSummary[] =
    redistribution.rankedCandidates
      .filter((c) => !best || c.donorFacility.id !== best.donorFacility.id)
      .map((c) => {
        const summary =
          c.fulfillmentTier === "full"
            ? `Eligible full alternative (${c.eligibleTransferableUnits} transferable units, ${c.totalSimulatedArrivalMinutes}m simulated arrival).`
            : c.fulfillmentTier === "partial"
              ? `Partial fulfillment only (${c.eligibleTransferableUnits} of ${requiredUnits} units; leaves ${requiredUnits - c.eligibleTransferableUnits} units unmet).`
              : c.rejectionReasons[0] ?? "Ineligible under current constraints.";

        return {
          facilityId: c.donorFacility.id,
          facilityName: c.donorFacility.name,
          eligibleTransferableUnits: c.eligibleTransferableUnits,
          simulatedArrivalMinutes: c.totalSimulatedArrivalMinutes,
          fulfillmentTier: c.fulfillmentTier,
          summary,
        };
      });

  const constraintEvaluations: DecisionConstraintSummary[] = best
    ? best.constraintChecks.map((check) => ({
        label: check.constraint,
        status: check.passed ? "satisfied" : "violated",
        detail: check.detail,
      }))
    : [
        {
          label: "Regional Donor Availability",
          status: "violated",
          detail: `No single eligible donor satisfies ${requiredUnits} units within ${deliveryDeadlineMinutes} minutes.`,
        },
      ];

  const estimatedArrivalMinutes = best?.totalSimulatedArrivalMinutes ?? null;
  const approvalRequired = true;

  let recommendedNextAction: string;
  let deterministicExplanation: string;

  if (requiredUnits === 0) {
    recommendedNextAction = "No emergency redistribution required; continue standard monitoring.";
    deterministicExplanation = `${facility.name} has ${stockout.usableUnreservedUnits} usable unreserved ${medicine.unit}s of ${medicine.name}, meeting immediate demand without an emergency transfer.`;
  } else if (best && best.fulfillmentTier === "full") {
    recommendedNextAction = `Request explicit human approval to transfer ${best.recommendedTransferUnits} ${medicine.unit}s from ${best.donorFacility.name} to ${facility.name}, then reserve and dispatch.`;
    deterministicExplanation =
      `Recommend transferring ${best.recommendedTransferUnits} ${medicine.unit}s of ${medicine.name} from ${best.donorFacility.name} to ${facility.name}. ` +
      `${best.donorFacility.name} holds ${best.eligibleTransferableUnits} eligible transferable units above its ${best.safetyStockUnits}-unit safety stock, so ${best.postTransferRemainingSurplusAboveSafety} transferable surplus units remain after transfer. ` +
      `Simulated transit is ${best.simulatedTransitMinutes} min (+${best.approvalAndPrepMinutes} min approval/prep = ${best.totalSimulatedArrivalMinutes} min simulated arrival vs ${deliveryDeadlineMinutes} min deadline; simulated estimate, not live navigation). ` +
      `Human authorization is required before stock is reserved or dispatched.`;
  } else if (best && best.fulfillmentTier === "partial") {
    recommendedNextAction = `Review partial transfer of ${best.recommendedTransferUnits} ${medicine.unit}s from ${best.donorFacility.name} and trigger emergency procurement or split-donor coordination for the remaining ${requiredUnits - best.recommendedTransferUnits} units.`;
    deterministicExplanation =
      `No single donor can fulfill all ${requiredUnits} ${medicine.unit}s within ${deliveryDeadlineMinutes} minutes. ` +
      `Top partial candidate ${best.donorFacility.name} can supply ${best.recommendedTransferUnits} units in ${best.totalSimulatedArrivalMinutes} min simulated arrival, leaving ${requiredUnits - best.recommendedTransferUnits} units requiring secondary sourcing. Human approval is required before reservation.`;
  } else {
    recommendedNextAction =
      "Escalate to Emergency SOS and initiate expedited external procurement.";
    deterministicExplanation =
      `No regional donor meets eligibility and ${deliveryDeadlineMinutes}-minute deadline constraints for ${requiredUnits} ${medicine.unit}s of ${medicine.name} at ${facility.name}. Immediate external procurement or clinical substitution review is required.`;
  }

  return {
    generatedAtIso: evaluatedAtIso,
    affectedFacility: {
      id: facility.id,
      code: facility.code,
      name: facility.name,
    },
    medicine: {
      id: medicine.id,
      skuCode: medicine.skuCode,
      name: medicine.name,
      strength: medicine.strength,
      formulation: medicine.formulation,
      unit: medicine.unit,
    },
    usableUnreservedUnits: stockout.usableUnreservedUnits,
    immediateRequirementUnits: stockout.immediateRequirementUnits,
    deficitUnits: requiredUnits,
    deliveryDeadlineMinutes,
    shortageReason,
    recommendedDonor: recommendedDonorSummary,
    alternatives,
    constraintEvaluations,
    estimatedArrivalMinutes,
    approvalRequired,
    recommendedNextAction,
    deterministicExplanation,
    isSimulated: true,
  };
}
