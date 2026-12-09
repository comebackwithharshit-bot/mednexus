-- ============================================================================
-- MEDNEXUS — Post-Migration Verification Script (Read-Only)
-- Target: Supabase Project (axruajknginmufigkzql) / PostgreSQL 17
-- Run AFTER schema.sql -> security.sql -> functions.sql -> seed.sql
-- ============================================================================

-- 1. Verify RLS is enabled on ALL public tables (must show 18 tables, all TRUE)
SELECT
  n.nspname AS schema_name,
  c.relname AS table_name,
  c.relrowsecurity AS rls_enabled,
  c.relforcerowsecurity AS force_rls
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relkind = 'r'
ORDER BY c.relname;

-- 2. Verify anonymous (anon) and PUBLIC have ZERO direct table privileges
-- Expected: 0 rows
SELECT
  table_name,
  grantee,
  privilege_type
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND grantee IN ('anon', 'PUBLIC')
ORDER BY table_name, grantee, privilege_type;

-- 3. Verify effective authenticated table privileges (least-privilege verification)
-- Expected:
--   * SELECT only on operational/ledger/catalog tables
--   * UPDATE only on profiles (column display_name checked below)
--   * SELECT/INSERT/DELETE on notification_reads (enforced by notification access RLS)
--   * SELECT/INSERT/UPDATE on operational_events (enforced by facility role RLS)
SELECT
  table_name,
  privilege_type
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND grantee = 'authenticated'
ORDER BY table_name, privilege_type;

-- 3b. Verify NO direct INSERT/UPDATE/DELETE grants exist for authenticated on critical operational tables
-- Expected: 0 rows
SELECT
  table_name,
  privilege_type
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND grantee = 'authenticated'
  AND table_name IN (
    'scenario_config',
    'facilities',
    'facility_memberships',
    'medicines',
    'inventory_batches',
    'inventory_policies',
    'consumption_history',
    'incoming_shipments',
    'transport_estimates',
    'emergency_requests',
    'transfers',
    'transfer_allocations',
    'inventory_movements',
    'notifications',
    'audit_events'
  )
  AND privilege_type <> 'SELECT'
ORDER BY table_name, privilege_type;

-- 3c. Verify column-level UPDATE grant on profiles is restricted strictly to display_name
SELECT
  table_name,
  column_name,
  privilege_type
FROM information_schema.column_privileges
WHERE table_schema = 'public'
  AND grantee = 'authenticated'
  AND table_name = 'profiles'
  AND privilege_type <> 'SELECT';

-- 4. Verify function security posture: SECURITY DEFINER + pinned search_path + zero PUBLIC/anon EXECUTE
SELECT
  n.nspname AS schema_name,
  p.proname AS function_name,
  p.prosecdef AS is_security_definer,
  p.proconfig AS function_config
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname IN ('public', 'mednexus_internal')
  AND p.prokind = 'f'
ORDER BY n.nspname, p.proname;

-- Expected: 0 rows (neither anon nor PUBLIC may execute any custom routine)
SELECT
  specific_schema,
  routine_name,
  grantee,
  privilege_type
FROM information_schema.routine_privileges
WHERE specific_schema IN ('public', 'mednexus_internal')
  AND grantee IN ('anon', 'PUBLIC')
ORDER BY specific_schema, routine_name, grantee;

-- 5. Verify baseline seed counts & idempotent INITIAL_STOCK ledger count
SELECT 'scenario_config' AS table_name, count(*) AS row_count FROM public.scenario_config
UNION ALL SELECT 'facilities', count(*) FROM public.facilities
UNION ALL SELECT 'medicines', count(*) FROM public.medicines
UNION ALL SELECT 'inventory_batches', count(*) FROM public.inventory_batches
UNION ALL SELECT 'inventory_policies', count(*) FROM public.inventory_policies
UNION ALL SELECT 'consumption_history', count(*) FROM public.consumption_history
UNION ALL SELECT 'incoming_shipments', count(*) FROM public.incoming_shipments
UNION ALL SELECT 'transport_estimates', count(*) FROM public.transport_estimates
UNION ALL SELECT 'emergency_requests', count(*) FROM public.emergency_requests
UNION ALL SELECT 'transfers', count(*) FROM public.transfers
UNION ALL SELECT 'inventory_movements_initial_seed', count(*) FROM public.inventory_movements WHERE movement_type = 'INITIAL_STOCK'
UNION ALL SELECT 'notifications', count(*) FROM public.notifications
UNION ALL SELECT 'audit_events', count(*) FROM public.audit_events
UNION ALL SELECT 'operational_events', count(*) FROM public.operational_events
ORDER BY table_name;
-- Expected inventory_movements_initial_seed = 22 even after rerunning seed.sql

-- 6. Verify every active RESERVED/DISPATCHED transfer has matching allocation sums
-- Expected: 0 rows (any mismatch indicates broken conservation)
SELECT
  t.id AS transfer_id,
  t.status,
  COALESCE(t.approved_units, t.requested_units) AS authorized_units,
  COALESCE(SUM(ta.allocated_units) FILTER (WHERE ta.allocation_state IN ('ACTIVE', 'DISPATCHED')), 0) AS active_or_dispatched_alloc_sum
FROM public.transfers t
LEFT JOIN public.transfer_allocations ta ON ta.transfer_id = t.id
WHERE t.status IN ('RESERVED', 'DISPATCHED')
GROUP BY t.id, t.status, t.approved_units, t.requested_units
HAVING COALESCE(t.approved_units, t.requested_units)
    <> COALESCE(SUM(ta.allocated_units) FILTER (WHERE ta.allocation_state IN ('ACTIVE', 'DISPATCHED')), 0);

-- 7. Verify 03:00 AM Signature Scenario Medicine X math (from authoritative batches + policies)
WITH medx_positions AS (
  SELECT
    f.id AS facility_id,
    f.name AS facility_name,
    COALESCE(SUM(CASE WHEN b.status = 'usable' THEN (b.quantity - b.reserved_quantity) ELSE 0 END), 0) AS available_usable_units,
    COALESCE(SUM(CASE WHEN b.status = 'expired' THEN b.quantity ELSE 0 END), 0) AS expired_units,
    COALESCE(SUM(CASE WHEN b.status = 'quarantined' THEN b.quantity ELSE 0 END), 0) AS quarantined_units,
    COALESCE(MAX(p.safety_stock_units), 0) AS safety_stock_units,
    COALESCE(MAX(p.immediate_requirement_units), 0) AS immediate_requirement_units
  FROM public.facilities f
  LEFT JOIN public.inventory_batches b
    ON b.facility_id = f.id AND b.medicine_id = 'med-x'
  LEFT JOIN public.inventory_policies p
    ON p.facility_id = f.id AND p.medicine_id = 'med-x'
  GROUP BY f.id, f.name
)
SELECT
  facility_id,
  facility_name,
  available_usable_units,
  safety_stock_units,
  immediate_requirement_units,
  GREATEST(immediate_requirement_units - available_usable_units, 0) AS emergency_deficit_units,
  GREATEST(available_usable_units - safety_stock_units, 0) AS eligible_transferable_surplus,
  expired_units,
  quarantined_units
FROM medx_positions
ORDER BY facility_id;
-- Expected baseline:
--   hosp-a-vashi:   available=10,  safety=20, req=50, deficit=40, surplus=0,  expired=6, quarantined=0
--   hosp-b-nerul:   available=80,  safety=20, req=20, deficit=0,  surplus=60, expired=0, quarantined=0
--   hosp-c-airoli:  available=30,  safety=15, req=15, deficit=0,  surplus=15, expired=0, quarantined=10
--   hosp-d-belapur: available=100, safety=20, req=20, deficit=0,  surplus=80, expired=0, quarantined=0
--   hosp-e-kopar:   available=15,  safety=15, req=15, deficit=0,  surplus=0,  expired=0, quarantined=0

-- 8. Verify inventory conservation across Medicine X (usable physical + in_transit_units)
SELECT
  SUM(b.quantity) FILTER (WHERE b.status = 'usable') AS total_usable_physical_medx,
  COALESCE((SELECT SUM(t.in_transit_units) FROM public.transfers t WHERE t.medicine_id = 'med-x'), 0) AS total_in_transit_medx,
  SUM(b.quantity) FILTER (WHERE b.status = 'usable')
    + COALESCE((SELECT SUM(t.in_transit_units) FROM public.transfers t WHERE t.medicine_id = 'med-x'), 0) AS conserved_usable_medx
FROM public.inventory_batches b
WHERE b.medicine_id = 'med-x';
-- Expected baseline: 237 usable physical + 0 in_transit = 237 conserved usable units
