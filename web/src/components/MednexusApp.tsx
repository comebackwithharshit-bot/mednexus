"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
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
import {
  formatRoleLabel,
  getPrimaryFacilityForSession,
  GUEST_SESSION_CONTEXT,
  hasActiveMembership,
  loadSessionContextForUser,
  type MednexusSessionContext,
} from "@/lib/supabase/auth";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import {
  SupabaseMednexusRepository,
  type ConnectedWorkspaceSnapshot,
} from "@/lib/supabase/repository";
import type { ServerBootstrapPayload } from "@/lib/supabase/session-server";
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

export interface MednexusAppProps {
  readonly initialBootstrap?: ServerBootstrapPayload;
}

export function MednexusApp({ initialBootstrap }: MednexusAppProps) {
  const router = useRouter();
  const supabaseConfigured = initialBootstrap?.supabaseConfigured ?? true;

  const [session, setSession] = useState<MednexusSessionContext>(
    () => initialBootstrap?.session ?? GUEST_SESSION_CONTEXT
  );
  const [workspaceMode, setWorkspaceMode] = useState<"guest" | "connected">(
    () => (initialBootstrap?.session.authenticated ? "connected" : "guest")
  );
  const [guestState, setGuestState] = useState<SimulationNetworkState>(() =>
    buildBootstrappedState()
  );
  const [connectedSnapshot, setConnectedSnapshot] =
    useState<ConnectedWorkspaceSnapshot | null>(
      () => initialBootstrap?.connectedSnapshot ?? null
    );
  const [connectedLoading, setConnectedLoading] = useState(false);
  const [connectedError, setConnectedError] = useState<string | null>(
    () => initialBootstrap?.loadError ?? null
  );
  const [transferBusy, setTransferBusy] = useState(false);

  const simState =
    workspaceMode === "connected" && connectedSnapshot
      ? connectedSnapshot.networkState
      : guestState;

  const [activeModule, setActiveModule] = useState<NavModuleId>("overview");
  const [subTabHint, setSubTabHint] = useState<string | null>(null);
  const [activeFacilityId, setActiveFacilityId] = useState<FacilityId>(() =>
    getPrimaryFacilityForSession(
      initialBootstrap?.session ?? GUEST_SESSION_CONTEXT,
      (initialBootstrap?.connectedSnapshot?.networkState ?? buildBootstrappedState())
        .facilities
    )
  );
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
  const [guestReadNotificationIds, setGuestReadNotificationIds] = useState<
    ReadonlySet<string>
  >(() => new Set());
  const [connectedReadNotificationIds, setConnectedReadNotificationIds] =
    useState<ReadonlySet<string>>(
      () => new Set(initialBootstrap?.connectedSnapshot?.readNotificationIds ?? [])
    );
  const [dismissedToastIds, setDismissedToastIds] = useState<
    ReadonlySet<string>
  >(() => new Set());
  const [toastReady, setToastReady] = useState(false);

  const isConnectedMode = workspaceMode === "connected";
  const readNotificationIds = isConnectedMode
    ? connectedReadNotificationIds
    : guestReadNotificationIds;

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

  const notifications: readonly DerivedNotification[] = useMemo(() => {
    const derived = deriveOperationalNotifications({
      state: simState,
      sosActive,
      activeFacilityId: activeFacility.id,
      activeMedicineId: activeMedicine.id,
    });

    if (!isConnectedMode || !connectedSnapshot) {
      return derived;
    }

    const persisted = connectedSnapshot.persistedNotifications;
    const coveredKeys = new Set(
      persisted.map(
        (n) => `${n.category}:${n.facilityId ?? "net"}:${n.medicineId ?? "any"}`
      )
    );
    const remainingDerived = derived.filter(
      (n) =>
        !coveredKeys.has(
          `${n.category}:${n.facilityId ?? "net"}:${n.medicineId ?? "any"}`
        )
    );
    return [...persisted, ...remainingDerived];
  }, [
    simState,
    sosActive,
    activeFacility.id,
    activeMedicine.id,
    isConnectedMode,
    connectedSnapshot,
  ]);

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

  const refreshConnectedWorkspace = async (
    targetSession: MednexusSessionContext = session
  ): Promise<ConnectedWorkspaceSnapshot | null> => {
    const supabase = createBrowserSupabaseClient();
    if (!supabase) {
      setConnectedError("Supabase environment configuration is unavailable.");
      return null;
    }

    if (
      !targetSession.authenticated ||
      !hasActiveMembership(targetSession)
    ) {
      setConnectedSnapshot(null);
      setConnectedError(
        "Your authenticated account has no active facility memberships assigned yet. Operational records remain restricted."
      );
      return null;
    }

    setConnectedLoading(true);
    setConnectedError(null);
    try {
      const repo = new SupabaseMednexusRepository(supabase);
      const res = await repo.loadWorkspaceSnapshot();
      if (!res.ok) {
        setConnectedError(res.message);
        return null;
      }
      setConnectedSnapshot(res.data);
      setConnectedReadNotificationIds(new Set(res.data.readNotificationIds));
      return res.data;
    } catch (err) {
      setConnectedError(
        err instanceof Error
          ? err.message
          : "Failed to load database state from Supabase."
      );
      return null;
    } finally {
      setConnectedLoading(false);
    }
  };

  const handleAuthenticatedSuccess = async () => {
    const supabase = createBrowserSupabaseClient();
    if (!supabase) return;
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const verifiedSession = await loadSessionContextForUser(supabase, user);
    setSession(verifiedSession);
    setWorkspaceMode("connected");
    setWorkflowError(null);
    const snap = await refreshConnectedWorkspace(verifiedSession);
    if (snap) {
      setActiveFacilityId(
        getPrimaryFacilityForSession(
          verifiedSession,
          snap.networkState.facilities
        )
      );
    }
    router.refresh();
  };

  const handleSignOut = async () => {
    const supabase = createBrowserSupabaseClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    setSession(GUEST_SESSION_CONTEXT);
    setConnectedSnapshot(null);
    setConnectedError(null);
    setConnectedReadNotificationIds(new Set());
    setWorkspaceMode("guest");
    setWorkflowError(null);
    router.refresh();
  };

  const handleSwitchWorkspaceMode = async (mode: "guest" | "connected") => {
    setWorkflowError(null);
    setWorkspaceMode(mode);
    if (mode === "connected" && session.authenticated && !connectedSnapshot) {
      await refreshConnectedWorkspace(session);
    }
  };

  const handleMarkNotificationRead = async (id: string) => {
    if (!isConnectedMode || !connectedSnapshot) {
      setGuestReadNotificationIds((prev) => new Set([...prev, id]));
      return;
    }

    const isPersisted = connectedSnapshot.persistedNotifications.some(
      (n) => n.id === id
    );
    if (!isPersisted) {
      setConnectedReadNotificationIds((prev) => new Set([...prev, id]));
      return;
    }

    const supabase = createBrowserSupabaseClient();
    if (!supabase) return;
    const repo = new SupabaseMednexusRepository(supabase);
    const res = await repo.markNotificationRead(id);
    if (!res.ok) {
      setWorkflowError(res.message);
      return;
    }
    setConnectedReadNotificationIds((prev) => new Set([...prev, id]));
  };

  const handleMarkAllNotificationsRead = async () => {
    if (!isConnectedMode || !connectedSnapshot) {
      setGuestReadNotificationIds(new Set(notifications.map((n) => n.id)));
      return;
    }

    const persistedIds = connectedSnapshot.persistedNotifications.map(
      (n) => n.id
    );
    const nonPersistedIds = notifications
      .filter((n) => !persistedIds.includes(n.id))
      .map((n) => n.id);

    const supabase = createBrowserSupabaseClient();
    if (!supabase) return;
    const repo = new SupabaseMednexusRepository(supabase);

    const markedPersisted: string[] = [];
    for (const id of persistedIds) {
      if (!connectedReadNotificationIds.has(id)) {
        const res = await repo.markNotificationRead(id);
        if (res.ok) {
          markedPersisted.push(id);
        }
      } else {
        markedPersisted.push(id);
      }
    }
    setConnectedReadNotificationIds(
      new Set([...markedPersisted, ...nonPersistedIds])
    );
  };

  const applyWorkflowResult = (res: WorkflowResult): boolean => {
    if (!res.ok) {
      setWorkflowError(res.error);
      return false;
    }
    setWorkflowError(null);
    setGuestState(res.state);
    return true;
  };

  const requireConnectedRepo = (): SupabaseMednexusRepository | null => {
    if (!session.authenticated || !hasActiveMembership(session)) {
      setWorkflowError(
        "An authenticated session with an active facility membership is required to mutate database records."
      );
      return null;
    }
    const supabase = createBrowserSupabaseClient();
    if (!supabase) {
      setWorkflowError("Supabase client is unavailable.");
      return null;
    }
    return new SupabaseMednexusRepository(supabase);
  };

  const handleOpenPersistentEmergencyRequest = async (
    facilityId: FacilityId,
    medicineId: MedicineId,
    requestedUnits: number,
    deadlineMinutes: number
  ) => {
    const repo = requireConnectedRepo();
    if (!repo) return;
    setWorkflowError(null);
    setTransferBusy(true);
    try {
      const res = await repo.createEmergencyRequest({
        facilityId,
        medicineId,
        requestedUnits,
        deliveryDeadlineMinutes: deadlineMinutes,
        notes: `Logged from Emergency Centre for ${requestedUnits} units (${deadlineMinutes}m delivery window).`,
      });
      if (!res.ok) {
        setWorkflowError(res.message);
        return;
      }
      await refreshConnectedWorkspace();
    } finally {
      setTransferBusy(false);
    }
  };

  const handleCreateOrUpdateProposal = async (
    donorId: FacilityId,
    units: number,
    overrideToFacilityId?: FacilityId,
    overrideMedId?: MedicineId
  ) => {
    const toFacility = overrideToFacilityId ?? activeFacility.id;
    const medId = overrideMedId ?? activeMedicine.id;

    if (!isConnectedMode) {
      let workingState = guestState;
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
          cancelledBy: "Guest Coordinator",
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
        proposedBy: "Guest Coordinator",
      });
      if (applyWorkflowResult(res)) {
        setSelectedDonorId(donorId);
      }
      return;
    }

    const repo = requireConnectedRepo();
    if (!repo || !connectedSnapshot) return;

    setWorkflowError(null);
    setTransferBusy(true);
    try {
      const existingProposed = connectedSnapshot.networkState.transfers.find(
        (t) =>
          t.toFacilityId === toFacility &&
          t.medicineId === medId &&
          t.status === "PROPOSED"
      );
      if (existingProposed) {
        const cancelRes = await repo.cancelTransfer({
          transferId: existingProposed.id,
          expectedVersion: connectedSnapshot.transferVersions[existingProposed.id],
          actorName: session.displayName,
          reason: "Replaced by updated transfer proposal.",
        });
        if (!cancelRes.ok) {
          setWorkflowError(cancelRes.message);
          return;
        }
      }

      const matchingRequest = connectedSnapshot.emergencyRequests.find(
        (r) =>
          r.facilityId === toFacility &&
          r.medicineId === medId &&
          (r.status === "OPEN" || r.status === "IN_PROGRESS") &&
          r.requestedUnits >= units
      );

      const idempotencyKey =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? `ui-prop-${crypto.randomUUID()}`
          : `ui-prop-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      const propRes = await repo.createTransferProposal({
        medicineId: medId,
        fromFacilityId: donorId,
        toFacilityId: toFacility,
        requestedUnits: units,
        emergencyRequestId: matchingRequest?.id,
        idempotencyKey,
        actorName: session.displayName,
      });
      if (!propRes.ok) {
        setWorkflowError(propRes.message);
        return;
      }

      setSelectedDonorId(donorId);
      await refreshConnectedWorkspace();
    } finally {
      setTransferBusy(false);
    }
  };

  const handleAddMedicineSubmit = async (
    payload: Omit<AddMedicineInput, "state" | "actor">
  ): Promise<string | null> => {
    if (!isConnectedMode) {
      const res = addMedicineWithInitialStock({
        ...payload,
        state: guestState,
        actor: "Guest Coordinator",
      });
      if (!res.ok) return res.error;
      setGuestState(res.state);
      setActiveMedicineId(res.medicine.id);
      setActiveFacilityId(payload.facilityId);
      return null;
    }

    const repo = requireConnectedRepo();
    if (!repo) {
      return "Active facility membership required to catalog medicines.";
    }

    const res = await repo.createMedicine({
      name: payload.name,
      genericName: payload.genericName,
      skuCode: payload.skuCode,
      strength: payload.strength,
      formulation: payload.formulation,
      unit: payload.unit,
      category: payload.category,
      storageRequirement: payload.storageRequirement,
      criticalityTier: payload.criticalityTier,
      minShelfLifeDaysForTransfer: payload.minShelfLifeDaysForTransfer,
      facilityId: payload.facilityId,
      safetyStockUnits: payload.safetyStockUnits,
      immediateRequirementUnits: payload.immediateRequirementUnits,
      initialQuantity: payload.initialQuantity,
      lotNumber: payload.lotNumber,
      expiryDateIso: payload.expiryDateIso
        ? payload.expiryDateIso.includes("T")
          ? payload.expiryDateIso
          : `${payload.expiryDateIso}T00:00:00+05:30`
        : undefined,
      actorName: session.displayName,
    });
    if (!res.ok) {
      return res.message;
    }

    await refreshConnectedWorkspace();
    if (res.data.medicineId) {
      setActiveMedicineId(res.data.medicineId);
    }
    setActiveFacilityId(payload.facilityId);
    return null;
  };

  const handleReceiveStockSubmit = async (
    payload: Omit<ReceiveStockInput, "state" | "actor">
  ): Promise<string | null> => {
    if (!isConnectedMode) {
      const res = receiveMedicineBatch({
        ...payload,
        state: guestState,
        actor: "Guest Coordinator",
      });
      if (!res.ok) return res.error;
      setGuestState(res.state);
      return null;
    }

    const repo = requireConnectedRepo();
    if (!repo) {
      return "Active facility membership required to receive inventory batches.";
    }

    const idempotencyKey =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? `ui-recv-${crypto.randomUUID()}`
        : `ui-recv-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const res = await repo.receiveStock({
      medicineId: payload.medicineId,
      facilityId: payload.facilityId,
      lotNumber: payload.lotNumber,
      quantity: payload.quantity,
      expiryDateIso: payload.expiryDateIso.includes("T")
        ? payload.expiryDateIso
        : `${payload.expiryDateIso}T00:00:00+05:30`,
      supplierReference: payload.supplierReference,
      idempotencyKey,
      actorName: session.displayName,
    });
    if (!res.ok) {
      return res.message;
    }

    await refreshConnectedWorkspace();
    return null;
  };

  const runConnectedTransferTransition = async (
    transferId: string,
    executor: (
      repo: SupabaseMednexusRepository,
      expectedVersion: number | undefined
    ) => ReturnType<SupabaseMednexusRepository["approveTransfer"]>
  ): Promise<boolean> => {
    const repo = requireConnectedRepo();
    if (!repo || !connectedSnapshot) return false;

    setWorkflowError(null);
    setTransferBusy(true);
    try {
      const expectedVersion = connectedSnapshot.transferVersions[transferId];
      const res = await executor(repo, expectedVersion);
      if (!res.ok) {
        setWorkflowError(res.message);
        return false;
      }
      await refreshConnectedWorkspace();
      return true;
    } finally {
      setTransferBusy(false);
    }
  };

  const handleConfirmApproval = async (
    transferId: string,
    approverName: string
  ) => {
    if (!isConnectedMode) {
      const res = approveTransfer({
        state: guestState,
        transferId,
        approvedBy: approverName,
      });
      if (applyWorkflowResult(res)) {
        setApprovalTransferId(null);
      }
      return;
    }

    const ok = await runConnectedTransferTransition(transferId, (repo, v) =>
      repo.approveTransfer({
        transferId,
        expectedVersion: v,
        actorName: session.displayName,
      })
    );
    if (ok) {
      setApprovalTransferId(null);
    }
  };

  const handleReserve = async (transferId: string) => {
    if (!isConnectedMode) {
      applyWorkflowResult(
        reserveTransferStock({
          state: guestState,
          transferId,
          actor: "Pharmacy Reserve Desk",
        })
      );
      return;
    }
    await runConnectedTransferTransition(transferId, (repo, v) =>
      repo.reserveTransfer({
        transferId,
        expectedVersion: v,
        actorName: session.displayName,
      })
    );
  };

  const handleDispatch = async (transferId: string) => {
    if (!isConnectedMode) {
      applyWorkflowResult(
        dispatchTransfer({
          state: guestState,
          transferId,
          actor: "Regional Dispatch",
        })
      );
      return;
    }
    await runConnectedTransferTransition(transferId, (repo, v) =>
      repo.dispatchTransfer({
        transferId,
        expectedVersion: v,
        actorName: session.displayName,
      })
    );
  };

  const handleConfirmReceipt = async (transferId: string) => {
    if (!isConnectedMode) {
      applyWorkflowResult(
        confirmTransferReceipt({
          state: guestState,
          transferId,
          receivedBy: `${activeFacility.code} Receiving Desk`,
        })
      );
      return;
    }
    await runConnectedTransferTransition(transferId, (repo, v) =>
      repo.confirmTransferReceipt({
        transferId,
        expectedVersion: v,
        actorName: session.displayName,
      })
    );
  };

  const handleReconcile = async (transferId: string) => {
    if (!isConnectedMode) {
      applyWorkflowResult(
        reconcileTransfer({
          state: guestState,
          transferId,
          reconciledBy: "Guest Coordinator",
        })
      );
      return;
    }
    await runConnectedTransferTransition(transferId, (repo, v) =>
      repo.reconcileTransfer({
        transferId,
        expectedVersion: v,
        actorName: session.displayName,
      })
    );
  };

  const handleReject = async (transferId: string, reason: string) => {
    if (!isConnectedMode) {
      applyWorkflowResult(
        rejectTransfer({
          state: guestState,
          transferId,
          rejectedBy: "Guest Coordinator",
          reason,
        })
      );
      return;
    }
    await runConnectedTransferTransition(transferId, (repo, v) =>
      repo.rejectTransfer({
        transferId,
        expectedVersion: v,
        actorName: session.displayName,
        reason,
      })
    );
  };

  const handleCancel = async (transferId: string, reason: string) => {
    if (!isConnectedMode) {
      applyWorkflowResult(
        cancelTransfer({
          state: guestState,
          transferId,
          cancelledBy: "Guest Coordinator",
          reason,
        })
      );
      return;
    }
    await runConnectedTransferTransition(transferId, (repo, v) =>
      repo.cancelTransfer({
        transferId,
        expectedVersion: v,
        actorName: session.displayName,
        reason,
      })
    );
  };

  const handleResetDemo = () => {
    if (isConnectedMode) return;
    setGuestState(buildBootstrappedState());
    setActiveFacilityId("hosp-a-vashi");
    setActiveMedicineId("med-x");
    setSelectedDonorId("hosp-b-nerul");
    setSelectedMapFacilityId("hosp-b-nerul");
    setOperatingMode("Emergency");
    setSosActive(false);
    setWorkflowError(null);
    setGuestReadNotificationIds(new Set());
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

  const accountLabel = isConnectedMode
    ? session.displayName
    : "Guest Coordinator";
  const accountSubtitle = isConnectedMode
    ? session.authenticated && session.memberships.length > 0
      ? `${formatRoleLabel(session.memberships[0].role)} · Connected`
      : "No Facility Membership"
    : "Demo workspace · Local";
  const workspaceDisclosure = isConnectedMode
    ? "Connected PostgreSQL persistence (RLS enforced · Demonstration data)."
    : "Guest demo workspace · Isolated local state only.";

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
        accountLabel={accountLabel}
        accountSubtitle={accountSubtitle}
        workspaceDisclosure={workspaceDisclosure}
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
          onMarkNotificationRead={(id) => void handleMarkNotificationRead(id)}
          onMarkAllNotificationsRead={() =>
            void handleMarkAllNotificationsRead()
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
          accountLabel={accountLabel}
          accountSubtitle={accountSubtitle}
          isConnectedMode={isConnectedMode}
          onRefreshDatabase={() => void refreshConnectedWorkspace()}
          refreshing={connectedLoading}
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
                  void handleMarkNotificationRead(criticalToastItem.id);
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
          {isConnectedMode && connectedLoading && !connectedSnapshot ? (
            <div className="p-8 max-w-[720px] mx-auto w-full">
              <div className="p-6 rounded-lg bg-[var(--mnx-surface)] border border-[var(--mnx-border)] space-y-2 text-center">
                <div className="text-[16px] font-semibold text-[var(--mnx-text-primary)]">
                  Loading Authorized Database Workspace…
                </div>
                <p className="text-[13.5px] text-[var(--mnx-text-secondary)]">
                  Verifying RLS-scoped inventory, transfer proposals, and notifications from PostgreSQL.
                </p>
              </div>
            </div>
          ) : isConnectedMode && (!connectedSnapshot || !hasActiveMembership(session)) ? (
            <div className="p-6 sm:p-8 max-w-[720px] mx-auto w-full">
              <div className="p-6 rounded-lg bg-[var(--mnx-surface)] border border-[var(--mnx-border)] space-y-4">
                <div className="space-y-1">
                  <h2 className="text-[18px] font-semibold text-[var(--mnx-text-primary)]">
                    {!hasActiveMembership(session)
                      ? "Facility Membership Required"
                      : "Database Connectivity Restricted"}
                  </h2>
                  <p className="text-[13.5px] text-[var(--mnx-text-secondary)]">
                    {connectedError ??
                      "Signed-in accounts require an active facility membership assigned by an administrator before reading or mutating hospital records."}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void refreshConnectedWorkspace()}
                    className="h-10 px-4 rounded-md bg-[var(--mnx-primary)] hover:bg-[var(--mnx-primary-hover)] text-[var(--mnx-on-primary)] text-[13px] font-medium"
                  >
                    Retry Database Load
                  </button>
                  <button
                    type="button"
                    onClick={() => setAccountModalOpen(true)}
                    className="h-10 px-4 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[13px] font-medium text-[var(--mnx-text-primary)]"
                  >
                    View Account &amp; Roles
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSwitchWorkspaceMode("guest")}
                    className="h-10 px-4 rounded-md bg-[var(--mnx-surface)] border border-[var(--mnx-border)] text-[13px] font-medium text-[var(--mnx-text-secondary)]"
                  >
                    Explore Isolated Guest Demo
                  </button>
                </div>
              </div>
            </div>
          ) : activeModule === "overview" ? (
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
                void handleCreateOrUpdateProposal(donorId, units)
              }
              onOpenApprovalConfirm={(transferId) =>
                setApprovalTransferId(transferId)
              }
              onReserveTransfer={(id) => void handleReserve(id)}
              onDispatchTransfer={(id) => void handleDispatch(id)}
              onConfirmReceipt={(id) => void handleConfirmReceipt(id)}
              onReconcileTransfer={(id) => void handleReconcile(id)}
              onRejectTransfer={(id, reason) => void handleReject(id, reason)}
              onCancelTransfer={(id, reason) => void handleCancel(id, reason)}
              onOpenPassport={(facilityId, medicineId) =>
                setPassportTarget({ facilityId, medicineId })
              }
              onOpenContacts={() => setContactsModalOpen(true)}
              isConnectedMode={isConnectedMode}
              transferBusy={transferBusy}
              emergencyRequests={connectedSnapshot?.emergencyRequests ?? []}
              onOpenPersistentEmergencyRequest={
                handleOpenPersistentEmergencyRequest
              }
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
                void handleCreateOrUpdateProposal(fromId, units, toId, medId);
                setActiveFacilityId(toId);
                setActiveMedicineId(medId);
                setSelectedDonorId(fromId);
                setActiveModule("emergency-centre");
              }}
              onOpenApprovalConfirm={(id) => setApprovalTransferId(id)}
              onReserveTransfer={(id) => void handleReserve(id)}
              onDispatchTransfer={(id) => void handleDispatch(id)}
              onConfirmReceipt={(id) => void handleConfirmReceipt(id)}
              onReconcileTransfer={(id) => void handleReconcile(id)}
              onCancelTransfer={(id, reason) => void handleCancel(id, reason)}
              onNavigateWorkspace={(workspace, facId, medId) => {
                if (facId) setActiveFacilityId(facId);
                if (medId) setActiveMedicineId(medId);
                setSubTabHint(null);
                setActiveModule(workspace);
              }}
              extraCalendarEvents={
                isConnectedMode && connectedSnapshot
                  ? connectedSnapshot.persistedCalendarEvents
                  : []
              }
              transferBusy={transferBusy}
              workflowError={workflowError}
            />
          )}
        </main>

        {/* Clean Workspace Disclosure Footer */}
        <footer className="px-4 sm:px-6 py-3 border-t border-[var(--mnx-border)] bg-[var(--mnx-surface)] text-[12px] text-[var(--mnx-text-muted)] flex flex-wrap items-center justify-between gap-2">
          <span>
            {isConnectedMode
              ? "MEDNEXUS Connected Workspace · Authenticated PostgreSQL persistence with simulated Navi Mumbai supply-chain records."
              : "MEDNEXUS Guest Demo Workspace · Demonstration hospital inventory & arrival estimates only (local browser state)."}
          </span>
          <span className="tabular-nums">
            Scenario clock: {simState.simulationClockIso.slice(0, 10)} · 03:00 AM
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
        workspaceMode={workspaceMode}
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
        isConnectedMode={isConnectedMode}
        authenticatedActorName={session.displayName}
        submitting={transferBusy}
        onClose={() => setApprovalTransferId(null)}
        onConfirmApproval={(id, name) => void handleConfirmApproval(id, name)}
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
        isConnectedMode={isConnectedMode}
        onClose={() => setAddMedicineOpen(false)}
        onSubmit={handleAddMedicineSubmit}
      />

      <ReceiveStockDrawer
        open={receiveStockDefaultMed !== null}
        facilities={simState.facilities}
        medicines={simState.medicines}
        defaultFacilityId={activeFacility.id}
        defaultMedicineId={receiveStockDefaultMed ?? activeMedicine.id}
        isConnectedMode={isConnectedMode}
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
        session={session}
        workspaceMode={workspaceMode}
        supabaseConfigured={supabaseConfigured}
        onAuthenticatedSuccess={handleAuthenticatedSuccess}
        onSignOut={handleSignOut}
        onSwitchMode={(mode) => void handleSwitchWorkspaceMode(mode)}
        onClose={() => setAccountModalOpen(false)}
      />
    </div>
  );
}
