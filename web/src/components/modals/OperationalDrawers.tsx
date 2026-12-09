"use client";

import { useEffect, useState } from "react";
import type { MedicinePassportRecord } from "@/domain/passport";
import type {
  FacilityId,
  HospitalFacility,
  MedicineDefinition,
  TransferProposal,
} from "@/domain/types";
import { CloseIcon, MednexusMark, ShieldCheckIcon, WarningIcon } from "../icons/MedicalIcons";
import { MedicinePassportView } from "../passport/MedicinePassportView";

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
            <ShieldCheckIcon className="w-5 h-5 text-[var(--mnx-accent)]" />
            <h2 id="approval-modal-title" className="text-[17px] font-semibold">
              Authorize Transfer Proposal
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close authorization dialog"
            onClick={onClose}
            className="h-8 w-8 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[var(--mnx-text-secondary)] hover:text-[var(--mnx-text-primary)] inline-flex items-center justify-center"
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
            Authorized Approver Name (Demo Workflow Gate)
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
            Approving records human authorization only. Stock reservation and dispatch remain explicit subsequent steps.
          </p>
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--mnx-border)]">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[var(--mnx-text-primary)] text-[13.5px] font-medium"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            className="min-h-[40px] px-4 rounded-md bg-[var(--mnx-primary)] hover:bg-[var(--mnx-primary-hover)] text-[var(--mnx-on-primary)] text-[13.5px] font-medium"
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
                : "Broadcast Demo Emergency SOS"}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close SOS dialog"
            onClick={onClose}
            className="h-8 w-8 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[var(--mnx-text-secondary)] hover:text-[var(--mnx-text-primary)] inline-flex items-center justify-center"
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
              Logs a demonstration regional SOS alert for{" "}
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
            className="min-h-[40px] px-4 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[var(--mnx-text-primary)] text-[13.5px] font-medium"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirmToggleSos();
              onClose();
            }}
            className="min-h-[40px] px-4 rounded-md bg-[var(--mnx-danger-bg)] hover:bg-[var(--mnx-danger-hover)] text-[#FFFFFF] text-[13.5px] font-medium"
          >
            {sosActive ? "Clear SOS Alert" : "Confirm Emergency SOS"}
          </button>
        </div>
      </div>
    </div>
  );
}

export function MedicinePassportDrawer({
  open,
  record,
  onClose,
  onViewBatchRecords,
}: {
  readonly open: boolean;
  readonly record: MedicinePassportRecord | null;
  readonly onClose: () => void;
  readonly onViewBatchRecords?: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || !record) return null;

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
      <div className="mnx-drawer-in relative w-full max-w-[640px] bg-[var(--mnx-surface)] border-l border-[var(--mnx-border)] h-full overflow-y-auto overscroll-contain mnx-scroll p-6 space-y-5 z-10 shadow-sm">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--mnx-border)]">
          <h2
            id="passport-drawer-title"
            className="text-[18px] font-semibold text-[var(--mnx-text-primary)]"
          >
            Digital Medicine Passport
          </h2>
          <button
            type="button"
            aria-label="Close Medicine Passport"
            onClick={onClose}
            className="h-9 w-9 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[var(--mnx-text-secondary)] hover:text-[var(--mnx-text-primary)] inline-flex items-center justify-center"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <MedicinePassportView
          record={record}
          onViewBatchRecords={
            onViewBatchRecords
              ? () => {
                  onClose();
                  onViewBatchRecords();
                }
              : undefined
          }
        />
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
              Hospital Pharmacy Contacts
            </h2>
            <p className="text-[13px] text-[var(--mnx-text-secondary)]">
              Demonstration coordinator directory for regional supply coordination.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close contacts modal"
            onClick={onClose}
            className="h-8 w-8 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[var(--mnx-text-secondary)] hover:text-[var(--mnx-text-primary)] inline-flex items-center justify-center"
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

interface AccountAuthModalProps {
  readonly open: boolean;
  readonly facilities: readonly HospitalFacility[];
  readonly activeFacilityId: FacilityId;
  readonly onSelectFacility: (facilityId: FacilityId) => void;
  readonly onClose: () => void;
}

export function AccountAuthModal(props: AccountAuthModalProps) {
  if (!props.open) return null;
  return (
    <AccountAuthModalInner
      key={props.activeFacilityId}
      facilities={props.facilities}
      activeFacilityId={props.activeFacilityId}
      onSelectFacility={props.onSelectFacility}
      onClose={props.onClose}
    />
  );
}

function AccountAuthModalInner({
  facilities,
  activeFacilityId,
  onSelectFacility,
  onClose,
}: Omit<AccountAuthModalProps, "open">) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("Hospital Inventory Manager");
  const [assignedFacility, setAssignedFacility] =
    useState<FacilityId>(activeFacilityId);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !email.includes("@")) {
      setStatusMessage("Enter a valid institutional email address.");
      return;
    }
    onSelectFacility(assignedFacility);
    setStatusMessage(
      "Supabase authentication is scheduled for the backend phase. Switched to demonstration session for the selected facility without storing credentials."
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 bg-[#18232D]/45 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-[460px] bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-[10px] p-5 space-y-4 overscroll-contain shadow-sm">
        <div className="flex items-start justify-between gap-2 border-b border-[var(--mnx-border)] pb-3">
          <div className="flex items-center gap-2.5">
            <MednexusMark className="w-7 h-7" />
            <div>
              <h2
                id="auth-modal-title"
                className="text-[17px] font-semibold text-[var(--mnx-text-primary)]"
              >
                MEDNEXUS Account &amp; Sign-In
              </h2>
              <p className="text-[12px] text-[var(--mnx-text-muted)]">
                Healthcare Supply Intelligence · Auth Ready UI
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close account modal"
            onClick={onClose}
            className="h-8 w-8 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] inline-flex items-center justify-center"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 rounded-md bg-[var(--mnx-primary-soft)] border border-[var(--mnx-primary-border)] text-[12.5px] text-[var(--mnx-text-primary)]">
          <strong>Current Session:</strong> Demo Manager (Dr. R. Kulkarni · Pharmacy Lead). Authenticated facility RBAC via Supabase Auth is pending backend integration.
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label
              htmlFor="auth-email"
              className="block text-[13px] font-medium text-[var(--mnx-text-primary)] mb-1"
            >
              Hospital manager email
            </label>
            <input
              id="auth-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="manager@hospital.org"
              className="w-full h-10 px-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[14px] text-[var(--mnx-text-primary)]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="auth-facility"
                className="block text-[13px] font-medium text-[var(--mnx-text-primary)] mb-1"
              >
                Assigned facility
              </label>
              <select
                id="auth-facility"
                value={assignedFacility}
                onChange={(e) => setAssignedFacility(e.target.value)}
                className="w-full h-10 px-2.5 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[13.5px] text-[var(--mnx-text-primary)]"
              >
                {facilities.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="auth-role"
                className="block text-[13px] font-medium text-[var(--mnx-text-primary)] mb-1"
              >
                Operational role
              </label>
              <select
                id="auth-role"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="w-full h-10 px-2.5 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[13.5px] text-[var(--mnx-text-primary)]"
              >
                <option value="Hospital Inventory Manager">
                  Inventory Manager
                </option>
                <option value="Authorized Hospital Approver">
                  Authorized Approver
                </option>
                <option value="Regional Supply Coordinator">
                  Supply Coordinator
                </option>
              </select>
            </div>
          </div>

          {statusMessage && (
            <div
              role="status"
              className="p-2.5 rounded-md bg-[var(--mnx-warning-soft)] border border-[var(--mnx-warning-border)] text-[12.5px] text-[var(--mnx-warning-text)]"
            >
              {statusMessage}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--mnx-border)]">
            <button
              type="button"
              onClick={() => {
                onSelectFacility(assignedFacility);
                onClose();
              }}
              className="min-h-[40px] px-3.5 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[13px] font-medium text-[var(--mnx-text-primary)]"
            >
              Continue Demo Session
            </button>
            <button
              type="submit"
              className="min-h-[40px] px-4 rounded-md bg-[var(--mnx-primary)] hover:bg-[var(--mnx-primary-hover)] text-[var(--mnx-on-primary)] text-[13px] font-medium"
            >
              Verify Sign-In Flow
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
