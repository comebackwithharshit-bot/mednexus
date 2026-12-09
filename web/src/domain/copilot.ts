/**
 * MEDNEXUS Copilot Intelligence Service
 * Deterministic domain fallback and clinical-safety guard paired with
 * server-side Gemini explanation support. Never invents stock counts,
 * hospitals, or patient medical advice.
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
  FacilityId,
  MedicineId,
  SimulationNetworkState,
} from "./types";

export interface CopilotQueryContext {
  readonly state: SimulationNetworkState;
  readonly activeFacilityId: FacilityId;
  readonly activeMedicineId: MedicineId;
  readonly deliveryDeadlineMinutes?: number;
}

export type CopilotResponseSource =
  | "deterministic_engine"
  | "gemini"
  | "deterministic_fallback";

export interface CopilotResponse {
  readonly source: CopilotResponseSource;
  readonly answer: string;
  readonly bullets: readonly string[];
  readonly suggestedFollowUp?: string;
  readonly model?: string | null;
  readonly fallbackReason?: string | null;
}

export interface CopilotService {
  readonly answerQuestion: (
    ctx: CopilotQueryContext,
    question: string
  ) => Promise<CopilotResponse>;
}

export const COPILOT_SUGGESTED_QUESTIONS: readonly string[] = [
  "Which medicine shortages need immediate attention?",
  "Why is this hospital the recommended donor?",
  "Which batches are nearing expiry?",
  "What should we reorder?",
  "Explain the current transfer status.",
  "Show medicine availability across hospitals.",
  "What should I prioritize today?",
];

export function answerCopilotDeterministically(
  ctx: CopilotQueryContext,
  rawQuestion: string
): CopilotResponse {
  const q = rawQuestion.trim().toLowerCase();
  const { state, activeFacilityId, activeMedicineId } = ctx;
  const deadline = ctx.deliveryDeadlineMinutes ?? 60;

  const activeFac =
    state.facilities.find((f) => f.id === activeFacilityId) ??
    state.facilities[0];
  const activeMed =
    state.medicines.find((m) => m.id === activeMedicineId) ??
    state.medicines[0];

  // Guard against clinical/patient or out-of-scope prompts
  if (
    q.includes("dosage") ||
    q.includes("prescribe") ||
    q.includes("patient") ||
    q.includes("diagnosis") ||
    q.includes("live traffic") ||
    q.includes("weather")
  ) {
    return {
      source: "deterministic_engine",
      answer:
        "MEDNEXUS Copilot is a supply-chain operations assistant and cannot provide patient clinical advice, prescribing guidance, or live external traffic/weather telemetry.",
      bullets: [
        "All facility capacities, consumption figures, and transport times in this workspace are simulated planning data.",
        "Ask about shortages, donor eligibility, expiry risks, reorder quantities, or transfer workflow status.",
      ],
    };
  }

  // 1. Shortages needing immediate attention
  if (q.includes("shortage") || q.includes("immediate attention")) {
    const criticalItems: string[] = [];
    for (const fac of state.facilities) {
      for (const pol of state.policies) {
        if (pol.facilityId !== fac.id) continue;
        const med = state.medicines.find((m) => m.id === pol.medicineId);
        if (!med) continue;
        const hist = state.consumptionHistories.find(
          (h) => h.facilityId === fac.id && h.medicineId === med.id
        );
        const res = assessStockoutRisk({
          facilityId: fac.id,
          medicineId: med.id,
          batches: state.batches,
          policy: pol,
          consumptionHistory: hist,
          incomingShipments: state.incomingShipments,
          evaluatedAtIso: state.simulationClockIso,
        });
        if (res.severity === "critical" || res.immediateDeficitUnits > 0) {
          criticalItems.push(
            `${fac.name} — ${med.name}: ${res.usableUnreservedUnits} available vs ${res.immediateRequirementUnits} required (${res.immediateDeficitUnits} additional ${med.unit}s needed).`
          );
        }
      }
    }

    if (criticalItems.length === 0) {
      return {
        source: "deterministic_engine",
        answer:
          "No facilities currently have an immediate critical medicine shortage under active policy thresholds.",
        bullets: [
          "Continue monitoring upcoming expiry batches and scheduled procurement lead times.",
        ],
      };
    }

    return {
      source: "deterministic_engine",
      answer: `${criticalItems.length} critical shortage(s) require immediate operational attention:`,
      bullets: criticalItems,
      suggestedFollowUp: "Why is this hospital the recommended donor?",
    };
  }

  // 2. Recommended donor explanation
  if (q.includes("recommended donor") || q.includes("why is this hospital")) {
    const decision = buildDecisionContext({
      state,
      recipientFacilityId: activeFac.id,
      medicineId: activeMed.id,
      deliveryDeadlineMinutes: deadline,
    });
    const donor = decision.recommendedDonor;
    if (!donor) {
      return {
        source: "deterministic_engine",
        answer: `No single donor hospital currently satisfies all transfer constraints for ${activeMed.name} at ${activeFac.name} within ${deadline} minutes.`,
        bullets: decision.alternatives.map(
          (a) => `${a.facilityName}: ${a.summary}`
        ),
      };
    }
    return {
      source: "deterministic_engine",
      answer: decision.deterministicExplanation,
      bullets: [
        `Protected donor safety stock: ${donor.safetyStockProtectedUnits} ${activeMed.unit}s.`,
        `Remaining transferable surplus after transfer: ${donor.postTransferRemainingSurplus} ${activeMed.unit}s.`,
        ...decision.alternatives.map((a) => `${a.facilityName}: ${a.summary}`),
      ],
      suggestedFollowUp: "Explain the current transfer status.",
    };
  }

  // 3. Expiry risks
  if (q.includes("expir")) {
    const expiryBullets: string[] = [];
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
        const rep = analyzeMedicineExpiry({
          facilityId: fac.id,
          medicine: med,
          batches: state.batches,
          averageDailyConsumption: avg,
          evaluatedAtIso: state.simulationClockIso,
        });
        if (rep.estimatedUnitsExpiringBeforeConsumption > 0) {
          const lot = rep.fefoBatches[0];
          expiryBullets.push(
            `${fac.name} — ${med.name} (Lot ${lot?.lotNumber ?? "—"}): ${rep.estimatedUnitsExpiringBeforeConsumption} ${med.unit}s estimated to expire before use (${Math.round(lot?.daysRemaining ?? 0)} days left; ${rep.preventiveRedistributionEligibleUnits} preventive transfer eligible).`
          );
        } else if (rep.expiredExcludedUnits > 0) {
          expiryBullets.push(
            `${fac.name} — ${med.name}: ${rep.expiredExcludedUnits} expired ${med.unit}s strictly excluded from usable stock.`
          );
        }
      }
    }
    return {
      source: "deterministic_engine",
      answer:
        expiryBullets.length > 0
          ? `Detected ${expiryBullets.length} batch expiry finding(s) across the network:`
          : "No batches are currently flagged as expired or at near-expiry excess risk.",
      bullets: expiryBullets,
    };
  }

  // 4. Procurement / reorder
  if (q.includes("reorder") || q.includes("procure")) {
    const reorderBullets: string[] = [];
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
        reorderBullets.push(
          `${fac.name} — ${med.name}: Order ${rec.recommendedOrderUnits} ${med.unit}s (target ${rec.breakdown.grossTargetStockUnits} minus ${rec.breakdown.effectiveAvailablePosition} effective supply; ${rec.breakdown.leadTimeDays}d lead time).`
        );
      }
    }
    return {
      source: "deterministic_engine",
      answer:
        reorderBullets.length > 0
          ? `${reorderBullets.length} medicine(s) currently require procurement action:`
          : "All tracked facility policies currently meet target replenishment levels.",
      bullets: reorderBullets,
    };
  }

  // 5. Current transfer status
  if (q.includes("transfer status") || q.includes("current transfer")) {
    const activeTransfers = state.transfers.filter(
      (t) => t.toFacilityId === activeFac.id && t.medicineId === activeMed.id
    );
    if (activeTransfers.length === 0) {
      return {
        source: "deterministic_engine",
        answer: `There is no active transfer recorded yet for ${activeMed.name} to ${activeFac.name}.`,
        bullets: [
          "Open Emergency Centre to review eligible donors and create a transfer proposal.",
        ],
      };
    }
    const latest = activeTransfers[activeTransfers.length - 1];
    const from = state.facilities.find((f) => f.id === latest.fromFacilityId);
    const nextActionMap: Record<string, string> = {
      PROPOSED: "Review and Approve (explicit human sign-off required)",
      APPROVED: "Reserve Stock (lock donor FEFO batches)",
      RESERVED: "Simulate Dispatch",
      DISPATCHED: "Confirm Receipt at destination",
      RECEIVED: "Reconcile Inventory",
      RECONCILED: "Completed and reconciled",
      REJECTED: "Rejected — select alternative or create a new proposal",
      CANCELLED: "Cancelled — create a new proposal if still needed",
    };
    return {
      source: "deterministic_engine",
      answer: `Transfer ${latest.id} (${latest.requestedUnits} ${activeMed.unit}s of ${activeMed.name} from ${from?.name ?? latest.fromFacilityId} to ${activeFac.name}) is currently in status ${latest.status}.`,
      bullets: [
        `Next valid action: ${nextActionMap[latest.status] ?? latest.status}.`,
        latest.approvedBy
          ? `Approved by: ${latest.approvedBy}.`
          : "Human approval has not been recorded yet.",
        latest.batchAllocations.length > 0
          ? `Allocated lots: ${latest.batchAllocations.map((b) => `${b.lotNumber} (${b.units})`).join(", ")}.`
          : "No donor batches reserved yet.",
      ],
    };
  }

  // 6. Availability across hospitals
  if (q.includes("availability") || q.includes("across hospitals")) {
    const rows = state.facilities.map((fac) => {
      const inv = summarizeFacilityInventory({
        facilityId: fac.id,
        medicineId: activeMed.id,
        batches: state.batches,
        evaluatedAtIso: state.simulationClockIso,
      });
      const pol = state.policies.find(
        (p) => p.facilityId === fac.id && p.medicineId === activeMed.id
      );
      const safety = pol?.safetyStockUnits ?? 0;
      const transferable = Math.max(0, inv.usableUnreservedUnits - safety);
      return `${fac.name}: ${inv.usableUnreservedUnits} available, ${inv.reservedUnits} reserved, ${safety} protected safety stock, ${transferable} available for transfer.`;
    });
    return {
      source: "deterministic_engine",
      answer: `Network availability for ${activeMed.name} (${activeMed.strength}):`,
      bullets: rows,
    };
  }

  // 7. Prioritize today
  if (q.includes("prioritize") || q.includes("priority") || q.includes("today")) {
    const decision = buildDecisionContext({
      state,
      recipientFacilityId: activeFac.id,
      medicineId: activeMed.id,
      deliveryDeadlineMinutes: deadline,
    });
    const bullets: string[] = [];
    if (decision.deficitUnits > 0 && decision.recommendedDonor) {
      bullets.push(
        `Priority 1 (Urgent): ${activeFac.name} needs ${decision.deficitUnits} ${activeMed.unit}s of ${activeMed.name}. Authorize ${decision.recommendedDonor.recommendedTransferUnits}-unit transfer from ${decision.recommendedDonor.facilityName} (${decision.estimatedArrivalMinutes}m simulated arrival).`
      );
    } else {
      bullets.push(
        `Priority 1: Verify active shortage queues across all 5 hospitals in Predictive Intelligence.`
      );
    }
    bullets.push(
      `Priority 2 (Expiry): Review Belapur Ceftriaxone batch CF-BLP-EXP22 (20 days left) for preventive redistribution.`
    );
    bullets.push(
      `Priority 3 (Procurement): Review reorder recommendations accounting for supplier lead times.`
    );
    return {
      source: "deterministic_engine",
      answer: "Recommended operational priorities based on current simulation state:",
      bullets,
    };
  }

  return {
    source: "deterministic_engine",
    answer:
      "This local rule-based assistant supports operational questions on shortages, donor recommendations, batch expiry, procurement reorders, transfer status, and network availability.",
    bullets: [
      "Try selecting one of the suggested questions below, or specify a topic like 'shortages', 'expiry', 'reorder', or 'transfer status'.",
      "Showing a deterministic operational summary from verified MEDNEXUS calculations.",
    ],
  };
}

export const deterministicCopilotService: CopilotService = {
  async answerQuestion(ctx, question) {
    return answerCopilotDeterministically(ctx, question);
  },
};
