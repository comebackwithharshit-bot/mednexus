# MEDNEXUS — Supabase PostgreSQL 17 Database Foundation

> **Phase 1.1 Database Handoff Package (Security & Transactional Hardening Applied)**
> **Target Project:** `mednexus` (`axruajknginmufigkzql`, PostgreSQL 17)
> **Dataset Notice:** All seeded records mirror `web/src/data/simulated-network.ts` and represent fictional Navi Mumbai healthcare coordination demonstration data (`is_simulated = TRUE`).

---

## 1. Execution Order

Apply the SQL scripts in **exact order** against an empty (or existing idempotent) database schema using Supabase Dashboard SQL Editor or authenticated Supabase CLI:

1. [`schema.sql`](./schema.sql) — `mednexus_internal` schema, 18 relational tables, immutability triggers, actor-scoped idempotency unique indexes, `CHECK`/`UNIQUE` constraints, and operational indexes.
2. [`security.sql`](./security.sql) — Explicit privilege reset (`PUBLIC`, `anon`, and `authenticated`), `auth.users` -> `public.profiles` trigger, non-exposed `mednexus_internal.*` RBAC & notification-access helpers, least-privilege grants, and RLS policies on all 18 public tables.
3. [`functions.sql`](./functions.sql) — 12 atomic `SECURITY DEFINER` PostgreSQL RPC functions (`SET search_path = pg_catalog, pg_temp`) enforcing delivery window & emergency-request matching, policy-locked FEFO reservation, strict safety-stock preservation, dispatch/receipt allocation conservation, safe expired-at-receipt segregation, actor-scoped idempotency, and notification read authorization.
4. [`seed.sql`](./seed.sql) — Idempotent canonical baseline (`ON CONFLICT DO NOTHING`) for the 03:00 AM Navi Mumbai crisis scenario, 5 facilities, 10 medicines, 22 batches (with explicit seed batch ID list for `INITIAL_STOCK` ledger protection), 12 policies, 33 consumption records, 2 incoming shipments, 4 transport corridors, `req-sig-0300`, `tr-sig-0300`, baseline notifications, and scheduled operational events.
5. [`verify.sql`](./verify.sql) — Read-only verification queries checking RLS enablement, `anon`/`PUBLIC`/`authenticated` effective grants, `SECURITY DEFINER` search paths, allocation conservation, seed rerun stability, and exact 03:00 AM math.

---

## 2. Schema Inventory (18 Public Tables)

| # | Table | Purpose | Direct Client Write |
|---|---|---|---|
| 1 | `scenario_config` | Fixed simulation clock & default deadline config | Denied (read-only) |
| 2 | `facilities` | Five Navi Mumbai hospital nodes, coords, capabilities, contacts | Denied |
| 3 | `profiles` | Authenticated user display profiles (no credentials) | `display_name` update only (self) |
| 4 | `facility_memberships` | Authoritative user-to-facility RBAC role assignments | Denied (server/admin grant only) |
| 5 | `medicines` | Canonical medicine SKU & Medicine Passport definitions | Denied (`rpc_create_medicine`) |
| 6 | `inventory_batches` | Authoritative lot-level physical, reserved, expiry & status | Denied (`rpc_receive_stock`, workflow RPCs) |
| 7 | `inventory_policies` | Facility-medicine safety stock & procurement lead times | Denied |
| 8 | `consumption_history` | Daily unit burn series used by predictive forecasting | Denied |
| 9 | `incoming_shipments` | Confirmed vs uncertain vendor replenishments | Denied (`rpc_receive_stock`) |
| 10 | `transport_estimates` | Simulated transit/prep time & disclaimer between facilities | Denied |
| 11 | `emergency_requests` | Facility emergency shortage requests | Denied (`rpc_create_emergency_request`) |
| 12 | `transfers` | Human-authorized transfer state machine + `version` & `in_transit_units` | Denied (workflow RPCs) |
| 13 | `transfer_allocations` | Exact batch-level allocations per transfer (`ACTIVE`/`DISPATCHED`/`RECEIVED`/`RELEASED`) | Denied (workflow RPCs) |
| 14 | `inventory_movements` | Append-only stock ledger (immutable via trigger) | Denied |
| 15 | `notifications` | Deduplicated operational alerts (`dedupe_key`) | Denied |
| 16 | `notification_reads` | Per-user notification read receipts | Authorized self `INSERT`/`DELETE` (`can_access_notification`) |
| 17 | `audit_events` | Append-only authorization & state-transition log (immutable via trigger) | Denied |
| 18 | `operational_events` | Manual operational risk calendar items | `inventory_manager`, `approver`, `network_coordinator` |

---

## 3. Role-Based Access Control (4 Roles)

Privileges are evaluated solely via `facility_memberships` (`status = 'active'`) joined with `profiles` (`account_status = 'active'`):

- **`viewer`**: Read-only access to network state, inventory, transfers, movements, notifications, and audit trails for authorized facilities. Zero operational mutations.
- **`inventory_manager`**: Create canonical medicines (`rpc_create_medicine`), receive supplier stock (`rpc_receive_stock`), create emergency requests (`rpc_create_emergency_request`), propose transfers (`rpc_create_transfer_proposal`), reserve stock (`rpc_reserve_transfer`), dispatch outbound transfers (`rpc_dispatch_transfer`), confirm inbound receipt (`rpc_confirm_transfer_receipt`), reconcile (`rpc_reconcile_transfer`), and manage facility calendar events. Cannot approve transfers (`approver` required).
- **`approver`**: Approve (`rpc_approve_transfer`) or reject (`rpc_reject_transfer`) transfer proposals affecting authorized facilities, confirm receipt, reconcile, and create emergency requests.
- **`network_coordinator`**: Cross-facility network visibility and authorization across all five facilities (for regional command coordinators).

> **Self-assignment protection:** Users receive only a `profiles` row via trigger `on_auth_user_created` upon sign-up. Explicit `REVOKE ALL` resets prior `PUBLIC`, `anon`, and `authenticated` table/function grants before applying least-privilege permissions.

---

## 4. Transactional Workflow & Conservation Guarantees (`functions.sql`)

All state transitions run inside PostgreSQL ACID transactions with `FOR UPDATE` row locking and explicit state checks:

`PROPOSED` → `APPROVED` → `RESERVED` → `DISPATCHED` → `RECEIVED` → `RECONCILED` (plus `REJECTED` / `CANCELLED` terminal closures).

- **`rpc_create_transfer_proposal`**: Enforces linked emergency request existence, medicine/recipient match, active status, outstanding unit cap, valid `transport_estimates` corridor, simulated arrival `<= delivery_deadline_minutes`, and actor- + parameter-scoped idempotency (`proposed_by_user_id`, `idempotency_key`, `idempotency_fingerprint`) returning live `status` and `version`.
- **`rpc_reserve_transfer`**: Locks donor `inventory_policies` (`FOR UPDATE`, rejecting undefined donor policies instead of defaulting safety stock to zero), revalidates emergency request & delivery window, locks eligible donor batches in FEFO order (`expiry_date_iso ASC, lot_number ASC, id ASC`), respects `min_shelf_life_days_for_transfer` and `min_remaining_shelf_life_days`, protects `safety_stock_units`, and records `transfer_allocations` + `RESERVATION_HOLD`.
- **`rpc_dispatch_transfer`**: Locks and verifies allocation count, distinct batches, `ACTIVE` state consistency, and exact sum (`SUM(allocated_units) == authorized_units`), revalidates usable/non-expired/storage status on every batch, deducts donor physical & reserved quantities, sets `in_transit_units`, and records `TRANSFER_DISPATCH_OUT`.
- **`rpc_confirm_transfer_receipt`**: Locks and verifies `DISPATCHED` allocations sum strictly equals authorized transfer quantity, preserves origin lot traceability, routes non-expired lots into `status = 'usable'`, routes expired-at-receipt lots strictly into `status = 'expired'` (excluded from usable stock) with a critical `notifications` alert, clears `in_transit_units = 0`, and writes full `usable_units_received` / `expired_units_segregated` audit metadata.
- **`rpc_mark_notification_read`**: Enforces `can_access_notification(notification_id)` (matching direct `notification_reads` RLS) so users cannot mark missing or unauthorized facility alerts as read.

---

## 5. Applying via Supabase Dashboard

### Step A — SQL Editor Execution
1. Open the SQL Editor for project `axruajknginmufigkzql`.
2. Execute `supabase/schema.sql`, confirm `COMMIT`.
3. Execute `supabase/security.sql`, confirm `COMMIT`.
4. Execute `supabase/functions.sql`, confirm `COMMIT`.
5. Execute `supabase/seed.sql`, confirm `COMMIT`.
6. Execute `supabase/verify.sql` and inspect all result tables against expected baseline values.

### Step B — Assigning Test User Roles (After Creating Auth Users)
Because self-assignment is blocked, assign memberships via SQL Editor as `postgres` / `service_role`:

```sql
INSERT INTO public.facility_memberships (user_id, facility_id, role, status)
VALUES
  ('<auth_user_uuid_1>', 'hosp-a-vashi', 'inventory_manager', 'active'),
  ('<auth_user_uuid_2>', 'hosp-b-nerul', 'approver', 'active'),
  ('<auth_user_uuid_3>', 'hosp-a-vashi', 'network_coordinator', 'active')
ON CONFLICT (user_id, facility_id) DO UPDATE
SET role = EXCLUDED.role, status = EXCLUDED.status;
```
