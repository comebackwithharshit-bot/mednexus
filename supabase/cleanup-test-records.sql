-- ============================================================================
-- MEDNEXUS — Read-Only Test Record Identification & Safe Cleanup Proposal
--
-- DESIGN RULES:
--   1. Run SECTION A (Read-Only Identification) first in Supabase SQL Editor.
--   2. NEVER disable immutable ledger triggers (trg_inventory_movements_immutable
--      or trg_audit_events_immutable) or blindly delete all non-canonical rows.
--   3. Preserve ALL canonical records (5 hospitals, 10 canonical medicines,
--      22 baseline batches, req-sig-0300, tr-sig-0300, and both authorized test
--      accounts + facility_memberships).
--   4. SECTION B is a narrowly scoped, commented proposal that closes/quarantines
--      only explicit automated/manual test artifacts by exact ID while keeping
--      immutable audit trails and foreign keys intact.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- SECTION A: READ-ONLY IDENTIFICATION QUERIES
-- ----------------------------------------------------------------------------

-- A1. Non-canonical medicines (distinguishes integration-test SKUs MED-IT-% vs manual entries)
SELECT
  id,
  sku_code,
  name,
  CASE
    WHEN sku_code LIKE 'MED-IT-%' OR name LIKE 'Integration Test Vial %'
      THEN 'INTEGRATION_TEST_RECORD'
    ELSE 'MANUAL_TEST_OR_CUSTOM_RECORD'
  END AS record_origin,
  created_at
FROM public.medicines
WHERE id NOT IN (
  'med-x', 'med-ceftriaxone', 'med-enoxaparin', 'med-insulin', 'med-meropenem',
  'med-tranexamic', 'med-ringer', 'med-morphine', 'med-ondansetron', 'med-coamoxiclav'
)
ORDER BY created_at DESC;

-- A2. Non-canonical inventory batches
SELECT
  id,
  facility_id,
  medicine_id,
  lot_number,
  quantity,
  reserved_quantity,
  status,
  supplier_reference,
  CASE
    WHEN lot_number LIKE 'IT-%' OR supplier_reference LIKE 'PO-IT-%'
      THEN 'INTEGRATION_TEST_RECORD'
    ELSE 'MANUAL_TEST_OR_CUSTOM_RECORD'
  END AS record_origin,
  created_at
FROM public.inventory_batches
WHERE id NOT IN (
  'batch-a-medx-1', 'batch-a-medx-exp', 'batch-b-medx-1', 'batch-b-medx-2',
  'batch-c-medx-1', 'batch-c-medx-quar', 'batch-d-medx-1', 'batch-e-medx-1',
  'batch-d-cef-near', 'batch-d-cef-later', 'batch-a-cef-1', 'batch-a-enx-1',
  'batch-b-enx-1', 'batch-a-ins-1', 'batch-b-ins-1', 'batch-a-mer-1',
  'batch-a-txa-1', 'batch-a-rl-1', 'batch-a-mor-1', 'batch-b-mor-1',
  'batch-e-ond-1', 'batch-a-amc-1'
)
ORDER BY created_at DESC;

-- A3. Non-canonical emergency requests (excludes canonical req-sig-0300)
SELECT
  id,
  facility_id,
  medicine_id,
  requested_units,
  delivery_deadline_minutes,
  status,
  notes,
  created_at
FROM public.emergency_requests
WHERE id <> 'req-sig-0300'
ORDER BY created_at DESC;

-- A4. Non-canonical transfers (excludes canonical tr-sig-0300)
SELECT
  id,
  medicine_id,
  from_facility_id,
  to_facility_id,
  requested_units,
  status,
  emergency_request_id,
  notes,
  proposed_at_iso,
  created_at
FROM public.transfers
WHERE id <> 'tr-sig-0300'
ORDER BY created_at DESC;

-- A5. Non-canonical notifications (excludes the 3 canonical seeded notifications)
SELECT
  id,
  dedupe_key,
  facility_id,
  medicine_id,
  severity,
  category,
  title,
  resolved_at,
  created_at
FROM public.notifications
WHERE id NOT IN (
  'notif-sig-medx-vashi', 'notif-exp-cef-belapur', 'notif-delay-medx-ship'
)
ORDER BY created_at DESC;

-- A6. Integrity verification of canonical 03:00 AM scenario & test accounts
SELECT
  (SELECT COUNT(*) FROM public.facilities) AS facility_count,
  (SELECT COUNT(*) FROM public.medicines WHERE id IN (
    'med-x', 'med-ceftriaxone', 'med-enoxaparin', 'med-insulin', 'med-meropenem',
    'med-tranexamic', 'med-ringer', 'med-morphine', 'med-ondansetron', 'med-coamoxiclav'
  )) AS canonical_medicines_count,
  (SELECT COUNT(*) FROM public.inventory_batches WHERE id IN (
    'batch-a-medx-1', 'batch-a-medx-exp', 'batch-b-medx-1', 'batch-b-medx-2',
    'batch-c-medx-1', 'batch-c-medx-quar', 'batch-d-medx-1', 'batch-e-medx-1',
    'batch-d-cef-near', 'batch-d-cef-later', 'batch-a-cef-1', 'batch-a-enx-1',
    'batch-b-enx-1', 'batch-a-ins-1', 'batch-b-ins-1', 'batch-a-mer-1',
    'batch-a-txa-1', 'batch-a-rl-1', 'batch-a-mor-1', 'batch-b-mor-1',
    'batch-e-ond-1', 'batch-a-amc-1'
  )) AS canonical_batches_count,
  (SELECT status FROM public.emergency_requests WHERE id = 'req-sig-0300') AS sig_request_status,
  (SELECT status FROM public.transfers WHERE id = 'tr-sig-0300') AS sig_transfer_status,
  (SELECT quantity - reserved_quantity FROM public.inventory_batches WHERE id = 'batch-a-medx-1') AS vashi_medx_usable,
  (SELECT SUM(quantity - reserved_quantity)
   FROM public.inventory_batches
   WHERE facility_id = 'hosp-b-nerul' AND medicine_id = 'med-x' AND status = 'usable') AS nerul_medx_usable,
  (SELECT COUNT(*) FROM public.facility_memberships WHERE status = 'active') AS active_memberships;


-- ----------------------------------------------------------------------------
-- SECTION B: NARROWLY SCOPED, AUDIT-PRESERVING CLEANUP PROPOSAL (REVIEW ONLY)
--
-- IMPORTANT:
--   * Replace placeholders (<test-batch-id>, <test-req-id>, <test-notif-id>) ONLY
--     with exact IDs confirmed in Section A above.
--   * Immutable ledger tables (inventory_movements, audit_events) are NEVER
--     mutated or truncated, and immutability triggers remain enabled at all times.
--   * Instead of deleting referenced test medicines/batches (which violates
--     ON DELETE RESTRICT and audit integrity), test batches are zeroed and
--     quarantined with an appended audit movement, open test requests are
--     cancelled, and test notifications are resolved.
-- ----------------------------------------------------------------------------
/*
BEGIN;

-- 1. Cancel ONLY explicit integration-test emergency requests still open
UPDATE public.emergency_requests
SET status = 'CANCELLED',
    notes = COALESCE(notes, '') || ' [Resolved during release cleanup]'
WHERE id IN ('<test-req-id-1>')
  AND id <> 'req-sig-0300'
  AND notes = 'Integration deadline window check'
  AND status IN ('OPEN', 'IN_PROGRESS');

-- 2. Quarantine and zero ONLY explicit integration/manual test batches (lot_number LIKE 'IT-%' or reviewed IDs)
--    so they contribute 0 usable stock without breaking ledger foreign keys.
UPDATE public.inventory_batches
SET quantity = 0,
    reserved_quantity = 0,
    status = 'quarantined'
WHERE id IN ('<test-batch-id-1>', '<test-batch-id-2>')
  AND id NOT IN (
    'batch-a-medx-1', 'batch-a-medx-exp', 'batch-b-medx-1', 'batch-b-medx-2',
    'batch-c-medx-1', 'batch-c-medx-quar', 'batch-d-medx-1', 'batch-e-medx-1',
    'batch-d-cef-near', 'batch-d-cef-later', 'batch-a-cef-1', 'batch-a-enx-1',
    'batch-b-enx-1', 'batch-a-ins-1', 'batch-b-ins-1', 'batch-a-mer-1',
    'batch-a-txa-1', 'batch-a-rl-1', 'batch-a-mor-1', 'batch-b-mor-1',
    'batch-e-ond-1', 'batch-a-amc-1'
  );

-- 3. Record corresponding EXPIRY_QUARANTINE_ADJUSTMENT ledger entries for each zeroed batch
--    (keeps trg_inventory_movements_immutable enabled and preserves audit traceability).
-- INSERT INTO public.inventory_movements (
--   facility_id, medicine_id, batch_id, movement_type,
--   quantity_delta, reserved_delta, actor_name, reason
-- ) VALUES (
--   '<facility-id>', '<medicine-id>', '<test-batch-id-1>',
--   'EXPIRY_QUARANTINE_ADJUSTMENT', -<previous-qty>, 0,
--   'Release Engineering Review', 'Quarantined temporary pre-release test batch'
-- );

-- 4. Mark ONLY verified test notifications resolved (leaves audit trail intact)
UPDATE public.notifications
SET resolved_at = now()
WHERE id IN ('<test-notif-id-1>')
  AND id NOT IN ('notif-sig-medx-vashi', 'notif-exp-cef-belapur', 'notif-delay-medx-ship')
  AND resolved_at IS NULL;

COMMIT;
*/
