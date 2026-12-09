"use client";

import { useMemo, useState } from "react";
import type { OperationalCalendarEvent } from "@/domain/calendar";
import { analyzeMedicineExpiry } from "@/domain/expiry";
import { buildMedicinePassportRecord } from "@/domain/passport";
import { calculateProcurementRecommendation } from "@/domain/procurement";
import {
  assessStockoutRisk,
  calculateAverageDailyConsumption,
  summarizeFacilityInventory,
} from "@/domain/stockout";
import type {
  FacilityId,
  MedicineDefinition,
  MedicineId,
  RedistributionEvaluationResult,
  SimulationNetworkState,
  StockoutRiskAssessment,
  TransferProposal,
} from "@/domain/types";
import { getTotalNetworkInventoryForMedicine } from "@/domain/workflow";
import { RiskCalendarView } from "../calendar/RiskCalendarView";
import { NetworkMapCanvas } from "../command-centre/NetworkMapCanvas";
import { MedicinePassportView } from "../passport/MedicinePassportView";
import type { NavModuleId, OperatingMode, ThemeAppearance } from "../types";

interface SecondaryWorkspaceProps {
  readonly module: Exclude<NavModuleId, "overview" | "emergency-centre">;
  readonly initialSubTab?: string | null;
  readonly state: SimulationNetworkState;
  readonly activeFacilityId: FacilityId;
  readonly activeMedicine: MedicineDefinition;
  readonly onSelectMedicine: (medicineId: MedicineId) => void;
  readonly stockout: StockoutRiskAssessment;
  readonly redistribution: RedistributionEvaluationResult;
  readonly selectedMapFacilityId: FacilityId | null;
  readonly onSelectMapFacility: (facilityId: FacilityId) => void;
  readonly activeTransfer: TransferProposal | null;
  readonly facilityUsableMap: Readonly<Record<FacilityId, number>>;
  readonly operatingMode: OperatingMode;
  readonly onChangeOperatingMode: (mode: OperatingMode) => void;
  readonly theme: ThemeAppearance;
  readonly onOpenEmergencyCentre: (
    facilityId: FacilityId,
    medicineId: MedicineId,
    donorId?: FacilityId
  ) => void;
  readonly onOpenPassport: (facilityId: FacilityId, medicineId: MedicineId) => void;
  readonly onOpenAddMedicine: () => void;
  readonly onOpenReceiveStock: (medicineId?: MedicineId) => void;
  readonly onCreatePreventiveProposal: (
    fromFacilityId: FacilityId,
    toFacilityId: FacilityId,
    medicineId: MedicineId,
    units: number
  ) => void;
  readonly onOpenApprovalConfirm: (transferId: string) => void;
  readonly onReserveTransfer: (transferId: string) => void;
  readonly onDispatchTransfer: (transferId: string) => void;
  readonly onConfirmReceipt: (transferId: string) => void;
  readonly onReconcileTransfer: (transferId: string) => void;
  readonly onCancelTransfer: (transferId: string, reason: string) => void;
  readonly onNavigateWorkspace: (
    workspace: NavModuleId,
    facilityId?: string,
    medicineId?: string
  ) => void;
  readonly extraCalendarEvents?: readonly OperationalCalendarEvent[];
  readonly transferBusy?: boolean;
  readonly workflowError?: string | null;
}

const VALID_SUB_TABS: Readonly<Record<SecondaryWorkspaceProps["module"], readonly string[]>> = {
  "hospital-network": ["map", "facilities", "availability"],
  "medicine-inventory": [
    "all-medicines",
    "low-stock",
    "expiring-soon",
    "passports",
    "batch-records",
  ],
  "predictive-intelligence": [
    "forecasts",
    "expiry-intelligence",
    "recommendations",
  ],
  transfers: ["requests", "awaiting-approval", "in-transit", "completed"],
  procurement: ["recommendations", "incoming-supplies"],
  "risk-calendar": ["upcoming-risks"],
};

const SUB_TAB_ALIASES: Readonly<Record<string, string>> = {
  "stock-levels": "all-medicines",
  "batch-expiry": "expiring-soon",
  "expiry-watch": "expiring-soon",
};

function normalizeSubTab(
  module: SecondaryWorkspaceProps["module"],
  rawSubTab: string | null | undefined,
  defaultTab: string
): string {
  if (!rawSubTab) return defaultTab;
  const normalized = SUB_TAB_ALIASES[rawSubTab] ?? rawSubTab;
  const allowed = VALID_SUB_TABS[module];
  return allowed.includes(normalized) ? normalized : defaultTab;
}

function SubTabBar({
  tabs,
  active,
  onChange,
  label,
}: {
  readonly tabs: readonly { readonly id: string; readonly label: string }[];
  readonly active: string;
  readonly onChange: (id: string) => void;
  readonly label: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="flex flex-wrap items-center gap-1 border-b border-[var(--mnx-border)] pb-0"
    >
      {tabs.map((tab) => {
        const isCurrent = tab.id === active;
        return (
          <button
            key={tab.id}
            role="tab"
            type="button"
            aria-selected={isCurrent}
            onClick={() => onChange(tab.id)}
            className={`px-3.5 py-2.5 text-[13.5px] font-medium border-b-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)] ${
              isCurrent
                ? "border-[var(--mnx-accent)] text-[var(--mnx-accent)]"
                : "border-transparent text-[var(--mnx-text-secondary)] hover:text-[var(--mnx-text-primary)]"
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

export function SecondaryWorkspace({
  module,
  initialSubTab,
  state,
  activeFacilityId,
  activeMedicine,
  onSelectMedicine,
  stockout,
  redistribution,
  selectedMapFacilityId,
  onSelectMapFacility,
  activeTransfer,
  facilityUsableMap,
  operatingMode,
  onChangeOperatingMode,
  theme,
  onOpenEmergencyCentre,
  onOpenPassport,
  onOpenAddMedicine,
  onOpenReceiveStock,
  onCreatePreventiveProposal,
  onOpenApprovalConfirm,
  onReserveTransfer,
  onDispatchTransfer,
  onConfirmReceipt,
  onReconcileTransfer,
  onCancelTransfer,
  onNavigateWorkspace,
  extraCalendarEvents = [],
  transferBusy = false,
  workflowError = null,
}: SecondaryWorkspaceProps) {
  const [subTabByModule, setSubTabByModule] = useState<Record<string, string>>(
    {}
  );
  const [searchTerm, setSearchTerm] = useState("");
  const [facilityFilter, setFacilityFilter] = useState<string>("all");
  const [stockStatusFilter, setStockStatusFilter] = useState<string>("all");
  const [expiryFilter, setExpiryFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"name" | "available" | "expiry">("name");
  const [directorySearch, setDirectorySearch] = useState("");
  const [inspectedFacilityDetailId, setInspectedFacilityDetailId] =
    useState<FacilityId | null>(null);
  const [passportFacId, setPassportFacId] =
    useState<FacilityId>(activeFacilityId);
  const [passportMedId, setPassportMedId] = useState<MedicineId>(
    activeMedicine.id
  );

  const defaultTab =
    module === "hospital-network"
      ? "map"
      : module === "medicine-inventory"
        ? "all-medicines"
        : module === "predictive-intelligence"
          ? "forecasts"
          : module === "transfers"
            ? "requests"
            : module === "procurement"
              ? "recommendations"
              : "upcoming-risks";

  const resolvedInitialTab = normalizeSubTab(module, initialSubTab, defaultTab);
  const subTabKey = `${module}::${resolvedInitialTab}`;
  const activeTab = subTabByModule[subTabKey] ?? resolvedInitialTab;
  const setActiveTab = (tabId: string) =>
    setSubTabByModule((prev) => ({ ...prev, [subTabKey]: tabId }));

  const stockoutRows = useMemo(() => {
    const rows = [];
    for (const facility of state.facilities) {
      for (const medicine of state.medicines) {
        const hasBatch = state.batches.some(
          (b) => b.facilityId === facility.id && b.medicineId === medicine.id
        );
        const policy = state.policies.find(
          (p) => p.facilityId === facility.id && p.medicineId === medicine.id
        );
        if (!hasBatch && !policy) continue;
        const history = state.consumptionHistories.find(
          (h) => h.facilityId === facility.id && h.medicineId === medicine.id
        );
        const assessment = assessStockoutRisk({
          facilityId: facility.id,
          medicineId: medicine.id,
          batches: state.batches,
          policy,
          consumptionHistory: history,
          incomingShipments: state.incomingShipments,
          evaluatedAtIso: state.simulationClockIso,
        });
        rows.push({ facility, medicine, policy, assessment });
      }
    }
    return rows;
  }, [state]);

  const expiryReports = useMemo(() => {
    const list = [];
    for (const facility of state.facilities) {
      for (const medicine of state.medicines) {
        const hasBatch = state.batches.some(
          (b) => b.facilityId === facility.id && b.medicineId === medicine.id
        );
        if (!hasBatch) continue;
        const history = state.consumptionHistories.find(
          (h) => h.facilityId === facility.id && h.medicineId === medicine.id
        );
        const avg =
          calculateAverageDailyConsumption(history).averageDailyConsumption;
        const report = analyzeMedicineExpiry({
          facilityId: facility.id,
          medicine,
          batches: state.batches,
          averageDailyConsumption: avg,
          evaluatedAtIso: state.simulationClockIso,
        });
        list.push({ facility, medicine, report });
      }
    }
    return list;
  }, [state]);

  const procurementRows = useMemo(() => {
    return state.policies.map((policy) => {
      const facility = state.facilities.find((f) => f.id === policy.facilityId)!;
      const medicine = state.medicines.find((m) => m.id === policy.medicineId)!;
      const history = state.consumptionHistories.find(
        (h) =>
          h.facilityId === policy.facilityId &&
          h.medicineId === policy.medicineId
      );
      const recommendation = calculateProcurementRecommendation({
        facilityId: policy.facilityId,
        medicineId: policy.medicineId,
        batches: state.batches,
        policy,
        consumptionHistory: history,
        incomingShipments: state.incomingShipments,
        transfers: state.transfers,
        evaluatedAtIso: state.simulationClockIso,
      });
      return { facility, medicine, recommendation };
    });
  }, [state]);

  // 1. HOSPITAL NETWORK (Geographic Map | Hospital Directory | Resource Availability)
  if (module === "hospital-network") {
    const dirQuery = directorySearch.trim().toLowerCase();
    const filteredFacilities = state.facilities.filter(
      (f) =>
        !dirQuery ||
        f.name.toLowerCase().includes(dirQuery) ||
        f.code.toLowerCase().includes(dirQuery) ||
        f.zone.toLowerCase().includes(dirQuery)
    );

    const detailFac = inspectedFacilityDetailId
      ? state.facilities.find((f) => f.id === inspectedFacilityDetailId) ?? null
      : null;

    return (
      <div className="p-4 sm:p-6 lg:p-8 max-w-[1480px] w-full mx-auto space-y-5">
        <div>
          <h1 className="font-display text-[30px] lg:text-[32px] font-semibold tracking-[-0.025em] text-[var(--mnx-text-primary)]">
            Hospital Network
          </h1>
          <p className="text-[14px] text-[var(--mnx-text-secondary)] mt-1">
            Interactive geographic network, searchable hospital directory, and cross-facility medicine availability.
          </p>
        </div>

        <SubTabBar
          label="Hospital network sections"
          active={activeTab}
          onChange={setActiveTab}
          tabs={[
            { id: "map", label: "Geographic Map" },
            { id: "facilities", label: "Hospital Directory" },
            { id: "availability", label: "Resource Availability" },
          ]}
        />

        {activeTab === "map" && (
          <NetworkMapCanvas
            facilities={state.facilities}
            medicines={state.medicines}
            activeMedicine={activeMedicine}
            onSelectMedicine={onSelectMedicine}
            recipientFacilityId={activeFacilityId}
            recipientAssessment={stockout}
            redistribution={redistribution}
            selectedFacilityId={selectedMapFacilityId}
            onSelectFacility={onSelectMapFacility}
            activeTransfer={activeTransfer}
            facilityUsableMap={facilityUsableMap}
            theme={theme}
            onViewInventory={(facId, medId) => onOpenPassport(facId, medId)}
            onViewFacility={(facId) => {
              setInspectedFacilityDetailId(facId);
              setActiveTab("facilities");
            }}
            onReviewTransfer={(donorId) =>
              onOpenEmergencyCentre(activeFacilityId, activeMedicine.id, donorId)
            }
            heightClass="h-[420px] lg:h-[490px]"
          />
        )}

        {activeTab === "facilities" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <label htmlFor="hospital-dir-search" className="sr-only">
                  Search hospital directory
                </label>
                <input
                  id="hospital-dir-search"
                  type="text"
                  value={directorySearch}
                  onChange={(e) => setDirectorySearch(e.target.value)}
                  placeholder="Search hospital name, ID, or locality…"
                  className="h-9 w-72 max-w-full px-3 rounded-md bg-[var(--mnx-surface)] border border-[var(--mnx-border)] text-[13.5px] text-[var(--mnx-text-primary)]"
                />
              </div>
              <span className="text-[12.5px] text-[var(--mnx-text-muted)]">
                Showing {filteredFacilities.length} of {state.facilities.length} regional facilities (demonstration data)
              </span>
            </div>

            <div className="bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-lg overflow-x-auto">
              <table className="w-full text-left text-[13.5px]">
                <thead className="bg-[var(--mnx-surface-secondary)] text-[var(--mnx-text-secondary)] border-b border-[var(--mnx-border)]">
                  <tr>
                    <th className="py-3 px-4 font-medium">Facility Name &amp; ID</th>
                    <th className="py-3 px-4 font-medium">Locality</th>
                    <th className="py-3 px-4 font-medium">Medicine Records</th>
                    <th className="py-3 px-4 font-medium">Stockout Risks</th>
                    <th className="py-3 px-4 font-medium">Transferable Stock</th>
                    <th className="py-3 px-4 font-medium">Pending Transfers</th>
                    <th className="py-3 px-4 font-medium">Contact (Demo)</th>
                    <th className="py-3 px-4 font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--mnx-border)]">
                  {filteredFacilities.map((fac) => {
                    const facRows = stockoutRows.filter(
                      (r) => r.facility.id === fac.id
                    );
                    const medIds = new Set(
                      state.batches
                        .filter((b) => b.facilityId === fac.id)
                        .map((b) => b.medicineId)
                    );
                    const risks = facRows.filter(
                      (r) =>
                        r.assessment.severity === "critical" ||
                        r.assessment.severity === "high"
                    ).length;
                    const transferableSum = facRows.reduce((sum, r) => {
                      const safety = r.policy?.safetyStockUnits ?? 0;
                      return (
                        sum +
                        Math.max(0, r.assessment.usableUnreservedUnits - safety)
                      );
                    }, 0);
                    const pendingCount = state.transfers.filter(
                      (t) =>
                        (t.fromFacilityId === fac.id ||
                          t.toFacilityId === fac.id) &&
                        t.status !== "RECONCILED" &&
                        t.status !== "REJECTED" &&
                        t.status !== "CANCELLED"
                    ).length;

                    return (
                      <tr
                        key={fac.id}
                        className={
                          inspectedFacilityDetailId === fac.id
                            ? "bg-[var(--mnx-primary-soft)]"
                            : "hover:bg-[var(--mnx-surface-secondary)]"
                        }
                      >
                        <td className="py-3 px-4">
                          <div className="font-semibold text-[var(--mnx-text-primary)]">
                            {fac.name}
                          </div>
                          <div className="font-mono text-[11.5px] text-[var(--mnx-text-muted)]">
                            {fac.code}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-[var(--mnx-text-secondary)]">
                          {fac.zone}
                        </td>
                        <td className="py-3 px-4 tabular-nums font-medium">
                          {medIds.size}
                        </td>
                        <td className="py-3 px-4 tabular-nums">
                          <span
                            className={
                              risks > 0
                                ? "font-semibold text-[var(--mnx-critical-text)]"
                                : "text-[var(--mnx-positive-text)]"
                            }
                          >
                            {risks}
                          </span>
                        </td>
                        <td className="py-3 px-4 tabular-nums font-medium text-[var(--mnx-positive-text)]">
                          {transferableSum} units
                        </td>
                        <td className="py-3 px-4 tabular-nums">
                          {pendingCount}
                        </td>
                        <td className="py-3 px-4 text-[12.5px] text-[var(--mnx-text-secondary)]">
                          <div>{fac.contact.coordinatorName}</div>
                          <div className="text-[11.5px] text-[var(--mnx-text-muted)]">
                            {fac.contact.pharmacyDeskPhone}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => {
                              setInspectedFacilityDetailId(fac.id);
                              onSelectMapFacility(fac.id);
                            }}
                            className="px-3 py-1.5 rounded-md bg-[var(--mnx-primary)] hover:bg-[var(--mnx-primary-hover)] text-[var(--mnx-on-primary)] text-[12.5px] font-medium"
                          >
                            View Facility
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {detailFac && (
              <section
                aria-label="Selected facility operational context"
                className="bg-[var(--mnx-surface)] border border-[var(--mnx-primary-border)] rounded-lg p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[17px] font-semibold text-[var(--mnx-text-primary)]">
                      {detailFac.name} ({detailFac.code})
                    </h2>
                    <p className="text-[13px] text-[var(--mnx-text-secondary)]">
                      {detailFac.zone} · Storage capabilities:{" "}
                      {detailFac.storageCapabilities.join(", ")} · Coordinator:{" "}
                      {detailFac.contact.coordinatorName} ({detailFac.contact.pharmacyDeskPhone})
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenEmergencyCentre(detailFac.id, activeMedicine.id)
                    }
                    className="px-3.5 py-2 rounded-md bg-[var(--mnx-primary)] text-[var(--mnx-on-primary)] text-[13px] font-medium"
                  >
                    Open Emergency Triage for Facility
                  </button>
                </div>
              </section>
            )}
          </div>
        )}

        {activeTab === "availability" && (
          <div className="bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-lg overflow-x-auto">
            <table className="w-full text-left text-[13.5px]">
              <thead className="bg-[var(--mnx-surface-secondary)] text-[var(--mnx-text-secondary)] border-b border-[var(--mnx-border)]">
                <tr>
                  <th className="py-3 px-4 font-medium">Medicine SKU</th>
                  {state.facilities.map((f) => (
                    <th key={f.id} className="py-3 px-3 font-medium">
                      {f.name.split(" — ")[1] ?? f.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--mnx-border)]">
                {state.medicines.map((med) => (
                  <tr key={med.id} className="hover:bg-[var(--mnx-surface-secondary)]">
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-[var(--mnx-text-primary)]">
                        {med.name}
                      </div>
                      <div className="text-[12px] text-[var(--mnx-text-muted)]">
                        <span className="font-mono">{med.skuCode}</span> ·{" "}
                        {med.strength} · {med.unit}
                      </div>
                    </td>
                    {state.facilities.map((fac) => {
                      const summary = summarizeFacilityInventory({
                        facilityId: fac.id,
                        medicineId: med.id,
                        batches: state.batches,
                        evaluatedAtIso: state.simulationClockIso,
                      });
                      return (
                        <td
                          key={fac.id}
                          className="py-2.5 px-3 tabular-nums text-[var(--mnx-text-primary)]"
                        >
                          {summary.usableUnreservedUnits > 0 ? (
                            <button
                              type="button"
                              onClick={() => onOpenPassport(fac.id, med.id)}
                              className="font-medium text-[var(--mnx-accent)] hover:underline"
                            >
                              {summary.usableUnreservedUnits} {med.unit}s
                            </button>
                          ) : (
                            <span className="text-[var(--mnx-text-muted)]">0</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  // 2. MEDICINE INVENTORY (All Medicines | Low Stock | Expiring Soon | Medicine Passports | Batch Records)
  if (module === "medicine-inventory") {
    const q = searchTerm.trim().toLowerCase();

    // Build consolidated per-(facility, medicine) or catalog inventory rows
    const inventoryRows = state.facilities.flatMap((fac) => {
      if (facilityFilter !== "all" && fac.id !== facilityFilter) return [];
      return state.medicines.flatMap((med) => {
        const hasBatch = state.batches.some(
          (b) => b.facilityId === fac.id && b.medicineId === med.id
        );
        const pol = state.policies.find(
          (p) => p.facilityId === fac.id && p.medicineId === med.id
        );
        if (!hasBatch && !pol) return [];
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
        const expiry = analyzeMedicineExpiry({
          facilityId: fac.id,
          medicine: med,
          batches: state.batches,
          averageDailyConsumption: assessment.averageDailyConsumption,
          evaluatedAtIso: state.simulationClockIso,
        });
        const safetyStock = pol?.safetyStockUnits ?? 0;
        const earliestDays = expiry.fefoBatches[0]?.daysRemaining ?? 9999;
        const expiryStatus =
          expiry.expiredExcludedUnits > 0 && expiry.fefoBatches.length === 0
            ? "Expired"
            : earliestDays <= 30
              ? "Expiring Soon"
              : expiry.expiredExcludedUnits > 0
                ? "Has Expired Batch"
                : "Healthy";

        const stockStatus =
          assessment.severity === "critical" ||
          assessment.immediateDeficitUnits > 0
            ? "Critical Low"
            : assessment.usableUnreservedUnits < safetyStock ||
                assessment.severity === "high" ||
                assessment.severity === "moderate"
              ? "Low Stock"
              : "Adequate";

        return [
          {
            facility: fac,
            medicine: med,
            assessment,
            expiry,
            safetyStock,
            earliestDays,
            expiryStatus,
            stockStatus,
          },
        ];
      });
    });

    const filteredRows = inventoryRows
      .filter((r) => {
        if (
          q &&
          !r.medicine.name.toLowerCase().includes(q) &&
          !r.medicine.skuCode.toLowerCase().includes(q) &&
          !r.facility.name.toLowerCase().includes(q)
        ) {
          return false;
        }
        if (activeTab === "low-stock") {
          return r.stockStatus !== "Adequate";
        }
        if (activeTab === "expiring-soon") {
          return (
            r.expiry.nearExpiryUnreservedUnits > 0 ||
            r.expiry.expiredExcludedUnits > 0 ||
            r.expiry.estimatedUnitsExpiringBeforeConsumption > 0
          );
        }
        if (stockStatusFilter !== "all") {
          if (stockStatusFilter === "critical" && r.stockStatus !== "Critical Low")
            return false;
          if (stockStatusFilter === "low" && r.stockStatus === "Adequate")
            return false;
          if (stockStatusFilter === "adequate" && r.stockStatus !== "Adequate")
            return false;
        }
        if (expiryFilter !== "all") {
          if (expiryFilter === "expiring" && r.earliestDays > 30) return false;
          if (
            expiryFilter === "expired" &&
            r.expiry.expiredExcludedUnits === 0
          )
            return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === "available") {
          return (
            a.assessment.usableUnreservedUnits -
            b.assessment.usableUnreservedUnits
          );
        }
        if (sortBy === "expiry") {
          return a.earliestDays - b.earliestDays;
        }
        return a.medicine.name.localeCompare(b.medicine.name);
      });

    const filteredBatches = state.batches.filter((b) => {
      if (facilityFilter !== "all" && b.facilityId !== facilityFilter) {
        return false;
      }
      if (!q) return true;
      const med = state.medicines.find((m) => m.id === b.medicineId);
      const fac = state.facilities.find((f) => f.id === b.facilityId);
      return (
        med?.name.toLowerCase().includes(q) ||
        med?.skuCode.toLowerCase().includes(q) ||
        fac?.name.toLowerCase().includes(q) ||
        b.lotNumber.toLowerCase().includes(q)
      );
    });

    const passportRecord = buildMedicinePassportRecord({
      state,
      medicineId: passportMedId,
      facilityId: passportFacId,
    });

    return (
      <div className="p-4 sm:p-6 lg:p-8 max-w-[1480px] w-full mx-auto space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-[30px] lg:text-[32px] font-semibold tracking-[-0.025em] text-[var(--mnx-text-primary)]">
              Medicine Inventory
            </h1>
            <p className="text-[14px] text-[var(--mnx-text-secondary)] mt-1">
              Manage hospital medicines, receive new stock batches, inspect expiry timelines, and generate Medicine Passports.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onOpenReceiveStock(activeMedicine.id)}
              className="h-10 px-3.5 rounded-md bg-[var(--mnx-surface)] hover:bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[13.5px] font-medium text-[var(--mnx-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
            >
              Receive Stock
            </button>
            <button
              type="button"
              onClick={onOpenAddMedicine}
              className="h-10 px-4 rounded-md bg-[var(--mnx-primary)] hover:bg-[var(--mnx-primary-hover)] text-[var(--mnx-on-primary)] text-[13.5px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
            >
              Add Medicine
            </button>
          </div>
        </div>

        <SubTabBar
          label="Medicine inventory views"
          active={activeTab}
          onChange={setActiveTab}
          tabs={[
            { id: "all-medicines", label: "All Medicines" },
            { id: "low-stock", label: "Low Stock" },
            { id: "expiring-soon", label: "Expiring Soon" },
            { id: "passports", label: "Medicine Passports" },
            { id: "batch-records", label: "Batch Records" },
          ]}
        />

        {activeTab !== "passports" && (
          <div className="flex flex-wrap items-center gap-2.5">
            <label htmlFor="inv-search-input" className="sr-only">
              Search medicines by name or SKU
            </label>
            <input
              id="inv-search-input"
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search medicine name, SKU, or lot…"
              className="h-9 w-64 max-w-full px-3 rounded-md bg-[var(--mnx-surface)] border border-[var(--mnx-border)] text-[13.5px] text-[var(--mnx-text-primary)]"
            />

            <select
              aria-label="Filter by facility"
              value={facilityFilter}
              onChange={(e) => setFacilityFilter(e.target.value)}
              className="h-9 px-2.5 rounded-md bg-[var(--mnx-surface)] border border-[var(--mnx-border)] text-[13px] text-[var(--mnx-text-primary)]"
            >
              <option value="all">All facilities</option>
              {state.facilities.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>

            {activeTab !== "batch-records" && (
              <>
                <select
                  aria-label="Filter by stock status"
                  value={stockStatusFilter}
                  onChange={(e) => setStockStatusFilter(e.target.value)}
                  className="h-9 px-2.5 rounded-md bg-[var(--mnx-surface)] border border-[var(--mnx-border)] text-[13px] text-[var(--mnx-text-primary)]"
                >
                  <option value="all">All stock statuses</option>
                  <option value="critical">Critical low only</option>
                  <option value="low">Low &amp; critical</option>
                  <option value="adequate">Adequate only</option>
                </select>

                <select
                  aria-label="Filter by expiry"
                  value={expiryFilter}
                  onChange={(e) => setExpiryFilter(e.target.value)}
                  className="h-9 px-2.5 rounded-md bg-[var(--mnx-surface)] border border-[var(--mnx-border)] text-[13px] text-[var(--mnx-text-primary)]"
                >
                  <option value="all">All expiry states</option>
                  <option value="expiring">Expiring within 30 days</option>
                  <option value="expired">Has expired batch</option>
                </select>

                <select
                  aria-label="Sort inventory"
                  value={sortBy}
                  onChange={(e) =>
                    setSortBy(e.target.value as "name" | "available" | "expiry")
                  }
                  className="h-9 px-2.5 rounded-md bg-[var(--mnx-surface)] border border-[var(--mnx-border)] text-[13px] text-[var(--mnx-text-primary)]"
                >
                  <option value="name">Sort: Medicine name</option>
                  <option value="available">Sort: Lowest available</option>
                  <option value="expiry">Sort: Earliest expiry</option>
                </select>
              </>
            )}
          </div>
        )}

        {(activeTab === "all-medicines" ||
          activeTab === "low-stock" ||
          activeTab === "expiring-soon") && (
          <div className="bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-lg overflow-x-auto">
            {filteredRows.length === 0 ? (
              <div className="p-8 text-center space-y-2.5">
                <div className="text-[14.5px] font-semibold text-[var(--mnx-text-primary)]">
                  {activeTab === "expiring-soon"
                    ? "No expiring or expired batches match the current filters"
                    : activeTab === "low-stock"
                      ? "No low-stock medicine alerts match the current filters"
                      : "No matching medicine records"}
                </div>
                <p className="text-[13px] text-[var(--mnx-text-secondary)]">
                  {activeTab === "expiring-soon"
                    ? "Clear facility/search filters or switch to All Medicines to inspect the full formulary."
                    : "Adjust your search or filters, or add a new medicine record."}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSearchTerm("");
                      setFacilityFilter("all");
                      setStockStatusFilter("all");
                      setExpiryFilter("all");
                    }}
                    className="text-[13px] font-medium text-[var(--mnx-accent)] hover:underline"
                  >
                    Clear filters
                  </button>
                  {activeTab !== "all-medicines" && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchTerm("");
                        setFacilityFilter("all");
                        setStockStatusFilter("all");
                        setExpiryFilter("all");
                        setActiveTab("all-medicines");
                      }}
                      className="text-[13px] font-medium text-[var(--mnx-text-secondary)] hover:text-[var(--mnx-text-primary)] hover:underline"
                    >
                      View All Medicines
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <table className="w-full text-left text-[13.5px]">
                <thead className="bg-[var(--mnx-surface-secondary)] text-[var(--mnx-text-secondary)] border-b border-[var(--mnx-border)]">
                  <tr>
                    <th className="py-3 px-4 font-medium">Medicine</th>
                    <th className="py-3 px-4 font-medium hidden md:table-cell">
                      SKU
                    </th>
                    <th className="py-3 px-4 font-medium hidden lg:table-cell">
                      Strength &amp; Form
                    </th>
                    <th className="py-3 px-4 font-medium">Available</th>
                    <th className="py-3 px-4 font-medium hidden sm:table-cell">
                      Reserved
                    </th>
                    <th className="py-3 px-4 font-medium hidden lg:table-cell">
                      Safety Stock
                    </th>
                    <th className="py-3 px-4 font-medium">Expiry Status</th>
                    <th className="py-3 px-4 font-medium">Stock Status</th>
                    <th className="py-3 px-4 font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--mnx-border)]">
                  {filteredRows.map((row) => (
                    <tr
                      key={`${row.facility.id}-${row.medicine.id}`}
                      className="hover:bg-[var(--mnx-surface-secondary)] transition-colors duration-150"
                    >
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenPassport(row.facility.id, row.medicine.id)
                          }
                          className="text-left font-semibold text-[var(--mnx-text-primary)] hover:text-[var(--mnx-accent)] hover:underline"
                        >
                          {row.medicine.name}
                        </button>
                        <div className="text-[12px] text-[var(--mnx-text-secondary)]">
                          {row.facility.name}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-[12px] text-[var(--mnx-text-secondary)] hidden md:table-cell">
                        {row.medicine.skuCode}
                      </td>
                      <td className="py-3 px-4 text-[13px] text-[var(--mnx-text-secondary)] hidden lg:table-cell">
                        {row.medicine.strength} · {row.medicine.formulation}
                      </td>
                      <td className="py-3 px-4 tabular-nums font-semibold text-[var(--mnx-text-primary)]">
                        {row.assessment.usableUnreservedUnits}{" "}
                        <span className="font-normal text-[var(--mnx-text-muted)]">
                          {row.medicine.unit}s
                        </span>
                      </td>
                      <td className="py-3 px-4 tabular-nums text-[var(--mnx-text-secondary)] hidden sm:table-cell">
                        {row.assessment.reservedUnits}
                      </td>
                      <td className="py-3 px-4 tabular-nums text-[var(--mnx-text-secondary)] hidden lg:table-cell">
                        {row.safetyStock}
                      </td>
                      <td className="py-3 px-4 text-[12.5px]">
                        <span
                          className={
                            row.expiryStatus === "Expiring Soon" ||
                            row.expiryStatus === "Has Expired Batch"
                              ? "text-[var(--mnx-warning-text)] font-medium"
                              : row.expiryStatus === "Expired"
                                ? "text-[var(--mnx-critical-text)] font-medium"
                                : "text-[var(--mnx-text-secondary)]"
                          }
                        >
                          {row.expiryStatus}
                          {row.earliestDays < 9999
                            ? ` (${Math.round(row.earliestDays)}d)`
                            : ""}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1.5 text-[12.5px] font-medium whitespace-nowrap ${
                            row.stockStatus === "Critical Low"
                              ? "text-[var(--mnx-critical-text)]"
                              : row.stockStatus === "Low Stock"
                                ? "text-[var(--mnx-warning-text)]"
                                : "text-[var(--mnx-positive-text)]"
                          }`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              row.stockStatus === "Critical Low"
                                ? "bg-[var(--mnx-critical)]"
                                : row.stockStatus === "Low Stock"
                                  ? "bg-[var(--mnx-warning)]"
                                  : "bg-[var(--mnx-positive)]"
                            }`}
                            aria-hidden="true"
                          />
                          {row.stockStatus}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenPassport(row.facility.id, row.medicine.id)
                          }
                          className="text-[13px] font-medium text-[var(--mnx-accent)] hover:underline whitespace-nowrap"
                        >
                          View Passport
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {activeTab === "passports" && (
          <div className="bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-lg p-5 space-y-5">
            <div className="flex flex-wrap items-end gap-4 pb-4 border-b border-[var(--mnx-border)]">
              <div>
                <label
                  htmlFor="passport-fac-select"
                  className="block text-[12.5px] font-medium text-[var(--mnx-text-secondary)] mb-1"
                >
                  Hospital
                </label>
                <select
                  id="passport-fac-select"
                  value={passportFacId}
                  onChange={(e) => setPassportFacId(e.target.value)}
                  className="h-9 px-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[13.5px] text-[var(--mnx-text-primary)]"
                >
                  {state.facilities.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="passport-med-select"
                  className="block text-[12.5px] font-medium text-[var(--mnx-text-secondary)] mb-1"
                >
                  Medicine
                </label>
                <select
                  id="passport-med-select"
                  value={passportMedId}
                  onChange={(e) => setPassportMedId(e.target.value)}
                  className="h-9 px-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[13.5px] text-[var(--mnx-text-primary)]"
                >
                  {state.medicines.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.strength})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {passportRecord && (
              <MedicinePassportView
                record={passportRecord}
                onViewBatchRecords={() => setActiveTab("batch-records")}
              />
            )}
          </div>
        )}

        {activeTab === "batch-records" && (
          <div className="bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-lg overflow-x-auto">
            {filteredBatches.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <div className="text-[14.5px] font-semibold text-[var(--mnx-text-primary)]">
                  No matching batch records
                </div>
                <p className="text-[13px] text-[var(--mnx-text-secondary)]">
                  Clear your search or facility filter to inspect all lot records.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm("");
                    setFacilityFilter("all");
                  }}
                  className="text-[13px] font-medium text-[var(--mnx-accent)] hover:underline"
                >
                  Clear filters
                </button>
              </div>
            ) : (
            <table className="w-full text-left text-[13.5px]">
              <thead className="bg-[var(--mnx-surface-secondary)] text-[var(--mnx-text-secondary)] border-b border-[var(--mnx-border)]">
                <tr>
                  <th className="py-3 px-4 font-medium">Medicine</th>
                  <th className="py-3 px-4 font-medium">Hospital</th>
                  <th className="py-3 px-4 font-medium">Batch Lot</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium">Available / Total</th>
                  <th className="py-3 px-4 font-medium">Reserved</th>
                  <th className="py-3 px-4 font-medium">Expiry Date</th>
                  <th className="py-3 px-4 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--mnx-border)]">
                {filteredBatches.map((batch) => {
                  const med = state.medicines.find(
                    (m) => m.id === batch.medicineId
                  )!;
                  const fac = state.facilities.find(
                    (f) => f.id === batch.facilityId
                  )!;
                  const avail = Math.max(
                    0,
                    batch.quantity - batch.reservedQuantity
                  );
                  return (
                    <tr
                      key={batch.id}
                      className="hover:bg-[var(--mnx-surface-secondary)]"
                    >
                      <td className="py-3 px-4 font-medium text-[var(--mnx-text-primary)]">
                        {med.name}
                      </td>
                      <td className="py-3 px-4 text-[var(--mnx-text-secondary)]">
                        {fac.name}
                      </td>
                      <td className="py-3 px-4 font-mono text-[12px]">
                        {batch.lotNumber}
                      </td>
                      <td className="py-3 px-4 capitalize">{batch.status}</td>
                      <td className="py-3 px-4 tabular-nums font-medium">
                        {avail} / {batch.quantity} {med.unit}s
                      </td>
                      <td className="py-3 px-4 tabular-nums">
                        {batch.reservedQuantity}
                      </td>
                      <td className="py-3 px-4 tabular-nums">
                        {batch.expiryDateIso.slice(0, 10)}
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => onOpenPassport(fac.id, med.id)}
                          className="text-[13px] font-medium text-[var(--mnx-accent)] hover:underline"
                        >
                          Passport
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            )}
          </div>
        )}
      </div>
    );
  }

  // 3. PREDICTIVE INTELLIGENCE
  if (module === "predictive-intelligence") {
    return (
      <div className="p-4 sm:p-6 lg:p-8 max-w-[1480px] w-full mx-auto space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-[30px] lg:text-[32px] font-semibold tracking-[-0.025em] text-[var(--mnx-text-primary)]">
              Predictive Intelligence
            </h1>
            <p className="text-[14px] text-[var(--mnx-text-secondary)] mt-1">
              Stockout runway forecasting, batch expiry risk modeling, and recommended operational actions.
            </p>
          </div>

          <div
            role="group"
            aria-label="Analysis perspective mode"
            className="inline-flex items-center bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-md p-0.5"
          >
            {(["Preventive", "Emergency", "Simulation"] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={operatingMode === m}
                onClick={() => onChangeOperatingMode(m)}
                className={`px-3 py-1.5 rounded text-[12.5px] font-medium transition-colors duration-150 ${
                  operatingMode === m
                    ? "bg-[var(--mnx-primary)] text-[var(--mnx-on-primary)]"
                    : "text-[var(--mnx-text-secondary)] hover:text-[var(--mnx-text-primary)]"
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        <SubTabBar
          label="Predictive intelligence views"
          active={activeTab}
          onChange={setActiveTab}
          tabs={[
            { id: "forecasts", label: "Stockout Forecasts" },
            { id: "expiry-intelligence", label: "Expiry Intelligence" },
            { id: "recommendations", label: "Recommendations" },
          ]}
        />

        {activeTab === "forecasts" && (
          <div className="bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-lg overflow-x-auto">
            <table className="w-full text-left text-[13.5px]">
              <thead className="bg-[var(--mnx-surface-secondary)] text-[var(--mnx-text-secondary)] border-b border-[var(--mnx-border)]">
                <tr>
                  <th className="py-3 px-4 font-medium">Medicine &amp; Hospital</th>
                  <th className="py-3 px-4 font-medium">Risk</th>
                  <th className="py-3 px-4 font-medium">Available Stock</th>
                  <th className="py-3 px-4 font-medium">Avg Daily Use</th>
                  <th className="py-3 px-4 font-medium">Est. Time Left</th>
                  <th className="py-3 px-4 font-medium">Additional Needed</th>
                  <th className="py-3 px-4 font-medium">Incoming (Conf. / Delayed)</th>
                  <th className="py-3 px-4 font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--mnx-border)]">
                {stockoutRows.map(({ facility, medicine, assessment }) => (
                  <tr
                    key={`${facility.id}-${medicine.id}`}
                    className="hover:bg-[var(--mnx-surface-secondary)]"
                  >
                    <td className="py-3 px-4">
                      <div className="font-medium text-[var(--mnx-text-primary)]">
                        {medicine.name}
                      </div>
                      <div className="text-[12.5px] text-[var(--mnx-text-secondary)]">
                        {facility.name}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded border text-[12px] font-medium capitalize ${
                          assessment.severity === "critical"
                            ? "bg-[var(--mnx-critical-soft)] border-[var(--mnx-critical-border)] text-[var(--mnx-critical-text)]"
                            : assessment.severity === "high" ||
                                assessment.severity === "moderate"
                              ? "bg-[var(--mnx-warning-soft)] border-[var(--mnx-warning-border)] text-[var(--mnx-warning-text)]"
                              : "bg-[var(--mnx-positive-soft)] border-[var(--mnx-positive-border)] text-[var(--mnx-positive-text)]"
                        }`}
                      >
                        {assessment.severity}
                      </span>
                    </td>
                    <td className="py-3 px-4 tabular-nums font-medium">
                      {assessment.usableUnreservedUnits} {medicine.unit}s
                    </td>
                    <td className="py-3 px-4 tabular-nums text-[var(--mnx-text-secondary)]">
                      {assessment.hasConsumptionHistory
                        ? `${assessment.averageDailyConsumption}/day`
                        : "Insufficient consumption history"}
                    </td>
                    <td className="py-3 px-4 tabular-nums">
                      {!assessment.hasConsumptionHistory
                        ? "Insufficient history"
                        : assessment.estimatedHoursUntilStockout !== null
                          ? `${assessment.estimatedHoursUntilStockout} hrs (${assessment.estimatedDaysUntilStockout} d)`
                          : "Zero daily burn"}
                    </td>
                    <td className="py-3 px-4 tabular-nums font-semibold">
                      <span
                        className={
                          assessment.immediateDeficitUnits > 0
                            ? "text-[var(--mnx-critical-text)]"
                            : "text-[var(--mnx-positive-text)]"
                        }
                      >
                        {assessment.immediateDeficitUnits}
                      </span>
                    </td>
                    <td className="py-3 px-4 tabular-nums text-[var(--mnx-text-secondary)]">
                      {assessment.confirmedIncomingUnits} /{" "}
                      {assessment.uncertainIncomingUnits}
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenEmergencyCentre(facility.id, medicine.id)
                        }
                        className="text-[13px] font-medium text-[var(--mnx-accent)] hover:underline"
                      >
                        Triage
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === "expiry-intelligence" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {expiryReports
              .filter(
                (r) =>
                  r.report.estimatedUnitsExpiringBeforeConsumption > 0 ||
                  r.report.expiredExcludedUnits > 0 ||
                  r.report.nearExpiryUnreservedUnits > 0
              )
              .map(({ facility, medicine, report }) => (
                <div
                  key={`${facility.id}-${medicine.id}`}
                  className="bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-lg p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[15px] font-semibold text-[var(--mnx-text-primary)]">
                        {medicine.name}
                      </div>
                      <div className="text-[13px] text-[var(--mnx-text-secondary)]">
                        {facility.name}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenPassport(facility.id, medicine.id)}
                      className="text-[12.5px] font-medium text-[var(--mnx-accent)] hover:underline"
                    >
                      Inspect batches
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-1 text-[13px]">
                    <div>
                      <div className="text-[11.5px] text-[var(--mnx-text-muted)]">
                        Expiring unused
                      </div>
                      <div className="font-semibold tabular-nums text-[var(--mnx-warning-text)]">
                        {report.estimatedUnitsExpiringBeforeConsumption}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11.5px] text-[var(--mnx-text-muted)]">
                        Transfer eligible
                      </div>
                      <div className="font-semibold tabular-nums text-[var(--mnx-positive-text)]">
                        {report.preventiveRedistributionEligibleUnits}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11.5px] text-[var(--mnx-text-muted)]">
                        Excluded expired
                      </div>
                      <div className="font-semibold tabular-nums text-[var(--mnx-critical-text)]">
                        {report.expiredExcludedUnits}
                      </div>
                    </div>
                  </div>
                  {report.preventiveRedistributionRecommended &&
                    facility.id !== "hosp-a-vashi" && (
                      <button
                        type="button"
                        onClick={() =>
                          onCreatePreventiveProposal(
                            facility.id,
                            "hosp-a-vashi",
                            medicine.id,
                            Math.min(
                              20,
                              report.preventiveRedistributionEligibleUnits
                            )
                          )
                        }
                        className="px-3 py-1.5 rounded-md bg-[var(--mnx-warning-soft)] border border-[var(--mnx-warning-border)] text-[var(--mnx-warning-text)] text-[12.5px] font-medium"
                      >
                        Propose Preventive Transfer
                      </button>
                    )}
                </div>
              ))}
          </div>
        )}

        {activeTab === "recommendations" && (
          <div className="space-y-3">
            <div className="p-4 rounded-lg bg-[var(--mnx-surface)] border border-[var(--mnx-border)] flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[12px] font-semibold text-[var(--mnx-critical-text)]">
                  Emergency Redistribution Recommendation
                </div>
                <div className="text-[15px] font-semibold text-[var(--mnx-text-primary)]">
                  Transfer 40 vials of Medicine X from Hospital B — Nerul to Hospital A — Vashi
                </div>
                <p className="text-[13px] text-[var(--mnx-text-secondary)]">
                  Clears 40-vial immediate shortage within 30 min estimated arrival (25m transit + 5m prep) while keeping 20 protected safety stock and 20 surplus at Nerul.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenEmergencyCentre("hosp-a-vashi", "med-x")}
                className="px-4 py-2 rounded-md bg-[var(--mnx-primary)] text-[var(--mnx-on-primary)] text-[13px] font-medium"
              >
                Open Emergency Centre
              </button>
            </div>

            {procurementRows
              .filter((r) => r.recommendation.actionRequired)
              .map(({ facility, medicine, recommendation }) => (
                <div
                  key={`rec-${facility.id}-${medicine.id}`}
                  className="p-4 rounded-lg bg-[var(--mnx-surface)] border border-[var(--mnx-border)] flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-[12px] font-semibold text-[var(--mnx-warning-text)]">
                      Stock Reorder Recommendation
                    </div>
                    <div className="text-[15px] font-semibold text-[var(--mnx-text-primary)]">
                      Order {recommendation.recommendedOrderUnits} {medicine.unit}s of{" "}
                      {medicine.name} for {facility.name}
                    </div>
                    <p className="text-[13px] text-[var(--mnx-text-secondary)]">
                      Target stock {recommendation.breakdown.grossTargetStockUnits} − effective supply{" "}
                      {recommendation.breakdown.effectiveAvailablePosition} (lead time{" "}
                      {recommendation.breakdown.leadTimeDays} days).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenPassport(facility.id, medicine.id)}
                    className="px-3.5 py-2 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[13px] font-medium text-[var(--mnx-text-primary)]"
                  >
                    Inspect Stock
                  </button>
                </div>
              ))}
          </div>
        )}
      </div>
    );
  }

  // 4. TRANSFERS
  if (module === "transfers") {
    const medXConservation = getTotalNetworkInventoryForMedicine(
      state,
      "med-x"
    );
    const filteredTransfers = state.transfers.filter((t) => {
      if (activeTab === "awaiting-approval") return t.status === "PROPOSED";
      if (activeTab === "in-transit")
        return (
          t.status === "APPROVED" ||
          t.status === "RESERVED" ||
          t.status === "DISPATCHED"
        );
      if (activeTab === "completed")
        return (
          t.status === "RECEIVED" ||
          t.status === "RECONCILED" ||
          t.status === "REJECTED" ||
          t.status === "CANCELLED"
        );
      return true;
    });

    return (
      <div className="p-4 sm:p-6 lg:p-8 max-w-[1480px] w-full mx-auto space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-[30px] lg:text-[32px] font-semibold tracking-[-0.025em] text-[var(--mnx-text-primary)]">
              Transfers &amp; Audit Trail
            </h1>
            <p className="text-[14px] text-[var(--mnx-text-secondary)] mt-1">
              Human-authorized inter-hospital transfer requests, reservations, dispatches, and inventory reconciliation.
            </p>
          </div>
          <div className="px-3.5 py-2 rounded-md bg-[var(--mnx-surface)] border border-[var(--mnx-border)] text-[13px] tabular-nums text-[var(--mnx-positive-text)] font-medium">
            Medicine X Total Conserved: {medXConservation.facilityPhysicalUnits}{" "}
            facility + {medXConservation.inTransitUnits} in transit ={" "}
            {medXConservation.totalConservedUnits} vials
          </div>
        </div>

        <SubTabBar
          label="Transfer queues"
          active={activeTab}
          onChange={setActiveTab}
          tabs={[
            { id: "requests", label: `Requests (${state.transfers.length})` },
            {
              id: "awaiting-approval",
              label: `Awaiting Approval (${
                state.transfers.filter((t) => t.status === "PROPOSED").length
              })`,
            },
            {
              id: "in-transit",
              label: `In Transit (${
                state.transfers.filter(
                  (t) =>
                    t.status === "APPROVED" ||
                    t.status === "RESERVED" ||
                    t.status === "DISPATCHED"
                ).length
              })`,
            },
            {
              id: "completed",
              label: `Completed (${
                state.transfers.filter(
                  (t) =>
                    t.status === "RECEIVED" ||
                    t.status === "RECONCILED" ||
                    t.status === "REJECTED" ||
                    t.status === "CANCELLED"
                ).length
              })`,
            },
          ]}
        />

        {workflowError && (
          <div
            role="alert"
            className="p-3 rounded-md bg-[var(--mnx-critical-soft)] border border-[var(--mnx-critical-border)] text-[13px] text-[var(--mnx-critical-text)]"
          >
            {workflowError}
          </div>
        )}

        <div className="bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-lg overflow-x-auto">
          {filteredTransfers.length === 0 ? (
            <div className="p-8 text-center text-[14px] text-[var(--mnx-text-secondary)]">
              No transfers currently in this stage.
            </div>
          ) : (
            <table className="w-full text-left text-[13.5px]">
              <thead className="bg-[var(--mnx-surface-secondary)] text-[var(--mnx-text-secondary)] border-b border-[var(--mnx-border)]">
                <tr>
                  <th className="py-3 px-4 font-medium">ID</th>
                  <th className="py-3 px-4 font-medium">Medicine &amp; Route</th>
                  <th className="py-3 px-4 font-medium">Quantity</th>
                  <th className="py-3 px-4 font-medium">Stage</th>
                  <th className="py-3 px-4 font-medium">Approved By</th>
                  <th className="py-3 px-4 font-medium">Next Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--mnx-border)]">
                {filteredTransfers.map((t) => {
                  const med = state.medicines.find((m) => m.id === t.medicineId);
                  const from = state.facilities.find(
                    (f) => f.id === t.fromFacilityId
                  );
                  const to = state.facilities.find((f) => f.id === t.toFacilityId);
                  return (
                    <tr key={t.id} className="hover:bg-[var(--mnx-surface-secondary)]">
                      <td className="py-3 px-4 font-mono text-[12px] text-[var(--mnx-text-primary)]">
                        {t.id}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-[var(--mnx-text-primary)]">
                          {med?.name ?? t.medicineId}
                        </div>
                        <div className="text-[12.5px] text-[var(--mnx-text-secondary)]">
                          {from?.name ?? t.fromFacilityId} →{" "}
                          {to?.name ?? t.toFacilityId}
                        </div>
                      </td>
                      <td className="py-3 px-4 tabular-nums font-medium">
                        {t.requestedUnits} {med?.unit ?? "unit"}s
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] font-mono text-[11.5px] text-[var(--mnx-text-primary)]">
                          {t.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-[var(--mnx-text-secondary)]">
                        {t.approvedBy ?? "Awaiting approval"}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap gap-1.5">
                          {t.status === "PROPOSED" && (
                            <button
                              type="button"
                              disabled={transferBusy}
                              onClick={() => onOpenApprovalConfirm(t.id)}
                              className="px-2.5 py-1 rounded bg-[var(--mnx-primary)] text-[var(--mnx-on-primary)] text-[12px] font-medium disabled:opacity-45"
                            >
                              Review and Approve
                            </button>
                          )}
                          {t.status === "APPROVED" && (
                            <button
                              type="button"
                              disabled={transferBusy}
                              onClick={() => onReserveTransfer(t.id)}
                              className="px-2.5 py-1 rounded bg-[var(--mnx-primary)] text-[var(--mnx-on-primary)] text-[12px] font-medium disabled:opacity-45"
                            >
                              Reserve Stock
                            </button>
                          )}
                          {t.status === "RESERVED" && (
                            <button
                              type="button"
                              disabled={transferBusy}
                              onClick={() => onDispatchTransfer(t.id)}
                              className="px-2.5 py-1 rounded bg-[var(--mnx-primary)] text-[var(--mnx-on-primary)] text-[12px] font-medium disabled:opacity-45"
                            >
                              Dispatch
                            </button>
                          )}
                          {t.status === "DISPATCHED" && (
                            <button
                              type="button"
                              disabled={transferBusy}
                              onClick={() => onConfirmReceipt(t.id)}
                              className="px-2.5 py-1 rounded bg-[var(--mnx-primary)] text-[var(--mnx-on-primary)] text-[12px] font-medium disabled:opacity-45"
                            >
                              Confirm Receipt
                            </button>
                          )}
                          {t.status === "RECEIVED" && (
                            <button
                              type="button"
                              disabled={transferBusy}
                              onClick={() => onReconcileTransfer(t.id)}
                              className="px-2.5 py-1 rounded bg-[var(--mnx-primary)] text-[var(--mnx-on-primary)] text-[12px] font-medium disabled:opacity-45"
                            >
                              Reconcile
                            </button>
                          )}
                          {(t.status === "PROPOSED" ||
                            t.status === "APPROVED" ||
                            t.status === "RESERVED") && (
                            <button
                              type="button"
                              disabled={transferBusy}
                              onClick={() =>
                                onCancelTransfer(
                                  t.id,
                                  "Cancelled from Transfers workspace"
                                )
                              }
                              className="px-2.5 py-1 rounded bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[var(--mnx-text-secondary)] text-[12px] disabled:opacity-45"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        <section
          aria-label="Transfer audit log"
          className="bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-lg overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-[var(--mnx-border)]">
            <h2 className="text-[16px] font-semibold text-[var(--mnx-text-primary)]">
              Audit Events ({state.auditEvents.length})
            </h2>
          </div>
          <ul className="divide-y divide-[var(--mnx-border)]">
            {[...state.auditEvents].reverse().map((ev) => (
              <li
                key={ev.id}
                className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[13px]"
              >
                <div>
                  <span className="font-mono text-[11.5px] px-1.5 py-0.5 rounded bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] mr-2">
                    {ev.action}
                  </span>
                  <span className="text-[var(--mnx-text-primary)]">{ev.note}</span>
                </div>
                <span className="text-[12px] text-[var(--mnx-text-muted)] tabular-nums">
                  {ev.actor} · {ev.timestampIso.slice(11, 16)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    );
  }

  // 5. PROCUREMENT
  if (module === "procurement") {
    return (
      <div className="p-4 sm:p-6 lg:p-8 max-w-[1480px] w-full mx-auto space-y-5">
        <div>
          <h1 className="font-display text-[30px] lg:text-[32px] font-semibold tracking-[-0.025em] text-[var(--mnx-text-primary)]">
            Procurement
          </h1>
          <p className="text-[14px] text-[var(--mnx-text-secondary)] mt-1">
            Stock reorder recommendations and incoming supplier deliveries without double-counting committed transfers.
          </p>
        </div>

        <SubTabBar
          label="Procurement views"
          active={activeTab}
          onChange={setActiveTab}
          tabs={[
            { id: "recommendations", label: "Recommendations" },
            { id: "incoming-supplies", label: "Incoming Supplies" },
          ]}
        />

        {activeTab === "recommendations" ? (
          <div className="bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-lg overflow-x-auto">
            <table className="w-full text-left text-[13.5px]">
              <thead className="bg-[var(--mnx-surface-secondary)] text-[var(--mnx-text-secondary)] border-b border-[var(--mnx-border)]">
                <tr>
                  <th className="py-3 px-4 font-medium">Medicine &amp; Hospital</th>
                  <th className="py-3 px-4 font-medium">Daily Use &amp; Horizon</th>
                  <th className="py-3 px-4 font-medium">Target Stock (+Safety)</th>
                  <th className="py-3 px-4 font-medium">Available</th>
                  <th className="py-3 px-4 font-medium">Confirmed Incoming</th>
                  <th className="py-3 px-4 font-medium">Approved Transfers</th>
                  <th className="py-3 px-4 font-medium">Reorder Qty</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--mnx-border)]">
                {procurementRows.map(({ facility, medicine, recommendation }) => {
                  const b = recommendation.breakdown;
                  return (
                    <tr
                      key={`${facility.id}-${medicine.id}`}
                      className="hover:bg-[var(--mnx-surface-secondary)]"
                    >
                      <td className="py-3 px-4">
                        <div className="font-medium text-[var(--mnx-text-primary)]">
                          {medicine.name}
                        </div>
                        <div className="text-[12.5px] text-[var(--mnx-text-secondary)]">
                          {facility.name}
                        </div>
                      </td>
                      <td className="py-3 px-4 tabular-nums text-[var(--mnx-text-secondary)]">
                        {b.forecastDailyDemand}/day · {b.planningPeriodDays}d +{" "}
                        {b.leadTimeDays}d lead
                      </td>
                      <td className="py-3 px-4 tabular-nums">
                        {b.grossTargetStockUnits} ({b.safetyStockUnits} safety)
                      </td>
                      <td className="py-3 px-4 tabular-nums">
                        {b.usableUnreservedUnits}
                      </td>
                      <td className="py-3 px-4 tabular-nums">
                        {b.confirmedIncomingUnits}
                      </td>
                      <td className="py-3 px-4 tabular-nums">
                        {b.approvedInboundTransferUnits}
                      </td>
                      <td className="py-3 px-4 tabular-nums font-semibold">
                        <span
                          className={
                            recommendation.recommendedOrderUnits > 0
                              ? "text-[var(--mnx-warning-text)]"
                              : "text-[var(--mnx-positive-text)]"
                          }
                        >
                          {recommendation.recommendedOrderUnits} {medicine.unit}s
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-lg overflow-x-auto">
            <table className="w-full text-left text-[13.5px]">
              <thead className="bg-[var(--mnx-surface-secondary)] text-[var(--mnx-text-secondary)] border-b border-[var(--mnx-border)]">
                <tr>
                  <th className="py-3 px-4 font-medium">Supplier</th>
                  <th className="py-3 px-4 font-medium">Destination &amp; Medicine</th>
                  <th className="py-3 px-4 font-medium">Quantity</th>
                  <th className="py-3 px-4 font-medium">Expected Arrival</th>
                  <th className="py-3 px-4 font-medium">Confidence / Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--mnx-border)]">
                {state.incomingShipments.map((s) => {
                  const fac = state.facilities.find((f) => f.id === s.facilityId);
                  const med = state.medicines.find((m) => m.id === s.medicineId);
                  return (
                    <tr key={s.id} className="hover:bg-[var(--mnx-surface-secondary)]">
                      <td className="py-3 px-4 font-medium text-[var(--mnx-text-primary)]">
                        {s.supplierName}
                      </td>
                      <td className="py-3 px-4">
                        <div>{med?.name}</div>
                        <div className="text-[12.5px] text-[var(--mnx-text-secondary)]">
                          {fac?.name}
                        </div>
                      </td>
                      <td className="py-3 px-4 tabular-nums font-medium">
                        {s.quantity} {med?.unit}s
                      </td>
                      <td className="py-3 px-4 tabular-nums text-[var(--mnx-text-secondary)]">
                        {s.expectedArrivalIso.replace("T", " ").slice(0, 16)}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded border text-[12px] font-medium capitalize ${
                            s.confidence === "confirmed"
                              ? "bg-[var(--mnx-positive-soft)] border-[var(--mnx-positive-border)] text-[var(--mnx-positive-text)]"
                              : "bg-[var(--mnx-warning-soft)] border-[var(--mnx-warning-border)] text-[var(--mnx-warning-text)]"
                          }`}
                        >
                          {s.confidence} · {s.status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  // 6. RISK CALENDAR
  return (
    <RiskCalendarView
      state={state}
      extraEvents={extraCalendarEvents}
      onNavigateWorkspace={onNavigateWorkspace}
    />
  );
}
