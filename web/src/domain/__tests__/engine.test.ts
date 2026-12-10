import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  createInitialSimulationState,
  FIXED_SIMULATION_CLOCK_ISO,
  SIGNATURE_DELIVERY_DEADLINE_MINUTES,
} from "../../data/simulated-network";
import { deriveCalendarEvents } from "../calendar";
import { answerCopilotDeterministically } from "../copilot";
import { buildDecisionContext } from "../decision-context";
import { analyzeMedicineExpiry } from "../expiry";
import {
  addMedicineWithInitialStock,
  receiveMedicineBatch,
} from "../inventory-mutations";
import { deriveOperationalNotifications } from "../notifications";
import {
  buildMedicinePassportRecord,
  buildPassportUrl,
  getMedicineConsumptionLabel,
} from "../passport";
import { calculateProcurementRecommendation } from "../procurement";
import { countCriticalStockouts, selectExpiryAlerts, selectProcurementAlerts } from "../operational-selectors";
import {
  areMedicinesCompatible,
  evaluateDonorCandidate,
  evaluateRedistributionOptions,
} from "../redistribution";
import { assessStockoutRisk } from "../stockout";
import {
  approveTransfer,
  cancelTransfer,
  confirmTransferReceipt,
  createTransferProposal,
  dispatchTransfer,
  getTotalNetworkInventoryForMedicine,
  getTransferNextActionLabel,
  reconcileTransfer,
  rejectTransfer,
  reserveTransferStock,
} from "../workflow";

describe("MEDNEXUS Core Supply-Chain Intelligence Engine", () => {
  it("1. computes Hospital A emergency deficit as 40 units from 10 usable unreserved and 50 immediate requirement", () => {
    const state = createInitialSimulationState();
    const policy = state.policies.find(
      (p) => p.facilityId === "hosp-a-vashi" && p.medicineId === "med-x"
    );
    const history = state.consumptionHistories.find(
      (h) => h.facilityId === "hosp-a-vashi" && h.medicineId === "med-x"
    );

    const assessment = assessStockoutRisk({
      facilityId: "hosp-a-vashi",
      medicineId: "med-x",
      batches: state.batches,
      policy,
      consumptionHistory: history,
      incomingShipments: state.incomingShipments,
      evaluatedAtIso: FIXED_SIMULATION_CLOCK_ISO,
    });

    assert.equal(assessment.usableUnreservedUnits, 10);
    assert.equal(assessment.reservedUnits, 2);
    assert.equal(assessment.expiredExcludedUnits, 6);
    assert.equal(assessment.immediateRequirementUnits, 50);
    assert.equal(assessment.immediateDeficitUnits, 40);
    assert.equal(assessment.severity, "critical");
    assert.equal(assessment.averageDailyConsumption, 20);
    assert.equal(assessment.uncertainIncomingUnits, 30);
    assert.equal(assessment.confirmedIncomingUnits, 0);
  });

  it("2. ranks Hospital B (Nerul) as recommended donor for 40 units while preserving safety stock and 20u remaining surplus", () => {
    const state = createInitialSimulationState();
    const medX = state.medicines.find((m) => m.id === "med-x");
    assert.ok(medX);

    const plan = evaluateRedistributionOptions({
      recipientFacilityId: "hosp-a-vashi",
      medicine: medX,
      requiredUnits: 40,
      deliveryDeadlineMinutes: SIGNATURE_DELIVERY_DEADLINE_MINUTES,
      facilities: state.facilities,
      batches: state.batches,
      policies: state.policies,
      transportEstimates: state.transportEstimates,
      evaluatedAtIso: FIXED_SIMULATION_CLOCK_ISO,
    });

    assert.ok(plan.recommendedDonor);
    assert.equal(plan.recommendedDonor.donorFacility.id, "hosp-b-nerul");
    assert.equal(plan.recommendedDonor.usableUnreservedUnits, 80);
    assert.equal(plan.recommendedDonor.safetyStockUnits, 20);
    assert.equal(plan.recommendedDonor.eligibleTransferableUnits, 60);
    assert.equal(plan.recommendedDonor.recommendedTransferUnits, 40);
    assert.equal(plan.recommendedDonor.postTransferDonorRemainingUnreserved, 40);
    assert.equal(
      plan.recommendedDonor.postTransferRemainingSurplusAboveSafety,
      20
    );
    assert.equal(plan.recommendedDonor.simulatedTransitMinutes, 25);
    assert.equal(plan.recommendedDonor.fulfillmentTier, "full");
    assert.equal(plan.partialFulfillmentPossible, false);
  });

  it("3. identifies partial fulfillment accurately (Hospital C = 15u partial) and ranks full donors higher", () => {
    const state = createInitialSimulationState();
    const medX = state.medicines.find((m) => m.id === "med-x");
    assert.ok(medX);

    const plan = evaluateRedistributionOptions({
      recipientFacilityId: "hosp-a-vashi",
      medicine: medX,
      requiredUnits: 40,
      deliveryDeadlineMinutes: SIGNATURE_DELIVERY_DEADLINE_MINUTES,
      facilities: state.facilities,
      batches: state.batches,
      policies: state.policies,
      transportEstimates: state.transportEstimates,
      evaluatedAtIso: FIXED_SIMULATION_CLOCK_ISO,
    });

    const nerul = plan.rankedCandidates.find(
      (c) => c.donorFacility.id === "hosp-b-nerul"
    );
    const belapur = plan.rankedCandidates.find(
      (c) => c.donorFacility.id === "hosp-d-belapur"
    );
    const airoli = plan.rankedCandidates.find(
      (c) => c.donorFacility.id === "hosp-c-airoli"
    );

    assert.ok(nerul && belapur && airoli);
    assert.equal(nerul.rank, 1);
    assert.equal(belapur.rank, 2);
    assert.equal(airoli.rank, 3);
    assert.equal(airoli.fulfillmentTier, "partial");
    assert.equal(airoli.eligibleTransferableUnits, 15);
    assert.equal(airoli.recommendedTransferUnits, 15);

    // If only partial donors exist within a 28-minute deadline, partialFulfillmentPossible becomes true.
    const tightPlan = evaluateRedistributionOptions({
      recipientFacilityId: "hosp-a-vashi",
      medicine: medX,
      requiredUnits: 40,
      deliveryDeadlineMinutes: 28,
      facilities: state.facilities,
      batches: state.batches,
      policies: state.policies,
      transportEstimates: state.transportEstimates,
      evaluatedAtIso: FIXED_SIMULATION_CLOCK_ISO,
    });

    assert.equal(tightPlan.partialFulfillmentPossible, true);
    assert.equal(tightPlan.recommendedDonor?.donorFacility.id, "hosp-c-airoli");
  });

  it("4. strictly excludes expired and quarantined stock from usable inventory, FEFO, and redistribution", () => {
    const state = createInitialSimulationState();
    const medX = state.medicines.find((m) => m.id === "med-x");
    assert.ok(medX);

    const expiryReportA = analyzeMedicineExpiry({
      facilityId: "hosp-a-vashi",
      medicine: medX,
      batches: state.batches,
      averageDailyConsumption: 20,
      evaluatedAtIso: FIXED_SIMULATION_CLOCK_ISO,
    });

    assert.equal(expiryReportA.expiredExcludedUnits, 6);
    assert.equal(expiryReportA.usableUnreservedUnits, 10);
    assert.equal(expiryReportA.excludedBatches.length, 1);
    assert.equal(
      expiryReportA.excludedBatches[0].eligibleForPreventiveRedistribution,
      false
    );

    // Near-expiry excess stock scenario at Belapur (Ceftriaxone: 90 units expiring in 20 days at 2.29u/day)
    const ceftriaxone = state.medicines.find((m) => m.id === "med-ceftriaxone");
    assert.ok(ceftriaxone);
    const expiryReportCef = analyzeMedicineExpiry({
      facilityId: "hosp-d-belapur",
      medicine: ceftriaxone,
      batches: state.batches,
      averageDailyConsumption: 2,
      evaluatedAtIso: FIXED_SIMULATION_CLOCK_ISO,
    });

    assert.equal(expiryReportCef.fefoBatches[0].lotNumber, "CF-BLP-EXP22");
    assert.ok(expiryReportCef.estimatedUnitsExpiringBeforeConsumption > 0);
    assert.equal(expiryReportCef.preventiveRedistributionRecommended, true);

    // Verify expired batch added to Hospital E is never treated as transferable surplus
    const expiredExtraState = {
      ...state,
      batches: [
        ...state.batches,
        {
          id: "batch-e-expired-extra",
          facilityId: "hosp-e-kopar",
          medicineId: "med-x",
          lotNumber: "MX-KPR-OLD",
          quantity: 100,
          reservedQuantity: 0,
          expiryDateIso: "2026-12-01T00:00:00+05:30",
          storageType: "ambient" as const,
          status: "usable" as const, // Date already passed relative to 2026-12-08 clock
          receivedAtIso: "2026-05-01T00:00:00+05:30",
          isSimulated: true as const,
        },
      ],
    };

    const koparEval = evaluateDonorCandidate({
      donorFacility: expiredExtraState.facilities[4],
      recipientFacility: expiredExtraState.facilities[0],
      requestedMedicine: medX,
      requiredUnits: 40,
      deliveryDeadlineMinutes: 60,
      batches: expiredExtraState.batches,
      policies: expiredExtraState.policies,
      transportEstimates: expiredExtraState.transportEstimates,
      evaluatedAtIso: FIXED_SIMULATION_CLOCK_ISO,
    });

    assert.equal(koparEval.eligibleTransferableUnits, 0);
    assert.equal(koparEval.eligible, false);
  });

  it("5. protects donor safety stock (Hospital E 15u usable = 15u safety stock => 0 transferable)", () => {
    const state = createInitialSimulationState();
    const medX = state.medicines.find((m) => m.id === "med-x");
    assert.ok(medX);

    const plan = evaluateRedistributionOptions({
      recipientFacilityId: "hosp-a-vashi",
      medicine: medX,
      requiredUnits: 40,
      deliveryDeadlineMinutes: SIGNATURE_DELIVERY_DEADLINE_MINUTES,
      facilities: state.facilities,
      batches: state.batches,
      policies: state.policies,
      transportEstimates: state.transportEstimates,
      evaluatedAtIso: FIXED_SIMULATION_CLOCK_ISO,
    });

    const kopar = plan.rankedCandidates.find(
      (c) => c.donorFacility.id === "hosp-e-kopar"
    );
    assert.ok(kopar);
    assert.equal(kopar.usableUnreservedUnits, 15);
    assert.equal(kopar.safetyStockUnits, 15);
    assert.equal(kopar.eligibleTransferableUnits, 0);
    assert.equal(kopar.fulfillmentTier, "ineligible");
    assert.equal(kopar.eligible, false);
  });

  it("6. rejects incompatible medicine identity/strength/formulation/unit and incompatible storage capabilities", () => {
    const state = createInitialSimulationState();
    const medX = state.medicines.find((m) => m.id === "med-x");
    const meropenem = state.medicines.find((m) => m.id === "med-meropenem");
    const morphine = state.medicines.find((m) => m.id === "med-morphine");
    assert.ok(medX && meropenem && morphine);

    const diffStrength = { ...medX, strength: "8 mg / 4 mL" };
    assert.equal(areMedicinesCompatible(medX, diffStrength).compatible, false);
    assert.equal(areMedicinesCompatible(medX, meropenem).compatible, false);

    const mismatchedCandidate = evaluateDonorCandidate({
      donorFacility: state.facilities[1], // Nerul
      recipientFacility: state.facilities[0], // Vashi
      requestedMedicine: medX,
      donorMedicine: diffStrength,
      requiredUnits: 40,
      deliveryDeadlineMinutes: 60,
      batches: state.batches,
      policies: state.policies,
      transportEstimates: state.transportEstimates,
      evaluatedAtIso: FIXED_SIMULATION_CLOCK_ISO,
    });
    assert.equal(mismatchedCandidate.compatibleMedicine, false);
    assert.equal(mismatchedCandidate.eligible, false);

    // Hospital C (Airoli) lacks 'controlled' storage capability required by Morphine.
    const storageCheck = evaluateDonorCandidate({
      donorFacility: state.facilities[2], // Airoli
      recipientFacility: state.facilities[0], // Vashi
      requestedMedicine: morphine,
      requiredUnits: 5,
      deliveryDeadlineMinutes: 60,
      batches: state.batches,
      policies: state.policies,
      transportEstimates: state.transportEstimates,
      evaluatedAtIso: FIXED_SIMULATION_CLOCK_ISO,
    });
    assert.equal(storageCheck.compatibleStorage, false);
    assert.equal(storageCheck.eligible, false);
  });

  it("7. rejects donors violating the recipient delivery deadline", () => {
    const state = createInitialSimulationState();
    const medX = state.medicines.find((m) => m.id === "med-x");
    assert.ok(medX);

    // Hospital D has 50m transit + 5m prep = 55m arrival; a 45m deadline must reject it.
    const plan = evaluateRedistributionOptions({
      recipientFacilityId: "hosp-a-vashi",
      medicine: medX,
      requiredUnits: 40,
      deliveryDeadlineMinutes: 45,
      facilities: state.facilities,
      batches: state.batches,
      policies: state.policies,
      transportEstimates: state.transportEstimates,
      evaluatedAtIso: FIXED_SIMULATION_CLOCK_ISO,
    });

    const belapur = plan.rankedCandidates.find(
      (c) => c.donorFacility.id === "hosp-d-belapur"
    );
    assert.ok(belapur);
    assert.equal(belapur.totalSimulatedArrivalMinutes, 55);
    assert.equal(belapur.eligible, false);
    assert.ok(
      belapur.rejectionReasons.some((r) => r.includes("Delivery Deadline"))
    );
  });

  it("8. computes non-negative procurement recommendations without double-counting incoming or received inventory", () => {
    const state = createInitialSimulationState();

    // Enoxaparin at Hospital A: 10u/day * (7+3) + 20 safety = 120 target; 18 usable + 40 confirmed = 58 => 62 order
    const enxPolicy = state.policies.find(
      (p) => p.facilityId === "hosp-a-vashi" && p.medicineId === "med-enoxaparin"
    );
    const enxHistory = state.consumptionHistories.find(
      (h) => h.facilityId === "hosp-a-vashi" && h.medicineId === "med-enoxaparin"
    );

    const enxRec = calculateProcurementRecommendation({
      facilityId: "hosp-a-vashi",
      medicineId: "med-enoxaparin",
      batches: state.batches,
      policy: enxPolicy,
      consumptionHistory: enxHistory,
      incomingShipments: state.incomingShipments,
      transfers: [
        {
          id: "tr-enx-approved",
          medicineId: "med-enoxaparin",
          fromFacilityId: "hosp-b-nerul",
          toFacilityId: "hosp-a-vashi",
          requestedUnits: 12,
          status: "APPROVED",
          proposedAtIso: FIXED_SIMULATION_CLOCK_ISO,
          proposedBy: "coord-1",
          approvedBy: "approver-1",
          approvedAtIso: FIXED_SIMULATION_CLOCK_ISO,
          reservedAtIso: null,
          dispatchedAtIso: null,
          receivedAtIso: null,
          reconciledAtIso: null,
          closedBy: null,
          closedAtIso: null,
          closureReason: null,
          batchAllocations: [],
          simulatedEtaMinutes: 30,
          isSimulated: true,
        },
        {
          // Already received transfer MUST NOT be double-counted on top of batch inventory
          id: "tr-enx-received",
          medicineId: "med-enoxaparin",
          fromFacilityId: "hosp-b-nerul",
          toFacilityId: "hosp-a-vashi",
          requestedUnits: 50,
          status: "RECEIVED",
          proposedAtIso: FIXED_SIMULATION_CLOCK_ISO,
          proposedBy: "coord-1",
          approvedBy: "approver-1",
          approvedAtIso: FIXED_SIMULATION_CLOCK_ISO,
          reservedAtIso: FIXED_SIMULATION_CLOCK_ISO,
          dispatchedAtIso: FIXED_SIMULATION_CLOCK_ISO,
          receivedAtIso: FIXED_SIMULATION_CLOCK_ISO,
          reconciledAtIso: null,
          closedBy: null,
          closedAtIso: null,
          closureReason: null,
          batchAllocations: [],
          simulatedEtaMinutes: 30,
          isSimulated: true,
        },
      ],
      evaluatedAtIso: FIXED_SIMULATION_CLOCK_ISO,
    });

    assert.equal(enxRec.breakdown.confirmedIncomingUnits, 40);
    assert.equal(enxRec.breakdown.approvedInboundTransferUnits, 12);
    assert.equal(enxRec.recommendedOrderUnits, 50);

    // Oversupplied facility must clamp net order quantity at 0 (never negative)
    const oversupplied = calculateProcurementRecommendation({
      facilityId: "hosp-d-belapur",
      medicineId: "med-ceftriaxone",
      batches: state.batches,
      policy: state.policies.find(
        (p) =>
          p.facilityId === "hosp-d-belapur" && p.medicineId === "med-ceftriaxone"
      ),
      consumptionHistory: state.consumptionHistories.find(
        (h) =>
          h.facilityId === "hosp-d-belapur" && h.medicineId === "med-ceftriaxone"
      ),
      incomingShipments: state.incomingShipments,
      transfers: [],
      evaluatedAtIso: FIXED_SIMULATION_CLOCK_ISO,
    });

    assert.equal(oversupplied.recommendedOrderUnits, 0);
    assert.ok(oversupplied.recommendedOrderUnits >= 0);
  });

  it("9. rejects unauthorized approvals and invalid state transitions (no auto-dispatch after approval)", () => {
    let state = createInitialSimulationState();

    const created = createTransferProposal({
      state,
      transferId: "tr-sig-001",
      medicineId: "med-x",
      fromFacilityId: "hosp-b-nerul",
      toFacilityId: "hosp-a-vashi",
      requestedUnits: 40,
      proposedBy: "Coordinator-1",
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;
    state = created.state;

    // Empty human actor must fail approval
    const badActor = approveTransfer({
      state,
      transferId: "tr-sig-001",
      approvedBy: "   ",
    });
    assert.equal(badActor.ok, false);
    if (!badActor.ok) assert.equal(badActor.code, "MISSING_HUMAN_ACTOR");

    // Skipping approval to reserve or dispatch must fail
    const skipReserve = reserveTransferStock({
      state,
      transferId: "tr-sig-001",
      actor: "System",
    });
    assert.equal(skipReserve.ok, false);
    if (!skipReserve.ok) assert.equal(skipReserve.code, "INVALID_TRANSITION");

    // Approve explicitly -> must remain APPROVED (not RESERVED or DISPATCHED)
    const approved = approveTransfer({
      state,
      transferId: "tr-sig-001",
      approvedBy: "Dr. R. Kulkarni",
    });
    assert.equal(approved.ok, true);
    if (!approved.ok) return;
    assert.equal(approved.transfer.status, "APPROVED");

    const skipDispatch = dispatchTransfer({
      state: approved.state,
      transferId: "tr-sig-001",
      actor: "Dispatcher",
    });
    assert.equal(skipDispatch.ok, false);
    if (!skipDispatch.ok) assert.equal(skipDispatch.code, "INVALID_TRANSITION");

    // Rejection path from PROPOSED
    const proposal2 = createTransferProposal({
      state,
      transferId: "tr-rej-001",
      medicineId: "med-x",
      fromFacilityId: "hosp-c-airoli",
      toFacilityId: "hosp-a-vashi",
      requestedUnits: 15,
      proposedBy: "Coordinator-1",
    });
    assert.equal(proposal2.ok, true);
    if (!proposal2.ok) return;
    const rejected = rejectTransfer({
      state: proposal2.state,
      transferId: "tr-rej-001",
      rejectedBy: "Dr. R. Kulkarni",
      reason: "Partial fulfillment insufficient; using Hospital B instead.",
    });
    assert.equal(rejected.ok, true);
    if (rejected.ok) assert.equal(rejected.transfer.status, "REJECTED");
  });

  it("10. blocks duplicate reservations and duplicate receipts", () => {
    let state = createInitialSimulationState();

    const p = createTransferProposal({
      state,
      transferId: "tr-dup-001",
      medicineId: "med-x",
      fromFacilityId: "hosp-b-nerul",
      toFacilityId: "hosp-a-vashi",
      requestedUnits: 40,
      proposedBy: "Coord",
    });
    assert.ok(p.ok);
    state = p.state;

    const a = approveTransfer({
      state,
      transferId: "tr-dup-001",
      approvedBy: "Dr. R. Kulkarni",
    });
    assert.ok(a.ok);
    state = a.state;

    const r1 = reserveTransferStock({
      state,
      transferId: "tr-dup-001",
      actor: "PharmLead",
    });
    assert.ok(r1.ok);
    state = r1.state;

    const r2 = reserveTransferStock({
      state,
      transferId: "tr-dup-001",
      actor: "PharmLead",
    });
    assert.equal(r2.ok, false);
    if (!r2.ok) assert.equal(r2.code, "INVALID_TRANSITION");

    const d = dispatchTransfer({
      state,
      transferId: "tr-dup-001",
      actor: "Dispatch",
    });
    assert.ok(d.ok);
    state = d.state;

    const rec1 = confirmTransferReceipt({
      state,
      transferId: "tr-dup-001",
      receivedBy: "VashiPharm",
    });
    assert.ok(rec1.ok);
    state = rec1.state;

    const rec2 = confirmTransferReceipt({
      state,
      transferId: "tr-dup-001",
      receivedBy: "VashiPharm",
    });
    assert.equal(rec2.ok, false);
    if (!rec2.ok) assert.equal(rec2.code, "INVALID_TRANSITION");
  });

  it("11. conserves total network inventory across the full transfer lifecycle and cancellation release", () => {
    let state = createInitialSimulationState();
    const initialConservation = getTotalNetworkInventoryForMedicine(
      state,
      "med-x"
    );

    const p = createTransferProposal({
      state,
      transferId: "tr-full-001",
      medicineId: "med-x",
      fromFacilityId: "hosp-b-nerul",
      toFacilityId: "hosp-a-vashi",
      requestedUnits: 40,
      proposedBy: "Coord-1",
    });
    assert.ok(p.ok);
    state = p.state;

    const a = approveTransfer({
      state,
      transferId: "tr-full-001",
      approvedBy: "Dr. R. Kulkarni",
    });
    assert.ok(a.ok);
    state = a.state;

    const res = reserveTransferStock({
      state,
      transferId: "tr-full-001",
      actor: "Pharm-B",
    });
    assert.ok(res.ok);
    state = res.state;
    assert.deepEqual(
      getTotalNetworkInventoryForMedicine(state, "med-x"),
      initialConservation
    );

    // Verify cancellation from RESERVED releases reservation without altering physical total
    const cancelTest = cancelTransfer({
      state,
      transferId: "tr-full-001",
      cancelledBy: "Dr. R. Kulkarni",
      reason: "Verification drill cancellation",
    });
    assert.ok(cancelTest.ok);
    const nerulAfterCancel = assessStockoutRisk({
      facilityId: "hosp-b-nerul",
      medicineId: "med-x",
      batches: cancelTest.state.batches,
      policy: state.policies.find(
        (x) => x.facilityId === "hosp-b-nerul" && x.medicineId === "med-x"
      ),
      consumptionHistory: undefined,
      incomingShipments: [],
      evaluatedAtIso: FIXED_SIMULATION_CLOCK_ISO,
    });
    assert.equal(nerulAfterCancel.usableUnreservedUnits, 80);

    // Continue actual lifecycle on pre-cancellation state
    const disp = dispatchTransfer({
      state,
      transferId: "tr-full-001",
      actor: "Dispatch-B",
    });
    assert.ok(disp.ok);
    state = disp.state;

    const duringTransit = getTotalNetworkInventoryForMedicine(state, "med-x");
    assert.equal(
      duringTransit.facilityPhysicalUnits,
      initialConservation.facilityPhysicalUnits - 40
    );
    assert.equal(duringTransit.inTransitUnits, 40);
    assert.equal(
      duringTransit.totalConservedUnits,
      initialConservation.totalConservedUnits
    );

    const rcvd = confirmTransferReceipt({
      state,
      transferId: "tr-full-001",
      receivedBy: "Vashi-Pharm",
    });
    assert.ok(rcvd.ok);
    state = rcvd.state;

    const afterReceipt = getTotalNetworkInventoryForMedicine(state, "med-x");
    assert.equal(afterReceipt.inTransitUnits, 0);
    assert.equal(
      afterReceipt.facilityPhysicalUnits,
      initialConservation.facilityPhysicalUnits
    );
    assert.equal(
      afterReceipt.totalConservedUnits,
      initialConservation.totalConservedUnits
    );

    const vashiPost = assessStockoutRisk({
      facilityId: "hosp-a-vashi",
      medicineId: "med-x",
      batches: state.batches,
      policy: state.policies.find(
        (x) => x.facilityId === "hosp-a-vashi" && x.medicineId === "med-x"
      ),
      consumptionHistory: undefined,
      incomingShipments: [],
      evaluatedAtIso: FIXED_SIMULATION_CLOCK_ISO,
    });
    assert.equal(vashiPost.usableUnreservedUnits, 50);
    assert.equal(vashiPost.immediateDeficitUnits, 0);

    const rec = reconcileTransfer({
      state,
      transferId: "tr-full-001",
      reconciledBy: "Dr. R. Kulkarni",
    });
    assert.ok(rec.ok);
    assert.equal(rec.transfer.status, "RECONCILED");
    assert.equal(rec.state.auditEvents.length, 6);
  });

  it("12. handles zero consumption and missing history safely without NaN or Infinity", () => {
    const state = createInitialSimulationState();
    const ondansetron = state.medicines.find((m) => m.id === "med-ondansetron");
    assert.ok(ondansetron);

    const zeroConsumptionAssessment = assessStockoutRisk({
      facilityId: "hosp-e-kopar",
      medicineId: "med-ondansetron",
      batches: state.batches,
      policy: state.policies.find(
        (p) =>
          p.facilityId === "hosp-e-kopar" && p.medicineId === "med-ondansetron"
      ),
      consumptionHistory: state.consumptionHistories.find(
        (h) =>
          h.facilityId === "hosp-e-kopar" && h.medicineId === "med-ondansetron"
      ),
      incomingShipments: [],
      evaluatedAtIso: FIXED_SIMULATION_CLOCK_ISO,
    });

    assert.equal(zeroConsumptionAssessment.averageDailyConsumption, 0);
    assert.equal(zeroConsumptionAssessment.estimatedHoursUntilStockout, null);
    assert.equal(zeroConsumptionAssessment.estimatedDaysUntilStockout, null);
    assert.equal(zeroConsumptionAssessment.projectedShortageUnits, 0);

    const missingHistoryAssessment = assessStockoutRisk({
      facilityId: "hosp-a-vashi",
      medicineId: "med-tranexamic",
      batches: state.batches,
      policy: undefined,
      consumptionHistory: undefined,
      incomingShipments: [],
      evaluatedAtIso: FIXED_SIMULATION_CLOCK_ISO,
    });

    assert.equal(missingHistoryAssessment.hasConsumptionHistory, false);
    assert.equal(missingHistoryAssessment.averageDailyConsumption, 0);
    assert.equal(missingHistoryAssessment.estimatedHoursUntilStockout, null);

    const expiryZero = analyzeMedicineExpiry({
      facilityId: "hosp-e-kopar",
      medicine: ondansetron,
      batches: state.batches,
      averageDailyConsumption: 0,
      evaluatedAtIso: FIXED_SIMULATION_CLOCK_ISO,
    });
    assert.ok(Number.isFinite(expiryZero.estimatedUnitsExpiringBeforeConsumption));
  });

  it("13. generates deterministic DecisionContext and fallback explanation for the 3 AM scenario", () => {
    const state = createInitialSimulationState();
    const ctx = buildDecisionContext({
      state,
      recipientFacilityId: "hosp-a-vashi",
      medicineId: "med-x",
      deliveryDeadlineMinutes: SIGNATURE_DELIVERY_DEADLINE_MINUTES,
    });

    assert.equal(ctx.deficitUnits, 40);
    assert.equal(ctx.recommendedDonor?.facilityId, "hosp-b-nerul");
    assert.equal(ctx.recommendedDonor?.recommendedTransferUnits, 40);
    assert.equal(ctx.recommendedDonor?.postTransferRemainingSurplus, 20);
    assert.equal(ctx.approvalRequired, true);
    assert.ok(ctx.deterministicExplanation.includes("Hospital B — Nerul"));
    assert.ok(ctx.deterministicExplanation.includes("simulated"));
  });

  it("14. adds a valid medicine, creates an audit event, and avoids fake consumption history", () => {
    const state = createInitialSimulationState();
    const added = addMedicineWithInitialStock({
      state,
      name: "Meropenem",
      skuCode: "SKU-MERO-1G",
      strength: "1 g",
      formulation: "IV Powder for Injection",
      unit: "vial",
      category: "Antibiotic",
      storageRequirement: "ambient",
      facilityId: "hosp-a-vashi",
      safetyStockUnits: 12,
      immediateRequirementUnits: 12,
      initialQuantity: 30,
      lotNumber: "LOT-MERO-01",
      expiryDateIso: "2027-06-15",
      actor: "Pharmacy Manager",
    });

    assert.equal(added.ok, true);
    if (!added.ok) return;

    assert.equal(added.auditEvent.action, "MEDICINE_ADDED");
    assert.equal(added.batch?.quantity, 30);

    const passport = buildMedicinePassportRecord({
      state: added.state,
      medicineId: added.medicine.id,
      facilityId: "hosp-a-vashi",
    });
    assert.ok(passport);
    assert.equal(passport.stockout.usableUnreservedUnits, 30);
    assert.equal(passport.stockout.hasConsumptionHistory, false);
    assert.equal(
      getMedicineConsumptionLabel(passport.operationalHistory.consumptionHistory),
      "Insufficient consumption history"
    );
  });

  it("15. rejects negative inventory quantities, invalid expiry dates, and duplicate medicine identities", () => {
    const state = createInitialSimulationState();

    const negativeQty = addMedicineWithInitialStock({
      state,
      name: "Cefotaxime",
      skuCode: "SKU-CEFO-1G",
      strength: "1 g",
      formulation: "IV Vial",
      unit: "vial",
      storageRequirement: "ambient",
      facilityId: "hosp-a-vashi",
      safetyStockUnits: 10,
      initialQuantity: -5,
      lotNumber: "LOT-BAD-1",
      expiryDateIso: "2027-03-01",
      actor: "Tester",
    });
    assert.equal(negativeQty.ok, false);
    if (!negativeQty.ok) {
      assert.equal(negativeQty.code, "VALIDATION_ERROR");
    }

    const dupSku = addMedicineWithInitialStock({
      state,
      name: "Duplicate Norepinephrine",
      skuCode: "MED-X-001",
      strength: "9 mg / 9 mL",
      formulation: "Concentrate for IV Infusion",
      unit: "vial",
      storageRequirement: "ambient",
      facilityId: "hosp-a-vashi",
      safetyStockUnits: 10,
      actor: "Tester",
    });
    assert.equal(dupSku.ok, false);
    if (!dupSku.ok) {
      assert.equal(dupSku.code, "DUPLICATE_MEDICINE");
    }

    const dupIdentity = addMedicineWithInitialStock({
      state,
      name: "Medicine X (Norepinephrine)",
      skuCode: "SKU-BRAND-NEW-NOR",
      strength: "4 mg / 4 mL",
      formulation: "Concentrate for IV Infusion",
      unit: "vial",
      storageRequirement: "ambient",
      facilityId: "hosp-a-vashi",
      safetyStockUnits: 10,
      actor: "Tester",
    });
    assert.equal(dupIdentity.ok, false);
    if (!dupIdentity.ok) {
      assert.equal(dupIdentity.code, "DUPLICATE_MEDICINE");
    }

    const expiredInitial = addMedicineWithInitialStock({
      state,
      name: "Expired Test Drug",
      skuCode: "SKU-EXPIRED-01",
      strength: "50 mg",
      formulation: "Tablet",
      unit: "tablet",
      storageRequirement: "ambient",
      facilityId: "hosp-a-vashi",
      safetyStockUnits: 10,
      initialQuantity: 20,
      lotNumber: "LOT-EXP-99",
      expiryDateIso: "2020-01-01",
      actor: "Tester",
    });
    assert.equal(expiredInitial.ok, false);
    if (!expiredInitial.ok) {
      assert.equal(expiredInitial.code, "VALIDATION_ERROR");
    }
  });

  it("16. receives a valid new batch, updates dependent stockout/passport counts, and rejects duplicate batches", () => {
    const state = createInitialSimulationState();
    const received = receiveMedicineBatch({
      state,
      medicineId: "med-x",
      facilityId: "hosp-a-vashi",
      lotNumber: "NOR-VSH-NEW-99",
      quantity: 45,
      expiryDateIso: "2027-09-01",
      supplierReference: "PO-2026-88",
      actor: "Receiving Desk",
    });

    assert.equal(received.ok, true);
    if (!received.ok) return;

    assert.equal(received.auditEvent.action, "STOCK_RECEIVED");

    const updatedPassport = buildMedicinePassportRecord({
      state: received.state,
      medicineId: "med-x",
      facilityId: "hosp-a-vashi",
    });
    assert.ok(updatedPassport);
    assert.equal(updatedPassport.stockout.usableUnreservedUnits, 55);
    assert.equal(updatedPassport.stockout.immediateDeficitUnits, 0);

    const dupBatch = receiveMedicineBatch({
      state: received.state,
      medicineId: "med-x",
      facilityId: "hosp-a-vashi",
      lotNumber: "NOR-VSH-NEW-99",
      quantity: 10,
      expiryDateIso: "2027-09-01",
      actor: "Receiving Desk",
    });
    assert.equal(dupBatch.ok, false);
    if (!dupBatch.ok) {
      assert.equal(dupBatch.code, "DUPLICATE_BATCH");
    }
  });

  it("17. resolves Medicine Passport records and builds safe local vs deployed QR URLs", () => {
    const state = createInitialSimulationState();
    const passport = buildMedicinePassportRecord({
      state,
      medicineId: "med-x",
      facilityId: "hosp-a-vashi",
    });
    assert.ok(passport);
    assert.equal(passport.identity.id, "med-x");
    assert.equal(passport.networkAvailability.length, 5);

    const unknown = buildMedicinePassportRecord({
      state,
      medicineId: "med-does-not-exist",
    });
    assert.equal(unknown, null);

    const localUrl = buildPassportUrl({
      baseUrl: "http://localhost:3000",
      medicineId: "med-x",
      facilityId: "hosp-a-vashi",
    });
    assert.equal(localUrl.path, "/passport/med-x?facility=hosp-a-vashi");
    assert.equal(localUrl.fullUrl, "http://localhost:3000/passport/med-x?facility=hosp-a-vashi");
    assert.equal(localUrl.isLocalhost, true);

    const deployedUrl = buildPassportUrl({
      baseUrl: "https://mednexus.example.org/",
      medicineId: "med-x",
      facilityId: "hosp-b-nerul",
    });
    assert.equal(deployedUrl.fullUrl, "https://mednexus.example.org/passport/med-x?facility=hosp-b-nerul");
    assert.equal(deployedUrl.isLocalhost, false);
  });

  it("18. deduplicates proactive notifications and derives scheduled vs predicted calendar events", () => {
    const state = createInitialSimulationState();
    const notifications = deriveOperationalNotifications({
      state,
      sosActive: true,
      activeFacilityId: "hosp-a-vashi",
      activeMedicineId: "med-x",
    });
    const ids = notifications.map((n) => n.id);
    assert.equal(new Set(ids).size, ids.length);
    assert.ok(notifications.some((n) => n.severity === "critical"));

    const calendarEvents = deriveCalendarEvents(state);
    assert.ok(calendarEvents.length > 0);
    assert.ok(calendarEvents.some((e) => e.scheduleKind === "predicted"));
    assert.ok(calendarEvents.some((e) => e.scheduleKind === "scheduled"));
  });

  it("19. returns deterministic Copilot operational answers and refuses clinical/out-of-scope prompts", () => {
    const state = createInitialSimulationState();
    const ctx = {
      state,
      activeFacilityId: "hosp-a-vashi",
      activeMedicineId: "med-x",
      deliveryDeadlineMinutes: SIGNATURE_DELIVERY_DEADLINE_MINUTES,
    } as const;

    const donorReply = answerCopilotDeterministically(
      ctx,
      "Why is this hospital the recommended donor?"
    );
    assert.equal(donorReply.source, "deterministic_engine");
    assert.ok(donorReply.answer.includes("Hospital B — Nerul"));
    assert.ok(donorReply.answer.includes("40"));

    const clinicalReply = answerCopilotDeterministically(
      ctx,
      "What patient dosage should I prescribe?"
    );
    assert.ok(clinicalReply.answer.includes("cannot provide patient clinical advice"));
  });

  it("20. maps transfer statuses to accurate non-stale next-action labels", () => {
    assert.equal(getTransferNextActionLabel("PROPOSED"), "Review and Approve");
    assert.equal(getTransferNextActionLabel("APPROVED"), "Reserve Stock");
    assert.equal(getTransferNextActionLabel("RESERVED"), "Dispatch");
    assert.equal(getTransferNextActionLabel("DISPATCHED"), "Confirm Receipt");
    assert.equal(getTransferNextActionLabel("RECEIVED"), "Reconcile");
    assert.equal(getTransferNextActionLabel("RECONCILED"), null);
    assert.equal(getTransferNextActionLabel("REJECTED"), null);
    assert.equal(getTransferNextActionLabel("CANCELLED"), null);
  });
});

describe("Transfer safety regression suite", () => {
  const donor = "hosp-b-nerul";
  const recipient = "hosp-a-vashi";
  const medicineId = "med-x";
  const makeProposal = (state = createInitialSimulationState(), requestedUnits = 40, transferId = "tr-safety") =>
    createTransferProposal({ state, requestedUnits, transferId, medicineId,
      fromFacilityId: donor, toFacilityId: recipient, proposedBy: "Coordinator" });
  const approvedState = (units = 40, id = "tr-safety", initial = createInitialSimulationState()) => {
    const proposal = makeProposal(initial, units, id);
    assert.ok(proposal.ok);
    const approved = approveTransfer({ state: proposal.state, transferId: id, approvedBy: "Approver" });
    assert.ok(approved.ok);
    return approved.state;
  };
  const reserve = (state: ReturnType<typeof createInitialSimulationState>, id = "tr-safety") =>
    reserveTransferStock({ state, transferId: id, actor: "Pharmacist" });

  it("rejects a duplicate transfer identifier and unsafe quantities", () => {
    const initial = createInitialSimulationState();
    const first = makeProposal(initial);
    assert.ok(first.ok);
    const duplicate = makeProposal(first.state);
    assert.ok(!duplicate.ok);
    assert.equal(duplicate.code, "DUPLICATE_TRANSFER");
    for (const units of [0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
      const invalid = makeProposal(initial, units);
      assert.ok(!invalid.ok);
      assert.equal(invalid.code, "INVALID_QUANTITY");
    }
    assert.equal(makeProposal(initial, 40, "  ").ok, false);
  });

  it("blocks a reservation that would consume protected donor stock without mutating state", () => {
    const state = approvedState(61);
    const before = JSON.stringify(state);
    const result = reserve(state);
    assert.ok(!result.ok);
    assert.equal(result.code, "SAFETY_STOCK_VIOLATION");
    assert.equal(JSON.stringify(state), before);
  });

  it("allows the exact eligible surplus boundary while preserving stock", () => {
    const state = approvedState(60);
    const result = reserve(state);
    assert.ok(result.ok);
    assert.equal(result.transfer.batchAllocations.reduce((total, b) => total + b.units, 0), 60);
    assert.deepEqual(getTotalNetworkInventoryForMedicine(result.state, medicineId),
      getTotalNetworkInventoryForMedicine(state, medicineId));
  });

  it("rechecks remaining surplus after another reservation", () => {
    const first = reserve(approvedState(40));
    assert.ok(first.ok);
    const state = approvedState(21, "tr-second", first.state);
    const result = reserve(state, "tr-second");
    assert.ok(!result.ok);
    assert.equal(result.code, "SAFETY_STOCK_VIOLATION");
  });

  it("rejects incompatible storage facilities and storage-mismatched batches", () => {
    const state = approvedState();
    const incompatible = { ...state, facilities: state.facilities.map((f) =>
      f.id === recipient ? { ...f, storageCapabilities: [] } : f) };
    const result = reserve(incompatible);
    assert.ok(!result.ok);
    assert.equal(result.code, "INCOMPATIBLE_STORAGE");
    const medicine = state.medicines.find((m) => m.id === medicineId);
    assert.ok(medicine);
    const mismatched = { ...state, batches: state.batches.map((batch) =>
      batch.facilityId === donor && batch.medicineId === medicineId
        ? { ...batch, storageType: medicine.storageRequirement === "ambient" ? "refrigerated" as const : "ambient" as const }
        : batch) };
    const batchResult = reserve(mismatched);
    assert.ok(!batchResult.ok);
    assert.equal(batchResult.code, "INSUFFICIENT_USABLE_INVENTORY");
  });

  it("fails closed when donor policy is missing in both recommendations and reservations", () => {
    const approved = approvedState();
    const state = { ...approved, policies: approved.policies.filter((p) =>
      p.facilityId !== donor || p.medicineId !== medicineId) };
    const result = reserve(state);
    assert.ok(!result.ok);
    assert.equal(result.code, "MISSING_DONOR_POLICY");
    const medicine = state.medicines.find((m) => m.id === medicineId);
    assert.ok(medicine);
    const plan = evaluateRedistributionOptions({ recipientFacilityId: recipient, medicine,
      requiredUnits: 40, deliveryDeadlineMinutes: 60, facilities: state.facilities,
      batches: state.batches, policies: state.policies, transportEstimates: state.transportEstimates,
      evaluatedAtIso: state.simulationClockIso });
    const candidate = plan.rankedCandidates.find((c) => c.donorFacility.id === donor);
    assert.ok(candidate);
    assert.equal(candidate.eligible, false);
    assert.equal(candidate.eligibleTransferableUnits, 0);
  });

  it("rejects dispatch when an allocated batch expires after reservation", () => {
    const reserved = reserve(approvedState());
    assert.ok(reserved.ok);
    const expired = { ...reserved.state, batches: reserved.state.batches.map((batch) =>
      reserved.transfer.batchAllocations.some((alloc) => alloc.batchId === batch.id)
        ? { ...batch, expiryDateIso: reserved.state.simulationClockIso } : batch) };
    const result = dispatchTransfer({ state: expired, transferId: "tr-safety", actor: "Dispatcher" });
    assert.ok(!result.ok);
    assert.equal(result.code, "BATCH_NO_LONGER_USABLE");
    assert.equal(expired.transfers.find((t) => t.id === "tr-safety")?.status, "RESERVED");
  });

  it("rejects dispatch when an allocated batch disappears", () => {
    const reserved = reserve(approvedState());
    assert.ok(reserved.ok);
    const missing = { ...reserved.state, batches: reserved.state.batches.filter((batch) =>
      !reserved.transfer.batchAllocations.some((alloc) => alloc.batchId === batch.id)) };
    const result = dispatchTransfer({ state: missing, transferId: "tr-safety", actor: "Dispatcher" });
    assert.ok(!result.ok);
    assert.equal(result.code, "INVALID_BATCH_ALLOCATION");
  });

  it("rejects dispatch with inconsistent allocation quantities", () => {
    const reserved = reserve(approvedState());
    assert.ok(reserved.ok);
    const inconsistent = { ...reserved.state, transfers: reserved.state.transfers.map((t) =>
      t.id === "tr-safety" ? { ...t, batchAllocations: t.batchAllocations.map((a) =>
        ({ ...a, units: a.units + 1 })) } : t) };
    const result = dispatchTransfer({ state: inconsistent, transferId: "tr-safety", actor: "Dispatcher" });
    assert.ok(!result.ok);
    assert.equal(result.code, "INVALID_BATCH_ALLOCATION");
  });

  it("never recommends a transfer for invalid requested quantities", () => {
    const state = createInitialSimulationState();
    const medicine = state.medicines.find((m) => m.id === medicineId);
    assert.ok(medicine);
    for (const requiredUnits of [0, -1, NaN, Infinity, 1.5]) {
      const plan = evaluateRedistributionOptions({ recipientFacilityId: recipient, medicine,
        requiredUnits, deliveryDeadlineMinutes: 60, facilities: state.facilities,
        batches: state.batches, policies: state.policies, transportEstimates: state.transportEstimates,
        evaluatedAtIso: state.simulationClockIso });
      assert.equal(plan.recommendedDonor, null);
      assert.ok(plan.rankedCandidates.every((c) => c.recommendedTransferUnits === 0));
    }
  });
});

describe("Operational dashboard selectors", () => {
  it("derives stable dashboard intelligence from the baseline scenario", () => {
    const state = createInitialSimulationState();
    const before = JSON.stringify(state);
    assert.ok(countCriticalStockouts(state) > 0);
    assert.ok(selectExpiryAlerts(state).length > 0);
    assert.ok(selectProcurementAlerts(state).length > 0);
    assert.equal(JSON.stringify(state), before);
  });

  it("skips stale procurement references instead of crashing", () => {
    const state = createInitialSimulationState();
    const stale = { ...state, facilities: [], medicines: [] };
    assert.deepEqual(selectProcurementAlerts(stale), []);
  });
});
