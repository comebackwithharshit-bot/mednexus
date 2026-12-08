# DESIGN.md — MEDNEXUS 2.0 Enterprise Healthcare Intelligence Design System

## 1. Visual Identity & Philosophy

**Direction:** Institutional Healthcare Intelligence — calm, authoritative, light-first enterprise operations software designed for hospital inventory managers, pharmacy leads, and supply-chain coordinators.  
**Principles:** Clarity over decoration, human-readable operational language, generous whitespace, strict numeric scannability, and clear separation between routine network oversight (`Network Overview`) and acute shortage triage (`Emergency Centre`).

## 2. Color Tokens

### Light Appearance (Default)
- **Canvas (`#F7F8FA`):** Primary workspace background.
- **Primary Surface (`#FFFFFF`):** Cards, data tables, top header, sidebar, drawers, and dialogs.
- **Secondary Surface (`#F0F3F4`):** Table headers, recessed controls, search inputs, and inactive segmented backgrounds.
- **Primary Text (`#18232D`):** Headings, primary values, facility names, and active controls.
- **Secondary Text (`#52616B`):** Supporting clinical copy, table values, and metadata.
- **Border (`#DFE5E8`):** 1px structural rules and container dividers.
- **Primary Action (`#174E49`):** Restrained medical teal for primary CTAs, active tabs, and focus rings (hover `#123E3A`).
- **Critical (`#B42318` / soft `#FEF3F2` / border `#FECDCA`):** Urgent shortages and Emergency SOS actions.
- **Warning (`#986415` / soft `#FFFAEB` / border `#FEDF89`):** Near-expiry risk alerts and partial fulfillment indicators.
- **Positive (`#26734D` / soft `#ECFDF3` / border `#ABEFC6`):** Eligible full-fulfillment donors, completed stages, and adequate stock.

### Optional Dark Mode (`[data-theme="dark"]`)
Preserved as an opt-in preference inside the profile menu (`#111519` canvas, `#1B2127` surface, `#2B7A72` teal accent, `#30383F` border) using semantic CSS variables so all components adapt consistently without compromising light-first ergonomics.

## 3. Typography & Scale

- **Font Family:** `Geist` for all interface text, headings, labels, and ordinary sentences. `Geist Mono` is reserved strictly for SKU/lot identifiers and tabular numeric cells alongside `font-variant-numeric: tabular-nums`.
- **Type Scale:**
  - Page Titles: `26–28px`, weight `600`, `-0.02em` tracking
  - Important Operational Numbers: `24–30px`, weight `600`, `tabular-nums`
  - Section Headings: `17–19px`, weight `600`, `-0.015em` tracking
  - Body & Navigation: `14–15px`, line-height `1.5`
  - Secondary Metadata: `12–13px`

## 4. Layout, Spacing & Radii

- **Spacing Scale:** `4, 8, 12, 16, 24, 32px`.
- **Radii:** `6px` (`rounded-md`) for inputs/buttons/controls, `8px–10px` (`rounded-lg`/`rounded-[10px]`) for structural panels and dialogs.
- **Navigation Architecture:** Collapsible sidebar (`224px` expanded / `64px` collapsed) grouped into **OPERATIONS** (`Overview`, `Hospital Network`, `Medicine Inventory`), **INTELLIGENCE** (`Predictive Intelligence`, `Procurement`, `Risk Calendar`), and **COORDINATION** (`Transfers`, `Emergency Centre`), with facility contacts, account context, and simulation controls anchored at the bottom.
- **Clean Global Header:** Page context, active facility selector, global search (`/` shortcut), Notification Centre bell with filterable unread alerts, Profile menu, and prominent `Emergency SOS` button.

## 5. Motion, Accessibility & Anti-Patterns

- **Motion:** `120–200ms` ease-out transitions on `color`, `background-color`, `border-color`, `opacity`, and `transform`; completely suppressed under `prefers-reduced-motion: reduce`.
- **Accessibility:** Target WCAG 2.2 AA contrast, visible `:focus-visible` outlines, skip-to-content link, semantic landmarks and `<button>`/`<table>` markup, `44px` minimum emergency/primary tap targets, keyboard-accessible hospital list alternative alongside the interactive SVG corridor map, and explicit disclosure of simulated data and simulated arrival estimates.
- **Avoided:** Bento card sprawl, glowing/neon borders, glassmorphism, decorative AI sparkles, excessive pill badges, tiny icon-only critical actions, and raw developer terminology in primary clinical copy.
