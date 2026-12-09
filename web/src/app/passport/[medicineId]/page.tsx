import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createInitialSimulationState } from "@/data/simulated-network";
import { buildMedicinePassportRecord } from "@/domain/passport";
import { MedicinePassportView } from "@/components/passport/MedicinePassportView";
import { MednexusMark } from "@/components/icons/MedicalIcons";

async function PassportContent({
  params,
  searchParams,
}: {
  params: Promise<{ medicineId: string }>;
  searchParams: Promise<{ facility?: string }>;
}) {
  const { medicineId } = await params;
  const { facility } = await searchParams;
  const state = createInitialSimulationState();

  const record = buildMedicinePassportRecord({
    state,
    medicineId: decodeURIComponent(medicineId),
    facilityId: facility ? decodeURIComponent(facility) : undefined,
  });

  if (!record) {
    notFound();
  }

  return <MedicinePassportView record={record} />;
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
                Read-only demonstration record · Fictional hospital inventory data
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
                Loading Digital Medicine Passport…
              </div>
            }
          >
            <PassportContent params={params} searchParams={searchParams} />
          </Suspense>
        </main>

        <footer className="text-[12px] text-[var(--mnx-text-muted)] text-center">
          Seeded demonstration passport route. Shared cross-device persistence for user-added medicines requires backend database synchronization.
        </footer>
      </div>
    </div>
  );
}
