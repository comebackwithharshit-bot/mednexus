/**
 * MEDNEXUS Operational Risk Calendar Engine
 * Derives scheduled and predicted events strictly from live inventory,
 * batch expiry dates, stockout runway, shipments, procurement, and transfers.
 */

import { analyzeMedicineExpiry } from "./expiry";
import { calculateProcurementRecommendation } from "./procurement";
import {
  assessStockoutRisk,
  calculateAverageDailyConsumption,
} from "./stockout";
import type {
  FacilityId,
  MedicineId,
  SimulationNetworkState,
} from "./types";

export type CalendarEventType =
  | "predicted_stockout"
  | "medicine_expiry"
  | "scheduled_delivery"
  | "procurement_review"
  | "transfer_milestone"
  | "demand_event";

export interface OperationalCalendarEvent {
  readonly id: string;
  readonly dateKey: string; // YYYY-MM-DD
  readonly timeLabel: string;
  readonly type: CalendarEventType;
  readonly scheduleKind: "scheduled" | "predicted";
  readonly severity: "critical" | "warning" | "info";
  readonly title: string;
  readonly facilityId: FacilityId;
  readonly facilityName: string;
  readonly medicineId?: MedicineId;
  readonly medicineName?: string;
  readonly reason: string;
  readonly recommendedAction: string;
  readonly targetWorkspace:
    | "emergency-centre"
    | "medicine-inventory"
    | "predictive-intelligence"
    | "procurement"
    | "transfers";
}

function addDaysIso(baseIso: string, daysToAdd: number): string {
  const baseMs = Date.parse(baseIso);
  if (Number.isNaN(baseMs)) return baseIso.slice(0, 10);
  const d = new Date(baseMs + daysToAdd * 86_400_000);
  return d.toISOString().slice(0, 10);
}

export function deriveCalendarEvents(
  state: SimulationNetworkState
): readonly OperationalCalendarEvent[] {
  const events: OperationalCalendarEvent[] = [];
  const todayKey = state.simulationClockIso.slice(0, 10);

  // 1. Predicted Stockouts & Immediate Demand Events
  for (const pol of state.policies) {
    const fac = state.facilities.find((f) => f.id === pol.facilityId);
    const med = state.medicines.find((m) => m.id === pol.medicineId);
    if (!fac || !med) continue;
    const hist = state.consumptionHistories.find(
      (h) => h.facilityId === fac.id && h.medicineId === med.id
    );
    const stockout = assessStockoutRisk({
      facilityId: fac.id,
      medicineId: med.id,
      batches: state.batches,
      policy: pol,
      consumptionHistory: hist,
      incomingShipments: state.incomingShipments,
      evaluatedAtIso: state.simulationClockIso,
    });

    if (stockout.immediateDeficitUnits > 0) {
      events.push({
        id: `cal-demand-${fac.id}-${med.id}`,
        dateKey: todayKey,
        timeLabel: "03:00 AM",
        type: "demand_event",
        scheduleKind: "scheduled",
        severity: "critical",
        title: `Immediate Demand Shortfall: ${med.name}`,
        facilityId: fac.id,
        facilityName: fac.name,
        medicineId: med.id,
        medicineName: med.name,
        reason: `${fac.name} holds ${stockout.usableUnreservedUnits} available ${med.unit}s against ${stockout.immediateRequirementUnits} immediate demand (${stockout.immediateDeficitUnits} additional needed).`,
        recommendedAction: "Review eligible donors and approve emergency transfer.",
        targetWorkspace: "emergency-centre",
      });
    }

    if (
      stockout.estimatedDaysUntilStockout !== null &&
      stockout.estimatedDaysUntilStockout <= 14
    ) {
      const depletionDate = addDaysIso(
        state.simulationClockIso,
        Math.max(0, Math.floor(stockout.estimatedDaysUntilStockout))
      );
      events.push({
        id: `cal-stockout-${fac.id}-${med.id}`,
        dateKey: depletionDate,
        timeLabel: "Predicted",
        type: "predicted_stockout",
        scheduleKind: "predicted",
        severity: stockout.severity === "critical" ? "critical" : "warning",
        title: `Predicted Stockout: ${med.name}`,
        facilityId: fac.id,
        facilityName: fac.name,
        medicineId: med.id,
        medicineName: med.name,
        reason: `At ${stockout.averageDailyConsumption} ${med.unit}s/day burn rate, ${stockout.usableUnreservedUnits} available units deplete in ~${stockout.estimatedHoursUntilStockout} hours.`,
        recommendedAction: "Schedule transfer or expedite procurement order.",
        targetWorkspace: "predictive-intelligence",
      });
    }

    // Procurement review lead-time gate
    const rec = calculateProcurementRecommendation({
      facilityId: fac.id,
      medicineId: med.id,
      batches: state.batches,
      policy: pol,
      consumptionHistory: hist,
      incomingShipments: state.incomingShipments,
      transfers: state.transfers,
      evaluatedAtIso: state.simulationClockIso,
    });
    if (rec.actionRequired) {
      events.push({
        id: `cal-proc-${fac.id}-${med.id}`,
        dateKey: todayKey,
        timeLabel: "Reorder Gate",
        type: "procurement_review",
        scheduleKind: "predicted",
        severity: "info",
        title: `Reorder Review: ${med.name} (${rec.recommendedOrderUnits} ${med.unit}s)`,
        facilityId: fac.id,
        facilityName: fac.name,
        medicineId: med.id,
        medicineName: med.name,
        reason: `Lead time is ${pol.supplierLeadTimeDays} days; target ${rec.breakdown.grossTargetStockUnits} exceeds effective supply ${rec.breakdown.effectiveAvailablePosition}.`,
        recommendedAction: "Review procurement breakdown and issue purchase order.",
        targetWorkspace: "procurement",
      });
    }
  }

  // 2. Medicine Batch Expiry Milestones (only batches expiring within 60 days or already expired)
  for (const fac of state.facilities) {
    for (const med of state.medicines) {
      const hasBatch = state.batches.some(
        (b) => b.facilityId === fac.id && b.medicineId === med.id
      );
      if (!hasBatch) continue;
      const hist = state.consumptionHistories.find(
        (h) => h.facilityId === fac.id && h.medicineId === med.id
      );
      const avg =
        calculateAverageDailyConsumption(hist).averageDailyConsumption;
      const report = analyzeMedicineExpiry({
        facilityId: fac.id,
        medicine: med,
        batches: state.batches,
        averageDailyConsumption: avg,
        evaluatedAtIso: state.simulationClockIso,
      });

      for (const batch of [...report.fefoBatches, ...report.excludedBatches]) {
        if (batch.daysRemaining <= 60) {
          events.push({
            id: `cal-exp-${batch.batchId}`,
            dateKey: batch.expiryDateIso.slice(0, 10),
            timeLabel:
              batch.daysRemaining <= 0
                ? "Expired"
                : `${Math.round(batch.daysRemaining)}d left`,
            type: "medicine_expiry",
            scheduleKind: "scheduled",
            severity:
              batch.daysRemaining <= 0 || batch.daysRemaining <= 7
                ? "critical"
                : "warning",
            title: `Batch Expiry (${batch.lotNumber}): ${med.name}`,
            facilityId: fac.id,
            facilityName: fac.name,
            medicineId: med.id,
            medicineName: med.name,
            reason: batch.excludedFromUse
              ? `${batch.totalQuantity} ${med.unit}s excluded (${batch.status}).`
              : `${batch.unreservedQuantity} usable ${med.unit}s expire on ${batch.expiryDateIso.slice(0, 10)}.`,
            recommendedAction: batch.eligibleForPreventiveRedistribution
              ? "Evaluate preventive redistribution to high-burn hospital."
              : "Inspect batch record and verify FEFO consumption.",
            targetWorkspace: "medicine-inventory",
          });
        }
      }
    }
  }

  // 3. Scheduled Supplier Deliveries
  for (const ship of state.incomingShipments) {
    const fac = state.facilities.find((f) => f.id === ship.facilityId);
    const med = state.medicines.find((m) => m.id === ship.medicineId);
    if (!fac || !med) continue;
    events.push({
      id: `cal-del-${ship.id}`,
      dateKey: ship.expectedArrivalIso.slice(0, 10),
      timeLabel: ship.expectedArrivalIso.slice(11, 16),
      type: "scheduled_delivery",
      scheduleKind: "scheduled",
      severity: ship.status === "delayed" ? "warning" : "info",
      title: `Delivery (${ship.status}): +${ship.quantity} ${med.unit}s ${med.name}`,
      facilityId: fac.id,
      facilityName: fac.name,
      medicineId: med.id,
      medicineName: med.name,
      reason: `Supplier ${ship.supplierName} (${ship.confidence} confidence, ${ship.status}).`,
      recommendedAction: "Track arrival and reconcile upon receipt.",
      targetWorkspace: "procurement",
    });
  }

  // 4. Transfer Milestones
  for (const tr of state.transfers) {
    const med = state.medicines.find((m) => m.id === tr.medicineId);
    const from = state.facilities.find((f) => f.id === tr.fromFacilityId);
    const to = state.facilities.find((f) => f.id === tr.toFacilityId);
    events.push({
      id: `cal-tr-${tr.id}`,
      dateKey: tr.proposedAtIso.slice(0, 10),
      timeLabel: tr.status,
      type: "transfer_milestone",
      scheduleKind: "scheduled",
      severity: tr.status === "PROPOSED" ? "warning" : "info",
      title: `Transfer ${tr.id}: ${tr.requestedUnits} ${med?.unit ?? "unit"}s ${med?.name ?? ""}`,
      facilityId: tr.toFacilityId,
      facilityName: to?.name ?? tr.toFacilityId,
      medicineId: tr.medicineId,
      medicineName: med?.name,
      reason: `Route ${from?.name ?? tr.fromFacilityId} → ${to?.name ?? tr.toFacilityId}. Current state: ${tr.status}.`,
      recommendedAction:
        tr.status === "PROPOSED"
          ? "Authorize or adjust transfer in Emergency Centre."
          : "Advance transfer lifecycle in Transfers workspace.",
      targetWorkspace: tr.status === "PROPOSED" ? "emergency-centre" : "transfers",
    });
  }

  return events.sort((a, b) => a.dateKey.localeCompare(b.dateKey));
}
