"use client";

import { useState } from "react";
import {
  getMedicineConsumptionLabel,
  type MedicinePassportRecord,
} from "@/domain/passport";
import { PassportIdentitySeal } from "../icons/MedicalIcons";
import { PassportQrCode } from "./PassportQrCode";

interface MedicinePassportViewProps {
  readonly record: MedicinePassportRecord;
  readonly onViewBatchRecords?: () => void;
}

type PassportSection =
  | "overview"
  | "batches"
  | "history"
  | "network";

export function MedicinePassportView({
  record,
  onViewBatchRecords,
}: MedicinePassportViewProps) {
  const [section, setSection] = useState<PassportSection>("overview");
  const {
    identity,
    facility,
    stockout,
    safetyStockUnits,
    transferableUnits,
    fefoBatches,
    excludedBatches,
    operationalHistory,
    networkAvailability,
  } = record;

  return (
    <div className="space-y-5">
      {/* Digital Passport Header */}
      <div
        style={{ boxShadow: "var(--mnx-shadow-md)" }}
        className="p-4 sm:p-5 rounded-lg bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-primary-border)] flex flex-wrap items-center justify-between gap-4"
      >
        <div className="space-y-2 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-[var(--mnx-primary)] text-[var(--mnx-on-primary)] text-[11px] font-semibold">
              MEDNEXUS PASSPORT
            </span>
            <span className="font-mono text-[12px] text-[var(--mnx-text-secondary)]">
              ID: {identity.id} · SKU: {identity.skuCode}
            </span>
            <span className="px-2 py-0.5 rounded border border-[var(--mnx-border)] bg-[var(--mnx-surface)] text-[11.5px] font-medium capitalize text-[var(--mnx-text-primary)]">
              {identity.storageRequirement} storage
            </span>
          </div>

          <div>
            <h3 className="font-display text-[22px] font-semibold tracking-[-0.015em] text-[var(--mnx-text-primary)]">
              {identity.name}
            </h3>
            <p className="text-[13.5px] text-[var(--mnx-text-secondary)]">
              {identity.genericName} · {identity.strength} · {identity.formulation} · Unit: {identity.unit}
            </p>
            <p className="text-[12.5px] text-[var(--mnx-text-muted)] mt-0.5">
              Facility context: {facility.name} ({facility.code})
            </p>
          </div>
        </div>

        <PassportIdentitySeal className="w-14 h-14 shrink-0 hidden sm:block" />
      </div>

      {/* Real QR Code Card */}
      <PassportQrCode
        medicineId={identity.id}
        facilityId={facility.id}
        medicineName={identity.name}
      />

      {/* Section Switcher */}
      <div
        role="tablist"
        aria-label="Medicine Passport sections"
        className="flex flex-wrap items-center gap-1 border-b border-[var(--mnx-border)]"
      >
        {(
          [
            { id: "overview", label: "A & B. Identity & Intelligence" },
            {
              id: "batches",
              label: `C. Batch Traceability (${fefoBatches.length + excludedBatches.length})`,
            },
            {
              id: "history",
              label: `D. Operational History (${operationalHistory.auditEvents.length})`,
            },
            { id: "network", label: "E. Network Availability" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            role="tab"
            type="button"
            aria-selected={section === tab.id}
            onClick={() => setSection(tab.id)}
            className={`px-3 py-2 text-[13px] font-medium border-b-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)] ${
              section === tab.id
                ? "border-[var(--mnx-accent)] text-[var(--mnx-accent)]"
                : "border-transparent text-[var(--mnx-text-secondary)] hover:text-[var(--mnx-text-primary)]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {section === "overview" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="p-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)]">
              <div className="text-[12px] text-[var(--mnx-text-secondary)]">
                Available stock
              </div>
              <div className="text-[22px] font-semibold tabular-nums text-[var(--mnx-text-primary)]">
                {stockout.usableUnreservedUnits} {identity.unit}s
              </div>
            </div>
            <div className="p-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)]">
              <div className="text-[12px] text-[var(--mnx-text-secondary)]">
                Reserved stock
              </div>
              <div className="text-[22px] font-semibold tabular-nums text-[var(--mnx-text-primary)]">
                {stockout.reservedUnits} {identity.unit}s
              </div>
            </div>
            <div className="p-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)]">
              <div className="text-[12px] text-[var(--mnx-text-secondary)]">
                Protected safety stock
              </div>
              <div className="text-[22px] font-semibold tabular-nums text-[var(--mnx-text-primary)]">
                {safetyStockUnits} {identity.unit}s
              </div>
            </div>
            <div className="p-3 rounded-md bg-[var(--mnx-positive-soft)] border border-[var(--mnx-positive-border)]">
              <div className="text-[12px] text-[var(--mnx-text-secondary)]">
                Transferable stock
              </div>
              <div className="text-[22px] font-semibold tabular-nums text-[var(--mnx-positive-text)]">
                {transferableUnits} {identity.unit}s
              </div>
            </div>
            <div className="p-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)]">
              <div className="text-[12px] text-[var(--mnx-text-secondary)]">
                Stockout risk
              </div>
              <div className="text-[15px] font-semibold capitalize text-[var(--mnx-text-primary)] mt-1">
                {stockout.severity}
              </div>
            </div>
            <div className="p-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)]">
              <div className="text-[12px] text-[var(--mnx-text-secondary)]">
                Consumption history
              </div>
              <div className="text-[13px] font-medium text-[var(--mnx-text-primary)] mt-1">
                {getMedicineConsumptionLabel(
                  operationalHistory.consumptionHistory
                )}
              </div>
            </div>
          </div>

          <div className="p-3.5 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] space-y-1.5 text-[13px]">
            <div className="font-semibold text-[var(--mnx-text-primary)]">
              Identity &amp; Storage Rules
            </div>
            <div className="text-[var(--mnx-text-secondary)]">
              Category: {identity.category ?? "Formulary"} · Criticality:{" "}
              {identity.criticalityTier.replace("_", " ")} · Minimum transfer shelf life:{" "}
              {identity.minShelfLifeDaysForTransfer} days
            </div>
            <ul className="list-disc pl-4 text-[12.5px] text-[var(--mnx-text-secondary)] space-y-0.5 pt-1">
              {stockout.assumptions.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {section === "batches" && (
        <div className="space-y-4">
          {fefoBatches.length === 0 && excludedBatches.length === 0 ? (
            <p className="text-[13.5px] text-[var(--mnx-text-secondary)] p-4 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)]">
              No batch records held at {facility.name} for this medicine.
            </p>
          ) : (
            <>
              {fefoBatches.length > 0 && (
                <div className="border border-[var(--mnx-border)] rounded-md overflow-x-auto">
                  <table className="w-full text-left text-[13px]">
                    <thead className="bg-[var(--mnx-surface-secondary)] text-[var(--mnx-text-secondary)] border-b border-[var(--mnx-border)]">
                      <tr>
                        <th className="py-2 px-3 font-medium">Lot</th>
                        <th className="py-2 px-3 font-medium">Expiry Date</th>
                        <th className="py-2 px-3 font-medium">Remaining Qty</th>
                        <th className="py-2 px-3 font-medium">Days Left</th>
                        <th className="py-2 px-3 font-medium">Expiry Risk</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--mnx-border)]">
                      {fefoBatches.map((b) => (
                        <tr key={b.batchId} className="bg-[var(--mnx-surface)]">
                          <td className="py-2 px-3 font-mono text-[12px]">
                            {b.lotNumber}
                          </td>
                          <td className="py-2 px-3 tabular-nums">
                            {b.expiryDateIso.slice(0, 10)}
                          </td>
                          <td className="py-2 px-3 tabular-nums">
                            {b.unreservedQuantity} / {b.totalQuantity}
                          </td>
                          <td className="py-2 px-3 tabular-nums">
                            {Math.round(b.daysRemaining)} days
                          </td>
                          <td className="py-2 px-3 capitalize text-[var(--mnx-positive-text)]">
                            {b.riskClassification.replace("_", " ")}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {excludedBatches.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[13px] font-semibold text-[var(--mnx-critical-text)]">
                    Quarantined &amp; Expired Batches ({excludedBatches.length})
                  </div>
                  {excludedBatches.map((b) => (
                    <div
                      key={b.batchId}
                      className="p-3 rounded-md bg-[var(--mnx-critical-soft)] border border-[var(--mnx-critical-border)] text-[13px]"
                    >
                      <div className="font-mono text-[12px] font-semibold text-[var(--mnx-critical-text)]">
                        {b.lotNumber} · {b.totalQuantity} {identity.unit}s ({b.status})
                      </div>
                      <div className="text-[var(--mnx-text-secondary)]">
                        {b.exclusionReason}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
          {onViewBatchRecords && (
            <button
              type="button"
              onClick={onViewBatchRecords}
              className="text-[13px] font-medium text-[var(--mnx-accent)] hover:underline"
            >
              View all batch records in Medicine Inventory
            </button>
          )}
        </div>
      )}

      {section === "history" && (
        <div className="space-y-3">
          <div className="p-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[13px]">
            <span className="font-medium text-[var(--mnx-text-primary)]">
              Consumption History:{" "}
            </span>
            <span className="text-[var(--mnx-text-secondary)]">
              {getMedicineConsumptionLabel(
                operationalHistory.consumptionHistory
              )}
            </span>
          </div>

          {operationalHistory.auditEvents.length === 0 ? (
            <p className="text-[13px] text-[var(--mnx-text-secondary)] p-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)]">
              No transfer or stock receipt audit events recorded yet for this medicine.
            </p>
          ) : (
            <ul className="border border-[var(--mnx-border)] rounded-md divide-y divide-[var(--mnx-border)]">
              {[...operationalHistory.auditEvents].reverse().map((ev) => (
                <li key={ev.id} className="p-3 text-[13px]">
                  <div className="font-medium text-[var(--mnx-text-primary)]">
                    {ev.note}
                  </div>
                  <div className="text-[12px] text-[var(--mnx-text-muted)] mt-0.5">
                    {ev.action} · {ev.actor} · {ev.timestampIso.slice(0, 16).replace("T", " ")}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {section === "network" && (
        <div className="border border-[var(--mnx-border)] rounded-md overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="bg-[var(--mnx-surface-secondary)] text-[var(--mnx-text-secondary)] border-b border-[var(--mnx-border)]">
              <tr>
                <th className="py-2 px-3 font-medium">Hospital</th>
                <th className="py-2 px-3 font-medium">Available</th>
                <th className="py-2 px-3 font-medium">Safety Stock</th>
                <th className="py-2 px-3 font-medium">Transferable</th>
                <th className="py-2 px-3 font-medium">Est. Arrival (Demo)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--mnx-border)]">
              {networkAvailability.map((node) => (
                <tr key={node.facility.id}>
                  <td className="py-2 px-3 font-medium text-[var(--mnx-text-primary)]">
                    {node.facility.name}
                  </td>
                  <td className="py-2 px-3 tabular-nums">
                    {node.availableUnits} {identity.unit}s
                  </td>
                  <td className="py-2 px-3 tabular-nums text-[var(--mnx-text-secondary)]">
                    {node.safetyStockUnits}
                  </td>
                  <td className="py-2 px-3 tabular-nums font-medium text-[var(--mnx-positive-text)]">
                    {node.transferableUnits}
                  </td>
                  <td className="py-2 px-3 tabular-nums text-[var(--mnx-text-secondary)]">
                    {node.facility.id === facility.id
                      ? "Current"
                      : node.totalSimulatedArrivalMinutes !== null
                        ? `${node.totalSimulatedArrivalMinutes} min`
                        : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
