# MEDNEXUS — Product Context & Operational Specification

## 1. Product Identity & Positioning

- **Product Name:** MEDNEXUS
- **Product Category:** Predictive Healthcare Supply Chain Intelligence Platform
- **Purpose:** Connect healthcare facilities through a shared inventory intelligence network that predicts medicine shortages, detects eligible surplus, identifies expiry risks, recommends redistribution, and supports procurement decisions.
- **Positioning:** A healthcare resource coordination system and regional supply-chain control tower — explicitly **not** a conventional hospital management dashboard, patient portal, e-pharmacy, or appointment booking tool.
- **Product Philosophy:**
  - *Predict. Connect. Coordinate. Protect.*
  - AI recommends; humans authorize; software coordinates; verified inventory data governs decisions.

---

## 2. Official Competition Requirements (PromptWars 2026)

The platform must visibly communicate and structurally support five principal capabilities without overwhelming the primary operator in the initial viewport:

1. **Predictive Stockout Intelligence** — Forecasts critical depletions using inventory records and historical consumption rates before zero-stock occurs.
2. **Medicine Expiry Intelligence** — Monitors batch-level shelf life, flags imminent expiry hazards, and prioritizes near-expiry usable stock for safe redistribution or intervention.
3. **Smart Resource Redistribution** — Matches deficit facilities with eligible regional donors based on transferable surplus, delivery window, and safety-stock buffers.
4. **Intelligent Procurement Planning** — Generates replenishment and purchase-order recommendations when network redistribution is insufficient or lead times require external restocking.
5. **AI Decision Intelligence** — Provides explainable, constraint-aware operational recommendations inline with verified data, never replacing human sign-off.

### Simulation Scope & Guardrails
- Operates on digital inventory records, historical consumption, batch expiry metadata, and simulated supply-chain/transport data.
- No real hospital integration, live GPS dispatch, or physical medicine movement is executed or claimed.
- Simulated transport ETAs and stock projections must be explicitly labeled as simulated estimates, never live telemetry.

---

## 3. Target User Personas & Operational Needs

### Primary Users
1. **Hospital Inventory Managers** — Responsible for batch integrity, stock reconciliation, safety buffers, expiry prevention, and procurement sign-off.
2. **Healthcare Supply-Chain Coordinators** — Responsible for cross-facility balancing, emergency shortage triage, donor matching, and transfer tracking across regional hospital networks.
3. **Authorized Hospital Approvers** — Clinical/pharmacy leads authorized to validate constraints, approve stock reservations, and authorize inter-hospital transfers.

### Operational Priorities
- Rapid incident discovery under high cognitive load (e.g., 03:00 AM critical shortage).
- Clear risk prioritization without decorative noise or buried alerts.
- Strict distinction between **usable inventory**, **eligible transferable surplus**, and **reserved stock**.
- Minimal interaction friction from alert → donor comparison → human authorization.
- Full traceability across batches, proposals, reservations, and reconciliation.

---

## 4. Product Experience Architecture

### Full System Scope (Secondary Modules & Entry Points)
- Network Command Centre *(primary screen designed in this phase)*
- Interactive Hospital Network Map
- Medicine Inventory & Batch Profiles (Medicine Passport)
- Stockout Forecasting
- Expiry Intelligence
- Surplus Detection
- Emergency SOS
- Donor Hospital Matching
- Transfer Requests & Human Approvals
- Inventory Reservation
- Estimated Delivery Times (Simulated)
- Dispatch & Receipt Tracking
- Procurement Recommendations
- Operational Risk Calendar
- Facility Contact Directory
- Context-Aware AI Copilot
- Notification Centre
- Facility Switching & Authorized Access
- Operating Modes: **Preventive**, **Emergency**, and **Simulation** (including crisis simulation and before-vs-after intervention analysis)

### Initial Screen Scope
Only **one command-centre screen** is designed at this stage. Secondary modules are represented through structured navigation, compact operational previews, and contextual drill-down entry points (e.g., `Open Medicine Passport`, `Facility Contact`, `Risk Calendar`, `Procurement Queue`, `Ask Copilot`).

---

## 5. Closed-Loop Operational Workflow

All UI panels and actions reinforce a single connected operational loop rather than isolated widgets:

```text
Inventory Data
  → Risk Detection
  → Eligible Donor Discovery
  → Transfer Recommendation
  → Human Authorization (Required Gate)
  → Stock Reservation
  → Simulated Dispatch
  → Receipt Confirmation
  → Inventory Reconciliation
  → Updated Forecasting
```

---

## 6. Signature Scenario — The 3 AM Crisis (Baseline Simulation Data)

Both Concept A and Concept B use the exact same fictional scenario and numbers so stakeholders can compare layout clarity and emergency usability directly.

- **Timestamp:** `03:00 AM`
- **Affected Facility:** **Hospital A, Vashi**
  - Affected Item: **Medicine X**
  - Current usable inventory: `10 units`
  - Immediate requirement: `50 units`
  - Additional requirement (deficit): `40 units`
  - Required delivery window: `60 minutes`
- **Candidate Donor Facilities:**
  - **Hospital B, Nerul** — Eligible transferable surplus: `60 units` | Simulated ETA: `25 minutes` | Status: **Full fulfillment eligible** (leaves `20 units` safety buffer at Nerul if `40 units` are transferred; `35 minutes` margin inside 60-minute window).
  - **Hospital C, Airoli** — Eligible transferable surplus: `15 units` | Simulated ETA: `20 minutes` | Status: **Partial fulfillment only** (would leave `25 units` unmet deficit).
  - **Hospital D, Belapur** — Eligible transferable surplus: `80 units` | Simulated ETA: `50 minutes` | Status: **Alternative full donor** (tight `10 minutes` margin before 60-minute window).
  - **Hospital E, Kopar Khairane** — Eligible transferable surplus: `0 units` | Status: **Unavailable for this request**.

### Scenario Integrity Rules
- The AI-recommended transfer (`40 units` from **Hospital B, Nerul** to **Hospital A, Vashi**) is a **proposal awaiting human approval**, **not** a completed transfer or already-reserved stock.
- Available stock, transferable surplus, and reserved stock must remain visually and textually distinct.
- Any secondary timeline items (e.g., upcoming expiry or procurement review) must be explicitly marked as simulated schedule placeholders and must not fabricate clinical claims or live traffic guarantees.

---

## 7. Operating Modes

1. **Preventive Mode** — Focuses on forecast horizons, near-expiry redistribution opportunities, and scheduled procurement before shortages become acute.
2. **Emergency Mode** *(active in the 03:00 AM signature scenario)* — Elevates active critical stockout incidents, locks focus on eligible donor fulfillment within the required delivery window, and surfaces the Emergency SOS entry point.
3. **Simulation Mode** — Enables coordinators to model disruption scenarios and inspect before-versus-after intervention outcomes without altering verified inventory records.
