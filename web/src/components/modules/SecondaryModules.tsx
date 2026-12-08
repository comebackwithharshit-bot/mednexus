"use client";

import { useMemo, useState } from "react";
import { analyzeMedicineExpiry } from "@/domain/expiry";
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
import { NetworkMapCanvas } from "../command-centre/NetworkMapCanvas";
import type { NavModuleId, OperatingMode } from "../types";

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
  readonly onOpenEmergencyCentre: (
    facilityId: FacilityId,
    medicineId: MedicineId
  ) => void;
  readonly onOpenPassport: (facilityId: FacilityId, medicineId: MedicineId) => void;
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
            className={`px-3.5 py-2.5 text-[13.5px] font-medium border-b-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)] ${
              isCurrent
                ? "border-[var(--mnx-primary)] text-[var(--mnx-primary)]"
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
  onOpenEmergencyCentre,
  onOpenPassport,
  onCreatePreventiveProposal,
  onOpenApprovalConfirm,
  onReserveTransfer,
  onDispatchTransfer,
  onConfirmReceipt,
  onReconcileTransfer,
  onCancelTransfer,
}: SecondaryWorkspaceProps) {
  const [subTabByModule, setSubTabByModule] = useState<Record<string, string>>(
    {}
  );
  const [searchTerm, setSearchTerm] = useState("");
  const [passportFacId, setPassportFacId] =
    useState<FacilityId>(activeFacilityId);
  const [passportMedId, setPassportMedId] = useState<MedicineId>(
    activeMedicine.id
  );

  const defaultTab =
    module === "hospital-network"
      ? "map"
      : module === "medicine-inventory"
        ? "stock-levels"
        : module === "predictive-intelligence"
          ? "forecasts"
          : module === "transfers"
            ? "requests"
            : module === "procurement"
              ? "recommendations"
              : "upcoming-risks";

  const activeTab =
    subTabByModule[module] ?? initialSubTab ?? defaultTab;

  const setActiveTab = (tabId: string) =>
    setSubTabByModule((prev) => ({ ...prev, [module]: tabId }));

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
        rows.push({ facility, medicine, assessment });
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

  const q = searchTerm.trim().toLowerCase();

  // 1. HOSPITAL NETWORK
  if (module === "hospital-network") {
    return (
      <div className="p-4 sm:p-6 lg:p-8 max-w-[1480px] w-full mx-auto space-y-5">
        <div>
          <h1 className="text-[26px] lg:text-[28px] font-semibold tracking-[-0.02em] text-[var(--mnx-text-primary)]">
            Hospital Network
          </h1>
          <p className="text-[14px] text-[var(--mnx-text-secondary)] mt-1">
            Geographic schematic, facility capabilities, and live medicine availability across five Navi Mumbai hospitals.
          </p>
        </div>

        <SubTabBar
          label="Hospital network views"
          active={activeTab}
          onChange={setActiveTab}
          tabs={[
            { id: "map", label: "Map" },
            { id: "facilities", label: "Facilities" },
            { id: "availability", label: "Availability" },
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
            onOpenFacilityDetails={(facId) =>
              onOpenPassport(facId, activeMedicine.id)
            }
            heightClass="h-[430px] lg:h-[490px]"
          />
        )}

        {activeTab === "facilities" && (
          <div className="bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-lg overflow-x-auto">
            <table className="w-full text-left text-[13.5px]">
              <thead className="bg-[var(--mnx-surface-secondary)] text-[var(--mnx-text-secondary)] border-b border-[var(--mnx-border)]">
                <tr>
                  <th className="py-3 px-4 font-medium">Hospital</th>
                  <th className="py-3 px-4 font-medium">Storage</th>
                  <th className="py-3 px-4 font-medium">Available Stock</th>
                  <th className="py-3 px-4 font-medium">Reserved</th>
                  <th className="py-3 px-4 font-medium">Shortage Alerts</th>
                  <th className="py-3 px-4 font-medium">Coordinator (Sim.)</th>
                  <th className="py-3 px-4 font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--mnx-border)]">
                {state.facilities.map((fac) => {
                  const facRows = stockoutRows.filter(
                    (r) => r.facility.id === fac.id
                  );
                  const usable = facRows.reduce(
                    (s, r) => s + r.assessment.usableUnreservedUnits,
                    0
                  );
                  const reserved = facRows.reduce(
                    (s, r) => s + r.assessment.reservedUnits,
                    0
                  );
                  const critical = facRows.filter(
                    (r) => r.assessment.severity === "critical"
                  ).length;

                  return (
                    <tr key={fac.id} className="hover:bg-[var(--mnx-surface-secondary)]">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[var(--mnx-text-primary)]">
                          {fac.name}
                        </div>
                        <div className="text-[12px] text-[var(--mnx-text-muted)]">
                          {fac.zone} · <span className="font-mono">{fac.code}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 capitalize text-[var(--mnx-text-secondary)]">
                        {fac.storageCapabilities.join(", ")}
                      </td>
                      <td className="py-3 px-4 font-semibold tabular-nums text-[var(--mnx-text-primary)]">
                        {usable}
                      </td>
                      <td className="py-3 px-4 tabular-nums text-[var(--mnx-text-secondary)]">
                        {reserved}
                      </td>
                      <td className="py-3 px-4 tabular-nums">
                        <span
                          className={
                            critical > 0
                              ? "font-semibold text-[var(--mnx-critical-text)]"
                              : "text-[var(--mnx-positive-text)]"
                          }
                        >
                          {critical}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-[13px] text-[var(--mnx-text-secondary)]">
                        <div>{fac.contact.coordinatorName}</div>
                        <div className="text-[12px] text-[var(--mnx-text-muted)]">
                          {fac.contact.pharmacyDeskPhone}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenEmergencyCentre(fac.id, activeMedicine.id)
                          }
                          className="px-3 py-1.5 rounded-md bg-[var(--mnx-primary)] hover:bg-[var(--mnx-primary-hover)] text-[var(--mnx-on-primary)] text-[12.5px] font-medium"
                        >
                          Open Emergency Triage
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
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
                              className="font-medium text-[var(--mnx-primary)] hover:underline"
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

  // 2. MEDICINE INVENTORY (integrates Expiry Watch!)
  if (module === "medicine-inventory") {
    const filteredBatches = state.batches.filter((b) => {
      if (!q) return true;
      const med = state.medicines.find((m) => m.id === b.medicineId);
      const fac = state.facilities.find((f) => f.id === b.facilityId);
      return (
        med?.name.toLowerCase().includes(q) ||
        fac?.name.toLowerCase().includes(q) ||
        b.lotNumber.toLowerCase().includes(q)
      );
    });

    const pFacility =
      state.facilities.find((f) => f.id === passportFacId) ??
      state.facilities[0];
    const pMedicine =
      state.medicines.find((m) => m.id === passportMedId) ??
      state.medicines[0];
    const pHistory = state.consumptionHistories.find(
      (h) => h.facilityId === pFacility.id && h.medicineId === pMedicine.id
    );
    const pStockout = assessStockoutRisk({
      facilityId: pFacility.id,
      medicineId: pMedicine.id,
      batches: state.batches,
      policy: state.policies.find(
        (p) => p.facilityId === pFacility.id && p.medicineId === pMedicine.id
      ),
      consumptionHistory: pHistory,
      incomingShipments: state.incomingShipments,
      evaluatedAtIso: state.simulationClockIso,
    });
    const pExpiry = analyzeMedicineExpiry({
      facilityId: pFacility.id,
      medicine: pMedicine,
      batches: state.batches,
      averageDailyConsumption: pStockout.averageDailyConsumption,
      evaluatedAtIso: state.simulationClockIso,
    });

    return (
      <div className="p-4 sm:p-6 lg:p-8 max-w-[1480px] w-full mx-auto space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-[26px] lg:text-[28px] font-semibold tracking-[-0.02em] text-[var(--mnx-text-primary)]">
              Medicine Inventory
            </h1>
            <p className="text-[14px] text-[var(--mnx-text-secondary)] mt-1">
              Batch-level available stock, Medicine Passports, and expiry tracking across 10 simulated SKUs.
            </p>
          </div>
          <div>
            <label htmlFor="inv-search-input" className="sr-only">
              Filter inventory
            </label>
            <input
              id="inv-search-input"
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter by medicine, lot, or hospital…"
              className="h-9 w-64 px-3 rounded-md bg-[var(--mnx-surface)] border border-[var(--mnx-border)] text-[13.5px] text-[var(--mnx-text-primary)] placeholder:text-[var(--mnx-text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--mnx-focus)]"
            />
          </div>
        </div>

        <SubTabBar
          label="Medicine inventory sections"
          active={activeTab}
          onChange={setActiveTab}
          tabs={[
            { id: "stock-levels", label: "Stock Levels" },
            { id: "passports", label: "Medicine Passports" },
            { id: "batch-expiry", label: "Batch Expiry" },
          ]}
        />

        {activeTab === "stock-levels" && (
          <div className="bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-lg overflow-x-auto">
            <table className="w-full text-left text-[13.5px]">
              <thead className="bg-[var(--mnx-surface-secondary)] text-[var(--mnx-text-secondary)] border-b border-[var(--mnx-border)]">
                <tr>
                  <th className="py-3 px-4 font-medium">Medicine</th>
                  <th className="py-3 px-4 font-medium">Hospital</th>
                  <th className="py-3 px-4 font-medium">Lot Number</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium">Available / Total</th>
                  <th className="py-3 px-4 font-medium">Reserved</th>
                  <th className="py-3 px-4 font-medium">Expiry Date</th>
                  <th className="py-3 px-4 font-medium">Passport</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--mnx-border)]">
                {filteredBatches.map((batch) => {
                  const med = state.medicines.find((m) => m.id === batch.medicineId)!;
                  const fac = state.facilities.find((f) => f.id === batch.facilityId)!;
                  const avail = Math.max(0, batch.quantity - batch.reservedQuantity);
                  return (
                    <tr key={batch.id} className="hover:bg-[var(--mnx-surface-secondary)]">
                      <td className="py-3 px-4">
                        <div className="font-medium text-[var(--mnx-text-primary)]">
                          {med.name}
                        </div>
                        <div className="text-[12px] text-[var(--mnx-text-muted)]">
                          {med.strength} · {med.storageRequirement}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-[var(--mnx-text-secondary)]">
                        {fac.name}
                      </td>
                      <td className="py-3 px-4 font-mono text-[12px] text-[var(--mnx-text-primary)]">
                        {batch.lotNumber}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded border text-[12px] font-medium capitalize ${
                            batch.status === "usable"
                              ? "bg-[var(--mnx-positive-soft)] border-[var(--mnx-positive-border)] text-[var(--mnx-positive-text)]"
                              : batch.status === "quarantined"
                                ? "bg-[var(--mnx-warning-soft)] border-[var(--mnx-warning-border)] text-[var(--mnx-warning-text)]"
                                : "bg-[var(--mnx-critical-soft)] border-[var(--mnx-critical-border)] text-[var(--mnx-critical-text)]"
                          }`}
                        >
                          {batch.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 tabular-nums font-medium text-[var(--mnx-text-primary)]">
                        {avail} / {batch.quantity} {med.unit}s
                      </td>
                      <td className="py-3 px-4 tabular-nums text-[var(--mnx-text-secondary)]">
                        {batch.reservedQuantity}
                      </td>
                      <td className="py-3 px-4 tabular-nums text-[var(--mnx-text-secondary)]">
                        {batch.expiryDateIso.slice(0, 10)}
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => onOpenPassport(fac.id, med.id)}
                          className="text-[13px] font-medium text-[var(--mnx-primary)] hover:underline"
                        >
                          Open Passport
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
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
                  value={pFacility.id}
                  onChange={(e) => setPassportFacId(e.target.value)}
                  className="h-9 px-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[13.5px] text-[var(--mnx-text-primary)]"
                >
                  {state.facilities.map((f) => (
                    <option key={f.id} value={f.id} className="bg-[var(--mnx-surface)]">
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
                  value={pMedicine.id}
                  onChange={(e) => setPassportMedId(e.target.value)}
                  className="h-9 px-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[13.5px] text-[var(--mnx-text-primary)]"
                >
                  {state.medicines.map((m) => (
                    <option key={m.id} value={m.id} className="bg-[var(--mnx-surface)]">
                      {m.name} ({m.strength})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)]">
                <div className="text-[12px] text-[var(--mnx-text-secondary)]">
                  Available stock
                </div>
                <div className="text-[22px] font-semibold tabular-nums text-[var(--mnx-text-primary)]">
                  {pStockout.usableUnreservedUnits} {pMedicine.unit}s
                </div>
              </div>
              <div className="p-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)]">
                <div className="text-[12px] text-[var(--mnx-text-secondary)]">
                  Reserved stock
                </div>
                <div className="text-[22px] font-semibold tabular-nums text-[var(--mnx-text-primary)]">
                  {pStockout.reservedUnits} {pMedicine.unit}s
                </div>
              </div>
              <div className="p-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)]">
                <div className="text-[12px] text-[var(--mnx-text-secondary)]">
                  Excluded (exp./quar.)
                </div>
                <div className="text-[22px] font-semibold tabular-nums text-[var(--mnx-critical-text)]">
                  {pStockout.expiredExcludedUnits +
                    pStockout.quarantinedExcludedUnits}
                </div>
              </div>
              <div className="p-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)]">
                <div className="text-[12px] text-[var(--mnx-text-secondary)]">
                  Avg daily consumption
                </div>
                <div className="text-[22px] font-semibold tabular-nums text-[var(--mnx-text-primary)]">
                  {pStockout.averageDailyConsumption}/day
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-[14px] font-semibold text-[var(--mnx-text-primary)]">
                Batches (First Expiry, First Out Order)
              </div>
              {pExpiry.fefoBatches.length === 0 &&
              pExpiry.excludedBatches.length === 0 ? (
                <p className="text-[13.5px] text-[var(--mnx-text-secondary)]">
                  No batches held for {pMedicine.name} at {pFacility.name}.
                </p>
              ) : (
                <div className="border border-[var(--mnx-border)] rounded-md overflow-hidden">
                  <table className="w-full text-left text-[13px]">
                    <thead className="bg-[var(--mnx-surface-secondary)] text-[var(--mnx-text-secondary)] border-b border-[var(--mnx-border)]">
                      <tr>
                        <th className="py-2 px-3 font-medium">Lot</th>
                        <th className="py-2 px-3 font-medium">Available</th>
                        <th className="py-2 px-3 font-medium">Days Left</th>
                        <th className="py-2 px-3 font-medium">Classification</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--mnx-border)]">
                      {[...pExpiry.fefoBatches, ...pExpiry.excludedBatches].map(
                        (b) => (
                          <tr key={b.batchId}>
                            <td className="py-2 px-3 font-mono text-[12px]">
                              {b.lotNumber}
                            </td>
                            <td className="py-2 px-3 tabular-nums">
                              {b.excludedFromUse ? 0 : b.unreservedQuantity} (
                              {b.totalQuantity} total)
                            </td>
                            <td className="py-2 px-3 tabular-nums">
                              {Math.round(b.daysRemaining)} days
                            </td>
                            <td className="py-2 px-3 capitalize">
                              {b.excludedFromUse
                                ? b.status
                                : b.riskClassification.replace("_", " ")}
                            </td>
                          </tr>
                        )
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === "batch-expiry" && (
          <div className="bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-lg overflow-x-auto">
            <table className="w-full text-left text-[13.5px]">
              <thead className="bg-[var(--mnx-surface-secondary)] text-[var(--mnx-text-secondary)] border-b border-[var(--mnx-border)]">
                <tr>
                  <th className="py-3 px-4 font-medium">Medicine &amp; Hospital</th>
                  <th className="py-3 px-4 font-medium">Earliest Usable Lot</th>
                  <th className="py-3 px-4 font-medium">Excluded (Exp./Quar.)</th>
                  <th className="py-3 px-4 font-medium">Est. Expiring Unused</th>
                  <th className="py-3 px-4 font-medium">Preventive Transfer Eligible</th>
                  <th className="py-3 px-4 font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--mnx-border)]">
                {expiryReports.map(({ facility, medicine, report }) => {
                  const first = report.fefoBatches[0];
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
                      <td className="py-3 px-4 tabular-nums text-[var(--mnx-text-primary)]">
                        {first ? (
                          <span>
                            <span className="font-mono text-[12px]">
                              {first.lotNumber}
                            </span>{" "}
                            · {Math.round(first.daysRemaining)} days left
                          </span>
                        ) : (
                          "None usable"
                        )}
                      </td>
                      <td className="py-3 px-4 tabular-nums text-[var(--mnx-critical-text)]">
                        {report.expiredExcludedUnits +
                          report.quarantinedExcludedUnits}
                      </td>
                      <td className="py-3 px-4 tabular-nums font-medium text-[var(--mnx-warning-text)]">
                        {report.estimatedUnitsExpiringBeforeConsumption}
                      </td>
                      <td className="py-3 px-4 tabular-nums text-[var(--mnx-positive-text)]">
                        {report.preventiveRedistributionEligibleUnits}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenPassport(facility.id, medicine.id)}
                            className="text-[13px] font-medium text-[var(--mnx-primary)] hover:underline"
                          >
                            Batches
                          </button>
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
                                className="px-2.5 py-1 rounded bg-[var(--mnx-warning-soft)] border border-[var(--mnx-warning-border)] text-[var(--mnx-warning-text)] text-[12px] font-medium"
                              >
                                Propose Preventive Transfer
                              </button>
                            )}
                        </div>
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

  // 3. PREDICTIVE INTELLIGENCE (integrates Stockout Forecasts, Expiry Intelligence, Recommendations + Mode switch)
  if (module === "predictive-intelligence") {
    return (
      <div className="p-4 sm:p-6 lg:p-8 max-w-[1480px] w-full mx-auto space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[26px] lg:text-[28px] font-semibold tracking-[-0.02em] text-[var(--mnx-text-primary)]">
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
                      {assessment.averageDailyConsumption}/day
                    </td>
                    <td className="py-3 px-4 tabular-nums">
                      {assessment.estimatedHoursUntilStockout !== null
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
                        className="text-[13px] font-medium text-[var(--mnx-primary)] hover:underline"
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
                      className="text-[12.5px] font-medium text-[var(--mnx-primary)] hover:underline"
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
                  Clears 40-vial immediate shortage within 30 min simulated arrival (25m transit + 5m prep) while keeping 20 protected safety stock and 20 surplus at Nerul.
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
            <h1 className="text-[26px] lg:text-[28px] font-semibold tracking-[-0.02em] text-[var(--mnx-text-primary)]">
              Transfers &amp; Audit Trail
            </h1>
            <p className="text-[14px] text-[var(--mnx-text-secondary)] mt-1">
              Human-authorized inter-hospital transfer requests, reservations, simulated dispatches, and inventory reconciliation.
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
                              onClick={() => onOpenApprovalConfirm(t.id)}
                              className="px-2.5 py-1 rounded bg-[var(--mnx-primary)] text-[var(--mnx-on-primary)] text-[12px] font-medium"
                            >
                              Approve
                            </button>
                          )}
                          {t.status === "APPROVED" && (
                            <button
                              type="button"
                              onClick={() => onReserveTransfer(t.id)}
                              className="px-2.5 py-1 rounded bg-[var(--mnx-primary)] text-[var(--mnx-on-primary)] text-[12px] font-medium"
                            >
                              Reserve Stock
                            </button>
                          )}
                          {t.status === "RESERVED" && (
                            <button
                              type="button"
                              onClick={() => onDispatchTransfer(t.id)}
                              className="px-2.5 py-1 rounded bg-[var(--mnx-primary)] text-[var(--mnx-on-primary)] text-[12px] font-medium"
                            >
                              Simulate Dispatch
                            </button>
                          )}
                          {t.status === "DISPATCHED" && (
                            <button
                              type="button"
                              onClick={() => onConfirmReceipt(t.id)}
                              className="px-2.5 py-1 rounded bg-[var(--mnx-positive)] text-[#FFFFFF] text-[12px] font-medium"
                            >
                              Confirm Receipt
                            </button>
                          )}
                          {t.status === "RECEIVED" && (
                            <button
                              type="button"
                              onClick={() => onReconcileTransfer(t.id)}
                              className="px-2.5 py-1 rounded bg-[var(--mnx-positive)] text-[#FFFFFF] text-[12px] font-medium"
                            >
                              Reconcile
                            </button>
                          )}
                          {(t.status === "PROPOSED" ||
                            t.status === "APPROVED" ||
                            t.status === "RESERVED") && (
                            <button
                              type="button"
                              onClick={() =>
                                onCancelTransfer(
                                  t.id,
                                  "Cancelled from Transfers workspace"
                                )
                              }
                              className="px-2.5 py-1 rounded bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[var(--mnx-text-secondary)] text-[12px]"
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
          <h1 className="text-[26px] lg:text-[28px] font-semibold tracking-[-0.02em] text-[var(--mnx-text-primary)]">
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
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1480px] w-full mx-auto space-y-5">
      <div>
        <h1 className="text-[26px] lg:text-[28px] font-semibold tracking-[-0.02em] text-[var(--mnx-text-primary)]">
          Risk Calendar
        </h1>
        <p className="text-[14px] text-[var(--mnx-text-secondary)] mt-1">
          Chronological schedule of upcoming stock risks, supplier deliveries, and operational events.
        </p>
      </div>

      <SubTabBar
        label="Risk calendar sections"
        active={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: "upcoming-risks", label: "Upcoming Risks" },
          { id: "deliveries", label: "Deliveries" },
          { id: "operational-events", label: "Operational Events" },
        ]}
      />

      {activeTab === "upcoming-risks" && (
        <div className="space-y-3">
          <div className="p-4 rounded-lg bg-[var(--mnx-critical-soft)] border border-[var(--mnx-critical-border)] flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[12px] font-semibold text-[var(--mnx-critical-text)]">
                2026-12-08 · 03:00 AM – 04:00 AM (60 min window)
              </div>
              <div className="text-[15px] font-semibold text-[var(--mnx-text-primary)]">
                Hospital A — Vashi: Medicine X (40 additional vials needed)
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenEmergencyCentre("hosp-a-vashi", "med-x")}
              className="px-3.5 py-2 rounded-md bg-[var(--mnx-critical)] text-[#FFFFFF] text-[13px] font-medium"
            >
              Open Emergency Centre
            </button>
          </div>

          {expiryReports
            .filter((e) => e.report.nearExpiryUnreservedUnits > 0)
            .map(({ facility, medicine, report }) => (
              <div
                key={`cal-${facility.id}-${medicine.id}`}
                className="p-4 rounded-lg bg-[var(--mnx-warning-soft)] border border-[var(--mnx-warning-border)] flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <div className="text-[12px] font-semibold text-[var(--mnx-warning-text)]">
                    {report.fefoBatches[0]?.expiryDateIso.slice(0, 10)} ·{" "}
                    {Math.round(report.fefoBatches[0]?.daysRemaining ?? 0)} days remaining
                  </div>
                  <div className="text-[15px] font-semibold text-[var(--mnx-text-primary)]">
                    {facility.name}: {medicine.name} ({report.nearExpiryUnreservedUnits}{" "}
                    {medicine.unit}s near expiry)
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenPassport(facility.id, medicine.id)}
                  className="px-3 py-1.5 rounded-md bg-[var(--mnx-surface)] border border-[var(--mnx-warning-border)] text-[var(--mnx-warning-text)] text-[13px] font-medium"
                >
                  Inspect Batches
                </button>
              </div>
            ))}
        </div>
      )}

      {activeTab === "deliveries" && (
        <div className="space-y-3">
          {state.incomingShipments.map((s) => {
            const fac = state.facilities.find((f) => f.id === s.facilityId);
            const med = state.medicines.find((m) => m.id === s.medicineId);
            return (
              <div
                key={s.id}
                className="p-4 rounded-lg bg-[var(--mnx-surface)] border border-[var(--mnx-border)] flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <div className="text-[12px] text-[var(--mnx-text-muted)]">
                    {s.expectedArrivalIso.replace("T", " ").slice(0, 16)} ·{" "}
                    {s.supplierName}
                  </div>
                  <div className="text-[15px] font-semibold text-[var(--mnx-text-primary)]">
                    {fac?.name}: +{s.quantity} {med?.unit}s {med?.name}
                  </div>
                </div>
                <span className="px-2.5 py-0.5 rounded border border-[var(--mnx-border)] bg-[var(--mnx-surface-secondary)] text-[12px] font-medium capitalize">
                  {s.confidence} · {s.status}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {activeTab === "operational-events" && (
        <div className="bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-lg divide-y divide-[var(--mnx-border)]">
          {[...state.auditEvents].reverse().map((ev) => (
            <div
              key={ev.id}
              className="p-4 flex flex-wrap items-center justify-between gap-2 text-[13.5px]"
            >
              <div>
                <div className="font-medium text-[var(--mnx-text-primary)]">
                  {ev.note}
                </div>
                <div className="text-[12px] text-[var(--mnx-text-muted)]">
                  {ev.actor} · {ev.action}
                </div>
              </div>
              <span className="font-mono text-[12px] tabular-nums text-[var(--mnx-text-muted)]">
                {ev.timestampIso.slice(11, 16)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
