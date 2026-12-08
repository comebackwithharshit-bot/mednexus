# MEDNEXUS — Predictive Healthcare Supply Chain Intelligence Platform

**Predict. Connect. Coordinate. Protect.**

MEDNEXUS is a regional healthcare resource coordination platform built for hospital inventory managers, pharmacy leads, and supply-chain coordinators. Rather than acting as a conventional single-hospital admin panel or patient portal, MEDNEXUS connects regional facilities through a shared, deterministic inventory intelligence network to anticipate shortages, prevent medicine expiry waste, recommend constraint-checked transfers, and support procurement planning.

> **Simulation Notice:** All hospital facilities, medicine SKUs, batch quantities, consumption histories, supplier shipments, and transport arrival estimates in this repository are **fictional simulated data** (`isSimulated: true`). MEDNEXUS is not connected to live hospital systems, external GPS feeds, or production authentication.

---

## Problem Statement

Healthcare facilities frequently experience localized medicine stockouts alongside surplus or near-expiry stock at neighboring hospitals within the same metropolitan corridor. During acute events—such as a **03:00 AM critical shortage**—coordinators must quickly distinguish usable unreserved stock from expired, quarantined, or reserved inventory, evaluate eligible donor facilities without breaching donor safety buffers, verify delivery deadlines, and maintain an auditable human-authorization gate before moving stock.

---

## Five Mandatory Capabilities

1. **Predictive Stockout Intelligence** (`web/src/domain/stockout.ts`)
   - Calculates average daily burn rate, usable unreserved inventory, estimated hours/days until stockout, immediate emergency deficit, and projected horizon shortages.
   - Separates confirmed incoming supplier shipments from uncertain/delayed shipments and handles zero-consumption or missing-history cases without `NaN` or `Infinity`.
2. **Medicine Expiry Intelligence** (`web/src/domain/expiry.ts`)
   - Computes days remaining per batch, enforces **FEFO (First Expiry, First Out)** ordering, excludes expired and quarantined batches from use or redistribution, estimates units likely to expire before consumption, and identifies preventive redistribution eligibility.
3. **Smart Resource Redistribution** (`web/src/domain/redistribution.ts`)
   - Evaluates candidate donor hospitals against exact medicine identity (`skuCode`, `strength`, `formulation`, `unit`), storage capability compatibility (`ambient`, `refrigerated`, `controlled`), minimum remaining transfer shelf-life, protected donor safety stock, and simulated arrival time (`transit + approval/prep <= delivery deadline`).
   - Ranks complete fulfillment above partial fulfillment, then fastest simulated arrival.
4. **Intelligent Procurement Planning** (`web/src/domain/procurement.ts`)
   - Computes non-negative reorder recommendations across planning horizon + supplier lead time + safety stock while subtracting usable unreserved stock, confirmed incoming shipments, and committed inbound transfers (`APPROVED`, `RESERVED`, `DISPATCHED`) without double-counting `RECEIVED` or unapproved `PROPOSED` transfers.
5. **Explainable AI Decision Intelligence** (`web/src/domain/decision-context.ts`)
   - Builds a structured `DecisionContext` grounded exclusively in verified deterministic calculations, paired with human-readable constraint explanations and explicit human-authorization indicators (ready for future Gemini API narration without allowing AI to fabricate stock numbers).

---

## Architecture

```text
/home/computer/mednexus
├── DESIGN.md                         # MEDNEXUS 2.0 light-first institutional design system
├── .gitignore                        # Root exclusions (node_modules, .next, env, secrets, caches)
├── README.md
├── docs/design/                      # Product context, Stitch reference, design review, handoff
└── web/                              # Next.js 16 + React 19 + TypeScript + Tailwind CSS v4
    ├── package.json
    └── src/
        ├── domain/                   # Pure, UI-independent supply-chain intelligence engine
        │   ├── types.ts
        │   ├── stockout.ts
        │   ├── expiry.ts
        │   ├── redistribution.ts
        │   ├── procurement.ts
        │   ├── workflow.ts           # Closed-loop state machine + inventory conservation
        │   ├── decision-context.ts
        │   └── __tests__/engine.test.ts
        ├── data/
        │   └── simulated-network.ts  # Fixed 03:00 AM clock, 5 hospitals, 10 simulated SKUs
        ├── app/                      # Next.js App Router entry & global theme tokens
        └── components/               # Enterprise UI shell (Overview, Map, Emergency Centre, Modules)
```

### Closed-Loop Transfer State Machine (`web/src/domain/workflow.ts`)
Every transfer progresses explicitly through:

`PROPOSED → APPROVED → RESERVED → DISPATCHED → RECEIVED → RECONCILED`  
*(plus explicit `REJECTED` and `CANCELLED` paths that release batch reservations cleanly)*

Key invariants enforced in pure code:
- Explicit human approver identity required at `APPROVED`; approval never auto-reserves or auto-dispatches.
- No duplicate batch reservations or duplicate receipts.
- Donor physical inventory decreases at `DISPATCHED`; recipient inventory increases at `RECEIVED`; total network stock (`facilityPhysicalUnits + inTransitUnits`) is conserved across every step.
- Every transition emits an immutable `AuditEvent`.

---

## Simulated Data & Baseline 03:00 AM Scenario

Fixed simulation clock: `2026-12-08T03:00:00+05:30` across five fictional Navi Mumbai hospitals and ten simulated medicine SKUs:

| Hospital | Medicine X Available | Safety Stock | Available for Transfer | Simulated Arrival (`transit + 5m prep`) | Evaluation |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Hospital A — Vashi** *(Recipient)* | `10` vials *(6 expired excl.)* | `20` | `0` | — | Needs `50` total (`40` additional needed, `60m` deadline) |
| **Hospital B — Nerul** | `80` vials | `20` | **`60`** | **`30 min`** (`25m + 5m`) | **Recommended donor (`40` vials; `20` surplus remains)** |
| **Hospital D — Belapur** | `100` vials | `20` | `80` | `55 min` (`50m + 5m`) | Alternative full donor (Rank 2) |
| **Hospital C — Airoli** | `30` vials *(10 quar. excl.)* | `15` | `15` | `25 min` (`20m + 5m`) | Partial fulfillment only (Rank 3) |
| **Hospital E — Kopar Khairane** | `15` vials | `15` | `0` | `23 min` (`18m + 5m`) | Unavailable (no surplus above safety stock) |

---

## Local Setup & Commands

Prerequisites: Node.js `>= 20` and npm.

```bash
cd web
npm install
npm run dev
```

Open `http://localhost:3000`.

### Verification Commands

```bash
cd web
npm run typecheck   # TypeScript strict check (tsc --noEmit)
npm test            # 13 deterministic domain unit tests (node:test)
npm run lint        # ESLint
npm run build       # Next.js production build
```

---

## Verified Check Results (Latest Checkpoint)

- **TypeScript (`npm run typecheck`):** Passed (`0` errors)
- **Domain Tests (`npm test`):** `13 / 13` passed (`0` failed, `0` skipped)
- **ESLint (`npm run lint`):** Passed (`0` warnings/errors)
- **Production Build (`npm run build`):** Passed (compiled and statically generated `/` and `/_not-found`)

---

## Current Limitations

- **Client-Side In-Memory State:** Updates during a session live in React state (`SimulationNetworkState`) and reset on page refresh or via `Reset Simulation`.
- **External Integrations Deferred:** Supabase persistence, production RBAC authentication, and server-side Gemini API narration are not wired yet.
- **Schematic Cartography:** The regional map is an SVG network schematic with simulated arrival estimates, not live GIS routing or GPS tracking.
