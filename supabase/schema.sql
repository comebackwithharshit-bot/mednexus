-- ============================================================================
-- MEDNEXUS — PostgreSQL 17 Schema Definition (Phase 1: Database Foundation)
-- Target: Supabase Project (axruajknginmufigkzql)
-- Execute Order: 1 of 4 (schema.sql -> security.sql -> functions.sql -> seed.sql)
-- ============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Non-exposed schema for privileged RLS helpers and append-only audit guards
CREATE SCHEMA IF NOT EXISTS mednexus_internal;

-- Shared updated_at trigger function
CREATE OR REPLACE FUNCTION mednexus_internal.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- Append-only guard for immutable ledger and audit tables
CREATE OR REPLACE FUNCTION mednexus_internal.prevent_ledger_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  RAISE EXCEPTION 'Table %.% is append-only; historical records cannot be modified or deleted.',
    TG_TABLE_SCHEMA, TG_TABLE_NAME
    USING ERRCODE = '42501';
END;
$$;

-- ----------------------------------------------------------------------------
-- 1. Scenario & Simulation Clock Configuration
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.scenario_config (
  id TEXT PRIMARY KEY,
  simulation_clock_iso TIMESTAMPTZ NOT NULL,
  simulation_label TEXT NOT NULL,
  default_delivery_deadline_minutes INTEGER NOT NULL DEFAULT 60
    CHECK (default_delivery_deadline_minutes > 0),
  is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_scenario_config_updated ON public.scenario_config;
CREATE TRIGGER trg_scenario_config_updated
  BEFORE UPDATE ON public.scenario_config
  FOR EACH ROW EXECUTE FUNCTION mednexus_internal.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. Facilities (Five Fictional Navi Mumbai Hospital Nodes)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.facilities (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  zone TEXT NOT NULL,
  svg_x INTEGER NOT NULL,
  svg_y INTEGER NOT NULL,
  simulated_lat DOUBLE PRECISION NOT NULL,
  simulated_lng DOUBLE PRECISION NOT NULL,
  storage_capabilities TEXT[] NOT NULL
    CHECK (
      cardinality(storage_capabilities) >= 1
      AND storage_capabilities <@ ARRAY['ambient', 'refrigerated', 'controlled']::TEXT[]
    ),
  pharmacy_desk_phone TEXT NOT NULL,
  coordinator_name TEXT NOT NULL,
  extension TEXT NOT NULL,
  operational_metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
  is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_facilities_updated ON public.facilities;
CREATE TRIGGER trg_facilities_updated
  BEFORE UPDATE ON public.facilities
  FOR EACH ROW EXECUTE FUNCTION mednexus_internal.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. Application Profiles (Linked strictly to auth.users; zero credentials)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL CHECK (char_length(btrim(display_name)) > 0),
  account_status TEXT NOT NULL DEFAULT 'active'
    CHECK (account_status IN ('active', 'suspended', 'pending')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_profiles_updated ON public.profiles;
CREATE TRIGGER trg_profiles_updated
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION mednexus_internal.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. Facility Memberships (Authoritative RBAC authorization source)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.facility_memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  facility_id TEXT NOT NULL REFERENCES public.facilities(id) ON DELETE CASCADE,
  role TEXT NOT NULL
    CHECK (role IN ('inventory_manager', 'approver', 'network_coordinator', 'viewer')),
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'revoked', 'pending')),
  granted_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, facility_id)
);

CREATE INDEX IF NOT EXISTS idx_memberships_user_active
  ON public.facility_memberships (user_id, facility_id)
  WHERE status = 'active';

DROP TRIGGER IF EXISTS trg_facility_memberships_updated ON public.facility_memberships;
CREATE TRIGGER trg_facility_memberships_updated
  BEFORE UPDATE ON public.facility_memberships
  FOR EACH ROW EXECUTE FUNCTION mednexus_internal.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. Medicines (Canonical Catalogue & Digital Medicine Passport Identity)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.medicines (
  id TEXT PRIMARY KEY,
  sku_code TEXT NOT NULL,
  name TEXT NOT NULL CHECK (char_length(btrim(name)) > 0),
  generic_name TEXT NOT NULL CHECK (char_length(btrim(generic_name)) > 0),
  strength TEXT NOT NULL CHECK (char_length(btrim(strength)) > 0),
  formulation TEXT NOT NULL CHECK (char_length(btrim(formulation)) > 0),
  unit TEXT NOT NULL
    CHECK (unit IN ('vial', 'ampoule', 'tablet', 'bottle', 'bag', 'unit')),
  storage_requirement TEXT NOT NULL
    CHECK (storage_requirement IN ('ambient', 'refrigerated', 'controlled')),
  criticality_tier TEXT NOT NULL
    CHECK (criticality_tier IN ('life_saving', 'essential', 'standard')),
  category TEXT,
  min_shelf_life_days_for_transfer INTEGER NOT NULL DEFAULT 14
    CHECK (min_shelf_life_days_for_transfer >= 0),
  is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_medicines_sku_upper
  ON public.medicines (upper(sku_code));

-- Enforce strict identity compatibility: strength/formulation/unit differentiate items
CREATE UNIQUE INDEX IF NOT EXISTS uq_medicines_identity_tuple
  ON public.medicines (lower(name), lower(strength), lower(formulation), unit);

DROP TRIGGER IF EXISTS trg_medicines_updated ON public.medicines;
CREATE TRIGGER trg_medicines_updated
  BEFORE UPDATE ON public.medicines
  FOR EACH ROW EXECUTE FUNCTION mednexus_internal.set_updated_at();

-- ----------------------------------------------------------------------------
-- 6. Emergency Requests
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.emergency_requests (
  id TEXT PRIMARY KEY DEFAULT ('req-' || gen_random_uuid()::TEXT),
  facility_id TEXT NOT NULL REFERENCES public.facilities(id) ON DELETE RESTRICT,
  medicine_id TEXT NOT NULL REFERENCES public.medicines(id) ON DELETE RESTRICT,
  requested_units INTEGER NOT NULL CHECK (requested_units > 0),
  delivery_deadline_minutes INTEGER NOT NULL DEFAULT 60
    CHECK (delivery_deadline_minutes > 0),
  status TEXT NOT NULL DEFAULT 'OPEN'
    CHECK (status IN ('OPEN', 'IN_PROGRESS', 'FULFILLED', 'CANCELLED')),
  requested_by UUID REFERENCES auth.users(id),
  requested_by_name TEXT NOT NULL DEFAULT 'Coordinator',
  notes TEXT,
  is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_emergency_requests_fac_med_status
  ON public.emergency_requests (facility_id, medicine_id, status);

DROP TRIGGER IF EXISTS trg_emergency_requests_updated ON public.emergency_requests;
CREATE TRIGGER trg_emergency_requests_updated
  BEFORE UPDATE ON public.emergency_requests
  FOR EACH ROW EXECUTE FUNCTION mednexus_internal.set_updated_at();

-- ----------------------------------------------------------------------------
-- 7. Transfers (Human-Authorized Redistribution State Machine)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.transfers (
  id TEXT PRIMARY KEY DEFAULT ('tr-' || gen_random_uuid()::TEXT),
  emergency_request_id TEXT REFERENCES public.emergency_requests(id) ON DELETE SET NULL,
  medicine_id TEXT NOT NULL REFERENCES public.medicines(id) ON DELETE RESTRICT,
  from_facility_id TEXT NOT NULL REFERENCES public.facilities(id) ON DELETE RESTRICT,
  to_facility_id TEXT NOT NULL REFERENCES public.facilities(id) ON DELETE RESTRICT,
  requested_units INTEGER NOT NULL CHECK (requested_units > 0),
  approved_units INTEGER CHECK (approved_units IS NULL OR approved_units > 0),
  in_transit_units INTEGER NOT NULL DEFAULT 0 CHECK (in_transit_units >= 0),
  status TEXT NOT NULL
    CHECK (
      status IN (
        'PROPOSED',
        'APPROVED',
        'RESERVED',
        'DISPATCHED',
        'RECEIVED',
        'RECONCILED',
        'REJECTED',
        'CANCELLED'
      )
    ),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  proposed_at_iso TIMESTAMPTZ NOT NULL DEFAULT now(),
  proposed_by_name TEXT NOT NULL,
  proposed_by_user_id UUID REFERENCES auth.users(id),
  approved_by_name TEXT,
  approved_by_user_id UUID REFERENCES auth.users(id),
  approved_at_iso TIMESTAMPTZ,
  reserved_at_iso TIMESTAMPTZ,
  dispatched_at_iso TIMESTAMPTZ,
  received_at_iso TIMESTAMPTZ,
  reconciled_at_iso TIMESTAMPTZ,
  closed_by_name TEXT,
  closed_by_user_id UUID REFERENCES auth.users(id),
  closed_at_iso TIMESTAMPTZ,
  closure_reason TEXT,
  simulated_eta_minutes INTEGER CHECK (simulated_eta_minutes IS NULL OR simulated_eta_minutes >= 0),
  idempotency_key TEXT,
  idempotency_fingerprint TEXT,
  is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (from_facility_id <> to_facility_id),
  CHECK (
    (status = 'DISPATCHED' AND in_transit_units = COALESCE(approved_units, requested_units))
    OR (status <> 'DISPATCHED' AND in_transit_units = 0)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_transfers_actor_idempotency
  ON public.transfers (proposed_by_user_id, idempotency_key)
  WHERE proposed_by_user_id IS NOT NULL AND idempotency_key IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_transfers_seed_idempotency
  ON public.transfers (idempotency_key)
  WHERE proposed_by_user_id IS NULL AND idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_transfers_status
  ON public.transfers (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_transfers_facilities_med
  ON public.transfers (from_facility_id, to_facility_id, medicine_id);

DROP TRIGGER IF EXISTS trg_transfers_updated ON public.transfers;
CREATE TRIGGER trg_transfers_updated
  BEFORE UPDATE ON public.transfers
  FOR EACH ROW EXECUTE FUNCTION mednexus_internal.set_updated_at();

-- ----------------------------------------------------------------------------
-- 8. Inventory Batches (Authoritative Physical & Reserved Facility Stock)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.inventory_batches (
  id TEXT PRIMARY KEY DEFAULT ('batch-' || gen_random_uuid()::TEXT),
  facility_id TEXT NOT NULL REFERENCES public.facilities(id) ON DELETE RESTRICT,
  medicine_id TEXT NOT NULL REFERENCES public.medicines(id) ON DELETE RESTRICT,
  lot_number TEXT NOT NULL CHECK (char_length(btrim(lot_number)) > 0),
  quantity INTEGER NOT NULL CHECK (quantity >= 0),
  reserved_quantity INTEGER NOT NULL DEFAULT 0
    CHECK (reserved_quantity >= 0 AND reserved_quantity <= quantity),
  expiry_date_iso TIMESTAMPTZ NOT NULL,
  storage_type TEXT NOT NULL
    CHECK (storage_type IN ('ambient', 'refrigerated', 'controlled')),
  status TEXT NOT NULL
    CHECK (status IN ('usable', 'quarantined', 'expired')),
  received_at_iso TIMESTAMPTZ NOT NULL DEFAULT now(),
  supplier_reference TEXT,
  source_transfer_id TEXT REFERENCES public.transfers(id) ON DELETE SET NULL,
  is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_batches_fac_med_lot_upper
  ON public.inventory_batches (facility_id, medicine_id, upper(lot_number));

CREATE INDEX IF NOT EXISTS idx_batches_fac_med
  ON public.inventory_batches (facility_id, medicine_id);

CREATE INDEX IF NOT EXISTS idx_batches_expiry
  ON public.inventory_batches (expiry_date_iso ASC)
  WHERE status = 'usable';

DROP TRIGGER IF EXISTS trg_inventory_batches_updated ON public.inventory_batches;
CREATE TRIGGER trg_inventory_batches_updated
  BEFORE UPDATE ON public.inventory_batches
  FOR EACH ROW EXECUTE FUNCTION mednexus_internal.set_updated_at();

-- ----------------------------------------------------------------------------
-- 9. Transfer Allocations (Authoritative Batch-Level Reservation Traceability)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.transfer_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transfer_id TEXT NOT NULL REFERENCES public.transfers(id) ON DELETE CASCADE,
  batch_id TEXT NOT NULL REFERENCES public.inventory_batches(id) ON DELETE RESTRICT,
  lot_number TEXT NOT NULL,
  expiry_date_iso TIMESTAMPTZ NOT NULL,
  allocated_units INTEGER NOT NULL CHECK (allocated_units > 0),
  allocation_state TEXT NOT NULL
    CHECK (allocation_state IN ('ACTIVE', 'DISPATCHED', 'RECEIVED', 'RELEASED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (transfer_id, batch_id)
);

CREATE INDEX IF NOT EXISTS idx_transfer_allocations_transfer
  ON public.transfer_allocations (transfer_id, allocation_state);

DROP TRIGGER IF EXISTS trg_transfer_allocations_updated ON public.transfer_allocations;
CREATE TRIGGER trg_transfer_allocations_updated
  BEFORE UPDATE ON public.transfer_allocations
  FOR EACH ROW EXECUTE FUNCTION mednexus_internal.set_updated_at();

-- ----------------------------------------------------------------------------
-- 10. Inventory Policies (Facility-Medicine Protection & Lead Times)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.inventory_policies (
  facility_id TEXT NOT NULL REFERENCES public.facilities(id) ON DELETE CASCADE,
  medicine_id TEXT NOT NULL REFERENCES public.medicines(id) ON DELETE CASCADE,
  safety_stock_units INTEGER NOT NULL DEFAULT 0 CHECK (safety_stock_units >= 0),
  immediate_requirement_units INTEGER NOT NULL DEFAULT 0
    CHECK (immediate_requirement_units >= 0),
  reorder_threshold_units INTEGER
    CHECK (reorder_threshold_units IS NULL OR reorder_threshold_units >= 0),
  supplier_lead_time_days INTEGER NOT NULL DEFAULT 2
    CHECK (supplier_lead_time_days >= 0),
  planning_period_days INTEGER NOT NULL DEFAULT 7
    CHECK (planning_period_days >= 1),
  min_remaining_shelf_life_days INTEGER
    CHECK (min_remaining_shelf_life_days IS NULL OR min_remaining_shelf_life_days >= 0),
  is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (facility_id, medicine_id)
);

DROP TRIGGER IF EXISTS trg_inventory_policies_updated ON public.inventory_policies;
CREATE TRIGGER trg_inventory_policies_updated
  BEFORE UPDATE ON public.inventory_policies
  FOR EACH ROW EXECUTE FUNCTION mednexus_internal.set_updated_at();

-- ----------------------------------------------------------------------------
-- 11. Consumption History (Daily Burn Records)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.consumption_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id TEXT NOT NULL REFERENCES public.facilities(id) ON DELETE CASCADE,
  medicine_id TEXT NOT NULL REFERENCES public.medicines(id) ON DELETE CASCADE,
  consumption_date DATE NOT NULL,
  units_consumed INTEGER NOT NULL CHECK (units_consumed >= 0),
  lookback_window_days INTEGER NOT NULL DEFAULT 7 CHECK (lookback_window_days >= 1),
  is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (facility_id, medicine_id, consumption_date)
);

CREATE INDEX IF NOT EXISTS idx_consumption_fac_med_date
  ON public.consumption_history (facility_id, medicine_id, consumption_date DESC);

-- ----------------------------------------------------------------------------
-- 12. Incoming Shipments
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.incoming_shipments (
  id TEXT PRIMARY KEY DEFAULT ('ship-' || gen_random_uuid()::TEXT),
  facility_id TEXT NOT NULL REFERENCES public.facilities(id) ON DELETE RESTRICT,
  medicine_id TEXT NOT NULL REFERENCES public.medicines(id) ON DELETE RESTRICT,
  supplier_name TEXT NOT NULL,
  supplier_reference TEXT,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  expected_arrival_iso TIMESTAMPTZ NOT NULL,
  confidence TEXT NOT NULL CHECK (confidence IN ('confirmed', 'uncertain')),
  status TEXT NOT NULL CHECK (status IN ('scheduled', 'in_transit', 'delayed', 'received')),
  received_batch_id TEXT REFERENCES public.inventory_batches(id) ON DELETE SET NULL,
  received_at TIMESTAMPTZ,
  received_by UUID REFERENCES auth.users(id),
  is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_incoming_shipments_fac_med
  ON public.incoming_shipments (facility_id, medicine_id, status);

DROP TRIGGER IF EXISTS trg_incoming_shipments_updated ON public.incoming_shipments;
CREATE TRIGGER trg_incoming_shipments_updated
  BEFORE UPDATE ON public.incoming_shipments
  FOR EACH ROW EXECUTE FUNCTION mednexus_internal.set_updated_at();

-- ----------------------------------------------------------------------------
-- 13. Simulated Transport Estimates
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.transport_estimates (
  from_facility_id TEXT NOT NULL REFERENCES public.facilities(id) ON DELETE CASCADE,
  to_facility_id TEXT NOT NULL REFERENCES public.facilities(id) ON DELETE CASCADE,
  simulated_transit_minutes INTEGER NOT NULL CHECK (simulated_transit_minutes > 0),
  approval_and_prep_minutes INTEGER NOT NULL DEFAULT 5
    CHECK (approval_and_prep_minutes >= 0),
  distance_km NUMERIC(6, 2) NOT NULL CHECK (distance_km >= 0),
  disclaimer TEXT NOT NULL,
  is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (from_facility_id, to_facility_id),
  CHECK (from_facility_id <> to_facility_id)
);

-- ----------------------------------------------------------------------------
-- 14. Inventory Movements (Append-Only Traceable Stock Ledger)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.inventory_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id TEXT NOT NULL REFERENCES public.facilities(id) ON DELETE RESTRICT,
  medicine_id TEXT NOT NULL REFERENCES public.medicines(id) ON DELETE RESTRICT,
  batch_id TEXT NOT NULL REFERENCES public.inventory_batches(id) ON DELETE RESTRICT,
  movement_type TEXT NOT NULL
    CHECK (
      movement_type IN (
        'INITIAL_STOCK',
        'SUPPLIER_RECEIPT',
        'RESERVATION_HOLD',
        'RESERVATION_RELEASE',
        'TRANSFER_DISPATCH_OUT',
        'TRANSFER_RECEIPT_IN',
        'EXPIRY_QUARANTINE_ADJUSTMENT'
      )
    ),
  quantity_delta INTEGER NOT NULL,
  reserved_delta INTEGER NOT NULL DEFAULT 0,
  related_transfer_id TEXT REFERENCES public.transfers(id) ON DELETE SET NULL,
  related_shipment_id TEXT REFERENCES public.incoming_shipments(id) ON DELETE SET NULL,
  idempotency_key TEXT,
  actor_user_id UUID REFERENCES auth.users(id),
  actor_name TEXT NOT NULL,
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_inventory_movements_actor_idempotency
  ON public.inventory_movements (actor_user_id, facility_id, idempotency_key)
  WHERE actor_user_id IS NOT NULL AND idempotency_key IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_inventory_movements_seed_idempotency
  ON public.inventory_movements (idempotency_key)
  WHERE actor_user_id IS NULL AND idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_movements_fac_med_time
  ON public.inventory_movements (facility_id, medicine_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_inventory_movements_immutable ON public.inventory_movements;
CREATE TRIGGER trg_inventory_movements_immutable
  BEFORE UPDATE OR DELETE ON public.inventory_movements
  FOR EACH ROW EXECUTE FUNCTION mednexus_internal.prevent_ledger_mutation();

-- ----------------------------------------------------------------------------
-- 15. Operational Notifications & Per-User Read State
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notifications (
  id TEXT PRIMARY KEY DEFAULT ('notif-' || gen_random_uuid()::TEXT),
  dedupe_key TEXT NOT NULL UNIQUE,
  facility_id TEXT REFERENCES public.facilities(id) ON DELETE CASCADE,
  medicine_id TEXT REFERENCES public.medicines(id) ON DELETE CASCADE,
  severity TEXT NOT NULL CHECK (severity IN ('critical', 'warning', 'info')),
  category TEXT NOT NULL
    CHECK (
      category IN (
        'critical_shortage',
        'upcoming_shortage',
        'expiring_batch',
        'eligible_surplus',
        'transfer_update',
        'supply_delay',
        'procurement_recommendation'
      )
    ),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  recommended_action TEXT,
  related_entity_type TEXT,
  related_entity_id TEXT,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_active
  ON public.notifications (severity, created_at DESC)
  WHERE resolved_at IS NULL;

DROP TRIGGER IF EXISTS trg_notifications_updated ON public.notifications;
CREATE TRIGGER trg_notifications_updated
  BEFORE UPDATE ON public.notifications
  FOR EACH ROW EXECUTE FUNCTION mednexus_internal.set_updated_at();

CREATE TABLE IF NOT EXISTS public.notification_reads (
  notification_id TEXT NOT NULL REFERENCES public.notifications(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  read_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (notification_id, user_id)
);

-- ----------------------------------------------------------------------------
-- 16. Audit Events (Immutable Operational & Authorization Trail)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_events (
  id TEXT PRIMARY KEY DEFAULT ('audit-' || gen_random_uuid()::TEXT),
  timestamp_iso TIMESTAMPTZ NOT NULL DEFAULT now(),
  actor_user_id UUID REFERENCES auth.users(id),
  actor_name TEXT NOT NULL,
  facility_id TEXT REFERENCES public.facilities(id) ON DELETE RESTRICT,
  action TEXT NOT NULL
    CHECK (
      action IN (
        'TRANSFER_PROPOSED',
        'TRANSFER_APPROVED',
        'STOCK_RESERVED',
        'TRANSFER_DISPATCHED',
        'TRANSFER_RECEIVED',
        'INVENTORY_RECONCILED',
        'TRANSFER_REJECTED',
        'TRANSFER_CANCELLED',
        'MEDICINE_ADDED',
        'STOCK_RECEIVED',
        'EMERGENCY_REQUEST_CREATED',
        'MEMBERSHIP_CHANGED'
      )
    ),
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  transfer_id TEXT,
  from_status TEXT,
  to_status TEXT,
  medicine_id TEXT REFERENCES public.medicines(id) ON DELETE RESTRICT,
  units INTEGER NOT NULL DEFAULT 0 CHECK (units >= 0),
  before_state JSONB,
  after_state JSONB,
  note TEXT NOT NULL,
  is_simulated BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE INDEX IF NOT EXISTS idx_audit_events_time
  ON public.audit_events (timestamp_iso DESC);

CREATE INDEX IF NOT EXISTS idx_audit_events_transfer
  ON public.audit_events (transfer_id)
  WHERE transfer_id IS NOT NULL;

DROP TRIGGER IF EXISTS trg_audit_events_immutable ON public.audit_events;
CREATE TRIGGER trg_audit_events_immutable
  BEFORE UPDATE OR DELETE ON public.audit_events
  FOR EACH ROW EXECUTE FUNCTION mednexus_internal.prevent_ledger_mutation();

-- ----------------------------------------------------------------------------
-- 17. Operational Events (Manual Scheduled Calendar Entries)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.operational_events (
  id TEXT PRIMARY KEY DEFAULT ('ev-' || gen_random_uuid()::TEXT),
  facility_id TEXT NOT NULL REFERENCES public.facilities(id) ON DELETE CASCADE,
  medicine_id TEXT REFERENCES public.medicines(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL
    CHECK (
      event_type IN (
        'scheduled_delivery',
        'procurement_review',
        'transfer_milestone',
        'demand_event'
      )
    ),
  severity TEXT NOT NULL CHECK (severity IN ('critical', 'warning', 'info')),
  title TEXT NOT NULL,
  reason TEXT NOT NULL,
  recommended_action TEXT NOT NULL,
  scheduled_date DATE NOT NULL,
  scheduled_time_label TEXT NOT NULL DEFAULT '09:00 AM',
  created_by UUID REFERENCES auth.users(id),
  is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_operational_events_date
  ON public.operational_events (scheduled_date ASC, facility_id);

DROP TRIGGER IF EXISTS trg_operational_events_updated ON public.operational_events;
CREATE TRIGGER trg_operational_events_updated
  BEFORE UPDATE ON public.operational_events
  FOR EACH ROW EXECUTE FUNCTION mednexus_internal.set_updated_at();

COMMIT;
