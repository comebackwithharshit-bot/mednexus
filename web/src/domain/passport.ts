/**
 * MEDNEXUS Digital Medicine Passport & QR URL Builder
 * Produces structured 5-section passport records and safe read-only QR URLs.
 */

import { analyzeMedicineExpiry } from "./expiry";
import { evaluateRedistributionOptions } from "./redistribution";
import {
  assessStockoutRisk,
  calculateAverageDailyConsumption,
  summarizeFacilityInventory,
} from "./stockout";
import type {
  AuditEvent,
  BatchExpiryAnalysis,
  FacilityId,
  HistoricalConsumption,
  HospitalFacility,
  MedicineDefinition,
  MedicineId,
  SimulationNetworkState,
  StockoutRiskAssessment,
  TransferProposal,
} from "./types";

export interface PassportNetworkNode {
  readonly facility: HospitalFacility;
  readonly availableUnits: number;
  readonly reservedUnits: number;
  readonly safetyStockUnits: number;
  readonly transferableUnits: number;
  readonly simulatedTransitMinutes: number | null;
  readonly totalSimulatedArrivalMinutes: number | null;
  readonly storageCompatible: boolean;
}

export interface MedicinePassportRecord {
  readonly identity: MedicineDefinition;
  readonly facility: HospitalFacility;
  readonly stockout: StockoutRiskAssessment;
  readonly safetyStockUnits: number;
  readonly transferableUnits: number;
  readonly fefoBatches: readonly BatchExpiryAnalysis[];
  readonly excludedBatches: readonly BatchExpiryAnalysis[];
  readonly operationalHistory: {
    readonly transfers: readonly TransferProposal[];
    readonly auditEvents: readonly AuditEvent[];
    readonly consumptionHistory: HistoricalConsumption | null;
  };
  readonly networkAvailability: readonly PassportNetworkNode[];
  readonly isSimulated: true;
}

export function buildPassportUrl(params: {
  readonly baseUrl?: string;
  readonly medicineId: MedicineId;
  readonly facilityId?: FacilityId;
}): {
  readonly path: string;
  readonly fullUrl: string;
  readonly isLocalhost: boolean;
} {
  const medSlug = encodeURIComponent(params.medicineId);
  const query = params.facilityId
    ? `?facility=${encodeURIComponent(params.facilityId)}`
    : "";
  const path = `/passport/${medSlug}${query}`;

  const cleanBase = (params.baseUrl ?? "").trim().replace(/\/+$/, "");
  const fullUrl = cleanBase ? `${cleanBase}${path}` : path;
  const isLocalhost =
    !cleanBase ||
    cleanBase.includes("localhost") ||
    cleanBase.includes("127.0.0.1");

  return { path, fullUrl, isLocalhost };
}

export function buildMedicinePassportRecord(params: {
  readonly state: SimulationNetworkState;
  readonly medicineId: MedicineId;
  readonly facilityId?: FacilityId;
}): MedicinePassportRecord | null {
  const medicine = params.state.medicines.find(
    (m) => m.id === params.medicineId
  );
  if (!medicine) return null;

  const facility =
    (params.facilityId
      ? params.state.facilities.find((f) => f.id === params.facilityId)
      : undefined) ?? params.state.facilities[0];
  if (!facility) return null;

  const policy = params.state.policies.find(
    (p) => p.facilityId === facility.id && p.medicineId === medicine.id
  );
  const consumptionHistory =
    params.state.consumptionHistories.find(
      (h) => h.facilityId === facility.id && h.medicineId === medicine.id
    ) ?? null;

  const stockout = assessStockoutRisk({
    facilityId: facility.id,
    medicineId: medicine.id,
    batches: params.state.batches,
    policy,
    consumptionHistory: consumptionHistory ?? undefined,
    incomingShipments: params.state.incomingShipments,
    evaluatedAtIso: params.state.simulationClockIso,
  });

  const expiry = analyzeMedicineExpiry({
    facilityId: facility.id,
    medicine,
    batches: params.state.batches,
    averageDailyConsumption: stockout.averageDailyConsumption,
    evaluatedAtIso: params.state.simulationClockIso,
  });

  const safetyStockUnits = Math.max(0, policy?.safetyStockUnits ?? 0);
  const transferableUnits = Math.max(
    0,
    stockout.usableUnreservedUnits - safetyStockUnits
  );

  const redistribution = evaluateRedistributionOptions({
    recipientFacilityId: facility.id,
    medicine,
    requiredUnits: Math.max(1, stockout.immediateDeficitUnits || 10),
    deliveryDeadlineMinutes: 120,
    facilities: params.state.facilities,
    batches: params.state.batches,
    policies: params.state.policies,
    transportEstimates: params.state.transportEstimates,
    evaluatedAtIso: params.state.simulationClockIso,
  });

  const networkAvailability: PassportNetworkNode[] =
    params.state.facilities.map((fac) => {
      const inv = summarizeFacilityInventory({
        facilityId: fac.id,
        medicineId: medicine.id,
        batches: params.state.batches,
        evaluatedAtIso: params.state.simulationClockIso,
      });
      const facPolicy = params.state.policies.find(
        (p) => p.facilityId === fac.id && p.medicineId === medicine.id
      );
      const facSafety = Math.max(0, facPolicy?.safetyStockUnits ?? 0);
      const cand = redistribution.rankedCandidates.find(
        (c) => c.donorFacility.id === fac.id
      );
      return {
        facility: fac,
        availableUnits: inv.usableUnreservedUnits,
        reservedUnits: inv.reservedUnits,
        safetyStockUnits: facSafety,
        transferableUnits: Math.max(0, inv.usableUnreservedUnits - facSafety),
        simulatedTransitMinutes: cand?.simulatedTransitMinutes ?? null,
        totalSimulatedArrivalMinutes:
          cand?.totalSimulatedArrivalMinutes ?? null,
        storageCompatible: fac.storageCapabilities.includes(
          medicine.storageRequirement
        ),
      };
    });

  const transfers = params.state.transfers.filter(
    (t) =>
      t.medicineId === medicine.id &&
      (t.fromFacilityId === facility.id || t.toFacilityId === facility.id)
  );

  const auditEvents = params.state.auditEvents.filter(
    (e) => e.medicineId === medicine.id
  );

  return {
    identity: medicine,
    facility,
    stockout,
    safetyStockUnits,
    transferableUnits,
    fefoBatches: expiry.fefoBatches,
    excludedBatches: expiry.excludedBatches,
    operationalHistory: {
      transfers,
      auditEvents,
      consumptionHistory,
    },
    networkAvailability,
    isSimulated: true,
  };
}

export function getMedicineConsumptionLabel(
  history: HistoricalConsumption | null
): string {
  if (!history || history.dailyRecords.length === 0) {
    return "Insufficient consumption history";
  }
  const avg = calculateAverageDailyConsumption(history).averageDailyConsumption;
  return `${avg} units/day (${history.dailyRecords.length}-day window)`;
}
