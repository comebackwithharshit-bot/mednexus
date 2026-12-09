import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SIMULATED_MEDICINES } from "@/data/simulated-network";
import { buildMedicinePassportRecord } from "@/domain/passport";
import { MedicinePassportView } from "@/components/passport/MedicinePassportView";
import { MednexusMark, ShieldCheckIcon } from "@/components/icons/MedicalIcons";
import { hasActiveMembership } from "@/lib/supabase/auth";
import { loadServerAuthAndWorkspace } from "@/lib/supabase/session-server";

async function PassportContent({
  params,
  searchParams,
}: {
  params: Promise<{ medicineId: string }>;
  searchParams: Promise<{ facility?: string }>;
}) {
  const { medicineId } = await params;
  const { facility } = await searchParams;
  const decodedMedicineId = decodeURIComponent(medicineId);
  const decodedFacilityId = facility ? decodeURIComponent(facility) : undefined;

  const bootstrap = await loadServerAuthAndWorkspace();

  // Authenticated user with active membership -> live RLS-protected DB passport
  if (
    bootstrap.session.authenticated &&
    hasActiveMembership(bootstrap.session) &&
    bootstrap.connectedSnapshot
  ) {
    const record = buildMedicinePassportRecord({
      state: bootstrap.connectedSnapshot.networkState,
      medicineId: decodedMedicineId,
      facilityId: decodedFacilityId,
    });

    if (!record) {
      notFound();
    }

    return <MedicinePassportView record={record} />;
  }

  // Unauthenticated visitor or user without active membership:
  // Do NOT expose live facility inventory counts, batch lots, or transfers.
  const catalogueItem = SIMULATED_MEDICINES.find(
    (m) => m.id === decodedMedicineId
  );

  if (!catalogueItem) {
    return (
      <div className="py-8 text-center space-y-3">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-[var(--mnx-warning-soft)] border border-[var(--mnx-warning-border)] text-[12.5px] font-medium text-[var(--mnx-warning-text)]">
          <ShieldCheckIcon className="w-4 h-4" />
          Authentication Required for Operational Record
        </div>
        <h2 className="text-[18px] font-semibold text-[var(--mnx-text-primary)]">
          Facility Inventory Record Restricted
        </h2>
        <p className="text-[13.5px] text-[var(--mnx-text-secondary)] max-w-[520px] mx-auto">
          Medicine passports for database-cataloged items and facility-level stock lots require an authenticated session with active facility membership.
        </p>
        <div className="pt-2">
          <Link
            href="/"
            className="inline-flex items-center px-4 py-2 rounded-md bg-[var(--mnx-primary)] hover:bg-[var(--mnx-primary-hover)] text-[var(--mnx-on-primary)] text-[13px] font-medium"
          >
            Sign In at Command Workspace
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="p-4 sm:p-5 rounded-lg bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-primary-border)] space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2 py-0.5 rounded bg-[var(--mnx-primary)] text-[var(--mnx-on-primary)] text-[11px] font-semibold">
            MEDNEXUS CATALOGUE REFERENCE
          </span>
          <span className="font-mono text-[12px] text-[var(--mnx-text-secondary)]">
            ID: {catalogueItem.id} · SKU: {catalogueItem.skuCode}
          </span>
          <span className="px-2 py-0.5 rounded border border-[var(--mnx-border)] bg-[var(--mnx-surface)] text-[11.5px] font-medium capitalize text-[var(--mnx-text-primary)]">
            {catalogueItem.storageRequirement} storage
          </span>
        </div>

        <h1 className="font-display text-[22px] font-semibold tracking-[-0.015em] text-[var(--mnx-text-primary)]">
          {catalogueItem.name}
        </h1>
        <p className="text-[13.5px] text-[var(--mnx-text-secondary)]">
          {catalogueItem.genericName} · {catalogueItem.strength} ·{" "}
          {catalogueItem.formulation} · Unit: {catalogueItem.unit}
        </p>
        <div className="text-[12px] text-[var(--mnx-text-muted)]">
          Criticality: {catalogueItem.criticalityTier.replace("_", "-")} · Min transfer shelf life:{" "}
          {catalogueItem.minShelfLifeDaysForTransfer} days
        </div>
      </div>

      <div className="p-4 rounded-md bg-[var(--mnx-warning-soft)] border border-[var(--mnx-warning-border)] space-y-2">
        <div className="text-[13.5px] font-semibold text-[var(--mnx-warning-text)]">
          Facility Batch &amp; Stock Records Protected
        </div>
        <p className="text-[13px] text-[var(--mnx-text-secondary)]">
          Batch lot numbers, facility stock balances, transfer history, and live replenishment forecasts are only accessible to signed-in hospital staff with active facility memberships.
        </p>
        <div className="pt-1">
          <Link
            href="/"
            className="inline-flex items-center px-3.5 py-2 rounded-md bg-[var(--mnx-primary)] hover:bg-[var(--mnx-primary-hover)] text-[var(--mnx-on-primary)] text-[12.5px] font-medium"
          >
            Sign In at Command Workspace
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function StandalonePassportPage({
  params,
  searchParams,
}: {
  params: Promise<{ medicineId: string }>;
  searchParams: Promise<{ facility?: string }>;
}) {
  return (
    <div className="min-h-screen bg-[var(--mnx-canvas)] text-[var(--mnx-text-primary)] py-6 px-4 sm:px-6">
      <div className="max-w-[920px] mx-auto space-y-5">
        <header className="bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-lg px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <MednexusMark className="w-7 h-7" />
            <div>
              <div className="text-[15px] font-semibold text-[var(--mnx-text-primary)]">
                MEDNEXUS · Digital Medicine Passport
              </div>
              <div className="text-[12px] text-[var(--mnx-text-muted)]">
                Fictional healthcare formulary &amp; RLS-protected supply traceability
              </div>
            </div>
          </div>

          <Link
            href="/"
            className="px-3.5 py-2 rounded-md bg-[var(--mnx-primary)] hover:bg-[var(--mnx-primary-hover)] text-[var(--mnx-on-primary)] text-[13px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
          >
            Open Command Workspace
          </Link>
        </header>

        <main className="bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-lg p-5 sm:p-6">
          <Suspense
            fallback={
              <div className="py-8 text-center text-[13.5px] text-[var(--mnx-text-secondary)]">
                Verifying session &amp; loading Digital Medicine Passport…
              </div>
            }
          >
            <PassportContent params={params} searchParams={searchParams} />
          </Suspense>
        </main>

        <footer className="text-[12px] text-[var(--mnx-text-muted)] text-center">
          Public QR links show fictional catalogue reference metadata only. Live facility batches require Supabase authentication.
        </footer>
      </div>
    </div>
  );
}
