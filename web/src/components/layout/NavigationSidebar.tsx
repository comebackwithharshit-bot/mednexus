"use client";

import { useEffect } from "react";
import {
  ChevronIcon,
  CloseIcon,
  MednexusMark,
  NavModuleIcon,
  PhoneIcon,
} from "../icons/MedicalIcons";
import type { NavModuleId, ThemeAppearance } from "../types";

export interface NavItemConfig {
  readonly id: NavModuleId;
  readonly group: "OPERATIONS" | "INTELLIGENCE" | "COORDINATION";
  readonly label: string;
  readonly badge?: string;
}

interface NavigationSidebarProps {
  readonly activeModule: NavModuleId;
  readonly onSelectModule: (id: NavModuleId) => void;
  readonly collapsed: boolean;
  readonly onToggleCollapse: () => void;
  readonly mobileOpen: boolean;
  readonly onCloseMobile: () => void;
  readonly onOpenContacts: () => void;
  readonly onOpenAccount: () => void;
  readonly theme: ThemeAppearance;
  readonly onToggleTheme: () => void;
  readonly items: readonly NavItemConfig[];
  readonly accountLabel: string;
  readonly accountSubtitle: string;
  readonly workspaceDisclosure: string;
}

const GROUP_ORDER: readonly NavItemConfig["group"][] = [
  "OPERATIONS",
  "INTELLIGENCE",
  "COORDINATION",
];

export function NavigationSidebar({
  activeModule,
  onSelectModule,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  onOpenContacts,
  onOpenAccount,
  theme,
  onToggleTheme,
  items,
  accountLabel,
  accountSubtitle,
  workspaceDisclosure,
}: NavigationSidebarProps) {
  useEffect(() => {
    if (!mobileOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseMobile();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [mobileOpen, onCloseMobile]);

  const renderSidebarBody = (isMobileDrawer: boolean) => {
    const showLabel = isMobileDrawer || !collapsed;

    return (
      <div className="flex flex-col justify-between h-full">
        <div className="flex flex-col min-h-0">
          {/* Brand Lockup */}
          <div className="h-[64px] px-3.5 border-b border-[var(--mnx-border)] flex items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onSelectModule("overview");
                if (isMobileDrawer) onCloseMobile();
              }}
              aria-label="MEDNEXUS Healthcare Supply Intelligence"
              title="MEDNEXUS — Healthcare Supply Intelligence"
              className="flex items-center gap-2.5 min-w-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
            >
              <MednexusMark className="w-8 h-8 shrink-0" />
              {showLabel && (
                <div className="text-left min-w-0">
                  <div
                    translate="no"
                    className="text-[20px] font-bold tracking-[-0.025em] text-[var(--mnx-command-mint)] leading-none"
                  >
                    MEDNEXUS
                  </div>
                  <div className="text-[11px] font-medium text-[var(--mnx-text-muted)] leading-snug mt-0.5 whitespace-nowrap">
                    Supply intelligence
                  </div>
                </div>
              )}
            </button>

            {isMobileDrawer ? (
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={onCloseMobile}
                className="h-9 w-9 rounded-md hover:bg-[var(--mnx-surface-secondary)] text-[var(--mnx-text-secondary)] hover:text-[var(--mnx-text-primary)] inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label={
                  collapsed ? "Expand navigation sidebar" : "Collapse navigation sidebar"
                }
                aria-expanded={!collapsed}
                title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                className="h-7 w-7 rounded-md hover:bg-[var(--mnx-surface-secondary)] text-[var(--mnx-text-secondary)] hover:text-[var(--mnx-text-primary)] inline-flex items-center justify-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)] shrink-0"
              >
                <ChevronIcon
                  className={`w-3.5 h-3.5 transition-transform duration-150 ${
                    collapsed ? "" : "rotate-180"
                  }`}
                />
              </button>
            )}
          </div>

          {/* Grouped Modules */}
          <nav
            aria-label="MEDNEXUS workspaces"
            className="flex-1 overflow-y-auto mnx-scroll px-2 py-2.5 space-y-3.5"
          >
            {GROUP_ORDER.map((group) => {
              const groupItems = items.filter((i) => i.group === group);
              return (
                <div key={group}>
                  {showLabel ? (
                    <div className="px-2 mb-1 text-[10.5px] font-semibold tracking-wider text-[var(--mnx-text-muted)]">
                      {group}
                    </div>
                  ) : (
                    <div
                      className="mx-2 mb-1 border-t border-[var(--mnx-border)]"
                      aria-hidden="true"
                    />
                  )}

                  <div className="space-y-0.5">
                    {groupItems.map((item) => {
                      const active = activeModule === item.id;
                      const isEmergency = item.id === "emergency-centre";
                      return (
                        <button
                          key={item.id}
                          type="button"
                          aria-current={active ? "page" : undefined}
                          aria-label={item.label}
                          title={item.label}
                          onClick={() => {
                            onSelectModule(item.id);
                            if (isMobileDrawer) onCloseMobile();
                          }}
                          className={`w-full min-h-[38px] px-2.5 py-1.5 rounded-md flex items-center justify-between gap-2 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)] ${
                            active
                              ? isEmergency
                                ? "bg-[var(--mnx-critical-soft)] text-[var(--mnx-critical-text)] font-semibold border border-[var(--mnx-critical-border)]"
                                : "bg-[var(--mnx-primary-soft)] text-[var(--mnx-accent)] font-semibold border border-[var(--mnx-primary-border)]"
                              : "text-[var(--mnx-text-secondary)] hover:text-[var(--mnx-text-primary)] hover:bg-[var(--mnx-surface-secondary)] border border-transparent font-medium"
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <NavModuleIcon
                              module={item.id}
                              className={`w-[18px] h-[18px] shrink-0 ${
                                active
                                  ? isEmergency
                                    ? "text-[var(--mnx-critical)]"
                                    : "text-[var(--mnx-accent)]"
                                  : "text-current"
                              }`}
                            />
                            {showLabel && (
                              <span className="text-[14px] truncate">
                                {item.label}
                              </span>
                            )}
                          </span>

                          {showLabel && item.badge && (
                            <span
                              className={`px-1.5 py-0.5 rounded text-[11.5px] font-medium tabular-nums shrink-0 ${
                                isEmergency && Number(item.badge) > 0
                                  ? "bg-[var(--mnx-danger-bg)] text-[#FFFFFF]"
                                  : "bg-[var(--mnx-surface-secondary)] text-[var(--mnx-text-secondary)]"
                              }`}
                            >
                              {item.badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </nav>
        </div>

        {/* Bottom Facility Contacts & Account Context */}
        <div className="p-2.5 border-t border-[var(--mnx-border)] space-y-1.5 shrink-0 bg-[var(--mnx-surface)]">
          <button
            type="button"
            onClick={() => {
              onOpenContacts();
              if (isMobileDrawer) onCloseMobile();
            }}
            aria-label="Facility Contacts"
            title="Facility Contacts"
            className="w-full h-9 px-2.5 rounded-md text-[var(--mnx-text-secondary)] hover:text-[var(--mnx-text-primary)] hover:bg-[var(--mnx-surface-secondary)] flex items-center gap-2.5 text-[13.5px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
          >
            <PhoneIcon className="w-4 h-4 shrink-0" />
            {showLabel && <span className="truncate">Facility Contacts</span>}
          </button>

          {showLabel && (
            <div className="pt-2 border-t border-[var(--mnx-border)] px-2 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onOpenAccount();
                    if (isMobileDrawer) onCloseMobile();
                  }}
                  className="text-left min-w-0 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)] rounded"
                >
                  <div className="text-[13px] font-medium text-[var(--mnx-text-primary)] truncate">
                    {accountLabel}
                  </div>
                  <div className="text-[11.5px] text-[var(--mnx-text-muted)] truncate">
                    {accountSubtitle}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={onToggleTheme}
                  className="px-2 py-1 rounded border border-[var(--mnx-border)] bg-[var(--mnx-surface-secondary)] text-[11.5px] font-medium text-[var(--mnx-text-secondary)] hover:text-[var(--mnx-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)] shrink-0"
                >
                  {theme === "light" ? "Dark" : "Light"}
                </button>
              </div>
              <p className="text-[11px] text-[var(--mnx-text-muted)] leading-snug">
                {workspaceDisclosure}
              </p>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <aside
        aria-label="Primary navigation"
        className={`mnx-clinical-sidebar hidden md:flex flex-col shrink-0 sticky top-0 h-screen bg-[var(--mnx-surface)] border-r border-[var(--mnx-border)] transition-[width] duration-200 ease-out ${
          collapsed ? "w-[68px]" : "w-[252px]"
        }`}
      >
        {renderSidebarBody(false)}
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            className="fixed inset-0 bg-[#18232D]/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="mnx-clinical-sidebar relative w-[272px] max-w-[85vw] bg-[var(--mnx-surface)] border-r border-[var(--mnx-border)] h-full overflow-y-auto overscroll-contain z-10">
            {renderSidebarBody(true)}
          </aside>
        </div>
      )}
    </>
  );
}
