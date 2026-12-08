"use client";

import { useState } from "react";
import type {
  DonorCandidateEvaluation,
  FacilityId,
  HospitalFacility,
  MedicineDefinition,
  MedicineId,
  RedistributionEvaluationResult,
  StockoutRiskAssessment,
  TransferProposal,
} from "@/domain/types";
import type { NodeFilterMode } from "../types";

interface FacilityMapPoint {
  readonly x: number;
  readonly y: number;
  readonly tagOffsetX: number;
  readonly tagOffsetY: number;
  readonly tagWidth: number;
}

const FACILITY_COORDS: Record<string, FacilityMapPoint> = {
  "hosp-c-airoli": {
    x: 360,
    y: 74,
    tagOffsetX: 22,
    tagOffsetY: -22,
    tagWidth: 200,
  },
  "hosp-e-kopar": {
    x: 390,
    y: 166,
    tagOffsetX: 22,
    tagOffsetY: -22,
    tagWidth: 220,
  },
  "hosp-a-vashi": {
    x: 275,
    y: 252,
    tagOffsetX: -226,
    tagOffsetY: -22,
    tagWidth: 204,
  },
  "hosp-b-nerul": {
    x: 428,
    y: 342,
    tagOffsetX: 22,
    tagOffsetY: -22,
    tagWidth: 206,
  },
  "hosp-d-belapur": {
    x: 558,
    y: 412,
    tagOffsetX: 22,
    tagOffsetY: -22,
    tagWidth: 206,
  },
};

const BASE_W = 880;
const BASE_H = 480;

interface NetworkMapCanvasProps {
  readonly facilities: readonly HospitalFacility[];
  readonly medicines: readonly MedicineDefinition[];
  readonly activeMedicine: MedicineDefinition;
  readonly onSelectMedicine: (medicineId: MedicineId) => void;
  readonly recipientFacilityId: FacilityId;
  readonly recipientAssessment: StockoutRiskAssessment;
  readonly redistribution: RedistributionEvaluationResult;
  readonly selectedFacilityId: FacilityId | null;
  readonly onSelectFacility: (facilityId: FacilityId) => void;
  readonly activeTransfer: TransferProposal | null;
  readonly facilityUsableMap: Readonly<Record<FacilityId, number>>;
  readonly onOpenFacilityDetails?: (facilityId: FacilityId) => void;
  readonly heightClass?: string;
}

function getArcPath(from: FacilityMapPoint, to: FacilityMapPoint): string {
  const midX = (from.x + to.x) / 2;
  const midY = (from.y + to.y) / 2;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const ctrlX = midX - dy * 0.16;
  const ctrlY = midY + dx * 0.16;
  return `M${from.x},${from.y} Q${Math.round(ctrlX)},${Math.round(ctrlY)} ${to.x},${to.y}`;
}

export function NetworkMapCanvas({
  facilities,
  medicines,
  activeMedicine,
  onSelectMedicine,
  recipientFacilityId,
  recipientAssessment,
  redistribution,
  selectedFacilityId,
  onSelectFacility,
  activeTransfer,
  facilityUsableMap,
  onOpenFacilityDetails,
  heightClass = "h-[380px] lg:h-[430px]",
}: NetworkMapCanvasProps) {
  const [nodeFilter, setNodeFilter] = useState<NodeFilterMode>("all");
  const [viewMode, setViewMode] = useState<"map" | "list">("map");
  const [zoomLevel, setZoomLevel] = useState<number>(1);

  const candidateByFacility = new Map<FacilityId, DonorCandidateEvaluation>();
  for (const c of redistribution.rankedCandidates) {
    candidateByFacility.set(c.donorFacility.id, c);
  }

  const eligibleCount = redistribution.rankedCandidates.filter(
    (c) => c.eligible
  ).length;

  const recipientPoint =
    FACILITY_COORDS[recipientFacilityId] ?? FACILITY_COORDS["hosp-a-vashi"];

  const selectedDonorCandidate =
    (selectedFacilityId && selectedFacilityId !== recipientFacilityId
      ? candidateByFacility.get(selectedFacilityId)
      : null) ??
    redistribution.recommendedDonor ??
    null;

  const selectedDonorPoint = selectedDonorCandidate
    ? FACILITY_COORDS[selectedDonorCandidate.donorFacility.id] ?? null
    : null;

  // Compute SVG viewBox centered around recipient/corridor when zoomed in
  const vbWidth = Math.round(BASE_W / zoomLevel);
  const vbHeight = Math.round(BASE_H / zoomLevel);
  const focusX = selectedFacilityId
    ? FACILITY_COORDS[selectedFacilityId]?.x ?? 410
    : 410;
  const focusY = selectedFacilityId
    ? FACILITY_COORDS[selectedFacilityId]?.y ?? 240
    : 240;
  const vbX = Math.max(
    0,
    Math.min(BASE_W - vbWidth, Math.round(focusX - vbWidth / 2))
  );
  const vbY = Math.max(
    0,
    Math.min(BASE_H - vbHeight, Math.round(focusY - vbHeight / 2))
  );

  const inspectedFacilityId =
    selectedFacilityId ??
    redistribution.recommendedDonor?.donorFacility.id ??
    recipientFacilityId;
  const inspectedFacility = facilities.find(
    (f) => f.id === inspectedFacilityId
  );
  const inspectedCandidate = candidateByFacility.get(inspectedFacilityId);
  const inspectedIsRecipient = inspectedFacilityId === recipientFacilityId;

  return (
    <section
      aria-label="Navi Mumbai hospital network visualization"
      className="bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-lg overflow-hidden flex flex-col"
    >
      {/* Clean Map Toolbar */}
      <div className="px-4 py-3 border-b border-[var(--mnx-border)] flex flex-wrap items-center justify-between gap-2.5 bg-[var(--mnx-surface)]">
        <div className="flex flex-wrap items-center gap-2">
          <div>
            <label htmlFor="overview-map-medicine" className="sr-only">
              Filter network map by medicine
            </label>
            <select
              id="overview-map-medicine"
              value={activeMedicine.id}
              onChange={(e) => onSelectMedicine(e.target.value)}
              className="h-9 px-2.5 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] text-[13px] font-medium text-[var(--mnx-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--mnx-focus)] cursor-pointer max-w-[230px]"
            >
              {medicines.map((m) => (
                <option
                  key={m.id}
                  value={m.id}
                  className="bg-[var(--mnx-surface)] text-[var(--mnx-text-primary)]"
                >
                  {m.name}
                </option>
              ))}
            </select>
          </div>

          <div
            role="group"
            aria-label="Filter facilities shown"
            className="inline-flex items-center bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] rounded-md p-0.5"
          >
            {(
              [
                { id: "all", label: `All (${facilities.length})` },
                { id: "donors", label: `Donors (${eligibleCount})` },
                {
                  id: "shortage",
                  label: `Affected (${
                    recipientAssessment.immediateDeficitUnits > 0 ? 1 : 0
                  })`,
                },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={nodeFilter === f.id}
                onClick={() => setNodeFilter(f.id)}
                className={`px-2.5 py-1 rounded text-[12px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)] ${
                  nodeFilter === f.id
                    ? "bg-[var(--mnx-surface)] text-[var(--mnx-text-primary)] border border-[var(--mnx-border)]"
                    : "text-[var(--mnx-text-secondary)] hover:text-[var(--mnx-text-primary)] border border-transparent"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {viewMode === "map" && (
            <div
              role="group"
              aria-label="Map zoom controls"
              className="inline-flex items-center bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] rounded-md p-0.5"
            >
              <button
                type="button"
                aria-label="Zoom out"
                disabled={zoomLevel <= 1}
                onClick={() =>
                  setZoomLevel((z) => Math.max(1, Number((z - 0.25).toFixed(2))))
                }
                className="h-7 w-7 rounded text-[14px] font-medium text-[var(--mnx-text-primary)] hover:bg-[var(--mnx-surface)] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
              >
                −
              </button>
              <button
                type="button"
                aria-label="Zoom in"
                disabled={zoomLevel >= 1.5}
                onClick={() =>
                  setZoomLevel((z) => Math.min(1.5, Number((z + 0.25).toFixed(2))))
                }
                className="h-7 w-7 rounded text-[14px] font-medium text-[var(--mnx-text-primary)] hover:bg-[var(--mnx-surface)] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
              >
                +
              </button>
              <button
                type="button"
                onClick={() => setZoomLevel(1)}
                className="px-2 h-7 rounded text-[12px] font-medium text-[var(--mnx-text-secondary)] hover:text-[var(--mnx-text-primary)] hover:bg-[var(--mnx-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
              >
                Fit all
              </button>
            </div>
          )}

          {/* Accessible List / Schematic Toggle */}
          <div
            role="group"
            aria-label="Network view format"
            className="inline-flex items-center bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] rounded-md p-0.5"
          >
            <button
              type="button"
              aria-pressed={viewMode === "map"}
              onClick={() => setViewMode("map")}
              className={`px-2.5 py-1 rounded text-[12px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)] ${
                viewMode === "map"
                  ? "bg-[var(--mnx-surface)] text-[var(--mnx-text-primary)] border border-[var(--mnx-border)]"
                  : "text-[var(--mnx-text-secondary)] hover:text-[var(--mnx-text-primary)] border border-transparent"
              }`}
            >
              Schematic
            </button>
            <button
              type="button"
              aria-pressed={viewMode === "list"}
              onClick={() => setViewMode("list")}
              className={`px-2.5 py-1 rounded text-[12px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)] ${
                viewMode === "list"
                  ? "bg-[var(--mnx-surface)] text-[var(--mnx-text-primary)] border border-[var(--mnx-border)]"
                  : "text-[var(--mnx-text-secondary)] hover:text-[var(--mnx-text-primary)] border border-transparent"
              }`}
            >
              Hospital list
            </button>
          </div>
        </div>
      </div>

      {viewMode === "map" ? (
        <div className={`relative w-full ${heightClass} bg-[var(--mnx-map-water)]`}>
          <svg
            viewBox={`${vbX} ${vbY} ${vbWidth} ${vbHeight}`}
            preserveAspectRatio="xMidYMid meet"
            className="w-full h-full block"
            role="img"
            aria-label={`Navi Mumbai regional hospital network schematic for ${activeMedicine.name}`}
          >
            <rect width={BASE_W} height={BASE_H} fill="var(--mnx-map-water)" />

            {/* Subtle Cartographic Graticule */}
            <g stroke="var(--mnx-border)" strokeWidth="0.75" opacity="0.55">
              <line x1="0" y1="120" x2={BASE_W} y2="120" />
              <line x1="0" y1="240" x2={BASE_W} y2="240" />
              <line x1="0" y1="360" x2={BASE_W} y2="360" />
              <line x1="220" y1="0" x2="220" y2={BASE_H} />
              <line x1="440" y1="0" x2="440" y2={BASE_H} />
              <line x1="660" y1="0" x2="660" y2={BASE_H} />
            </g>

            {/* West Mumbai Shore */}
            <path
              d="M0,0 L160,0 L148,110 L132,195 L138,270 L110,360 L78,480 L0,480 Z"
              fill="var(--mnx-map-shore)"
              stroke="var(--mnx-map-road-edge)"
              strokeWidth="1"
            />

            {/* Navi Mumbai Landmass */}
            <path
              d="M275,0 L880,0 L880,480 L215,480 L248,430 L300,406 L326,368 L302,324 L256,288 L244,244 L268,195 L260,130 L272,62 Z"
              fill="var(--mnx-map-land)"
              stroke="var(--mnx-map-road-edge)"
              strokeWidth="1.25"
            />

            {/* Panvel Creek Channel */}
            <path
              d="M215,480 L265,436 L380,425 L485,448 L595,480 Z"
              fill="var(--mnx-map-water)"
              stroke="var(--mnx-map-road-edge)"
              strokeWidth="1"
            />

            {/* Water Labels */}
            <text
              x="168"
              y="198"
              fill="var(--mnx-text-muted)"
              fontSize="10.5"
              letterSpacing="0.16em"
              opacity="0.7"
              transform="rotate(-77 168 198)"
            >
              THANE CREEK
            </text>
            <text
              x="345"
              y="468"
              fill="var(--mnx-text-muted)"
              fontSize="10.5"
              letterSpacing="0.16em"
              opacity="0.7"
            >
              PANVEL CREEK
            </text>

            {/* Schematic Arterial Corridors */}
            <g fill="none" strokeLinecap="round" strokeLinejoin="round">
              <path
                d="M126,246 L275,252 L408,284 L545,380 L700,445"
                stroke="var(--mnx-map-road-edge)"
                strokeWidth="5"
              />
              <path
                d="M126,246 L275,252 L408,284 L545,380 L700,445"
                stroke="var(--mnx-map-road)"
                strokeWidth="3"
              />

              <path
                d="M360,36 L390,142 L374,210 L335,268 L428,342 L575,428"
                stroke="var(--mnx-map-road-edge)"
                strokeWidth="4.5"
              />
              <path
                d="M360,36 L390,142 L374,210 L335,268 L428,342 L575,428"
                stroke="var(--mnx-map-road)"
                strokeWidth="2.5"
              />

              <path
                d="M275,252 L338,318 L428,342"
                stroke="var(--mnx-map-road-edge)"
                strokeWidth="3"
              />
              <path
                d="M275,252 L338,318 L428,342"
                stroke="var(--mnx-map-road)"
                strokeWidth="1.5"
              />
            </g>

            {/* Candidate & Selected Simulated Transfer Arcs */}
            {redistribution.rankedCandidates.map((candidate) => {
              if (!candidate.eligible) return null;
              const fromPt = FACILITY_COORDS[candidate.donorFacility.id];
              if (!fromPt) return null;
              const isHighlighted =
                selectedDonorCandidate?.donorFacility.id ===
                candidate.donorFacility.id;
              if (isHighlighted) return null;
              return (
                <path
                  key={`arc-${candidate.donorFacility.id}`}
                  d={getArcPath(fromPt, recipientPoint)}
                  fill="none"
                  stroke={
                    candidate.fulfillmentTier === "partial"
                      ? "var(--mnx-warning)"
                      : "var(--mnx-positive)"
                  }
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                  opacity="0.35"
                />
              );
            })}

            {selectedDonorPoint &&
              selectedDonorCandidate &&
              selectedDonorCandidate.eligible && (
                <g>
                  <path
                    d={getArcPath(selectedDonorPoint, recipientPoint)}
                    fill="none"
                    stroke="var(--mnx-map-route)"
                    strokeWidth="2.75"
                    strokeDasharray="7 5"
                  />
                  {/* Anchored Route Summary Pill in clear top-left corridor zone */}
                  <g transform="translate(18, 18)">
                    <rect
                      x="0"
                      y="0"
                      width="246"
                      height="28"
                      rx="6"
                      fill="var(--mnx-surface)"
                      stroke="var(--mnx-map-route)"
                      strokeWidth="1.25"
                    />
                    <text
                      x="10"
                      y="18"
                      fill="var(--mnx-text-primary)"
                      fontSize="11.5"
                      fontWeight="500"
                    >
                      {`Corridor: ${activeTransfer?.requestedUnits ?? selectedDonorCandidate.recommendedTransferUnits} ${activeMedicine.unit}s · ${selectedDonorCandidate.totalSimulatedArrivalMinutes ?? "—"} min est. (sim.)`}
                    </text>
                  </g>
                </g>
              )}

            {/* Five Hospital Markers */}
            {facilities.map((facility) => {
              const pt = FACILITY_COORDS[facility.id];
              if (!pt) return null;
              const isRecipient = facility.id === recipientFacilityId;
              const candidate = candidateByFacility.get(facility.id);
              const isSelected = facility.id === inspectedFacilityId;
              const usableUnits = facilityUsableMap[facility.id] ?? 0;

              let statusKind: "shortage" | "full" | "partial" | "unavailable" =
                "unavailable";
              if (isRecipient) {
                statusKind =
                  recipientAssessment.immediateDeficitUnits > 0
                    ? "shortage"
                    : "full";
              } else if (candidate) {
                if (candidate.fulfillmentTier === "full") statusKind = "full";
                else if (candidate.fulfillmentTier === "partial")
                  statusKind = "partial";
              }

              const dimmed =
                (nodeFilter === "donors" &&
                  (isRecipient || !candidate?.eligible)) ||
                (nodeFilter === "shortage" && !isRecipient);

              const strokeColor =
                statusKind === "shortage"
                  ? "var(--mnx-critical)"
                  : statusKind === "full"
                    ? "var(--mnx-positive)"
                    : statusKind === "partial"
                      ? "var(--mnx-warning)"
                      : "var(--mnx-text-muted)";

              const fillColor =
                statusKind === "shortage"
                  ? "var(--mnx-critical-soft)"
                  : statusKind === "full"
                    ? "var(--mnx-positive-soft)"
                    : statusKind === "partial"
                      ? "var(--mnx-warning-soft)"
                      : "var(--mnx-surface-secondary)";

              const subtitleColor =
                statusKind === "shortage"
                  ? "var(--mnx-critical-text)"
                  : statusKind === "full"
                    ? "var(--mnx-positive-text)"
                    : statusKind === "partial"
                      ? "var(--mnx-warning-text)"
                      : "var(--mnx-text-muted)";

              const subtitle = isRecipient
                ? recipientAssessment.immediateDeficitUnits > 0
                  ? `${recipientAssessment.usableUnreservedUnits} avail. · Need ${recipientAssessment.immediateDeficitUnits} more`
                  : `${usableUnits} available · Adequate`
                : candidate
                  ? candidate.eligible
                    ? `${candidate.eligibleTransferableUnits} to transfer · ${candidate.totalSimulatedArrivalMinutes}m est.`
                    : `${candidate.eligibleTransferableUnits} to transfer · Unavailable`
                  : `${usableUnits} available`;

              return (
                <g
                  key={facility.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`${facility.name}: ${subtitle}`}
                  onClick={() => onSelectFacility(facility.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelectFacility(facility.id);
                    }
                  }}
                  style={{ opacity: dimmed ? 0.25 : 1 }}
                  className="cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--mnx-focus)]"
                >
                  {isSelected && (
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r="17"
                      fill="none"
                      stroke="var(--mnx-primary)"
                      strokeWidth="2"
                    />
                  )}

                  {isRecipient &&
                  recipientAssessment.immediateDeficitUnits > 0 ? (
                    <>
                      <polygon
                        points={`${pt.x},${pt.y - 13} ${pt.x + 13},${pt.y} ${
                          pt.x
                        },${pt.y + 13} ${pt.x - 13},${pt.y}`}
                        fill={fillColor}
                        stroke={strokeColor}
                        strokeWidth="2.25"
                      />
                      <path
                        d={`M${pt.x},${pt.y - 5} V${pt.y + 2} M${pt.x},${
                          pt.y + 4.5
                        } V${pt.y + 6}`}
                        stroke={strokeColor}
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                    </>
                  ) : statusKind === "unavailable" ? (
                    <>
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r="10"
                        fill={fillColor}
                        stroke={strokeColor}
                        strokeWidth="1.75"
                      />
                      <line
                        x1={pt.x - 5}
                        y1={pt.y - 5}
                        x2={pt.x + 5}
                        y2={pt.y + 5}
                        stroke={strokeColor}
                        strokeWidth="1.5"
                      />
                    </>
                  ) : (
                    <>
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r="11"
                        fill={fillColor}
                        stroke={strokeColor}
                        strokeWidth="2"
                      />
                      <circle cx={pt.x} cy={pt.y} r="3.5" fill={strokeColor} />
                    </>
                  )}

                  {/* Non-overlapping Label Card */}
                  <g
                    transform={`translate(${pt.x + pt.tagOffsetX}, ${
                      pt.y + pt.tagOffsetY
                    })`}
                  >
                    <rect
                      x="0"
                      y="0"
                      width={pt.tagWidth}
                      height="44"
                      rx="6"
                      fill="var(--mnx-surface)"
                      stroke={isSelected ? "var(--mnx-primary)" : strokeColor}
                      strokeWidth={isSelected ? "1.75" : "1"}
                    />
                    <text
                      x="10"
                      y="17"
                      fill="var(--mnx-text-primary)"
                      fontSize="12"
                      fontWeight="600"
                    >
                      {facility.name}
                    </text>
                    <text
                      x="10"
                      y="34"
                      fill={subtitleColor}
                      fontSize="11.5"
                      fontWeight="500"
                    >
                      {subtitle}
                    </text>
                  </g>
                </g>
              );
            })}
          </svg>
        </div>
      ) : (
        /* Accessible Hospital List Alternative */
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13.5px]">
            <thead className="bg-[var(--mnx-surface-secondary)] text-[var(--mnx-text-secondary)] border-b border-[var(--mnx-border)]">
              <tr>
                <th className="py-2.5 px-4 font-medium">Hospital</th>
                <th className="py-2.5 px-4 font-medium">Role for {activeMedicine.name}</th>
                <th className="py-2.5 px-4 font-medium">Available Stock</th>
                <th className="py-2.5 px-4 font-medium">Available for Transfer</th>
                <th className="py-2.5 px-4 font-medium">Est. Arrival (Sim.)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--mnx-border)]">
              {facilities.map((facility) => {
                const isRecipient = facility.id === recipientFacilityId;
                const cand = candidateByFacility.get(facility.id);
                const usable = facilityUsableMap[facility.id] ?? 0;
                const selected = facility.id === inspectedFacilityId;
                return (
                  <tr
                    key={facility.id}
                    className={
                      selected
                        ? "bg-[var(--mnx-primary-soft)]"
                        : "hover:bg-[var(--mnx-surface-secondary)]"
                    }
                  >
                    <td className="py-2.5 px-4">
                      <button
                        type="button"
                        onClick={() => onSelectFacility(facility.id)}
                        className="text-left font-medium text-[var(--mnx-text-primary)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)] rounded"
                      >
                        {facility.name}
                      </button>
                    </td>
                    <td className="py-2.5 px-4 text-[13px] text-[var(--mnx-text-secondary)]">
                      {isRecipient
                        ? recipientAssessment.immediateDeficitUnits > 0
                          ? `Needs ${recipientAssessment.immediateDeficitUnits} more`
                          : "Active facility"
                        : cand?.fulfillmentTier === "full"
                          ? cand.rank === 1
                            ? "Recommended donor"
                            : "Alternative full donor"
                          : cand?.fulfillmentTier === "partial"
                            ? "Partial donor"
                            : "Unavailable"}
                    </td>
                    <td className="py-2.5 px-4 tabular-nums font-medium text-[var(--mnx-text-primary)]">
                      {usable} {activeMedicine.unit}s
                    </td>
                    <td className="py-2.5 px-4 tabular-nums text-[var(--mnx-text-secondary)]">
                      {isRecipient
                        ? "—"
                        : `${cand?.eligibleTransferableUnits ?? 0} ${activeMedicine.unit}s`}
                    </td>
                    <td className="py-2.5 px-4 tabular-nums text-[var(--mnx-text-secondary)]">
                      {isRecipient
                        ? "Destination"
                        : cand?.totalSimulatedArrivalMinutes !== null &&
                            cand?.totalSimulatedArrivalMinutes !== undefined
                          ? `${cand.totalSimulatedArrivalMinutes} min`
                          : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Legend + Synchronized Selected Hospital Strip */}
      <div className="px-4 py-3 border-t border-[var(--mnx-border)] bg-[var(--mnx-surface)] space-y-2.5">
        {inspectedFacility && (
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[var(--mnx-border)]">
            <div className="text-[13px]">
              <span className="font-semibold text-[var(--mnx-text-primary)]">
                Selected: {inspectedFacility.name}
              </span>
              <span className="text-[var(--mnx-text-secondary)]">
                {" "}
                ·{" "}
                {inspectedIsRecipient
                  ? `${recipientAssessment.usableUnreservedUnits} available stock (${recipientAssessment.immediateDeficitUnits} additional needed)`
                  : inspectedCandidate
                    ? `${inspectedCandidate.usableUnreservedUnits} available · ${inspectedCandidate.eligibleTransferableUnits} available for transfer · ${inspectedCandidate.safetyStockUnits} protected safety stock`
                    : `${facilityUsableMap[inspectedFacility.id] ?? 0} available stock`}
              </span>
            </div>
            {onOpenFacilityDetails && (
              <button
                type="button"
                onClick={() => onOpenFacilityDetails(inspectedFacility.id)}
                className="text-[13px] font-medium text-[var(--mnx-primary)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)] rounded"
              >
                Inspect stock details
              </button>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5 text-[var(--mnx-text-secondary)]">
              <span
                className="inline-block w-2.5 h-2.5 rotate-45 bg-[var(--mnx-critical-soft)] border border-[var(--mnx-critical)]"
                aria-hidden="true"
              />
              Shortage
            </span>
            <span className="inline-flex items-center gap-1.5 text-[var(--mnx-text-secondary)]">
              <span
                className="inline-block w-2.5 h-2.5 rounded-full bg-[var(--mnx-positive-soft)] border-2 border-[var(--mnx-positive)]"
                aria-hidden="true"
              />
              Full donor
            </span>
            <span className="inline-flex items-center gap-1.5 text-[var(--mnx-text-secondary)]">
              <span
                className="inline-block w-2.5 h-2.5 rounded-full bg-[var(--mnx-warning-soft)] border-2 border-[var(--mnx-warning)]"
                aria-hidden="true"
              />
              Partial donor
            </span>
            <span className="inline-flex items-center gap-1.5 text-[var(--mnx-text-secondary)]">
              <span
                className="inline-block w-2.5 h-2.5 rounded-full bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-text-muted)]"
                aria-hidden="true"
              />
              Unavailable
            </span>
          </div>
          <span className="text-[var(--mnx-text-muted)]">
            Network schematic · Simulated transit &amp; prep ETAs (not live GPS)
          </span>
        </div>
      </div>
    </section>
  );
}
