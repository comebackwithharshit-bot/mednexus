# DESIGN.md — MEDNEXUS Enterprise Healthcare Intelligence Design System

## 1. Visual Identity & Philosophy

- **Brand Lockup:** `MEDNEXUS` — `Healthcare Supply Intelligence`, paired with a minimal geometric teal cross-and-node SVG mark (`MednexusMark` and `/icon.svg`).
- **Direction:** Spatial Healthcare Intelligence — calm, authoritative, light-first enterprise operations software designed for hospital inventory managers, pharmacy leads, and regional supply-chain coordinators.
- **First-Impression Positioning:** Overview opens directly into the operational workspace with `"Network intelligence."` (`32–34px` bold display heading) and `"Predict shortages. Connect resources. Protect medicine availability."`, an unobtrusive dismissible orientation strip, interactive risk summary metrics, Priority Incident Queue, and live spatial map.
- **Principles:** Clarity over decoration, human-readable clinical copy, generous whitespace, strict numeric scannability, non-stale stage action labels (`Review and Approve` → `Reserve Stock` → `Dispatch` → `Confirm Receipt` → `Reconcile`), and clear separation between routine regional oversight (`Overview`) and acute shortage triage (`Emergency Centre`).

## 2. Color Tokens

### Light Appearance (Default)
- **Canvas (`#F5F7F6`):** Primary workspace background.
- **Primary Surface (`#FFFFFF`):** Cards, data tables, top header, sidebar, drawers, and dialogs.
- **Secondary Surface (`#EDF2EF`):** Table headers, recessed controls, search inputs, and inactive segmented backgrounds.
- **Primary Text (`#182720`):** Headings, primary values, facility names, and active controls.
- **Secondary Text (`#53665C`):** Supporting clinical copy, table values, and metadata.
- **Border (`#DCE5DF`):** 1px structural rules and container dividers.
- **Primary Action (`#174E49`):** Restrained medical teal for primary CTAs, floating Copilot launcher, and focus rings (hover `#113C38`, on-primary `#FFFFFF`).
- **Critical (`#B42318` / soft `#FDF5F5` / border `#EACBC8`):** Urgent shortages and Emergency SOS actions.
- **Warning (`#986415` / soft `#FCF8ED` / border `#EBD8AC`):** Near-expiry risk alerts and partial fulfillment indicators.
- **Positive (`#26734D` / soft `#EDF7F1` / border `#B8DEC7`):** Eligible full-fulfillment donors, completed stages, and adequate stock.

### Optional Dark Mode (`[data-theme="dark"]`)
Preserved inside the sidebar footer & profile menu (`#101715` canvas, `#17211E` primary surface, `#1D2925` secondary surface, `#2D3B35` border, `#F2F6F4` primary text, `#A2B5AC` secondary text, `#83C5AC` interactive accent, `#C6E5D6` primary action surface with `#174E49` text) using semantic CSS variables synced to `document.documentElement`.

## 3. Typography & Scale

- **Font Family:** `Geist` (`--font-geist-sans`) for body (`14–15px`), navigation (`14px medium`), forms, and tables; `--font-display` (`"Manrope"`, falling back reliably to `Geist` without remote build failures) for brand wordmark (`20px bold`), page titles (`30–34px semibold`), section headings (`19px`), and key operational metrics (`28–34px tabular-nums`). `Geist Mono` is strictly reserved for SKU/lot/facility identifiers.
- **Type Scale:**
  - Page Titles: `26–30px`, weight `600`, `-0.02em` tracking
  - Important Operational Numbers: `24–32px`, weight `600`, `tabular-nums`
  - Section Headings: `17–20px`, weight `600`, `-0.015em` tracking
  - Body & Navigation: `14–15px`, line-height `1.5`
  - Table Headings: `13px`, weight `600`
  - Secondary Metadata: `12–13px`

## 4. Layout, Navigation & Core Workspaces

- **Spacing Scale:** `4, 8, 12, 16, 24, 32px`.
- **Radii:** `6px` (`rounded-md`) for inputs/buttons/controls, `8px–10px` (`rounded-lg`/`rounded-[10px]`) for structural panels and dialogs.
- **Navigation Architecture:** Collapsible sidebar (`224px` expanded / `64px` collapsed) grouped into **OPERATIONS** (`Overview`, `Hospital Network`, `Medicine Inventory`), **INTELLIGENCE** (`Predictive Intelligence`, `Procurement`, `Risk Calendar`), and **COORDINATION** (`Transfers`, `Emergency Centre`), with `Facility Contacts`, `Account`, and a clean `Demo workspace · Demonstration data only.` disclosure anchored in the footer.
- **Clean Global Header:** Active page context, facility selector, global search (`/` shortcut), Notification Centre bell (`All`/`Unread` tabs, severity filters, `Mark as read`, `Mark all read`, non-blocking critical toast), Profile menu (`Manager Sign-In & Roles`, light/dark toggle, `Restore Initial Demo Data`), and prominent `Emergency SOS` button.
- **Geographic Intelligence & Hospital Directory:** Uses MapLibre GL JS with static worker serving (`/maplibre/maplibre-gl-worker.mjs`), automatic `fitBounds` framing of all five facilities, OpenStreetMap raster tiles (`© OpenStreetMap contributors` ODbL attribution), GeoJSON haloed transfer corridors, optional `2D View` / `3D View` (38° camera pitch) presentation toggle, zoom/pan/fit controls, medicine & node-status filters, a calm automatic offline/WebGL-safe Navi Mumbai SVG schematic fallback with hospital-building markers and directional corridor indicators, a keyboard-accessible `Hospital List` mode, a contextual facility inspector drawer (`View Inventory`, `View Facility`, `Review Transfer`), and a searchable **Hospital Directory** table.
- **Functional Inventory & Digital Medicine Passport:** `Add Medicine` and `Receive Stock` drawers mutate shared client simulation state with full validation (non-negative quantities, duplicate SKU/identity/batch guards, storage compatibility checks, audit log entries, and `"Insufficient consumption history"` until daily consumption exists). Every medicine opens a 5-section **Digital Medicine Passport** (`Identity` specimen card with lightweight geometric verification seal, `Inventory Intelligence`, `Batch Traceability`, `Operational History`, `Network Availability`) paired with an offline QR code (`qrcode`) on a dedicated white quiet-margin card linking to `/passport/[medicineId]`.
- **Interactive Risk Calendar:** Recognizable Month grid (with up to 2 clickable event chips per cell, `Scheduled` solid vs `Predicted` outlined indicators, `Today` scenario pill, and compact mobile dots) and Agenda views derived strictly from simulation state, with schedule-kind (`All`/`Predicted`/`Scheduled`) and event-type filters and a slide-in event detail drawer.
- **MEDNEXUS Copilot:** Bottom-right deep-teal launcher with a once-per-session proactive insight bubble (~14s after opening), suggested operational queries, and a typed `CopilotService` interface currently backed by deterministic domain calculations and prepared for server-side Gemini API integration.
- **Authentication-Ready Account Modal:** Role & facility context sign-in UI with judge-friendly Demo Session continuity and explicit disclosure that Supabase authentication is pending backend integration.

## 5. Motion, Accessibility & Anti-Patterns

- **Motion & Selective Depth:** `160–220ms` cubic-bezier (`0.22, 1, 0.36, 1`) transitions (`mnx-drawer-in`, `mnx-panel-in`, `mnx-toast-in`) and layered elevation tokens (`--mnx-shadow-md`, `--mnx-shadow-lg`) applied selectively to hospital markers, transfer corridors, Digital Medicine Passport specimen headers, Copilot, and contextual drawers; suppressed completely under `prefers-reduced-motion: reduce`.
- **Accessibility:** Target WCAG 2.2 AA contrast, visible `:focus-visible` outlines, skip-to-content link, semantic `<nav>`, `<main>`, `<table>`, and `role="dialog"` markup, `40–44px` minimum emergency/primary tap targets, keyboard-accessible hospital list alternative alongside the map, and transparent disclosure of simulated hospital data, simulated ETAs, and local-only demonstration persistence.
- **Avoided:** Bento card sprawl, glowing/neon borders, glassmorphism, decorative AI sparkles, excessive pill badges, tiny icon-only critical actions, stale approval buttons, fabricated clinical advice, and fake live GPS/API claims.
