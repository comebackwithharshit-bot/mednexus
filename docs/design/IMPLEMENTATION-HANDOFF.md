# MEDNEXUS — Implementation Handoff & Engineering Constraints

*This document prepares future frontend implementation once a Stitch visual direction is approved and `DESIGN.md` is generated. No application code has been written in this phase.*

---

## 1. Hackathon Build Budget Strategy (~270 Minutes Total)

To stay safely within a ~270-minute solo build window:
- **Cartography:** Implement the Navi Mumbai 5-hospital network as a clean, responsive, keyboard-accessible **SVG vector map** with interactive `<button>` markers and curved `<path>` transfer corridors. Avoid heavy third-party map SDKs or external tile dependencies that risk offline/CORS/styling delays.
- **State Architecture:** Model a single client-side deterministic store covering:
  - Facilities (`Hospital A`–`E` with coordinates, usable stock, eligible surplus, safety buffer, simulated ETA, and contact info)
  - Operating Mode (`preventive` | `emergency` | `simulation`)
  - Active Proposal State (`proposed` → `awaiting_confirmation` → `reserved` → `dispatched_sim` → `reconciled`)
  - Timeline, Expiry Batch Watch, and Procurement Queue records
- **Progressive Scope:** Deliver the Command Centre screen at 100% polish first, backed by lightweight working drawers/modals for **Medicine Passport**, **Facility Contacts**, **Transfer Authorization Confirmation**, **Emergency SOS**, **Expiry Watch**, **Procurement Queue**, and **Contextual AI Copilot** (deterministic rule-backed explanations tied to live UI state).

---

## 2. Anticipated Component Architecture

```text
src/
├── app/ or pages/
│   └── CommandCentrePage          # Top-level layout + skip link + mode/facility state
├── components/
│   ├── layout/
│   │   ├── GlobalCommandBar       # Identity, facility switcher, search, mode toggle, SOS CTA
│   │   ├── PipelineRibbon         # 10-stage closed-loop status bar (Concept B) or NavRail (Concept A)
│   │   └── ResponsiveDrawer       # Accessible modal/drawer with focus trap & overscroll-behavior: contain
│   ├── map/
│   │   ├── NetworkMapCanvas       # Responsive SVG corridor map + layer/node filters + disclaimer legend
│   │   ├── HospitalMarker         # Accessible <button> marker (shape + icon + color + tabular label)
│   │   └── TransferCorridorArc    # SVG dashed route arc + simulated ETA callout
│   ├── triage/
│   │   ├── IncidentDossier        # Selected incident metrics (usable, needed, deficit, window)
│   │   ├── DonorComparisonView    # Sortable/selectable comparison table (keyboard-accessible map alt)
│   │   ├── DecisionRationaleCard  # Embedded AI explanation + "Ask Copilot" trigger
│   │   └── AuthorizationFooter    # Sticky approval gate with clear Proposal vs Reserved state
│   ├── operations/
│   │   ├── OperationalTimeline    # Chronological milestones (incident, dispatch, expiry, PO)
│   │   ├── ExpiryWatchPreview     # Near-expiry batch list & preventive transfer trigger
│   │   └── ProcurementPreview     # Suggested reorder quantities & supplier lead-time notes
│   └── modals/
│       ├── ApprovalConfirmModal   # Human sign-off gate: batch check, reserve delta, confirm action
│       ├── MedicinePassportDrawer # Batch IDs, expiry dates, consumption rate, safety threshold
│       ├── EmergencySosModal      # Confirmed high-priority shortage broadcast simulation
│       └── CopilotDrawer          # Context-scoped Q&A preloaded with current incident constraints
└── data/
    └── scenario3am.ts             # Single source of truth for Hospital A–E & Medicine X numbers
```

---

## 3. Interaction & State Specifications

Every critical action must produce a visible, deterministic UI consequence and preserve human authorization:

| Interaction | User Action | Visible System Consequence |
| :--- | :--- | :--- |
| **Select Hospital Marker** | Click marker or press `Enter`/`Space` on marker or donor row | Highlights node on map and donor list; updates corridor preview, ETA margin, and AI constraint note; announces selection via `aria-live="polite"`. |
| **Search Medicine / Hospital** | Type in search bar (shortcut `/`) | Filters facilities/medicines in dropdown with Up/Down arrow selection; selecting `Medicine X` focuses Hospital A shortage; empty queries show reset action. |
| **Filter Available Stock** | Toggle `All`, `Eligible Donors`, `Shortage`, or `Unavailable` | Dims or hides non-matching markers and filters donor rows; displays inline empty state with `"Reset filters"` button if zero match. |
| **Open Medicine Passport** | Click `Open Medicine Passport` | Opens side drawer (`overscroll-behavior: contain`) showing batch IDs, usable vs. reserved stock, daily burn rate, and expiry dates. |
| **View Batch Expiry** | Select `Expiry Watch` tab/preview | Lists simulated near-expiry batches with days remaining and preventive redistribution eligibility. |
| **Review Urgent Alert** | Click alert in Notification Centre or Incident Header | Focuses Hospital A, Vashi incident and highlights the 60-minute delivery cutoff. |
| **Activate Emergency SOS** | Click `Emergency SOS` button | Opens confirmation dialog requiring explicit confirmation before marking incident as `SOS Broadcast Active (Simulated)`—never silently auto-transfers stock. |
| **Compare Donor Hospitals** | Inspect Donor Comparison Table / List | Shows side-by-side usable surplus, simulated ETA, cutoff buffer, and full vs. partial fulfillment status using `tabular-nums`. |
| **Inspect Transfer Constraints** | Hover/focus constraint tags or click `Ask Copilot` | Displays safety-stock retention rule (e.g., Nerul keeps `20u` after sending `40u`) and delivery window feasibility. |
| **Create / Modify Transfer Proposal** | Click `Adjust Split / Modify Quantity` | Opens inline quantity editor validating `1 <= qty <= eligibleSurplus`; shows live post-transfer stock preview at both facilities. |
| **Approve Transfer Proposal** | Click `Approve Transfer Proposal` → Confirm in Modal | Transitions state from `Proposal Only` → `Reserved (40u at B)` → `Simulated Dispatch (25m ETA)` with an option to `Simulate Receipt & Reconcile` to complete the closed loop (`A = 50u, B = 20u`). |
| **Open Facility Contact** | Click `Vashi Pharmacy Contact` or node contact link | Displays simulated pharmacy duty desk phone/extension and on-call coordinator details inside a clean popover/drawer. |
| **Switch Operating Mode** | Select `Preventive`, `Emergency`, or `Simulation` | `Preventive` foregrounds forecast & expiry watch; `Emergency` locks focus on active critical deficits; `Simulation` shows before-vs-after intervention delta banner without mutating verified baseline counts. |
| **Access Operational Calendar** | Click `Risk Calendar` in nav | Opens compact schedule drawer mapping upcoming expiry dates, reorder cutoffs, and simulated shift handovers. |
| **Open Contextual AI Copilot** | Click `Ask Copilot about constraints` | Opens context-bound drawer pre-seeded with Hospital A/B/C/D constraints; cites only verified scenario numbers. |

---

## 4. Accessibility & Web Interface Guidelines Checklist (Pre-Implementation)

All generated frontend code must satisfy these checks (to be audited later via `web-design-guidelines`):

1. **Contrast & Color Semantics:**
   - Maintain `>= 4.5:1` for ordinary text and `>= 3:1` for large headings, borders, and UI icons.
   - Never rely on color alone: pair every hospital status with a distinct marker geometry/icon and text status label.
   - For Concept A (dark mode), set `color-scheme: dark` on `<html>`, `<meta name="theme-color" content="#0B1117">`, and explicit `<select>` foreground/background styles.
2. **Keyboard & Focus Management:**
   - Provide a skip link (`Skip to main command workspace`) as the first focusable element.
   - Use semantic `<button type="button">` for all actions and `<a href>`/`<Link>` for route navigation (never `<div onClick>`).
   - Provide visible `:focus-visible` outlines (`2px solid` with `2px` offset); never use `outline: none` without replacement.
   - Sticky headers and footers must not obscure focused elements (`scroll-padding` / `scroll-margin-top`).
   - All map interactions must have full keyboard equivalents in the Donor Comparison Table/List.
3. **Typography, Formatting & Numbers:**
   - Apply `font-variant-numeric: tabular-nums` on every stock count, ETA, percentage, and timestamp.
   - Use true ellipsis `…` (`"Loading…"`, `"Search medicine, batch, hospital…"`), non-breaking spaces where units attach (`40&nbsp;units`), `Intl.DateTimeFormat` / `Intl.NumberFormat`, and `translate="no"` on `MEDNEXUS` and facility codes (`HOSP-A-VSH`).
4. **Forms, Modals & Motion:**
   - Every form input must have an explicit `<label>` (`htmlFor`), `name`, and inline error below the field; never block paste.
   - Drawers and confirmation modals must trap focus, support `Escape` close, restore trigger focus on close, and set `overscroll-behavior: contain`.
   - Animate `transform` and `opacity` only (never `transition: all` or layout properties); honor `@media (prefers-reduced-motion: reduce)` by disabling transitions completely.
5. **Responsive Breakpoints (`1440px`, `1024px`, `390px`):**
   - Minimum `44×44px` tap targets for `Emergency SOS`, `Approve Transfer Proposal`, and mobile controls.
   - Zero horizontal overflow (`overflow-x`) on `390px` mobile; emergency incident summary and human approval gate appear first above the fold.
