/**
 * MEDNEXUS Procurement Intelligence Engine
 * Calculates deterministic replenishment quantities without double-counting
 * confirmed incoming shipments or approved/in-transit inbound transfers.
 */

import {
  calculateAverageDailyConsumption,
  summarizeFacilityInventory,
} from "./stockout";
import type {
  FacilityId,
  FacilityMedicinePolicy,
  HistoricalConsumption,
  IncomingShipment,
  InventoryBatch,
  MedicineId,
  ProcurementRecommendation,
  TransferProposal,
  TransferStatus,
} from "./types";

const INBOUND_COMMITTED_TRANSFER_STATUSES: ReadonlySet<TransferStatus> =
  new Set(["APPROVED", "RESERVED", "DISPATCHED"]);

export function calculateProcurementRecommendation(params: {
  facilityId: FacilityId;
  medicineId: MedicineId;
  batches: readonly InventoryBatch[];
  policy: FacilityMedicinePolicy | undefined;
  consumptionHistory: HistoricalConsumption | undefined;
  incomingShipments: readonly IncomingShipment[];
  transfers: readonly TransferProposal[];
  evaluatedAtIso: string;
}): ProcurementRecommendation {
  const {
    facilityId,
    medicineId,
    batches,
    policy,
    consumptionHistory,
    incomingShipments,
    transfers,
    evaluatedAtIso,
  } = params;

  const inventory = summarizeFacilityInventory({
    facilityId,
    medicineId,
    batches,
    evaluatedAtIso,
  });

  const consumption = calculateAverageDailyConsumption(consumptionHistory);
  const planningPeriodDays = Math.max(1, policy?.planningPeriodDays ?? 7);
  const leadTimeDays = Math.max(0, policy?.supplierLeadTimeDays ?? 2);
  const safetyStockUnits = Math.max(0, policy?.safetyStockUnits ?? 0);

  const forecastDailyDemand = consumption.averageDailyConsumption;
  const demandDuringPlanningAndLeadTime = Math.ceil(
    forecastDailyDemand * (planningPeriodDays + leadTimeDays)
  );
  const grossTargetStockUnits =
    demandDuringPlanningAndLeadTime + safetyStockUnits;

  // Count only non-received confirmed supplier shipments to avoid double-counting already batched deliveries.
  const confirmedIncomingUnits = incomingShipments
    .filter(
      (s) =>
        s.facilityId === facilityId &&
        s.medicineId === medicineId &&
        s.confidence === "confirmed" &&
        s.status !== "received"
    )
    .reduce((sum, s) => sum + Math.max(0, s.quantity), 0);

  // Count only committed inbound transfers not yet received/reconciled into batches.
  // Proposed, rejected, cancelled, and already-received transfers are excluded to prevent double-counting.
  const approvedInboundTransferUnits = transfers
    .filter(
      (t) =>
        t.toFacilityId === facilityId &&
        t.medicineId === medicineId &&
        INBOUND_COMMITTED_TRANSFER_STATUSES.has(t.status)
    )
    .reduce((sum, t) => sum + Math.max(0, t.requestedUnits), 0);

  const effectiveAvailablePosition =
    inventory.usableUnreservedUnits +
    confirmedIncomingUnits +
    approvedInboundTransferUnits;

  const netOrderUnits = Math.max(
    0,
    grossTargetStockUnits - effectiveAvailablePosition
  );

  const assumptions: string[] = [
    `Target stock covers ${planningPeriodDays} planning days + ${leadTimeDays} supplier lead-time days plus ${safetyStockUnits} safety-stock units.`,
    "Uncertain/delayed incoming shipments and unapproved (PROPOSED) transfers are excluded from effective supply.",
    "Already-received shipments and RECEIVED/RECONCILED transfers are excluded from inbound pipeline counts because they are already reflected in facility batch inventory.",
  ];

  if (!consumption.hasHistory) {
    assumptions.push(
      "No historical consumption found; forecast daily demand defaults to 0 units/day."
    );
  }

  return {
    facilityId,
    medicineId,
    evaluatedAtIso,
    recommendedOrderUnits: netOrderUnits,
    actionRequired: netOrderUnits > 0,
    breakdown: {
      forecastDailyDemand,
      planningPeriodDays,
      leadTimeDays,
      demandDuringPlanningAndLeadTime,
      safetyStockUnits,
      grossTargetStockUnits,
      usableUnreservedUnits: inventory.usableUnreservedUnits,
      confirmedIncomingUnits,
      approvedInboundTransferUnits,
      effectiveAvailablePosition,
      netOrderUnits,
    },
    assumptions,
    isSimulated: true,
  };
}
