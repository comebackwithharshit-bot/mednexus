/**
 * MEDNEXUS Proactive Notifications Engine
 * Generates deduplicated operational notifications across all 7 categories
 * directly from live SimulationNetworkState.
 */

import { analyzeMedicineExpiry } from "./expiry";
import { calculateProcurementRecommendation } from "./procurement";
import { evaluateRedistributionOptions } from "./redistribution";
import {
  assessStockoutRisk,
  calculateAverageDailyConsumption,
} from "./stockout";
import type {
  FacilityId,
  MedicineId,
  SimulationNetworkState,
} from "./types";

export type NotificationCategory =
  | "critical_shortage"
  | "upcoming_shortage"
  | "expiring_batch"
  | "eligible_surplus"
  | "transfer_update"
  | "supply_delay"
  | "procurement_recommendation";

export type NotificationSeverity = "critical" | "warning" | "info";

export interface DerivedNotification {
  readonly id: string;
  readonly category: NotificationCategory;
  readonly severity: NotificationSeverity;
  readonly facilityId?: FacilityId;
  readonly facilityName: string;
  readonly medicineId?: MedicineId;
  readonly medicineName?: string;
  readonly title: string;
  readonly detail: string;
  readonly recommendedAction: string;
  readonly timestampLabel: string;
  readonly targetWorkspace:
    | "overview"
    | "hospital-network"
    | "medicine-inventory"
    | "predictive-intelligence"
    | "procurement"
    | "risk-calendar"
    | "transfers"
    | "emergency-centre";
  readonly targetSubTab?: string;
}

export function deriveOperationalNotifications(params: {
  readonly state: SimulationNetworkState;
  readonly sosActive: boolean;
  readonly activeFacilityId: FacilityId;
  readonly activeMedicineId: MedicineId;
}): readonly DerivedNotification[] {
  const { state, sosActive, activeFacilityId, activeMedicineId } = params;
  const byId = new Map<string, DerivedNotification>();

  const pushUnique = (item: DerivedNotification) => {
    if (!byId.has(item.id)) {
      byId.set(item.id, item);
    }
  };

  if (sosActive) {
    const fac = state.facilities.find((f) => f.id === activeFacilityId);
    const med = state.medicines.find((m) => m.id === activeMedicineId);
    pushUnique({
      id: `notif-sos-${activeFacilityId}-${activeMedicineId}`,
      category: "critical_shortage",
      severity: "critical",
      facilityId: activeFacilityId,
      facilityName: fac?.name ?? activeFacilityId,
      medicineId: activeMedicineId,
      medicineName: med?.name ?? activeMedicineId,
      title: "Emergency SOS Alert Active",
      detail: `Urgent local shortage alert active for ${med?.name ?? "medicine"} at ${fac?.name ?? "facility"}.`,
      recommendedAction: "Review donor options and authorize transfer",
      timestampLabel: "03:00 AM",
      targetWorkspace: "emergency-centre",
    });
  }

  // 1 & 2 & 4. Shortages & Eligible Surplus
  for (const fac of state.facilities) {
    for (const pol of state.policies) {
      if (pol.facilityId !== fac.id) continue;
      const med = state.medicines.find((m) => m.id === pol.medicineId);
      if (!med) continue;
      const hist = state.consumptionHistories.find(
        (h) => h.facilityId === fac.id && h.medicineId === med.id
      );
      const assessment = assessStockoutRisk({
        facilityId: fac.id,
        medicineId: med.id,
        batches: state.batches,
        policy: pol,
        consumptionHistory: hist,
        incomingShipments: state.incomingShipments,
        evaluatedAtIso: state.simulationClockIso,
      });

      if (assessment.severity === "critical") {
        pushUnique({
          id: `notif-critical-${fac.id}-${med.id}`,
          category: "critical_shortage",
          severity: "critical",
          facilityId: fac.id,
          facilityName: fac.name,
          medicineId: med.id,
          medicineName: med.name,
          title: `${med.name}: ${assessment.immediateDeficitUnits > 0 ? `${assessment.immediateDeficitUnits} ${med.unit}s needed` : "Critical low runway"}`,
          detail: `${assessment.usableUnreservedUnits} available vs ${assessment.immediateRequirementUnits} required (${assessment.estimatedHoursUntilStockout ?? "—"}h runway).`,
          recommendedAction: "Open Emergency Centre to review transfer",
          timestampLabel: "03:00 AM",
          targetWorkspace: "emergency-centre",
        });

        const red = evaluateRedistributionOptions({
          recipientFacilityId: fac.id,
          medicine: med,
          requiredUnits: Math.max(1, assessment.immediateDeficitUnits),
          deliveryDeadlineMinutes: 60,
          facilities: state.facilities,
          batches: state.batches,
          policies: state.policies,
          transportEstimates: state.transportEstimates,
          evaluatedAtIso: state.simulationClockIso,
        });
        if (red.recommendedDonor) {
          pushUnique({
            id: `notif-surplus-${fac.id}-${med.id}-${red.recommendedDonor.donorFacility.id}`,
            category: "eligible_surplus",
            severity: "info",
            facilityId: red.recommendedDonor.donorFacility.id,
            facilityName: red.recommendedDonor.donorFacility.name,
            medicineId: med.id,
            medicineName: med.name,
            title: `Eligible Surplus Identified: ${red.recommendedDonor.donorFacility.name}`,
            detail: `${red.recommendedDonor.eligibleTransferableUnits} ${med.unit}s available for transfer (${red.recommendedDonor.totalSimulatedArrivalMinutes} min est. arrival).`,
            recommendedAction: "Review donor match",
            timestampLabel: "Match",
            targetWorkspace: "emergency-centre",
          });
        }
      } else if (
        assessment.severity === "high" ||
        assessment.severity === "moderate"
      ) {
        pushUnique({
          id: `notif-upcoming-${fac.id}-${med.id}`,
          category: "upcoming_shortage",
          severity: "warning",
          facilityId: fac.id,
          facilityName: fac.name,
          medicineId: med.id,
          medicineName: med.name,
          title: `Upcoming Stock Pressure: ${med.name}`,
          detail: `${assessment.usableUnreservedUnits} available vs ${pol.safetyStockUnits} safety stock (${assessment.estimatedDaysUntilStockout ?? "—"} days cover).`,
          recommendedAction: "Review stockout forecast",
          timestampLabel: "Forecast",
          targetWorkspace: "predictive-intelligence",
          targetSubTab: "forecasts",
        });
      }
    }
  }

  // 3. Expiring batches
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
      if (
        report.preventiveRedistributionRecommended ||
        report.expiredExcludedUnits > 0
      ) {
        pushUnique({
          id: `notif-expiry-${fac.id}-${med.id}`,
          category: "expiring_batch",
          severity: "warning",
          facilityId: fac.id,
          facilityName: fac.name,
          medicineId: med.id,
          medicineName: med.name,
          title:
            report.estimatedUnitsExpiringBeforeConsumption > 0
              ? `Near-Expiry Excess: ${med.name}`
              : `Expired Stock Excluded: ${med.name}`,
          detail:
            report.estimatedUnitsExpiringBeforeConsumption > 0
              ? `${report.estimatedUnitsExpiringBeforeConsumption} units risk expiring unused; ${report.preventiveRedistributionEligibleUnits} eligible for preventive transfer.`
              : `${report.expiredExcludedUnits} expired units excluded from available stock.`,
          recommendedAction: "Inspect Batch Expiry",
          timestampLabel: "Expiry",
          targetWorkspace: "medicine-inventory",
          targetSubTab: "expiring-soon",
        });
      }
    }
  }

  // 5. Transfer updates
  for (const tr of state.transfers) {
    const med = state.medicines.find((m) => m.id === tr.medicineId);
    const from = state.facilities.find((f) => f.id === tr.fromFacilityId);
    const to = state.facilities.find((f) => f.id === tr.toFacilityId);
    pushUnique({
      id: `notif-transfer-${tr.id}-${tr.status}`,
      category: "transfer_update",
      severity: tr.status === "PROPOSED" ? "warning" : "info",
      facilityId: tr.toFacilityId,
      facilityName: to?.name ?? tr.toFacilityId,
      medicineId: tr.medicineId,
      medicineName: med?.name,
      title: `Transfer ${tr.id}: ${tr.status}`,
      detail: `${tr.requestedUnits} ${med?.unit ?? "unit"}s ${med?.name ?? tr.medicineId} (${from?.name ?? tr.fromFacilityId} → ${to?.name ?? tr.toFacilityId}).`,
      recommendedAction:
        tr.status === "PROPOSED" ? "Review & Approve" : "Open Transfers",
      timestampLabel: tr.status,
      targetWorkspace:
        tr.status === "PROPOSED" ? "emergency-centre" : "transfers",
    });
  }

  // 6. Incoming supply delays
  for (const ship of state.incomingShipments) {
    if (ship.status === "delayed" || ship.confidence === "uncertain") {
      const fac = state.facilities.find((f) => f.id === ship.facilityId);
      const med = state.medicines.find((m) => m.id === ship.medicineId);
      pushUnique({
        id: `notif-delay-${ship.id}`,
        category: "supply_delay",
        severity: "warning",
        facilityId: ship.facilityId,
        facilityName: fac?.name ?? ship.facilityId,
        medicineId: ship.medicineId,
        medicineName: med?.name,
        title: `Delayed Supplier Shipment: ${med?.name ?? ship.medicineId}`,
        detail: `${ship.quantity} ${med?.unit ?? "unit"}s from ${ship.supplierName} marked ${ship.status} (${ship.confidence}).`,
        recommendedAction: "View Incoming Supplies",
        timestampLabel: ship.expectedArrivalIso.slice(11, 16),
        targetWorkspace: "procurement",
        targetSubTab: "incoming-supplies",
      });
    }
  }

  // 7. Procurement recommendations
  for (const pol of state.policies) {
    const fac = state.facilities.find((f) => f.id === pol.facilityId);
    const med = state.medicines.find((m) => m.id === pol.medicineId);
    if (!fac || !med) continue;
    const hist = state.consumptionHistories.find(
      (h) => h.facilityId === fac.id && h.medicineId === med.id
    );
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
      pushUnique({
        id: `notif-proc-${fac.id}-${med.id}`,
        category: "procurement_recommendation",
        severity: "info",
        facilityId: fac.id,
        facilityName: fac.name,
        medicineId: med.id,
        medicineName: med.name,
        title: `Stock Reorder Recommended: ${med.name}`,
        detail: `Recommend ordering ${rec.recommendedOrderUnits} ${med.unit}s (${rec.breakdown.leadTimeDays}-day supplier lead time).`,
        recommendedAction: "Review Procurement",
        timestampLabel: "Reorder",
        targetWorkspace: "procurement",
        targetSubTab: "recommendations",
      });
    }
  }

  const order: Record<NotificationSeverity, number> = {
    critical: 0,
    warning: 1,
    info: 2,
  };
  return [...byId.values()].sort(
    (a, b) => order[a.severity] - order[b.severity]
  );
}
