import type { DecisionContext } from "@/domain/types";

interface IncidentDecisionSummaryProps {
  readonly context: DecisionContext;
}

/** Read-only decision evidence: projected quantities are never presented as delivered stock. */
export function IncidentDecisionSummary({ context }: IncidentDecisionSummaryProps) {
  const donor = context.recommendedDonor;
  const deficit = Math.max(0, context.deficitUnits);
  if (deficit === 0) return null;

  const covered = Math.max(0, Math.min(deficit, donor?.recommendedTransferUnits ?? 0));
  const uncovered = deficit - covered;
  const coverage = Math.round((covered / deficit) * 100);
  const eta = donor?.totalSimulatedArrivalMinutes ?? null;

  return (
    <section aria-label="Projected emergency decision evidence"
      className="rounded-md border border-[var(--mnx-primary-border)] bg-[var(--mnx-primary-soft)] p-3 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--mnx-accent)]">
            Decision intelligence · simulated
          </p>
          <h3 className="mt-1 text-[14px] font-semibold leading-snug text-[var(--mnx-text-primary)]">
            {donor ? `Transfer from ${donor.facilityName}` : "No eligible donor within the window"}
          </h3>
        </div>
        <span className="font-display text-[26px] font-semibold tabular-nums leading-none text-[var(--mnx-text-primary)]">
          {coverage}%
        </span>
      </div>
      <div className="space-y-1.5">
        <div className="flex flex-wrap justify-between gap-x-2 text-[12px] text-[var(--mnx-text-secondary)]">
          <span>Projected shortfall coverage</span>
          <span className="font-medium tabular-nums">{covered} / {deficit} units</span>
        </div>
        <progress aria-label="Projected shortfall coverage" value={covered} max={deficit}
          className="mnx-decision-progress block h-2 w-full overflow-hidden rounded-full">
          {coverage}%
        </progress>
        <p className="text-[12px] text-[var(--mnx-text-secondary)]">
          {uncovered > 0 ? `${uncovered} units remain to be sourced.` : "Projected full coverage if transfer completes."}
        </p>
      </div>
      {donor && (
        <dl className="grid grid-cols-2 gap-2 border-t border-[var(--mnx-primary-border)] pt-3">
          <div>
            <dt className="text-[11.5px] text-[var(--mnx-text-secondary)]">Estimated arrival</dt>
            <dd className="font-semibold tabular-nums text-[var(--mnx-text-primary)]">{eta === null ? "Unavailable" : `${eta} min`}</dd>
            <dd className="text-[11.5px] text-[var(--mnx-text-secondary)]">
              {eta === null ? "No route estimate" : `${Math.max(0, context.deliveryDeadlineMinutes - eta)} min deadline margin`}
            </dd>
          </div>
          <div>
            <dt className="text-[11.5px] text-[var(--mnx-text-secondary)]">Donor safety stock</dt>
            <dd className="font-semibold tabular-nums text-[var(--mnx-text-primary)]">{donor.safetyStockProtectedUnits} units protected</dd>
            <dd className="text-[11.5px] text-[var(--mnx-text-secondary)]">{donor.postTransferRemainingSurplus} units surplus after plan</dd>
          </div>
        </dl>
      )}
      <p className="border-t border-[var(--mnx-primary-border)] pt-2 text-[11.5px] text-[var(--mnx-text-secondary)]">
        {donor ? "Human approval required. Estimates are not confirmed delivery or live GPS." : "Review alternative sourcing and procurement; no transfer has been authorized."}
      </p>
    </section>
  );
}
