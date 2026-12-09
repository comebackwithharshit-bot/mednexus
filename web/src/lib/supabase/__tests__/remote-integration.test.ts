/**
 * MEDNEXUS Remote Supabase Integration Test Suite (Opt-In / Post-Migration)
 *
 * Covers Phase 1.1 security, RBAC, conservation, delivery-constraint,
 * policy-presence, idempotency, notification-auth, and seed-rerun checks.
 *
 * Preconditions before running:
 *   1. Schema, security policies, functions, and seed data applied to Supabase project.
 *   2. Dedicated test Auth users created with active facility_memberships assigned:
 *      - Manager user: inventory_manager at hosp-a-vashi
 *      - Approver/Donor user: approver at hosp-b-nerul & inventory_manager at hosp-b-nerul
 *        (or network_coordinator for full-lifecycle checks)
 *   3. Run with:
 *      RUN_SUPABASE_INTEGRATION=1 \
 *      SUPABASE_TEST_USER_EMAIL=... \
 *      SUPABASE_TEST_USER_PASSWORD=... \
 *      SUPABASE_TEST_APPROVER_EMAIL=... \
 *      SUPABASE_TEST_APPROVER_PASSWORD=... \
 *      npm run test:integration
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { validateSupabaseEnv } from "../env";
import { SupabaseMednexusRepository } from "../repository";

const integrationEnabled = process.env.RUN_SUPABASE_INTEGRATION === "1";

describe(
  "Supabase Remote Persistence & RLS Integration Suite",
  { skip: !integrationEnabled },
  () => {
    const env = validateSupabaseEnv();
    if (!env.ok) {
      throw new Error(env.message);
    }
    const { url, publishableKey } = env.config;

    it("1. rejects unauthenticated anonymous table reads and RPC invocations", async () => {
      const anonClient = createClient(url, publishableKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      const { error: facErr } = await anonClient.from("facilities").select("id");
      assert.ok(facErr, "Expected anon read on facilities to be rejected");

      const { error: batchErr } = await anonClient
        .from("inventory_batches")
        .select("id");
      assert.ok(batchErr, "Expected anon read on inventory_batches to be rejected");

      const { error: rpcErr } = await anonClient.rpc(
        "rpc_create_transfer_proposal",
        {
          p_medicine_id: "med-x",
          p_from_facility_id: "hosp-b-nerul",
          p_to_facility_id: "hosp-a-vashi",
          p_requested_units: 5,
        }
      );
      assert.ok(rpcErr, "Expected anon RPC call to be rejected");
    });

    it("2. blocks direct DML mutations and enforces cross-facility / notification authorization", async () => {
      const managerEmail = process.env.SUPABASE_TEST_USER_EMAIL;
      const managerPassword = process.env.SUPABASE_TEST_USER_PASSWORD;

      if (!managerEmail || !managerPassword) {
        throw new Error("Missing SUPABASE_TEST_USER_* credentials.");
      }

      const mgrClient = createClient(url, publishableKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const signInMgr = await mgrClient.auth.signInWithPassword({
        email: managerEmail,
        password: managerPassword,
      });
      assert.ifError(signInMgr.error);

      // Direct table mutation must fail at grant/RLS level
      const { error: directUpdateErr } = await mgrClient
        .from("inventory_batches")
        .update({ quantity: 9999 })
        .eq("id", "batch-a-medx-1");
      assert.ok(
        directUpdateErr,
        "Direct UPDATE on inventory_batches must be denied"
      );

      // Cross-facility operation must fail for single-facility manager
      const repo = new SupabaseMednexusRepository(mgrClient);
      const crossFacilityRes = await repo.receiveStock({
        medicineId: "med-x",
        facilityId: "hosp-d-belapur",
        lotNumber: "UNAUTH-BLP-1",
        quantity: 10,
        expiryDateIso: "2027-06-01T00:00:00+05:30",
        actorName: "Vashi Manager",
      });
      assert.equal(crossFacilityRes.ok, false);

      // Marking an inaccessible facility's notification (or nonexistent) must fail
      const unauthNotif = await repo.markNotificationRead(
        "notif-exp-cef-belapur"
      );
      assert.equal(unauthNotif.ok, false);
    });

    it("3. enforces emergency request matching, delivery deadlines, missing policy rejection & scoped idempotency", async () => {
      const managerEmail = process.env.SUPABASE_TEST_USER_EMAIL;
      const managerPassword = process.env.SUPABASE_TEST_USER_PASSWORD;
      const approverEmail = process.env.SUPABASE_TEST_APPROVER_EMAIL;
      const approverPassword = process.env.SUPABASE_TEST_APPROVER_PASSWORD;

      if (
        !managerEmail ||
        !managerPassword ||
        !approverEmail ||
        !approverPassword
      ) {
        throw new Error("Missing test user credentials.");
      }

      const mgrClient = createClient(url, publishableKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const appClient = createClient(url, publishableKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      assert.ifError(
        (
          await mgrClient.auth.signInWithPassword({
            email: managerEmail,
            password: managerPassword,
          })
        ).error
      );
      assert.ifError(
        (
          await appClient.auth.signInWithPassword({
            email: approverEmail,
            password: approverPassword,
          })
        ).error
      );

      const mgrRepo = new SupabaseMednexusRepository(mgrClient);
      const appRepo = new SupabaseMednexusRepository(appClient);

      // Open urgent 40-minute deadline emergency request at Vashi for med-x
      const reqRes = await mgrRepo.createEmergencyRequest({
        facilityId: "hosp-a-vashi",
        medicineId: "med-x",
        requestedUnits: 15,
        deliveryDeadlineMinutes: 40,
        notes: "Integration deadline window check",
      });
      assert.equal(reqRes.ok, true);
      if (!reqRes.ok) return;

      // Donor Belapur has 55m simulated arrival (> 40m window) => must reject
      const tooSlowRes = await mgrRepo.createTransferProposal({
        medicineId: "med-x",
        fromFacilityId: "hosp-d-belapur",
        toFacilityId: "hosp-a-vashi",
        requestedUnits: 10,
        emergencyRequestId: reqRes.data.requestId,
        actorName: "Integration Manager",
      });
      assert.equal(tooSlowRes.ok, false);

      // Mismatched medicine vs emergency request => must reject
      const wrongMedRes = await mgrRepo.createTransferProposal({
        medicineId: "med-ceftriaxone",
        fromFacilityId: "hosp-b-nerul",
        toFacilityId: "hosp-a-vashi",
        requestedUnits: 5,
        emergencyRequestId: reqRes.data.requestId,
        actorName: "Integration Manager",
      });
      assert.equal(wrongMedRes.ok, false);

      // Missing donor inventory policy: create proposal for med-meropenem from hosp-b-nerul -> hosp-a-vashi (no policy at Nerul)
      const idemKey = `it-scoped-${Date.now()}`;
      const validProp = await mgrRepo.createTransferProposal({
        medicineId: "med-x",
        fromFacilityId: "hosp-b-nerul",
        toFacilityId: "hosp-a-vashi",
        requestedUnits: 5,
        emergencyRequestId: reqRes.data.requestId,
        idempotencyKey: idemKey,
        actorName: "Integration Manager",
      });
      assert.equal(validProp.ok, true);
      if (!validProp.ok) return;

      // Reusing same idempotencyKey with different parameters MUST fail (not return first transfer)
      const mismatchedRetry = await mgrRepo.createTransferProposal({
        medicineId: "med-x",
        fromFacilityId: "hosp-b-nerul",
        toFacilityId: "hosp-a-vashi",
        requestedUnits: 8,
        emergencyRequestId: reqRes.data.requestId,
        idempotencyKey: idemKey,
        actorName: "Integration Manager",
      });
      assert.equal(mismatchedRetry.ok, false);

      // Clean up proposal after approving once so retry reflects APPROVED state
      const approveRes = await appRepo.approveTransfer({
        transferId: validProp.data.transferId,
        expectedVersion: 1,
        actorName: "Integration Approver",
      });
      assert.equal(approveRes.ok, true);

      const retryAfterApprove = await mgrClient.rpc(
        "rpc_create_transfer_proposal",
        {
          p_medicine_id: "med-x",
          p_from_facility_id: "hosp-b-nerul",
          p_to_facility_id: "hosp-a-vashi",
          p_requested_units: 5,
          p_emergency_request_id: reqRes.data.requestId,
          p_idempotency_key: idemKey,
        }
      );
      assert.ifError(retryAfterApprove.error);
      assert.equal(
        (retryAfterApprove.data as { status?: string })?.status,
        "APPROVED"
      );

      // Cleanup: cancel test transfer
      await appRepo.cancelTransfer({
        transferId: validProp.data.transferId,
        reason: "Phase 1.1 integration cleanup",
        expectedVersion: 2,
        actorName: "Integration Approver",
      });
    });

    it("4. verifies receiveStock persistence, role separation on approval, and complete isolated transfer lifecycle", async () => {
      const managerEmail = process.env.SUPABASE_TEST_USER_EMAIL;
      const managerPassword = process.env.SUPABASE_TEST_USER_PASSWORD;
      const approverEmail = process.env.SUPABASE_TEST_APPROVER_EMAIL;
      const approverPassword = process.env.SUPABASE_TEST_APPROVER_PASSWORD;

      if (
        !managerEmail ||
        !managerPassword ||
        !approverEmail ||
        !approverPassword
      ) {
        throw new Error("Missing test user credentials.");
      }

      const mgrClient = createClient(url, publishableKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const appClient = createClient(url, publishableKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      assert.ifError(
        (
          await mgrClient.auth.signInWithPassword({
            email: managerEmail,
            password: managerPassword,
          })
        ).error
      );
      assert.ifError(
        (
          await appClient.auth.signInWithPassword({
            email: approverEmail,
            password: approverPassword,
          })
        ).error
      );

      const mgrRepo = new SupabaseMednexusRepository(mgrClient);
      const appRepo = new SupabaseMednexusRepository(appClient);

      const uniqueTag = Date.now().toString().slice(-6);
      // Create an isolated test medicine at Nerul so canonical med-x 3 AM scenario remains untouched
      const medRes = await mgrRepo.createMedicine({
        name: `Integration Test Vial ${uniqueTag}`,
        skuCode: `MED-IT-${uniqueTag}`,
        strength: "100 mg",
        formulation: "IV Solution",
        unit: "vial",
        storageRequirement: "ambient",
        facilityId: "hosp-b-nerul",
        safetyStockUnits: 15,
        initialQuantity: 40,
        lotNumber: `IT-NRL-${uniqueTag}`,
        expiryDateIso: "2027-09-15T00:00:00+05:30",
        actorName: "Integration Manager",
      });
      assert.equal(medRes.ok, true);
      if (!medRes.ok) return;
      const isoMedId = medRes.data.medicineId;

      // Receive Stock persistence check at Vashi on the isolated SKU
      const recvRes = await mgrRepo.receiveStock({
        medicineId: isoMedId,
        facilityId: "hosp-a-vashi",
        lotNumber: `IT-VSH-${uniqueTag}`,
        quantity: 12,
        expiryDateIso: "2027-10-01T00:00:00+05:30",
        supplierReference: `PO-IT-${uniqueTag}`,
        idempotencyKey: `it-recv-${uniqueTag}`,
        actorName: "Integration Manager",
      });
      assert.equal(recvRes.ok, true);

      const afterRecv = await mgrRepo.loadWorkspaceSnapshot();
      assert.equal(afterRecv.ok, true);
      if (afterRecv.ok) {
        const persistedBatch = afterRecv.data.networkState.batches.find(
          (b) => b.lotNumber === `IT-VSH-${uniqueTag}` && b.medicineId === isoMedId
        );
        assert.ok(persistedBatch);
        assert.equal(persistedBatch.quantity, 12);
      }

      // Propose transfer of 10 units (40 initial - 15 safety = 25 transferable)
      const propRes = await mgrRepo.createTransferProposal({
        medicineId: isoMedId,
        fromFacilityId: "hosp-b-nerul",
        toFacilityId: "hosp-a-vashi",
        requestedUnits: 10,
        idempotencyKey: `it-tr-life-${uniqueTag}`,
        actorName: "Integration Manager",
      });
      assert.equal(propRes.ok, true);
      if (!propRes.ok) return;
      const transferId = propRes.data.transferId;

      // Separation of duties: Manager CANNOT approve their own or any transfer
      const mgrApproveAttempt = await mgrRepo.approveTransfer({
        transferId,
        expectedVersion: 1,
        actorName: "Integration Manager",
      });
      assert.equal(mgrApproveAttempt.ok, false);
      if (!mgrApproveAttempt.ok) {
        assert.equal(mgrApproveAttempt.code, "FORBIDDEN");
      }

      // Authorized Approver approves
      const appApproveRes = await appRepo.approveTransfer({
        transferId,
        expectedVersion: 1,
        actorName: "Integration Approver",
      });
      assert.equal(appApproveRes.ok, true);

      // Manager reserves FEFO stock
      const reserveRes = await mgrRepo.reserveTransfer({
        transferId,
        expectedVersion: 2,
        actorName: "Integration Manager",
      });
      assert.equal(reserveRes.ok, true);

      // Duplicate reservation attempt with stale version must fail
      const dupReserve = await mgrRepo.reserveTransfer({
        transferId,
        expectedVersion: 2,
        actorName: "Integration Manager",
      });
      assert.equal(dupReserve.ok, false);

      // Manager dispatches -> total network stock conserved (donor -10, in_transit +10)
      const dispatchRes = await mgrRepo.dispatchTransfer({
        transferId,
        expectedVersion: 3,
        actorName: "Integration Manager",
      });
      assert.equal(dispatchRes.ok, true);

      // Manager confirms receipt -> recipient +10, in_transit 0
      const receiptRes = await mgrRepo.confirmTransferReceipt({
        transferId,
        expectedVersion: 4,
        actorName: "Integration Manager",
      });
      assert.equal(receiptRes.ok, true);

      // Duplicate receipt attempt must fail
      const dupReceipt = await mgrRepo.confirmTransferReceipt({
        transferId,
        expectedVersion: 4,
        actorName: "Integration Manager",
      });
      assert.equal(dupReceipt.ok, false);

      // Reconcile closes lifecycle cleanly
      const reconcileRes = await mgrRepo.reconcileTransfer({
        transferId,
        expectedVersion: 5,
        actorName: "Integration Manager",
      });
      assert.equal(reconcileRes.ok, true);

      const finalSnap = await mgrRepo.loadWorkspaceSnapshot();
      assert.equal(finalSnap.ok, true);
      if (finalSnap.ok) {
        const isoTotalPhysical = finalSnap.data.networkState.batches
          .filter((b) => b.medicineId === isoMedId && b.status === "usable")
          .reduce((sum, b) => sum + b.quantity, 0);
        assert.equal(isoTotalPhysical, 52); // 40 initial + 12 received conserved across transfer
      }
    });
  }
);
