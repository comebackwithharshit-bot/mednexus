# Stitch Prompt — Concept A: MISSION CONTROL

Copy everything inside the prompt block below directly into Google Stitch.

---

```markdown
Design a single desktop web application screen for MEDNEXUS, a Predictive Healthcare Supply Chain Intelligence Platform ("Predict. Connect. Coordinate. Protect."). This is a regional healthcare logistics control tower—not a consumer wellness app, patient portal, or generic SaaS admin template—built for hospital supply-chain coordinators, inventory managers, and authorized approvers managing critical medicine shortages at 03:00 AM.

Screen Objective: Deliver an immediate, high-clarity 03:00 AM regional operations command centre on a 1440 × 960 desktop viewport where the operator instantly sees the regional hospital network state, the urgent Medicine X shortage at Hospital A (Vashi), eligible donor comparisons, AI decision rationale, upcoming expiry/procurement risks, and the required human approval gate—with the geographic network as the visual hero.

Creative Direction:
- Atmosphere: Midnight operations control tower (aviation/maritime dispatch precision) designed for low-glare night-shift triage. Density: 8/10 (high-density tabular clarity), Variance: 6/10 (asymmetric left-rail + dominant map + full-height right inspector + compact bottom chronology dock), Motion: 3/10 (calm, deterministic feedback, zero blinking or glowing animations).
- Visual philosophy: Crisp 1px structural dividers, restrained clinical semantics, and clean spatial separation. No floating chatbot bubbles, no KPI card grids, no decorative gradients, and no pure black.

**DESIGN SYSTEM (REQUIRED):**
- Platform: Web, Desktop-first (1440 × 960px canvas, adapting cleanly to 1024px tablet and 390px mobile)
- Theme: Dark mode (`color-scheme: dark`), matte midnight petroleum and deep slate surfaces
- Primary Background: Abyssal Petroleum (#0B1117) for outer canvas and command backdrop
- Elevated Panel Surface: Deep Slate Dock (#111922) for top command bar, navigation rail, and right incident inspector
- Interactive / Selected Surface: Graphite Instrument (#18232E) for selected table rows, active filters, and hover states
- Map Palette: Cartographic Abyss (#080D12) for water/creek channels, Naval Slate (#131D27) for landmass, Corridor Steel (#1F2D3B) for road arteries
- Borders & Dividers: Steel Rule (#243241) crisp 1px solid borders; zero drop-shadow clutter
- Text Primary: Clinical Frost (#EDF2F7) for headings, active values, and primary labels
- Text Secondary: Cool Mist (#9FB0C3) for operational descriptions and table body text
- Text Muted: Instrument Slate (#7F93A8) for timestamps, coordinates, and secondary metadata (meets >= 4.5:1 contrast)
- Primary Interactive Accent (Single Accent): Cerulean Dispatch (#226DAA; hover #2A7EC2; focus ring #63B3ED) for primary authorization button, active route highlight, and keyboard focus outlines
- Semantic Critical / Shortage: Signal Crimson (#C53535) for Emergency SOS button and critical shortage fill; tint surface #2B161B, border #6B282B, high-contrast text #F8B4B4
- Semantic Warning / Expiry Risk: Amber Caution (#D48B2A) for partial fulfillment and expiry alerts; tint surface #281E12, border #66451B, text #F3C98B
- Semantic Success / Eligible Surplus: Triage Emerald (#2E9E6B) for full-fulfillment eligible donors; tint surface #12271F, border #225A41, text #9BE2BE
- Semantic Simulated Transit: Telemetry Cyan (#4E9BB8) for simulated transfer corridor lines and ETA tags
- Typography: Display & UI Sans: Geist (400, 500, 600; tight -0.02em heading tracking; sentence-case labels; max 65ch prose width). Numerical & Telemetry Mono: Geist Mono (400, 500, 600) with `tabular-nums` on all quantities, ETAs, timestamps, and facility codes. Do NOT use Inter or serif fonts.
- Font Scale: Top identity 15px/600; Panel titles 16px/600; Incident hero title 18px/600; Body 13.5px/400 (line-height 1.45); Table/Telemetry Mono 12.5px/500; Micro-metadata 12px/400 (never smaller than 12px).
- Spacing & Radii: 4px base grid (8px/12px/16px/20px). Structural panels: 0px–4px crisp corners; Buttons/inputs: 6px radius; Status pills: 4px radius (no oversized rounded cards).
- Buttons & Controls: Primary CTA solid #226DAA with crisp white text (44px height); Secondary button 1px #243241 border on #18232E; Emergency SOS button solid #C53535 with white text and warning icon (minimum 44px height). Every critical action has an explicit text label.

**Page Structure & Dimensions (1440 × 960 Desktop):**

1. **Global Command Bar (1440 × 56px, fixed top, #111922, bottom border 1px #243241):**
   - Left: MEDNEXUS wordmark with geometric medical-node emblem, vertical divider, Facility Context Selector (`Hospital A, Vashi · HOSP-A-VSH` dropdown), and `03:00 AM` operational clock badge.
   - Center-Left: Command Search Input (340px width, 36px height, #0B1117 fill, 1px #243241 border, magnifying glass icon, placeholder `"Search medicine, batch, or hospital…"` with `/` shortcut badge).
   - Right: Segmented Operating Mode control (`Preventive` | `Emergency` [active crimson-tinted segment `#2B161B` with `#C53535` border] | `Simulation`), Notifications button with icon + `"3"` badge, Authorized Approver chip (`Dr. R. Kulkarni · Approver`), and a prominent `Emergency SOS` button (#C53535 fill, white icon + text, 44px height).

2. **Left Navigation Rail (64px width × 904px height, #111922, right border 1px #243241, expandable to 208px):**
   - Vertical icon-and-tooltip navigation rail (with expand button at top) covering the core modules: `Command Centre` (active #226DAA left indicator bar), `Network Map`, `Inventory & Passports`, `Stockout Forecast`, `Expiry Watch`, `Redistribution`, `Procurement`, and `Risk Calendar`. Bottom utility icons for `Facility Contacts` and `Access Settings`.

3. **Main Workspace Grid (1376 × 904px, CSS Grid: Left Column 916px / Right Column 460px):**

   **3A. Geographic Intelligence Workspace (916 × 748px, top-left hero canvas, #080D12 map backdrop):**
   - Top-left floating instrument bar (no blur): Medicine Filter (`Medicine X · Critical`), Node Filter (`All 5 Facilities` | `Eligible Donors (3)` | `Shortage (1)`), and Layer toggles (`Transfer Corridors`, `Delivery Radius`).
   - Top-right compact Network Situation Strip (#111922, 1px #243241 border): single concise line reading `1 Critical Shortage · 3 Eligible Donors · Proposal Awaiting Human Approval` (no multi-card KPI grid).
   - Vector cartographic map of the Navi Mumbai hospital corridor showing 5 distinct nodes with dual-encoded shapes (icon + color + persistent data tag, never color alone):
     * **Hospital A, Vashi** (Crimson diamond alert marker): `10u usable / 50u needed · -40u deficit · 60m window`
     * **Hospital B, Nerul** (Emerald double-ring target marker, selected): `+60u eligible surplus · 25m simulated ETA`
     * **Hospital C, Airoli** (Amber half-ring marker): `+15u eligible surplus · 20m simulated ETA (Partial)`
     * **Hospital D, Belapur** (Emerald outline marker): `+80u eligible surplus · 50m simulated ETA`
     * **Hospital E, Kopar Khairane** (Muted gray crossed-circle marker): `0u eligible surplus · Unavailable`
   - Prominent curved dashed directional transfer arc in Telemetry Cyan (#4E9BB8) connecting **Hospital B, Nerul → Hospital A, Vashi**, with an inline route badge: `Proposed Route: 40 units · 25 min simulated ETA`.
   - Bottom-left Map Legend (#111922, 1px #243241 border): clearly defines node states and includes an explicit disclaimer: `ETAs and routes are simulated planning estimates, not live GPS telemetry.`

   **3B. Bottom Chronological Dock (916 × 156px, below map, #0E151C, top border 1px #243241):**
   - Compact tab bar at top-left of dock: `Operational Timeline` (active) | `Expiry & Batch Risk (2)` | `Procurement Queue (1)`.
   - Horizontal chronological event track showing connected closed-loop milestones:
     * `03:00 AM (Now)` — **Stockout Alert Logged**: Hospital A, Vashi drops to `10u` Medicine X (`50u` immediate demand).
     * `03:05 AM (Pending)` — **Human Approval Gate**: Proposed `40u` reserve & dispatch from Hospital B, Nerul.
     * `03:30 AM (Sim. Target)` — **Simulated Receipt & Reconciliation**: Projected +40u arrival inside 60m cutoff (25m simulated transit).
     * `05:30 AM (Expiry Watch)` — **Batch Expiry Alert**: Simulated near-expiry batch watch flagged for preventive redistribution review.
     * `09:00 AM (Procurement)` — **Replenishment PO Review**: Threshold reorder recommendation queued for Hospital A safety buffer.

   **3C. Right Incident & Redistribution Inspector (460 × 904px, full-height right dock, #111922, left border 1px #243241):**
   - **Header Zone (padding 16px, bottom border 1px #243241):**
     * Severity badge (`CRITICAL STOCKOUT RISK` in #2B161B with crimson icon) + timestamp `03:00 AM`.
     * Title: `Medicine X — Hospital A, Vashi`
     * Crisp 3-column tabular stock breakdown (using Geist Mono): `Usable Stock: 10 units` | `Immediate Need: 50 units` | `Shortfall: 40 units` + `Delivery Window: 60 min`.
     * Inline text-link actions: `Open Medicine Passport` and `Contact Vashi Pharmacy`.
   - **Closed-Loop Progress Strip:** Compact 6-node horizontal step bar showing current stage: `Inventory → Risk → Donor Match → Proposal → [Approval Required] → Reserve & Dispatch`.
   - **Donor Candidates Comparison List (scrollable middle zone):**
     * Section header: `Donor Candidate Comparison (40 units needed)` with constraint tags `>= 40u preferred` and `<= 60m window`.
     * Ranked compact rows (not equal rounded cards):
       1. **Hospital B, Nerul** *(Recommended Primary)* — `60u eligible surplus` | `25m sim. ETA` | `Full 40u (+20u Nerul buffer)` | `35m window margin` [Selected with #226DAA left bar].
       2. **Hospital C, Airoli** *(Fast Partial)* — `15u eligible surplus` | `20m sim. ETA` | `Partial only (-25u unmet)` | `40m window margin`.
       3. **Hospital D, Belapur** *(Alternative Full)* — `80u eligible surplus` | `50m sim. ETA` | `Full 40u` | `10m tight margin`.
       4. **Hospital E, Kopar Khairane** *(Unavailable)* — `0u eligible surplus` | `Ineligible`.
   - **Integrated AI Decision Rationale (embedded panel, #18232E, left border 3px #226DAA):**
     * Header: `Decision Intelligence · Proposal Rationale` (not a chat widget).
     * Concise explanation: `"Hospital B (Nerul) fulfills 100% of the 40-unit deficit in 25 min simulated transit while retaining 20 units of local safety stock, avoiding split-transfer overhead from Airoli + Belapur."`
     * Inline action button: `Ask Copilot about constraints` (opens contextual drawer on demand).
   - **Sticky Human Authorization Footer (pinned bottom, #111922, top border 1px #243241, padding 16px):**
     * Explicit stock-state clarity row: `Status: Proposal Only (Stock Not Yet Reserved)` | `Proposed Reserve at B: 40u` | `Post-Transfer at A: 50u`.
     * Action row: Primary button `Approve Transfer Proposal (40u)` (#226DAA, full remaining width, 44px height) + Secondary button `Modify Quantity` (#18232E, 1px #243241 border, 44px height).

**Interaction & State Specifications:**
- Clicking any hospital marker on the map or row in the donor list synchronizes map highlight, corridor preview, and inspector details; clicking `Approve Transfer Proposal (40u)` opens an inline confirmation step showing batch ID and recipient sign-off before transitioning stock from `Proposal` to `Reserved` and `Simulated Dispatch`.
- Searching in the Command Search input filters medicines/hospitals with keyboard Up/Down navigation; pressing `Emergency SOS` triggers a high-priority confirmation dialog to broadcast urgent deficit status without bypassing human authorization.
- Switching between `Preventive`, `Emergency`, and `Simulation` modes updates map emphasis and timeline projections without losing selected context; switching tabs in the bottom dock exposes Expiry Intelligence and Procurement Planning immediately.
- Include subtle skeleton loading placeholders for map/donor updates, clear inline error banners with recovery actions, and empty states explaining how to broaden filters.

**Responsive Adaptation:**
- **1440px Desktop:** Full asymmetric layout (64px rail + 916px map/timeline + 460px inspector).
- **1024px Laptop/Tablet:** Left rail stays 64px; map narrows to ~580px width and inspector holds 380px width; bottom timeline collapses to 2 condensed milestone rows with horizontal scroll-free wrapping.
- **390px Mobile:** Single-column emergency-first stack: compact sticky header with `Emergency SOS` (44px tap target) → Critical Incident Summary & `Approve Transfer Proposal` card immediately at top → expandable Donor Comparison list → collapsible Map preview → Chronological Timeline. Zero horizontal page overflow.

**Accessibility & Strict Visual Anti-Patterns:**
- Target WCAG 2.2 AA: >= 4.5:1 contrast for all text, visible 2px `#63B3ED` `:focus-visible` rings, semantic `<button>`/`<nav>`/`<main>`/`<aside>` landmarks, keyboard-selectable map node alternatives in the list, `aria-live="polite"` for proposal status changes, and `prefers-reduced-motion` disabling all transitions.
- STRICTLY AVOID: SaaS KPI card grids, oversized rounded rectangles (no 24px–40px card radii), neon glows, purple/cyan gradients, glassmorphism blur, all-caps eyebrows, floating AI chatbot widgets, fake live GPS claims, icon-only critical actions, pure `#000000`, `Inter` font, or unverified metrics.
```
