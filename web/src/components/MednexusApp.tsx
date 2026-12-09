"use client";

import { useEffect, useMemo, useState } from "react";
import {
  createInitialSimulationState,
  SIGNATURE_DELIVERY_DEADLINE_MINUTES,
} from "@/data/simulated-network";
import { buildDecisionContext } from "@/domain/decision-context";
import { analyzeMedicineExpiry } from "@/domain/expiry";
import {
  addMedicineWithInitialStock,
  receiveMedicineBatch,
  type AddMedicineInput,
  type ReceiveStockInput,
} from "@/domain/inventory-mutations";
import {
  deriveOperationalNotifications,
  type DerivedNotification,
} from "@/domain/notifications";
import { buildMedicinePassportRecord } from "@/domain/passport";
import { calculateProcurementRecommendation } from "@/domain/procurement";
import { evaluateRedistributionOptions } from "@/domain/redistribution";
import {
  assessStockoutRisk,
  calculateAverageDailyConsumption,
  summarizeFacilityInventory,
} from "@/domain/stockout";
import type {
  FacilityId,
  MedicineId,
  SimulationNetworkState,
} from "@/domain/types";
import {
  approveTransfer,
  cancelTransfer,
  confirmTransferReceipt,
  createTransferProposal,
  dispatchTransfer,
  reconcileTransfer,
  rejectTransfer,
  reserveTransferStock,
  type WorkflowResult,
} from "@/domain/workflow";
import { MednexusCopilot } from "./copilot/MednexusCopilot";
import { EmergencyCentreWorkspace } from "./emergency/EmergencyCentreWorkspace";
import { CloseIcon, WarningIcon } from "./icons/MedicalIcons";
import { GlobalCommandBar } from "./layout/GlobalCommandBar";
import {
  NavigationSidebar,
  type NavItemConfig,
} from "./layout/NavigationSidebar";
import {
  AddMedicineDrawer,
  ReceiveStockDrawer,
} from "./modals/InventoryOperationDrawers";
import {
  AccountAuthModal,
  ApprovalConfirmModal,
  EmergencySosModal,
  FacilityContactsModal,
  MedicinePassportDrawer,
} from "./modals/OperationalDrawers";
import { SecondaryWorkspace } from "./modules/SecondaryModules";
import { OverviewWorkspace } from "./overview/OverviewWorkspace";
import type {
  NavModuleId,
  OperatingMode,
  ThemeAppearance,
} from "./types";

function buildBootstrappedState(): SimulationNetworkState {
  const base = createInitialSimulationState();
  const initialProposal = createTransferProposal({
    state: base,
    transferId: "tr-sig-0300",
    medicineId: "med-x",
    fromFacilityId: "hosp-b-nerul",
    toFacilityId: "hosp-a-vashi",
    requestedUnits: 40,
    proposedBy: "MEDNEXUS Recommendation Engine",
    timestampIso: base.simulationClockIso,
  });
  return initialProposal.ok ? initialProposal.state : base;
}

const MODULE_TITLES: Record<NavModuleId, string> = {
  overview: "Network Overview",
  "hospital-network": "Hospital Network",
  "medicine-inventory": "Medicine Inventory",
  "predictive-intelligence": "Predictive Intelligence",
  procurement: "Procurement",
  "risk-calendar": "Risk Calendar",
  transfers: "Transfers",
  "emergency-centre": "Emergency Centre",
};

export function MednexusApp() {
  const [simState, setSimState] = useState<SimulationNetworkState>(() =>
    buildBootstrappedState()
  );
  const [activeModule, setActiveModule] = useState<NavModuleId>("overview");
  const [subTabHint, setSubTabHint] = useState<string | null>(null);
  const [activeFacilityId, setActiveFacilityId] =
    useState<FacilityId>("hosp-a-vashi");
  const [activeMedicineId, setActiveMedicineId] =
    useState<MedicineId>("med-x");
  const [selectedDonorId, setSelectedDonorId] = useState<FacilityId | null>(
    "hosp-b-nerul"
  );
  const [selectedMapFacilityId, setSelectedMapFacilityId] =
    useState<FacilityId | null>("hosp-b-nerul");
  const [operatingMode, setOperatingMode] =
    useState<OperatingMode>("Emergency");
  const [theme, setTheme] = useState<ThemeAppearance>("light");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [workflowError, setWorkflowError] = useState<string | null>(null);
  const [sosActive, setSosActive] = useState(false);
  const [sosModalOpen, setSosModalOpen] = useState(false);
  const [contactsModalOpen, setContactsModalOpen] = useState(false);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [addMedicineOpen, setAddMedicineOpen] = useState(false);
  const [receiveStockDefaultMed, setReceiveStockDefaultMed] =
    useState<MedicineId | null>(null);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [approvalTransferId, setApprovalTransferId] = useState<string | null>(
    null
  );
  const [passportTarget, setPassportTarget] = useState<{
    facilityId: FacilityId;
    medicineId: MedicineId;
  } | null>(null);
  const [readNotificationIds, setReadNotificationIds] = useState<
    ReadonlySet<string>
  >(() => new Set());
  const [dismissedToastIds, setDismissedToastIds] = useState<
    ReadonlySet<string>
  >(() => new Set());
  const [toastReady, setToastReady] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setToastReady(true), 1200);
    return () => window.clearTimeout(t);
  }, []);

  const activeFacility =
    simState.facilities.find((f) => f.id === activeFacilityId) ??
    simState.facilities[0];
  const activeMedicine =
    simState.medicines.find((m) => m.id === activeMedicineId) ??
    simState.medicines[0];

  const activePolicy = simState.policies.find(
    (p) =>
      p.facilityId === activeFacility.id && p.medicineId === activeMedicine.id
  );
  const activeHistory = simState.consumptionHistories.find(
    (h) =>
      h.facilityId === activeFacility.id && h.medicineId === activeMedicine.id
  );

  const stockoutAssessment = useMemo(
    () =>
      assessStockoutRisk({
        facilityId: activeFacility.id,
        medicineId: activeMedicine.id,
        batches: simState.batches,
        policy: activePolicy,
        consumptionHistory: activeHistory,
        incomingShipments: simState.incomingShipments,
        evaluatedAtIso: simState.simulationClockIso,
      }),
    [
      activeFacility.id,
      activeMedicine.id,
      activePolicy,
      activeHistory,
      simState.batches,
      simState.incomingShipments,
      simState.simulationClockIso,
    ]
  );

  const requiredUnitsForRedistribution =
    stockoutAssessment.immediateDeficitUnits > 0
      ? stockoutAssessment.immediateDeficitUnits
      : stockoutAssessment.projectedShortageUnits > 0
        ? stockoutAssessment.projectedShortageUnits
        : Math.max(10, activePolicy?.safetyStockUnits ?? 10);

  const redistribution = useMemo(
    () =>
      evaluateRedistributionOptions({
        recipientFacilityId: activeFacility.id,
        medicine: activeMedicine,
        requiredUnits: requiredUnitsForRedistribution,
        deliveryDeadlineMinutes: SIGNATURE_DELIVERY_DEADLINE_MINUTES,
        facilities: simState.facilities,
        batches: simState.batches,
        policies: simState.policies,
        transportEstimates: simState.transportEstimates,
        evaluatedAtIso: simState.simulationClockIso,
      }),
    [
      activeFacility.id,
      activeMedicine,
      requiredUnitsForRedistribution,
      simState.facilities,
      simState.batches,
      simState.policies,
      simState.transportEstimates,
      simState.simulationClockIso,
    ]
  );

  const decisionContext = useMemo(
    () =>
      buildDecisionContext({
        state: simState,
        recipientFacilityId: activeFacility.id,
        medicineId: activeMedicine.id,
        deliveryDeadlineMinutes: SIGNATURE_DELIVERY_DEADLINE_MINUTES,
      }),
    [simState, activeFacility.id, activeMedicine.id]
  );

  const facilityUsableMap = useMemo(() => {
    const map: Record<FacilityId, number> = {};
    for (const fac of simState.facilities) {
      map[fac.id] = summarizeFacilityInventory({
        facilityId: fac.id,
        medicineId: activeMedicine.id,
        batches: simState.batches,
        evaluatedAtIso: simState.simulationClockIso,
      }).usableUnreservedUnits;
    }
    return map;
  }, [
    simState.facilities,
    simState.batches,
    simState.simulationClockIso,
    activeMedicine.id,
  ]);

  const activeTransfer = useMemo(() => {
    const matches = simState.transfers.filter(
      (t) =>
        t.toFacilityId === activeFacility.id &&
        t.medicineId === activeMedicine.id &&
        t.status !== "REJECTED" &&
        t.status !== "CANCELLED"
    );
    if (matches.length === 0) return null;
    const byDonor = matches.find((t) => t.fromFacilityId === selectedDonorId);
    return byDonor ?? matches[matches.length - 1];
  }, [simState.transfers, activeFacility.id, activeMedicine.id, selectedDonorId]);

  const criticalStockoutCount = useMemo(() => {
    let count = 0;
    for (const fac of simState.facilities) {
      for (const pol of simState.policies) {
        if (pol.facilityId !== fac.id) continue;
        const hist = simState.consumptionHistories.find(
          (h) => h.facilityId === fac.id && h.medicineId === pol.medicineId
        );
        const res = assessStockoutRisk({
          facilityId: fac.id,
          medicineId: pol.medicineId,
          batches: simState.batches,
          policy: pol,
          consumptionHistory: hist,
          incomingShipments: simState.incomingShipments,
          evaluatedAtIso: simState.simulationClockIso,
        });
        if (res.severity === "critical") count += 1;
      }
    }
    return count;
  }, [simState]);

  const expiryAlerts = useMemo(() => {
    const items = [];
    for (const fac of simState.facilities) {
      for (const med of simState.medicines) {
        const hasBatch = simState.batches.some(
          (b) => b.facilityId === fac.id && b.medicineId === med.id
        );
        if (!hasBatch) continue;
        const hist = simState.consumptionHistories.find(
          (h) => h.facilityId === fac.id && h.medicineId === med.id
        );
        const avg =
          calculateAverageDailyConsumption(hist).averageDailyConsumption;
        const report = analyzeMedicineExpiry({
          facilityId: fac.id,
          medicine: med,
          batches: simState.batches,
          averageDailyConsumption: avg,
          evaluatedAtIso: simState.simulationClockIso,
        });
        if (
          report.preventiveRedistributionRecommended ||
          report.expiredExcludedUnits > 0
        ) {
          items.push({
            facilityId: fac.id,
            facilityName: fac.name,
            medicineId: med.id,
            medicineName: med.name,
            report,
          });
        }
      }
    }
    return items;
  }, [simState]);

  const procurementAlerts = useMemo(() => {
    return simState.policies
      .map((pol) => {
        const fac = simState.facilities.find((f) => f.id === pol.facilityId)!;
        const med = simState.medicines.find((m) => m.id === pol.medicineId)!;
        const hist = simState.consumptionHistories.find(
          (h) => h.facilityId === pol.facilityId && h.medicineId === pol.medicineId
        );
        const rec = calculateProcurementRecommendation({
          facilityId: pol.facilityId,
          medicineId: pol.medicineId,
          batches: simState.batches,
          policy: pol,
          consumptionHistory: hist,
          incomingShipments: simState.incomingShipments,
          transfers: simState.transfers,
          evaluatedAtIso: simState.simulationClockIso,
        });
        return {
          facilityName: fac.name,
          medicineName: med.name,
          unit: med.unit,
          recommendation: rec,
        };
      })
      .filter((x) => x.recommendation.actionRequired);
  }, [simState]);

  const pendingTransferCount = useMemo(
    () =>
      simState.transfers.filter(
        (t) =>
          t.status === "PROPOSED" ||
          t.status === "APPROVED" ||
          t.status === "RESERVED" ||
          t.status === "DISPATCHED" ||
          t.status === "RECEIVED"
      ).length,
    [simState.transfers]
  );

  const notifications: readonly DerivedNotification[] = useMemo(
    () =>
      deriveOperationalNotifications({
        state: simState,
        sosActive,
        activeFacilityId: activeFacility.id,
        activeMedicineId: activeMedicine.id,
      }),
    [simState, sosActive, activeFacility.id, activeMedicine.id]
  );

  const criticalToastItem = useMemo(() => {
    if (!toastReady || activeModule === "emergency-centre") return null;
    return (
      notifications.find(
        (n) =>
          n.severity === "critical" &&
          !dismissedToastIds.has(n.id) &&
          !readNotificationIds.has(n.id)
      ) ?? null
    );
  }, [
    toastReady,
    activeModule,
    notifications,
    dismissedToastIds,
    readNotificationIds,
  ]);

  const navItems: readonly NavItemConfig[] = useMemo(
    () => [
      { id: "overview", group: "OPERATIONS", label: "Overview" },
      {
        id: "hospital-network",
        group: "OPERATIONS",
        label: "Hospital Network",
        badge: String(simState.facilities.length),
      },
      {
        id: "medicine-inventory",
        group: "OPERATIONS",
        label: "Medicine Inventory",
        badge: String(simState.medicines.length),
      },
      {
        id: "predictive-intelligence",
        group: "INTELLIGENCE",
        label: "Predictive Intelligence",
      },
      {
        id: "procurement",
        group: "INTELLIGENCE",
        label: "Procurement",
        badge: String(procurementAlerts.length),
      },
      {
        id: "risk-calendar",
        group: "INTELLIGENCE",
        label: "Risk Calendar",
      },
      {
        id: "transfers",
        group: "COORDINATION",
        label: "Transfers",
        badge: String(pendingTransferCount),
      },
      {
        id: "emergency-centre",
        group: "COORDINATION",
        label: "Emergency Centre",
        badge:
          criticalStockoutCount > 0 ? String(criticalStockoutCount) : undefined,
      },
    ],
    [
      simState.facilities.length,
      simState.medicines.length,
      procurementAlerts.length,
      pendingTransferCount,
      criticalStockoutCount,
    ]
  );

  const applyWorkflowResult = (res: WorkflowResult): boolean => {
    if (!res.ok) {
      setWorkflowError(res.error);
      return false;
    }
    setWorkflowError(null);
    setSimState(res.state);
    return true;
  };

  const handleCreateOrUpdateProposal = (
    donorId: FacilityId,
    units: number,
    overrideToFacilityId?: FacilityId,
    overrideMedId?: MedicineId
  ) => {
    const toFacility = overrideToFacilityId ?? activeFacility.id;
    const medId = overrideMedId ?? activeMedicine.id;
    let workingState = simState;

    const existingProposed = workingState.transfers.find(
      (t) =>
        t.toFacilityId === toFacility &&
        t.medicineId === medId &&
        t.status === "PROPOSED"
    );
    if (existingProposed) {
      const cancelPrev = cancelTransfer({
        state: workingState,
        transferId: existingProposed.id,
        cancelledBy: "Dr. R. Kulkarni",
        reason: "Replaced by updated transfer proposal.",
      });
      if (!cancelPrev.ok) {
        setWorkflowError(cancelPrev.error);
        return;
      }
      workingState = cancelPrev.state;
    }

    const res = createTransferProposal({
      state: workingState,
      transferId: `tr-${workingState.transfers.length + 1}`,
      medicineId: medId,
      fromFacilityId: donorId,
      toFacilityId: toFacility,
      requestedUnits: units,
      proposedBy: "Dr. R. Kulkarni",
    });
    if (applyWorkflowResult(res)) {
      setSelectedDonorId(donorId);
    }
  };

  const handleAddMedicineSubmit = (
    payload: Omit<AddMedicineInput, "state" | "actor">
  ): string | null => {
    const res = addMedicineWithInitialStock({
      ...payload,
      state: simState,
      actor: "Dr. R. Kulkarni",
    });
    if (!res.ok) return res.error;
    setSimState(res.state);
    setActiveMedicineId(res.medicine.id);
    setActiveFacilityId(payload.facilityId);
    return null;
  };

  const handleReceiveStockSubmit = (
    payload: Omit<ReceiveStockInput, "state" | "actor">
  ): string | null => {
    const res = receiveMedicineBatch({
      ...payload,
      state: simState,
      actor: "Dr. R. Kulkarni",
    });
    if (!res.ok) return res.error;
    setSimState(res.state);
    return null;
  };

  const handleConfirmApproval = (transferId: string, approverName: string) => {
    const res = approveTransfer({
      state: simState,
      transferId,
      approvedBy: approverName,
    });
    if (applyWorkflowResult(res)) {
      setApprovalTransferId(null);
    }
  };

  const handleReserve = (transferId: string) => {
    applyWorkflowResult(
      reserveTransferStock({
        state: simState,
        transferId,
        actor: "Pharmacy Reserve Desk",
      })
    );
  };

  const handleDispatch = (transferId: string) => {
    applyWorkflowResult(
      dispatchTransfer({
        state: simState,
        transferId,
        actor: "Regional Dispatch",
      })
    );
  };

  const handleConfirmReceipt = (transferId: string) => {
    applyWorkflowResult(
      confirmTransferReceipt({
        state: simState,
        transferId,
        receivedBy: `${activeFacility.code} Receiving Desk`,
      })
    );
  };

  const handleReconcile = (transferId: string) => {
    applyWorkflowResult(
      reconcileTransfer({
        state: simState,
        transferId,
        reconciledBy: "Dr. R. Kulkarni",
      })
    );
  };

  const handleReject = (transferId: string, reason: string) => {
    applyWorkflowResult(
      rejectTransfer({
        state: simState,
        transferId,
        rejectedBy: "Dr. R. Kulkarni",
        reason,
      })
    );
  };

  const handleCancel = (transferId: string, reason: string) => {
    applyWorkflowResult(
      cancelTransfer({
        state: simState,
        transferId,
        cancelledBy: "Dr. R. Kulkarni",
        reason,
      })
    );
  };

  const handleResetDemo = () => {
    setSimState(buildBootstrappedState());
    setActiveFacilityId("hosp-a-vashi");
    setActiveMedicineId("med-x");
    setSelectedDonorId("hosp-b-nerul");
    setSelectedMapFacilityId("hosp-b-nerul");
    setOperatingMode("Emergency");
    setSosActive(false);
    setWorkflowError(null);
    setReadNotificationIds(new Set());
    setDismissedToastIds(new Set());
  };

  const approvalTransfer = approvalTransferId
    ? simState.transfers.find((t) => t.id === approvalTransferId) ?? null
    : null;
  const approvalDonor = approvalTransfer
    ? simState.facilities.find((f) => f.id === approvalTransfer.fromFacilityId)
    : null;
  const approvalRecipient = approvalTransfer
    ? simState.facilities.find((f) => f.id === approvalTransfer.toFacilityId)
    : null;
  const approvalMedicine = approvalTransfer
    ? simState.medicines.find((m) => m.id === approvalTransfer.medicineId) ??
      activeMedicine
    : activeMedicine;

  // Sync theme to document root so color-scheme and scrollbars adapt
  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.setAttribute("data-theme", theme);
    }
  }, [theme]);

  const passportRecord = useMemo(
    () =>
      passportTarget
        ? buildMedicinePassportRecord({
            state: simState,
            medicineId: passportTarget.medicineId,
            facilityId: passportTarget.facilityId,
          })
        : null,
    [passportTarget, simState]
  );

  return (
    <div
      data-theme={theme}
      className="min-h-screen flex bg-[var(--mnx-canvas)] text-[var(--mnx-text-primary)]"
    >
      <a
        href="#main-workspace"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-3 focus:py-2 focus:rounded-md focus:bg-[var(--mnx-primary)] focus:text-[var(--mnx-on-primary)]"
      >
        Skip to main content
      </a>

      <NavigationSidebar
        activeModule={activeModule}
        onSelectModule={(mod) => {
          setSubTabHint(null);
          setActiveModule(mod);
        }}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        onOpenContacts={() => setContactsModalOpen(true)}
        onOpenAccount={() => setAccountModalOpen(true)}
        theme={theme}
        onToggleTheme={() =>
          setTheme((t) => (t === "light" ? "dark" : "light"))
        }
        items={navItems}
      />

      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        <GlobalCommandBar
          pageTitle={MODULE_TITLES[activeModule]}
          facilities={simState.facilities}
          medicines={simState.medicines}
          activeFacilityId={activeFacility.id}
          onFacilityChange={(facId) => {
            setActiveFacilityId(facId);
            setSelectedDonorId(
              facId === "hosp-b-nerul" ? "hosp-d-belapur" : "hosp-b-nerul"
            );
            setSelectedMapFacilityId(
              facId === "hosp-b-nerul" ? "hosp-d-belapur" : "hosp-b-nerul"
            );
            setWorkflowError(null);
          }}
          onSelectMedicine={(medId) => {
            setActiveMedicineId(medId);
            setWorkflowError(null);
          }}
          notifications={notifications}
          readNotificationIds={readNotificationIds}
          onMarkNotificationRead={(id) =>
            setReadNotificationIds((prev) => new Set([...prev, id]))
          }
          onMarkAllNotificationsRead={() =>
            setReadNotificationIds(new Set(notifications.map((n) => n.id)))
          }
          onNotificationNavigate={(item) => {
            if (item.facilityId) setActiveFacilityId(item.facilityId);
            if (item.medicineId) setActiveMedicineId(item.medicineId);
            setSubTabHint(item.targetSubTab ?? null);
            setActiveModule(item.targetWorkspace);
          }}
          sosActive={sosActive}
          onTriggerEmergencySos={() => {
            setActiveModule("emergency-centre");
            if (!sosActive) {
              setSosModalOpen(true);
            }
          }}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          onNavigateModule={(mod) => {
            setSubTabHint(null);
            setActiveModule(mod);
          }}
          theme={theme}
          onToggleTheme={() =>
            setTheme((t) => (t === "light" ? "dark" : "light"))
          }
          onOpenAccountModal={() => setAccountModalOpen(true)}
          onResetDemo={handleResetDemo}
        />

        {/* Non-blocking Emergency Toast */}
        {criticalToastItem && (
          <div
            role="status"
            aria-live="polite"
            className="mnx-toast-in mx-4 sm:mx-6 mt-2.5 px-3.5 py-2 rounded-md bg-[var(--mnx-surface)] border border-[var(--mnx-border)] border-l-[3px] border-l-[var(--mnx-critical)] flex items-center justify-between gap-3 shadow-sm"
          >
            <div className="flex items-center gap-2 min-w-0">
              <WarningIcon className="w-4 h-4 text-[var(--mnx-critical)] shrink-0" />
              <span className="text-[12.5px] text-[var(--mnx-text-primary)] truncate">
                <strong className="font-semibold">{criticalToastItem.facilityName}:</strong>{" "}
                {criticalToastItem.title} — {criticalToastItem.detail}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setReadNotificationIds(
                    (prev) => new Set([...prev, criticalToastItem.id])
                  );
                  if (criticalToastItem.facilityId) {
                    setActiveFacilityId(criticalToastItem.facilityId);
                  }
                  if (criticalToastItem.medicineId) {
                    setActiveMedicineId(criticalToastItem.medicineId);
                  }
                  setActiveModule("emergency-centre");
                }}
                className="px-2.5 py-1 rounded-md bg-[var(--mnx-danger-bg)] hover:bg-[var(--mnx-danger-hover)] text-[#FFFFFF] text-[12px] font-medium whitespace-nowrap transition-colors duration-150"
              >
                Review Transfer
              </button>
              <button
                type="button"
                aria-label="Dismiss shortage alert"
                onClick={() =>
                  setDismissedToastIds(
                    (prev) => new Set([...prev, criticalToastItem.id])
                  )
                }
                className="p-1 rounded text-[var(--mnx-critical-text)] hover:bg-[var(--mnx-surface)]"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <main id="main-workspace" className="flex-1 flex flex-col min-w-0 pb-24">
          {activeModule === "overview" ? (
            <OverviewWorkspace
              facilities={simState.facilities}
              medicines={simState.medicines}
              activeFacility={activeFacility}
              activeMedicine={activeMedicine}
              onSelectMedicine={setActiveMedicineId}
              stockout={stockoutAssessment}
              redistribution={redistribution}
              decisionContext={decisionContext}
              selectedMapFacilityId={selectedMapFacilityId}
              onSelectMapFacility={(facId) => {
                setSelectedMapFacilityId(facId);
                if (facId !== activeFacility.id) {
                  setSelectedDonorId(facId);
                }
              }}
              activeTransfer={activeTransfer}
              facilityUsableMap={facilityUsableMap}
              criticalStockoutCount={criticalStockoutCount}
              expiryRiskCount={expiryAlerts.length}
              pendingTransferCount={pendingTransferCount}
              expiryAlerts={expiryAlerts}
              procurementAlerts={procurementAlerts}
              auditEvents={simState.auditEvents}
              theme={theme}
              onOpenEmergencyCentre={(donorId) => {
                if (donorId) setSelectedDonorId(donorId);
                setActiveModule("emergency-centre");
              }}
              onOpenPassport={(facilityId, medicineId) =>
                setPassportTarget({ facilityId, medicineId })
              }
              onNavigateModule={(mod, subTab) => {
                setSubTabHint(subTab ?? null);
                setActiveModule(mod);
              }}
              onViewFacility={(facId) => {
                setSelectedMapFacilityId(facId);
                setSubTabHint("facilities");
                setActiveModule("hospital-network");
              }}
            />
          ) : activeModule === "emergency-centre" ? (
            <EmergencyCentreWorkspace
              state={simState}
              activeFacilityId={activeFacility.id}
              activeMedicineId={activeMedicine.id}
              onChangeFacility={(facId) => {
                setActiveFacilityId(facId);
                setSelectedDonorId(
                  facId === "hosp-b-nerul" ? "hosp-d-belapur" : "hosp-b-nerul"
                );
                setWorkflowError(null);
              }}
              onChangeMedicine={(medId) => {
                setActiveMedicineId(medId);
                setWorkflowError(null);
              }}
              selectedDonorId={selectedDonorId}
              onSelectDonor={setSelectedDonorId}
              activeTransfer={activeTransfer}
              sosActive={sosActive}
              onOpenSosModal={() => setSosModalOpen(true)}
              workflowError={workflowError}
              onClearWorkflowError={() => setWorkflowError(null)}
              onCreateProposal={(donorId, units) =>
                handleCreateOrUpdateProposal(donorId, units)
              }
              onOpenApprovalConfirm={(transferId) =>
                setApprovalTransferId(transferId)
              }
              onReserveTransfer={handleReserve}
              onDispatchTransfer={handleDispatch}
              onConfirmReceipt={handleConfirmReceipt}
              onReconcileTransfer={handleReconcile}
              onRejectTransfer={handleReject}
              onCancelTransfer={handleCancel}
              onOpenPassport={(facilityId, medicineId) =>
                setPassportTarget({ facilityId, medicineId })
              }
              onOpenContacts={() => setContactsModalOpen(true)}
            />
          ) : (
            <SecondaryWorkspace
              module={activeModule}
              initialSubTab={subTabHint}
              state={simState}
              activeFacilityId={activeFacility.id}
              activeMedicine={activeMedicine}
              onSelectMedicine={setActiveMedicineId}
              stockout={stockoutAssessment}
              redistribution={redistribution}
              selectedMapFacilityId={selectedMapFacilityId}
              onSelectMapFacility={(facId) => {
                setSelectedMapFacilityId(facId);
                if (facId !== activeFacility.id) {
                  setSelectedDonorId(facId);
                }
              }}
              activeTransfer={activeTransfer}
              facilityUsableMap={facilityUsableMap}
              operatingMode={operatingMode}
              onChangeOperatingMode={setOperatingMode}
              theme={theme}
              onOpenEmergencyCentre={(facId, medId, donorId) => {
                setActiveFacilityId(facId);
                setActiveMedicineId(medId);
                if (donorId) setSelectedDonorId(donorId);
                setActiveModule("emergency-centre");
              }}
              onOpenPassport={(facilityId, medicineId) =>
                setPassportTarget({ facilityId, medicineId })
              }
              onOpenAddMedicine={() => setAddMedicineOpen(true)}
              onOpenReceiveStock={(medId) =>
                setReceiveStockDefaultMed(medId ?? activeMedicine.id)
              }
              onCreatePreventiveProposal={(fromId, toId, medId, units) => {
                handleCreateOrUpdateProposal(fromId, units, toId, medId);
                setActiveFacilityId(toId);
                setActiveMedicineId(medId);
                setSelectedDonorId(fromId);
                setActiveModule("emergency-centre");
              }}
              onOpenApprovalConfirm={(id) => setApprovalTransferId(id)}
              onReserveTransfer={handleReserve}
              onDispatchTransfer={handleDispatch}
              onConfirmReceipt={handleConfirmReceipt}
              onReconcileTransfer={handleReconcile}
              onCancelTransfer={handleCancel}
              onNavigateWorkspace={(workspace, facId, medId) => {
                if (facId) setActiveFacilityId(facId);
                if (medId) setActiveMedicineId(medId);
                setSubTabHint(null);
                setActiveModule(workspace);
              }}
            />
          )}
        </main>

        {/* Clean Demo Disclosure Footer */}
        <footer className="px-4 sm:px-6 py-3 border-t border-[var(--mnx-border)] bg-[var(--mnx-surface)] text-[12px] text-[var(--mnx-text-muted)] flex flex-wrap items-center justify-between gap-2">
          <span>
            MEDNEXUS Demo Workspace · Demonstration hospital inventory &amp; arrival estimates only (not live clinical or GPS telemetry).
          </span>
          <span className="tabular-nums">
            Scenario clock: 2026-12-08 · 03:00 AM
          </span>
        </footer>
      </div>

      {/* Floating MEDNEXUS Copilot */}
      <MednexusCopilot
        state={simState}
        activeFacility={activeFacility}
        activeMedicine={activeMedicine}
        criticalDeficitUnits={stockoutAssessment.immediateDeficitUnits}
        recommendedDonorName={
          decisionContext.recommendedDonor?.facilityName ?? null
        }
        open={copilotOpen}
        onOpenChange={setCopilotOpen}
      />

      <ApprovalConfirmModal
        open={approvalTransfer !== null}
        transfer={approvalTransfer}
        donorName={approvalDonor?.name ?? approvalTransfer?.fromFacilityId ?? ""}
        recipientName={
          approvalRecipient?.name ?? approvalTransfer?.toFacilityId ?? ""
        }
        medicine={approvalMedicine}
        onClose={() => setApprovalTransferId(null)}
        onConfirmApproval={handleConfirmApproval}
      />

      <EmergencySosModal
        open={sosModalOpen}
        sosActive={sosActive}
        facilityName={activeFacility.name}
        medicineName={activeMedicine.name}
        deficitUnits={stockoutAssessment.immediateDeficitUnits}
        unit={activeMedicine.unit}
        onClose={() => setSosModalOpen(false)}
        onConfirmToggleSos={() => setSosActive((v) => !v)}
      />

      <MedicinePassportDrawer
        open={passportTarget !== null}
        record={passportRecord}
        onClose={() => setPassportTarget(null)}
        onViewBatchRecords={() => {
          setSubTabHint("batch-records");
          setActiveModule("medicine-inventory");
        }}
      />

      <AddMedicineDrawer
        open={addMedicineOpen}
        facilities={simState.facilities}
        defaultFacilityId={activeFacility.id}
        onClose={() => setAddMedicineOpen(false)}
        onSubmit={handleAddMedicineSubmit}
      />

      <ReceiveStockDrawer
        open={receiveStockDefaultMed !== null}
        facilities={simState.facilities}
        medicines={simState.medicines}
        defaultFacilityId={activeFacility.id}
        defaultMedicineId={receiveStockDefaultMed ?? activeMedicine.id}
        onClose={() => setReceiveStockDefaultMed(null)}
        onSubmit={handleReceiveStockSubmit}
      />

      <FacilityContactsModal
        open={contactsModalOpen}
        facilities={simState.facilities}
        onClose={() => setContactsModalOpen(false)}
      />

      <AccountAuthModal
        open={accountModalOpen}
        facilities={simState.facilities}
        activeFacilityId={activeFacility.id}
        onSelectFacility={setActiveFacilityId}
        onClose={() => setAccountModalOpen(false)}
      />
    </div>
  );
}
