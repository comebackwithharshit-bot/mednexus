/**
 * MEDNEXUS Compact Operational Context Builder for Copilot Intelligence
 *
 * Produces a strictly scoped, PII-free summary derived from verified
 * deterministic domain engines (stockout, expiry, redistribution, procurement).
 * Never includes credentials, user IDs, emails, patient data, or raw audit logs.
 */

import { buildDecisionContext } from "./decision-context";
import { analyzeMedicineExpiry } from "./expiry";
import { calculateProcurementRecommendation } from "./procurement";
import {
  assessStockoutRisk,
  calculateAverageDailyConsumption,
  summarizeFacilityInventory,
} from "./stockout";
import type {
  DecisionContext,
  FacilityId,
  MedicineId,
  SimulationNetworkState,
} from "./types";

export interface CopilotEmergencyRequestSummary {
  readonly facilityId: FacilityId;
  readonly medicineId: MedicineId;
  readonly requestedUnits: number;
  readonly deliveryDeadlineMinutes: number;
  readonly status: string;
}

export interface CompactCopilotSnapshot {
  readonly scenarioClockIso: string;
  readonly simulationLabel: string;
  readonly workspaceMode: "connected" | "guest_demo";
  readonly activeFacility: {
    readonly id: string;
    readonly code: string;
    readonly name: string;
    readonly zone: string;
    readonly storageCapabilities: readonly string[];
  };
  readonly activeMedicine: {
    readonly id: string;
    readonly skuCode: string;
    readonly name: string;
    readonly genericName: string;
    readonly strength: string;
    readonly formulation: string;
    readonly unit: string;
    readonly storageRequirement: string;
    readonly criticalityTier: string;
    readonly minShelfLifeDaysForTransfer: number;
  };
  readonly facilities: readonly {
    readonly id: string;
    readonly code: string;
    readonly name: string;
    readonly zone: string;
  }[];
  readonly activeMedicineNetworkAvailability: readonly {
    readonly facilityId: string;
    readonly facilityName: string;
    readonly usableUnreservedUnits: number;
    readonly reservedUnits: number;
    readonly expiredExcludedUnits: number;
    readonly quarantinedExcludedUnits: number;
    readonly safetyStockUnits: number;
    readonly immediateRequirementUnits: number;
  }[];
  readonly activeDecisionContext: DecisionContext;
  readonly criticalShortages: readonly {
    readonly facilityName: string;
    readonly medicineName: string;
    readonly unit: string;
    readonly availableUnits: number;
    readonly requiredUnits: number;
    readonly deficitUnits: number;
    readonly safetyStockUnits: number;
    readonly averageDailyConsumption: number;
    readonly estimatedHoursUntilStockout: number | null;
    readonly severity: string;
  }[];
  readonly expiringRisks: readonly {
    readonly facilityName: string;
    readonly medicineName: string;
    readonly unit: string;
    readonly nearExpiryUnreservedUnits: number;
    readonly expiredExcludedUnits: number;
    readonly estimatedUnitsExpiringBeforeConsumption: number;
    readonly preventiveRedistributionEligibleUnits: number;
    readonly earliestExpiryDays: number | null;
  }[];
  readonly procurementRecommendations: readonly {
    readonly facilityName: string;
    readonly medicineName: string;
    readonly unit: string;
    readonly recommendedOrderUnits: number;
    readonly availableUnits: number;
    readonly confirmedIncomingUnits: number;
    readonly safetyStockUnits: number;
    readonly forecastDailyDemand: number;
  }[];
  readonly activeTransfers: readonly {
    readonly id: string;
    readonly medicineName: string;
    readonly fromFacilityName: string;
    readonly toFacilityName: string;
    readonly requestedUnits: number;
    readonly status: string;
    readonly simulatedEtaMinutes: number | null;
  }[];
  readonly emergencyRequests: readonly {
    readonly facilityName: string;
    readonly medicineName: string;
    readonly requestedUnits: number;
    readonly deliveryDeadlineMinutes: number;
    readonly status: string;
  }[];
  readonly disclaimers: readonly string[];
}

export function buildCompactCopilotSnapshot(params: {
  readonly state: SimulationNetworkState;
  readonly activeFacilityId: FacilityId;
  readonly activeMedicineId: MedicineId;
  readonly deliveryDeadlineMinutes?: number;
  readonly workspaceMode: "connected" | "guest_demo";
  readonly emergencyRequests?: readonly CopilotEmergencyRequestSummary[];
}): CompactCopilotSnapshot {
  const {
    state,
    activeFacilityId,
    activeMedicineId,
    deliveryDeadlineMinutes = 60,
    workspaceMode,
    emergencyRequests = [],
  } = params;

  const activeFac =
    state.facilities.find((f) => f.id === activeFacilityId) ??
    state.facilities[0];
  const activeMed =
    state.medicines.find((m) => m.id === activeMedicineId) ??
    state.medicines[0];

  const facilityNameById = new Map(state.facilities.map((f) => [f.id, f.name]));
  const medicineById = new Map(state.medicines.map((m) => [m.id, m]));

  const activeDecisionContext = buildDecisionContext({
    state,
    recipientFacilityId: activeFac.id,
    medicineId: activeMed.id,
    deliveryDeadlineMinutes,
  });

  const activeMedicineNetworkAvailability = state.facilities.map((fac) => {
    const summary = summarizeFacilityInventory({
      facilityId: fac.id,
      medicineId: activeMed.id,
      batches: state.batches,
      evaluatedAtIso: state.simulationClockIso,
    });
    const policy = state.policies.find(
      (p) => p.facilityId === fac.id && p.medicineId === activeMed.id
    );
    return {
      facilityId: fac.id,
      facilityName: fac.name,
      usableUnreservedUnits: summary.usableUnreservedUnits,
      reservedUnits: summary.reservedUnits,
      expiredExcludedUnits: summary.expiredExcludedUnits,
      quarantinedExcludedUnits: summary.quarantinedExcludedUnits,
      safetyStockUnits: policy?.safetyStockUnits ?? 0,
      immediateRequirementUnits: policy?.immediateRequirementUnits ?? 0,
    };
  });

  const criticalShortages: CompactCopilotSnapshot["criticalShortages"][number][] =
    [];
  const procurementRecommendations: CompactCopilotSnapshot["procurementRecommendations"][number][] =
    [];

  for (const pol of state.policies) {
    const fac = state.facilities.find((f) => f.id === pol.facilityId);
    const med = medicineById.get(pol.medicineId);
    if (!fac || !med) continue;
    const hist = state.consumptionHistories.find(
      (h) => h.facilityId === fac.id && h.medicineId === med.id
    );

    const risk = assessStockoutRisk({
      facilityId: fac.id,
      medicineId: med.id,
      batches: state.batches,
      policy: pol,
      consumptionHistory: hist,
      incomingShipments: state.incomingShipments,
      evaluatedAtIso: state.simulationClockIso,
    });

    if (risk.severity === "critical" || risk.immediateDeficitUnits > 0) {
      criticalShortages.push({
        facilityName: fac.name,
        medicineName: med.name,
        unit: med.unit,
        availableUnits: risk.usableUnreservedUnits,
        requiredUnits: risk.immediateRequirementUnits,
        deficitUnits: risk.immediateDeficitUnits,
        safetyStockUnits: pol.safetyStockUnits,
        averageDailyConsumption: risk.averageDailyConsumption,
        estimatedHoursUntilStockout: risk.estimatedHoursUntilStockout,
        severity: risk.severity,
      });
    }

    const proc = calculateProcurementRecommendation({
      facilityId: fac.id,
      medicineId: med.id,
      batches: state.batches,
      policy: pol,
      consumptionHistory: hist,
      incomingShipments: state.incomingShipments,
      transfers: state.transfers,
      evaluatedAtIso: state.simulationClockIso,
    });

    if (proc.actionRequired) {
      procurementRecommendations.push({
        facilityName: fac.name,
        medicineName: med.name,
        unit: med.unit,
        recommendedOrderUnits: proc.recommendedOrderUnits,
        availableUnits: proc.breakdown.usableUnreservedUnits,
        confirmedIncomingUnits: proc.breakdown.confirmedIncomingUnits,
        safetyStockUnits: proc.breakdown.safetyStockUnits,
        forecastDailyDemand: proc.breakdown.forecastDailyDemand,
      });
    }
  }

  const expiringRisks: CompactCopilotSnapshot["expiringRisks"][number][] = [];
  for (const fac of state.facilities) {
    for (const med of state.medicines) {
      const hasBatch = state.batches.some(
        (b) => b.facilityId === fac.id && b.medicineId === med.id
      );
      if (!hasBatch) continue;
      const hist = state.consumptionHistories.find(
        (h) => h.facilityId === fac.id && h.medicineId === med.id
      );
      const avg = calculateAverageDailyConsumption(hist).averageDailyConsumption;
      const report = analyzeMedicineExpiry({
        facilityId: fac.id,
        medicine: med,
        batches: state.batches,
        averageDailyConsumption: avg,
        evaluatedAtIso: state.simulationClockIso,
      });
      if (
        report.nearExpiryUnreservedUnits > 0 ||
        report.expiredExcludedUnits > 0 ||
        report.estimatedUnitsExpiringBeforeConsumption > 0
      ) {
        expiringRisks.push({
          facilityName: fac.name,
          medicineName: med.name,
          unit: med.unit,
          nearExpiryUnreservedUnits: report.nearExpiryUnreservedUnits,
          expiredExcludedUnits: report.expiredExcludedUnits,
          estimatedUnitsExpiringBeforeConsumption:
            report.estimatedUnitsExpiringBeforeConsumption,
          preventiveRedistributionEligibleUnits:
            report.preventiveRedistributionEligibleUnits,
          earliestExpiryDays: report.fefoBatches[0]?.daysRemaining ?? null,
        });
      }
    }
  }

  const activeTransfers = state.transfers
    .filter((t) => t.status !== "CANCELLED" && t.status !== "REJECTED")
    .slice(0, 12)
    .map((t) => ({
      id: t.id,
      medicineName: medicineById.get(t.medicineId)?.name ?? t.medicineId,
      fromFacilityName:
        facilityNameById.get(t.fromFacilityId) ?? t.fromFacilityId,
      toFacilityName: facilityNameById.get(t.toFacilityId) ?? t.toFacilityId,
      requestedUnits: t.requestedUnits,
      status: t.status,
      simulatedEtaMinutes: t.simulatedEtaMinutes,
    }));

  const summarizedRequests = emergencyRequests.slice(0, 10).map((req) => ({
    facilityName: facilityNameById.get(req.facilityId) ?? req.facilityId,
    medicineName: medicineById.get(req.medicineId)?.name ?? req.medicineId,
    requestedUnits: req.requestedUnits,
    deliveryDeadlineMinutes: req.deliveryDeadlineMinutes,
    status: req.status,
  }));

  return {
    scenarioClockIso: state.simulationClockIso,
    simulationLabel: state.simulationLabel,
    workspaceMode,
    activeFacility: {
      id: activeFac.id,
      code: activeFac.code,
      name: activeFac.name,
      zone: activeFac.zone,
      storageCapabilities: [...activeFac.storageCapabilities],
    },
    activeMedicine: {
      id: activeMed.id,
      skuCode: activeMed.skuCode,
      name: activeMed.name,
      genericName: activeMed.genericName,
      strength: activeMed.strength,
      formulation: activeMed.formulation,
      unit: activeMed.unit,
      storageRequirement: activeMed.storageRequirement,
      criticalityTier: activeMed.criticalityTier,
      minShelfLifeDaysForTransfer: activeMed.minShelfLifeDaysForTransfer,
    },
    facilities: state.facilities.map((f) => ({
      id: f.id,
      code: f.code,
      name: f.name,
      zone: f.zone,
    })),
    activeMedicineNetworkAvailability,
    activeDecisionContext,
    criticalShortages,
    expiringRisks,
    procurementRecommendations,
    activeTransfers,
    emergencyRequests: summarizedRequests,
    disclaimers: [
      "All hospital capacities, transport durations, and stock movements represent demonstration supply-chain data.",
      "AI assistance explains deterministic calculations only and cannot authorize, reserve, dispatch, receive, or purchase inventory.",
      "Do not provide patient-specific clinical diagnoses, prescriptions, or dosage guidance.",
    ],
  };
}
