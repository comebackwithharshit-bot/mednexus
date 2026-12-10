import { ChevronRightSmallIcon } from "../icons/MedicalIcons";

interface OperationsQuickPathProps {
  readonly onForecast: () => void;
  readonly onMatch: () => void;
  readonly onTransfers: () => void;
  readonly onProcurement: () => void;
}

/** Navigation only: never creates, approves or dispatches a transfer. */
export function OperationsQuickPath({ onForecast, onMatch, onTransfers, onProcurement }: OperationsQuickPathProps) {
  const actions = [
    { label: "Predict", description: "Explore shortage forecasts", action: onForecast },
    { label: "Match", description: "Review emergency donor", action: onMatch },
    { label: "Coordinate", description: "Track authorized transfers", action: onTransfers },
    { label: "Plan", description: "Review procurement needs", action: onProcurement },
  ];
  return (
    <section aria-label="Explore the medicine supply workflow" className="rounded-xl bg-[var(--mnx-surface)] border border-[var(--mnx-border)] p-3 sm:p-4 space-y-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="text-[13px] font-semibold text-[var(--mnx-text-primary)]">Explore the supply workflow</h2>
        <p className="text-[12px] text-[var(--mnx-text-secondary)]">From predicted shortage to human-authorized resolution</p>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        {actions.map(({ label, description, action }, index) => (
          <button key={label} type="button" onClick={action}
            className="mnx-quick-path-action group flex min-w-0 items-center gap-2 rounded-lg border border-[var(--mnx-border)] bg-[var(--mnx-canvas)] hover:bg-[var(--mnx-primary-soft)] hover:border-[var(--mnx-primary-border)] p-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]">
            <span aria-hidden="true" className="shrink-0 grid place-items-center w-7 h-7 rounded-md bg-[var(--mnx-primary-soft)] text-[var(--mnx-accent)] font-semibold tabular-nums text-[11px]">{String(index + 1).padStart(2, "0")}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-semibold text-[var(--mnx-text-primary)]">{label}</span>
              <span className="block text-[11px] leading-snug text-[var(--mnx-text-secondary)]">{description}</span>
            </span>
            <ChevronRightSmallIcon className="hidden sm:block w-4 h-4 shrink-0 text-[var(--mnx-accent)]" />
          </button>
        ))}
      </div>
    </section>
  );
}
