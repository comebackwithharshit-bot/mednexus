"use client";

import { useEffect, useState } from "react";
import type {
  HospitalFacility,
  MedicineDefinition,
  MedicineExpiryReport,
  StockoutRiskAssessment,
  TransferProposal,
} from "@/domain/types";
import { CloseIcon, ShieldCheckIcon, WarningIcon } from "../icons/MedicalIcons";

export function ApprovalConfirmModal({
  open,
  transfer,
  donorName,
  recipientName,
  medicine,
  onClose,
  onConfirmApproval,
}: {
  readonly open: boolean;
  readonly transfer: TransferProposal | null;
  readonly donorName: string;
  readonly recipientName: string;
  readonly medicine: MedicineDefinition;
  readonly onClose: () => void;
  readonly onConfirmApproval: (transferId: string, approverName: string) => void;
}) {
  const [approverName, setApproverName] = useState("Dr. R. Kulkarni");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || !transfer) return null;

  const handleSubmit = () => {
    if (!approverName.trim()) {
      setError("Please enter an authorized approver name.");
      return;
    }
    setError(null);
    onConfirmApproval(transfer.id, approverName.trim());
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="approval-modal-title"
      className="fixed inset-0 z-50 bg-[#18232D]/45 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-[480px] bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-[10px] p-5 space-y-4 overscroll-contain shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[var(--mnx-text-primary)]">
            <ShieldCheckIcon className="w-5 h-5 text-[var(--mnx-primary)]" />
            <h2 id="approval-modal-title" className="text-[17px] font-semibold">
              Authorize Transfer Proposal
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close authorization dialog"
            onClick={onClose}
            className="h-8 w-8 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[var(--mnx-text-secondary)] hover:text-[var(--mnx-text-primary)] inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] rounded-md p-3.5 space-y-2 text-[13.5px]">
          <div className="flex justify-between gap-2">
            <span className="text-[var(--mnx-text-secondary)]">Medicine</span>
            <span className="font-medium text-[var(--mnx-text-primary)]">
              {medicine.name} ({medicine.strength})
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-[var(--mnx-text-secondary)]">From donor</span>
            <span className="text-[var(--mnx-text-primary)]">{donorName}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-[var(--mnx-text-secondary)]">To recipient</span>
            <span className="text-[var(--mnx-text-primary)]">{recipientName}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-[var(--mnx-text-secondary)]">
              Transfer quantity
            </span>
            <span className="font-semibold tabular-nums text-[var(--mnx-positive-text)]">
              {transfer.requestedUnits} {medicine.unit}s
            </span>
          </div>
        </div>

        <div>
          <label
            htmlFor="approver-identity-input"
            className="block text-[13px] font-medium text-[var(--mnx-text-primary)] mb-1"
          >
            Authorized Approver Name (Simulated Workflow Gate)
          </label>
          <input
            id="approver-identity-input"
            name="approverIdentity"
            type="text"
            autoComplete="off"
            value={approverName}
            onChange={(e) => setApproverName(e.target.value)}
            className="w-full h-10 px-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[14px] text-[var(--mnx-text-primary)] focus:outline-none focus:bg-[var(--mnx-surface)] focus:ring-2 focus:ring-[var(--mnx-focus)]"
          />
          {error && (
            <p className="mt-1 text-[12.5px] text-[var(--mnx-critical-text)]">
              {error}
            </p>
          )}
          <p className="mt-1.5 text-[12px] text-[var(--mnx-text-muted)]">
            Approving records human authorization only. Stock reservation and simulated dispatch remain separate explicit steps.
          </p>
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--mnx-border)]">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[var(--mnx-text-primary)] text-[13.5px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            className="min-h-[40px] px-4 rounded-md bg-[var(--mnx-primary)] hover:bg-[var(--mnx-primary-hover)] text-[var(--mnx-on-primary)] text-[13.5px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
          >
            Confirm Approval
          </button>
        </div>
      </div>
    </div>
  );
}

export function EmergencySosModal({
  open,
  sosActive,
  facilityName,
  medicineName,
  deficitUnits,
  unit,
  onClose,
  onConfirmToggleSos,
}: {
  readonly open: boolean;
  readonly sosActive: boolean;
  readonly facilityName: string;
  readonly medicineName: string;
  readonly deficitUnits: number;
  readonly unit: string;
  readonly onClose: () => void;
  readonly onConfirmToggleSos: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sos-modal-title"
      className="fixed inset-0 z-50 bg-[#18232D]/45 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-[460px] bg-[var(--mnx-surface)] border border-[var(--mnx-critical-border)] rounded-[10px] p-5 space-y-4 overscroll-contain shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[var(--mnx-critical)]">
            <WarningIcon className="w-5 h-5" />
            <h2
              id="sos-modal-title"
              className="text-[17px] font-semibold text-[var(--mnx-text-primary)]"
            >
              {sosActive
                ? "Clear Emergency SOS Alert"
                : "Broadcast Simulated Emergency SOS"}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close SOS dialog"
            onClick={onClose}
            className="h-8 w-8 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[var(--mnx-text-secondary)] hover:text-[var(--mnx-text-primary)] inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <p className="text-[14px] text-[var(--mnx-text-secondary)]">
          {sosActive ? (
            <>
              Clearing SOS restores standard monitoring status for{" "}
              <span className="text-[var(--mnx-text-primary)] font-medium">
                {facilityName}
              </span>
              .
            </>
          ) : (
            <>
              Logs a simulated regional SOS alert for{" "}
              <span className="text-[var(--mnx-text-primary)] font-medium">
                {medicineName} ({deficitUnits} {unit}s additional stock needed at{" "}
                {facilityName})
              </span>
              . No external hospitals are contacted and transfer approval still requires human sign-off.
            </>
          )}
        </p>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--mnx-border)]">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[var(--mnx-text-primary)] text-[13.5px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirmToggleSos();
              onClose();
            }}
            className="min-h-[40px] px-4 rounded-md bg-[var(--mnx-critical)] hover:bg-[var(--mnx-critical-hover)] text-[#FFFFFF] text-[13.5px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
          >
            {sosActive ? "Clear SOS Alert" : "Confirm Simulated SOS"}
          </button>
        </div>
      </div>
    </div>
  );
}

export function MedicinePassportDrawer({
  open,
  facility,
  medicine,
  stockout,
  expiryReport,
  onClose,
}: {
  readonly open: boolean;
  readonly facility: HospitalFacility;
  readonly medicine: MedicineDefinition;
  readonly stockout: StockoutRiskAssessment;
  readonly expiryReport: MedicineExpiryReport;
  readonly onClose: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="passport-drawer-title"
      className="fixed inset-0 z-50 flex justify-end"
    >
      <div
        className="fixed inset-0 bg-[#18232D]/40"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative w-full max-w-[540px] bg-[var(--mnx-surface)] border-l border-[var(--mnx-border)] h-full overflow-y-auto overscroll-contain mnx-scroll p-6 space-y-5 z-10 shadow-sm">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--mnx-border)] pb-4">
          <div>
            <div className="text-[12px] font-medium text-[var(--mnx-text-muted)]">
              Medicine Passport ·{" "}
              <span className="font-mono">{medicine.skuCode}</span>
            </div>
            <h2
              id="passport-drawer-title"
              className="text-[20px] font-semibold text-[var(--mnx-text-primary)] mt-0.5"
            >
              {medicine.name}
            </h2>
            <p className="text-[13.5px] text-[var(--mnx-text-secondary)]">
              {facility.name} · {medicine.strength} · {medicine.formulation}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close Medicine Passport"
            onClick={onClose}
            className="h-9 w-9 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[var(--mnx-text-secondary)] hover:text-[var(--mnx-text-primary)] inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div className="p-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)]">
            <div className="text-[12px] text-[var(--mnx-text-secondary)]">
              Available stock
            </div>
            <div className="text-[20px] font-semibold tabular-nums text-[var(--mnx-text-primary)]">
              {stockout.usableUnreservedUnits} {medicine.unit}s
            </div>
          </div>
          <div className="p-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)]">
            <div className="text-[12px] text-[var(--mnx-text-secondary)]">
              Reserved stock
            </div>
            <div className="text-[20px] font-semibold tabular-nums text-[var(--mnx-text-primary)]">
              {stockout.reservedUnits} {medicine.unit}s
            </div>
          </div>
          <div className="p-3 rounded-md bg-[var(--mnx-critical-soft)] border border-[var(--mnx-critical-border)]">
            <div className="text-[12px] text-[var(--mnx-text-secondary)]">
              Excluded batches
            </div>
            <div className="text-[20px] font-semibold tabular-nums text-[var(--mnx-critical-text)]">
              {stockout.expiredExcludedUnits +
                stockout.quarantinedExcludedUnits}{" "}
              {medicine.unit}s
            </div>
          </div>
          <div className="p-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)]">
            <div className="text-[12px] text-[var(--mnx-text-secondary)]">
              Storage condition
            </div>
            <div className="text-[14px] font-semibold text-[var(--mnx-text-primary)] capitalize mt-0.5">
              {medicine.storageRequirement}
            </div>
          </div>
          <div className="p-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)]">
            <div className="text-[12px] text-[var(--mnx-text-secondary)]">
              Avg daily use
            </div>
            <div className="text-[14px] font-semibold tabular-nums text-[var(--mnx-text-primary)] mt-0.5">
              {stockout.averageDailyConsumption} / day
            </div>
          </div>
          <div className="p-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)]">
            <div className="text-[12px] text-[var(--mnx-text-secondary)]">
              Min transfer shelf-life
            </div>
            <div className="text-[14px] font-semibold tabular-nums text-[var(--mnx-text-primary)] mt-0.5">
              {medicine.minShelfLifeDaysForTransfer} days
            </div>
          </div>
        </div>

        <div>
          <h3 className="text-[15px] font-semibold text-[var(--mnx-text-primary)] mb-2">
            Usable Batches (Earliest Expiry First)
          </h3>
          {expiryReport.fefoBatches.length === 0 ? (
            <p className="text-[13.5px] text-[var(--mnx-text-secondary)] p-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)]">
              No usable batches currently held at this facility.
            </p>
          ) : (
            <div className="border border-[var(--mnx-border)] rounded-md overflow-hidden">
              <table className="w-full text-left text-[13px]">
                <thead className="bg-[var(--mnx-surface-secondary)] text-[var(--mnx-text-secondary)] border-b border-[var(--mnx-border)]">
                  <tr>
                    <th className="py-2 px-3 font-medium">Lot</th>
                    <th className="py-2 px-3 font-medium">Available / Total</th>
                    <th className="py-2 px-3 font-medium">Days left</th>
                    <th className="py-2 px-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--mnx-border)]">
                  {expiryReport.fefoBatches.map((b) => (
                    <tr key={b.batchId} className="bg-[var(--mnx-surface)]">
                      <td className="py-2 px-3 font-mono text-[12px] text-[var(--mnx-text-primary)]">
                        {b.lotNumber}
                      </td>
                      <td className="py-2 px-3 tabular-nums text-[var(--mnx-text-secondary)]">
                        {b.unreservedQuantity} / {b.totalQuantity}
                      </td>
                      <td className="py-2 px-3 tabular-nums text-[var(--mnx-text-primary)]">
                        {Math.round(b.daysRemaining)}d
                      </td>
                      <td className="py-2 px-3 text-[var(--mnx-positive-text)] capitalize">
                        {b.riskClassification.replace("_", " ")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {expiryReport.excludedBatches.length > 0 && (
          <div>
            <h3 className="text-[15px] font-semibold text-[var(--mnx-critical-text)] mb-2">
              Excluded Batches ({expiryReport.excludedBatches.length})
            </h3>
            <ul className="space-y-2">
              {expiryReport.excludedBatches.map((b) => (
                <li
                  key={b.batchId}
                  className="p-3 rounded-md bg-[var(--mnx-critical-soft)] border border-[var(--mnx-critical-border)] text-[13px]"
                >
                  <div className="font-mono text-[12px] font-semibold text-[var(--mnx-critical-text)]">
                    {b.lotNumber} · {b.totalQuantity} {medicine.unit}s ({b.status})
                  </div>
                  <div className="text-[var(--mnx-text-secondary)] mt-0.5">
                    {b.exclusionReason}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div>
          <h3 className="text-[14px] font-semibold text-[var(--mnx-text-primary)] mb-1.5">
            Inventory &amp; Forecasting Assumptions
          </h3>
          <ul className="list-disc pl-4 space-y-1 text-[13px] text-[var(--mnx-text-secondary)]">
            {stockout.assumptions.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

export function FacilityContactsModal({
  open,
  facilities,
  onClose,
}: {
  readonly open: boolean;
  readonly facilities: readonly HospitalFacility[];
  readonly onClose: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="contacts-modal-title"
      className="fixed inset-0 z-50 bg-[#18232D]/45 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-[640px] bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-[10px] p-5 space-y-4 max-h-[85vh] overflow-y-auto overscroll-contain mnx-scroll shadow-sm">
        <div className="flex items-center justify-between border-b border-[var(--mnx-border)] pb-3">
          <div>
            <h2
              id="contacts-modal-title"
              className="text-[17px] font-semibold text-[var(--mnx-text-primary)]"
            >
              Hospital Pharmacy Contacts (Simulated)
            </h2>
            <p className="text-[13px] text-[var(--mnx-text-secondary)]">
              Fictional duty coordinator directory for simulated supply coordination.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close contacts modal"
            onClick={onClose}
            className="h-8 w-8 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[var(--mnx-text-secondary)] hover:text-[var(--mnx-text-primary)] inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <div className="divide-y divide-[var(--mnx-border)] border border-[var(--mnx-border)] rounded-md overflow-hidden">
          {facilities.map((f) => (
            <div
              key={f.id}
              className="p-3.5 bg-[var(--mnx-surface)] flex flex-wrap items-center justify-between gap-2"
            >
              <div>
                <div className="text-[14px] font-semibold text-[var(--mnx-text-primary)]">
                  {f.name}{" "}
                  <span className="font-mono text-[12px] font-normal text-[var(--mnx-text-muted)]">
                    ({f.code})
                  </span>
                </div>
                <div className="text-[13px] text-[var(--mnx-text-secondary)]">
                  Coordinator: {f.contact.coordinatorName} · Storage:{" "}
                  {f.storageCapabilities.join(", ")}
                </div>
              </div>
              <div className="text-right text-[13px] tabular-nums text-[var(--mnx-text-primary)]">
                <div className="font-medium">{f.contact.pharmacyDeskPhone}</div>
                <div className="text-[12px] text-[var(--mnx-text-muted)]">
                  Ext. {f.contact.extension}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
