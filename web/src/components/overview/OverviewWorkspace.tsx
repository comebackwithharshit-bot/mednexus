"use client";

import { useState } from "react";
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
import type { NavModuleId, ThemeAppearance } from "../types";
import { NetworkMapCanvas } from "../command-centre/NetworkMapCanvas";
import { ChevronRightSmallIcon } from "../icons/MedicalIcons";
import { IncidentDecisionSummary } from "./IncidentDecisionSummary";
import { OperationsQuickPath } from "./OperationsQuickPath";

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
  readonly theme: ThemeAppearance;
  readonly onOpenEmergencyCentre: (donorId?: FacilityId) => void;
  readonly onOpenPassport: (facilityId: FacilityId, medicineId: MedicineId) => void;
  readonly onNavigateModule: (module: NavModuleId, subTab?: string) => void;
  readonly onViewFacility: (facilityId: FacilityId) => void;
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
  theme,
  onOpenEmergencyCentre,
  onOpenPassport,
  onNavigateModule,
  onViewFacility,
}: OverviewWorkspaceProps) {
  const [introDismissed, setIntroDismissed] = useState(false);

  return (
    <div className="p-4 sm:p-6 max-w-[1480px] w-full mx-auto space-y-4">
      {/* A. Page Heading + Value Proposition */}
      <div className="mnx-command-hero flex flex-wrap items-center justify-between gap-5 rounded-[14px] p-5 sm:p-6 min-h-[146px]">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="text-[11px] font-semibold tracking-[0.07em] uppercase text-[var(--mnx-command-muted)]">
              Navi Mumbai / Regional medicine network · Simulation
            </span>
          </div>
          <h1 className="text-[32px] lg:text-[38px] font-bold tracking-[-0.035em] text-white leading-[1.12] text-balance">
            Network intelligence.
          </h1>
          <p className="text-[15px] text-[var(--mnx-command-text)] mt-2">
            Predict shortages. Coordinate resources. Protect medicine availability.
          </p>
        </div>

        <div className="flex flex-col gap-2.5 w-full sm:w-auto sm:min-w-[230px]">
          <button
            type="button"
            onClick={() => onOpenEmergencyCentre()}
            className="mnx-command-primary min-h-[42px] px-4 rounded-[7px] text-[13.5px] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            Open Emergency Centre
          </button>
          <button
            type="button"
            onClick={() => onNavigateModule("medicine-inventory", "all-medicines")}
            className="mnx-command-secondary min-h-[42px] px-4 rounded-[7px] text-[13.5px] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-command-mint)]"
          >
            Manage Inventory
          </button>
        </div>
      </div>

      {/* Compact Dismissible Orientation Notice */}
      {!introDismissed && (
        <div className="px-3.5 py-2 rounded-md bg-[var(--mnx-surface)] border border-[var(--mnx-border)] border-l-[3px] border-l-[var(--mnx-accent)] flex flex-wrap items-center justify-between gap-2.5">
          <p className="text-[13px] text-[var(--mnx-text-secondary)] max-w-[82ch]">
            <strong className="font-semibold text-[var(--mnx-text-primary)]">Quick orientation:</strong>{" "}
            Monitors batch expiry and daily demand across five Navi Mumbai hospitals, protects safety stock, and guides human-authorized transfers.
          </p>
          <button
            type="button"
            onClick={() => setIntroDismissed(true)}
            className="px-2 py-0.5 rounded text-[12px] font-medium text-[var(--mnx-accent)] hover:bg-[var(--mnx-surface-secondary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)] shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* B. Interactive Operational Summary Strip */}
      <section
        aria-label="Network operational summary"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3"
      >
        <button
          type="button"
          onClick={() => onNavigateModule("hospital-network", "facilities")}
          className="mnx-interactive-metric group min-w-0 min-h-[112px] p-3.5 sm:p-4 text-left bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-[10px] hover:border-[var(--mnx-primary-border)] hover:bg-[var(--mnx-surface-secondary)] shadow-[var(--mnx-shadow-sm)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--mnx-focus)]"
        >
          <div className="text-[12.5px] font-medium text-[var(--mnx-text-secondary)]">
            Connected hospitals
          </div>
          <div className="text-[32px] font-bold tabular-nums tracking-[-0.03em] text-[var(--mnx-text-primary)] mt-1 leading-none">
            {facilities.length}
          </div>
          <div className="text-[12px] text-[var(--mnx-accent)] font-medium mt-2 inline-flex items-center gap-1">
            <span>Open Hospital Directory</span>
            <ChevronRightSmallIcon className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateModule("predictive-intelligence", "forecasts")}
          className="mnx-interactive-metric group min-w-0 min-h-[112px] p-3.5 sm:p-4 text-left bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-[10px] hover:border-[var(--mnx-primary-border)] hover:bg-[var(--mnx-surface-secondary)] shadow-[var(--mnx-shadow-sm)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--mnx-focus)]"
        >
          <div className="text-[12.5px] font-medium text-[var(--mnx-text-secondary)]">
            Critical stockout risks
          </div>
          <div
            className={`text-[32px] font-bold tabular-nums tracking-[-0.03em] mt-1 leading-none ${
              criticalStockoutCount > 0
                ? "text-[var(--mnx-critical-text)]"
                : "text-[var(--mnx-positive-text)]"
            }`}
          >
            {criticalStockoutCount}
          </div>
          <div className="text-[12px] text-[var(--mnx-accent)] font-medium mt-2 inline-flex items-center gap-1">
            <span>View stockout forecasts</span>
            <ChevronRightSmallIcon className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateModule("medicine-inventory", "expiring-soon")}
          className="mnx-interactive-metric group min-w-0 min-h-[112px] p-3.5 sm:p-4 text-left bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-[10px] hover:border-[var(--mnx-primary-border)] hover:bg-[var(--mnx-surface-secondary)] shadow-[var(--mnx-shadow-sm)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--mnx-focus)]"
        >
          <div className="text-[12.5px] font-medium text-[var(--mnx-text-secondary)]">
            Expiry risks
          </div>
          <div
            className={`text-[32px] font-bold tabular-nums tracking-[-0.03em] mt-1 leading-none ${
              expiryRiskCount > 0
                ? "text-[var(--mnx-warning-text)]"
                : "text-[var(--mnx-positive-text)]"
            }`}
          >
            {expiryRiskCount}
          </div>
          <div className="text-[12px] text-[var(--mnx-accent)] font-medium mt-2 inline-flex items-center gap-1">
            <span>Inspect batch expiry</span>
            <ChevronRightSmallIcon className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateModule("transfers", "requests")}
          className="mnx-interactive-metric group min-w-0 min-h-[112px] p-3.5 sm:p-4 text-left bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-[10px] hover:border-[var(--mnx-primary-border)] hover:bg-[var(--mnx-surface-secondary)] shadow-[var(--mnx-shadow-sm)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--mnx-focus)]"
        >
          <div className="text-[12.5px] font-medium text-[var(--mnx-text-secondary)]">
            Pending transfers
          </div>
          <div className="text-[32px] font-bold tabular-nums tracking-[-0.03em] text-[var(--mnx-text-primary)] mt-1 leading-none">
            {pendingTransferCount}
          </div>
          <div className="text-[12px] text-[var(--mnx-accent)] font-medium mt-2 inline-flex items-center gap-1">
            <span>Review active transfers</span>
            <ChevronRightSmallIcon className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
          </div>
        </button>
      </section>

      <OperationsQuickPath
        onForecast={() => onNavigateModule("predictive-intelligence", "forecasts")}
        onMatch={() => onOpenEmergencyCentre(decisionContext.recommendedDonor?.facilityId)}
        onTransfers={() => onNavigateModule("transfers", "requests")}
        onProcurement={() => onNavigateModule("procurement", "recommendations")}
      />

      {/* C & D. Priority Incident Queue + Geographic Map */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(350px,0.62fr)_minmax(0,1fr)] gap-4 items-start">
        <section
          aria-label="Priority incident queue"
          className="bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-xl overflow-hidden shadow-[var(--mnx-shadow-sm)]"
        >
          <div className="px-4 py-3.5 border-b border-[var(--mnx-border)] flex items-center justify-between gap-2">
            <h2 className="font-display text-[19px] font-semibold tracking-[-0.015em] text-[var(--mnx-text-primary)]">
              Priority Incident Queue
            </h2>
            <span className="text-[12px] font-medium text-[var(--mnx-text-muted)] tabular-nums">
              03:00 AM Scenario
            </span>
          </div>

          <div className="p-4 space-y-4">
            {stockout.immediateDeficitUnits > 0 ? (
              <div className="p-4 rounded-md bg-[var(--mnx-surface)] border border-[var(--mnx-critical-border)] border-l-[3px] border-l-[var(--mnx-critical)] space-y-3.5 shadow-[var(--mnx-shadow-sm)]">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--mnx-critical-text)]">
                    <span
                      className="w-2 h-2 rounded-full bg-[var(--mnx-critical)] shrink-0"
                      aria-hidden="true"
                    />
                    Urgent Shortage · {decisionContext.deliveryDeadlineMinutes}-Minute Window
                  </span>
                  {activeTransfer && (
                    <span className="px-2 py-0.5 rounded bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[11px] font-mono font-medium text-[var(--mnx-text-primary)]">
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

                <div className="grid grid-cols-3 gap-2 p-3 rounded-lg bg-[var(--mnx-canvas)]">
                  <div>
                    <div className="text-[12px] text-[var(--mnx-text-secondary)]">
                      Available
                    </div>
                    <div className="text-[26px] font-bold tabular-nums text-[var(--mnx-text-primary)] leading-tight">
                      {stockout.usableUnreservedUnits}
                    </div>
                  </div>
                  <div>
                    <div className="text-[12px] text-[var(--mnx-text-secondary)]">
                      Required
                    </div>
                    <div className="text-[26px] font-bold tabular-nums text-[var(--mnx-text-primary)] leading-tight">
                      {stockout.immediateRequirementUnits}
                    </div>
                  </div>
                  <div>
                    <div className="text-[12px] text-[var(--mnx-text-secondary)]">
                      Needed
                    </div>
                    <div className="text-[26px] font-bold tabular-nums text-[var(--mnx-critical-text)] leading-tight">
                      {stockout.immediateDeficitUnits}
                    </div>
                  </div>
                </div>

                <IncidentDecisionSummary context={decisionContext} onInspectDonor={onSelectMapFacility} />

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onOpenEmergencyCentre(activeTransfer?.fromFacilityId ?? decisionContext.recommendedDonor?.facilityId)}
                    className="flex-1 min-h-[44px] px-3.5 rounded-md bg-[var(--mnx-primary)] hover:bg-[var(--mnx-primary-hover)] text-[var(--mnx-on-primary)] text-[13.5px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
                  >
                    {activeTransfer?.status === "PROPOSED"
                      ? "Review & Approve Transfer"
                      : activeTransfer
                        ? "Continue Transfer Workflow"
                        : "Open Emergency Centre"}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenPassport(activeFacility.id, activeMedicine.id)
                    }
                    className="min-h-[44px] px-3 rounded-md bg-[var(--mnx-surface)] hover:bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[13px] font-medium text-[var(--mnx-text-primary)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
                  >
                    View Passport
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
                  onClick={() => onOpenEmergencyCentre()}
                  className="text-[13px] font-medium text-[var(--mnx-accent)] hover:underline"
                >
                  Open Emergency Centre for another request
                </button>
              </div>
            )}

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
                    className="text-[12.5px] font-medium text-[var(--mnx-accent)] hover:underline shrink-0"
                  >
                    Passport
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>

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
          theme={theme}
          onViewInventory={(facId, medId) => onOpenPassport(facId, medId)}
          onViewFacility={onViewFacility}
          onReviewTransfer={(donorId) => onOpenEmergencyCentre(donorId)}
          heightClass="h-[310px] sm:h-[360px] lg:h-[400px]"
        />
      </div>

      {/* E. Recent Operational Activity & Upcoming Risks */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section
          aria-label="Recent operational activity"
          className="bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-xl overflow-hidden shadow-[var(--mnx-shadow-sm)]"
        >
          <div className="px-4 py-3 border-b border-[var(--mnx-border)] flex items-center justify-between">
            <h2 className="font-display text-[17px] font-semibold text-[var(--mnx-text-primary)]">
              Recent Operational Activity
            </h2>
            <button
              type="button"
              onClick={() => onNavigateModule("transfers", "requests")}
              className="text-[13px] font-medium text-[var(--mnx-accent)] hover:underline"
            >
              All transfers
            </button>
          </div>
          <ul className="divide-y divide-[var(--mnx-border)]">
            {auditEvents.length === 0 && (
              <li className="px-4 py-5 text-[13px] text-[var(--mnx-text-secondary)]">No recorded transfer activity yet. Authorized actions will appear here.</li>
            )}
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
          className="bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-xl overflow-hidden shadow-[var(--mnx-shadow-sm)]"
        >
          <div className="px-4 py-3 border-b border-[var(--mnx-border)] flex items-center justify-between">
            <h2 className="font-display text-[17px] font-semibold text-[var(--mnx-text-primary)]">
              Stock Reorder &amp; Upcoming Risks
            </h2>
            <button
              type="button"
              onClick={() => onNavigateModule("procurement", "recommendations")}
              className="text-[13px] font-medium text-[var(--mnx-accent)] hover:underline"
            >
              View procurement
            </button>
          </div>
          <ul className="divide-y divide-[var(--mnx-border)]">
            {procurementAlerts.length === 0 && (
              <li className="px-4 py-5 text-[13px] text-[var(--mnx-text-secondary)]">No reorder actions indicated by the current planning data.</li>
            )}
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
