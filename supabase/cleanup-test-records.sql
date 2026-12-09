-- ============================================================================
-- MEDNEXUS — Safe Non-Canonical Test Record Inspection & Cleanup Script
-- IMPORTANT:
--   1. Run Section A (Read-Only Identification) FIRST and review every returned row.
--   2. DO NOT execute Section B until you have reviewed Section A outputs.
--   3. Preserves ALL canonical seed records (5 facilities, 10 medicines,
--      22 baseline batches, 12 baseline policies, 33 consumption rows,
--      2 incoming shipments, 4 transport corridors, req-sig-0300, tr-sig-0300).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- SECTION A: READ-ONLY IDENTIFICATION OF NON-CANONICAL TEST RECORDS
-- ----------------------------------------------------------------------------
SELECT id, sku_code, name, created_at
FROM public.medicines
WHERE id NOT IN (
  'med-x', 'med-ceftriaxone', 'med-enoxaparin', 'med-insulin', 'med-meropenem',
  'med-tranexamic', 'med-ringer', 'med-morphine', 'med-ondansetron', 'med-coamoxiclav'
)
ORDER BY created_at DESC;

SELECT id, facility_id, medicine_id, lot_number, quantity, reserved_quantity, status, created_at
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

SELECT id, medicine_id, from_facility_id, to_facility_id, requested_units, status, proposed_at_iso
FROM public.transfers
WHERE id <> 'tr-sig-0300'
ORDER BY created_at DESC;

SELECT id, facility_id, medicine_id, requested_units, status, created_at
FROM public.emergency_requests
WHERE id <> 'req-sig-0300'
ORDER BY created_at DESC;

-- Also confirm canonical 03:00 AM scenario state has not been altered:
SELECT
  (SELECT status FROM public.transfers WHERE id = 'tr-sig-0300') AS sig_transfer_status,
  (SELECT quantity - reserved_quantity FROM public.inventory_batches WHERE id = 'batch-a-medx-1') AS vashi_medx_usable,
  (SELECT SUM(quantity - reserved_quantity) FROM public.inventory_batches WHERE facility_id = 'hosp-b-nerul' AND medicine_id = 'med-x' AND status = 'usable') AS nerul_medx_usable;

-- ----------------------------------------------------------------------------
-- SECTION B: OWNER-APPROVED CLEANUP TRANSACTION (DO NOT RUN BLINDLY)
-- Removes ONLY non-canonical test records created after seeding.
-- Note: Temporarily disables append-only triggers on inventory_movements and
-- audit_events ONLY for non-canonical test rows within this single transaction,
-- then immediately re-enables both immutability triggers before COMMIT.
-- ----------------------------------------------------------------------------
/*
BEGIN;

ALTER TABLE public.inventory_movements DISABLE TRIGGER trg_inventory_movements_immutable;
ALTER TABLE public.audit_events DISABLE TRIGGER trg_audit_events_immutable;

DELETE FROM public.notification_reads
WHERE notification_id NOT IN (
  'notif-sig-medx-vashi', 'notif-exp-cef-belapur', 'notif-delay-medx-ship'
);

DELETE FROM public.notifications
WHERE id NOT IN (
  'notif-sig-medx-vashi', 'notif-exp-cef-belapur', 'notif-delay-medx-ship'
);

DELETE FROM public.inventory_movements
WHERE related_transfer_id IN (SELECT id FROM public.transfers WHERE id <> 'tr-sig-0300')
   OR batch_id NOT IN (
     'batch-a-medx-1', 'batch-a-medx-exp', 'batch-b-medx-1', 'batch-b-medx-2',
     'batch-c-medx-1', 'batch-c-medx-quar', 'batch-d-medx-1', 'batch-e-medx-1',
     'batch-d-cef-near', 'batch-d-cef-later', 'batch-a-cef-1', 'batch-a-enx-1',
     'batch-b-enx-1', 'batch-a-ins-1', 'batch-b-ins-1', 'batch-a-mer-1',
     'batch-a-txa-1', 'batch-a-rl-1', 'batch-a-mor-1', 'batch-b-mor-1',
     'batch-e-ond-1', 'batch-a-amc-1'
   );

DELETE FROM public.audit_events
WHERE id <> 'audit-seed-tr-sig-0300'
  AND (
    transfer_id IS DISTINCT FROM 'tr-sig-0300'
    OR medicine_id NOT IN (
      'med-x', 'med-ceftriaxone', 'med-enoxaparin', 'med-insulin', 'med-meropenem',
      'med-tranexamic', 'med-ringer', 'med-morphine', 'med-ondansetron', 'med-coamoxiclav'
    )
  );

DELETE FROM public.transfer_allocations
WHERE transfer_id <> 'tr-sig-0300';

DELETE FROM public.transfers
WHERE id <> 'tr-sig-0300';

DELETE FROM public.emergency_requests
WHERE id <> 'req-sig-0300';

DELETE FROM public.inventory_batches
WHERE id NOT IN (
  'batch-a-medx-1', 'batch-a-medx-exp', 'batch-b-medx-1', 'batch-b-medx-2',
  'batch-c-medx-1', 'batch-c-medx-quar', 'batch-d-medx-1', 'batch-e-medx-1',
  'batch-d-cef-near', 'batch-d-cef-later', 'batch-a-cef-1', 'batch-a-enx-1',
  'batch-b-enx-1', 'batch-a-ins-1', 'batch-b-ins-1', 'batch-a-mer-1',
  'batch-a-txa-1', 'batch-a-rl-1', 'batch-a-mor-1', 'batch-b-mor-1',
  'batch-e-ond-1', 'batch-a-amc-1'
);

DELETE FROM public.inventory_policies
WHERE medicine_id NOT IN (
  'med-x', 'med-ceftriaxone', 'med-enoxaparin', 'med-insulin', 'med-meropenem',
  'med-tranexamic', 'med-ringer', 'med-morphine', 'med-ondansetron', 'med-coamoxiclav'
);

DELETE FROM public.medicines
WHERE id NOT IN (
  'med-x', 'med-ceftriaxone', 'med-enoxaparin', 'med-insulin', 'med-meropenem',
  'med-tranexamic', 'med-ringer', 'med-morphine', 'med-ondansetron', 'med-coamoxiclav'
);

ALTER TABLE public.inventory_movements ENABLE TRIGGER trg_inventory_movements_immutable;
ALTER TABLE public.audit_events ENABLE TRIGGER trg_audit_events_immutable;

COMMIT;
*/
