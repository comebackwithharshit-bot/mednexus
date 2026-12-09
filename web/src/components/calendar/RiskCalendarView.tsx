"use client";

import { useMemo, useState } from "react";
import {
  deriveCalendarEvents,
  type CalendarEventType,
  type OperationalCalendarEvent,
} from "@/domain/calendar";
import type { SimulationNetworkState } from "@/domain/types";
import { CloseIcon } from "../icons/MedicalIcons";
import type { NavModuleId } from "../types";

interface RiskCalendarViewProps {
  readonly state: SimulationNetworkState;
  readonly extraEvents?: readonly OperationalCalendarEvent[];
  readonly onNavigateWorkspace: (
    workspace: NavModuleId,
    facilityId?: string,
    medicineId?: string
  ) => void;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

const EVENT_TYPE_LABELS: Record<CalendarEventType | "all", string> = {
  all: "All event types",
  demand_event: "Urgent demand",
  predicted_stockout: "Predicted stockout",
  medicine_expiry: "Medicine expiry",
  scheduled_delivery: "Scheduled delivery",
  procurement_review: "Procurement review",
  transfer_milestone: "Transfer milestone",
};

function formatMonthTitle(year: number, monthIdx: number): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, monthIdx, 1)));
}

function toDateKey(year: number, monthIdx: number, day: number): string {
  const m = String(monthIdx + 1).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${year}-${m}-${d}`;
}

export function RiskCalendarView({
  state,
  extraEvents = [],
  onNavigateWorkspace,
}: RiskCalendarViewProps) {
  const scenarioDateKey = state.simulationClockIso.slice(0, 10);
  const [viewMode, setViewMode] = useState<"month" | "agenda">("month");
  const [year, setYear] = useState<number>(
    Number.parseInt(scenarioDateKey.slice(0, 4), 10)
  );
  const [monthIdx, setMonthIdx] = useState<number>(
    Number.parseInt(scenarioDateKey.slice(5, 7), 10) - 1
  );
  const [selectedDateKey, setSelectedDateKey] =
    useState<string>(scenarioDateKey);
  const [typeFilter, setTypeFilter] = useState<CalendarEventType | "all">(
    "all"
  );
  const [scheduleFilter, setScheduleFilter] = useState<
    "all" | "scheduled" | "predicted"
  >("all");
  const [activeEvent, setActiveEvent] =
    useState<OperationalCalendarEvent | null>(null);

  const allEvents = useMemo(() => {
    const derived = deriveCalendarEvents(state);
    if (extraEvents.length === 0) return derived;
    const seen = new Set(derived.map((e) => e.id));
    const extras = extraEvents.filter((e) => !seen.has(e.id));
    return [...derived, ...extras].sort((a, b) =>
      a.dateKey.localeCompare(b.dateKey)
    );
  }, [state, extraEvents]);
  const filteredEvents = useMemo(
    () =>
      allEvents.filter((e) => {
        if (typeFilter !== "all" && e.type !== typeFilter) return false;
        if (scheduleFilter !== "all" && e.scheduleKind !== scheduleFilter)
          return false;
        return true;
      }),
    [allEvents, typeFilter, scheduleFilter]
  );

  const monthPrefix = `${year}-${String(monthIdx + 1).padStart(2, "0")}`;
  const monthEvents = useMemo(
    () => filteredEvents.filter((e) => e.dateKey.startsWith(monthPrefix)),
    [filteredEvents, monthPrefix]
  );
  const monthCriticalCount = monthEvents.filter(
    (e) => e.severity === "critical"
  ).length;
  const monthScheduledCount = monthEvents.filter(
    (e) => e.scheduleKind === "scheduled"
  ).length;

  const eventsByDate = useMemo(() => {
    const map = new Map<string, OperationalCalendarEvent[]>();
    for (const ev of filteredEvents) {
      const list = map.get(ev.dateKey) ?? [];
      list.push(ev);
      map.set(ev.dateKey, list);
    }
    return map;
  }, [filteredEvents]);

  const selectedDayEvents = eventsByDate.get(selectedDateKey) ?? [];

  const firstWeekday = new Date(Date.UTC(year, monthIdx, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, monthIdx + 1, 0)).getUTCDate();
  const calendarCells: (number | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (calendarCells.length % 7 !== 0) {
    calendarCells.push(null);
  }

  const handlePrevMonth = () => {
    if (monthIdx === 0) {
      setYear((y) => y - 1);
      setMonthIdx(11);
    } else {
      setMonthIdx((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (monthIdx === 11) {
      setYear((y) => y + 1);
      setMonthIdx(0);
    } else {
      setMonthIdx((m) => m + 1);
    }
  };

  const handleJumpScenarioDate = () => {
    setYear(Number.parseInt(scenarioDateKey.slice(0, 4), 10));
    setMonthIdx(Number.parseInt(scenarioDateKey.slice(5, 7), 10) - 1);
    setSelectedDateKey(scenarioDateKey);
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1480px] w-full mx-auto space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[30px] lg:text-[32px] font-semibold tracking-[-0.025em] text-[var(--mnx-text-primary)]">
            Risk Calendar
          </h1>
          <p className="text-[14px] text-[var(--mnx-text-secondary)] mt-1">
            Scheduled deliveries, batch expiries, and predicted stockout dates derived from live network data.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div>
            <label htmlFor="cal-type-filter" className="sr-only">
              Filter calendar events by type
            </label>
            <select
              id="cal-type-filter"
              value={typeFilter}
              onChange={(e) =>
                setTypeFilter(e.target.value as CalendarEventType | "all")
              }
              className="h-9 px-2.5 rounded-md bg-[var(--mnx-surface)] border border-[var(--mnx-border)] text-[13px] text-[var(--mnx-text-primary)]"
            >
              {Object.entries(EVENT_TYPE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div
            role="group"
            aria-label="Filter by schedule type"
            className="inline-flex items-center bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-md p-0.5"
          >
            {(
              [
                { id: "all", label: "All" },
                { id: "predicted", label: "Predicted" },
                { id: "scheduled", label: "Scheduled" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={scheduleFilter === opt.id}
                onClick={() => setScheduleFilter(opt.id)}
                className={`px-2.5 py-1 rounded text-[12px] font-medium ${
                  scheduleFilter === opt.id
                    ? "bg-[var(--mnx-primary-soft)] text-[var(--mnx-accent)] border border-[var(--mnx-primary-border)]"
                    : "text-[var(--mnx-text-secondary)] border border-transparent hover:text-[var(--mnx-text-primary)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div
            role="group"
            aria-label="Calendar view mode"
            className="inline-flex items-center bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-md p-0.5"
          >
            <button
              type="button"
              aria-pressed={viewMode === "month"}
              onClick={() => setViewMode("month")}
              className={`px-3 py-1 rounded text-[12.5px] font-medium ${
                viewMode === "month"
                  ? "bg-[var(--mnx-primary)] text-[var(--mnx-on-primary)]"
                  : "text-[var(--mnx-text-secondary)]"
              }`}
            >
              Month
            </button>
            <button
              type="button"
              aria-pressed={viewMode === "agenda"}
              onClick={() => setViewMode("agenda")}
              className={`px-3 py-1 rounded text-[12.5px] font-medium ${
                viewMode === "agenda"
                  ? "bg-[var(--mnx-primary)] text-[var(--mnx-on-primary)]"
                  : "text-[var(--mnx-text-secondary)]"
              }`}
            >
              Agenda
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px] gap-6 items-start">
        {viewMode === "month" ? (
          <section
            aria-label="Monthly risk calendar"
            className="bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-lg overflow-hidden"
          >
            {/* Calendar Header Controls */}
            <div className="px-4 py-3 border-b border-[var(--mnx-border)] flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="font-display text-[19px] font-semibold tracking-[-0.015em] text-[var(--mnx-text-primary)]">
                  {formatMonthTitle(year, monthIdx)}
                </h2>
                <span className="text-[12px] text-[var(--mnx-text-muted)] tabular-nums">
                  {monthEvents.length} events · {monthCriticalCount} critical · {monthScheduledCount} scheduled
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  aria-label="Previous month"
                  className="h-8 px-2.5 rounded-md bg-[var(--mnx-surface-secondary)] hover:bg-[var(--mnx-surface-hover)] border border-[var(--mnx-border)] text-[13px] text-[var(--mnx-text-primary)] transition-colors duration-150"
                >
                  Prev
                </button>
                <button
                  type="button"
                  onClick={handleJumpScenarioDate}
                  className="h-8 px-3 rounded-md bg-[var(--mnx-surface-secondary)] hover:bg-[var(--mnx-surface-hover)] border border-[var(--mnx-border)] text-[12.5px] font-medium text-[var(--mnx-accent)] transition-colors duration-150"
                >
                  Scenario Date (Dec 8)
                </button>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  aria-label="Next month"
                  className="h-8 px-2.5 rounded-md bg-[var(--mnx-surface-secondary)] hover:bg-[var(--mnx-surface-hover)] border border-[var(--mnx-border)] text-[13px] text-[var(--mnx-text-primary)] transition-colors duration-150"
                >
                  Next
                </button>
              </div>
            </div>

            {/* Schedule & Severity Legend Bar */}
            <div className="px-4 py-2 border-b border-[var(--mnx-border)] bg-[var(--mnx-surface)] flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[var(--mnx-text-secondary)]">
              <div className="flex flex-wrap items-center gap-3.5">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[var(--mnx-accent)]" aria-hidden="true" />
                  Scheduled date
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full border-[1.75px] border-[var(--mnx-accent)] bg-transparent" aria-hidden="true" />
                  Predicted date
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3.5">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[var(--mnx-critical)]" aria-hidden="true" />
                  Critical
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[var(--mnx-warning)]" aria-hidden="true" />
                  Warning
                </span>
              </div>
            </div>

            {/* Weekday Header */}
            <div className="grid grid-cols-7 border-b border-[var(--mnx-border)] bg-[var(--mnx-surface-secondary)] text-center text-[12px] font-medium text-[var(--mnx-text-secondary)]">
              {WEEKDAYS.map((wd) => (
                <div key={wd} className="py-2">
                  {wd}
                </div>
              ))}
            </div>

            {/* Month Grid */}
            <div className="grid grid-cols-7 divide-x divide-y divide-[var(--mnx-border)]">
              {calendarCells.map((day, idx) => {
                if (day === null) {
                  return (
                    <div
                      key={`empty-${idx}`}
                      className="min-h-[78px] sm:min-h-[106px] bg-[var(--mnx-surface-secondary)]/45"
                    />
                  );
                }

                const key = toDateKey(year, monthIdx, day);
                const dayEvents = eventsByDate.get(key) ?? [];
                const isSelected = key === selectedDateKey;
                const isScenarioToday = key === scenarioDateKey;
                const hasCritical = dayEvents.some(
                  (e) => e.severity === "critical"
                );
                const hasWarning = dayEvents.some(
                  (e) => e.severity === "warning"
                );

                return (
                  <div
                    key={key}
                    className={`min-h-[78px] sm:min-h-[106px] p-1.5 sm:p-2 flex flex-col justify-between gap-1.5 transition-colors duration-150 ${
                      isSelected
                        ? "bg-[var(--mnx-primary-soft)] ring-1 ring-inset ring-[var(--mnx-primary-border)]"
                        : "bg-[var(--mnx-surface)] hover:bg-[var(--mnx-surface-secondary)]/65"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedDateKey(key)}
                      aria-label={`${key}, ${dayEvents.length} events${isScenarioToday ? " (Scenario Today)" : ""}`}
                      aria-pressed={isSelected}
                      title={isScenarioToday ? "Scenario Date (Today)" : undefined}
                      className="w-full min-w-0 flex items-center justify-between gap-1 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
                    >
                      <span
                        className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-[12px] font-semibold tabular-nums shrink-0 ${
                          isScenarioToday
                            ? "bg-[var(--mnx-primary)] text-[var(--mnx-on-primary)]"
                            : "text-[var(--mnx-text-primary)]"
                        }`}
                      >
                        {day}
                      </span>
                      {dayEvents.length > 0 && (
                        <span className="hidden sm:inline-flex items-center justify-center min-w-[20px] px-1 py-0.5 rounded bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[10.5px] font-semibold tabular-nums text-[var(--mnx-text-primary)] shrink-0">
                          {dayEvents.length}
                        </span>
                      )}
                    </button>

                    {dayEvents.length > 0 && (
                      <>
                        {/* Compact mobile dot summary (< 640px) */}
                        <div className="flex sm:hidden items-center gap-1 pt-1">
                          {hasCritical && (
                            <span
                              className="w-2 h-2 rounded-full bg-[var(--mnx-critical)]"
                              aria-hidden="true"
                            />
                          )}
                          {hasWarning && (
                            <span
                              className="w-2 h-2 rounded-full bg-[var(--mnx-warning)]"
                              aria-hidden="true"
                            />
                          )}
                          {dayEvents.some((e) => e.severity === "info") && (
                            <span
                              className="w-2 h-2 rounded-full bg-[var(--mnx-accent)]"
                              aria-hidden="true"
                            />
                          )}
                        </div>

                        {/* Rich clickable chips on >= 640px */}
                        <div className="hidden sm:flex flex-col gap-1 min-w-0">
                          {dayEvents.slice(0, 2).map((ev) => {
                            const borderCls =
                              ev.severity === "critical"
                                ? "border-l-[var(--mnx-critical)]"
                                : ev.severity === "warning"
                                  ? "border-l-[var(--mnx-warning)]"
                                  : "border-l-[var(--mnx-accent)]";
                            const dotCls =
                              ev.severity === "critical"
                                ? ev.scheduleKind === "scheduled"
                                  ? "bg-[var(--mnx-critical)]"
                                  : "border-[1.5px] border-[var(--mnx-critical)]"
                                : ev.severity === "warning"
                                  ? ev.scheduleKind === "scheduled"
                                    ? "bg-[var(--mnx-warning)]"
                                    : "border-[1.5px] border-[var(--mnx-warning)]"
                                  : ev.scheduleKind === "scheduled"
                                    ? "bg-[var(--mnx-accent)]"
                                    : "border-[1.5px] border-[var(--mnx-accent)]";
                            return (
                              <button
                                key={ev.id}
                                type="button"
                                onClick={() => {
                                  setSelectedDateKey(key);
                                  setActiveEvent(ev);
                                }}
                                title={`${ev.title} (${ev.scheduleKind})`}
                                className={`w-full text-left px-1.5 py-0.5 rounded bg-[var(--mnx-surface-secondary)] hover:bg-[var(--mnx-surface-hover)] border border-[var(--mnx-border)] border-l-2 ${borderCls} flex items-center gap-1 min-w-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--mnx-focus)]`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotCls}`}
                                  aria-hidden="true"
                                />
                                <span className="text-[10.5px] font-medium text-[var(--mnx-text-primary)] truncate">
                                  {ev.title}
                                </span>
                              </button>
                            );
                          })}
                          {dayEvents.length > 2 && (
                            <button
                              type="button"
                              onClick={() => setSelectedDateKey(key)}
                              className="text-left text-[10.5px] font-medium text-[var(--mnx-accent)] px-1 hover:underline"
                            >
                              +{dayEvents.length - 2} more
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ) : (
          <section
            aria-label="Chronological risk agenda"
            className="bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-lg divide-y divide-[var(--mnx-border)]"
          >
            {filteredEvents.length === 0 ? (
              <div className="p-8 text-center text-[14px] text-[var(--mnx-text-secondary)]">
                No operational calendar events match the selected filter.
              </div>
            ) : (
              filteredEvents.map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => setActiveEvent(ev)}
                  className="w-full text-left p-4 hover:bg-[var(--mnx-surface-secondary)] flex flex-wrap items-center justify-between gap-3 transition-colors duration-150"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[12px] tabular-nums text-[var(--mnx-text-muted)]">
                        {ev.dateKey} · {ev.timeLabel}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[11px] font-medium capitalize text-[var(--mnx-text-secondary)]">
                        {ev.scheduleKind}
                      </span>
                    </div>
                    <div className="text-[14.5px] font-semibold text-[var(--mnx-text-primary)]">
                      {ev.title}
                    </div>
                    <div className="text-[13px] text-[var(--mnx-text-secondary)]">
                      {ev.facilityName} · {ev.reason}
                    </div>
                  </div>

                  <span
                    className={`px-2.5 py-0.5 rounded border text-[12px] font-medium capitalize shrink-0 ${
                      ev.severity === "critical"
                        ? "bg-[var(--mnx-critical-soft)] border-[var(--mnx-critical-border)] text-[var(--mnx-critical-text)]"
                        : ev.severity === "warning"
                          ? "bg-[var(--mnx-warning-soft)] border-[var(--mnx-warning-border)] text-[var(--mnx-warning-text)]"
                          : "bg-[var(--mnx-surface-secondary)] border-[var(--mnx-border)] text-[var(--mnx-text-secondary)]"
                    }`}
                  >
                    {ev.severity}
                  </span>
                </button>
              ))
            )}
          </section>
        )}

        {/* Right Side Panel: Selected Date + Upcoming Events */}
        <aside
          aria-label="Selected date and upcoming events"
          className="bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-lg overflow-hidden space-y-0"
        >
          <div className="px-4 py-3 border-b border-[var(--mnx-border)]">
            <h2 className="text-[16px] font-semibold text-[var(--mnx-text-primary)]">
              Events on {selectedDateKey}
            </h2>
            <p className="text-[12px] text-[var(--mnx-text-muted)]">
              Click an event to inspect details and recommended action.
            </p>
          </div>

          <div className="divide-y divide-[var(--mnx-border)]">
            {selectedDayEvents.length === 0 ? (
              <div className="p-4 text-[13px] text-[var(--mnx-text-secondary)]">
                No scheduled or predicted events on {selectedDateKey}.
              </div>
            ) : (
              selectedDayEvents.map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => setActiveEvent(ev)}
                  className="w-full text-left p-3.5 hover:bg-[var(--mnx-surface-secondary)] transition-colors duration-150 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[11.5px] font-semibold capitalize ${
                        ev.severity === "critical"
                          ? "text-[var(--mnx-critical-text)]"
                          : ev.severity === "warning"
                            ? "text-[var(--mnx-warning-text)]"
                            : "text-[var(--mnx-accent)]"
                      }`}
                    >
                      {ev.scheduleKind} · {ev.severity}
                    </span>
                    <span className="font-mono text-[11.5px] text-[var(--mnx-text-muted)]">
                      {ev.timeLabel}
                    </span>
                  </div>
                  <div className="text-[13.5px] font-semibold text-[var(--mnx-text-primary)]">
                    {ev.title}
                  </div>
                  <div className="text-[12.5px] text-[var(--mnx-text-secondary)]">
                    {ev.facilityName}
                  </div>
                </button>
              ))
            )}
          </div>

          <div className="px-4 py-3 border-t border-b border-[var(--mnx-border)] bg-[var(--mnx-surface-secondary)]">
            <h3 className="text-[13.5px] font-semibold text-[var(--mnx-text-primary)]">
              All Upcoming Network Events ({filteredEvents.length})
            </h3>
          </div>
          <div className="divide-y divide-[var(--mnx-border)] max-h-[260px] overflow-y-auto mnx-scroll">
            {filteredEvents.map((ev) => (
              <button
                key={`up-${ev.id}`}
                type="button"
                onClick={() => {
                  setSelectedDateKey(ev.dateKey);
                  setYear(Number.parseInt(ev.dateKey.slice(0, 4), 10));
                  setMonthIdx(Number.parseInt(ev.dateKey.slice(5, 7), 10) - 1);
                  setActiveEvent(ev);
                }}
                className="w-full text-left px-4 py-2.5 hover:bg-[var(--mnx-surface-secondary)] flex items-center justify-between gap-2 text-[12.5px]"
              >
                <span className="truncate font-medium text-[var(--mnx-text-primary)]">
                  {ev.title}
                </span>
                <span className="font-mono text-[11.5px] tabular-nums text-[var(--mnx-text-muted)] shrink-0">
                  {ev.dateKey}
                </span>
              </button>
            ))}
          </div>
        </aside>
      </div>

      {/* Contextual Event Detail Drawer */}
      {activeEvent && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cal-event-detail-title"
          className="fixed inset-0 z-50 flex justify-end"
        >
          <div
            className="fixed inset-0 bg-[#18232D]/40"
            onClick={() => setActiveEvent(null)}
            aria-hidden="true"
          />
          <div className="mnx-drawer-in relative w-full max-w-[440px] bg-[var(--mnx-surface)] border-l border-[var(--mnx-border)] h-full overflow-y-auto overscroll-contain p-6 space-y-4 z-10 shadow-sm">
            <div className="flex items-start justify-between gap-2 border-b border-[var(--mnx-border)] pb-3">
              <div>
                <div className="text-[12px] font-semibold capitalize text-[var(--mnx-accent)]">
                  {activeEvent.scheduleKind} date · {activeEvent.severity}
                </div>
                <h2
                  id="cal-event-detail-title"
                  className="text-[18px] font-semibold text-[var(--mnx-text-primary)] mt-0.5"
                >
                  {activeEvent.title}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close calendar event details"
                onClick={() => setActiveEvent(null)}
                className="h-8 w-8 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] inline-flex items-center justify-center"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-[13.5px]">
              <div className="flex justify-between gap-2">
                <span className="text-[var(--mnx-text-secondary)]">Facility</span>
                <span className="font-medium text-[var(--mnx-text-primary)]">
                  {activeEvent.facilityName}
                </span>
              </div>
              {activeEvent.medicineName && (
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--mnx-text-secondary)]">
                    Medicine
                  </span>
                  <span className="font-medium text-[var(--mnx-text-primary)]">
                    {activeEvent.medicineName}
                  </span>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <span className="text-[var(--mnx-text-secondary)]">
                  Expected date
                </span>
                <span className="font-mono text-[12.5px] tabular-nums text-[var(--mnx-text-primary)]">
                  {activeEvent.dateKey} ({activeEvent.timeLabel})
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] space-y-2 text-[13px]">
              <div className="font-semibold text-[var(--mnx-text-primary)]">
                Operational Context
              </div>
              <p className="text-[var(--mnx-text-secondary)]">
                {activeEvent.reason}
              </p>
              <div className="pt-1 border-t border-[var(--mnx-border)]">
                <span className="font-semibold text-[var(--mnx-text-primary)]">
                  Recommended action:{" "}
                </span>
                <span className="text-[var(--mnx-text-secondary)]">
                  {activeEvent.recommendedAction}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onNavigateWorkspace(
                  activeEvent.targetWorkspace,
                  activeEvent.facilityId,
                  activeEvent.medicineId
                );
                setActiveEvent(null);
              }}
              className="w-full min-h-[42px] px-4 rounded-md bg-[var(--mnx-primary)] hover:bg-[var(--mnx-primary-hover)] text-[var(--mnx-on-primary)] text-[13.5px] font-medium"
            >
              Open Related Workspace
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
