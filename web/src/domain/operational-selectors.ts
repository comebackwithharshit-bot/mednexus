/** Pure operational selectors shared by the dashboard and regression tests. */
import { analyzeMedicineExpiry } from "./expiry";
import { calculateProcurementRecommendation } from "./procurement";
import { assessStockoutRisk, calculateAverageDailyConsumption } from "./stockout";
import type { SimulationNetworkState } from "./types";

export function countCriticalStockouts(simState: SimulationNetworkState) {
  let count = 0;
  for (const fac of simState.facilities) {
    for (const pol of simState.policies) {
      if (pol.facilityId !== fac.id) continue;
      const hist = simState.consumptionHistories.find(
        (h) => h.facilityId === fac.id && h.medicineId === pol.medicineId
      );
      const res = assessStockoutRisk({
        facilityId: fac.id,
        medicineId: pol.medicineId,
        batches: simState.batches,
        policy: pol,
        consumptionHistory: hist,
        incomingShipments: simState.incomingShipments,
        evaluatedAtIso: simState.simulationClockIso,
      });
      if (res.severity === "critical") count += 1;
    }
  }
  return count;
}

export function selectExpiryAlerts(simState: SimulationNetworkState) {
  const items = [];
  for (const fac of simState.facilities) {
    for (const med of simState.medicines) {
      const hasBatch = simState.batches.some(
        (b) => b.facilityId === fac.id && b.medicineId === med.id
      );
      if (!hasBatch) continue;
      const hist = simState.consumptionHistories.find(
        (h) => h.facilityId === fac.id && h.medicineId === med.id
      );
      const avg =
        calculateAverageDailyConsumption(hist).averageDailyConsumption;
      const report = analyzeMedicineExpiry({
        facilityId: fac.id,
        medicine: med,
        batches: simState.batches,
        averageDailyConsumption: avg,
        evaluatedAtIso: simState.simulationClockIso,
      });
      if (
        report.preventiveRedistributionRecommended ||
        report.expiredExcludedUnits > 0
      ) {
        items.push({
          facilityId: fac.id,
          facilityName: fac.name,
          medicineId: med.id,
          medicineName: med.name,
          report,
        });
      }
    }
  }
  return items;
}

export function selectProcurementAlerts(simState: SimulationNetworkState) {
  return simState.policies
    .flatMap((pol) => {
      const fac = simState.facilities.find((f) => f.id === pol.facilityId);
      const med = simState.medicines.find((m) => m.id === pol.medicineId);
      if (!fac || !med) return [];
      const hist = simState.consumptionHistories.find(
        (h) => h.facilityId === pol.facilityId && h.medicineId === pol.medicineId
      );
      const rec = calculateProcurementRecommendation({
        facilityId: pol.facilityId,
        medicineId: pol.medicineId,
        batches: simState.batches,
        policy: pol,
        consumptionHistory: hist,
        incomingShipments: simState.incomingShipments,
        transfers: simState.transfers,
        evaluatedAtIso: simState.simulationClockIso,
      });
      return [{
        facilityName: fac.name,
        medicineName: med.name,
        unit: med.unit,
        recommendation: rec,
      }];
    })
    .filter((x) => x.recommendation.actionRequired);
}

