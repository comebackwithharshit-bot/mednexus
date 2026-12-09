"use client";

import { useEffect, useState } from "react";
import type {
  AddMedicineInput,
  ReceiveStockInput,
} from "@/domain/inventory-mutations";
import type {
  FacilityId,
  HospitalFacility,
  MedicineDefinition,
  MedicineId,
  MedicineUnit,
  StorageRequirement,
} from "@/domain/types";
import { CloseIcon } from "../icons/MedicalIcons";

interface AddMedicineDrawerProps {
  readonly open: boolean;
  readonly facilities: readonly HospitalFacility[];
  readonly defaultFacilityId: FacilityId;
  readonly isConnectedMode?: boolean;
  readonly onClose: () => void;
  readonly onSubmit: (
    payload: Omit<AddMedicineInput, "state" | "actor">
  ) => Promise<string | null> | string | null;
}

export function AddMedicineDrawer(props: AddMedicineDrawerProps) {
  if (!props.open) return null;
  return (
    <AddMedicineDrawerInner
      key={props.defaultFacilityId}
      facilities={props.facilities}
      defaultFacilityId={props.defaultFacilityId}
      isConnectedMode={props.isConnectedMode}
      onClose={props.onClose}
      onSubmit={props.onSubmit}
    />
  );
}

function AddMedicineDrawerInner({
  facilities,
  defaultFacilityId,
  isConnectedMode = false,
  onClose,
  onSubmit,
}: Omit<AddMedicineDrawerProps, "open">) {
  const [name, setName] = useState("");
  const [skuCode, setSkuCode] = useState("");
  const [strength, setStrength] = useState("");
  const [formulation, setFormulation] = useState("");
  const [unit, setUnit] = useState<MedicineUnit>("vial");
  const [category, setCategory] = useState("Critical Care");
  const [storageRequirement, setStorageRequirement] =
    useState<StorageRequirement>("ambient");
  const [facilityId, setFacilityId] = useState<FacilityId>(defaultFacilityId);
  const [safetyStockUnits, setSafetyStockUnits] = useState("15");
  const [initialQuantity, setInitialQuantity] = useState("25");
  const [lotNumber, setLotNumber] = useState("");
  const [expiryDateIso, setExpiryDateIso] = useState("2027-06-30");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [submitting, onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      const err = await onSubmit({
        name,
        skuCode,
        strength,
        formulation,
        unit,
        category,
        storageRequirement,
        facilityId,
        safetyStockUnits: Number.parseInt(safetyStockUnits, 10),
        initialQuantity: Number.parseInt(initialQuantity || "0", 10),
        lotNumber,
        expiryDateIso,
      });
      if (err) {
        setError(err);
        return;
      }
      setName("");
      setSkuCode("");
      setStrength("");
      setFormulation("");
      setLotNumber("");
      setError(null);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save medicine record."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-med-title"
      className="fixed inset-0 z-50 flex justify-end"
    >
      <div
        className="fixed inset-0 bg-[#18232D]/45"
        onClick={onClose}
        aria-hidden="true"
      />
      <form
        onSubmit={handleSubmit}
        className="mnx-drawer-in relative w-full max-w-[520px] bg-[var(--mnx-surface)] border-l border-[var(--mnx-border)] h-full overflow-y-auto overscroll-contain mnx-scroll p-6 space-y-4 z-10 shadow-sm"
      >
        <div className="flex items-start justify-between gap-2 border-b border-[var(--mnx-border)] pb-3">
          <div>
            <h2
              id="add-med-title"
              className="text-[18px] font-semibold text-[var(--mnx-text-primary)]"
            >
              Add New Medicine
            </h2>
            <p className="text-[13px] text-[var(--mnx-text-secondary)]">
              Register a new medicine identity and optional initial batch record.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close add medicine drawer"
            onClick={onClose}
            className="h-9 w-9 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[var(--mnx-text-secondary)] hover:text-[var(--mnx-text-primary)] inline-flex items-center justify-center"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3 rounded-md bg-[var(--mnx-critical-soft)] border border-[var(--mnx-critical-border)] text-[13px] text-[var(--mnx-critical-text)]"
          >
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="sm:col-span-2">
            <label
              htmlFor="add-med-name"
              className="block text-[13px] font-medium text-[var(--mnx-text-primary)] mb-1"
            >
              Medicine name *
            </label>
            <input
              id="add-med-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Piperacillin + Tazobactam"
              className="w-full h-10 px-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[14px] text-[var(--mnx-text-primary)]"
            />
          </div>

          <div>
            <label
              htmlFor="add-med-sku"
              className="block text-[13px] font-medium text-[var(--mnx-text-primary)] mb-1"
            >
              SKU / Medicine ID *
            </label>
            <input
              id="add-med-sku"
              type="text"
              required
              value={skuCode}
              onChange={(e) => setSkuCode(e.target.value)}
              placeholder="e.g. MED-PIP-011"
              className="w-full h-10 px-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] font-mono text-[13px] text-[var(--mnx-text-primary)]"
            />
          </div>

          <div>
            <label
              htmlFor="add-med-strength"
              className="block text-[13px] font-medium text-[var(--mnx-text-primary)] mb-1"
            >
              Strength *
            </label>
            <input
              id="add-med-strength"
              type="text"
              required
              value={strength}
              onChange={(e) => setStrength(e.target.value)}
              placeholder="e.g. 4.5 g"
              className="w-full h-10 px-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[14px] text-[var(--mnx-text-primary)]"
            />
          </div>

          <div>
            <label
              htmlFor="add-med-formulation"
              className="block text-[13px] font-medium text-[var(--mnx-text-primary)] mb-1"
            >
              Formulation *
            </label>
            <input
              id="add-med-formulation"
              type="text"
              required
              value={formulation}
              onChange={(e) => setFormulation(e.target.value)}
              placeholder="e.g. IV Powder Vial"
              className="w-full h-10 px-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[14px] text-[var(--mnx-text-primary)]"
            />
          </div>

          <div>
            <label
              htmlFor="add-med-unit"
              className="block text-[13px] font-medium text-[var(--mnx-text-primary)] mb-1"
            >
              Unit *
            </label>
            <select
              id="add-med-unit"
              value={unit}
              onChange={(e) => setUnit(e.target.value as MedicineUnit)}
              className="w-full h-10 px-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[14px] text-[var(--mnx-text-primary)]"
            >
              <option value="vial">vial</option>
              <option value="ampoule">ampoule</option>
              <option value="tablet">tablet</option>
              <option value="bottle">bottle</option>
              <option value="bag">bag</option>
              <option value="unit">unit</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="add-med-category"
              className="block text-[13px] font-medium text-[var(--mnx-text-primary)] mb-1"
            >
              Category
            </label>
            <input
              id="add-med-category"
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full h-10 px-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[14px] text-[var(--mnx-text-primary)]"
            />
          </div>

          <div>
            <label
              htmlFor="add-med-storage"
              className="block text-[13px] font-medium text-[var(--mnx-text-primary)] mb-1"
            >
              Storage requirement
            </label>
            <select
              id="add-med-storage"
              value={storageRequirement}
              onChange={(e) =>
                setStorageRequirement(e.target.value as StorageRequirement)
              }
              className="w-full h-10 px-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[14px] text-[var(--mnx-text-primary)]"
            >
              <option value="ambient">Ambient</option>
              <option value="refrigerated">Refrigerated (2–8°C)</option>
              <option value="controlled">Controlled</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="add-med-facility"
              className="block text-[13px] font-medium text-[var(--mnx-text-primary)] mb-1"
            >
              Assigned facility *
            </label>
            <select
              id="add-med-facility"
              value={facilityId}
              onChange={(e) => setFacilityId(e.target.value)}
              className="w-full h-10 px-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[14px] text-[var(--mnx-text-primary)]"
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
              htmlFor="add-med-safety"
              className="block text-[13px] font-medium text-[var(--mnx-text-primary)] mb-1"
            >
              Protected safety stock
            </label>
            <input
              id="add-med-safety"
              type="number"
              min={0}
              value={safetyStockUnits}
              onChange={(e) => setSafetyStockUnits(e.target.value)}
              className="w-full h-10 px-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] tabular-nums text-[14px] text-[var(--mnx-text-primary)]"
            />
          </div>

          <div className="sm:col-span-2 pt-2 border-t border-[var(--mnx-border)]">
            <div className="text-[13px] font-semibold text-[var(--mnx-text-primary)] mb-2">
              Initial Batch Details
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor="add-med-qty"
                  className="block text-[12.5px] text-[var(--mnx-text-secondary)] mb-1"
                >
                  Initial quantity
                </label>
                <input
                  id="add-med-qty"
                  type="number"
                  min={0}
                  value={initialQuantity}
                  onChange={(e) => setInitialQuantity(e.target.value)}
                  className="w-full h-10 px-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] tabular-nums text-[14px] text-[var(--mnx-text-primary)]"
                />
              </div>
              <div>
                <label
                  htmlFor="add-med-lot"
                  className="block text-[12.5px] text-[var(--mnx-text-secondary)] mb-1"
                >
                  Batch number
                </label>
                <input
                  id="add-med-lot"
                  type="text"
                  value={lotNumber}
                  onChange={(e) => setLotNumber(e.target.value)}
                  placeholder="e.g. PIP-2701"
                  className="w-full h-10 px-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] font-mono text-[13px] text-[var(--mnx-text-primary)]"
                />
              </div>
              <div>
                <label
                  htmlFor="add-med-expiry"
                  className="block text-[12.5px] text-[var(--mnx-text-secondary)] mb-1"
                >
                  Expiry date
                </label>
                <input
                  id="add-med-expiry"
                  type="date"
                  value={expiryDateIso}
                  onChange={(e) => setExpiryDateIso(e.target.value)}
                  className="w-full h-10 px-2.5 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[13px] text-[var(--mnx-text-primary)]"
                />
              </div>
            </div>
          </div>
        </div>

        <p className="text-[12px] text-[var(--mnx-text-muted)]">
          Newly added medicines show &ldquo;Insufficient consumption history&rdquo; until usage records are logged.{" "}
          {isConnectedMode
            ? "Committed atomically via rpc_create_medicine to PostgreSQL."
            : "Saved to local guest demonstration state."}
        </p>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--mnx-border)]">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[13.5px] font-medium text-[var(--mnx-text-primary)] disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[40px] px-4 rounded-md bg-[var(--mnx-primary)] hover:bg-[var(--mnx-primary-hover)] text-[var(--mnx-on-primary)] text-[13.5px] font-medium disabled:opacity-50"
          >
            {submitting ? "Saving Medicine..." : "Save Medicine"}
          </button>
        </div>
      </form>
    </div>
  );
}

interface ReceiveStockDrawerProps {
  readonly open: boolean;
  readonly facilities: readonly HospitalFacility[];
  readonly medicines: readonly MedicineDefinition[];
  readonly defaultFacilityId: FacilityId;
  readonly defaultMedicineId: MedicineId;
  readonly isConnectedMode?: boolean;
  readonly onClose: () => void;
  readonly onSubmit: (
    payload: Omit<ReceiveStockInput, "state" | "actor">
  ) => Promise<string | null> | string | null;
}

export function ReceiveStockDrawer(props: ReceiveStockDrawerProps) {
  if (!props.open) return null;
  return (
    <ReceiveStockDrawerInner
      key={`${props.defaultFacilityId}-${props.defaultMedicineId}`}
      facilities={props.facilities}
      medicines={props.medicines}
      defaultFacilityId={props.defaultFacilityId}
      defaultMedicineId={props.defaultMedicineId}
      isConnectedMode={props.isConnectedMode}
      onClose={props.onClose}
      onSubmit={props.onSubmit}
    />
  );
}

function ReceiveStockDrawerInner({
  facilities,
  medicines,
  defaultFacilityId,
  defaultMedicineId,
  isConnectedMode = false,
  onClose,
  onSubmit,
}: Omit<ReceiveStockDrawerProps, "open">) {
  const [medicineId, setMedicineId] = useState<MedicineId>(defaultMedicineId);
  const [facilityId, setFacilityId] = useState<FacilityId>(defaultFacilityId);
  const [lotNumber, setLotNumber] = useState("");
  const [quantity, setQuantity] = useState("20");
  const [expiryDateIso, setExpiryDateIso] = useState("2027-08-15");
  const [supplierReference, setSupplierReference] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [submitting, onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      const err = await onSubmit({
        medicineId,
        facilityId,
        lotNumber,
        quantity: Number.parseInt(quantity, 10),
        expiryDateIso,
        supplierReference,
      });
      if (err) {
        setError(err);
        return;
      }
      setLotNumber("");
      setSupplierReference("");
      setError(null);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to record stock receipt."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="receive-stock-title"
      className="fixed inset-0 z-50 flex justify-end"
    >
      <div
        className="fixed inset-0 bg-[#18232D]/45"
        onClick={onClose}
        aria-hidden="true"
      />
      <form
        onSubmit={handleSubmit}
        className="mnx-drawer-in relative w-full max-w-[480px] bg-[var(--mnx-surface)] border-l border-[var(--mnx-border)] h-full overflow-y-auto overscroll-contain mnx-scroll p-6 space-y-4 z-10 shadow-sm"
      >
        <div className="flex items-start justify-between gap-2 border-b border-[var(--mnx-border)] pb-3">
          <div>
            <h2
              id="receive-stock-title"
              className="text-[18px] font-semibold text-[var(--mnx-text-primary)]"
            >
              Receive Stock Batch
            </h2>
            <p className="text-[13px] text-[var(--mnx-text-secondary)]">
              Add a new batch against an existing cataloged medicine without overwriting prior lots.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close receive stock drawer"
            onClick={onClose}
            className="h-9 w-9 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[var(--mnx-text-secondary)] hover:text-[var(--mnx-text-primary)] inline-flex items-center justify-center"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3 rounded-md bg-[var(--mnx-critical-soft)] border border-[var(--mnx-critical-border)] text-[13px] text-[var(--mnx-critical-text)]"
          >
            {error}
          </div>
        )}

        <div className="space-y-3.5">
          <div>
            <label
              htmlFor="recv-medicine"
              className="block text-[13px] font-medium text-[var(--mnx-text-primary)] mb-1"
            >
              Existing medicine *
            </label>
            <select
              id="recv-medicine"
              value={medicineId}
              onChange={(e) => setMedicineId(e.target.value)}
              className="w-full h-10 px-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[14px] text-[var(--mnx-text-primary)]"
            >
              {medicines.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.skuCode} · {m.strength})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="recv-facility"
              className="block text-[13px] font-medium text-[var(--mnx-text-primary)] mb-1"
            >
              Receiving hospital *
            </label>
            <select
              id="recv-facility"
              value={facilityId}
              onChange={(e) => setFacilityId(e.target.value)}
              className="w-full h-10 px-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[14px] text-[var(--mnx-text-primary)]"
            >
              {facilities.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="recv-lot"
                className="block text-[13px] font-medium text-[var(--mnx-text-primary)] mb-1"
              >
                Batch identifier *
              </label>
              <input
                id="recv-lot"
                type="text"
                required
                value={lotNumber}
                onChange={(e) => setLotNumber(e.target.value)}
                placeholder="e.g. MX-VSH-2615"
                className="w-full h-10 px-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] font-mono text-[13px] text-[var(--mnx-text-primary)]"
              />
            </div>

            <div>
              <label
                htmlFor="recv-qty"
                className="block text-[13px] font-medium text-[var(--mnx-text-primary)] mb-1"
              >
                Quantity received *
              </label>
              <input
                id="recv-qty"
                type="number"
                min={1}
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full h-10 px-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] tabular-nums text-[14px] text-[var(--mnx-text-primary)]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="recv-expiry"
              className="block text-[13px] font-medium text-[var(--mnx-text-primary)] mb-1"
            >
              Batch expiry date *
            </label>
            <input
              id="recv-expiry"
              type="date"
              required
              value={expiryDateIso}
              onChange={(e) => setExpiryDateIso(e.target.value)}
              className="w-full h-10 px-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[14px] text-[var(--mnx-text-primary)]"
            />
          </div>

          <div>
            <label
              htmlFor="recv-supplier"
              className="block text-[13px] font-medium text-[var(--mnx-text-primary)] mb-1"
            >
              Supplier reference (optional)
            </label>
            <input
              id="recv-supplier"
              type="text"
              value={supplierReference}
              onChange={(e) => setSupplierReference(e.target.value)}
              placeholder="e.g. PO-2026-441 / MedLine"
              className="w-full h-10 px-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[14px] text-[var(--mnx-text-primary)]"
            />
          </div>
        </div>

        {isConnectedMode && (
          <p className="text-[12px] text-[var(--mnx-text-muted)]">
            Committed atomically via rpc_receive_stock with append-only inventory movement logging.
          </p>
        )}

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--mnx-border)]">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[13.5px] font-medium text-[var(--mnx-text-primary)] disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[40px] px-4 rounded-md bg-[var(--mnx-primary)] hover:bg-[var(--mnx-primary-hover)] text-[var(--mnx-on-primary)] text-[13.5px] font-medium disabled:opacity-50"
          >
            {submitting ? "Recording..." : "Record Receipt"}
          </button>
        </div>
      </form>
    </div>
  );
}
