"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { DerivedNotification } from "@/domain/notifications";
import type {
  FacilityId,
  HospitalFacility,
  MedicineDefinition,
  MedicineId,
} from "@/domain/types";
import {
  BellIcon,
  CloseIcon,
  MenuIcon,
  SearchIcon,
  UserIcon,
  WarningIcon,
} from "../icons/MedicalIcons";
import type {
  NavModuleId,
  NotificationSeverityFilter,
  ThemeAppearance,
} from "../types";

interface SearchOption {
  readonly id: string;
  readonly kind: "medicine" | "facility";
  readonly label: string;
  readonly meta: string;
  readonly medicineId?: MedicineId;
  readonly facilityId?: FacilityId;
}

interface GlobalCommandBarProps {
  readonly pageTitle: string;
  readonly facilities: readonly HospitalFacility[];
  readonly medicines: readonly MedicineDefinition[];
  readonly activeFacilityId: FacilityId;
  readonly onFacilityChange: (facilityId: FacilityId) => void;
  readonly onSelectMedicine: (medicineId: MedicineId) => void;
  readonly notifications: readonly DerivedNotification[];
  readonly readNotificationIds: ReadonlySet<string>;
  readonly onMarkNotificationRead: (id: string) => void;
  readonly onMarkAllNotificationsRead: () => void;
  readonly onNotificationNavigate: (item: DerivedNotification) => void;
  readonly sosActive: boolean;
  readonly onTriggerEmergencySos: () => void;
  readonly onOpenMobileNav: () => void;
  readonly onNavigateModule: (module: NavModuleId) => void;
  readonly theme: ThemeAppearance;
  readonly onToggleTheme: () => void;
  readonly onOpenAccountModal: () => void;
  readonly onResetDemo: () => void;
  readonly accountLabel: string;
  readonly accountSubtitle: string;
  readonly isConnectedMode: boolean;
  readonly onRefreshDatabase?: () => void;
  readonly refreshing?: boolean;
}

export function GlobalCommandBar({
  pageTitle,
  facilities,
  medicines,
  activeFacilityId,
  onFacilityChange,
  onSelectMedicine,
  notifications,
  readNotificationIds,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onNotificationNavigate,
  sosActive,
  onTriggerEmergencySos,
  onOpenMobileNav,
  onNavigateModule,
  theme,
  onToggleTheme,
  onOpenAccountModal,
  onResetDemo,
  accountLabel,
  accountSubtitle,
  isConnectedMode,
  onRefreshDatabase,
  refreshing = false,
}: GlobalCommandBarProps) {
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifTab, setNotifTab] = useState<"all" | "unread">("all");
  const [notifFilter, setNotifFilter] =
    useState<NotificationSeverityFilter>("all");
  const [profileOpen, setProfileOpen] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const notifContainerRef = useRef<HTMLDivElement>(null);
  const profileContainerRef = useRef<HTMLDivElement>(null);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !readNotificationIds.has(n.id)).length,
    [notifications, readNotificationIds]
  );

  const filteredNotifications = useMemo(() => {
    return notifications.filter((n) => {
      if (notifTab === "unread" && readNotificationIds.has(n.id)) {
        return false;
      }
      if (notifFilter !== "all" && n.severity !== notifFilter) {
        return false;
      }
      return true;
    });
  }, [notifications, notifTab, notifFilter, readNotificationIds]);

  const searchOptions: readonly SearchOption[] = useMemo(() => {
    const medOpts: SearchOption[] = medicines.map((m) => ({
      id: `med-${m.id}`,
      kind: "medicine",
      label: m.name,
      meta: `${m.skuCode} · ${m.strength} · ${m.unit}`,
      medicineId: m.id,
    }));
    const facOpts: SearchOption[] = facilities.map((f) => ({
      id: `fac-${f.id}`,
      kind: "facility",
      label: f.name,
      meta: `${f.code} · ${f.zone}`,
      facilityId: f.id,
    }));
    return [...medOpts, ...facOpts];
  }, [facilities, medicines]);

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return searchOptions.slice(0, 6);
    return searchOptions.filter(
      (o) =>
        o.label.toLowerCase().includes(q) || o.meta.toLowerCase().includes(q)
    );
  }, [query, searchOptions]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === "/" &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "SELECT" &&
        document.activeElement?.tagName !== "TEXTAREA"
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchOpen(true);
      } else if (e.key === "Escape") {
        setSearchOpen(false);
        setNotifOpen(false);
        setProfileOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setSearchOpen(false);
      }
      if (
        notifContainerRef.current &&
        !notifContainerRef.current.contains(e.target as Node)
      ) {
        setNotifOpen(false);
      }
      if (
        profileContainerRef.current &&
        !profileContainerRef.current.contains(e.target as Node)
      ) {
        setProfileOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  const handleSelectOption = (option: SearchOption) => {
    if (option.kind === "medicine" && option.medicineId) {
      onSelectMedicine(option.medicineId);
      onNavigateModule("medicine-inventory");
    } else if (option.kind === "facility" && option.facilityId) {
      onFacilityChange(option.facilityId);
    }
    setQuery("");
    setSearchOpen(false);
    setHighlightedIdx(0);
  };

  return (
    <header
      aria-label={`${pageTitle} workspace controls`}
      className="sticky top-0 z-40 bg-[var(--mnx-surface)] border-b border-[var(--mnx-border)] px-3 sm:px-6 h-[64px] flex items-center justify-between gap-3"
    >
      {/* Left: Mobile Drawer Trigger + Workspace Scope + Facility Selector */}
      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label="Open navigation menu"
          className="md:hidden h-10 w-10 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[var(--mnx-text-secondary)] hover:text-[var(--mnx-text-primary)] inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
        >
          <MenuIcon className="w-5 h-5" />
        </button>

        <span
          translate="no"
          className="sm:hidden font-display text-[15px] font-bold tracking-[-0.02em] text-[var(--mnx-text-primary)] whitespace-nowrap"
        >
          MEDNEXUS
        </span>

        <div className="hidden sm:flex items-center gap-2.5 min-w-0 shrink-0">
          <span className="text-[12px] font-medium text-[var(--mnx-text-muted)] whitespace-nowrap hidden xl:inline">
            Facility context
          </span>
          <label htmlFor="header-facility-select" className="sr-only">
            Active hospital facility
          </label>
          <select
            id="header-facility-select"
            value={activeFacilityId}
            onChange={(e) => onFacilityChange(e.target.value)}
            className="h-9 bg-[var(--mnx-surface-secondary)] text-[var(--mnx-text-primary)] border border-[var(--mnx-border)] rounded-md px-2.5 text-[13.5px] font-medium focus:outline-none focus:ring-2 focus:ring-[var(--mnx-focus)] cursor-pointer w-[195px] sm:w-[205px]"
          >
            {facilities.map((facility) => (
              <option
                key={facility.id}
                value={facility.id}
                className="bg-[var(--mnx-surface)] text-[var(--mnx-text-primary)]"
              >
                {facility.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Center: Global Search */}
      <div
        ref={searchContainerRef}
        className="relative hidden lg:block flex-1 min-w-[160px] max-w-[300px]"
      >
        <SearchIcon className="w-4 h-4 text-[var(--mnx-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <label htmlFor="global-search-input" className="sr-only">
          Search medicines or hospitals
        </label>
        <input
          ref={searchInputRef}
          id="global-search-input"
          name="globalSearch"
          type="text"
          role="combobox"
          autoComplete="off"
          spellCheck={false}
          aria-expanded={searchOpen}
          aria-controls="global-search-results"
          aria-autocomplete="list"
          value={query}
          onFocus={() => setSearchOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setSearchOpen(true);
            setHighlightedIdx(0);
          }}
          onKeyDown={(e) => {
            if (!searchOpen && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
              setSearchOpen(true);
              return;
            }
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setHighlightedIdx((prev) =>
                filteredOptions.length === 0
                  ? 0
                  : (prev + 1) % filteredOptions.length
              );
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setHighlightedIdx((prev) =>
                filteredOptions.length === 0
                  ? 0
                  : (prev - 1 + filteredOptions.length) % filteredOptions.length
              );
            } else if (e.key === "Enter" && searchOpen) {
              const chosen = filteredOptions[highlightedIdx];
              if (chosen) {
                e.preventDefault();
                handleSelectOption(chosen);
              }
            }
          }}
          placeholder="Search medicines or hospitals…"
          className="w-full h-9 bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] rounded-md pl-9 pr-8 text-[13.5px] text-[var(--mnx-text-primary)] placeholder:text-[var(--mnx-text-muted)] focus:outline-none focus:bg-[var(--mnx-surface)] focus:ring-2 focus:ring-[var(--mnx-focus)]"
        />
        <kbd className="absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded bg-[var(--mnx-surface)] border border-[var(--mnx-border)] font-mono text-[11px] text-[var(--mnx-text-muted)] pointer-events-none">
          /
        </kbd>

        {searchOpen && (
          <ul
            id="global-search-results"
            role="listbox"
            aria-label="Search suggestions"
            className="absolute left-0 right-0 top-[42px] bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-lg py-1 z-50 max-h-[290px] overflow-y-auto mnx-scroll shadow-sm"
          >
            {filteredOptions.length === 0 ? (
              <li className="px-3 py-2.5 text-[13px] text-[var(--mnx-text-secondary)]">
                No matching medicine or facility. Try &ldquo;Medicine X&rdquo; or &ldquo;Nerul&rdquo;.
              </li>
            ) : (
              filteredOptions.map((option, idx) => {
                const active = idx === highlightedIdx;
                return (
                  <li key={option.id} role="option" aria-selected={active}>
                    <button
                      type="button"
                      onClick={() => handleSelectOption(option)}
                      className={`w-full text-left px-3 py-2 transition-colors duration-150 ${
                        active
                          ? "bg-[var(--mnx-surface-secondary)]"
                          : "hover:bg-[var(--mnx-surface-secondary)]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13.5px] font-medium text-[var(--mnx-text-primary)] truncate">
                          {option.label}
                        </span>
                        <span className="text-[11px] font-medium text-[var(--mnx-text-muted)] shrink-0">
                          {option.kind === "medicine" ? "Medicine" : "Hospital"}
                        </span>
                      </div>
                      <div className="text-[12px] text-[var(--mnx-text-secondary)] truncate">
                        {option.meta}
                      </div>
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        )}
      </div>

      {/* Right: Notification Centre + Profile Menu + Emergency SOS */}
      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        <div ref={notifContainerRef} className="relative">
          <button
            type="button"
            aria-label={`Notifications, ${unreadCount} unread`}
            aria-expanded={notifOpen}
            onClick={() => {
              setNotifOpen((o) => !o);
              setProfileOpen(false);
            }}
            className="relative h-10 px-2.5 rounded-md bg-[var(--mnx-surface-secondary)] hover:bg-[var(--mnx-surface-hover)] border border-[var(--mnx-border)] inline-flex items-center gap-1.5 text-[var(--mnx-text-primary)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
          >
            <BellIcon className="w-4 h-4 text-[var(--mnx-text-secondary)]" />
            {unreadCount > 0 && (
              <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-[var(--mnx-danger-bg)] text-[#FFFFFF] text-[11.5px] font-semibold tabular-nums">
                {unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div
              role="region"
              aria-label="Notification Centre"
              className="absolute right-0 top-[46px] w-[340px] sm:w-[430px] bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-lg z-50 shadow-sm overflow-hidden"
            >
              <div className="px-4 py-3 border-b border-[var(--mnx-border)] flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-[14px] font-semibold text-[var(--mnx-text-primary)]">
                    Notification Centre
                  </h2>
                  <p className="text-[12px] text-[var(--mnx-text-muted)]">
                    {unreadCount} unread · Deduplicated from live state
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={onMarkAllNotificationsRead}
                      className="text-[12px] font-medium text-[var(--mnx-accent)] hover:underline"
                    >
                      Mark all read
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label="Close notifications"
                    onClick={() => setNotifOpen(false)}
                    className="p-1 rounded text-[var(--mnx-text-secondary)] hover:text-[var(--mnx-text-primary)]"
                  >
                    <CloseIcon className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* All / Unread + Severity Filters */}
              <div className="px-3 py-2 bg-[var(--mnx-surface-secondary)] border-b border-[var(--mnx-border)] flex flex-wrap items-center justify-between gap-2">
                <div role="tablist" aria-label="Read filter" className="flex items-center gap-1">
                  <button
                    role="tab"
                    type="button"
                    aria-selected={notifTab === "all"}
                    onClick={() => setNotifTab("all")}
                    className={`px-2 py-0.5 rounded text-[12px] font-medium ${
                      notifTab === "all"
                        ? "bg-[var(--mnx-surface)] text-[var(--mnx-text-primary)] border border-[var(--mnx-border)]"
                        : "text-[var(--mnx-text-secondary)]"
                    }`}
                  >
                    All ({notifications.length})
                  </button>
                  <button
                    role="tab"
                    type="button"
                    aria-selected={notifTab === "unread"}
                    onClick={() => setNotifTab("unread")}
                    className={`px-2 py-0.5 rounded text-[12px] font-medium ${
                      notifTab === "unread"
                        ? "bg-[var(--mnx-surface)] text-[var(--mnx-text-primary)] border border-[var(--mnx-border)]"
                        : "text-[var(--mnx-text-secondary)]"
                    }`}
                  >
                    Unread ({unreadCount})
                  </button>
                </div>

                <div role="group" aria-label="Severity filter" className="flex items-center gap-1">
                  {(
                    [
                      { id: "all", label: "All" },
                      { id: "critical", label: "Critical" },
                      { id: "warning", label: "Warning" },
                      { id: "info", label: "Info" },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      aria-pressed={notifFilter === tab.id}
                      onClick={() => setNotifFilter(tab.id)}
                      className={`px-2 py-0.5 rounded text-[11.5px] font-medium ${
                        notifFilter === tab.id
                          ? "bg-[var(--mnx-primary)] text-[var(--mnx-on-primary)]"
                          : "text-[var(--mnx-text-secondary)] hover:text-[var(--mnx-text-primary)]"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredNotifications.length === 0 ? (
                <div className="p-6 text-center space-y-1">
                  <div className="text-[13.5px] font-medium text-[var(--mnx-text-primary)]">
                    No notifications match this filter
                  </div>
                  <p className="text-[12.5px] text-[var(--mnx-text-muted)]">
                    Switch to All or check back as inventory changes.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-[var(--mnx-border)] max-h-[360px] overflow-y-auto mnx-scroll">
                  {filteredNotifications.map((item) => {
                    const isRead = readNotificationIds.has(item.id);
                    const dotColor =
                      item.severity === "critical"
                        ? "bg-[var(--mnx-critical)]"
                        : item.severity === "warning"
                          ? "bg-[var(--mnx-warning)]"
                          : "bg-[var(--mnx-primary)]";
                    return (
                      <li
                        key={item.id}
                        className={`p-3.5 transition-colors duration-150 bg-[var(--mnx-surface)] ${
                          isRead ? "opacity-75" : ""
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2 mb-1">
                          <div className="flex items-center gap-2 min-w-0">
                            {!isRead && (
                              <span
                                className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`}
                                aria-label="Unread"
                              />
                            )}
                            <span className="text-[13px] font-semibold text-[var(--mnx-text-primary)] truncate">
                              {item.title}
                            </span>
                          </div>
                          <span className="text-[11.5px] text-[var(--mnx-text-muted)] tabular-nums shrink-0">
                            {item.timestampLabel}
                          </span>
                        </div>
                        <div className="text-[12px] font-medium text-[var(--mnx-text-secondary)] mb-0.5">
                          {item.facilityName}
                          {item.medicineName ? ` · ${item.medicineName}` : ""}
                        </div>
                        <p className="text-[12.5px] text-[var(--mnx-text-secondary)] mb-2">
                          {item.detail}
                        </p>
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onMarkNotificationRead(item.id);
                              onNotificationNavigate(item);
                              setNotifOpen(false);
                            }}
                            className="text-[12.5px] font-medium text-[var(--mnx-accent)] hover:underline"
                          >
                            {item.recommendedAction}
                          </button>
                          {!isRead && (
                            <button
                              type="button"
                              onClick={() => onMarkNotificationRead(item.id)}
                              className="text-[12px] text-[var(--mnx-text-muted)] hover:text-[var(--mnx-text-primary)]"
                            >
                              Mark as read
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* Profile Menu */}
        <div ref={profileContainerRef} className="relative">
          <button
            type="button"
            aria-label="Account and demo workspace menu"
            aria-expanded={profileOpen}
            onClick={() => {
              setProfileOpen((o) => !o);
              setNotifOpen(false);
            }}
            className="h-10 px-2.5 rounded-md bg-[var(--mnx-surface-secondary)] hover:bg-[var(--mnx-surface-hover)] border border-[var(--mnx-border)] inline-flex items-center gap-2 text-[var(--mnx-text-primary)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
          >
            <UserIcon className="w-4 h-4 text-[var(--mnx-text-secondary)]" />
            <span className="hidden xl:inline text-[13px] font-medium whitespace-nowrap">
              {accountLabel}
            </span>
          </button>

          {profileOpen && (
            <div
              role="region"
              aria-label="Account context and settings"
              className="absolute right-0 top-[46px] w-[290px] bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-lg z-50 p-4 space-y-3 shadow-sm"
            >
              <div className="pb-2.5 border-b border-[var(--mnx-border)]">
                <div className="text-[14px] font-semibold text-[var(--mnx-text-primary)]">
                  {accountLabel}
                </div>
                <div className="text-[12.5px] text-[var(--mnx-text-secondary)]">
                  {accountSubtitle}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 text-[13px]">
                <span className="text-[var(--mnx-text-secondary)]">
                  Appearance
                </span>
                <button
                  type="button"
                  onClick={onToggleTheme}
                  className="px-2.5 py-1 rounded-md border border-[var(--mnx-border)] bg-[var(--mnx-surface-secondary)] text-[12.5px] font-medium text-[var(--mnx-text-primary)]"
                >
                  {theme === "light" ? "Switch to Dark" : "Switch to Light"}
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  onOpenAccountModal();
                  setProfileOpen(false);
                }}
                className="w-full h-9 rounded-md border border-[var(--mnx-border)] bg-[var(--mnx-surface-secondary)] hover:bg-[var(--mnx-surface-hover)] text-[13px] font-medium text-[var(--mnx-text-primary)]"
              >
                {isConnectedMode
                  ? "Account, Roles & Workspace"
                  : "Sign In & Workspace Access"}
              </button>

              {isConnectedMode ? (
                <button
                  type="button"
                  disabled={refreshing}
                  onClick={() => {
                    onRefreshDatabase?.();
                    setProfileOpen(false);
                  }}
                  className="w-full h-9 rounded-md border border-[var(--mnx-border)] bg-[var(--mnx-surface)] hover:bg-[var(--mnx-surface-secondary)] text-[12.5px] font-medium text-[var(--mnx-text-secondary)] disabled:opacity-50"
                >
                  {refreshing ? "Refreshing..." : "Refresh Database State"}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onResetDemo();
                    setProfileOpen(false);
                  }}
                  className="w-full h-9 rounded-md border border-[var(--mnx-border)] bg-[var(--mnx-surface)] hover:bg-[var(--mnx-surface-secondary)] text-[12.5px] font-medium text-[var(--mnx-text-secondary)]"
                >
                  Restore Initial Demo Data
                </button>
              )}

              <p className="text-[11.5px] text-[var(--mnx-text-muted)] pt-1 border-t border-[var(--mnx-border)]">
                {isConnectedMode
                  ? "Connected to Supabase PostgreSQL (RLS enforced). All facility inventory remains demonstration supply-chain data."
                  : "Demonstration data only. Local browser state; not connected to real hospital systems."}
              </p>
            </div>
          )}
        </div>

        {/* Emergency SOS Button */}
        <button
          type="button"
          onClick={onTriggerEmergencySos}
          aria-label={sosActive ? "SOS Active" : "Emergency SOS"}
          className={`min-h-[42px] px-2.5 sm:px-3.5 rounded-md font-medium text-[13.5px] inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)] shrink-0 ${
            sosActive
              ? "bg-[var(--mnx-critical-soft)] border border-[var(--mnx-critical)] text-[var(--mnx-critical-text)] hover:opacity-90"
              : "bg-[var(--mnx-danger-bg)] hover:bg-[var(--mnx-danger-hover)] text-[#FFFFFF]"
          }`}
        >
          <WarningIcon className="w-4 h-4 shrink-0" />
          <span className="sm:hidden whitespace-nowrap">SOS</span>
          <span className="hidden sm:inline whitespace-nowrap">
            {sosActive ? "SOS Active" : "Emergency SOS"}
          </span>
        </button>
      </div>
    </header>
  );
}
