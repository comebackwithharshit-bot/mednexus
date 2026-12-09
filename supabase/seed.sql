-- ============================================================================
-- MEDNEXUS — Idempotent Canonical Simulation Seed Data
-- Target: Supabase Project (axruajknginmufigkzql) / PostgreSQL 17
-- Execute Order: 4 of 4 (after schema.sql -> security.sql -> functions.sql)
--
-- IMPORTANT SAFETY NOTICE:
--   * All records below mirror web/src/data/simulated-network.ts verbatim and
--     represent fictional Navi Mumbai demonstration data (is_simulated = TRUE).
--   * Every INSERT uses ON CONFLICT DO NOTHING so rerunning this seed NEVER
--     overwrites live mutated batches, reserved quantities, or transfer state.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Scenario Clock & Simulation Configuration
-- ----------------------------------------------------------------------------
INSERT INTO public.scenario_config (
  id,
  simulation_clock_iso,
  simulation_label,
  default_delivery_deadline_minutes,
  is_simulated
)
VALUES (
  'default',
  '2026-12-08T03:00:00+05:30',
  '03:00 AM Signature Crisis Simulation (Navi Mumbai)',
  60,
  TRUE
)
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 2. Five Fictional Hospital Facilities (Navi Mumbai Corridor)
-- ----------------------------------------------------------------------------
INSERT INTO public.facilities (
  id,
  code,
  name,
  zone,
  svg_x,
  svg_y,
  simulated_lat,
  simulated_lng,
  storage_capabilities,
  pharmacy_desk_phone,
  coordinator_name,
  extension,
  operational_metadata,
  is_simulated
)
VALUES
  (
    'hosp-a-vashi',
    'HOSP-A-VSH',
    'Hospital A — Vashi',
    'Vashi, Navi Mumbai',
    280,
    260,
    19.0771,
    72.9986,
    ARRAY['ambient', 'refrigerated', 'controlled']::TEXT[],
    '+91-22-5550-0101',
    'Dr. R. Kulkarni',
    '4101',
    '{"role":"Primary Crisis Node (03:00 AM Scenario)","simulated":true}'::JSONB,
    TRUE
  ),
  (
    'hosp-b-nerul',
    'HOSP-B-NRL',
    'Hospital B — Nerul',
    'Nerul, Navi Mumbai',
    430,
    365,
    19.0330,
    73.0297,
    ARRAY['ambient', 'refrigerated', 'controlled']::TEXT[],
    '+91-22-5550-0202',
    'S. Deshmukh',
    '4202',
    '{"role":"Regional Donor Node","simulated":true}'::JSONB,
    TRUE
  ),
  (
    'hosp-c-airoli',
    'HOSP-C-AIR',
    'Hospital C — Airoli',
    'Airoli, Navi Mumbai',
    255,
    115,
    19.1590,
    72.9986,
    ARRAY['ambient', 'refrigerated']::TEXT[],
    '+91-22-5550-0303',
    'A. Nair',
    '4303',
    '{"role":"Partial Fulfillment Donor Node","simulated":true}'::JSONB,
    TRUE
  ),
  (
    'hosp-d-belapur',
    'HOSP-D-BLP',
    'Hospital D — Belapur',
    'CBD Belapur, Navi Mumbai',
    590,
    425,
    19.0178,
    73.0424,
    ARRAY['ambient', 'refrigerated', 'controlled']::TEXT[],
    '+91-22-5550-0404',
    'M. Joshi',
    '4404',
    '{"role":"Reserve Surplus Donor Node","simulated":true}'::JSONB,
    TRUE
  ),
  (
    'hosp-e-kopar',
    'HOSP-E-KPR',
    'Hospital E — Kopar Khairane',
    'Kopar Khairane, Navi Mumbai',
    330,
    185,
    19.1032,
    73.0055,
    ARRAY['ambient', 'refrigerated']::TEXT[],
    '+91-22-5550-0505',
    'P. Sawant',
    '4505',
    '{"role":"Safety-Stock Protected Node","simulated":true}'::JSONB,
    TRUE
  )
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 3. Ten Canonical Simulated Medicines (Digital Medicine Passport Identity)
-- ----------------------------------------------------------------------------
INSERT INTO public.medicines (
  id,
  sku_code,
  name,
  generic_name,
  strength,
  formulation,
  unit,
  storage_requirement,
  criticality_tier,
  category,
  min_shelf_life_days_for_transfer,
  is_simulated
)
VALUES
  (
    'med-x',
    'MED-X-001',
    'Medicine X (Norepinephrine)',
    'Norepinephrine Bitartrate',
    '4 mg / 4 mL',
    'Concentrate for IV Infusion',
    'vial',
    'ambient',
    'life_saving',
    'Critical Care Vasopressor',
    14,
    TRUE
  ),
  (
    'med-ceftriaxone',
    'MED-CEF-002',
    'Ceftriaxone Sodium',
    'Ceftriaxone',
    '1 g',
    'Powder for Injection',
    'vial',
    'ambient',
    'essential',
    'Broad-Spectrum Antibiotic',
    15,
    TRUE
  ),
  (
    'med-enoxaparin',
    'MED-ENX-003',
    'Enoxaparin Sodium',
    'Enoxaparin',
    '40 mg / 0.4 mL',
    'Prefilled Syringe',
    'unit',
    'ambient',
    'essential',
    'Anticoagulant',
    21,
    TRUE
  ),
  (
    'med-insulin',
    'MED-INS-004',
    'Insulin Regular Human',
    'Regular Insulin',
    '100 IU / mL',
    'Injectable Solution',
    'vial',
    'refrigerated',
    'life_saving',
    'Endocrine / Cold-Chain',
    30,
    TRUE
  ),
  (
    'med-meropenem',
    'MED-MER-005',
    'Meropenem Trihydrate',
    'Meropenem',
    '1 g',
    'IV Powder Vial',
    'vial',
    'ambient',
    'life_saving',
    'Reserve Carbapenem Antibiotic',
    20,
    TRUE
  ),
  (
    'med-tranexamic',
    'MED-TXA-006',
    'Tranexamic Acid',
    'Tranexamic Acid',
    '500 mg / 5 mL',
    'Injectable Solution',
    'ampoule',
    'ambient',
    'life_saving',
    'Hemostatic / Trauma Care',
    14,
    TRUE
  ),
  (
    'med-ringer',
    'MED-RL-007',
    'Compound Sodium Lactate (RL)',
    'Ringer Lactate',
    '500 mL',
    'IV Infusion Bag',
    'bag',
    'ambient',
    'essential',
    'IV Fluid Resuscitation',
    30,
    TRUE
  ),
  (
    'med-morphine',
    'MED-MOR-008',
    'Morphine Sulfate',
    'Morphine',
    '10 mg / mL',
    'Controlled Analgesic Ampoule',
    'ampoule',
    'controlled',
    'life_saving',
    'Controlled Opioid Analgesic',
    30,
    TRUE
  ),
  (
    'med-ondansetron',
    'MED-OND-009',
    'Ondansetron Hydrochloride',
    'Ondansetron',
    '4 mg / 2 mL',
    'Injectable Solution',
    'ampoule',
    'ambient',
    'standard',
    'Antiemetic',
    14,
    TRUE
  ),
  (
    'med-coamoxiclav',
    'MED-AMC-010',
    'Amoxicillin + Clavulanate',
    'Co-Amoxiclav',
    '1.2 g',
    'Powder for IV Injection',
    'vial',
    'ambient',
    'essential',
    'Antibiotic',
    20,
    TRUE
  )
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 4. Twenty-Two Canonical Inventory Batches
-- ----------------------------------------------------------------------------
INSERT INTO public.inventory_batches (
  id,
  facility_id,
  medicine_id,
  lot_number,
  quantity,
  reserved_quantity,
  expiry_date_iso,
  storage_type,
  status,
  received_at_iso,
  is_simulated
)
VALUES
  -- Medicine X (Signature 03:00 AM Emergency Scenario)
  ('batch-a-medx-1',    'hosp-a-vashi',   'med-x',            'MX-VSH-2611',  12,  2, '2027-02-15T00:00:00+05:30', 'ambient',      'usable',      '2026-10-12T09:00:00+05:30', TRUE),
  ('batch-a-medx-exp',  'hosp-a-vashi',   'med-x',            'MX-VSH-2599',   6,  0, '2026-11-30T00:00:00+05:30', 'ambient',      'expired',     '2026-06-01T09:00:00+05:30', TRUE),
  ('batch-b-medx-1',    'hosp-b-nerul',   'med-x',            'MX-NRL-2608',  50,  5, '2027-03-20T00:00:00+05:30', 'ambient',      'usable',      '2026-09-18T10:30:00+05:30', TRUE),
  ('batch-b-medx-2',    'hosp-b-nerul',   'med-x',            'MX-NRL-2612',  35,  0, '2027-06-10T00:00:00+05:30', 'ambient',      'usable',      '2026-11-20T14:00:00+05:30', TRUE),
  ('batch-c-medx-1',    'hosp-c-airoli',  'med-x',            'MX-AIR-2610',  35,  5, '2027-01-25T00:00:00+05:30', 'ambient',      'usable',      '2026-10-05T11:00:00+05:30', TRUE),
  ('batch-c-medx-quar', 'hosp-c-airoli',  'med-x',            'MX-AIR-Q01',   10,  0, '2027-04-01T00:00:00+05:30', 'ambient',      'quarantined', '2026-10-20T16:00:00+05:30', TRUE),
  ('batch-d-medx-1',    'hosp-d-belapur', 'med-x',            'MX-BLP-2611', 105,  5, '2027-05-15T00:00:00+05:30', 'ambient',      'usable',      '2026-11-01T08:45:00+05:30', TRUE),
  ('batch-e-medx-1',    'hosp-e-kopar',   'med-x',            'MX-KPR-2609',  15,  0, '2027-02-01T00:00:00+05:30', 'ambient',      'usable',      '2026-09-25T13:15:00+05:30', TRUE),
  -- Ceftriaxone (Near-expiry excess stock + FEFO demonstration)
  ('batch-d-cef-near',  'hosp-d-belapur', 'med-ceftriaxone',  'CF-BLP-EXP22', 90,  0, '2026-12-28T00:00:00+05:30', 'ambient',      'usable',      '2026-07-10T10:00:00+05:30', TRUE),
  ('batch-d-cef-later', 'hosp-d-belapur', 'med-ceftriaxone',  'CF-BLP-2704',  60,  0, '2027-04-30T00:00:00+05:30', 'ambient',      'usable',      '2026-11-15T10:00:00+05:30', TRUE),
  ('batch-a-cef-1',     'hosp-a-vashi',   'med-ceftriaxone',  'CF-VSH-2702',  32,  2, '2027-02-20T00:00:00+05:30', 'ambient',      'usable',      '2026-10-18T11:00:00+05:30', TRUE),
  -- Enoxaparin (Procurement planning + confirmed incoming shipment)
  ('batch-a-enx-1',     'hosp-a-vashi',   'med-enoxaparin',   'EX-VSH-2703',  18,  0, '2027-03-10T00:00:00+05:30', 'ambient',      'usable',      '2026-10-22T09:00:00+05:30', TRUE),
  ('batch-b-enx-1',     'hosp-b-nerul',   'med-enoxaparin',   'EX-NRL-2704',  55,  5, '2027-04-12T00:00:00+05:30', 'ambient',      'usable',      '2026-11-05T12:00:00+05:30', TRUE),
  -- Insulin (Cold-chain refrigerated stock)
  ('batch-a-ins-1',     'hosp-a-vashi',   'med-insulin',      'IN-VSH-2705',  28,  4, '2027-05-01T00:00:00+05:30', 'refrigerated', 'usable',      '2026-11-12T07:30:00+05:30', TRUE),
  ('batch-b-ins-1',     'hosp-b-nerul',   'med-insulin',      'IN-NRL-2706',  70,  0, '2027-06-18T00:00:00+05:30', 'refrigerated', 'usable',      '2026-11-19T08:00:00+05:30', TRUE),
  -- Meropenem
  ('batch-a-mer-1',     'hosp-a-vashi',   'med-meropenem',    'MR-VSH-2703',  44,  4, '2027-03-22T00:00:00+05:30', 'ambient',      'usable',      '2026-10-30T10:00:00+05:30', TRUE),
  -- Tranexamic Acid
  ('batch-a-txa-1',     'hosp-a-vashi',   'med-tranexamic',   'TX-VSH-2707',  65,  5, '2027-07-01T00:00:00+05:30', 'ambient',      'usable',      '2026-11-25T15:00:00+05:30', TRUE),
  -- Ringer Lactate
  ('batch-a-rl-1',      'hosp-a-vashi',   'med-ringer',       'RL-VSH-2708', 140, 20, '2027-08-15T00:00:00+05:30', 'ambient',      'usable',      '2026-11-28T11:00:00+05:30', TRUE),
  -- Morphine (Controlled storage — only A, B, D support controlled)
  ('batch-a-mor-1',     'hosp-a-vashi',   'med-morphine',     'MO-VSH-2704',   8,  0, '2027-04-20T00:00:00+05:30', 'controlled',   'usable',      '2026-11-02T09:00:00+05:30', TRUE),
  ('batch-b-mor-1',     'hosp-b-nerul',   'med-morphine',     'MO-NRL-2705',  40,  0, '2027-05-12T00:00:00+05:30', 'controlled',   'usable',      '2026-11-10T09:00:00+05:30', TRUE),
  -- Ondansetron (Zero-consumption test case at Kopar Khairane)
  ('batch-e-ond-1',     'hosp-e-kopar',   'med-ondansetron',  'ON-KPR-2701',  25,  0, '2027-01-18T00:00:00+05:30', 'ambient',      'usable',      '2026-09-01T10:00:00+05:30', TRUE),
  -- Co-Amoxiclav
  ('batch-a-amc-1',     'hosp-a-vashi',   'med-coamoxiclav',  'AC-VSH-2706',  48,  8, '2027-06-25T00:00:00+05:30', 'ambient',      'usable',      '2026-11-22T14:00:00+05:30', TRUE)
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 5. Initial Inventory Ledger Seed Entries (Idempotent via idempotency_key)
-- ----------------------------------------------------------------------------
INSERT INTO public.inventory_movements (
  facility_id,
  medicine_id,
  batch_id,
  movement_type,
  quantity_delta,
  reserved_delta,
  idempotency_key,
  actor_name,
  reason,
  created_at
)
SELECT
  b.facility_id,
  b.medicine_id,
  b.id,
  'INITIAL_STOCK',
  b.quantity,
  b.reserved_quantity,
  'seed-initial-' || b.id,
  'MEDNEXUS Seed Baseline',
  'Canonical Phase 1 baseline inventory batch load',
  b.received_at_iso
FROM public.inventory_batches b
WHERE b.id IN (
  'batch-a-medx-1',
  'batch-a-medx-exp',
  'batch-b-medx-1',
  'batch-b-medx-2',
  'batch-c-medx-1',
  'batch-c-medx-quar',
  'batch-d-medx-1',
  'batch-e-medx-1',
  'batch-d-cef-near',
  'batch-d-cef-later',
  'batch-a-cef-1',
  'batch-a-enx-1',
  'batch-b-enx-1',
  'batch-a-ins-1',
  'batch-b-ins-1',
  'batch-a-mer-1',
  'batch-a-txa-1',
  'batch-a-rl-1',
  'batch-a-mor-1',
  'batch-b-mor-1',
  'batch-e-ond-1',
  'batch-a-amc-1'
)
ON CONFLICT (idempotency_key)
  WHERE actor_user_id IS NULL AND idempotency_key IS NOT NULL
  DO NOTHING;

-- ----------------------------------------------------------------------------
-- 6. Twelve Facility-Medicine Inventory Policies
-- ----------------------------------------------------------------------------
INSERT INTO public.inventory_policies (
  facility_id,
  medicine_id,
  safety_stock_units,
  immediate_requirement_units,
  supplier_lead_time_days,
  planning_period_days,
  is_simulated
)
VALUES
  ('hosp-a-vashi',   'med-x',           20, 50, 3, 7, TRUE),
  ('hosp-b-nerul',   'med-x',           20, 20, 3, 7, TRUE),
  ('hosp-c-airoli',  'med-x',           15, 15, 3, 7, TRUE),
  ('hosp-d-belapur', 'med-x',           20, 20, 3, 7, TRUE),
  ('hosp-e-kopar',   'med-x',           15, 15, 3, 7, TRUE),
  ('hosp-d-belapur', 'med-ceftriaxone', 25, 25, 2, 7, TRUE),
  ('hosp-a-vashi',   'med-ceftriaxone', 20, 25, 2, 7, TRUE),
  ('hosp-a-vashi',   'med-enoxaparin',  20, 25, 3, 7, TRUE),
  ('hosp-a-vashi',   'med-insulin',     15, 20, 2, 7, TRUE),
  ('hosp-a-vashi',   'med-morphine',    10, 15, 4, 7, TRUE),
  ('hosp-b-nerul',   'med-morphine',    15, 15, 4, 7, TRUE),
  ('hosp-e-kopar',   'med-ondansetron', 10,  0, 2, 7, TRUE)
ON CONFLICT (facility_id, medicine_id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 7. Historical Daily Consumption Series (33 Daily Records)
-- ----------------------------------------------------------------------------
INSERT INTO public.consumption_history (
  facility_id,
  medicine_id,
  consumption_date,
  units_consumed,
  lookback_window_days,
  is_simulated
)
VALUES
  -- hosp-a-vashi / med-x (7 days, avg 20/day)
  ('hosp-a-vashi', 'med-x', '2026-12-01', 18, 7, TRUE),
  ('hosp-a-vashi', 'med-x', '2026-12-02', 22, 7, TRUE),
  ('hosp-a-vashi', 'med-x', '2026-12-03', 19, 7, TRUE),
  ('hosp-a-vashi', 'med-x', '2026-12-04', 21, 7, TRUE),
  ('hosp-a-vashi', 'med-x', '2026-12-05', 20, 7, TRUE),
  ('hosp-a-vashi', 'med-x', '2026-12-06', 20, 7, TRUE),
  ('hosp-a-vashi', 'med-x', '2026-12-07', 20, 7, TRUE),
  -- hosp-b-nerul / med-x (7 days, avg 8/day)
  ('hosp-b-nerul', 'med-x', '2026-12-01',  8, 7, TRUE),
  ('hosp-b-nerul', 'med-x', '2026-12-02',  7, 7, TRUE),
  ('hosp-b-nerul', 'med-x', '2026-12-03',  8, 7, TRUE),
  ('hosp-b-nerul', 'med-x', '2026-12-04',  9, 7, TRUE),
  ('hosp-b-nerul', 'med-x', '2026-12-05',  8, 7, TRUE),
  ('hosp-b-nerul', 'med-x', '2026-12-06',  8, 7, TRUE),
  ('hosp-b-nerul', 'med-x', '2026-12-07',  8, 7, TRUE),
  -- hosp-d-belapur / med-ceftriaxone (7 days)
  ('hosp-d-belapur', 'med-ceftriaxone', '2026-12-01', 2, 7, TRUE),
  ('hosp-d-belapur', 'med-ceftriaxone', '2026-12-02', 3, 7, TRUE),
  ('hosp-d-belapur', 'med-ceftriaxone', '2026-12-03', 2, 7, TRUE),
  ('hosp-d-belapur', 'med-ceftriaxone', '2026-12-04', 2, 7, TRUE),
  ('hosp-d-belapur', 'med-ceftriaxone', '2026-12-05', 3, 7, TRUE),
  ('hosp-d-belapur', 'med-ceftriaxone', '2026-12-06', 2, 7, TRUE),
  ('hosp-d-belapur', 'med-ceftriaxone', '2026-12-07', 2, 7, TRUE),
  -- hosp-a-vashi / med-enoxaparin (7 days, avg 10/day)
  ('hosp-a-vashi', 'med-enoxaparin', '2026-12-01', 10, 7, TRUE),
  ('hosp-a-vashi', 'med-enoxaparin', '2026-12-02',  9, 7, TRUE),
  ('hosp-a-vashi', 'med-enoxaparin', '2026-12-03', 11, 7, TRUE),
  ('hosp-a-vashi', 'med-enoxaparin', '2026-12-04', 10, 7, TRUE),
  ('hosp-a-vashi', 'med-enoxaparin', '2026-12-05', 10, 7, TRUE),
  ('hosp-a-vashi', 'med-enoxaparin', '2026-12-06', 10, 7, TRUE),
  ('hosp-a-vashi', 'med-enoxaparin', '2026-12-07', 10, 7, TRUE),
  -- hosp-e-kopar / med-ondansetron (5 days zero consumption)
  ('hosp-e-kopar', 'med-ondansetron', '2026-12-03', 0, 5, TRUE),
  ('hosp-e-kopar', 'med-ondansetron', '2026-12-04', 0, 5, TRUE),
  ('hosp-e-kopar', 'med-ondansetron', '2026-12-05', 0, 5, TRUE),
  ('hosp-e-kopar', 'med-ondansetron', '2026-12-06', 0, 5, TRUE),
  ('hosp-e-kopar', 'med-ondansetron', '2026-12-07', 0, 5, TRUE)
ON CONFLICT (facility_id, medicine_id, consumption_date) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 8. Incoming Shipments (2 Baseline Records)
-- ----------------------------------------------------------------------------
INSERT INTO public.incoming_shipments (
  id,
  facility_id,
  medicine_id,
  supplier_name,
  supplier_reference,
  quantity,
  expected_arrival_iso,
  confidence,
  status,
  is_simulated
)
VALUES
  (
    'ship-a-medx-uncertain',
    'hosp-a-vashi',
    'med-x',
    'NaviCare Regional Distributor',
    'PO-NCR-2026-119',
    30,
    '2026-12-08T09:00:00+05:30',
    'uncertain',
    'delayed',
    TRUE
  ),
  (
    'ship-a-enx-confirmed',
    'hosp-a-vashi',
    'med-enoxaparin',
    'MedLine Pharma Supply',
    'PO-MLP-2026-408',
    40,
    '2026-12-09T10:00:00+05:30',
    'confirmed',
    'scheduled',
    TRUE
  )
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 9. Simulated Transport Estimates (4 Navi Mumbai Corridors -> Vashi)
-- ----------------------------------------------------------------------------
INSERT INTO public.transport_estimates (
  from_facility_id,
  to_facility_id,
  simulated_transit_minutes,
  approval_and_prep_minutes,
  distance_km,
  disclaimer,
  is_simulated
)
VALUES
  (
    'hosp-b-nerul',
    'hosp-a-vashi',
    25,
    5,
    7.40,
    'Simulated planning estimate; not live GPS or traffic telemetry.',
    TRUE
  ),
  (
    'hosp-c-airoli',
    'hosp-a-vashi',
    20,
    5,
    6.20,
    'Simulated planning estimate; not live GPS or traffic telemetry.',
    TRUE
  ),
  (
    'hosp-d-belapur',
    'hosp-a-vashi',
    50,
    5,
    13.80,
    'Simulated planning estimate; not live GPS or traffic telemetry.',
    TRUE
  ),
  (
    'hosp-e-kopar',
    'hosp-a-vashi',
    18,
    5,
    4.90,
    'Simulated planning estimate; not live GPS or traffic telemetry.',
    TRUE
  )
ON CONFLICT (from_facility_id, to_facility_id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 10. Initial Signature 03:00 AM Emergency Request & Proposed Transfer
-- ----------------------------------------------------------------------------
INSERT INTO public.emergency_requests (
  id,
  facility_id,
  medicine_id,
  requested_units,
  delivery_deadline_minutes,
  status,
  requested_by_name,
  notes,
  is_simulated,
  created_at
)
VALUES (
  'req-sig-0300',
  'hosp-a-vashi',
  'med-x',
  40,
  60,
  'IN_PROGRESS',
  'Dr. R. Kulkarni',
  '03:00 AM Critical Shortage: Hospital A requires 50 units total (10 usable unreserved in stock, 40 unit deficit).',
  TRUE,
  '2026-12-08T03:00:00+05:30'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.transfers (
  id,
  emergency_request_id,
  medicine_id,
  from_facility_id,
  to_facility_id,
  requested_units,
  approved_units,
  in_transit_units,
  status,
  version,
  proposed_at_iso,
  proposed_by_name,
  simulated_eta_minutes,
  idempotency_key,
  is_simulated,
  created_at
)
VALUES (
  'tr-sig-0300',
  'req-sig-0300',
  'med-x',
  'hosp-b-nerul',
  'hosp-a-vashi',
  40,
  NULL,
  0,
  'PROPOSED',
  1,
  '2026-12-08T03:00:00+05:30',
  'MEDNEXUS Recommendation Engine',
  30,
  'seed-tr-sig-0300',
  TRUE,
  '2026-12-08T03:00:00+05:30'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.audit_events (
  id,
  timestamp_iso,
  actor_name,
  facility_id,
  action,
  entity_type,
  entity_id,
  transfer_id,
  from_status,
  to_status,
  medicine_id,
  units,
  after_state,
  note,
  is_simulated
)
VALUES (
  'audit-seed-tr-sig-0300',
  '2026-12-08T03:00:00+05:30',
  'MEDNEXUS Recommendation Engine',
  'hosp-a-vashi',
  'TRANSFER_PROPOSED',
  'transfer',
  'tr-sig-0300',
  'tr-sig-0300',
  NULL,
  'PROPOSED',
  'med-x',
  40,
  '{"status":"PROPOSED","fromFacilityId":"hosp-b-nerul","toFacilityId":"hosp-a-vashi","requestedUnits":40}'::JSONB,
  'Signature 03:00 AM proposal seeded for human authorization review.',
  TRUE
)
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 11. Persistent Baseline Operational Notifications & Calendar Events
-- ----------------------------------------------------------------------------
INSERT INTO public.notifications (
  id,
  dedupe_key,
  facility_id,
  medicine_id,
  severity,
  category,
  title,
  message,
  recommended_action,
  related_entity_type,
  related_entity_id,
  created_at
)
VALUES
  (
    'notif-sig-medx-vashi',
    'critical_shortage:hosp-a-vashi:med-x',
    'hosp-a-vashi',
    'med-x',
    'critical',
    'critical_shortage',
    'Immediate Medicine X shortage at Hospital A — Vashi',
    '10 usable vials available against 50 required (40-unit deficit). Proposed transfer from Hospital B — Nerul (30 min simulated ETA) awaits human authorization.',
    'Review & approve transfer tr-sig-0300 in Emergency Centre',
    'transfer',
    'tr-sig-0300',
    '2026-12-08T03:00:00+05:30'
  ),
  (
    'notif-exp-cef-belapur',
    'expiring_batch:batch-d-cef-near',
    'hosp-d-belapur',
    'med-ceftriaxone',
    'warning',
    'expiring_batch',
    'Near-expiry Ceftriaxone lot at Hospital D — Belapur',
    'Lot CF-BLP-EXP22 (90 vials) expires on 2026-12-28 (20 days remaining) and exceeds near-term local burn rate.',
    'Prioritize FEFO dispatch or preventive redistribution',
    'inventory_batch',
    'batch-d-cef-near',
    '2026-12-08T03:00:00+05:30'
  ),
  (
    'notif-delay-medx-ship',
    'supply_delay:ship-a-medx-uncertain',
    'hosp-a-vashi',
    'med-x',
    'warning',
    'supply_delay',
    'Uncertain supplier replenishment for Medicine X',
    'Shipment ship-a-medx-uncertain (30 vials) is delayed and excluded from confirmed emergency cover.',
    'Rely on intra-network transfer rather than delayed vendor ETA',
    'incoming_shipment',
    'ship-a-medx-uncertain',
    '2026-12-08T03:00:00+05:30'
  )
ON CONFLICT (dedupe_key) DO NOTHING;

INSERT INTO public.operational_events (
  id,
  facility_id,
  medicine_id,
  event_type,
  severity,
  title,
  reason,
  recommended_action,
  scheduled_date,
  scheduled_time_label,
  is_simulated
)
VALUES
  (
    'ev-seed-procurement-enx',
    'hosp-a-vashi',
    'med-enoxaparin',
    'scheduled_delivery',
    'info',
    'Confirmed Enoxaparin shipment arrival (40 syringes)',
    'MedLine Pharma Supply shipment ship-a-enx-confirmed scheduled for morning receiving dock.',
    'Receive stock into batch inventory upon physical check-in',
    '2026-12-09',
    '10:00 AM',
    TRUE
  ),
  (
    'ev-seed-cef-fefo-review',
    'hosp-d-belapur',
    'med-ceftriaxone',
    'procurement_review',
    'warning',
    'Ceftriaxone FEFO & redistribution review',
    'Lot CF-BLP-EXP22 has 90 vials expiring 2026-12-28 against ~2.3 units/day baseline demand.',
    'Allocate excess units to Vashi or regional facilities before expiry threshold',
    '2026-12-10',
    '09:30 AM',
    TRUE
  )
ON CONFLICT (id) DO NOTHING;

COMMIT;
