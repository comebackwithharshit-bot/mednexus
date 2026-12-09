-- ============================================================================
-- MEDNEXUS — Security, Grants, RBAC Helpers & Row Level Security (RLS)
-- Execute Order: 2 of 4 (after schema.sql, before functions.sql & seed.sql)
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Schema & Default Privilege Hardening (Reset PUBLIC, anon, authenticated)
-- ----------------------------------------------------------------------------
REVOKE ALL ON TABLE
  public.scenario_config,
  public.facilities,
  public.profiles,
  public.facility_memberships,
  public.medicines,
  public.emergency_requests,
  public.transfers,
  public.inventory_batches,
  public.transfer_allocations,
  public.inventory_policies,
  public.consumption_history,
  public.incoming_shipments,
  public.transport_estimates,
  public.inventory_movements,
  public.notifications,
  public.notification_reads,
  public.audit_events,
  public.operational_events
FROM PUBLIC, anon, authenticated;
REVOKE ALL ON SCHEMA mednexus_internal FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA mednexus_internal FROM PUBLIC, anon, authenticated;

GRANT USAGE ON SCHEMA public TO authenticated;
GRANT USAGE ON SCHEMA mednexus_internal TO authenticated;

-- Note: service_role retains Supabase administrative bypass for seeding/migrations.
-- Anonymous (anon) role receives NO direct table read or write access to operational tables.

-- ----------------------------------------------------------------------------
-- 2. Auth User -> Profile Bootstrap Trigger (Zero Self-Assigned Privileges)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION mednexus_internal.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_display TEXT;
BEGIN
  v_display := COALESCE(
    NULLIF(btrim(NEW.raw_user_meta_data ->> 'display_name'), ''),
    NULLIF(btrim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''),
    'Hospital Staff'
  );

  INSERT INTO public.profiles (id, display_name, account_status)
  VALUES (NEW.id, v_display, 'active')
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_mednexus_auth_user_created ON auth.users;
CREATE TRIGGER on_mednexus_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION mednexus_internal.handle_new_user();

-- ----------------------------------------------------------------------------
-- 3. Privileged Authorization Helpers (Outside Exposed API Schema)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION mednexus_internal.is_active_user()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = (SELECT auth.uid())
      AND p.account_status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION mednexus_internal.has_any_active_membership()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.facility_memberships m
    JOIN public.profiles p ON p.id = m.user_id
    WHERE m.user_id = (SELECT auth.uid())
      AND m.status = 'active'
      AND p.account_status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION mednexus_internal.is_network_coordinator()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.facility_memberships m
    JOIN public.profiles p ON p.id = m.user_id
    WHERE m.user_id = (SELECT auth.uid())
      AND m.status = 'active'
      AND m.role = 'network_coordinator'
      AND p.account_status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION mednexus_internal.has_facility_role(
  p_facility_id TEXT,
  p_roles TEXT[],
  p_allow_network_coordinator BOOLEAN DEFAULT TRUE
)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.facility_memberships m
    JOIN public.profiles p ON p.id = m.user_id
    WHERE m.user_id = (SELECT auth.uid())
      AND m.status = 'active'
      AND p.account_status = 'active'
      AND (
        (m.facility_id = p_facility_id AND m.role = ANY(p_roles))
        OR (p_allow_network_coordinator AND m.role = 'network_coordinator')
      )
  );
$$;

CREATE OR REPLACE FUNCTION mednexus_internal.current_actor_name()
RETURNS TEXT
LANGUAGE sql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
STABLE
AS $$
  SELECT COALESCE(
    (
      SELECT p.display_name
      FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
      LIMIT 1
    ),
    'Authenticated Operator'
  );
$$;

CREATE OR REPLACE FUNCTION mednexus_internal.can_access_notification(
  p_notification_id TEXT
)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.notifications n
    WHERE n.id = p_notification_id
      AND mednexus_internal.has_any_active_membership()
      AND (
        n.facility_id IS NULL
        OR mednexus_internal.has_facility_role(
          n.facility_id,
          ARRAY['inventory_manager', 'approver', 'network_coordinator', 'viewer'],
          TRUE
        )
      )
  );
$$;

REVOKE ALL ON FUNCTION mednexus_internal.set_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION mednexus_internal.prevent_ledger_mutation() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION mednexus_internal.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION mednexus_internal.is_active_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION mednexus_internal.has_any_active_membership() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION mednexus_internal.is_network_coordinator() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION mednexus_internal.has_facility_role(TEXT, TEXT[], BOOLEAN) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION mednexus_internal.can_access_notification(TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION mednexus_internal.current_actor_name() FROM PUBLIC, anon, authenticated;

-- Grant EXECUTE to authenticated strictly on predicates evaluated directly by RLS policies
GRANT EXECUTE ON FUNCTION mednexus_internal.has_any_active_membership() TO authenticated;
GRANT EXECUTE ON FUNCTION mednexus_internal.is_network_coordinator() TO authenticated;
GRANT EXECUTE ON FUNCTION mednexus_internal.has_facility_role(TEXT, TEXT[], BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION mednexus_internal.can_access_notification(TEXT) TO authenticated;

-- ----------------------------------------------------------------------------
-- 4. Explicit Table Grants (Least Privilege)
-- ----------------------------------------------------------------------------
-- All critical mutations on medicines, inventory_batches, transfers,
-- transfer_allocations, inventory_movements, and audit_events are denied via
-- direct table DML and forced through audited transactional RPC functions.

GRANT SELECT ON
  public.scenario_config,
  public.facilities,
  public.medicines,
  public.inventory_batches,
  public.inventory_policies,
  public.consumption_history,
  public.incoming_shipments,
  public.transport_estimates,
  public.emergency_requests,
  public.transfers,
  public.transfer_allocations,
  public.inventory_movements,
  public.notifications,
  public.audit_events,
  public.operational_events,
  public.facility_memberships
TO authenticated;

GRANT SELECT ON public.profiles TO authenticated;
GRANT UPDATE (display_name) ON public.profiles TO authenticated;

GRANT SELECT, INSERT, DELETE ON public.notification_reads TO authenticated;
GRANT INSERT, UPDATE ON public.operational_events TO authenticated;

-- ----------------------------------------------------------------------------
-- 5. Enable Row Level Security on Every Public Table
-- ----------------------------------------------------------------------------
ALTER TABLE public.scenario_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facility_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medicines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consumption_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incoming_shipments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transport_estimates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.emergency_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transfer_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_reads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.operational_events ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 6. RLS Policies
-- ----------------------------------------------------------------------------

-- Profiles: read self or coordinator; update own display_name only (status locked)
DROP POLICY IF EXISTS profiles_select ON public.profiles;
CREATE POLICY profiles_select ON public.profiles
  FOR SELECT TO authenticated
  USING (
    id = (SELECT auth.uid())
    OR mednexus_internal.is_network_coordinator()
  );

DROP POLICY IF EXISTS profiles_update_self ON public.profiles;
CREATE POLICY profiles_update_self ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()))
  WITH CHECK (id = (SELECT auth.uid()));

-- Facility Memberships: users view own memberships; coordinators view all;
-- self-assignment / direct privilege mutation blocked (no INSERT/UPDATE/DELETE grant).
DROP POLICY IF EXISTS memberships_select ON public.facility_memberships;
CREATE POLICY memberships_select ON public.facility_memberships
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR mednexus_internal.is_network_coordinator()
  );

-- Network reference & shared coordination reads: restricted strictly to active members
DROP POLICY IF EXISTS scenario_config_select ON public.scenario_config;
CREATE POLICY scenario_config_select ON public.scenario_config
  FOR SELECT TO authenticated
  USING (mednexus_internal.has_any_active_membership());

DROP POLICY IF EXISTS facilities_select ON public.facilities;
CREATE POLICY facilities_select ON public.facilities
  FOR SELECT TO authenticated
  USING (mednexus_internal.has_any_active_membership());

DROP POLICY IF EXISTS medicines_select ON public.medicines;
CREATE POLICY medicines_select ON public.medicines
  FOR SELECT TO authenticated
  USING (mednexus_internal.has_any_active_membership());

DROP POLICY IF EXISTS transport_estimates_select ON public.transport_estimates;
CREATE POLICY transport_estimates_select ON public.transport_estimates
  FOR SELECT TO authenticated
  USING (mednexus_internal.has_any_active_membership());

DROP POLICY IF EXISTS inventory_batches_select ON public.inventory_batches;
CREATE POLICY inventory_batches_select ON public.inventory_batches
  FOR SELECT TO authenticated
  USING (mednexus_internal.has_any_active_membership());

DROP POLICY IF EXISTS inventory_policies_select ON public.inventory_policies;
CREATE POLICY inventory_policies_select ON public.inventory_policies
  FOR SELECT TO authenticated
  USING (mednexus_internal.has_any_active_membership());

DROP POLICY IF EXISTS consumption_history_select ON public.consumption_history;
CREATE POLICY consumption_history_select ON public.consumption_history
  FOR SELECT TO authenticated
  USING (mednexus_internal.has_any_active_membership());

DROP POLICY IF EXISTS incoming_shipments_select ON public.incoming_shipments;
CREATE POLICY incoming_shipments_select ON public.incoming_shipments
  FOR SELECT TO authenticated
  USING (mednexus_internal.has_any_active_membership());

-- Operational Coordination Reads (Facility-scoped or Network Coordinator)
DROP POLICY IF EXISTS emergency_requests_select ON public.emergency_requests;
CREATE POLICY emergency_requests_select ON public.emergency_requests
  FOR SELECT TO authenticated
  USING (
    mednexus_internal.has_any_active_membership()
  );

DROP POLICY IF EXISTS transfers_select ON public.transfers;
CREATE POLICY transfers_select ON public.transfers
  FOR SELECT TO authenticated
  USING (
    mednexus_internal.has_facility_role(
      from_facility_id,
      ARRAY['inventory_manager', 'approver', 'network_coordinator', 'viewer'],
      TRUE
    )
    OR mednexus_internal.has_facility_role(
      to_facility_id,
      ARRAY['inventory_manager', 'approver', 'network_coordinator', 'viewer'],
      TRUE
    )
  );

DROP POLICY IF EXISTS transfer_allocations_select ON public.transfer_allocations;
CREATE POLICY transfer_allocations_select ON public.transfer_allocations
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.transfers t
      WHERE t.id = transfer_allocations.transfer_id
        AND (
          mednexus_internal.has_facility_role(
            t.from_facility_id,
            ARRAY['inventory_manager', 'approver', 'network_coordinator', 'viewer'],
            TRUE
          )
          OR mednexus_internal.has_facility_role(
            t.to_facility_id,
            ARRAY['inventory_manager', 'approver', 'network_coordinator', 'viewer'],
            TRUE
          )
        )
    )
  );

DROP POLICY IF EXISTS inventory_movements_select ON public.inventory_movements;
CREATE POLICY inventory_movements_select ON public.inventory_movements
  FOR SELECT TO authenticated
  USING (
    mednexus_internal.has_facility_role(
      facility_id,
      ARRAY['inventory_manager', 'approver', 'network_coordinator', 'viewer'],
      TRUE
    )
  );

DROP POLICY IF EXISTS audit_events_select ON public.audit_events;
CREATE POLICY audit_events_select ON public.audit_events
  FOR SELECT TO authenticated
  USING (
    mednexus_internal.has_any_active_membership()
    AND (
      facility_id IS NULL
      OR mednexus_internal.has_facility_role(
        facility_id,
        ARRAY['inventory_manager', 'approver', 'network_coordinator', 'viewer'],
        TRUE
      )
    )
  );

-- Notifications & Per-User Read Tracking
DROP POLICY IF EXISTS notifications_select ON public.notifications;
CREATE POLICY notifications_select ON public.notifications
  FOR SELECT TO authenticated
  USING (
    mednexus_internal.has_any_active_membership()
    AND (
      facility_id IS NULL
      OR mednexus_internal.has_facility_role(
        facility_id,
        ARRAY['inventory_manager', 'approver', 'network_coordinator', 'viewer'],
        TRUE
      )
    )
  );

DROP POLICY IF EXISTS notification_reads_select ON public.notification_reads;
CREATE POLICY notification_reads_select ON public.notification_reads
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    AND mednexus_internal.can_access_notification(notification_id)
  );

DROP POLICY IF EXISTS notification_reads_insert ON public.notification_reads;
CREATE POLICY notification_reads_insert ON public.notification_reads
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND mednexus_internal.can_access_notification(notification_id)
  );

DROP POLICY IF EXISTS notification_reads_delete ON public.notification_reads;
CREATE POLICY notification_reads_delete ON public.notification_reads
  FOR DELETE TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    AND mednexus_internal.can_access_notification(notification_id)
  );

-- Operational Calendar Events
DROP POLICY IF EXISTS operational_events_select ON public.operational_events;
CREATE POLICY operational_events_select ON public.operational_events
  FOR SELECT TO authenticated
  USING (
    mednexus_internal.has_facility_role(
      facility_id,
      ARRAY['inventory_manager', 'approver', 'network_coordinator', 'viewer'],
      TRUE
    )
  );

DROP POLICY IF EXISTS operational_events_insert ON public.operational_events;
CREATE POLICY operational_events_insert ON public.operational_events
  FOR INSERT TO authenticated
  WITH CHECK (
    mednexus_internal.has_facility_role(
      facility_id,
      ARRAY['inventory_manager', 'approver', 'network_coordinator'],
      TRUE
    )
  );

DROP POLICY IF EXISTS operational_events_update ON public.operational_events;
CREATE POLICY operational_events_update ON public.operational_events
  FOR UPDATE TO authenticated
  USING (
    mednexus_internal.has_facility_role(
      facility_id,
      ARRAY['inventory_manager', 'approver', 'network_coordinator'],
      TRUE
    )
  )
  WITH CHECK (
    mednexus_internal.has_facility_role(
      facility_id,
      ARRAY['inventory_manager', 'approver', 'network_coordinator'],
      TRUE
    )
  );

COMMIT;
