import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  createInitialSimulationState,
  FIXED_SIMULATION_CLOCK_ISO,
} from "../../../data/simulated-network";
import { deriveOperationalNotifications } from "../../../domain/notifications";
import { analyzeMedicineExpiry } from "../../../domain/expiry";
import { assessStockoutRisk } from "../../../domain/stockout";
import { evaluateRedistributionOptions } from "../../../domain/redistribution";
import {
  getPrimaryFacilityForSession,
  GUEST_SESSION_CONTEXT,
  hasActiveMembership,
  hasFacilityRoleInSession,
} from "../auth";
import { validateSupabaseEnv, readSupabaseEnv } from "../env";
import {
  mapConsumptionRowsToDomain,
  mapDatabaseSnapshotToNetworkState,
  mapNotificationRowToDerived,
  mapOperationalEventRowToCalendar,
  type DatabaseNetworkSnapshot,
} from "../mappers";
import { checkSupabaseConnectivity } from "../connectivity";
import {
  DemoMednexusRepository,
  SupabaseMednexusRepository,
} from "../repository";

describe("Supabase Environment Validation", () => {
  it("reports missing required public Supabase variables without throwing", () => {
    const result = validateSupabaseEnv({});
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.deepEqual(result.missing, [
        "NEXT_PUBLIC_SUPABASE_URL",
        "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
      ]);
      assert.match(result.message, /Persistence remains unavailable/);
    }
  });

  it("rejects placeholder keys and invalid URLs without echoing secret inputs", () => {
    const fakeSecret = "sb_publishable_replace_with_your_key";
    const result = validateSupabaseEnv({
      NEXT_PUBLIC_SUPABASE_URL: "not-a-url",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: fakeSecret,
    });
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.deepEqual(result.invalid, [
        "NEXT_PUBLIC_SUPABASE_URL",
        "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
      ]);
      assert.equal(result.message.includes(fakeSecret), false);
    }
  });

  it("normalizes trailing slashes for valid Supabase config", () => {
    const config = readSupabaseEnv({
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co///",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_valid_mock_key_123456",
      NEXT_PUBLIC_APP_URL: "http://localhost:3000/",
    });
    assert.equal(config.url, "https://example.supabase.co");
    assert.equal(config.appUrl, "http://localhost:3000");
  });
});

describe("PostgreSQL Row <-> Domain Model Mappers", () => {
  it("groups flat daily consumption rows sorted ascending by dateIso", () => {
    const mapped = mapConsumptionRowsToDomain([
      {
        id: "c2",
        facility_id: "hosp-a-vashi",
        medicine_id: "med-x",
        consumption_date: "2026-12-02T00:00:00Z",
        units_consumed: 22,
        lookback_window_days: 7,
        is_simulated: true,
      },
      {
        id: "c1",
        facility_id: "hosp-a-vashi",
        medicine_id: "med-x",
        consumption_date: "2026-12-01",
        units_consumed: 18,
        lookback_window_days: 7,
        is_simulated: true,
      },
    ]);

    assert.equal(mapped.length, 1);
    assert.deepEqual(mapped[0].dailyRecords, [
      { dateIso: "2026-12-01", unitsConsumed: 18 },
      { dateIso: "2026-12-02", unitsConsumed: 22 },
    ]);
  });

  it("reconstructs exact SimulationNetworkState parity from database snapshot rows", () => {
    const baseline = createInitialSimulationState();
    const snapshot: DatabaseNetworkSnapshot = {
      scenarioConfig: {
        id: "default",
        simulation_clock_iso: FIXED_SIMULATION_CLOCK_ISO,
        simulation_label: baseline.simulationLabel,
        default_delivery_deadline_minutes: 60,
        is_simulated: true,
      },
      facilities: baseline.facilities.map((f) => ({
        id: f.id,
        code: f.code,
        name: f.name,
        zone: f.zone,
        svg_x: f.coordinates.svgX,
        svg_y: f.coordinates.svgY,
        simulated_lat: f.coordinates.simulatedLat,
        simulated_lng: f.coordinates.simulatedLng,
        storage_capabilities: f.storageCapabilities,
        pharmacy_desk_phone: f.contact.pharmacyDeskPhone,
        coordinator_name: f.contact.coordinatorName,
        extension: f.contact.extension,
        is_simulated: true,
      })),
      medicines: baseline.medicines.map((m) => ({
        id: m.id,
        sku_code: m.skuCode,
        name: m.name,
        generic_name: m.genericName,
        strength: m.strength,
        formulation: m.formulation,
        unit: m.unit,
        storage_requirement: m.storageRequirement,
        criticality_tier: m.criticalityTier,
        category: m.category ?? null,
        min_shelf_life_days_for_transfer: m.minShelfLifeDaysForTransfer,
        is_simulated: true,
      })),
      batches: baseline.batches.map((b) => ({
        id: b.id,
        facility_id: b.facilityId,
        medicine_id: b.medicineId,
        lot_number: b.lotNumber,
        quantity: b.quantity,
        reserved_quantity: b.reservedQuantity,
        expiry_date_iso: b.expiryDateIso,
        storage_type: b.storageType,
        status: b.status,
        received_at_iso: b.receivedAtIso,
        supplier_reference: null,
        source_transfer_id: b.sourceTransferId ?? null,
        is_simulated: true,
      })),
      policies: baseline.policies.map((p) => ({
        facility_id: p.facilityId,
        medicine_id: p.medicineId,
        safety_stock_units: p.safetyStockUnits,
        immediate_requirement_units: p.immediateRequirementUnits,
        reorder_threshold_units: null,
        supplier_lead_time_days: p.supplierLeadTimeDays,
        planning_period_days: p.planningPeriodDays,
        min_remaining_shelf_life_days: null,
        is_simulated: true,
      })),
      consumptionHistory: baseline.consumptionHistories.flatMap((series) =>
        series.dailyRecords.map((point, index) => ({
          id: `${series.facilityId}-${series.medicineId}-${index}`,
          facility_id: series.facilityId,
          medicine_id: series.medicineId,
          consumption_date: point.dateIso,
          units_consumed: point.unitsConsumed,
          lookback_window_days: series.lookbackDays,
          is_simulated: true,
        }))
      ),
      incomingShipments: baseline.incomingShipments.map((s) => ({
        id: s.id,
        facility_id: s.facilityId,
        medicine_id: s.medicineId,
        supplier_name: s.supplierName,
        supplier_reference: null,
        quantity: s.quantity,
        expected_arrival_iso: s.expectedArrivalIso,
        confidence: s.confidence,
        status: s.status,
        received_batch_id: null,
        is_simulated: true,
      })),
      transportEstimates: baseline.transportEstimates.map((t) => ({
        from_facility_id: t.fromFacilityId,
        to_facility_id: t.toFacilityId,
        simulated_transit_minutes: t.simulatedTransitMinutes,
        approval_and_prep_minutes: t.approvalAndPrepMinutes,
        distance_km: String(t.distanceKm),
        disclaimer: t.disclaimer,
        is_simulated: true,
      })),
      transfers: [
        {
          id: "tr-sig-0300",
          emergency_request_id: "req-sig-0300",
          medicine_id: "med-x",
          from_facility_id: "hosp-b-nerul",
          to_facility_id: "hosp-a-vashi",
          requested_units: 40,
          approved_units: null,
          in_transit_units: 0,
          status: "PROPOSED",
          version: 1,
          proposed_at_iso: FIXED_SIMULATION_CLOCK_ISO,
          proposed_by_name: "MEDNEXUS Recommendation Engine",
          approved_by_name: null,
          approved_at_iso: null,
          reserved_at_iso: null,
          dispatched_at_iso: null,
          received_at_iso: null,
          reconciled_at_iso: null,
          closed_by_name: null,
          closed_at_iso: null,
          closure_reason: null,
          simulated_eta_minutes: 30,
          is_simulated: true,
        },
      ],
      transferAllocations: [],
      auditEvents: [
        {
          id: "audit-1",
          timestamp_iso: FIXED_SIMULATION_CLOCK_ISO,
          actor_name: "MEDNEXUS Recommendation Engine",
          facility_id: "hosp-a-vashi",
          action: "TRANSFER_PROPOSED",
          entity_type: "transfer",
          entity_id: "tr-sig-0300",
          transfer_id: "tr-sig-0300",
          from_status: null,
          to_status: "PROPOSED",
          medicine_id: "med-x",
          units: 40,
          note: "Seeded transfer proposal",
          is_simulated: true,
        },
        {
          id: "audit-2-non-domain",
          timestamp_iso: FIXED_SIMULATION_CLOCK_ISO,
          actor_name: "System",
          facility_id: "hosp-a-vashi",
          action: "EMERGENCY_REQUEST_CREATED",
          entity_type: "emergency_request",
          entity_id: "req-sig-0300",
          transfer_id: null,
          from_status: null,
          to_status: null,
          medicine_id: "med-x",
          units: 40,
          note: "Created request",
          is_simulated: true,
        },
      ],
    };

    const hydrated = mapDatabaseSnapshotToNetworkState(snapshot);
    assert.equal(hydrated.facilities.length, 5);
    assert.equal(hydrated.medicines.length, 10);
    assert.equal(hydrated.batches.length, 22);
    assert.equal(hydrated.auditEvents.length, 1);

    const medX = hydrated.medicines.find((m) => m.id === "med-x");
    assert.ok(medX);

    const stockout = assessStockoutRisk({
      facilityId: "hosp-a-vashi",
      medicineId: "med-x",
      batches: hydrated.batches,
      policy: hydrated.policies.find(
        (p) => p.facilityId === "hosp-a-vashi" && p.medicineId === "med-x"
      ),
      consumptionHistory: hydrated.consumptionHistories.find(
        (c) => c.facilityId === "hosp-a-vashi" && c.medicineId === "med-x"
      ),
      incomingShipments: hydrated.incomingShipments,
      evaluatedAtIso: hydrated.simulationClockIso,
    });
    assert.equal(stockout.usableUnreservedUnits, 10);
    assert.equal(stockout.immediateDeficitUnits, 40);

    const redistr = evaluateRedistributionOptions({
      recipientFacilityId: "hosp-a-vashi",
      medicine: medX,
      requiredUnits: 40,
      deliveryDeadlineMinutes: 60,
      facilities: hydrated.facilities,
      batches: hydrated.batches,
      policies: hydrated.policies,
      transportEstimates: hydrated.transportEstimates,
      evaluatedAtIso: hydrated.simulationClockIso,
    });
    assert.equal(redistr.recommendedDonor?.donorFacility.id, "hosp-b-nerul");
    assert.equal(redistr.recommendedDonor?.eligibleTransferableUnits, 60);
  });
});

describe("Connectivity Probe Classification & Repository Error Propagation", () => {
  it("distinguishes missing schema from RLS denial via REST probes", async () => {
    const schemaMissingFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("/auth/v1/settings")) {
        return new Response("{}", { status: 200 });
      }
      return new Response(JSON.stringify({ code: "PGRST205" }), { status: 404 });
    };

    const missing = await checkSupabaseConnectivity(
      {
        NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_valid_mock_key_123456",
      },
      schemaMissingFetch
    );
    assert.equal(missing.classification, "SCHEMA_MISSING");
    assert.equal(missing.projectReachable, true);

    const rlsLockedFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("/auth/v1/settings")) {
        return new Response("{}", { status: 200 });
      }
      return new Response(JSON.stringify({ code: "42501" }), { status: 403 });
    };

    const rls = await checkSupabaseConnectivity(
      {
        NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_valid_mock_key_123456",
      },
      rlsLockedFetch
    );
    assert.equal(rls.classification, "AUTH_REQUIRED_RLS_ACTIVE");
  });

  it("propagates Supabase RPC failures explicitly without falling back to demo state", async () => {
    const mockClient = {
      rpc: async () => ({
        data: null,
        error: { code: "42501", message: "Not authorized as approver for facility." },
      }),
    };

    const repo = new SupabaseMednexusRepository(
      mockClient as unknown as ConstructorParameters<
        typeof SupabaseMednexusRepository
      >[0]
    );

    const res = await repo.approveTransfer({
      transferId: "tr-sig-0300",
      expectedVersion: 1,
      actorName: "Unauthorized User",
    });

    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.code, "FORBIDDEN");
      assert.match(res.message, /Not authorized/);
    }
  });

  it("runs local DemoMednexusRepository createMedicine and receiveStock deterministically", async () => {
    const demo = new DemoMednexusRepository();
    const created = await demo.createMedicine({
      name: "Heparin Sodium",
      skuCode: "MED-HEP-099",
      strength: "5000 IU / mL",
      formulation: "IV Solution",
      unit: "vial",
      storageRequirement: "ambient",
      facilityId: "hosp-a-vashi",
      safetyStockUnits: 12,
      initialQuantity: 25,
      lotNumber: "HEP-2601",
      expiryDateIso: "2027-06-01",
      actorName: "Dr. R. Kulkarni",
    });
    assert.equal(created.ok, true);

    const loaded = await demo.loadNetworkState();
    assert.equal(loaded.ok, true);
    if (loaded.ok) {
      assert.equal(loaded.data.medicines.length, 11);
      assert.equal(loaded.data.batches.length, 23);
    }
  });
});

describe("Authenticated Session Role Helpers & Persisted Alerts/Calendar Mappers", () => {
  it("treats guest and zero-membership users as unauthorized for facility mutations", () => {
    const baseline = createInitialSimulationState();
    assert.equal(hasActiveMembership(GUEST_SESSION_CONTEXT), false);
    assert.equal(
      hasFacilityRoleInSession(GUEST_SESSION_CONTEXT, "hosp-a-vashi", [
        "inventory_manager",
      ]),
      false
    );

    const noMembershipSession = {
      authenticated: true as const,
      userId: "user-000",
      email: "new.staff@hospital.org",
      displayName: "New Staff",
      accountStatus: "active" as const,
      memberships: [],
    };
    assert.equal(hasActiveMembership(noMembershipSession), false);
    assert.equal(
      hasFacilityRoleInSession(noMembershipSession, "hosp-a-vashi", [
        "viewer",
      ]),
      false
    );

    const vashiManager = {
      authenticated: true as const,
      userId: "user-vashi",
      email: "mgr.vashi@hospital.org",
      displayName: "Dr. Vashi",
      accountStatus: "active" as const,
      memberships: [
        {
          facilityId: "hosp-b-nerul",
          role: "inventory_manager" as const,
          status: "active" as const,
        },
      ],
    };
    assert.equal(hasActiveMembership(vashiManager), true);
    assert.equal(
      hasFacilityRoleInSession(vashiManager, "hosp-b-nerul", [
        "inventory_manager",
      ]),
      true
    );
    assert.equal(
      hasFacilityRoleInSession(vashiManager, "hosp-b-nerul", ["approver"]),
      false
    );
    assert.equal(
      hasFacilityRoleInSession(vashiManager, "hosp-a-vashi", [
        "inventory_manager",
      ]),
      false
    );
    assert.equal(
      getPrimaryFacilityForSession(vashiManager, baseline.facilities),
      "hosp-b-nerul"
    );
  });

  it("maps persisted database notifications and operational calendar rows deterministically", () => {
    const baseline = createInitialSimulationState();
    const mappedNotif = mapNotificationRowToDerived(
      {
        id: "notif-sig-medx-vashi",
        dedupe_key: "critical_shortage:hosp-a-vashi:med-x",
        facility_id: "hosp-a-vashi",
        medicine_id: "med-x",
        severity: "critical",
        category: "critical_shortage",
        title: "Immediate Medicine X shortage",
        message: "10 usable units vs 50 required",
        recommended_action: "Review transfer",
        related_entity_type: "transfer",
        related_entity_id: "tr-sig-0300",
        resolved_at: null,
        created_at: "2026-12-08T03:00:00+05:30",
      },
      baseline.facilities,
      baseline.medicines
    );
    assert.equal(mappedNotif.targetWorkspace, "emergency-centre");
    assert.equal(mappedNotif.facilityName, "Hospital A — Vashi");

    const mappedEvent = mapOperationalEventRowToCalendar(
      {
        id: "ev-seed-1",
        facility_id: "hosp-a-vashi",
        medicine_id: "med-enoxaparin",
        event_type: "scheduled_delivery",
        severity: "info",
        title: "Confirmed shipment arrival",
        reason: "Morning receiving window",
        recommended_action: "Receive batch",
        scheduled_date: "2026-12-09",
        scheduled_time_label: "10:00 AM",
      },
      baseline.facilities,
      baseline.medicines
    );
    assert.equal(mappedEvent.dateKey, "2026-12-09");
    assert.equal(mappedEvent.targetWorkspace, "procurement");
  });

  it("emits valid Medicine Inventory targetSubTab links and detects baseline expiring-soon records", () => {
    const baseline = createInitialSimulationState();
    const notifications = deriveOperationalNotifications({
      state: baseline,
      sosActive: false,
      activeFacilityId: "hosp-a-vashi",
      activeMedicineId: "med-x",
    });

    const expiryNotifs = notifications.filter(
      (n) => n.targetWorkspace === "medicine-inventory"
    );
    assert.ok(expiryNotifs.length > 0);
    for (const notif of expiryNotifs) {
      assert.ok(
        notif.targetSubTab === "expiring-soon" ||
          notif.targetSubTab === "all-medicines" ||
          notif.targetSubTab === "batch-records"
      );
    }

    const belapurCefExpiry = analyzeMedicineExpiry({
      facilityId: "hosp-d-belapur",
      medicine: baseline.medicines.find((m) => m.id === "med-ceftriaxone")!,
      batches: baseline.batches,
      averageDailyConsumption: 2.3,
      evaluatedAtIso: baseline.simulationClockIso,
    });
    assert.equal(belapurCefExpiry.nearExpiryUnreservedUnits, 90);
  });
});
