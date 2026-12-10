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
      className="mnx-command-hero rounded-[10px] p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--mnx-command-muted)]">
            Recommended plan · simulated
          </p>
          <h3 className="mt-1 text-[16px] font-bold leading-snug text-white break-words">
            {donor ? `Transfer from ${donor.facilityName}` : "No eligible donor within the window"}
          </h3>
        </div>
        <span className="text-[34px] sm:text-[36px] font-bold tabular-nums leading-none text-[var(--mnx-command-mint)] shrink-0">
          {coverage}%
        </span>
      </div>
      <div className="space-y-1.5">
        <div className="flex flex-wrap justify-between gap-x-2 text-[12px] text-[var(--mnx-command-text)]">
          <span>Projected shortfall coverage</span>
          <span className="font-medium tabular-nums">{covered} / {deficit} units</span>
        </div>
        <progress aria-label="Projected shortfall coverage" value={covered} max={deficit}
          className="mnx-decision-progress block h-2 w-full overflow-hidden rounded-full">
          {coverage}%
        </progress>
        <p className="text-[12px] text-[var(--mnx-command-text)]">
          {uncovered > 0 ? `${uncovered} units remain to be sourced.` : "Projected full coverage if transfer completes."}
        </p>
      </div>
      {donor && (
        <dl className="grid grid-cols-2 gap-3 p-3 rounded-[7px] bg-[var(--mnx-command-panel)]">
          <div>
            <dt className="text-[11.5px] text-[var(--mnx-command-text)]">Estimated arrival</dt>
            <dd className="text-[16px] font-bold tabular-nums text-white">{eta === null ? "Unavailable" : `${eta} min`}</dd>
            <dd className="text-[11.5px] text-[var(--mnx-command-text)]">
              {eta === null ? "No route estimate" : `${Math.max(0, context.deliveryDeadlineMinutes - eta)} min deadline margin`}
            </dd>
          </div>
          <div>
            <dt className="text-[11.5px] text-[var(--mnx-command-text)]">Donor safety stock</dt>
            <dd className="text-[16px] font-bold tabular-nums text-white">{donor.safetyStockProtectedUnits} units protected</dd>
            <dd className="text-[11.5px] text-[var(--mnx-command-text)]">{donor.postTransferRemainingSurplus} units surplus after plan</dd>
          </div>
        </dl>
      )}
      <p className="border-t border-[var(--mnx-command-border)] pt-2 text-[11.5px] text-[var(--mnx-command-text)]">
        {donor ? "Human approval required. Estimates are not confirmed delivery or live GPS." : "Review alternative sourcing and procurement; no transfer has been authorized."}
      </p>
    </section>
  );
}
