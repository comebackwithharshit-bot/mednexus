"use client";

import { useMemo, useState } from "react";
import { evaluateRedistributionOptions } from "@/domain/redistribution";
import { assessStockoutRisk } from "@/domain/stockout";
import type {
  FacilityId,
  MedicineId,
  SimulationNetworkState,
  TransferProposal,
  TransferStatus,
} from "@/domain/types";
import type { EmergencyRequestRecord } from "@/lib/supabase/repository";
import { WarningIcon } from "../icons/MedicalIcons";

interface EmergencyCentreWorkspaceProps {
  readonly state: SimulationNetworkState;
  readonly activeFacilityId: FacilityId;
  readonly activeMedicineId: MedicineId;
  readonly onChangeFacility: (facilityId: FacilityId) => void;
  readonly onChangeMedicine: (medicineId: MedicineId) => void;
  readonly selectedDonorId: FacilityId | null;
  readonly onSelectDonor: (facilityId: FacilityId) => void;
  readonly activeTransfer: TransferProposal | null;
  readonly sosActive: boolean;
  readonly onOpenSosModal: () => void;
  readonly workflowError: string | null;
  readonly onClearWorkflowError: () => void;
  readonly onCreateProposal: (donorId: FacilityId, units: number) => void;
  readonly onOpenApprovalConfirm: (transferId: string) => void;
  readonly onReserveTransfer: (transferId: string) => void;
  readonly onDispatchTransfer: (transferId: string) => void;
  readonly onConfirmReceipt: (transferId: string) => void;
  readonly onReconcileTransfer: (transferId: string) => void;
  readonly onRejectTransfer: (transferId: string, reason: string) => void;
  readonly onCancelTransfer: (transferId: string, reason: string) => void;
  readonly onOpenPassport: (facilityId: FacilityId, medicineId: MedicineId) => void;
  readonly onOpenContacts: () => void;
  readonly isConnectedMode?: boolean;
  readonly transferBusy?: boolean;
  readonly emergencyRequests?: readonly EmergencyRequestRecord[];
  readonly onOpenPersistentEmergencyRequest?: (
    facilityId: FacilityId,
    medicineId: MedicineId,
    requestedUnits: number,
    deadlineMinutes: number
  ) => Promise<void>;
}

const WORKFLOW_STEPS: readonly {
  readonly status: TransferStatus;
  readonly label: string;
  readonly description: string;
}[] = [
  {
    status: "PROPOSED",
    label: "1. Proposal Created",
    description: "Recommended transfer awaiting human review",
  },
  {
    status: "APPROVED",
    label: "2. Human Approval",
    description: "Authorized approver sign-off recorded",
  },
  {
    status: "RESERVED",
    label: "3. Stock Reserved",
    description: "FEFO donor batches locked for transfer",
  },
  {
    status: "DISPATCHED",
    label: "4. Simulated Dispatch",
    description: "Donor inventory reduced; units in transit",
  },
  {
    status: "RECEIVED",
    label: "5. Receipt Confirmed",
    description: "Recipient inventory increased on arrival",
  },
  {
    status: "RECONCILED",
    label: "6. Reconciled",
    description: "Loop closed and forecasts updated",
  },
];

export function EmergencyCentreWorkspace({
  state,
  activeFacilityId,
  activeMedicineId,
  onChangeFacility,
  onChangeMedicine,
  selectedDonorId,
  onSelectDonor,
  activeTransfer,
  sosActive,
  onOpenSosModal,
  workflowError,
  onClearWorkflowError,
  onCreateProposal,
  onOpenApprovalConfirm,
  onReserveTransfer,
  onDispatchTransfer,
  onConfirmReceipt,
  onReconcileTransfer,
  onRejectTransfer,
  onCancelTransfer,
  onOpenPassport,
  onOpenContacts,
  isConnectedMode = false,
  transferBusy = false,
  emergencyRequests = [],
  onOpenPersistentEmergencyRequest,
}: EmergencyCentreWorkspaceProps) {
  const facility =
    state.facilities.find((f) => f.id === activeFacilityId) ??
    state.facilities[0];
  const medicine =
    state.medicines.find((m) => m.id === activeMedicineId) ??
    state.medicines[0];

  const basePolicy = state.policies.find(
    (p) => p.facilityId === facility.id && p.medicineId === medicine.id
  );
  const history = state.consumptionHistories.find(
    (h) => h.facilityId === facility.id && h.medicineId === medicine.id
  );

  // Guided request controls (keyed override per facility+medicine or policy default)
  const [customReqOverride, setCustomReqOverride] = useState<{
    key: string;
    units: number;
  } | null>(null);
  const [deadlineMinutes, setDeadlineMinutes] = useState<number>(60);
  const [editingTransferQty, setEditingTransferQty] = useState(false);
  const [transferQtyInput, setTransferQtyInput] = useState("40");
  const [qtyError, setQtyError] = useState<string | null>(null);
  const [showRationale, setShowRationale] = useState(false);
  const [closurePrompt, setClosurePrompt] = useState(false);
  const [closureReason, setClosureReason] = useState(
    "Selected alternative donor or revised quantity."
  );

  const pairKey = `${facility.id}:${medicine.id}`;
  const requiredUnits =
    customReqOverride && customReqOverride.key === pairKey
      ? customReqOverride.units
      : basePolicy?.immediateRequirementUnits ?? 50;

  const effectivePolicy = useMemo(
    () => ({
      facilityId: facility.id,
      medicineId: medicine.id,
      safetyStockUnits: basePolicy?.safetyStockUnits ?? 15,
      immediateRequirementUnits: requiredUnits,
      supplierLeadTimeDays: basePolicy?.supplierLeadTimeDays ?? 3,
      planningPeriodDays: basePolicy?.planningPeriodDays ?? 7,
      isSimulated: true as const,
    }),
    [facility.id, medicine.id, basePolicy, requiredUnits]
  );

  const stockout = useMemo(
    () =>
      assessStockoutRisk({
        facilityId: facility.id,
        medicineId: medicine.id,
        batches: state.batches,
        policy: effectivePolicy,
        consumptionHistory: history,
        incomingShipments: state.incomingShipments,
        evaluatedAtIso: state.simulationClockIso,
      }),
    [
      facility.id,
      medicine.id,
      state.batches,
      effectivePolicy,
      history,
      state.incomingShipments,
      state.simulationClockIso,
    ]
  );

  const shortfallUnits = stockout.immediateDeficitUnits;

  const redistribution = useMemo(
    () =>
      evaluateRedistributionOptions({
        recipientFacilityId: facility.id,
        medicine,
        requiredUnits: shortfallUnits,
        deliveryDeadlineMinutes: deadlineMinutes,
        facilities: state.facilities,
        batches: state.batches,
        policies: state.policies,
        transportEstimates: state.transportEstimates,
        evaluatedAtIso: state.simulationClockIso,
      }),
    [
      facility.id,
      medicine,
      shortfallUnits,
      deadlineMinutes,
      state.facilities,
      state.batches,
      state.policies,
      state.transportEstimates,
      state.simulationClockIso,
    ]
  );

  const selectedCandidate =
    redistribution.rankedCandidates.find(
      (c) => c.donorFacility.id === selectedDonorId
    ) ??
    redistribution.recommendedDonor ??
    null;

  const activeTransferMatchesDonor =
    activeTransfer !== null &&
    selectedCandidate !== null &&
    activeTransfer.fromFacilityId === selectedCandidate.donorFacility.id;

  const proposedUnits = activeTransfer
    ? activeTransfer.requestedUnits
    : selectedCandidate?.recommendedTransferUnits ?? 0;

  const activeStageIdx = activeTransfer
    ? WORKFLOW_STEPS.findIndex((s) => s.status === activeTransfer.status)
    : -1;

  const handleApplyCustomQty = () => {
    if (!selectedCandidate || !selectedCandidate.eligible) {
      setQtyError("Select an eligible donor with available transferable stock.");
      return;
    }
    const parsed = Number.parseInt(transferQtyInput, 10);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      setQtyError("Enter a positive whole number.");
      return;
    }
    if (parsed > selectedCandidate.eligibleTransferableUnits) {
      setQtyError(
        `Maximum available for transfer from ${selectedCandidate.donorFacility.name} is ${selectedCandidate.eligibleTransferableUnits} ${medicine.unit}s.`
      );
      return;
    }
    setQtyError(null);
    setEditingTransferQty(false);
    onCreateProposal(selectedCandidate.donorFacility.id, parsed);
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1480px] w-full mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5 mb-1">
            <h1 className="font-display text-[30px] lg:text-[32px] font-semibold tracking-[-0.025em] text-[var(--mnx-text-primary)] leading-tight">
              Emergency Centre
            </h1>
            <span
              className={`px-2.5 py-0.5 rounded-md text-[12px] font-semibold border ${
                shortfallUnits > 0
                  ? "bg-[var(--mnx-critical-soft)] border-[var(--mnx-critical-border)] text-[var(--mnx-critical-text)]"
                  : "bg-[var(--mnx-positive-soft)] border-[var(--mnx-positive-border)] text-[var(--mnx-positive-text)]"
              }`}
            >
              {shortfallUnits > 0
                ? `${shortfallUnits} ${medicine.unit}s additional needed`
                : "Requirement met"}
            </span>
          </div>
          <p className="text-[14px] text-[var(--mnx-text-secondary)]">
            Guided emergency stock request, ranked donor selection, and human-authorized transfer lifecycle.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenPassport(facility.id, medicine.id)}
            className="h-10 px-3.5 rounded-md bg-[var(--mnx-surface)] hover:bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[13px] font-medium text-[var(--mnx-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
          >
            Medicine Passport
          </button>
          <button
            type="button"
            onClick={onOpenContacts}
            className="h-10 px-3.5 rounded-md bg-[var(--mnx-surface)] hover:bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[13px] font-medium text-[var(--mnx-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
          >
            Pharmacy Contacts
          </button>
          <button
            type="button"
            onClick={onOpenSosModal}
            className={`h-10 px-3.5 rounded-md text-[13px] font-medium inline-flex items-center gap-1.5 border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)] ${
              sosActive
                ? "bg-[var(--mnx-critical-soft)] border-[var(--mnx-critical)] text-[var(--mnx-critical-text)]"
                : "bg-[var(--mnx-surface)] border-[var(--mnx-critical-border)] text-[var(--mnx-critical-text)] hover:bg-[var(--mnx-critical-soft)]"
            }`}
          >
            <WarningIcon className="w-4 h-4" />
            <span>{sosActive ? "SOS Alert Active (Sim.)" : "Broadcast SOS Alert"}</span>
          </button>
        </div>
      </div>

      {/* Two-Column Emergency Triage Layout: Left = Guided Steps 1–4, Right = Sticky Step 5 Authorization & Lifecycle */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_420px] gap-6 items-start">
        <div className="space-y-5">
          {/* Steps 1 & 2: Affected Hospital, Medicine & Required Quantity */}
          <section
            aria-label="Step 1 and Step 2: Affected hospital and medicine request"
            className="bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-lg p-5 space-y-4"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <div className="text-[12px] font-semibold text-[var(--mnx-accent)] mb-1">
                  Step 1 · Affected Hospital
                </div>
                <label
                  htmlFor="sos-facility-select"
                  className="block text-[13.5px] font-medium text-[var(--mnx-text-primary)] mb-1.5"
                >
                  Receiving hospital
                </label>
                <select
                  id="sos-facility-select"
                  value={facility.id}
                  onChange={(e) => onChangeFacility(e.target.value)}
                  className="w-full h-10 px-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[14px] text-[var(--mnx-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--mnx-focus)]"
                >
                  {state.facilities.map((f) => (
                    <option
                      key={f.id}
                      value={f.id}
                      className="bg-[var(--mnx-surface)]"
                    >
                      {f.name} ({f.code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="text-[12px] font-semibold text-[var(--mnx-accent)] mb-1">
                  Step 2 · Medicine &amp; Required Stock
                </div>
                <label
                  htmlFor="sos-medicine-select"
                  className="block text-[13.5px] font-medium text-[var(--mnx-text-primary)] mb-1.5"
                >
                  Medicine requested
                </label>
                <select
                  id="sos-medicine-select"
                  value={medicine.id}
                  onChange={(e) => onChangeMedicine(e.target.value)}
                  className="w-full h-10 px-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[14px] text-[var(--mnx-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--mnx-focus)]"
                >
                  {state.medicines.map((m) => (
                    <option
                      key={m.id}
                      value={m.id}
                      className="bg-[var(--mnx-surface)]"
                    >
                      {m.name} ({m.strength})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[var(--mnx-border)]">
              <div>
                <label
                  htmlFor="sos-required-qty"
                  className="block text-[13px] font-medium text-[var(--mnx-text-secondary)] mb-1"
                >
                  Immediate stock required ({medicine.unit}s)
                </label>
                <input
                  id="sos-required-qty"
                  type="number"
                  min={1}
                  max={500}
                  value={requiredUnits}
                  onChange={(e) => {
                    const val = Number.parseInt(e.target.value, 10);
                    setCustomReqOverride({
                      key: pairKey,
                      units: Number.isNaN(val) ? 0 : Math.max(0, val),
                    });
                  }}
                  className="w-full h-10 px-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[14px] tabular-nums text-[var(--mnx-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--mnx-focus)]"
                />
              </div>

              <div>
                <label
                  htmlFor="sos-deadline-select"
                  className="block text-[13px] font-medium text-[var(--mnx-text-secondary)] mb-1"
                >
                  Delivery deadline window
                </label>
                <select
                  id="sos-deadline-select"
                  value={deadlineMinutes}
                  onChange={(e) =>
                    setDeadlineMinutes(Number.parseInt(e.target.value, 10))
                  }
                  className="w-full h-10 px-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[14px] text-[var(--mnx-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--mnx-focus)]"
                >
                  <option value={35} className="bg-[var(--mnx-surface)]">
                    35 minutes (Strict urgent)
                  </option>
                  <option value={45} className="bg-[var(--mnx-surface)]">
                    45 minutes (Tight window)
                  </option>
                  <option value={60} className="bg-[var(--mnx-surface)]">
                    60 minutes (Standard emergency)
                  </option>
                  <option value={90} className="bg-[var(--mnx-surface)]">
                    90 minutes (Extended window)
                  </option>
                </select>
              </div>
            </div>
          </section>

          {/* Step 3: Current Stock & Calculated Shortfall */}
          <section
            aria-label="Step 3: Current stock and shortfall summary"
            className="bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-lg p-5 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[12px] font-semibold text-[var(--mnx-accent)]">
                  Step 3 · Stock Position &amp; Shortfall
                </div>
                <h2 className="text-[18px] font-semibold text-[var(--mnx-text-primary)]">
                  {medicine.name} at {facility.name}
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-[12.5px] text-[var(--mnx-text-secondary)]">
                  Delivery deadline:{" "}
                  <strong className="text-[var(--mnx-text-primary)] tabular-nums">
                    {deadlineMinutes} min
                  </strong>
                </span>
                {isConnectedMode &&
                  onOpenPersistentEmergencyRequest &&
                  shortfallUnits > 0 && (
                    <button
                      type="button"
                      disabled={transferBusy}
                      onClick={() =>
                        void onOpenPersistentEmergencyRequest(
                          facility.id,
                          medicine.id,
                          shortfallUnits,
                          deadlineMinutes
                        )
                      }
                      className="h-8 px-3 rounded-md bg-[var(--mnx-primary-soft)] hover:bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-primary-border)] text-[12px] font-medium text-[var(--mnx-accent)] disabled:opacity-50"
                    >
                      {transferBusy
                        ? "Saving..."
                        : `Log Emergency Request (${shortfallUnits} ${medicine.unit}s)`}
                    </button>
                  )}
              </div>
            </div>

            {isConnectedMode &&
              emergencyRequests.some(
                (r) =>
                  r.facilityId === facility.id &&
                  r.medicineId === medicine.id &&
                  (r.status === "OPEN" || r.status === "IN_PROGRESS")
              ) && (
                <div className="px-3 py-2 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[12px] text-[var(--mnx-text-secondary)] flex flex-wrap items-center justify-between gap-2">
                  {(() => {
                    const activeReq = emergencyRequests.find(
                      (r) =>
                        r.facilityId === facility.id &&
                        r.medicineId === medicine.id &&
                        (r.status === "OPEN" || r.status === "IN_PROGRESS")
                    )!;
                    return (
                      <>
                        <span>
                          Active DB Emergency Request{" "}
                          <strong className="font-mono text-[var(--mnx-text-primary)]">
                            {activeReq.id}
                          </strong>{" "}
                          ({activeReq.requestedUnits} {medicine.unit}s ·{" "}
                          {activeReq.deliveryDeadlineMinutes}m deadline)
                        </span>
                        <span className="px-2 py-0.5 rounded bg-[var(--mnx-surface)] border border-[var(--mnx-border)] font-mono text-[11px] font-medium text-[var(--mnx-text-primary)]">
                          {activeReq.status}
                        </span>
                      </>
                    );
                  })()}
                </div>
              )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              <div className="p-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)]">
                <div className="text-[12px] text-[var(--mnx-text-secondary)]">
                  Available stock
                </div>
                <div className="text-[24px] font-semibold tabular-nums text-[var(--mnx-text-primary)] mt-0.5">
                  {stockout.usableUnreservedUnits}
                </div>
                <div className="text-[11.5px] text-[var(--mnx-text-muted)]">
                  {medicine.unit}s usable
                </div>
              </div>

              <div className="p-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)]">
                <div className="text-[12px] text-[var(--mnx-text-secondary)]">
                  Required stock
                </div>
                <div className="text-[24px] font-semibold tabular-nums text-[var(--mnx-text-primary)] mt-0.5">
                  {stockout.immediateRequirementUnits}
                </div>
                <div className="text-[11.5px] text-[var(--mnx-text-muted)]">
                  immediate need
                </div>
              </div>

              <div
                className={`p-3 rounded-md border ${
                  shortfallUnits > 0
                    ? "bg-[var(--mnx-critical-soft)] border-[var(--mnx-critical-border)]"
                    : "bg-[var(--mnx-positive-soft)] border-[var(--mnx-positive-border)]"
                }`}
              >
                <div className="text-[12px] text-[var(--mnx-text-secondary)]">
                  Additional needed
                </div>
                <div
                  className={`text-[24px] font-semibold tabular-nums mt-0.5 ${
                    shortfallUnits > 0
                      ? "text-[var(--mnx-critical-text)]"
                      : "text-[var(--mnx-positive-text)]"
                  }`}
                >
                  {shortfallUnits}
                </div>
                <div className="text-[11.5px] text-[var(--mnx-text-muted)]">
                  {shortfallUnits > 0 ? "shortfall to fill" : "no shortfall"}
                </div>
              </div>

              <div className="p-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)]">
                <div className="text-[12px] text-[var(--mnx-text-secondary)]">
                  Excluded stock
                </div>
                <div className="text-[24px] font-semibold tabular-nums text-[var(--mnx-text-primary)] mt-0.5">
                  {stockout.expiredExcludedUnits +
                    stockout.quarantinedExcludedUnits}
                </div>
                <div className="text-[11.5px] text-[var(--mnx-text-muted)]">
                  expired / quarantined
                </div>
              </div>
            </div>
          </section>

          {/* Step 4: Ranked Eligible Donor Options */}
          <section
            aria-label="Step 4: Ranked eligible donor options"
            className="bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-lg overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[var(--mnx-border)] flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[12px] font-semibold text-[var(--mnx-accent)]">
                  Step 4 · Ranked Donor Hospitals
                </div>
                <h2 className="text-[18px] font-semibold text-[var(--mnx-text-primary)]">
                  Eligible Donor Comparison
                </h2>
              </div>
              <span className="text-[12px] text-[var(--mnx-text-muted)]">
                Arrival times are simulated (transit + 5 min prep)
              </span>
            </div>

            <div className="divide-y divide-[var(--mnx-border)]">
              {redistribution.rankedCandidates.map((candidate) => {
                const isSelected =
                  selectedCandidate?.donorFacility.id ===
                  candidate.donorFacility.id;
                const labelText =
                  candidate.fulfillmentTier === "full"
                    ? candidate.rank === 1
                      ? "Recommended donor"
                      : `Alternative donor (Rank ${candidate.rank})`
                    : candidate.fulfillmentTier === "partial"
                      ? `Partial donor (Rank ${candidate.rank})`
                      : "Unavailable";
                const badgeClass =
                  candidate.fulfillmentTier === "full"
                    ? "bg-[var(--mnx-positive-soft)] border-[var(--mnx-positive-border)] text-[var(--mnx-positive-text)]"
                    : candidate.fulfillmentTier === "partial"
                      ? "bg-[var(--mnx-warning-soft)] border-[var(--mnx-warning-border)] text-[var(--mnx-warning-text)]"
                      : "bg-[var(--mnx-surface-secondary)] border-[var(--mnx-border)] text-[var(--mnx-text-muted)]";

                return (
                  <button
                    key={candidate.donorFacility.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onSelectDonor(candidate.donorFacility.id)}
                    className={`w-full text-left p-4 transition-colors duration-150 border-l-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)] ${
                      isSelected
                        ? "bg-[var(--mnx-primary-soft)] border-l-[var(--mnx-primary)]"
                        : "bg-[var(--mnx-surface)] hover:bg-[var(--mnx-surface-secondary)] border-l-transparent"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <span className="text-[15px] font-semibold text-[var(--mnx-text-primary)]">
                        {candidate.donorFacility.name}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded border text-[12px] font-medium ${badgeClass}`}
                      >
                        {labelText}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[13px]">
                      <div>
                        <div className="text-[11.5px] text-[var(--mnx-text-muted)]">
                          Available for transfer
                        </div>
                        <div className="font-semibold tabular-nums text-[var(--mnx-text-primary)]">
                          {candidate.eligibleTransferableUnits} {medicine.unit}s
                        </div>
                      </div>
                      <div>
                        <div className="text-[11.5px] text-[var(--mnx-text-muted)]">
                          Total est. arrival (sim.)
                        </div>
                        <div className="font-semibold tabular-nums text-[var(--mnx-text-primary)]">
                          {candidate.totalSimulatedArrivalMinutes !== null
                            ? `${candidate.totalSimulatedArrivalMinutes} min (${candidate.simulatedTransitMinutes}m + ${candidate.approvalAndPrepMinutes}m)`
                            : "No route"}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11.5px] text-[var(--mnx-text-muted)]">
                          Protected safety stock
                        </div>
                        <div className="font-semibold tabular-nums text-[var(--mnx-text-primary)]">
                          {candidate.safetyStockUnits} {medicine.unit}s
                        </div>
                      </div>
                      <div>
                        <div className="text-[11.5px] text-[var(--mnx-text-muted)]">
                          {candidate.eligible
                            ? "Remaining surplus"
                            : "Constraint status"}
                        </div>
                        <div className="font-medium tabular-nums text-[var(--mnx-text-secondary)]">
                          {candidate.eligible
                            ? `${candidate.postTransferRemainingSurplusAboveSafety} ${medicine.unit}s`
                            : "Does not meet criteria"}
                        </div>
                      </div>
                    </div>

                    {candidate.rejectionReasons.length > 0 && (
                      <p className="mt-2 text-[12.5px] text-[var(--mnx-text-muted)]">
                        {candidate.rejectionReasons[0]}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Sticky Step 5: Transfer Proposal, Human Approval Gate & Vertical Lifecycle Tracker */}
        <aside
          aria-label="Step 5: Transfer proposal and human authorization"
          className="xl:sticky xl:top-[76px] bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-lg overflow-hidden"
        >
          <div className="p-5 border-b border-[var(--mnx-border)] space-y-2">
            <div className="text-[12px] font-semibold text-[var(--mnx-accent)]">
              Step 5 · Proposal &amp; Human Authorization
            </div>
            <h2 className="text-[18px] font-semibold text-[var(--mnx-text-primary)]">
              {selectedCandidate
                ? `${selectedCandidate.donorFacility.name} → ${facility.name}`
                : "Select a donor hospital"}
            </h2>
            <p className="text-[13px] text-[var(--mnx-text-secondary)]">
              {activeTransfer
                ? `Active transfer ${activeTransfer.id} · Status: ${activeTransfer.status}`
                : "No transfer created yet. Stock remains unreserved until approved and reserved."}
            </p>
          </div>

          <div className="p-5 space-y-4" aria-live="polite">
            {workflowError && (
              <div
                role="alert"
                className="p-3 rounded-md bg-[var(--mnx-critical-soft)] border border-[var(--mnx-critical-border)] text-[var(--mnx-critical-text)] text-[13px] flex items-start justify-between gap-2"
              >
                <span>{workflowError}</span>
                <button
                  type="button"
                  onClick={onClearWorkflowError}
                  className="text-[12px] underline shrink-0"
                >
                  Dismiss
                </button>
              </div>
            )}

            {/* Key Decision Summary */}
            <div className="p-3.5 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] space-y-2 text-[13px]">
              <div className="flex justify-between gap-2">
                <span className="text-[var(--mnx-text-secondary)]">
                  Transfer quantity
                </span>
                <span className="font-semibold tabular-nums text-[var(--mnx-text-primary)]">
                  {proposedUnits} {medicine.unit}s
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--mnx-text-secondary)]">
                  Estimated arrival (simulated)
                </span>
                <span className="font-semibold tabular-nums text-[var(--mnx-text-primary)]">
                  {selectedCandidate?.totalSimulatedArrivalMinutes !== null &&
                  selectedCandidate?.totalSimulatedArrivalMinutes !== undefined
                    ? `${selectedCandidate.totalSimulatedArrivalMinutes} minutes`
                    : "—"}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--mnx-text-secondary)]">
                  Human authorization
                </span>
                <span className="font-semibold text-[var(--mnx-text-primary)]">
                  {activeTransfer?.approvedBy
                    ? `Approved (${activeTransfer.approvedBy})`
                    : "Required before reservation"}
                </span>
              </div>
              {activeTransfer && activeTransfer.batchAllocations.length > 0 && (
                <div className="pt-2 border-t border-[var(--mnx-border)] text-[12px] text-[var(--mnx-text-secondary)]">
                  Reserved lots:{" "}
                  <span className="font-mono text-[var(--mnx-text-primary)]">
                    {activeTransfer.batchAllocations
                      .map((b) => `${b.lotNumber} (${b.units})`)
                      .join(", ")}
                  </span>
                </div>
              )}
            </div>

            {/* Expandable Rationale */}
            <div>
              <button
                type="button"
                aria-expanded={showRationale}
                onClick={() => setShowRationale((s) => !s)}
                className="text-[13px] font-medium text-[var(--mnx-accent)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)] rounded"
              >
                {showRationale
                  ? "Hide recommendation rationale"
                  : "View recommendation rationale & constraints"}
              </button>
              {showRationale && selectedCandidate && (
                <div className="mt-2 p-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] space-y-1.5 text-[12.5px] text-[var(--mnx-text-secondary)]">
                  {selectedCandidate.recommendationReasons.map((r) => (
                    <p key={r}>{r}</p>
                  ))}
                  {selectedCandidate.constraintChecks.map((c) => (
                    <div key={c.constraint} className="flex justify-between gap-2">
                      <span>{c.constraint}</span>
                      <span
                        className={
                          c.passed
                            ? "text-[var(--mnx-positive-text)] font-medium"
                            : "text-[var(--mnx-critical-text)] font-medium"
                        }
                      >
                        {c.passed ? "Pass" : "Fail"}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Inline Quantity Editor */}
            {editingTransferQty && (
              <div className="p-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] space-y-2">
                <label
                  htmlFor="ec-modify-qty"
                  className="block text-[12.5px] font-medium text-[var(--mnx-text-primary)]"
                >
                  Transfer quantity ({medicine.unit}s)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="ec-modify-qty"
                    type="number"
                    min={1}
                    max={selectedCandidate?.eligibleTransferableUnits ?? 1}
                    value={transferQtyInput}
                    onChange={(e) => setTransferQtyInput(e.target.value)}
                    className="w-28 h-9 px-2.5 rounded bg-[var(--mnx-surface)] border border-[var(--mnx-border)] tabular-nums text-[13.5px] text-[var(--mnx-text-primary)]"
                  />
                  <button
                    type="button"
                    onClick={handleApplyCustomQty}
                    className="h-9 px-3 rounded bg-[var(--mnx-primary)] text-[var(--mnx-on-primary)] text-[13px] font-medium"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingTransferQty(false)}
                    className="h-9 px-3 rounded bg-[var(--mnx-surface)] border border-[var(--mnx-border)] text-[13px] text-[var(--mnx-text-secondary)]"
                  >
                    Cancel
                  </button>
                </div>
                {qtyError && (
                  <p className="text-[12px] text-[var(--mnx-critical-text)]">
                    {qtyError}
                  </p>
                )}
              </div>
            )}

            {/* Inline Reject/Cancel Prompt */}
            {closurePrompt && activeTransfer && (
              <div className="p-3 rounded-md bg-[var(--mnx-critical-soft)] border border-[var(--mnx-critical-border)] space-y-2">
                <label
                  htmlFor="ec-closure-reason"
                  className="block text-[12.5px] font-medium text-[var(--mnx-critical-text)]"
                >
                  {activeTransfer.status === "PROPOSED"
                    ? "Reason for rejection"
                    : "Reason for cancellation"}
                </label>
                <input
                  id="ec-closure-reason"
                  type="text"
                  value={closureReason}
                  onChange={(e) => setClosureReason(e.target.value)}
                  className="w-full h-9 px-2.5 rounded bg-[var(--mnx-surface)] border border-[var(--mnx-border)] text-[13px] text-[var(--mnx-text-primary)]"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (activeTransfer.status === "PROPOSED") {
                        onRejectTransfer(activeTransfer.id, closureReason);
                      } else {
                        onCancelTransfer(activeTransfer.id, closureReason);
                      }
                      setClosurePrompt(false);
                    }}
                    className="h-9 px-3 rounded bg-[var(--mnx-danger-bg)] hover:bg-[var(--mnx-danger-hover)] text-[#FFFFFF] text-[12.5px] font-medium"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setClosurePrompt(false)}
                    className="h-9 px-3 rounded bg-[var(--mnx-surface)] border border-[var(--mnx-border)] text-[12.5px] text-[var(--mnx-text-secondary)]"
                  >
                    Keep active
                  </button>
                </div>
              </div>
            )}

            {/* Primary Immediately Accessible Action Buttons */}
            <div className="space-y-2">
              {!activeTransfer ||
              activeTransfer.status === "RECONCILED" ||
              activeTransfer.status === "REJECTED" ||
              activeTransfer.status === "CANCELLED" ||
              (!activeTransferMatchesDonor &&
                activeTransfer.status === "PROPOSED") ? (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={
                      transferBusy ||
                      !selectedCandidate ||
                      !selectedCandidate.eligible ||
                      selectedCandidate.recommendedTransferUnits <= 0
                    }
                    onClick={() => {
                      if (
                        selectedCandidate &&
                        selectedCandidate.eligible &&
                        selectedCandidate.recommendedTransferUnits > 0
                      ) {
                        onCreateProposal(
                          selectedCandidate.donorFacility.id,
                          selectedCandidate.recommendedTransferUnits
                        );
                      }
                    }}
                    className="flex-1 min-h-[44px] px-4 rounded-md bg-[var(--mnx-primary)] hover:bg-[var(--mnx-primary-hover)] disabled:opacity-45 disabled:cursor-not-allowed text-[var(--mnx-on-primary)] text-[13.5px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
                  >
                    {!selectedCandidate || !selectedCandidate.eligible
                      ? "No Eligible Donor Selected"
                      : selectedCandidate.recommendedTransferUnits <= 0
                        ? "No Additional Stock Needed"
                        : `Create Transfer Proposal (${selectedCandidate.recommendedTransferUnits} ${medicine.unit}s)`}
                  </button>
                  <button
                    type="button"
                    disabled={!selectedCandidate || !selectedCandidate.eligible}
                    onClick={() => {
                      setTransferQtyInput(
                        String(selectedCandidate?.recommendedTransferUnits ?? 10)
                      );
                      setEditingTransferQty((v) => !v);
                    }}
                    className="min-h-[44px] px-3.5 rounded-md bg-[var(--mnx-surface-secondary)] hover:bg-[var(--mnx-surface-hover)] disabled:opacity-45 border border-[var(--mnx-border)] text-[13px] font-medium text-[var(--mnx-text-primary)]"
                  >
                    Adjust Qty
                  </button>
                </div>
              ) : activeTransfer.status === "PROPOSED" ? (
                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={transferBusy}
                    onClick={() => onOpenApprovalConfirm(activeTransfer.id)}
                    className="w-full min-h-[44px] px-4 rounded-md bg-[var(--mnx-primary)] hover:bg-[var(--mnx-primary-hover)] disabled:opacity-45 text-[var(--mnx-on-primary)] text-[14px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
                  >
                    Review and Approve ({activeTransfer.requestedUnits}{" "}
                    {medicine.unit}s)
                  </button>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setTransferQtyInput(String(activeTransfer.requestedUnits));
                        setEditingTransferQty((v) => !v);
                      }}
                      className="flex-1 min-h-[40px] px-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[13px] font-medium text-[var(--mnx-text-primary)]"
                    >
                      Modify Quantity
                    </button>
                    <button
                      type="button"
                      onClick={() => setClosurePrompt((v) => !v)}
                      className="min-h-[40px] px-3.5 rounded-md bg-[var(--mnx-critical-soft)] border border-[var(--mnx-critical-border)] text-[13px] font-medium text-[var(--mnx-critical-text)]"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ) : activeTransfer.status === "APPROVED" ? (
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={transferBusy}
                    onClick={() => onReserveTransfer(activeTransfer.id)}
                    className="flex-1 min-h-[44px] px-4 rounded-md bg-[var(--mnx-primary)] hover:bg-[var(--mnx-primary-hover)] disabled:opacity-45 text-[var(--mnx-on-primary)] text-[13.5px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
                  >
                    {transferBusy ? "Reserving..." : `Reserve Stock (${activeTransfer.requestedUnits} ${medicine.unit}s)`}
                  </button>
                  <button
                    type="button"
                    disabled={transferBusy}
                    onClick={() => setClosurePrompt((v) => !v)}
                    className="min-h-[44px] px-3.5 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[13px] font-medium text-[var(--mnx-text-secondary)] disabled:opacity-45"
                  >
                    Cancel
                  </button>
                </div>
              ) : activeTransfer.status === "RESERVED" ? (
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={transferBusy}
                    onClick={() => onDispatchTransfer(activeTransfer.id)}
                    className="flex-1 min-h-[44px] px-4 rounded-md bg-[var(--mnx-primary)] hover:bg-[var(--mnx-primary-hover)] disabled:opacity-45 text-[var(--mnx-on-primary)] text-[13.5px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
                  >
                    {transferBusy ? "Dispatching..." : `Dispatch (${activeTransfer.simulatedEtaMinutes ?? "—"}m est.)`}
                  </button>
                  <button
                    type="button"
                    disabled={transferBusy}
                    onClick={() => setClosurePrompt((v) => !v)}
                    className="min-h-[44px] px-3.5 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[13px] font-medium text-[var(--mnx-text-secondary)] disabled:opacity-45"
                  >
                    Release
                  </button>
                </div>
              ) : activeTransfer.status === "DISPATCHED" ? (
                <button
                  type="button"
                  disabled={transferBusy}
                  onClick={() => onConfirmReceipt(activeTransfer.id)}
                  className="w-full min-h-[44px] px-4 rounded-md bg-[var(--mnx-primary)] hover:bg-[var(--mnx-primary-hover)] disabled:opacity-45 text-[var(--mnx-on-primary)] text-[13.5px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
                >
                  {transferBusy ? "Confirming..." : `Confirm Receipt (+${activeTransfer.requestedUnits} ${medicine.unit}s)`}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={transferBusy}
                  onClick={() => onReconcileTransfer(activeTransfer.id)}
                  className="w-full min-h-[44px] px-4 rounded-md bg-[var(--mnx-primary)] hover:bg-[var(--mnx-primary-hover)] disabled:opacity-45 text-[var(--mnx-on-primary)] text-[13.5px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
                >
                  {transferBusy ? "Reconciling..." : "Reconcile"}
                </button>
              )}
            </div>

            {/* Vertical Workflow Lifecycle Tracker (Zero horizontal scrolling) */}
            <div className="pt-3 border-t border-[var(--mnx-border)]">
              <div className="text-[12px] font-semibold text-[var(--mnx-text-secondary)] mb-2.5">
                Transfer Lifecycle Progress
              </div>
              <ol className="space-y-2">
                {WORKFLOW_STEPS.map((step, idx) => {
                  const isDone = activeStageIdx > idx || activeTransfer?.status === "RECONCILED";
                  const isCurrent =
                    activeStageIdx === idx &&
                    activeTransfer?.status !== "RECONCILED";
                  return (
                    <li
                      key={step.status}
                      className={`flex items-start gap-2.5 p-2 rounded-md border ${
                        isCurrent
                          ? "bg-[var(--mnx-primary-soft)] border-[var(--mnx-primary-border)]"
                          : isDone
                            ? "bg-[var(--mnx-positive-soft)] border-[var(--mnx-positive-border)]"
                            : "bg-[var(--mnx-surface)] border-[var(--mnx-border)]"
                      }`}
                    >
                      <span
                        className={`mt-0.5 w-2.5 h-2.5 rounded-full shrink-0 ${
                          isCurrent
                            ? "bg-[var(--mnx-primary)]"
                            : isDone
                              ? "bg-[var(--mnx-positive)]"
                              : "bg-[var(--mnx-border-strong)]"
                        }`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <div className="text-[12.5px] font-semibold text-[var(--mnx-text-primary)]">
                          {step.label}
                        </div>
                        <div className="text-[11.5px] text-[var(--mnx-text-secondary)]">
                          {step.description}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
