# MEDNEXUS — Predictive Healthcare Supply Chain Intelligence Platform

**Predict. Connect. Coordinate. Protect.**

MEDNEXUS is a spatial healthcare resource coordination platform built for hospital inventory managers, pharmacy leads, authorized approvers, and regional supply-chain coordinators. Instead of behaving as an isolated single-hospital inventory spreadsheet or patient portal, MEDNEXUS connects regional facilities across a shared deterministic intelligence network to anticipate shortages, detect batch expiry waste, recommend constraint-checked transfers, plan procurement, and explain operational decisions safely.

> **Simulation Notice:** All five Navi Mumbai hospital facilities, medicine batches, daily consumption histories, incoming vendor shipments, and corridor transit times are **fictional simulated planning data** (`is_simulated = TRUE`). MEDNEXUS is not connected to real hospital EHR/ERP systems, live GPS/traffic telemetry, or clinical patient records, and must never be used to provide clinical diagnosis or patient dosing advice.

---

## Problem Statement

Metropolitan hospital corridors routinely experience acute localized medicine shortages at one facility while nearby hospitals hold eligible unreserved surplus or slow-moving batches approaching expiry. During high-pressure events—such as a **03:00 AM critical shortage**—coordinators need to within seconds:

1. Separate usable unreserved vials from expired, quarantined, or already reserved stock.
2. Identify eligible donor hospitals without violating protected donor safety buffers, storage compatibility, minimum transfer shelf-life, or delivery deadlines.
3. Enforce explicit human approval before stock reservation or dispatch, preserving exact network inventory conservation and immutable audit traceability.

---

## Five Required Capabilities

1. **Predictive Stockout Intelligence** (`web/src/domain/stockout.ts`)
   - Computes average daily burn rate, usable unreserved stock, estimated hours/days to stockout, immediate emergency deficit, and projected horizon shortages.
   - Separates confirmed vs uncertain supplier shipments and safely handles zero consumption, missing history, and zero stock without `NaN` or `Infinity`.
2. **Medicine Expiry Intelligence** (`web/src/domain/expiry.ts`)
   - Tracks days remaining per lot, enforces **FEFO (First Expiry, First Out)** ordering, excludes expired and quarantined lots from usable stock and transfers, estimates excess units likely to expire before burn, and flags preventive redistribution candidates.
3. **Smart Resource Redistribution** (`web/src/domain/redistribution.ts`)
   - Evaluates candidate donors on exact medicine identity (`skuCode`, `strength`, `formulation`, `unit`), storage capability compatibility (`ambient`, `refrigerated`, `controlled`), minimum transfer remaining shelf life, protected `safetyStockUnits`, and simulated arrival (`transit + prep <= deliveryDeadlineMinutes`).
   - Ranks complete fulfillment above partial fulfillment, then fastest simulated arrival, exposing transparent pass/rejection criteria for every facility.
4. **Intelligent Procurement Planning** (`web/src/domain/procurement.ts`)
   - Calculates non-negative reorder recommendations across `planningPeriodDays + supplierLeadTimeDays + safetyStockUnits`, subtracting usable stock, confirmed incoming shipments, and committed inbound transfers (`APPROVED`, `RESERVED`, `DISPATCHED`) without double-counting `RECEIVED` stock or unapproved `PROPOSED` drafts.
5. **Hybrid Explainable AI Decision Intelligence** (`web/src/domain/decision-context.ts`, `web/src/domain/copilot.ts`, `web/src/lib/ai/`)
   - Deterministic `DecisionContext` computes all quantities, donor rankings, and fallback explanations cleanly without AI math guesswork.
   - Connected sessions use **Gemini (`gemini-3.5-flash-lite`)** via `POST /api/copilot` to narrate structured operational context and answer follow-up questions with verifiable provenance badges and automatic deterministic fallback.

---

## System Architecture

```text
/home/computer/mednexus
├── .gitignore                              # Root exclusions (.env*, node_modules, .next, logs, zips)
├── DESIGN.md                               # MEDNEXUS institutional design system & token specification
├── README.md
├── docs/design/                            # Product context, Stitch reference, competitor insights, handoff
├── supabase/                               # PostgreSQL 17 schema, RBAC security, RPCs, seed & verification
│   ├── schema.sql                          # 18 tables, constraints, immutability triggers, indexes
│   ├── security.sql                        # Least-privilege grants, auth trigger, RLS on all 18 tables
│   ├── functions.sql                       # 12 atomic SECURITY DEFINER transactional RPCs
│   ├── seed.sql                            # Idempotent canonical 03:00 AM simulation dataset
│   ├── verify.sql                          # Read-only RLS, privilege, conservation, & baseline checks
│   ├── cleanup-test-records.sql            # Read-only test-artifact inspection & safe quarantine proposal
│   └── README.md                           # Database-specific execution & verification guide
└── web/                                    # Next.js 16 App Router full-stack application (Vercel Root)
    ├── .env.example                        # Safe environment variable template
    ├── package.json                        # Dependencies & verification scripts
    └── src/
        ├── app/
        │   ├── api/copilot/route.ts        # Server-side POST /api/copilot endpoint
        │   ├── passport/[medicineId]/      # QR-linked Digital Medicine Passport route
        │   ├── globals.css & layout.tsx    # Manrope + Geist typography, light/dark tokens
        │   └── page.tsx                    # SSR session bootstrap + MednexusApp entry
        ├── data/simulated-network.ts       # Canonical offline/guest 5-hospital, 10-SKU baseline
        ├── domain/                         # Pure TypeScript intelligence engine & unit tests
        ├── lib/
        │   ├── ai/                         # Gemini SDK adapter, prompt boundary, abuse guards & tests
        │   └── supabase/                   # SSR/browser clients, repository, row mappers & tests
        └── components/                     # Overview, MapLibre network map, Emergency Centre,
                                            # Medicine Inventory, Passports, Risk Calendar, Transfers, Copilot
```

### Technology Stack
- **Frontend & Server Runtime:** Next.js `16.5.1` (App Router, Turbopack), React `19.3.1`, TypeScript `^5`
- **Styling & Typography:** Tailwind CSS `4.3.3`, local/Google `Manrope`, `Geist`, and `Geist Mono` tokens, light/dark themes
- **Mapping & Passports:** MapLibre GL `6.21.0` (interactive 2D + optional pitched perspective with SVG fallback), `qrcode` `1.5.4`
- **Persistence & Auth:** Supabase PostgreSQL 17, `@supabase/supabase-js` `2.120.0`, `@supabase/ssr` `0.12.7`
- **Decision Intelligence:** Deterministic TypeScript domain engine + `@google/genai` `3.8.0` (`gemini-3.5-flash-lite`)

---

## Database Architecture (`supabase/`)

Deployed on Supabase PostgreSQL 17 (**18 public tables** with Row-Level Security enabled on 100% of operational tables, and **0** anonymous operational table/RPC grants):

- **Core Entities:** `scenario_config`, `facilities`, `medicines`, `inventory_batches`, `inventory_policies`, `consumption_history`, `incoming_shipments`, `transport_estimates`, `emergency_requests`, `transfers`, `transfer_allocations`, `notifications`, `notification_reads`, `operational_events`.
- **Identity & RBAC:** `profiles`, `facility_memberships` (`auth.users` insert triggers `profiles` only; self-assignment of privileges is blocked).
- **Immutable Append-Only Ledgers:** `inventory_movements` and `audit_events` enforce database-level `BEFORE UPDATE OR DELETE` immutability triggers (`trg_inventory_movements_immutable`, `trg_audit_events_immutable`).
- **Transactional RPCs (`12` functions):** All inventory creation (`rpc_create_medicine`), supplier stock receipt (`rpc_receive_stock`), emergency requests (`rpc_create_emergency_request`), transfer lifecycle transitions (`rpc_create_transfer_proposal`, `rpc_approve_transfer`, `rpc_reject_transfer`, `rpc_reserve_transfer`, `rpc_dispatch_transfer`, `rpc_confirm_transfer_receipt`, `rpc_reconcile_transfer`, `rpc_cancel_transfer`), and notification reads (`rpc_mark_notification_read`) execute atomically with `FOR UPDATE` row locks, optimistic version checks, delivery-window enforcement, donor safety-stock protection, FEFO allocation locking, exact dispatch/receipt conservation, and actor-scoped idempotency.

---

## Closed-Loop Transfer State Machine

Every stock movement progresses through an explicit human-authorized workflow (`web/src/domain/workflow.ts` & `supabase/functions.sql`):

`PROPOSED → APPROVED → RESERVED → DISPATCHED → RECEIVED → RECONCILED`  
*(plus explicit `REJECTED` and `CANCELLED` paths that cleanly release held reservations)*

- Approval requires an authorized `approver` or `network_coordinator` and never auto-reserves or auto-dispatches.
- Donor physical quantity decreases only at `DISPATCHED` (`in_transit_units` tracks stock on the corridor).
- Recipient physical quantity increases at `RECEIVED` (preserving origin lot numbers and routing any expired-at-receipt units to `expired` quarantine rather than usable stock).
- Total network stock (`usable + quarantined + expired + in_transit`) is conserved at every step.

---

## Gemini Hybrid Decision Intelligence (`POST /api/copilot`)

- **Authoritative Calculations Stay Deterministic:** AI never computes stock deficits, expiry dates, donor eligibility rankings, procurement quantities, or workflow mutations.
- **PII-Free Compact Snapshot:** `buildCompactCopilotSnapshot` serializes active facility/medicine availability, `DecisionContext`, critical shortages, expiring batches, procurement recommendations, active transfers, and scenario clock (`2026-12-08T03:00:00+05:30`) with no user IDs, phone numbers, credentials, or patient records.
- **Serverless Abuse Protection:**
  - **Connected Mode (`workspaceMode: "connected"`):** Requires server-verified Supabase session (`401` otherwise) and active `facility_memberships` (`403` otherwise), enforces sliding-window rate limits, calls `gemini-3.5-flash-lite` (with automatic fallback discovery if a configured model returns `404`) under a `9000ms` timeout and `800`-token structured JSON cap, and displays `Gemini · gemini-3.5-flash-lite`.
  - **Public Guest Mode (`workspaceMode: "guest"`):** Isolated from PostgreSQL and kept deterministic by default (`Deterministic engine · Sign in for Gemini AI`) so unauthenticated traffic cannot exhaust shared `GEMINI_API_KEY` quota across stateless serverless instances (opt-in `ENABLE_PUBLIC_GUEST_GEMINI=true` exists only if paired with shared distributed rate limiting).
- **Resilient Deterministic Fallback & Safety Guard:** Clinical/dosage prompts are blocked locally (`Verified deterministic guard`), and any Gemini timeout, quota limit, auth failure, or malformed JSON seamlessly falls back to `answerCopilotDeterministically` (`Deterministic fallback (...)`) without pretending to be AI output.

---

## Authentication, RBAC & Guest Demonstration Mode

- **Guest Demo Workspace (Zero Setup Required for Judges):** Opens immediately with the local canonical `03:00 AM` simulation state (`Guest Coordinator`). Judges can explore all views, inspect Medicine Passports/QR codes, and run isolated simulated transfer workflows in browser memory without touching PostgreSQL.
- **Connected Workspace (Supabase Auth + RLS):**
  - Sign in via the Account modal using an authorized Supabase Auth email/password.
  - Roles evaluated server-side via `facility_memberships`:
    - `viewer`: Read-only access to assigned facilities.
    - `inventory_manager`: Create medicines, receive stock, raise emergency requests, propose/reserve/dispatch/receive/reconcile transfers. Cannot approve transfers.
    - `approver`: Approve/reject transfer proposals for assigned facilities (separation of duties).
    - `network_coordinator`: Cross-facility visibility and coordination across all five hospitals.

---

## Signature `03:00 AM` Emergency Scenario

Fixed baseline timestamp: `2026-12-08T03:00:00+05:30` for `Medicine X (Norepinephrine)` (`4 mg / 4 mL`, `med-x`):

| Hospital | Usable Unreserved | Protected Safety Stock | Eligible Transferable Surplus | Simulated Arrival (`transit + 5m prep`) | Evaluation |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Hospital A — Vashi** *(Recipient)* | `10` vials *(6 expired excl.)* | `20` | `0` | — | Needs `50` total (`40` deficit, `60m` deadline) |
| **Hospital B — Nerul** | `80` vials | `20` | **`60`** | **`30 min`** (`25m + 5m`) | **Recommended full donor (`40` vials; `20` surplus remains)** |
| **Hospital D — Belapur** | `100` vials | `20` | `80` | `55 min` (`50m + 5m`) | Alternative full donor (Rank 2) |
| **Hospital C — Airoli** | `30` vials *(10 quar. excl.)* | `15` | `15` | `25 min` (`20m + 5m`) | Partial fulfillment only (`15` of `40` needed) |
| **Hospital E — Kopar Khairane** | `15` vials | `15` | `0` | `23 min` (`18m + 5m`) | Unavailable (`0` surplus above safety stock) |

---

## Local Installation & Environment Configuration

**Prerequisites:** Node.js `>= 20` and npm.

```bash
cd web
npm install
cp .env.example .env.local
```

Configure `web/.env.local` (never commit real `.env.local` files or secret keys):

```bash
# Required for Connected Supabase Persistence & Auth
NEXT_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<your-supabase-publishable-key>
NEXT_PUBLIC_APP_URL=http://localhost:3000

# Required server-only variables for Gemini Hybrid Copilot (connected users)
GEMINI_API_KEY=<your-gemini-developer-api-key>
GEMINI_MODEL=gemini-3.5-flash-lite
```

Run locally:

```bash
cd web
npm run dev
```

Open `http://localhost:3000`.

---

## Database Setup Instructions (Supabase)

In the Supabase Dashboard SQL Editor (as `postgres` / database owner), execute the scripts in order:

1. [`supabase/schema.sql`](supabase/schema.sql)
2. [`supabase/security.sql`](supabase/security.sql)
3. [`supabase/functions.sql`](supabase/functions.sql)
4. [`supabase/seed.sql`](supabase/seed.sql)
5. [`supabase/verify.sql`](supabase/verify.sql) (read-only verification of RLS, privileges, seed parity)

Create demo Auth users in Supabase Authentication (`Email + Password`), then grant facility memberships via SQL Editor (see [`supabase/README.md`](supabase/README.md#L83-L94) for role SQL). To inspect or safely quarantine non-canonical pre-release test artifacts without disabling immutable ledger triggers, review [`supabase/cleanup-test-records.sql`](supabase/cleanup-test-records.sql).

---

## Testing Commands & Verified Results

```bash
cd web
npm run typecheck          # Strict TypeScript compilation check
npm test                   # Local domain, Supabase foundation, & AI/security suites
npm run lint               # ESLint checks
npm run build              # Production Next.js build (Turbopack)
```

- **Verified isolated clean-checkout suite (December 10, 2026; `npm run typecheck`, `npm test`, `npm run lint`, `npm run build`):**
  - `npm run typecheck`: Passed (`0` errors)
  - `npm test`: **50 / 50 passed** across 8 suites (32 domain and regression tests, 11 Supabase foundation tests, and 7 Copilot tests).
  - `npm run lint`: Passed (`0` errors, `0` warnings)
  - `npm run build`: Passed (`Next.js 16.5.1` production bundle including `ƒ /api/copilot`, `◐ /`, `◐ /passport/[medicineId]`)
- **Release refinements:** Shared donor eligibility rules enforce safety stock, compatible storage and valid quantities; dispatch revalidates allocation totals and usable batches. Dashboard selectors and projected shortage coverage are separated from the app shell. The portable test runner uses isolated temporary directories. Clean-checkout typecheck generates Next.js route types. HTTP smoke checks confirmed the home page and Medicine Passport on the isolated production build; full interactive browser and live database tests were not repeated.
- **Previously Executed Remote Integration Suite (`npm run test:integration`):**
  - **4 / 4 passed** against the live Supabase project (`axruajknginmufigkzql`) verifying anonymous rejection, direct DML/cross-facility denial, emergency deadline/idempotency constraints, `receiveStock` persistence, separation of duties on transfer approval, and end-to-end isolated inventory conservation (`52` units preserved). *(Opt-in via `RUN_SUPABASE_INTEGRATION=1`; not re-run during release packaging to avoid creating additional remote test rows.)*
- **Previously executed live Gemini smoke & browser verification (original release; not repeated for this revision):**
  - Verified live `POST /api/copilot` responses using `gemini-3.5-flash-lite` (HTTP `200`, `source: "gemini"`, zero console errors).

---

## Deployment Instructions (GitHub & Vercel)

1. Push the single `main` branch to a **public** GitHub repository (see release handoff commands; verify `.env*` files are excluded and repository size stays well under the 10 MB limit).
2. Import the repository in **Vercel** and set the **Root Directory** to `web`.
3. Configure **Production Environment Variables** in Vercel (use a **freshly rotated** Gemini API key; never expose `GEMINI_API_KEY` with `NEXT_PUBLIC_`):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `NEXT_PUBLIC_APP_URL` *(update to your deployed `https://<app>.vercel.app` URL for QR Medicine Passports)*
   - `GEMINI_API_KEY` *(server-only)*
   - `GEMINI_MODEL=gemini-3.5-flash-lite` *(server-only)*
4. Deploy and smoke-test both Guest Demo exploration and Authenticated Connected Gemini Copilot responses.

---

## Known Limitations

- **Simulated Network Telemetry:** Hospital coordinates, capacities, consumption histories, and corridor arrival times (`transit + 5m prep`) are simulated demonstration planning figures (`is_simulated = TRUE`), not real hospital feeds or live traffic routing.
- **Process-Local Rate Limiting:** `SlidingWindowRateLimiter` protects individual Node instances in connected mode; public guest Copilot defaults to deterministic responses so stateless serverless scaling cannot expose `GEMINI_API_KEY` to distributed abuse without adding Redis/Upstash rate limiting.
- **Map Tiles:** MapLibre basemap styling fetches public vector/raster map tiles when online and gracefully degrades to an offline SVG spatial corridor schematic when restricted.
