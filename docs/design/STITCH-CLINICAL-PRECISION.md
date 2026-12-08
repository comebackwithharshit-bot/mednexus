# Stitch Prompt — Concept B: CLINICAL PRECISION

Copy everything inside the prompt block below directly into Google Stitch.

---

```markdown
Design a single desktop web application screen for MEDNEXUS, a Predictive Healthcare Supply Chain Intelligence Platform ("Predict. Connect. Coordinate. Protect."). This is a daytime-friendly, Swiss-inspired healthcare resource coordination workspace—not a consumer wellness app, patient portal, or dark gaming dashboard—designed for hospital inventory managers, pharmacy leads, and authorized approvers verifying stock positions, expiry risks, and emergency redistribution proposals.

Screen Objective: Present an authoritative, calm, and high-clarity command centre on a 1440 × 960 desktop canvas where the inventory manager reads left-to-right from the urgent clinical shortage dossier & human approval gate (left ledger) to the regional geographic network, donor comparison matrix, and chronological operational schedule (right canvas).

Creative Direction:
- Atmosphere: Warm Swiss clinical dossier meets modern cartographic precision. Density: 7/10 (structured editorial tables and clear typographic rhythm), Variance: 7/10 (top horizontal navigation + pipeline ribbon with zero left sidebar, left-docked incident & approval dossier, split right-hand map + donor matrix/timeline), Motion: 2/10 (quiet, tactile feedback, zero distracting animations).
- Visual philosophy: Paper-clean light surfaces separated by crisp 1px mineral rules, generous internal padding around dense numbers, restrained medical teal and clinical status semantics, and zero decorative card clutter.

**DESIGN SYSTEM (REQUIRED):**
- Platform: Web, Desktop-first (1440 × 960px canvas, adapting cleanly to 1024px tablet and 390px mobile)
- Theme: Light mode, warm clinical alabaster and pure paper-white surfaces
- Primary Canvas Background: Clinical Alabaster (#F6F7F5) for outer page background and subtle structural separation
- Elevated Paper Surface: Pure Clinical White (#FFFFFF) for left incident dossier, donor matrix table, timeline panel, and top header
- Recessed Control Surface: Mineral Mist (#ECEFEA) for search input, table column headers, and inactive mode segments
- Map Palette: Pale Estuary (#E5ECF0) for water channels, Soft Limestone (#F2F4F0) for terrain, Cartographic Stone (#D5DBD4) for road corridors
- Borders & Dividers: Hairline Ash (#D8DDD6) crisp 1px solid borders and horizontal row dividers (flat hierarchy, no drop-shadow soup)
- Text Primary: Obsidian Ink (#161B1D) for headings, facility names, and primary numerical figures (never #000000)
- Text Secondary: Slate Charcoal (#4A5459) for clinical rationale, workflow descriptions, and table cells
- Text Muted: Clinical Pewter (#5B666B) for timestamps, unit labels, and secondary metadata (meets >= 5.0:1 contrast)
- Primary Interactive Accent (Single Accent): Deep Clinical Teal (#0F6E6E; hover #0B5757; tint #EAF4F4; focus ring #0F6E6E) for primary approval button, active navigation tab, and keyboard focus outlines
- Semantic Critical / Shortage: Surgical Crimson (#B92B27) for Emergency SOS button, 3px urgent dossier edge indicator, and critical shortage markers; tint #FDF2F2, border #E8B4B2, text #8C1D1A
- Semantic Warning / Expiry Risk: Clinical Ochre (#A8620A) for partial fulfillment and near-expiry warnings; tint #FEF7EC, border #EAD0A8, text #7D4806
- Semantic Success / Eligible Surplus: Botanical Sage-Green (#1F7A4D) for full-fulfillment eligible donors; tint #EFF8F3, border #B4DEC6, text #165938
- Semantic Simulated Transit: Steel Cobalt (#2C628F) for simulated route arc and transit ETA indicators; tint #F0F6FA, border #BFD5E6, text #1E4668
- Typography: Display & UI Sans: Satoshi (400, 500, 700; tight -0.02em heading tracking; crisp editorial contrast). Numerical & Batch Mono: JetBrains Mono (400, 500, 600) with `tabular-nums` on all stock quantities, ETAs, window margins, and batch dates. Do NOT use Inter or generic serif fonts.
- Font Scale: Top identity 15px/700; Dossier hero heading 20px/700; Section titles 15px/700; Body 14px/400 (line-height 1.5, max 65ch width); Table & numerical Mono 13px/500; Metadata 12px/500 (minimum 12px).
- Spacing & Radii: 4px base grid (8px/12px/16px/24px). Structural zones separated by 1px #D8DDD6 rules; Buttons and inputs 6px radius; Map callout tags 4px radius; Status badges 4px radius.
- Buttons & Controls: Primary CTA solid #0F6E6E with white text (44px height); Secondary outline button #FFFFFF fill with 1px #D8DDD6 border and #161B1D text; Emergency SOS button solid #B92B27 with white alert icon and text (44px height). Every critical action displays an explicit text label.

**Page Structure & Dimensions (1440 × 960 Desktop — No Left Sidebar):**

1. **Top Utility & Mode Header (1440 × 60px, #FFFFFF, bottom border 1px #D8DDD6):**
   - Left: MEDNEXUS wordmark + vertical 1px divider + Facility Switcher (`Hospital A, Vashi · HOSP-A-VSH` dropdown) + `03:00 AM` simulation timestamp tag.
   - Center: Primary horizontal module navigation (`Command Centre` [active #0F6E6E bottom underline], `Inventory & Passports`, `Forecasting`, `Expiry Watch`, `Procurement`, `Risk Calendar`) — replaces any vertical sidebar.
   - Right: Contextual Search input (`260px` width, #ECEFEA fill, placeholder `"Search medicine, batch, hospital…"`), Operating Mode selector (`Preventive` | `Emergency` [active crimson-bordered state] | `Simulation`), Notifications icon with count (`3`), User badge (`Dr. R. Kulkarni`), and `Emergency SOS` button (#B92B27 fill, white text, 44px height).

2. **Closed-Loop Pipeline Sub-Bar (1440 × 40px, #F6F7F5, bottom border 1px #D8DDD6):**
   - Full-width operational status strip displaying the 10-step connected workflow as compact horizontal stages (`Inventory Data → Risk Detection → Donor Discovery → Transfer Proposal → [Awaiting Human Approval] → Stock Reserve → Simulated Dispatch → Receipt → Reconciliation → Forecast Update`), with the active step highlighted in Deep Clinical Teal (#0F6E6E) and a right-aligned concise network summary: `1 Critical Shortage · 3 Eligible Donors · 0 Units Reserved`.

3. **Main Two-Zone Editorial Workspace (1440 × 860px, CSS Grid: Left Dossier 420px / Right Canvas 1020px):**

   **3A. Left Triage & Human Authorization Dossier (420 × 860px, #FFFFFF, right border 1px #D8DDD6, flex-column with sticky footer):**
   - **Priority Incident Header (padding 20px, left accent bar 3px #B92B27, bottom border 1px #D8DDD6):**
     * Status pill (`Critical Shortage · 60 min window` in #FDF2F2 with #8C1D1A text and alert icon) + `03:00 AM`.
     * Heading: `Medicine X — Hospital A, Vashi`
     * Clean 2×2 Swiss numerical ledger (JetBrains Mono):
       - `Usable Inventory: 10 units`
       - `Immediate Need: 50 units`
       - `Additional Needed: 40 units` (highlighted in #8C1D1A)
       - `Delivery Cutoff: 60 minutes`
     * Quick clinical links: `Open Medicine Passport` and `Vashi Pharmacy Contact`.
   - **AI Decision Intelligence Callout (padding 16px 20px, #F6F7F5 tint, left 3px #0F6E6E rule, bottom border 1px #D8DDD6):**
     * Title: `Recommended Transfer Proposal` (inline operational brief, not a floating chat bubble).
     * Rationale copy: `"Select Hospital B (Nerul) for single-source fulfillment of 40 units. Simulated 25-minute transit clears the 60-minute cutoff by 35 minutes while preserving 20 units of local reserve at Nerul."`
     * Secondary action link: `Ask Copilot about constraints`.
   - **Expiry & Procurement Watch Preview (padding 16px 20px, compact 2-row clinical list):**
     * Row 1 (`Expiry Intelligence`): `Batch Watch · Simulated Expiry Alert` — link `Review Expiry Watch`.
     * Row 2 (`Procurement Planning`): `Safety Buffer Replenishment` — link `Open Procurement Queue`.
   - **Sticky Human Authorization Footer (pinned bottom of 420px column, #FFFFFF, top border 1px #D8DDD6, padding 16px 20px):**
     * Explicit stock-state confirmation line: `Proposal Only — Stock Not Yet Reserved` (`Current at A: 10u` → `Proposed from B: +40u` → `Projected at A: 50u`).
     * Full-width primary button: `Approve Transfer Proposal (40 units)` (#0F6E6E fill, white text, 44px height) + secondary outline button below or beside: `Adjust Split / Reject`.

   **3B. Right Primary Visual & Analytical Canvas (1020 × 860px, stacked top/bottom):**
   - **Top Zone — Geographic Network Visualization (1020 × 500px, #E5ECF0 / #F2F4F0 cartographic canvas, bottom border 1px #D8DDD6):**
     * Top-left compact Filter Strip (#FFFFFF, 1px #D8DDD6 border): Medicine selector (`Medicine X`) + Node filter (`All 5 Hospitals` | `Eligible Donors (3)` | `Unavailable (1)`).
     * Clean light-mode vector map of Navi Mumbai corridor showing all 5 facilities with distinct geometric markers + crisp white Swiss typographic callout flags (1px border, never overlapping):
       - **Hospital A, Vashi** (Crimson square-diamond shortage pin): `10u usable / 50u req (-40u)`
       - **Hospital B, Nerul** (Teal-ringed green selected donor pin): `+60u surplus · 25m sim. ETA`
       - **Hospital C, Airoli** (Ochre triangle-badge partial pin): `+15u surplus · 20m sim. ETA`
       - **Hospital D, Belapur** (Green circular alternative pin): `+80u surplus · 50m sim. ETA`
       - **Hospital E, Kopar Khairane** (Muted gray crossed pin): `0u surplus · Unavailable`
     * Smooth dashed Steel Cobalt (#2C628F) proposed transfer corridor from **Hospital B, Nerul → Hospital A, Vashi** with inline tag: `Proposed Transfer: 40u · 25m simulated ETA`.
     * Bottom-left Map Legend (#FFFFFF, 1px #D8DDD6 border) with explicit note: `Transport ETAs are simulated estimates, not live dispatch tracking.`
   - **Bottom Zone — Donor Matrix & Operational Schedule (1020 × 360px, CSS Grid split: 620px Left / 400px Right):**
     * **Left (`620 × 360px`, #FFFFFF, right border 1px #D8DDD6): Eligible Donor Comparison Matrix**
       - Crisp Swiss data table (`font-variant-numeric: tabular-nums`) comparing all 4 candidate facilities for `40 units` requested:
         * `Hospital B, Nerul` | `60u surplus` | `25m sim. ETA` | `+35m buffer` | `Full (40u)` | `[Selected]`
         * `Hospital C, Airoli` | `15u surplus` | `20m sim. ETA` | `+40m buffer` | `Partial (15u)` | `Select`
         * `Hospital D, Belapur` | `80u surplus` | `50m sim. ETA` | `+10m buffer` | `Full (40u)` | `Select`
         * `Hospital E, Kopar Khairane` | `0u surplus` | `—` | `—` | `Unavailable` | `Disabled`
     * **Right (`400 × 360px`, #FFFFFF): Operational Timeline**
       - Vertical chronological schedule connecting the 3 AM crisis with expiry & procurement:
         * `03:00 AM` — Critical shortage flagged at Hospital A, Vashi (`10u` remaining).
         * `03:05 AM` — Proposal awaiting authorized sign-off (`40u` from Nerul).
         * `03:30 AM` — Projected simulated receipt & stock reconciliation (`50u` total at A).
         * `05:30 AM` — Simulated batch expiry check (`Expiry Watch` entry).
         * `09:00 AM` — Scheduled replenishment order review (`Procurement` entry).

**Interaction & State Specifications:**
- Selecting any row in the Donor Comparison Matrix or marker on the map updates the proposed route arc, stock projection (`Current` / `Proposed Reserve` / `Post-Transfer`), and AI rationale immediately.
- Clicking `Approve Transfer Proposal (40 units)` triggers an explicit authorization confirmation modal (`overscroll-behavior: contain`) displaying batch verification and approver identity before converting status from `Proposal Only` to `Reserved` and `Simulated Dispatch`.
- Clicking `Open Medicine Passport`, `Expiry Watch`, `Procurement`, or `Risk Calendar` opens focused sub-views or structured drawers while preserving top-bar Emergency SOS access.
- Include structured skeleton table/map loaders, inline validation/error states with actionable recovery steps, and explicit empty-filter guidance.

**Responsive Adaptation:**
- **1440px Desktop:** Top horizontal navigation + pipeline sub-bar, 420px left dossier, 1020px right map + split bottom matrix/timeline.
- **1024px Laptop/Tablet:** Pipeline ribbon condenses to current + adjacent stages; left dossier narrows to 360px (sticky footer keeps Approve CTA visible); bottom donor matrix and timeline stack cleanly inside the right column without horizontal scroll.
- **390px Mobile:** Single-column clinical triage stack: sticky compact header with `Emergency SOS` (44px tap target) → Priority Incident Ledger & sticky `Approve Transfer Proposal` → Donor Comparison cards → collapsible Map preview → Operational Timeline.

**Accessibility & Strict Visual Anti-Patterns:**
- Target WCAG 2.2 AA: >= 4.5:1 contrast across all ink/surface pairs, 2px `#0F6E6E` `:focus-visible` outlines, keyboard-accessible table alternative to map pins, `aria-live="polite"` status announcements, and full `prefers-reduced-motion` compliance.
- STRICTLY AVOID: Oversized KPI card grids, dark neon themes, purple accents, floating AI chat bubbles, glassmorphism, generic 24px+ rounded SaaS cards, all-caps decorative eyebrows, fake live indicators, icon-only critical actions, pure `#000000`, `Inter` font, or unverified metrics.
```
