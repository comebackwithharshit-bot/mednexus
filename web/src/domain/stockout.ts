/**
 * MEDNEXUS Predictive Stockout Engine
 * Deterministic calculation of consumption rate, usable/unreserved stock,
 * time to stockout, immediate emergency deficits, and replenishment impact.
 */

import { getBatchUnreservedUnits, isBatchExpired } from "./expiry";
import type {
  FacilityId,
  FacilityMedicinePolicy,
  HistoricalConsumption,
  IncomingShipment,
  InventoryBatch,
  MedicineId,
  StockoutRiskAssessment,
  StockoutRiskSeverity,
} from "./types";

export interface ConsumptionSummary {
  readonly averageDailyConsumption: number;
  readonly sampleDays: number;
  readonly hasHistory: boolean;
}

export interface InventorySummary {
  readonly totalPhysicalUnits: number;
  readonly usableTotalUnits: number;
  readonly reservedUnits: number;
  readonly usableUnreservedUnits: number;
  readonly expiredExcludedUnits: number;
  readonly quarantinedExcludedUnits: number;
}

export function calculateAverageDailyConsumption(
  history: HistoricalConsumption | undefined
): ConsumptionSummary {
  if (!history || history.dailyRecords.length === 0) {
    return {
      averageDailyConsumption: 0,
      sampleDays: 0,
      hasHistory: false,
    };
  }

  const total = history.dailyRecords.reduce(
    (sum, record) => sum + Math.max(0, record.unitsConsumed),
    0
  );
  const average = total / history.dailyRecords.length;

  return {
    averageDailyConsumption: Math.round(average * 100) / 100,
    sampleDays: history.dailyRecords.length,
    hasHistory: true,
  };
}

export function summarizeFacilityInventory(params: {
  facilityId: FacilityId;
  medicineId: MedicineId;
  batches: readonly InventoryBatch[];
  evaluatedAtIso: string;
}): InventorySummary {
  const { facilityId, medicineId, batches, evaluatedAtIso } = params;

  let totalPhysicalUnits = 0;
  let usableTotalUnits = 0;
  let reservedUnits = 0;
  let usableUnreservedUnits = 0;
  let expiredExcludedUnits = 0;
  let quarantinedExcludedUnits = 0;

  for (const batch of batches) {
    if (batch.facilityId !== facilityId || batch.medicineId !== medicineId) {
      continue;
    }

    const qty = Math.max(0, batch.quantity);
    totalPhysicalUnits += qty;

    if (isBatchExpired(batch, evaluatedAtIso)) {
      expiredExcludedUnits += qty;
      continue;
    }

    if (batch.status === "quarantined") {
      quarantinedExcludedUnits += qty;
      continue;
    }

    const unreserved = getBatchUnreservedUnits(batch);
    const reserved = Math.max(0, Math.min(qty, batch.reservedQuantity));

    usableTotalUnits += qty;
    reservedUnits += reserved;
    usableUnreservedUnits += unreserved;
  }

  return {
    totalPhysicalUnits,
    usableTotalUnits,
    reservedUnits,
    usableUnreservedUnits,
    expiredExcludedUnits,
    quarantinedExcludedUnits,
  };
}

export function assessStockoutRisk(params: {
  facilityId: FacilityId;
  medicineId: MedicineId;
  batches: readonly InventoryBatch[];
  policy: FacilityMedicinePolicy | undefined;
  consumptionHistory: HistoricalConsumption | undefined;
  incomingShipments: readonly IncomingShipment[];
  evaluatedAtIso: string;
  horizonHours?: number;
}): StockoutRiskAssessment {
  const {
    facilityId,
    medicineId,
    batches,
    policy,
    consumptionHistory,
    incomingShipments,
    evaluatedAtIso,
    horizonHours = 24,
  } = params;

  const inventory = summarizeFacilityInventory({
    facilityId,
    medicineId,
    batches,
    evaluatedAtIso,
  });

  const consumption = calculateAverageDailyConsumption(consumptionHistory);
  const immediateRequirementUnits = Math.max(
    0,
    policy?.immediateRequirementUnits ?? 0
  );
  const safetyStockUnits = Math.max(0, policy?.safetyStockUnits ?? 0);

  const immediateDeficitUnits = Math.max(
    0,
    immediateRequirementUnits - inventory.usableUnreservedUnits
  );

  const hourlyConsumption = consumption.averageDailyConsumption / 24;
  const estimatedHoursUntilStockout =
    hourlyConsumption > 0
      ? Math.round((inventory.usableUnreservedUnits / hourlyConsumption) * 10) /
        10
      : null;

  const estimatedDaysUntilStockout =
    consumption.averageDailyConsumption > 0
      ? Math.round(
          (inventory.usableUnreservedUnits /
            consumption.averageDailyConsumption) *
            100
        ) / 100
      : null;

  const projectedDemandOverHorizon =
    Math.round(hourlyConsumption * Math.max(0, horizonHours) * 100) / 100;

  const projectedShortageUnits = Math.max(
    0,
    Math.ceil(projectedDemandOverHorizon) - inventory.usableUnreservedUnits
  );

  let confirmedIncomingUnits = 0;
  let uncertainIncomingUnits = 0;

  for (const shipment of incomingShipments) {
    if (
      shipment.facilityId !== facilityId ||
      shipment.medicineId !== medicineId ||
      shipment.status === "received"
    ) {
      continue;
    }
    if (shipment.confidence === "confirmed") {
      confirmedIncomingUnits += Math.max(0, shipment.quantity);
    } else {
      uncertainIncomingUnits += Math.max(0, shipment.quantity);
    }
  }

  const postConfirmedReplenishmentBalance =
    inventory.usableUnreservedUnits +
    confirmedIncomingUnits -
    Math.max(immediateRequirementUnits, Math.ceil(projectedDemandOverHorizon));

  let severity: StockoutRiskSeverity = "none";
  if (
    immediateDeficitUnits > 0 ||
    (inventory.usableUnreservedUnits === 0 &&
      (consumption.averageDailyConsumption > 0 ||
        immediateRequirementUnits > 0)) ||
    (estimatedHoursUntilStockout !== null && estimatedHoursUntilStockout <= 24)
  ) {
    severity = "critical";
  } else if (
    projectedShortageUnits > 0 ||
    (estimatedHoursUntilStockout !== null && estimatedHoursUntilStockout <= 72)
  ) {
    severity = "high";
  } else if (inventory.usableUnreservedUnits < safetyStockUnits) {
    severity = "moderate";
  } else if (
    estimatedDaysUntilStockout !== null &&
    estimatedDaysUntilStockout <= 14
  ) {
    severity = "low";
  }

  const assumptions: string[] = [
    "Usable inventory excludes expired, quarantined, and already-reserved units.",
    "Confirmed incoming shipments are tracked separately from uncertain or delayed shipments.",
  ];

  if (!consumption.hasHistory) {
    assumptions.push(
      "No historical consumption records available; average daily consumption treated as 0 units/day."
    );
  } else if (consumption.averageDailyConsumption === 0) {
    assumptions.push(
      "Observed consumption is 0 units/day; time-to-stockout is non-depleting unless immediate demand exists."
    );
  }

  if (uncertainIncomingUnits > 0) {
    assumptions.push(
      `${uncertainIncomingUnits} incoming units are marked uncertain/delayed and excluded from confirmed replenishment protection.`
    );
  }

  if (inventory.usableUnreservedUnits === 0) {
    assumptions.push(
      "Facility currently holds 0 usable unreserved units for this medicine."
    );
  }

  return {
    facilityId,
    medicineId,
    evaluatedAtIso,
    horizonHours,
    totalPhysicalUnits: inventory.totalPhysicalUnits,
    usableTotalUnits: inventory.usableTotalUnits,
    reservedUnits: inventory.reservedUnits,
    usableUnreservedUnits: inventory.usableUnreservedUnits,
    expiredExcludedUnits: inventory.expiredExcludedUnits,
    quarantinedExcludedUnits: inventory.quarantinedExcludedUnits,
    averageDailyConsumption: consumption.averageDailyConsumption,
    consumptionHistoryDays: consumption.sampleDays,
    hasConsumptionHistory: consumption.hasHistory,
    estimatedHoursUntilStockout,
    estimatedDaysUntilStockout,
    projectedDemandOverHorizon,
    projectedShortageUnits,
    immediateRequirementUnits,
    immediateDeficitUnits,
    confirmedIncomingUnits,
    uncertainIncomingUnits,
    postConfirmedReplenishmentBalance,
    severity,
    assumptions,
    isSimulated: true,
  };
}
