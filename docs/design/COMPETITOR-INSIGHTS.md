# MEDNEXUS — Competitor & Reference Technology Insights

*Research pass conducted on 2026-12-09 using publicly accessible documentation and product pages. No private dashboards or proprietary source code were accessed.*

---

## 1. Sources Accessed

1. **Bluesight ShortageCheck** — `https://bluesight.com/drug-shortage-software/`
2. **OpenLMIS (Open-Source Logistics Management Information System)** — `https://openlmis.org/product/features/`
3. **Tecsys Elite Pharmacy Inventory Management (PIMS)** — `https://www.tecsys.com/eu/elite-healthcare-solutions/pharmacy-inventory-management`
4. **India e-Aushadhi / DVDMS (MoHFW & C-DAC public documentation)** — `cdac.in`, `pib.gov.in`, `e-aushadhi.gov.in`, and state DVDMS references
5. **MapLibre GL JS** — `https://maplibre.org/maplibre-gl-js/docs/`

---

## 2. Observed Capabilities & Practical Product Principles

### Bluesight ShortageCheck
- **Days-on-Hand & Urgency Ranking:** Translates raw unit counts into remaining days/hours-on-hand and ranks shortages by clinical urgency and impact date rather than presenting undifferentiated tables.
- **Blended Intelligence & Single Coordination Hub:** Combines site-level inventory with external/supply risk signals and centralizes cross-site reallocation plans into a single coordination workspace.
- **MEDNEXUS Takeaway:** Surface **days/hours until stockout** and **ranked urgency** prominently on Overview and Emergency Centre; keep communication/rationale inline with the affected hospital rather than scattered across tabs.

### OpenLMIS
- **Electronic Stock Cards & Granular Transactions:** Strictly separates **Receipts** (incoming stock), **Issues/Transfers** (outgoing stock), **Physical Stock Counts**, and **Adjustments** (expired/damaged losses) at the **Lot/Batch** level.
- **FEFO Compliance & Stock-to-Requisition Linkage:** Enforces First-Expired-First-Out depletion and feeds batch stock positions directly into reorder/requisition recommendations.
- **MEDNEXUS Takeaway:** Separate **Add Medicine** (creating a new SKU identity + optional initial batch) from **Receive Stock** (logging a new lot/batch against an existing medicine without overwriting existing batches), and log explicit audit events for every receipt and adjustment.

### Tecsys Elite PIMS
- **End-to-End Track-and-Trace & Storage Visibility:** Tracks medication lots from receiving dock across satellite facilities, including **temperature-controlled / refrigerated** and specialized storage rules.
- **Cross-Node Expiry Redistribution:** Identifies near-expiry stock at low-burn nodes and facilitates redistribution to higher-demand sites before spoilage.
- **MEDNEXUS Takeaway:** Make **Medicine Passport** a true digital batch identity view (identity, storage rule, FEFO lots, network availability, audit history, and scannable QR verification).

### India e-Aushadhi / DVDMS (MoHFW / C-DAC)
- **Standardized Item Codification & Quality/Quarantine Separation:** Uses uniform item codes (SKU + strength + formulation + unit) and explicitly separates **quarantined / unapproved** batches from usable distribution stock.
- **Automated Reorder Levels & Inter-Facility Balancing:** Combines automated indent/reorder thresholds with inter-depot/inter-facility transfers and role-based approval accountability.
- **MEDNEXUS Takeaway:** Preserve strict identity matching (`skuCode`, `strength`, `formulation`, `unit`), keep quarantined/expired stock visibly isolated in Medicine Passports and Batch Records, and maintain an explicit human approval gate before stock reservation.

### MapLibre GL JS (Geographic Visualization)
- **Open-Source Licensing & Attribution:** MapLibre GL JS is **BSD-3-Clause** open-source software. When paired with OpenStreetMap-derived raster or vector tiles, attribution (`© OpenStreetMap contributors`) via `AttributionControl` is required under ODbL.
- **Resilient Rendering:** External tile servers may be unreachable on restricted networks or offline demos.
- **MEDNEXUS Takeaway:** Pair real Navi Mumbai coordinates (`simulatedLat`, `simulatedLng`) with an interactive **MapLibre GL JS** map using an open-attribution OpenStreetMap/CARTO style **plus** an automatic, seamless fallback to the interactive Navi Mumbai SVG schematic whenever WebGL or external tiles are unavailable—explicitly noting that hospital locations and ETAs are fictional demonstration data.

---

## 3. Targeted MEDNEXUS Improvements Derived from Research

1. **Inventory Lifecycle Clarity (from OpenLMIS & DVDMS):** Add dedicated **Add Medicine** and **Receive Stock** drawers with strict validation, duplicate-SKU protection, and audit trail generation, ensuring new SKUs show `"Insufficient consumption history"` rather than fabricated burn rates.
2. **Digital Medicine Passport + Offline-Safe QR (from Tecsys & OpenLMIS):** Upgrade Medicine Passport into a full 5-section identity record with a dedicated `/passport/[medicineId]` route and a locally generated SVG/PNG QR code (`qrcode` MIT package—zero third-party QR API calls).
3. **Real Calendar & Proactive Deduplicated Notifications (from ShortageCheck & DVDMS):** Replace flat lists with an interactive Month/Week/Agenda Risk Calendar and a deduplicated Notification Centre with All/Unread tabs, severity filters, and non-blocking emergency shortage toasts.
4. **Grounded Contextual Copilot (from TecsysIQ & ShortageCheck):** Add a bottom-right MEDNEXUS Copilot launcher backed strictly by `DecisionContext` and live domain calculations, with a typed service boundary ready for future Gemini API integration.
