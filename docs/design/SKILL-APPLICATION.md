# MEDNEXUS — Skill Application, Conflict Resolution & Limitations

## 1. Workspace & Registry Verification

- **Verified Working Directory:** `/home/computer/mednexus`
- **Workspace Contents at Inspection:** Contains only `.agents/` (no `src/`, `package.json`, `DESIGN.md`, or git repository).
- **Verified Project-Level Skills Read in Full:**
  1. `.agents/skills/frontend-design/SKILL.md`
  2. `.agents/skills/taste-design/SKILL.md`
  3. `.agents/skills/enhance-prompt/SKILL.md`
  4. `.agents/skills/web-design-guidelines/SKILL.md`
  5. `.agents/skills/web-design-guidelines/references/command.md`

---

## 2. Skill Responsibility & Applied Instructions

### `frontend-design`
- **Applied:**
  - Subject-grounded visual identity inspired by healthcare logistics, cartographic control towers, and Swiss clinical information systems rather than SaaS templates.
  - Deliberate restraint: no tracked-out ALL-CAPS eyebrows above every heading, no middle-dot meta strings (`A · B · C`), no `WORD — fragment` headers, no `→` appended to button/link copy, and no identical rounded card grids.
  - Active-voice operational copywriting where button labels match exact state outcomes (e.g., `Approve Transfer Proposal`, `Open Medicine Passport`, `Trigger Emergency SOS`).
  - Two-pass planning and self-critique before finalizing directions; line lengths constrained under 80 characters for prose/rationale blocks.
  - Visual structure (1px borders, tabular dividers, spatial hierarchy) encodes workflow sequence and ownership rather than decorating empty space.

### `taste-design`
- **Applied:**
  - Explicit atmosphere calibration (Density, Variance, Motion scores) tailored per concept.
  - Color discipline: no pure black (`#000000`), no neon purple/blue glows, no oversaturated accents (primary interactive accent saturation kept below 80%), consistent temperature within each concept.
  - Typography rules: `Inter` and generic system/editorial serifs banned; paired modern geometric/neo-grotesque sans with dedicated monospace for numeric/dashboard density (`Geist` + `Geist Mono` for Concept A; `Satoshi` + `JetBrains Mono` for Concept B).
  - Grid-first layout architecture (`CSS Grid` over brittle `calc()` flexbox math), clear spatial separation without overlapping text/elements, and explicit "Never Do" anti-pattern guardrails inside each design specification.
  - Component rules: hairline dividers over heavy box shadows in dense operational zones; clear form label placement (above input, error below); structured skeleton loaders instead of circular spinners.

### `enhance-prompt`
- **Applied:**
  - Structured Stitch prompt pipeline: Platform + Viewport definition → `DESIGN SYSTEM (REQUIRED)` with descriptive color names, HEX codes, and functional roles → numbered `Page Structure` with spatial regions and approximate pixel dimensions → concrete realistic domain data → explicit interaction and responsive behavior.
  - Replaced vague UI descriptions ("top bar", "sidebar", "map area") with unambiguous Stitch-interpretable components (segmented operating mode selector, tabular donor comparison matrix, contextual inline rationale callout, sticky authorization footer).

### `web-design-guidelines` & `references/command.md`
- **Applied (Design-Planning Level):**
  - `font-variant-numeric: tabular-nums` enforced for all unit counts, ETAs, margins, and batch timestamps.
  - Semantic HTML hierarchy (`<header>`, `<nav>`, `<main>`, `<aside>`, `<button>` for actions, `<a>` for links), skip-to-main link, visible `:focus-visible` outlines, and sticky headers/footers prevented from obscuring focused elements.
  - Explicit text + icon + color redundancy on all status badges and map markers; zero icon-only critical actions.
  - Proper typography punctuation (`…` ellipsis in search placeholders and loading states, non-breaking spaces where appropriate, `Intl.DateTimeFormat` / `Intl.NumberFormat` in implementation handoff).
  - `prefers-reduced-motion` compliance, `transform`/`opacity`-only transitions (never `transition: all`), `overscroll-behavior: contain` on drawers/modals, `color-scheme: dark` on `<html>` for Concept A, and `translate="no"` guidance for facility codes and brand identifiers.

---

## 3. Priority-Ordered Conflict Resolutions

Where skill guidelines conflicted with each other or with MEDNEXUS requirements, resolutions followed the protocol hierarchy (Safety → Official Requirements → Healthcare Usability/Accessibility → Functional Clarity → Visual Distinction → Decorative Aesthetics):

1. **Product Name vs. `taste-design` Anti-Pattern:**
   - *Conflict:* `taste-design` bans `"Nexus"` as a generic placeholder name.
   - *Resolution:* **MEDNEXUS** is the mandatory official competition product name and is preserved. Generic placeholder hospital/person names (e.g., "Acme", "John Doe") remain banned.
2. **Perpetual Micro-Interactions vs. Healthcare Emergency Usability & `web-design-guidelines`:**
   - *Conflict:* `taste-design` recommends perpetual infinite-loop micro-interactions (Pulse, Float, Shimmer) on active dashboard components, whereas `frontend-design`, `web-design-guidelines`, and Section 12 warn against distracting autoplay animations >5s, fake live indicators, and motion fatigue during high-stress triage.
   - *Resolution:* Perpetual loops and decorative pulses are **prohibited**. Motion is limited to crisp, interruptible state transitions (`150ms–220ms`, `transform`/`opacity` only) and fully suppressed under `prefers-reduced-motion: reduce`.
3. **Single Accent Rule vs. Clinical Semantic Status Coding:**
   - *Conflict:* `taste-design` specifies a maximum of 1 accent color.
   - *Resolution:* Each concept uses **exactly 1 primary interactive accent** (Cerulean Dispatch `#226DAA` in Concept A; Deep Clinical Teal `#0F6E6E` in Concept B) for primary CTAs, active tabs, and focus rings, paired with a strictly calibrated, muted clinical semantic scale (Critical/Shortage, Warning/Expiry, Success/Eligible Surplus, Simulated Transit) as required by Section 14 and healthcare safety.
4. **Landing-Page Hero Rules (`taste-design`) vs. Desktop Command Centre:**
   - *Conflict:* `taste-design` emphasizes inline-image hero headlines and `2.5rem` (40px) rounded cards for marketing pages.
   - *Resolution:* Rejected marketing-hero tropes (`2.5rem` pill cards, inline photos in headlines). Adopted crisp operational radii (`2px–8px`) and a Geographic Intelligence Workspace hero tailored to a `1440 × 960` control tower.
5. **Typography Case & Labels (`frontend-design` vs. `web-design-guidelines`):**
   - *Conflict:* `frontend-design` warns against all-caps labels and favors conversational sentence case; `references/command.md` mentions Chicago Title Case for headings/buttons.
   - *Resolution:* Avoided ALL-CAPS eyebrow labels everywhere; used clean sentence case for prose/helper copy and concise Title Case for primary action buttons (`Approve Transfer Proposal`, `Emergency SOS`) while prioritizing unmistakable clinical clarity.

---

## 4. Missing Dependencies & Explicit Limitations

1. **No Application Source Code Yet:** `web-design-guidelines` (`file:line` audit) cannot be executed until frontend components are implemented. All rules have been translated into preventive specifications in `IMPLEMENTATION-HANDOFF.md`.
2. **No `DESIGN.md` at Workspace Root:** Intentionally omitted during this planning phase per Section 21 until human visual direction is approved. Because `enhance-prompt` normally reads `DESIGN.md`, each standalone Stitch prompt embeds a complete `DESIGN SYSTEM (REQUIRED)` section directly.
3. **External URLs & Stitch MCP Not Accessed:** `enhance-prompt` cites `https://stitch.withgoogle.com/docs/learn/prompting/` and `taste-design` lists `StitchMCP`. Per Section 23 execution constraints and offline safety boundaries, no external web requests or Stitch MCP calls were performed. Prompts are authored strictly from the inspected local skill files and product brief.
4. **No Automated Browser/Accessibility Testing Yet:** WCAG 2.2 AA compliance targets are engineered into color contrast math, focus order, and semantics, but cannot be claimed as verified until tested against rendered code.
