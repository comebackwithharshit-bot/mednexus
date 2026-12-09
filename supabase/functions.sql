-- ============================================================================
-- MEDNEXUS — Atomic Transactional RPC Functions
-- Execute Order: 3 of 4 (after schema.sql & security.sql, before seed.sql)
--
-- Security Model:
--   * Every function uses SECURITY DEFINER with fixed SET search_path = pg_catalog, pg_temp
--   * Validates (SELECT auth.uid()) and active facility_memberships + role
--   * Locks rows deterministically (FOR UPDATE) to prevent race conditions
--   * Preserves FEFO ordering, safety-stock protection, conservation invariants,
--     and immutable audit_events / inventory_movements trails
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- Helper: Fetch Simulation or Operational Clock
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION mednexus_internal.effective_clock()
RETURNS TIMESTAMPTZ
LANGUAGE sql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
STABLE
AS $$
  SELECT COALESCE(
    (SELECT simulation_clock_iso FROM public.scenario_config WHERE id = 'default' LIMIT 1),
    now()
  );
$$;

REVOKE ALL ON FUNCTION mednexus_internal.effective_clock() FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 1. Create Medicine (+ Policy + Optional Initial Batch + Ledger + Audit)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_create_medicine(
  p_name TEXT,
  p_sku_code TEXT,
  p_strength TEXT,
  p_formulation TEXT,
  p_unit TEXT,
  p_storage_requirement TEXT,
  p_facility_id TEXT,
  p_safety_stock_units INTEGER DEFAULT 10,
  p_immediate_requirement_units INTEGER DEFAULT NULL,
  p_category TEXT DEFAULT 'General Formulary',
  p_criticality_tier TEXT DEFAULT 'essential',
  p_min_shelf_life_days INTEGER DEFAULT 14,
  p_generic_name TEXT DEFAULT NULL,
  p_initial_quantity INTEGER DEFAULT 0,
  p_lot_number TEXT DEFAULT NULL,
  p_expiry_date_iso TIMESTAMPTZ DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_actor TEXT;
  v_clock TIMESTAMPTZ := mednexus_internal.effective_clock();
  v_med_id TEXT;
  v_sku TEXT := upper(btrim(COALESCE(p_sku_code, '')));
  v_name TEXT := btrim(COALESCE(p_name, ''));
  v_strength TEXT := btrim(COALESCE(p_strength, ''));
  v_formulation TEXT := btrim(COALESCE(p_formulation, ''));
  v_generic TEXT := COALESCE(NULLIF(btrim(COALESCE(p_generic_name, '')), ''), btrim(COALESCE(p_name, '')));
  v_capabilities TEXT[];
  v_fac_name TEXT;
  v_batch_id TEXT := NULL;
  v_lot TEXT := upper(btrim(COALESCE(p_lot_number, '')));
  v_init_qty INTEGER := COALESCE(p_initial_quantity, 0);
  v_req_units INTEGER := GREATEST(0, COALESCE(p_immediate_requirement_units, p_safety_stock_units, 0));
  v_audit_id TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  IF NOT mednexus_internal.has_facility_role(
    p_facility_id,
    ARRAY['inventory_manager', 'network_coordinator'],
    TRUE
  ) THEN
    RAISE EXCEPTION 'Not authorized to catalog medicines for facility %.', p_facility_id
      USING ERRCODE = '42501';
  END IF;

  IF v_name = '' OR v_sku = '' OR v_strength = '' OR v_formulation = '' THEN
    RAISE EXCEPTION 'Medicine name, SKU code, strength, and formulation are required.'
      USING ERRCODE = '22023';
  END IF;

  IF p_unit NOT IN ('vial', 'ampoule', 'tablet', 'bottle', 'bag', 'unit') THEN
    RAISE EXCEPTION 'Invalid medicine unit: %', p_unit USING ERRCODE = '22023';
  END IF;

  IF p_storage_requirement NOT IN ('ambient', 'refrigerated', 'controlled') THEN
    RAISE EXCEPTION 'Invalid storage requirement: %', p_storage_requirement USING ERRCODE = '22023';
  END IF;

  IF p_safety_stock_units < 0 OR v_init_qty < 0 THEN
    RAISE EXCEPTION 'Safety stock and initial quantity must be non-negative.'
      USING ERRCODE = '22023';
  END IF;

  SELECT f.storage_capabilities, f.name
  INTO v_capabilities, v_fac_name
  FROM public.facilities f
  WHERE f.id = p_facility_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Facility not found: %', p_facility_id USING ERRCODE = 'P0002';
  END IF;

  IF NOT (p_storage_requirement = ANY(v_capabilities)) THEN
    RAISE EXCEPTION '% does not support % storage.', v_fac_name, p_storage_requirement
      USING ERRCODE = '22023';
  END IF;

  IF EXISTS (SELECT 1 FROM public.medicines m WHERE upper(m.sku_code) = v_sku) THEN
    RAISE EXCEPTION 'Duplicate SKU %: medicine identity already exists.', v_sku
      USING ERRCODE = '23505';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.medicines m
    WHERE lower(m.name) = lower(v_name)
      AND lower(m.strength) = lower(v_strength)
      AND lower(m.formulation) = lower(v_formulation)
      AND m.unit = p_unit
  ) THEN
    RAISE EXCEPTION 'Duplicate medicine identity (% %, %, %).', v_name, v_strength, v_formulation, p_unit
      USING ERRCODE = '23505';
  END IF;

  v_actor := mednexus_internal.current_actor_name();
  v_med_id := 'med-' || regexp_replace(lower(v_sku), '[^a-z0-9]+', '-', 'g') || '-' || substr(gen_random_uuid()::TEXT, 1, 6);

  INSERT INTO public.medicines (
    id, sku_code, name, generic_name, strength, formulation, unit,
    storage_requirement, criticality_tier, category, min_shelf_life_days_for_transfer, is_simulated
  )
  VALUES (
    v_med_id, v_sku, v_name, v_generic, v_strength, v_formulation, p_unit,
    p_storage_requirement, p_criticality_tier, COALESCE(NULLIF(btrim(p_category), ''), 'General Formulary'),
    GREATEST(0, COALESCE(p_min_shelf_life_days, 14)), TRUE
  );

  INSERT INTO public.inventory_policies (
    facility_id, medicine_id, safety_stock_units, immediate_requirement_units,
    supplier_lead_time_days, planning_period_days, is_simulated
  )
  VALUES (p_facility_id, v_med_id, p_safety_stock_units, v_req_units, 3, 7, TRUE);

  IF v_init_qty > 0 THEN
    IF v_lot = '' OR p_expiry_date_iso IS NULL THEN
      RAISE EXCEPTION 'Batch lot number and expiry date are required when initial quantity > 0.'
        USING ERRCODE = '22023';
    END IF;
    IF p_expiry_date_iso <= v_clock THEN
      RAISE EXCEPTION 'Initial batch expiry date must be after scenario clock (%).', v_clock
        USING ERRCODE = '22023';
    END IF;

    v_batch_id := 'batch-init-' || substr(gen_random_uuid()::TEXT, 1, 8);
    INSERT INTO public.inventory_batches (
      id, facility_id, medicine_id, lot_number, quantity, reserved_quantity,
      expiry_date_iso, storage_type, status, received_at_iso, is_simulated
    )
    VALUES (
      v_batch_id, p_facility_id, v_med_id, v_lot, v_init_qty, 0,
      p_expiry_date_iso, p_storage_requirement, 'usable', v_clock, TRUE
    );

    INSERT INTO public.inventory_movements (
      facility_id, medicine_id, batch_id, movement_type, quantity_delta,
      reserved_delta, actor_user_id, actor_name, reason
    )
    VALUES (
      p_facility_id, v_med_id, v_batch_id, 'INITIAL_STOCK', v_init_qty,
      0, v_uid, v_actor, format('Initial stock registered with medicine %s (%s).', v_name, v_sku)
    );
  END IF;

  v_audit_id := 'audit-' || gen_random_uuid()::TEXT;
  INSERT INTO public.audit_events (
    id, timestamp_iso, actor_user_id, actor_name, facility_id, action,
    entity_type, entity_id, to_status, medicine_id, units, after_state, note, is_simulated
  )
  VALUES (
    v_audit_id, v_clock, v_uid, v_actor, p_facility_id, 'MEDICINE_ADDED',
    'medicine', v_med_id, 'RECONCILED', v_med_id, v_init_qty,
    jsonb_build_object('medicine_id', v_med_id, 'sku_code', v_sku, 'initial_batch_id', v_batch_id, 'quantity', v_init_qty),
    format('Cataloged medicine %s (%s) at %s.', v_name, v_sku, v_fac_name), TRUE
  );

  RETURN jsonb_build_object(
    'medicine_id', v_med_id,
    'sku_code', v_sku,
    'batch_id', v_batch_id,
    'audit_event_id', v_audit_id
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. Receive Stock Batch (+ Optional Shipment Receipt + Movement + Audit)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_receive_stock(
  p_medicine_id TEXT,
  p_facility_id TEXT,
  p_lot_number TEXT,
  p_quantity INTEGER,
  p_expiry_date_iso TIMESTAMPTZ,
  p_supplier_reference TEXT DEFAULT NULL,
  p_incoming_shipment_id TEXT DEFAULT NULL,
  p_idempotency_key TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_actor TEXT;
  v_clock TIMESTAMPTZ := mednexus_internal.effective_clock();
  v_med RECORD;
  v_fac RECORD;
  v_ship RECORD;
  v_lot TEXT := upper(btrim(COALESCE(p_lot_number, '')));
  v_idem_key TEXT := NULLIF(btrim(COALESCE(p_idempotency_key, '')), '');
  v_batch_id TEXT;
  v_audit_id TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  IF NOT mednexus_internal.has_facility_role(
    p_facility_id,
    ARRAY['inventory_manager', 'network_coordinator'],
    TRUE
  ) THEN
    RAISE EXCEPTION 'Not authorized to receive stock for facility %.', p_facility_id
      USING ERRCODE = '42501';
  END IF;

  IF v_idem_key IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.inventory_movements m
    WHERE m.actor_user_id = v_uid
      AND m.facility_id = p_facility_id
      AND m.idempotency_key = v_idem_key
  ) THEN
    RAISE EXCEPTION 'Duplicate stock receipt rejected (idempotency key % already processed).', v_idem_key
      USING ERRCODE = '23505';
  END IF;

  IF p_quantity IS NULL OR p_quantity <= 0 THEN
    RAISE EXCEPTION 'Received quantity must be a positive whole number.' USING ERRCODE = '22023';
  END IF;

  IF v_lot = '' THEN
    RAISE EXCEPTION 'Batch lot number is required.' USING ERRCODE = '22023';
  END IF;

  IF p_expiry_date_iso IS NULL OR p_expiry_date_iso <= v_clock THEN
    RAISE EXCEPTION 'Cannot receive an expired batch into usable inventory.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_med FROM public.medicines WHERE id = p_medicine_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Medicine not found: %', p_medicine_id USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO v_fac FROM public.facilities WHERE id = p_facility_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Facility not found: %', p_facility_id USING ERRCODE = 'P0002';
  END IF;

  IF NOT (v_med.storage_requirement = ANY(v_fac.storage_capabilities)) THEN
    RAISE EXCEPTION '% lacks % storage for %.', v_fac.name, v_med.storage_requirement, v_med.name
      USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.inventory_batches b
    WHERE b.facility_id = p_facility_id
      AND b.medicine_id = p_medicine_id
      AND upper(b.lot_number) = v_lot
  ) THEN
    RAISE EXCEPTION 'Batch % already exists for % at %; silent overwrite is prohibited.',
      v_lot, v_med.name, v_fac.name
      USING ERRCODE = '23505';
  END IF;

  IF p_incoming_shipment_id IS NOT NULL THEN
    SELECT * INTO v_ship
    FROM public.incoming_shipments s
    WHERE s.id = p_incoming_shipment_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Incoming shipment not found: %', p_incoming_shipment_id USING ERRCODE = 'P0002';
    END IF;
    IF v_ship.status = 'received' THEN
      RAISE EXCEPTION 'Incoming shipment % has already been received.', p_incoming_shipment_id
        USING ERRCODE = '22023';
    END IF;
    IF v_ship.facility_id <> p_facility_id OR v_ship.medicine_id <> p_medicine_id THEN
      RAISE EXCEPTION 'Shipment % does not match facility/medicine.', p_incoming_shipment_id
        USING ERRCODE = '22023';
    END IF;
    IF p_quantity <> v_ship.quantity THEN
      RAISE EXCEPTION 'Linked shipment receipt requires the full expected quantity (% units). Partial receipts are not supported.', v_ship.quantity
        USING ERRCODE = '22023';
    END IF;
  END IF;

  v_actor := mednexus_internal.current_actor_name();
  v_batch_id := 'batch-rcvd-' || substr(gen_random_uuid()::TEXT, 1, 8);

  INSERT INTO public.inventory_batches (
    id, facility_id, medicine_id, lot_number, quantity, reserved_quantity,
    expiry_date_iso, storage_type, status, received_at_iso, supplier_reference, is_simulated
  )
  VALUES (
    v_batch_id, p_facility_id, p_medicine_id, v_lot, p_quantity, 0,
    p_expiry_date_iso, v_med.storage_requirement, 'usable', v_clock,
    NULLIF(btrim(COALESCE(p_supplier_reference, '')), ''), TRUE
  );

  INSERT INTO public.inventory_policies (
    facility_id, medicine_id, safety_stock_units, immediate_requirement_units,
    supplier_lead_time_days, planning_period_days, is_simulated
  )
  VALUES (p_facility_id, p_medicine_id, 15, 15, 3, 7, TRUE)
  ON CONFLICT (facility_id, medicine_id) DO NOTHING;

  IF p_incoming_shipment_id IS NOT NULL THEN
    UPDATE public.incoming_shipments
    SET status = 'received',
        received_batch_id = v_batch_id,
        received_at = v_clock,
        received_by = v_uid
    WHERE id = p_incoming_shipment_id;
  END IF;

  INSERT INTO public.inventory_movements (
    facility_id, medicine_id, batch_id, movement_type, quantity_delta,
    reserved_delta, related_shipment_id, idempotency_key, actor_user_id, actor_name, reason
  )
  VALUES (
    p_facility_id, p_medicine_id, v_batch_id, 'SUPPLIER_RECEIPT', p_quantity,
    0, p_incoming_shipment_id, v_idem_key, v_uid, v_actor,
    format('Received batch %s (%s units) at %s.', v_lot, p_quantity, v_fac.name)
  );

  v_audit_id := 'audit-' || gen_random_uuid()::TEXT;
  INSERT INTO public.audit_events (
    id, timestamp_iso, actor_user_id, actor_name, facility_id, action,
    entity_type, entity_id, to_status, medicine_id, units, after_state, note, is_simulated
  )
  VALUES (
    v_audit_id, v_clock, v_uid, v_actor, p_facility_id, 'STOCK_RECEIVED',
    'inventory_batch', v_batch_id, 'RECEIVED', p_medicine_id, p_quantity,
    jsonb_build_object('batch_id', v_batch_id, 'lot_number', v_lot, 'quantity', p_quantity),
    format('Received %s units of %s (Batch %s) at %s.', p_quantity, v_med.name, v_lot, v_fac.name),
    TRUE
  );

  RETURN jsonb_build_object(
    'batch_id', v_batch_id,
    'lot_number', v_lot,
    'audit_event_id', v_audit_id
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. Create Emergency Request
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_create_emergency_request(
  p_facility_id TEXT,
  p_medicine_id TEXT,
  p_requested_units INTEGER,
  p_delivery_deadline_minutes INTEGER DEFAULT 60,
  p_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_actor TEXT;
  v_clock TIMESTAMPTZ := mednexus_internal.effective_clock();
  v_fac RECORD;
  v_med RECORD;
  v_req_id TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  IF NOT mednexus_internal.has_facility_role(
    p_facility_id,
    ARRAY['inventory_manager', 'approver', 'network_coordinator'],
    TRUE
  ) THEN
    RAISE EXCEPTION 'Not authorized to create emergency request for facility %.', p_facility_id
      USING ERRCODE = '42501';
  END IF;

  IF p_requested_units IS NULL OR p_requested_units <= 0 OR p_delivery_deadline_minutes IS NULL OR p_delivery_deadline_minutes <= 0 THEN
    RAISE EXCEPTION 'Requested units and delivery deadline must be positive integers.'
      USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_fac FROM public.facilities WHERE id = p_facility_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Facility not found: %', p_facility_id USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO v_med FROM public.medicines WHERE id = p_medicine_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Medicine not found: %', p_medicine_id USING ERRCODE = 'P0002';
  END IF;

  IF NOT (v_med.storage_requirement = ANY(v_fac.storage_capabilities)) THEN
    RAISE EXCEPTION '% does not support % storage for %.', v_fac.name, v_med.storage_requirement, v_med.name
      USING ERRCODE = '22023';
  END IF;

  v_actor := mednexus_internal.current_actor_name();
  v_req_id := 'req-' || substr(gen_random_uuid()::TEXT, 1, 10);

  INSERT INTO public.emergency_requests (
    id, facility_id, medicine_id, requested_units, delivery_deadline_minutes,
    status, requested_by, requested_by_name, notes, is_simulated
  )
  VALUES (
    v_req_id, p_facility_id, p_medicine_id, p_requested_units, p_delivery_deadline_minutes,
    'OPEN', v_uid, v_actor, NULLIF(btrim(COALESCE(p_notes, '')), ''), TRUE
  );

  INSERT INTO public.audit_events (
    id, timestamp_iso, actor_user_id, actor_name, facility_id, action,
    entity_type, entity_id, to_status, medicine_id, units, note, is_simulated
  )
  VALUES (
    'audit-' || gen_random_uuid()::TEXT, v_clock, v_uid, v_actor, p_facility_id,
    'EMERGENCY_REQUEST_CREATED', 'emergency_request', v_req_id, 'OPEN', p_medicine_id,
    p_requested_units, format('Emergency request opened for %s units (%sm window).', p_requested_units, p_delivery_deadline_minutes),
    TRUE
  );

  RETURN jsonb_build_object('emergency_request_id', v_req_id, 'status', 'OPEN');
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. Create Transfer Proposal (PROPOSED; zero stock deduction or reservation)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_create_transfer_proposal(
  p_medicine_id TEXT,
  p_from_facility_id TEXT,
  p_to_facility_id TEXT,
  p_requested_units INTEGER,
  p_emergency_request_id TEXT DEFAULT NULL,
  p_idempotency_key TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_actor TEXT;
  v_clock TIMESTAMPTZ := mednexus_internal.effective_clock();
  v_med RECORD;
  v_from RECORD;
  v_to RECORD;
  v_req RECORD;
  v_existing_tr RECORD;
  v_eta INTEGER;
  v_deadline_minutes INTEGER;
  v_committed_units INTEGER := 0;
  v_outstanding_units INTEGER := 0;
  v_idem_key TEXT := NULLIF(btrim(COALESCE(p_idempotency_key, '')), '');
  v_fingerprint TEXT;
  v_transfer_id TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  IF NOT (
    mednexus_internal.has_facility_role(p_to_facility_id, ARRAY['inventory_manager', 'approver', 'network_coordinator'], TRUE)
    OR mednexus_internal.has_facility_role(p_from_facility_id, ARRAY['inventory_manager', 'approver', 'network_coordinator'], TRUE)
  ) THEN
    RAISE EXCEPTION 'Not authorized to propose transfers for these facilities.' USING ERRCODE = '42501';
  END IF;

  IF p_requested_units IS NULL OR p_requested_units <= 0 THEN
    RAISE EXCEPTION 'Requested transfer units must be positive.' USING ERRCODE = '22023';
  END IF;

  IF p_from_facility_id = p_to_facility_id THEN
    RAISE EXCEPTION 'Donor and recipient facilities must be distinct.' USING ERRCODE = '22023';
  END IF;

  v_fingerprint := format(
    '%s|%s|%s|%s|%s',
    COALESCE(p_medicine_id, ''),
    COALESCE(p_from_facility_id, ''),
    COALESCE(p_to_facility_id, ''),
    p_requested_units::TEXT,
    COALESCE(p_emergency_request_id, '')
  );

  IF v_idem_key IS NOT NULL THEN
    SELECT *
    INTO v_existing_tr
    FROM public.transfers t
    WHERE t.proposed_by_user_id = v_uid
      AND t.idempotency_key = v_idem_key;

    IF FOUND THEN
      IF v_existing_tr.idempotency_fingerprint IS DISTINCT FROM v_fingerprint THEN
        RAISE EXCEPTION 'Idempotency key % already used with different transfer parameters.', v_idem_key
          USING ERRCODE = '23505';
      END IF;

      RETURN jsonb_build_object(
        'transfer_id', v_existing_tr.id,
        'status', v_existing_tr.status,
        'version', v_existing_tr.version,
        'idempotent_replay', TRUE
      );
    END IF;
  END IF;

  SELECT * INTO v_med FROM public.medicines WHERE id = p_medicine_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Unknown medicine: %', p_medicine_id USING ERRCODE = 'P0002'; END IF;

  SELECT * INTO v_from FROM public.facilities WHERE id = p_from_facility_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Unknown donor facility: %', p_from_facility_id USING ERRCODE = 'P0002'; END IF;

  SELECT * INTO v_to FROM public.facilities WHERE id = p_to_facility_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Unknown recipient facility: %', p_to_facility_id USING ERRCODE = 'P0002'; END IF;

  IF NOT (v_med.storage_requirement = ANY(v_from.storage_capabilities) AND v_med.storage_requirement = ANY(v_to.storage_capabilities)) THEN
    RAISE EXCEPTION 'Storage requirement (%) incompatible between % and %.',
      v_med.storage_requirement, v_from.name, v_to.name USING ERRCODE = '22023';
  END IF;

  IF p_emergency_request_id IS NOT NULL THEN
    SELECT *
    INTO v_req
    FROM public.emergency_requests r
    WHERE r.id = p_emergency_request_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Emergency request not found: %', p_emergency_request_id USING ERRCODE = 'P0002';
    END IF;

    IF v_req.medicine_id <> p_medicine_id THEN
      RAISE EXCEPTION 'Emergency request % medicine (%) does not match transfer medicine (%).',
        p_emergency_request_id, v_req.medicine_id, p_medicine_id USING ERRCODE = '22023';
    END IF;

    IF v_req.facility_id <> p_to_facility_id THEN
      RAISE EXCEPTION 'Emergency request % facility (%) does not match recipient facility (%).',
        p_emergency_request_id, v_req.facility_id, p_to_facility_id USING ERRCODE = '22023';
    END IF;

    IF v_req.status NOT IN ('OPEN', 'IN_PROGRESS') THEN
      RAISE EXCEPTION 'Emergency request % is in status % and cannot accept new transfer proposals.',
        p_emergency_request_id, v_req.status USING ERRCODE = '22023';
    END IF;

    SELECT COALESCE(SUM(COALESCE(t.approved_units, t.requested_units)), 0)
    INTO v_committed_units
    FROM public.transfers t
    WHERE t.emergency_request_id = p_emergency_request_id
      AND t.status NOT IN ('REJECTED', 'CANCELLED');

    v_outstanding_units := GREATEST(0, v_req.requested_units - v_committed_units);
    IF p_requested_units > v_outstanding_units THEN
      RAISE EXCEPTION 'Requested units (%) exceed outstanding requirement (% units) for emergency request %.',
        p_requested_units, v_outstanding_units, p_emergency_request_id USING ERRCODE = '22023';
    END IF;

    v_deadline_minutes := v_req.delivery_deadline_minutes;
  ELSE
    SELECT COALESCE(sc.default_delivery_deadline_minutes, 60)
    INTO v_deadline_minutes
    FROM public.scenario_config sc
    WHERE sc.id = 'default';

    v_deadline_minutes := COALESCE(v_deadline_minutes, 60);
  END IF;

  SELECT te.simulated_transit_minutes + te.approval_and_prep_minutes
  INTO v_eta
  FROM public.transport_estimates te
  WHERE te.from_facility_id = p_from_facility_id
    AND te.to_facility_id = p_to_facility_id;

  IF NOT FOUND OR v_eta IS NULL THEN
    RAISE EXCEPTION 'No simulated transport corridor estimate available from % to %.',
      v_from.name, v_to.name USING ERRCODE = '22023';
  END IF;

  IF v_eta > v_deadline_minutes THEN
    RAISE EXCEPTION 'Delivery deadline violated: simulated ETA (% min) exceeds delivery window (% min).',
      v_eta, v_deadline_minutes USING ERRCODE = '22023';
  END IF;

  v_actor := mednexus_internal.current_actor_name();
  v_transfer_id := 'tr-' || substr(gen_random_uuid()::TEXT, 1, 10);

  INSERT INTO public.transfers (
    id, emergency_request_id, medicine_id, from_facility_id, to_facility_id,
    requested_units, in_transit_units, status, version, proposed_at_iso,
    proposed_by_name, proposed_by_user_id, simulated_eta_minutes,
    idempotency_key, idempotency_fingerprint, is_simulated
  )
  VALUES (
    v_transfer_id, p_emergency_request_id, p_medicine_id, p_from_facility_id, p_to_facility_id,
    p_requested_units, 0, 'PROPOSED', 1, v_clock, v_actor, v_uid, v_eta,
    v_idem_key, CASE WHEN v_idem_key IS NOT NULL THEN v_fingerprint ELSE NULL END, TRUE
  );

  INSERT INTO public.audit_events (
    id, timestamp_iso, actor_user_id, actor_name, facility_id, action,
    entity_type, entity_id, transfer_id, from_status, to_status, medicine_id,
    units, note, is_simulated
  )
  VALUES (
    'audit-' || gen_random_uuid()::TEXT, v_clock, v_uid, v_actor, p_to_facility_id,
    'TRANSFER_PROPOSED', 'transfer', v_transfer_id, v_transfer_id, NULL, 'PROPOSED',
    p_medicine_id, p_requested_units,
    format('Proposed transfer of %s units from %s to %s (awaiting human approval).', p_requested_units, p_from_facility_id, p_to_facility_id),
    TRUE
  );

  RETURN jsonb_build_object('transfer_id', v_transfer_id, 'status', 'PROPOSED', 'version', 1);
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. Approve Transfer Proposal (PROPOSED -> APPROVED; no auto-reserve/dispatch)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_approve_transfer(
  p_transfer_id TEXT,
  p_expected_version INTEGER DEFAULT NULL,
  p_approved_units INTEGER DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_actor TEXT;
  v_clock TIMESTAMPTZ := mednexus_internal.effective_clock();
  v_tr RECORD;
  v_req RECORD;
  v_units INTEGER;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_tr
  FROM public.transfers t
  WHERE t.id = p_transfer_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Transfer not found: %', p_transfer_id USING ERRCODE = 'P0002';
  END IF;

  IF NOT (
    mednexus_internal.has_facility_role(v_tr.to_facility_id, ARRAY['approver', 'network_coordinator'], TRUE)
    OR mednexus_internal.has_facility_role(v_tr.from_facility_id, ARRAY['approver', 'network_coordinator'], TRUE)
  ) THEN
    RAISE EXCEPTION 'Approver or network_coordinator role required to authorize transfer %.', p_transfer_id
      USING ERRCODE = '42501';
  END IF;

  IF p_expected_version IS NOT NULL AND v_tr.version <> p_expected_version THEN
    RAISE EXCEPTION 'Stale version for transfer % (expected %, current %).',
      p_transfer_id, p_expected_version, v_tr.version USING ERRCODE = '40001';
  END IF;

  IF v_tr.status <> 'PROPOSED' THEN
    RAISE EXCEPTION 'Cannot approve transfer in status %; must be PROPOSED.', v_tr.status
      USING ERRCODE = '22023';
  END IF;

  IF v_tr.emergency_request_id IS NOT NULL THEN
    SELECT * INTO v_req FROM public.emergency_requests r WHERE r.id = v_tr.emergency_request_id FOR UPDATE;
    IF NOT FOUND OR v_req.status NOT IN ('OPEN', 'IN_PROGRESS') THEN
      RAISE EXCEPTION 'Linked emergency request % is no longer active.', v_tr.emergency_request_id
        USING ERRCODE = '22023';
    END IF;
  END IF;

  v_units := COALESCE(p_approved_units, v_tr.requested_units);
  IF v_units <= 0 OR v_units > v_tr.requested_units THEN
    RAISE EXCEPTION 'Approved units (%) must be between 1 and requested units (%).',
      v_units, v_tr.requested_units USING ERRCODE = '22023';
  END IF;

  v_actor := mednexus_internal.current_actor_name();

  UPDATE public.transfers
  SET status = 'APPROVED',
      approved_units = v_units,
      approved_by_name = v_actor,
      approved_by_user_id = v_uid,
      approved_at_iso = v_clock,
      version = version + 1
  WHERE id = p_transfer_id;

  IF v_tr.emergency_request_id IS NOT NULL THEN
    UPDATE public.emergency_requests
    SET status = 'IN_PROGRESS'
    WHERE id = v_tr.emergency_request_id AND status = 'OPEN';
  END IF;

  INSERT INTO public.audit_events (
    id, timestamp_iso, actor_user_id, actor_name, facility_id, action,
    entity_type, entity_id, transfer_id, from_status, to_status, medicine_id,
    units, note, is_simulated
  )
  VALUES (
    'audit-' || gen_random_uuid()::TEXT, v_clock, v_uid, v_actor, v_tr.to_facility_id,
    'TRANSFER_APPROVED', 'transfer', p_transfer_id, p_transfer_id, 'PROPOSED', 'APPROVED',
    v_tr.medicine_id, v_units,
    format('Human approval recorded by %s for %s units. Reservation and dispatch remain explicit steps.', v_actor, v_units),
    TRUE
  );

  RETURN jsonb_build_object(
    'transfer_id', p_transfer_id,
    'status', 'APPROVED',
    'approved_units', v_units,
    'version', v_tr.version + 1
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. Reserve Transfer Stock (APPROVED -> RESERVED with FEFO + Locking + Safety Stock Guard)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_reserve_transfer(
  p_transfer_id TEXT,
  p_expected_version INTEGER DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_actor TEXT;
  v_clock TIMESTAMPTZ := mednexus_internal.effective_clock();
  v_tr RECORD;
  v_med RECORD;
  v_from RECORD;
  v_to RECORD;
  v_req RECORD;
  v_policy RECORD;
  v_eta INTEGER;
  v_deadline_minutes INTEGER;
  v_min_shelf_life INTEGER;
  v_target_units INTEGER;
  v_remaining INTEGER;
  v_total_eligible INTEGER := 0;
  v_batch RECORD;
  v_take INTEGER;
  v_alloc_count INTEGER := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_tr
  FROM public.transfers t
  WHERE t.id = p_transfer_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Transfer not found: %', p_transfer_id USING ERRCODE = 'P0002';
  END IF;

  IF NOT mednexus_internal.has_facility_role(
    v_tr.from_facility_id,
    ARRAY['inventory_manager', 'network_coordinator'],
    TRUE
  ) THEN
    RAISE EXCEPTION 'Donor-side inventory_manager or network_coordinator role required to reserve stock at %.',
      v_tr.from_facility_id USING ERRCODE = '42501';
  END IF;

  IF p_expected_version IS NOT NULL AND v_tr.version <> p_expected_version THEN
    RAISE EXCEPTION 'Stale version for transfer %.', p_transfer_id USING ERRCODE = '40001';
  END IF;

  IF v_tr.status <> 'APPROVED' THEN
    RAISE EXCEPTION 'Cannot reserve stock in status %; APPROVED status is required first.', v_tr.status
      USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.transfer_allocations ta
    WHERE ta.transfer_id = p_transfer_id
  ) THEN
    RAISE EXCEPTION 'Duplicate reservation prevented: allocations already exist for %.', p_transfer_id
      USING ERRCODE = '23505';
  END IF;

  SELECT * INTO v_med FROM public.medicines WHERE id = v_tr.medicine_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Unknown medicine: %', v_tr.medicine_id USING ERRCODE = 'P0002'; END IF;

  SELECT * INTO v_from FROM public.facilities WHERE id = v_tr.from_facility_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Unknown donor facility: %', v_tr.from_facility_id USING ERRCODE = 'P0002'; END IF;

  SELECT * INTO v_to FROM public.facilities WHERE id = v_tr.to_facility_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Unknown recipient facility: %', v_tr.to_facility_id USING ERRCODE = 'P0002'; END IF;

  IF NOT (v_med.storage_requirement = ANY(v_from.storage_capabilities) AND v_med.storage_requirement = ANY(v_to.storage_capabilities)) THEN
    RAISE EXCEPTION 'Storage compatibility check failed for %.', v_med.name USING ERRCODE = '22023';
  END IF;

  -- Revalidate emergency request matching & delivery deadline at reservation time
  IF v_tr.emergency_request_id IS NOT NULL THEN
    SELECT * INTO v_req
    FROM public.emergency_requests r
    WHERE r.id = v_tr.emergency_request_id
    FOR SHARE;

    IF NOT FOUND
      OR v_req.medicine_id <> v_tr.medicine_id
      OR v_req.facility_id <> v_tr.to_facility_id
      OR v_req.status NOT IN ('OPEN', 'IN_PROGRESS')
    THEN
      RAISE EXCEPTION 'Linked emergency request % is invalid or no longer active.', v_tr.emergency_request_id
        USING ERRCODE = '22023';
    END IF;
    v_deadline_minutes := v_req.delivery_deadline_minutes;
  ELSE
    SELECT COALESCE(sc.default_delivery_deadline_minutes, 60)
    INTO v_deadline_minutes
    FROM public.scenario_config sc
    WHERE sc.id = 'default';
    v_deadline_minutes := COALESCE(v_deadline_minutes, 60);
  END IF;

  SELECT te.simulated_transit_minutes + te.approval_and_prep_minutes
  INTO v_eta
  FROM public.transport_estimates te
  WHERE te.from_facility_id = v_tr.from_facility_id
    AND te.to_facility_id = v_tr.to_facility_id;

  IF NOT FOUND OR v_eta IS NULL OR v_eta > v_deadline_minutes THEN
    RAISE EXCEPTION 'Delivery deadline check failed at reservation: simulated ETA (% min) vs window (% min).',
      v_eta, v_deadline_minutes USING ERRCODE = '22023';
  END IF;

  -- Lock donor policy row FOR UPDATE to serialize concurrent reservations for this facility+medicine
  -- and strictly reject missing policy instead of defaulting to 0 safety stock.
  SELECT *
  INTO v_policy
  FROM public.inventory_policies p
  WHERE p.facility_id = v_tr.from_facility_id
    AND p.medicine_id = v_tr.medicine_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Undefined donor safety-stock policy for medicine % at %; unsafe reservation rejected.',
      v_med.sku_code, v_from.name USING ERRCODE = '22023';
  END IF;

  v_min_shelf_life := GREATEST(
    v_med.min_shelf_life_days_for_transfer,
    COALESCE(v_policy.min_remaining_shelf_life_days, 0)
  );
  v_target_units := COALESCE(v_tr.approved_units, v_tr.requested_units);
  IF v_target_units <= 0 THEN
    RAISE EXCEPTION 'Authorized transfer units must be positive.' USING ERRCODE = '22023';
  END IF;

  -- Lock eligible donor batches in deterministic FEFO order to prevent concurrent double allocation
  FOR v_batch IN
    SELECT b.*
    FROM public.inventory_batches b
    WHERE b.facility_id = v_tr.from_facility_id
      AND b.medicine_id = v_tr.medicine_id
      AND b.status = 'usable'
      AND b.storage_type = v_med.storage_requirement
      AND b.expiry_date_iso > v_clock
      AND round((EXTRACT(EPOCH FROM (b.expiry_date_iso - v_clock)) / 86400.0)::NUMERIC, 2) >= v_min_shelf_life
      AND (b.quantity - b.reserved_quantity) > 0
    ORDER BY b.expiry_date_iso ASC, b.lot_number ASC, b.id ASC
    FOR UPDATE
  LOOP
    v_total_eligible := v_total_eligible + (v_batch.quantity - v_batch.reserved_quantity);
  END LOOP;

  IF v_total_eligible <= 0 OR (v_total_eligible - v_target_units) < v_policy.safety_stock_units THEN
    RAISE EXCEPTION 'Safety stock protection violated at %: eligible=% units, requested=% units, protected safety stock=% units.',
      v_from.name, v_total_eligible, v_target_units, v_policy.safety_stock_units
      USING ERRCODE = '22023';
  END IF;

  v_actor := mednexus_internal.current_actor_name();
  v_remaining := v_target_units;

  FOR v_batch IN
    SELECT b.*
    FROM public.inventory_batches b
    WHERE b.facility_id = v_tr.from_facility_id
      AND b.medicine_id = v_tr.medicine_id
      AND b.status = 'usable'
      AND b.storage_type = v_med.storage_requirement
      AND b.expiry_date_iso > v_clock
      AND round((EXTRACT(EPOCH FROM (b.expiry_date_iso - v_clock)) / 86400.0)::NUMERIC, 2) >= v_min_shelf_life
      AND (b.quantity - b.reserved_quantity) > 0
    ORDER BY b.expiry_date_iso ASC, b.lot_number ASC, b.id ASC
    FOR UPDATE
  LOOP
    EXIT WHEN v_remaining <= 0;
    v_take := LEAST(v_batch.quantity - v_batch.reserved_quantity, v_remaining);

    UPDATE public.inventory_batches
    SET reserved_quantity = reserved_quantity + v_take
    WHERE id = v_batch.id;

    INSERT INTO public.transfer_allocations (
      transfer_id, batch_id, lot_number, expiry_date_iso, allocated_units, allocation_state
    )
    VALUES (
      p_transfer_id, v_batch.id, v_batch.lot_number, v_batch.expiry_date_iso, v_take, 'ACTIVE'
    );

    INSERT INTO public.inventory_movements (
      facility_id, medicine_id, batch_id, movement_type, quantity_delta,
      reserved_delta, related_transfer_id, actor_user_id, actor_name, reason
    )
    VALUES (
      v_tr.from_facility_id, v_tr.medicine_id, v_batch.id, 'RESERVATION_HOLD', 0,
      v_take, p_transfer_id, v_uid, v_actor,
      format('FEFO reservation of %s units from batch %s for transfer %s.', v_take, v_batch.lot_number, p_transfer_id)
    );

    v_remaining := v_remaining - v_take;
    v_alloc_count := v_alloc_count + 1;
  END LOOP;

  IF v_remaining > 0 THEN
    RAISE EXCEPTION 'Insufficient eligible unreserved donor stock; short by % units.', v_remaining
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.transfers
  SET status = 'RESERVED',
      reserved_at_iso = v_clock,
      version = version + 1
  WHERE id = p_transfer_id;

  INSERT INTO public.audit_events (
    id, timestamp_iso, actor_user_id, actor_name, facility_id, action,
    entity_type, entity_id, transfer_id, from_status, to_status, medicine_id,
    units, note, is_simulated
  )
  VALUES (
    'audit-' || gen_random_uuid()::TEXT, v_clock, v_uid, v_actor, v_tr.from_facility_id,
    'STOCK_RESERVED', 'transfer', p_transfer_id, p_transfer_id, 'APPROVED', 'RESERVED',
    v_tr.medicine_id, v_target_units,
    format('Reserved %s units across %s FEFO batch(es) at %s.', v_target_units, v_alloc_count, v_from.name),
    TRUE
  );

  RETURN jsonb_build_object(
    'transfer_id', p_transfer_id,
    'status', 'RESERVED',
    'allocated_batches', v_alloc_count,
    'version', v_tr.version + 1
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 7. Dispatch Transfer (RESERVED -> DISPATCHED; Donor Physical Stock Decrement)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_dispatch_transfer(
  p_transfer_id TEXT,
  p_expected_version INTEGER DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_actor TEXT;
  v_clock TIMESTAMPTZ := mednexus_internal.effective_clock();
  v_tr RECORD;
  v_med RECORD;
  v_alloc RECORD;
  v_batch RECORD;
  v_units INTEGER;
  v_alloc_rows INTEGER := 0;
  v_invalid_rows INTEGER := 0;
  v_distinct_batches INTEGER := 0;
  v_alloc_sum INTEGER := 0;
  v_dispatched_sum INTEGER := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_tr FROM public.transfers WHERE id = p_transfer_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transfer not found: %', p_transfer_id USING ERRCODE = 'P0002'; END IF;

  IF NOT mednexus_internal.has_facility_role(
    v_tr.from_facility_id,
    ARRAY['inventory_manager', 'network_coordinator'],
    TRUE
  ) THEN
    RAISE EXCEPTION 'Donor-side authorization required to dispatch transfer %.', p_transfer_id
      USING ERRCODE = '42501';
  END IF;

  IF p_expected_version IS NOT NULL AND v_tr.version <> p_expected_version THEN
    RAISE EXCEPTION 'Stale version for transfer %.', p_transfer_id USING ERRCODE = '40001';
  END IF;

  IF v_tr.status <> 'RESERVED' THEN
    RAISE EXCEPTION 'Cannot dispatch transfer in status %; RESERVED state is required.', v_tr.status
      USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_med FROM public.medicines WHERE id = v_tr.medicine_id;
  v_actor := mednexus_internal.current_actor_name();
  v_units := COALESCE(v_tr.approved_units, v_tr.requested_units);

  -- Lock all allocations for this transfer and verify exact conservation before modifying stock
  PERFORM 1 FROM public.transfer_allocations ta WHERE ta.transfer_id = p_transfer_id FOR UPDATE;

  SELECT
    COUNT(*)::INTEGER,
    COUNT(*) FILTER (WHERE ta.allocation_state <> 'ACTIVE')::INTEGER,
    COUNT(DISTINCT ta.batch_id)::INTEGER,
    COALESCE(SUM(ta.allocated_units), 0)::INTEGER
  INTO v_alloc_rows, v_invalid_rows, v_distinct_batches, v_alloc_sum
  FROM public.transfer_allocations ta
  WHERE ta.transfer_id = p_transfer_id;

  IF v_alloc_rows = 0 THEN
    RAISE EXCEPTION 'Missing batch allocations for transfer %; dispatch aborted.', p_transfer_id
      USING ERRCODE = '22023';
  END IF;

  IF v_invalid_rows > 0 OR v_distinct_batches <> v_alloc_rows THEN
    RAISE EXCEPTION 'Inconsistent or duplicate batch allocations detected on transfer %.', p_transfer_id
      USING ERRCODE = '22023';
  END IF;

  IF v_alloc_sum <> v_units THEN
    RAISE EXCEPTION 'Allocated quantity (%) does not match authorized transfer units (%).',
      v_alloc_sum, v_units USING ERRCODE = '22023';
  END IF;

  FOR v_alloc IN
    SELECT * FROM public.transfer_allocations ta
    WHERE ta.transfer_id = p_transfer_id AND ta.allocation_state = 'ACTIVE'
    ORDER BY ta.batch_id ASC
  LOOP
    SELECT * INTO v_batch FROM public.inventory_batches b WHERE b.id = v_alloc.batch_id FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Allocated batch % not found during dispatch.', v_alloc.batch_id USING ERRCODE = 'P0002';
    END IF;

    IF v_batch.facility_id <> v_tr.from_facility_id OR v_batch.medicine_id <> v_tr.medicine_id THEN
      RAISE EXCEPTION 'Batch % does not match donor facility or medicine for transfer %.', v_batch.id, p_transfer_id
        USING ERRCODE = '22023';
    END IF;

    IF v_batch.status <> 'usable' THEN
      RAISE EXCEPTION 'Cannot dispatch batch % in non-usable status (%).', v_batch.lot_number, v_batch.status
        USING ERRCODE = '22023';
    END IF;

    IF v_batch.expiry_date_iso <= v_clock THEN
      RAISE EXCEPTION 'Cannot dispatch expired batch % (expired %).', v_batch.lot_number, v_batch.expiry_date_iso
        USING ERRCODE = '22023';
    END IF;

    IF v_batch.storage_type <> v_med.storage_requirement THEN
      RAISE EXCEPTION 'Batch % storage type (%) violates % requirement.', v_batch.lot_number, v_batch.storage_type, v_med.storage_requirement
        USING ERRCODE = '22023';
    END IF;

    IF v_batch.quantity < v_alloc.allocated_units OR v_batch.reserved_quantity < v_alloc.allocated_units THEN
      RAISE EXCEPTION 'Negative stock prevented during dispatch on batch %.', v_batch.id
        USING ERRCODE = '22023';
    END IF;

    UPDATE public.inventory_batches
    SET quantity = quantity - v_alloc.allocated_units,
        reserved_quantity = reserved_quantity - v_alloc.allocated_units
    WHERE id = v_batch.id;

    UPDATE public.transfer_allocations
    SET allocation_state = 'DISPATCHED'
    WHERE id = v_alloc.id;

    INSERT INTO public.inventory_movements (
      facility_id, medicine_id, batch_id, movement_type, quantity_delta,
      reserved_delta, related_transfer_id, actor_user_id, actor_name, reason
    )
    VALUES (
      v_tr.from_facility_id, v_tr.medicine_id, v_batch.id, 'TRANSFER_DISPATCH_OUT',
      -v_alloc.allocated_units, -v_alloc.allocated_units, p_transfer_id, v_uid, v_actor,
      format('Dispatched %s units from batch %s for transfer %s.', v_alloc.allocated_units, v_batch.lot_number, p_transfer_id)
    );

    v_dispatched_sum := v_dispatched_sum + v_alloc.allocated_units;
  END LOOP;

  IF v_dispatched_sum <> v_units THEN
    RAISE EXCEPTION 'Conservation check failed on dispatch: dispatched=% vs authorized=%.', v_dispatched_sum, v_units
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.transfers
  SET status = 'DISPATCHED',
      in_transit_units = v_units,
      dispatched_at_iso = v_clock,
      version = version + 1
  WHERE id = p_transfer_id;

  INSERT INTO public.audit_events (
    id, timestamp_iso, actor_user_id, actor_name, facility_id, action,
    entity_type, entity_id, transfer_id, from_status, to_status, medicine_id,
    units, note, is_simulated
  )
  VALUES (
    'audit-' || gen_random_uuid()::TEXT, v_clock, v_uid, v_actor, v_tr.from_facility_id,
    'TRANSFER_DISPATCHED', 'transfer', p_transfer_id, p_transfer_id, 'RESERVED', 'DISPATCHED',
    v_tr.medicine_id, v_units,
    format('Dispatched %s units from %s to %s (now in transit).', v_units, v_tr.from_facility_id, v_tr.to_facility_id),
    TRUE
  );

  RETURN jsonb_build_object(
    'transfer_id', p_transfer_id,
    'status', 'DISPATCHED',
    'in_transit_units', v_units,
    'version', v_tr.version + 1
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 8. Confirm Transfer Receipt (DISPATCHED -> RECEIVED; Recipient Batches Added)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_confirm_transfer_receipt(
  p_transfer_id TEXT,
  p_expected_version INTEGER DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_actor TEXT;
  v_clock TIMESTAMPTZ := mednexus_internal.effective_clock();
  v_tr RECORD;
  v_med RECORD;
  v_alloc RECORD;
  v_new_batch_id TEXT;
  v_lot_to_use TEXT;
  v_units INTEGER;
  v_idx INTEGER := 0;
  v_alloc_rows INTEGER := 0;
  v_invalid_rows INTEGER := 0;
  v_distinct_batches INTEGER := 0;
  v_alloc_sum INTEGER := 0;
  v_is_expired BOOLEAN := FALSE;
  v_batch_status TEXT;
  v_usable_received INTEGER := 0;
  v_expired_segregated INTEGER := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_tr FROM public.transfers WHERE id = p_transfer_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transfer not found: %', p_transfer_id USING ERRCODE = 'P0002'; END IF;

  IF NOT mednexus_internal.has_facility_role(
    v_tr.to_facility_id,
    ARRAY['inventory_manager', 'network_coordinator'],
    TRUE
  ) THEN
    RAISE EXCEPTION 'Recipient-side authorization required to confirm receipt at %.', v_tr.to_facility_id
      USING ERRCODE = '42501';
  END IF;

  IF p_expected_version IS NOT NULL AND v_tr.version <> p_expected_version THEN
    RAISE EXCEPTION 'Stale version for transfer %.', p_transfer_id USING ERRCODE = '40001';
  END IF;

  IF v_tr.status <> 'DISPATCHED' THEN
    RAISE EXCEPTION 'Duplicate or invalid receipt rejected: transfer status is % (expected DISPATCHED).', v_tr.status
      USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_med FROM public.medicines WHERE id = v_tr.medicine_id;
  v_actor := mednexus_internal.current_actor_name();
  v_units := COALESCE(v_tr.approved_units, v_tr.requested_units);

  PERFORM 1 FROM public.transfer_allocations ta WHERE ta.transfer_id = p_transfer_id FOR UPDATE;

  SELECT
    COUNT(*)::INTEGER,
    COUNT(*) FILTER (WHERE ta.allocation_state <> 'DISPATCHED')::INTEGER,
    COUNT(DISTINCT ta.batch_id)::INTEGER,
    COALESCE(SUM(ta.allocated_units), 0)::INTEGER
  INTO v_alloc_rows, v_invalid_rows, v_distinct_batches, v_alloc_sum
  FROM public.transfer_allocations ta
  WHERE ta.transfer_id = p_transfer_id;

  IF v_alloc_rows = 0 THEN
    RAISE EXCEPTION 'Missing dispatched allocations for transfer %; receipt rejected.', p_transfer_id
      USING ERRCODE = '22023';
  END IF;

  IF v_invalid_rows > 0 OR v_distinct_batches <> v_alloc_rows THEN
    RAISE EXCEPTION 'Inconsistent or duplicate allocations on transfer %; receipt rejected.', p_transfer_id
      USING ERRCODE = '22023';
  END IF;

  IF v_alloc_sum <> v_units THEN
    RAISE EXCEPTION 'Dispatched allocation sum (%) does not match authorized transfer units (%).',
      v_alloc_sum, v_units USING ERRCODE = '22023';
  END IF;

  FOR v_alloc IN
    SELECT * FROM public.transfer_allocations ta
    WHERE ta.transfer_id = p_transfer_id AND ta.allocation_state = 'DISPATCHED'
    ORDER BY ta.batch_id ASC
  LOOP
    v_idx := v_idx + 1;
    v_new_batch_id := 'batch-rcvd-' || p_transfer_id || '-' || v_idx::TEXT;
    v_is_expired := (v_alloc.expiry_date_iso <= v_clock);
    v_batch_status := CASE WHEN v_is_expired THEN 'expired' ELSE 'usable' END;

    -- Preserve lot traceability; disambiguate only if identical lot string already exists at recipient
    IF EXISTS (
      SELECT 1 FROM public.inventory_batches b
      WHERE b.facility_id = v_tr.to_facility_id
        AND b.medicine_id = v_tr.medicine_id
        AND upper(b.lot_number) = upper(v_alloc.lot_number)
    ) THEN
      v_lot_to_use := upper(v_alloc.lot_number) || '-' || upper(right(p_transfer_id, 6));
    ELSE
      v_lot_to_use := upper(v_alloc.lot_number);
    END IF;

    INSERT INTO public.inventory_batches (
      id, facility_id, medicine_id, lot_number, quantity, reserved_quantity,
      expiry_date_iso, storage_type, status, received_at_iso, source_transfer_id, is_simulated
    )
    VALUES (
      v_new_batch_id, v_tr.to_facility_id, v_tr.medicine_id, v_lot_to_use,
      v_alloc.allocated_units, 0, v_alloc.expiry_date_iso, v_med.storage_requirement,
      v_batch_status, v_clock, p_transfer_id, TRUE
    );

    UPDATE public.transfer_allocations
    SET allocation_state = 'RECEIVED'
    WHERE id = v_alloc.id;

    IF v_is_expired THEN
      v_expired_segregated := v_expired_segregated + v_alloc.allocated_units;

      INSERT INTO public.inventory_movements (
        facility_id, medicine_id, batch_id, movement_type, quantity_delta,
        reserved_delta, related_transfer_id, actor_user_id, actor_name, reason
      )
      VALUES (
        v_tr.to_facility_id, v_tr.medicine_id, v_new_batch_id, 'TRANSFER_RECEIPT_IN',
        v_alloc.allocated_units, 0, p_transfer_id, v_uid, v_actor,
        format('EXPIRED_AT_RECEIPT: segregated %s expired units (origin lot %s, stored as %s) from transfer %s; excluded from usable stock.',
          v_alloc.allocated_units, v_alloc.lot_number, v_lot_to_use, p_transfer_id)
      );

      INSERT INTO public.notifications (
        dedupe_key, facility_id, medicine_id, severity, category, title, message,
        recommended_action, related_entity_type, related_entity_id, created_at
      )
      VALUES (
        'expired_at_receipt:' || p_transfer_id || ':' || v_new_batch_id,
        v_tr.to_facility_id,
        v_tr.medicine_id,
        'critical',
        'expiring_batch',
        format('Expired stock received & segregated (%s)', v_med.name),
        format('%s units from lot %s arrived past expiry (%s) on transfer %s and were isolated as expired rather than usable stock.',
          v_alloc.allocated_units, v_alloc.lot_number, v_alloc.expiry_date_iso, p_transfer_id),
        'Inspect quarantine/disposal workflow and initiate replacement replenishment.',
        'inventory_batch',
        v_new_batch_id,
        v_clock
      )
      ON CONFLICT (dedupe_key) DO NOTHING;
    ELSE
      v_usable_received := v_usable_received + v_alloc.allocated_units;

      INSERT INTO public.inventory_movements (
        facility_id, medicine_id, batch_id, movement_type, quantity_delta,
        reserved_delta, related_transfer_id, actor_user_id, actor_name, reason
      )
      VALUES (
        v_tr.to_facility_id, v_tr.medicine_id, v_new_batch_id, 'TRANSFER_RECEIPT_IN',
        v_alloc.allocated_units, 0, p_transfer_id, v_uid, v_actor,
        format('Confirmed receipt of %s usable units (origin lot %s, stored as %s) from transfer %s.',
          v_alloc.allocated_units, v_alloc.lot_number, v_lot_to_use, p_transfer_id)
      );
    END IF;
  END LOOP;

  IF (v_usable_received + v_expired_segregated) <> v_units THEN
    RAISE EXCEPTION 'Conservation check failed on receipt: received=% vs in_transit=%.',
      (v_usable_received + v_expired_segregated), v_units USING ERRCODE = '22023';
  END IF;

  UPDATE public.transfers
  SET status = 'RECEIVED',
      in_transit_units = 0,
      received_at_iso = v_clock,
      version = version + 1
  WHERE id = p_transfer_id;

  INSERT INTO public.audit_events (
    id, timestamp_iso, actor_user_id, actor_name, facility_id, action,
    entity_type, entity_id, transfer_id, from_status, to_status, medicine_id,
    units, after_state, note, is_simulated
  )
  VALUES (
    'audit-' || gen_random_uuid()::TEXT, v_clock, v_uid, v_actor, v_tr.to_facility_id,
    'TRANSFER_RECEIVED', 'transfer', p_transfer_id, p_transfer_id, 'DISPATCHED', 'RECEIVED',
    v_tr.medicine_id, v_units,
    jsonb_build_object(
      'usable_units_received', v_usable_received,
      'expired_units_segregated', v_expired_segregated,
      'batches_created', v_idx
    ),
    format('Receipt confirmed at %s by %s (+%s usable units, %s expired-at-receipt segregated).',
      v_tr.to_facility_id, v_actor, v_usable_received, v_expired_segregated),
    TRUE
  );

  RETURN jsonb_build_object(
    'transfer_id', p_transfer_id,
    'status', 'RECEIVED',
    'batches_received', v_idx,
    'usable_units_received', v_usable_received,
    'expired_units_segregated', v_expired_segregated,
    'version', v_tr.version + 1
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 9. Reconcile Transfer (RECEIVED -> RECONCILED; zero additional inventory change)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_reconcile_transfer(
  p_transfer_id TEXT,
  p_expected_version INTEGER DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_actor TEXT;
  v_clock TIMESTAMPTZ := mednexus_internal.effective_clock();
  v_tr RECORD;
  v_units INTEGER;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_tr FROM public.transfers WHERE id = p_transfer_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transfer not found: %', p_transfer_id USING ERRCODE = 'P0002'; END IF;

  IF NOT (
    mednexus_internal.has_facility_role(v_tr.to_facility_id, ARRAY['inventory_manager', 'approver', 'network_coordinator'], TRUE)
    OR mednexus_internal.has_facility_role(v_tr.from_facility_id, ARRAY['approver', 'network_coordinator'], TRUE)
  ) THEN
    RAISE EXCEPTION 'Authorization required to reconcile transfer %.', p_transfer_id USING ERRCODE = '42501';
  END IF;

  IF p_expected_version IS NOT NULL AND v_tr.version <> p_expected_version THEN
    RAISE EXCEPTION 'Stale version for transfer %.', p_transfer_id USING ERRCODE = '40001';
  END IF;

  IF v_tr.status <> 'RECEIVED' THEN
    RAISE EXCEPTION 'Cannot reconcile transfer in status %; RECEIVED required.', v_tr.status
      USING ERRCODE = '22023';
  END IF;

  v_actor := mednexus_internal.current_actor_name();
  v_units := COALESCE(v_tr.approved_units, v_tr.requested_units);

  UPDATE public.transfers
  SET status = 'RECONCILED',
      reconciled_at_iso = v_clock,
      version = version + 1
  WHERE id = p_transfer_id;

  IF v_tr.emergency_request_id IS NOT NULL THEN
    UPDATE public.emergency_requests
    SET status = 'FULFILLED'
    WHERE id = v_tr.emergency_request_id;
  END IF;

  INSERT INTO public.audit_events (
    id, timestamp_iso, actor_user_id, actor_name, facility_id, action,
    entity_type, entity_id, transfer_id, from_status, to_status, medicine_id,
    units, note, is_simulated
  )
  VALUES (
    'audit-' || gen_random_uuid()::TEXT, v_clock, v_uid, v_actor, v_tr.to_facility_id,
    'INVENTORY_RECONCILED', 'transfer', p_transfer_id, p_transfer_id, 'RECEIVED', 'RECONCILED',
    v_tr.medicine_id, v_units,
    format('Transfer reconciled by %s; closed-loop transfer finalized.', v_actor),
    TRUE
  );

  RETURN jsonb_build_object('transfer_id', p_transfer_id, 'status', 'RECONCILED', 'version', v_tr.version + 1);
END;
$$;

-- ----------------------------------------------------------------------------
-- 10. Reject Transfer (PROPOSED -> REJECTED)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_reject_transfer(
  p_transfer_id TEXT,
  p_reason TEXT,
  p_expected_version INTEGER DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_actor TEXT;
  v_clock TIMESTAMPTZ := mednexus_internal.effective_clock();
  v_tr RECORD;
  v_reason TEXT := btrim(COALESCE(p_reason, ''));
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501'; END IF;
  IF v_reason = '' THEN RAISE EXCEPTION 'Rejection reason is required.' USING ERRCODE = '22023'; END IF;

  SELECT * INTO v_tr FROM public.transfers WHERE id = p_transfer_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transfer not found: %', p_transfer_id USING ERRCODE = 'P0002'; END IF;

  IF NOT (
    mednexus_internal.has_facility_role(v_tr.to_facility_id, ARRAY['approver', 'network_coordinator'], TRUE)
    OR mednexus_internal.has_facility_role(v_tr.from_facility_id, ARRAY['approver', 'network_coordinator'], TRUE)
  ) THEN
    RAISE EXCEPTION 'Approver authorization required to reject transfer %.', p_transfer_id USING ERRCODE = '42501';
  END IF;

  IF p_expected_version IS NOT NULL AND v_tr.version <> p_expected_version THEN
    RAISE EXCEPTION 'Stale version for transfer %.', p_transfer_id USING ERRCODE = '40001';
  END IF;

  IF v_tr.status <> 'PROPOSED' THEN
    RAISE EXCEPTION 'Only PROPOSED transfers can be rejected (current: %).', v_tr.status USING ERRCODE = '22023';
  END IF;

  v_actor := mednexus_internal.current_actor_name();

  UPDATE public.transfers
  SET status = 'REJECTED',
      closed_by_name = v_actor,
      closed_by_user_id = v_uid,
      closed_at_iso = v_clock,
      closure_reason = v_reason,
      version = version + 1
  WHERE id = p_transfer_id;

  INSERT INTO public.audit_events (
    id, timestamp_iso, actor_user_id, actor_name, facility_id, action,
    entity_type, entity_id, transfer_id, from_status, to_status, medicine_id,
    units, note, is_simulated
  )
  VALUES (
    'audit-' || gen_random_uuid()::TEXT, v_clock, v_uid, v_actor, v_tr.to_facility_id,
    'TRANSFER_REJECTED', 'transfer', p_transfer_id, p_transfer_id, 'PROPOSED', 'REJECTED',
    v_tr.medicine_id, v_tr.requested_units,
    format('Transfer rejected by %s: %s', v_actor, v_reason), TRUE
  );

  RETURN jsonb_build_object('transfer_id', p_transfer_id, 'status', 'REJECTED', 'version', v_tr.version + 1);
END;
$$;

-- ----------------------------------------------------------------------------
-- 11. Cancel Transfer (PROPOSED / APPROVED / RESERVED -> CANCELLED, releasing stock)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_cancel_transfer(
  p_transfer_id TEXT,
  p_reason TEXT,
  p_expected_version INTEGER DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_actor TEXT;
  v_clock TIMESTAMPTZ := mednexus_internal.effective_clock();
  v_tr RECORD;
  v_alloc RECORD;
  v_reason TEXT := btrim(COALESCE(p_reason, ''));
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501'; END IF;
  IF v_reason = '' THEN RAISE EXCEPTION 'Cancellation reason is required.' USING ERRCODE = '22023'; END IF;

  SELECT * INTO v_tr FROM public.transfers WHERE id = p_transfer_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transfer not found: %', p_transfer_id USING ERRCODE = 'P0002'; END IF;

  IF NOT (
    mednexus_internal.has_facility_role(v_tr.from_facility_id, ARRAY['inventory_manager', 'approver', 'network_coordinator'], TRUE)
    OR mednexus_internal.has_facility_role(v_tr.to_facility_id, ARRAY['inventory_manager', 'approver', 'network_coordinator'], TRUE)
  ) THEN
    RAISE EXCEPTION 'Not authorized to cancel transfer %.', p_transfer_id USING ERRCODE = '42501';
  END IF;

  IF p_expected_version IS NOT NULL AND v_tr.version <> p_expected_version THEN
    RAISE EXCEPTION 'Stale version for transfer %.', p_transfer_id USING ERRCODE = '40001';
  END IF;

  IF v_tr.status NOT IN ('PROPOSED', 'APPROVED', 'RESERVED') THEN
    RAISE EXCEPTION 'Cannot cancel transfer in status %; cancellation is allowed only before DISPATCHED.',
      v_tr.status USING ERRCODE = '22023';
  END IF;

  v_actor := mednexus_internal.current_actor_name();

  IF v_tr.status = 'RESERVED' THEN
    FOR v_alloc IN
      SELECT * FROM public.transfer_allocations ta
      WHERE ta.transfer_id = p_transfer_id AND ta.allocation_state = 'ACTIVE'
      ORDER BY ta.batch_id ASC
      FOR UPDATE
    LOOP
      UPDATE public.inventory_batches
      SET reserved_quantity = GREATEST(0, reserved_quantity - v_alloc.allocated_units)
      WHERE id = v_alloc.batch_id;

      UPDATE public.transfer_allocations
      SET allocation_state = 'RELEASED'
      WHERE id = v_alloc.id;

      INSERT INTO public.inventory_movements (
        facility_id, medicine_id, batch_id, movement_type, quantity_delta,
        reserved_delta, related_transfer_id, actor_user_id, actor_name, reason
      )
      VALUES (
        v_tr.from_facility_id, v_tr.medicine_id, v_alloc.batch_id, 'RESERVATION_RELEASE',
        0, -v_alloc.allocated_units, p_transfer_id, v_uid, v_actor,
        format('Released %s reserved units back to donor upon cancellation.', v_alloc.allocated_units)
      );
    END LOOP;
  END IF;

  UPDATE public.transfers
  SET status = 'CANCELLED',
      closed_by_name = v_actor,
      closed_by_user_id = v_uid,
      closed_at_iso = v_clock,
      closure_reason = v_reason,
      version = version + 1
  WHERE id = p_transfer_id;

  INSERT INTO public.audit_events (
    id, timestamp_iso, actor_user_id, actor_name, facility_id, action,
    entity_type, entity_id, transfer_id, from_status, to_status, medicine_id,
    units, note, is_simulated
  )
  VALUES (
    'audit-' || gen_random_uuid()::TEXT, v_clock, v_uid, v_actor, v_tr.from_facility_id,
    'TRANSFER_CANCELLED', 'transfer', p_transfer_id, p_transfer_id, v_tr.status, 'CANCELLED',
    v_tr.medicine_id, v_tr.requested_units,
    format('Transfer cancelled by %s: %s', v_actor, v_reason), TRUE
  );

  RETURN jsonb_build_object('transfer_id', p_transfer_id, 'status', 'CANCELLED', 'version', v_tr.version + 1);
END;
$$;

-- ----------------------------------------------------------------------------
-- 12. Notification Read Helper (Per-User Read State)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_mark_notification_read(p_notification_id TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_notif RECORD;
BEGIN
  IF v_uid IS NULL OR NOT mednexus_internal.has_any_active_membership() THEN
    RAISE EXCEPTION 'Authorized session required.' USING ERRCODE = '42501';
  END IF;

  SELECT n.id, n.facility_id
  INTO v_notif
  FROM public.notifications n
  WHERE n.id = p_notification_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Notification not found: %', p_notification_id USING ERRCODE = 'P0002';
  END IF;

  IF NOT mednexus_internal.can_access_notification(p_notification_id) THEN
    RAISE EXCEPTION 'Not authorized to access notification %.', p_notification_id USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.notification_reads (notification_id, user_id)
  VALUES (p_notification_id, v_uid)
  ON CONFLICT (notification_id, user_id) DO NOTHING;
END;
$$;

-- ----------------------------------------------------------------------------
-- Explicit RPC Execution Grants
-- ----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION
  public.rpc_create_medicine(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER, TEXT, TEXT, INTEGER, TEXT, INTEGER, TEXT, TIMESTAMPTZ),
  public.rpc_receive_stock(TEXT, TEXT, TEXT, INTEGER, TIMESTAMPTZ, TEXT, TEXT, TEXT),
  public.rpc_create_emergency_request(TEXT, TEXT, INTEGER, INTEGER, TEXT),
  public.rpc_create_transfer_proposal(TEXT, TEXT, TEXT, INTEGER, TEXT, TEXT),
  public.rpc_approve_transfer(TEXT, INTEGER, INTEGER),
  public.rpc_reserve_transfer(TEXT, INTEGER),
  public.rpc_dispatch_transfer(TEXT, INTEGER),
  public.rpc_confirm_transfer_receipt(TEXT, INTEGER),
  public.rpc_reconcile_transfer(TEXT, INTEGER),
  public.rpc_reject_transfer(TEXT, TEXT, INTEGER),
  public.rpc_cancel_transfer(TEXT, TEXT, INTEGER),
  public.rpc_mark_notification_read(TEXT)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.rpc_create_medicine(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER, TEXT, TEXT, INTEGER, TEXT, INTEGER, TEXT, TIMESTAMPTZ),
  public.rpc_receive_stock(TEXT, TEXT, TEXT, INTEGER, TIMESTAMPTZ, TEXT, TEXT, TEXT),
  public.rpc_create_emergency_request(TEXT, TEXT, INTEGER, INTEGER, TEXT),
  public.rpc_create_transfer_proposal(TEXT, TEXT, TEXT, INTEGER, TEXT, TEXT),
  public.rpc_approve_transfer(TEXT, INTEGER, INTEGER),
  public.rpc_reserve_transfer(TEXT, INTEGER),
  public.rpc_dispatch_transfer(TEXT, INTEGER),
  public.rpc_confirm_transfer_receipt(TEXT, INTEGER),
  public.rpc_reconcile_transfer(TEXT, INTEGER),
  public.rpc_reject_transfer(TEXT, TEXT, INTEGER),
  public.rpc_cancel_transfer(TEXT, TEXT, INTEGER),
  public.rpc_mark_notification_read(TEXT)
TO authenticated;

COMMIT;
