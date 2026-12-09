"use client";

import { useEffect, useState } from "react";
import type { MedicinePassportRecord } from "@/domain/passport";
import type {
  HospitalFacility,
  MedicineDefinition,
  TransferProposal,
} from "@/domain/types";
import {
  formatRoleLabel,
  hasActiveMembership,
  type MednexusSessionContext,
} from "@/lib/supabase/auth";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { CloseIcon, MednexusMark, ShieldCheckIcon, WarningIcon } from "../icons/MedicalIcons";
import { MedicinePassportView } from "../passport/MedicinePassportView";

export function ApprovalConfirmModal({
  open,
  transfer,
  donorName,
  recipientName,
  medicine,
  isConnectedMode = false,
  authenticatedActorName,
  submitting = false,
  onClose,
  onConfirmApproval,
}: {
  readonly open: boolean;
  readonly transfer: TransferProposal | null;
  readonly donorName: string;
  readonly recipientName: string;
  readonly medicine: MedicineDefinition;
  readonly isConnectedMode?: boolean;
  readonly authenticatedActorName?: string | null;
  readonly submitting?: boolean;
  readonly onClose: () => void;
  readonly onConfirmApproval: (transferId: string, approverName: string) => void;
}) {
  const [approverName, setApproverName] = useState("Dr. R. Kulkarni");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, submitting, onClose]);

  if (!open || !transfer) return null;

  const effectiveApprover = isConnectedMode
    ? authenticatedActorName?.trim() || "Authenticated Approver"
    : approverName.trim();

  const handleSubmit = () => {
    if (!effectiveApprover) {
      setError("Please enter an authorized approver name.");
      return;
    }
    setError(null);
    onConfirmApproval(transfer.id, effectiveApprover);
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
          {isConnectedMode ? (
            <div className="p-3 rounded-md bg-[var(--mnx-primary-soft)] border border-[var(--mnx-primary-border)] text-[13px] text-[var(--mnx-text-primary)]">
              <div className="font-medium">
                Server-Verified Approver: {effectiveApprover}
              </div>
              <p className="mt-1 text-[12px] text-[var(--mnx-text-secondary)]">
                Authorization is verified against your Supabase session and active facility membership inside PostgreSQL (`rpc_approve_transfer`).
              </p>
            </div>
          ) : (
            <>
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
            </>
          )}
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
            disabled={submitting}
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[var(--mnx-text-primary)] text-[13.5px] font-medium disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={handleSubmit}
            className="min-h-[40px] px-4 rounded-md bg-[var(--mnx-primary)] hover:bg-[var(--mnx-primary-hover)] text-[var(--mnx-on-primary)] text-[13.5px] font-medium disabled:opacity-50"
          >
            {submitting ? "Authorizing..." : "Confirm Approval"}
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
  readonly session: MednexusSessionContext;
  readonly workspaceMode: "guest" | "connected";
  readonly supabaseConfigured: boolean;
  readonly onAuthenticatedSuccess: () => Promise<void>;
  readonly onSignOut: () => Promise<void>;
  readonly onSwitchMode: (mode: "guest" | "connected") => void;
  readonly onClose: () => void;
}

export function AccountAuthModal(props: AccountAuthModalProps) {
  if (!props.open) return null;
  return (
    <AccountAuthModalInner
      key={props.session.userId ?? "guest"}
      facilities={props.facilities}
      session={props.session}
      workspaceMode={props.workspaceMode}
      supabaseConfigured={props.supabaseConfigured}
      onAuthenticatedSuccess={props.onAuthenticatedSuccess}
      onSignOut={props.onSignOut}
      onSwitchMode={props.onSwitchMode}
      onClose={props.onClose}
    />
  );
}

function AccountAuthModalInner({
  facilities,
  session,
  workspaceMode,
  supabaseConfigured,
  onAuthenticatedSuccess,
  onSignOut,
  onSwitchMode,
  onClose,
}: Omit<AccountAuthModalProps, "open">) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [submitting, onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setErrorMessage("Enter a valid institutional email address.");
      return;
    }
    if (!password) {
      setErrorMessage("Enter your password to authenticate with Supabase.");
      return;
    }

    const supabase = createBrowserSupabaseClient();
    if (!supabase) {
      setErrorMessage(
        "Supabase environment configuration is unavailable in this workspace."
      );
      return;
    }

    setSubmitting(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });

      if (error) {
        setErrorMessage(error.message);
        return;
      }

      setPassword("");
      await onAuthenticatedSuccess();
      setStatusMessage("Signed in. Connected workspace loaded.");
      onClose();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Authentication request failed unexpectedly."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignOutClick = async () => {
    setSubmitting(true);
    setErrorMessage(null);
    try {
      await onSignOut();
      onClose();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to sign out cleanly."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const facilityNameMap = new Map(facilities.map((f) => [f.id, f.name]));
  const activeMembershipsExist = hasActiveMembership(session);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 bg-[#18232D]/45 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-[480px] bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-[10px] p-5 space-y-4 overscroll-contain shadow-sm max-h-[90vh] overflow-y-auto mnx-scroll">
        <div className="flex items-start justify-between gap-2 border-b border-[var(--mnx-border)] pb-3">
          <div className="flex items-center gap-2.5">
            <MednexusMark className="w-7 h-7" />
            <div>
              <h2
                id="auth-modal-title"
                className="text-[17px] font-semibold text-[var(--mnx-text-primary)]"
              >
                MEDNEXUS Account &amp; Workspace Access
              </h2>
              <p className="text-[12px] text-[var(--mnx-text-muted)]">
                Supabase SSR Authentication &amp; Role-Based Database Access
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close account modal"
            disabled={submitting}
            onClick={onClose}
            className="h-8 w-8 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] inline-flex items-center justify-center disabled:opacity-50"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        {/* Active Session Context */}
        {session.authenticated ? (
          <div className="space-y-3">
            <div className="p-3.5 rounded-md bg-[var(--mnx-primary-soft)] border border-[var(--mnx-primary-border)] space-y-1.5 text-[13px] text-[var(--mnx-text-primary)]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">{session.displayName}</span>
                <span className="px-2 py-0.5 rounded bg-[var(--mnx-surface)] border border-[var(--mnx-border)] text-[11.5px] font-medium">
                  {workspaceMode === "connected"
                    ? "Connected Database"
                    : "Guest Demo View"}
                </span>
              </div>
              <div className="text-[12.5px] text-[var(--mnx-text-secondary)]">
                {session.email} · Account status: {session.accountStatus}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[12.5px] font-semibold text-[var(--mnx-text-primary)]">
                Server-Verified Facility Memberships
              </div>
              {session.memberships.length === 0 ? (
                <div
                  role="status"
                  className="p-3 rounded-md bg-[var(--mnx-warning-soft)] border border-[var(--mnx-warning-border)] text-[12.5px] text-[var(--mnx-warning-text)]"
                >
                  No active facility memberships are assigned to this account. Operational reads and mutations are restricted until an administrator assigns a facility role.
                </div>
              ) : (
                <ul className="divide-y divide-[var(--mnx-border)] border border-[var(--mnx-border)] rounded-md overflow-hidden">
                  {session.memberships.map((m) => (
                    <li
                      key={`${m.facilityId}-${m.role}`}
                      className="px-3 py-2 bg-[var(--mnx-surface-secondary)] flex items-center justify-between gap-2 text-[12.5px]"
                    >
                      <span className="font-medium text-[var(--mnx-text-primary)]">
                        {facilityNameMap.get(m.facilityId) ?? m.facilityId}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[var(--mnx-surface)] border border-[var(--mnx-border)] text-[11.5px] font-medium text-[var(--mnx-text-secondary)]">
                        {formatRoleLabel(m.role)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--mnx-border)]">
              <button
                type="button"
                disabled={submitting || (!activeMembershipsExist && workspaceMode === "guest")}
                onClick={() => {
                  onSwitchMode(
                    workspaceMode === "connected" ? "guest" : "connected"
                  );
                  onClose();
                }}
                className="min-h-[40px] px-3.5 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[13px] font-medium text-[var(--mnx-text-primary)] disabled:opacity-50"
              >
                {workspaceMode === "connected"
                  ? "Explore Isolated Guest Demo"
                  : "Switch to Connected Database"}
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleSignOutClick}
                className="min-h-[40px] px-4 rounded-md bg-[var(--mnx-critical-soft)] border border-[var(--mnx-critical-border)] text-[13px] font-medium text-[var(--mnx-critical-text)] disabled:opacity-50"
              >
                {submitting ? "Signing out..." : "Sign Out"}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="p-3 rounded-md bg-[var(--mnx-primary-soft)] border border-[var(--mnx-primary-border)] text-[12.5px] text-[var(--mnx-text-primary)]">
              <strong>Guest Demonstration Workspace:</strong> Exploring isolated fictional local data. Signing in connects to the PostgreSQL database according to your server-assigned facility role.
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-[13px] font-medium text-[var(--mnx-text-primary)] mb-1"
                >
                  Authorized email address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="coordinator@hospital.org"
                  className="w-full h-10 px-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[14px] text-[var(--mnx-text-primary)]"
                />
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-[13px] font-medium text-[var(--mnx-text-primary)] mb-1"
                >
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full h-10 px-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[14px] text-[var(--mnx-text-primary)]"
                />
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="p-2.5 rounded-md bg-[var(--mnx-critical-soft)] border border-[var(--mnx-critical-border)] text-[12.5px] text-[var(--mnx-critical-text)]"
                >
                  {errorMessage}
                </div>
              )}

              {statusMessage && (
                <div
                  role="status"
                  className="p-2.5 rounded-md bg-[var(--mnx-positive-soft)] border border-[var(--mnx-positive-border)] text-[12.5px] text-[var(--mnx-positive-text)]"
                >
                  {statusMessage}
                </div>
              )}

              <p className="text-[11.5px] text-[var(--mnx-text-muted)]">
                Roles and facility permissions are enforced strictly by Supabase Auth &amp; PostgreSQL RLS and cannot be self-assigned from this form.
              </p>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--mnx-border)]">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={onClose}
                  className="min-h-[40px] px-3.5 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[13px] font-medium text-[var(--mnx-text-primary)] disabled:opacity-50"
                >
                  Continue Guest Demo
                </button>
                <button
                  type="submit"
                  disabled={submitting || !supabaseConfigured}
                  className="min-h-[40px] px-4 rounded-md bg-[var(--mnx-primary)] hover:bg-[var(--mnx-primary-hover)] text-[var(--mnx-on-primary)] text-[13px] font-medium disabled:opacity-50"
                >
                  {submitting ? "Signing in..." : "Sign In to Database"}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
