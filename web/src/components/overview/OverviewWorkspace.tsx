"use client";

import type {
  AuditEvent,
  DecisionContext,
  FacilityId,
  HospitalFacility,
  MedicineDefinition,
  MedicineExpiryReport,
  MedicineId,
  ProcurementRecommendation,
  RedistributionEvaluationResult,
  StockoutRiskAssessment,
  TransferProposal,
} from "@/domain/types";
import type { NavModuleId } from "../types";
import { NetworkMapCanvas } from "../command-centre/NetworkMapCanvas";

interface OverviewWorkspaceProps {
  readonly facilities: readonly HospitalFacility[];
  readonly medicines: readonly MedicineDefinition[];
  readonly activeFacility: HospitalFacility;
  readonly activeMedicine: MedicineDefinition;
  readonly onSelectMedicine: (medicineId: MedicineId) => void;
  readonly stockout: StockoutRiskAssessment;
  readonly redistribution: RedistributionEvaluationResult;
  readonly decisionContext: DecisionContext;
  readonly selectedMapFacilityId: FacilityId | null;
  readonly onSelectMapFacility: (facilityId: FacilityId) => void;
  readonly activeTransfer: TransferProposal | null;
  readonly facilityUsableMap: Readonly<Record<FacilityId, number>>;
  readonly criticalStockoutCount: number;
  readonly expiryRiskCount: number;
  readonly pendingTransferCount: number;
  readonly expiryAlerts: readonly {
    readonly facilityId: FacilityId;
    readonly facilityName: string;
    readonly medicineId: MedicineId;
    readonly medicineName: string;
    readonly report: MedicineExpiryReport;
  }[];
  readonly procurementAlerts: readonly {
    readonly facilityName: string;
    readonly medicineName: string;
    readonly unit: string;
    readonly recommendation: ProcurementRecommendation;
  }[];
  readonly auditEvents: readonly AuditEvent[];
  readonly onOpenEmergencyCentre: () => void;
  readonly onOpenPassport: (facilityId: FacilityId, medicineId: MedicineId) => void;
  readonly onNavigateModule: (module: NavModuleId) => void;
}

export function OverviewWorkspace({
  facilities,
  medicines,
  activeFacility,
  activeMedicine,
  onSelectMedicine,
  stockout,
  redistribution,
  decisionContext,
  selectedMapFacilityId,
  onSelectMapFacility,
  activeTransfer,
  facilityUsableMap,
  criticalStockoutCount,
  expiryRiskCount,
  pendingTransferCount,
  expiryAlerts,
  procurementAlerts,
  auditEvents,
  onOpenEmergencyCentre,
  onOpenPassport,
  onNavigateModule,
}: OverviewWorkspaceProps) {
  const recDonor = decisionContext.recommendedDonor;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1480px] w-full mx-auto space-y-6">
      {/* A. Page Heading */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[26px] lg:text-[28px] font-semibold tracking-[-0.02em] text-[var(--mnx-text-primary)] leading-tight">
            Network Overview
          </h1>
          <p className="text-[14px] text-[var(--mnx-text-secondary)] mt-1">
            Regional medicine availability, active shortages, and pending transfers across {facilities.length} simulated Navi Mumbai hospitals.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigateModule("predictive-intelligence")}
            className="h-10 px-3.5 rounded-md bg-[var(--mnx-surface)] hover:bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[13.5px] font-medium text-[var(--mnx-text-primary)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
          >
            View Forecasts
          </button>
          <button
            type="button"
            onClick={onOpenEmergencyCentre}
            className="h-10 px-4 rounded-md bg-[var(--mnx-primary)] hover:bg-[var(--mnx-primary-hover)] text-[var(--mnx-on-primary)] text-[13.5px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
          >
            Open Emergency Centre
          </button>
        </div>
      </div>

      {/* B. Compact Operational Summary Strip */}
      <section
        aria-label="Network operational summary"
        className="bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-lg grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[var(--mnx-border)]"
      >
        <div className="p-4">
          <div className="text-[12.5px] font-medium text-[var(--mnx-text-secondary)]">
            Connected hospitals
          </div>
          <div className="text-[26px] font-semibold tabular-nums tracking-[-0.02em] text-[var(--mnx-text-primary)] mt-1">
            {facilities.length}
          </div>
          <div className="text-[12px] text-[var(--mnx-text-muted)] mt-0.5">
            Simulated regional network
          </div>
        </div>

        <div className="p-4">
          <div className="text-[12.5px] font-medium text-[var(--mnx-text-secondary)]">
            Critical stockout risks
          </div>
          <div
            className={`text-[26px] font-semibold tabular-nums tracking-[-0.02em] mt-1 ${
              criticalStockoutCount > 0
                ? "text-[var(--mnx-critical)]"
                : "text-[var(--mnx-positive)]"
            }`}
          >
            {criticalStockoutCount}
          </div>
          <div className="text-[12px] text-[var(--mnx-text-muted)] mt-0.5">
            {criticalStockoutCount > 0
              ? "Immediate replenishment needed"
              : "All facilities above threshold"}
          </div>
        </div>

        <div className="p-4">
          <div className="text-[12.5px] font-medium text-[var(--mnx-text-secondary)]">
            Expiry risks
          </div>
          <div
            className={`text-[26px] font-semibold tabular-nums tracking-[-0.02em] mt-1 ${
              expiryRiskCount > 0
                ? "text-[var(--mnx-warning)]"
                : "text-[var(--mnx-positive)]"
            }`}
          >
            {expiryRiskCount}
          </div>
          <div className="text-[12px] text-[var(--mnx-text-muted)] mt-0.5">
            Batches flagged for review
          </div>
        </div>

        <div className="p-4">
          <div className="text-[12.5px] font-medium text-[var(--mnx-text-secondary)]">
            Pending transfers
          </div>
          <div className="text-[26px] font-semibold tabular-nums tracking-[-0.02em] text-[var(--mnx-text-primary)] mt-1">
            {pendingTransferCount}
          </div>
          <div className="text-[12px] text-[var(--mnx-text-muted)] mt-0.5">
            Awaiting sign-off or receipt
          </div>
        </div>
      </section>

      {/* C & D. Priority Incident Queue + Appropriately Sized Network Map */}
      <div className="grid grid-cols-1 xl:grid-cols-[410px_minmax(0,1fr)] gap-6 items-start">
        {/* C. Priority Incident Queue */}
        <section
          aria-label="Priority incident queue"
          className="bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-lg overflow-hidden"
        >
          <div className="px-4 py-3.5 border-b border-[var(--mnx-border)] flex items-center justify-between gap-2">
            <h2 className="text-[17px] font-semibold tracking-[-0.015em] text-[var(--mnx-text-primary)]">
              Priority Incident Queue
            </h2>
            <span className="text-[12px] font-medium text-[var(--mnx-text-muted)] tabular-nums">
              03:00 AM Sim.
            </span>
          </div>

          <div className="p-4 space-y-4">
            {stockout.immediateDeficitUnits > 0 ? (
              <div className="p-4 rounded-lg bg-[var(--mnx-critical-soft)] border border-[var(--mnx-critical-border)] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-semibold text-[var(--mnx-critical-text)]">
                    Urgent Shortage · {decisionContext.deliveryDeadlineMinutes}-Minute Window
                  </span>
                  {activeTransfer && (
                    <span className="px-2 py-0.5 rounded bg-[var(--mnx-surface)] border border-[var(--mnx-border)] text-[11.5px] font-medium text-[var(--mnx-text-primary)]">
                      {activeTransfer.status}
                    </span>
                  )}
                </div>

                <div>
                  <div className="text-[16px] font-semibold text-[var(--mnx-text-primary)]">
                    {activeMedicine.name}
                  </div>
                  <div className="text-[13.5px] text-[var(--mnx-text-secondary)]">
                    {activeFacility.name} · {activeMedicine.strength}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--mnx-critical-border)]">
                  <div>
                    <div className="text-[11.5px] text-[var(--mnx-text-secondary)]">
                      Available
                    </div>
                    <div className="text-[20px] font-semibold tabular-nums text-[var(--mnx-text-primary)]">
                      {stockout.usableUnreservedUnits}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11.5px] text-[var(--mnx-text-secondary)]">
                      Required
                    </div>
                    <div className="text-[20px] font-semibold tabular-nums text-[var(--mnx-text-primary)]">
                      {stockout.immediateRequirementUnits}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11.5px] text-[var(--mnx-text-secondary)]">
                      Needed
                    </div>
                    <div className="text-[20px] font-semibold tabular-nums text-[var(--mnx-critical-text)]">
                      {stockout.immediateDeficitUnits}
                    </div>
                  </div>
                </div>

                {recDonor && (
                  <div className="p-3 rounded-md bg-[var(--mnx-surface)] border border-[var(--mnx-border)] space-y-1">
                    <div className="text-[12px] font-medium text-[var(--mnx-text-secondary)]">
                      Recommended next action
                    </div>
                    <div className="text-[13.5px] font-medium text-[var(--mnx-text-primary)]">
                      Transfer {recDonor.recommendedTransferUnits}{" "}
                      {activeMedicine.unit}s from {recDonor.facilityName}
                    </div>
                    <div className="text-[12px] text-[var(--mnx-text-secondary)]">
                      {recDonor.totalSimulatedArrivalMinutes} min estimated arrival (simulated) · Leaves{" "}
                      {recDonor.safetyStockProtectedUnits} protected safety stock
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={onOpenEmergencyCentre}
                    className="flex-1 min-h-[44px] px-3.5 rounded-md bg-[var(--mnx-primary)] hover:bg-[var(--mnx-primary-hover)] text-[var(--mnx-on-primary)] text-[13.5px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
                  >
                    Review &amp; Approve Transfer
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenPassport(activeFacility.id, activeMedicine.id)
                    }
                    className="min-h-[44px] px-3 rounded-md bg-[var(--mnx-surface)] hover:bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[13px] font-medium text-[var(--mnx-text-primary)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
                  >
                    Medicine Passport
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-lg bg-[var(--mnx-positive-soft)] border border-[var(--mnx-positive-border)] space-y-2">
                <div className="text-[14px] font-semibold text-[var(--mnx-positive-text)]">
                  No critical deficit for {activeMedicine.name} at {activeFacility.name}
                </div>
                <p className="text-[13px] text-[var(--mnx-text-secondary)]">
                  Available stock ({stockout.usableUnreservedUnits} {activeMedicine.unit}s) satisfies immediate requirement.
                </p>
                <button
                  type="button"
                  onClick={onOpenEmergencyCentre}
                  className="text-[13px] font-medium text-[var(--mnx-primary)] hover:underline"
                >
                  Open Emergency Centre for another request
                </button>
              </div>
            )}

            {/* Secondary Watchlist Preview */}
            <div className="pt-2 border-t border-[var(--mnx-border)] space-y-2">
              <div className="text-[12.5px] font-semibold text-[var(--mnx-text-secondary)]">
                Other Items Requiring Review
              </div>
              {expiryAlerts.slice(0, 2).map((alert) => (
                <div
                  key={`${alert.facilityId}-${alert.medicineId}`}
                  className="p-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium text-[var(--mnx-text-primary)] truncate">
                      {alert.medicineName} · {alert.facilityName}
                    </div>
                    <div className="text-[12px] text-[var(--mnx-text-secondary)]">
                      {alert.report.estimatedUnitsExpiringBeforeConsumption > 0
                        ? `${alert.report.estimatedUnitsExpiringBeforeConsumption} units at risk of expiring unused`
                        : `${alert.report.expiredExcludedUnits} expired units excluded from stock`}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenPassport(alert.facilityId, alert.medicineId)
                    }
                    className="text-[12.5px] font-medium text-[var(--mnx-primary)] hover:underline shrink-0"
                  >
                    Review
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* D. Network Map */}
        <NetworkMapCanvas
          facilities={facilities}
          medicines={medicines}
          activeMedicine={activeMedicine}
          onSelectMedicine={onSelectMedicine}
          recipientFacilityId={activeFacility.id}
          recipientAssessment={stockout}
          redistribution={redistribution}
          selectedFacilityId={selectedMapFacilityId}
          onSelectFacility={onSelectMapFacility}
          activeTransfer={activeTransfer}
          facilityUsableMap={facilityUsableMap}
          onOpenFacilityDetails={(facId) =>
            onOpenPassport(facId, activeMedicine.id)
          }
          heightClass="h-[235px] sm:h-[340px] lg:h-[440px]"
        />
      </div>

      {/* E. Recent Operational Activity & Upcoming Risks */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section
          aria-label="Recent operational activity"
          className="bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-lg overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-[var(--mnx-border)] flex items-center justify-between">
            <h2 className="text-[16px] font-semibold text-[var(--mnx-text-primary)]">
              Recent Operational Activity
            </h2>
            <button
              type="button"
              onClick={() => onNavigateModule("transfers")}
              className="text-[13px] font-medium text-[var(--mnx-primary)] hover:underline"
            >
              All transfers
            </button>
          </div>
          <ul className="divide-y divide-[var(--mnx-border)]">
            {[...auditEvents]
              .reverse()
              .slice(0, 4)
              .map((ev) => (
                <li
                  key={ev.id}
                  className="px-4 py-3 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-medium text-[var(--mnx-text-primary)]">
                      {ev.note}
                    </div>
                    <div className="text-[12px] text-[var(--mnx-text-muted)] mt-0.5">
                      {ev.actor} · Status: {ev.toStatus}
                    </div>
                  </div>
                  <span className="font-mono text-[11.5px] tabular-nums text-[var(--mnx-text-muted)] shrink-0">
                    {ev.timestampIso.slice(11, 16)}
                  </span>
                </li>
              ))}
          </ul>
        </section>

        <section
          aria-label="Upcoming stock and procurement risks"
          className="bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-lg overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-[var(--mnx-border)] flex items-center justify-between">
            <h2 className="text-[16px] font-semibold text-[var(--mnx-text-primary)]">
              Stock Reorder &amp; Upcoming Risks
            </h2>
            <button
              type="button"
              onClick={() => onNavigateModule("procurement")}
              className="text-[13px] font-medium text-[var(--mnx-primary)] hover:underline"
            >
              View procurement
            </button>
          </div>
          <ul className="divide-y divide-[var(--mnx-border)]">
            {procurementAlerts.slice(0, 4).map((item) => (
              <li
                key={`${item.facilityName}-${item.medicineName}`}
                className="px-4 py-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-[13.5px] font-medium text-[var(--mnx-text-primary)] truncate">
                    {item.medicineName} · {item.facilityName}
                  </div>
                  <div className="text-[12.5px] text-[var(--mnx-text-secondary)]">
                    Lead time: {item.recommendation.breakdown.leadTimeDays} days ·
                    Confirmed incoming:{" "}
                    {item.recommendation.breakdown.confirmedIncomingUnits}{" "}
                    {item.unit}s
                  </div>
                </div>
                <span className="text-[13px] font-semibold tabular-nums text-[var(--mnx-warning-text)] shrink-0">
                  Order {item.recommendation.recommendedOrderUnits} {item.unit}s
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
