"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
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
import type { NodeFilterMode, ThemeAppearance } from "../types";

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
  readonly theme?: ThemeAppearance;
  readonly onViewInventory?: (facilityId: FacilityId, medicineId: MedicineId) => void;
  readonly onViewFacility?: (facilityId: FacilityId) => void;
  readonly onReviewTransfer?: (donorId: FacilityId) => void;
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

function checkWebGlAvailable(): boolean {
  if (typeof document === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      canvas.getContext("webgl2") || canvas.getContext("webgl")
    );
  } catch {
    return false;
  }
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
  theme = "light",
  onViewInventory,
  onViewFacility,
  onReviewTransfer,
  heightClass = "h-[340px] sm:h-[380px] lg:h-[430px]",
}: NetworkMapCanvasProps) {
  const [nodeFilter, setNodeFilter] = useState<NodeFilterMode>("all");
  // Initialize deterministically on SSR and client to prevent hydration mismatches
  const [viewMode, setViewMode] = useState<"geo" | "schematic" | "list">("geo");
  const [geoFallbackNotice, setGeoFallbackNotice] = useState<string | null>(
    null
  );
  const [isPerspective, setIsPerspective] = useState<boolean>(false);
  const [zoomLevel, setZoomLevel] = useState<number>(1);

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);

  const candidateByFacility = useMemo(() => {
    const map = new Map<FacilityId, DonorCandidateEvaluation>();
    for (const c of redistribution.rankedCandidates) {
      map.set(c.donorFacility.id, c);
    }
    return map;
  }, [redistribution.rankedCandidates]);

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

  const inspectedFacilityId =
    selectedFacilityId ??
    redistribution.recommendedDonor?.donorFacility.id ??
    recipientFacilityId;
  const inspectedFacility = facilities.find(
    (f) => f.id === inspectedFacilityId
  );
  const inspectedCandidate = candidateByFacility.get(inspectedFacilityId);
  const inspectedIsRecipient = inspectedFacilityId === recipientFacilityId;

  // Initialize MapLibre GL JS when in "geo" mode with static Next.js public worker
  useEffect(() => {
    if (viewMode !== "geo" || !mapContainerRef.current) return;
    if (!checkWebGlAvailable()) {
      const raf = window.requestAnimationFrame(() => {
        setGeoFallbackNotice(
          "Network schematic mode active · WebGL acceleration unavailable."
        );
        setViewMode("schematic");
      });
      return () => window.cancelAnimationFrame(raf);
    }

    maplibregl.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");

    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      style: {
        version: 8,
        sources: {
          "osm-raster": {
            type: "raster",
            tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
            tileSize: 256,
            attribution:
              "&copy; <a href='https://www.openstreetmap.org/copyright' target='_blank' rel='noreferrer'>OpenStreetMap contributors</a>",
          },
        },
        layers: [
          {
            id: "osm-tiles",
            type: "raster",
            source: "osm-raster",
            paint: {
              "raster-saturation": theme === "dark" ? -0.68 : -0.3,
              "raster-brightness-max": theme === "dark" ? 0.42 : 1,
              "raster-contrast": theme === "dark" ? 0.22 : 0.04,
            },
          },
        ],
      },
      center: [73.018, 19.076],
      zoom: 11.4,
      attributionControl: false,
    });

    map.addControl(
      new maplibregl.AttributionControl({ compact: true }),
      "bottom-right"
    );

    let tileFailed = false;
    map.on("error", () => {
      if (!tileFailed) {
        tileFailed = true;
        setGeoFallbackNotice(
          "Network schematic mode active · External map tiles unreachable offline."
        );
        setViewMode("schematic");
      }
    });

    map.on("load", () => {
      const bounds = new maplibregl.LngLatBounds();
      for (const f of facilities) {
        bounds.extend([
          f.coordinates.simulatedLng,
          f.coordinates.simulatedLat,
        ]);
      }
      if (!bounds.isEmpty()) {
        map.fitBounds(bounds, {
          padding: { top: 58, bottom: 42, left: 60, right: 120 },
          duration: 0,
          maxZoom: 12.1,
        });
      }
      if (map.getSource("transfer-corridor")) return;
      map.addSource("transfer-corridor", {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: [],
        },
      });
      map.addLayer({
        id: "transfer-corridor-halo",
        type: "line",
        source: "transfer-corridor",
        paint: {
          "line-color": theme === "dark" ? "#83C5AC" : "#174E49",
          "line-width": 7,
          "line-opacity": 0.2,
        },
      });
      map.addLayer({
        id: "transfer-corridor-line",
        type: "line",
        source: "transfer-corridor",
        paint: {
          "line-color": theme === "dark" ? "#83C5AC" : "#174E49",
          "line-width": 3.25,
          "line-dasharray": [2, 1.5],
        },
      });
    });

    mapInstanceRef.current = map;

    return () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      map.remove();
      mapInstanceRef.current = null;
    };
  }, [viewMode, theme, facilities]);

  // Synchronize MapLibre markers & corridor GeoJSON when data/selection changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || viewMode !== "geo") return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    for (const fac of facilities) {
      const isRecipient = fac.id === recipientFacilityId;
      const cand = candidateByFacility.get(fac.id);
      const isSelected = fac.id === inspectedFacilityId;
      const dimmed =
        (nodeFilter === "donors" && (isRecipient || !cand?.eligible)) ||
        (nodeFilter === "shortage" && !isRecipient);

      let color = "#647480";
      let badge = `${facilityUsableMap[fac.id] ?? 0} avail.`;
      if (isRecipient) {
        color =
          recipientAssessment.immediateDeficitUnits > 0 ? "#B42318" : "#26734D";
        badge =
          recipientAssessment.immediateDeficitUnits > 0
            ? `Need ${recipientAssessment.immediateDeficitUnits} more`
            : `${facilityUsableMap[fac.id] ?? 0} avail.`;
      } else if (cand) {
        if (cand.fulfillmentTier === "full") {
          color = "#26734D";
          badge = `${cand.eligibleTransferableUnits} to transfer · ${cand.totalSimulatedArrivalMinutes}m`;
        } else if (cand.fulfillmentTier === "partial") {
          color = "#986415";
          badge = `${cand.eligibleTransferableUnits} partial · ${cand.totalSimulatedArrivalMinutes}m`;
        } else {
          badge = "Unavailable";
        }
      }

      const btn = document.createElement("button");
      btn.type = "button";
      btn.setAttribute("aria-label", `${fac.name}: ${badge}`);
      btn.style.opacity = dimmed ? "0.35" : "1";
      btn.className =
        "flex items-center gap-2 px-2.5 py-1.5 rounded-md border text-left transition-transform duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]";
      btn.style.backgroundColor = "var(--mnx-surface)";
      btn.style.borderColor = isSelected ? "var(--mnx-accent)" : color;
      btn.style.borderWidth = isSelected ? "2px" : "1.5px";
      btn.style.boxShadow = isSelected
        ? "0 0 0 4px rgba(23, 78, 73, 0.18), var(--mnx-shadow-lg)"
        : "var(--mnx-shadow-md)";
      btn.style.transform = isSelected ? "translateY(-2px)" : "translateY(0)";
      btn.style.zIndex = isSelected ? "10" : "1";
      btn.innerHTML = `<span style="width:22px;height:22px;border-radius:5px;background:${color}18;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;"><svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="${color}" stroke-width="1.8" aria-hidden="true"><path d="M4 17V5a1.5 1.5 0 011.5-1.5h9A1.5 1.5 0 0116 5v12"/><path d="M2.5 17h15"/><path d="M10 6.5v3.5M8.25 8.25h3.5"/></svg></span><span style="display:flex;flex-direction:column;line-height:1.2;"><span style="font-size:11.5px;font-weight:600;color:var(--mnx-text-primary);white-space:nowrap;">${fac.name.replace("Hospital ", "Hosp. ")}</span><span style="font-size:10.5px;color:${color};font-weight:500;white-space:nowrap;">${badge}</span></span>`;
      btn.addEventListener("click", () => onSelectFacility(fac.id));

      const anchor = fac.id === "hosp-a-vashi" ? "right" : "bottom";
      const offset: [number, number] =
        fac.id === "hosp-a-vashi" ? [-10, 0] : [0, -4];

      const marker = new maplibregl.Marker({ element: btn, anchor, offset })
        .setLngLat([
          fac.coordinates.simulatedLng,
          fac.coordinates.simulatedLat,
        ])
        .addTo(map);
      markersRef.current.push(marker);
    }

    const updateCorridor = () => {
      const src = map.getSource("transfer-corridor") as
        | maplibregl.GeoJSONSource
        | undefined;
      if (!src) return;
      const recipientFac = facilities.find((f) => f.id === recipientFacilityId);
      if (
        recipientFac &&
        selectedDonorCandidate &&
        selectedDonorCandidate.eligible
      ) {
        src.setData({
          type: "FeatureCollection",
          features: [
            {
              type: "Feature",
              properties: {},
              geometry: {
                type: "LineString",
                coordinates: [
                  [
                    selectedDonorCandidate.donorFacility.coordinates
                      .simulatedLng,
                    selectedDonorCandidate.donorFacility.coordinates
                      .simulatedLat,
                  ],
                  [
                    recipientFac.coordinates.simulatedLng,
                    recipientFac.coordinates.simulatedLat,
                  ],
                ],
              },
            },
          ],
        });
      } else {
        src.setData({ type: "FeatureCollection", features: [] });
      }
    };

    if (map.isStyleLoaded()) {
      updateCorridor();
    } else {
      map.once("load", updateCorridor);
    }
  }, [
    viewMode,
    facilities,
    recipientFacilityId,
    recipientAssessment,
    candidateByFacility,
    inspectedFacilityId,
    nodeFilter,
    facilityUsableMap,
    selectedDonorCandidate,
    onSelectFacility,
  ]);

  const handleZoomIn = () => {
    if (viewMode === "geo" && mapInstanceRef.current) {
      mapInstanceRef.current.zoomIn({ duration: 180 });
    } else {
      setZoomLevel((z) => Math.min(1.5, Number((z + 0.25).toFixed(2))));
    }
  };

  const handleZoomOut = () => {
    if (viewMode === "geo" && mapInstanceRef.current) {
      mapInstanceRef.current.zoomOut({ duration: 180 });
    } else {
      setZoomLevel((z) => Math.max(1, Number((z - 0.25).toFixed(2))));
    }
  };

  const handleTogglePerspective = () => {
    const next = !isPerspective;
    setIsPerspective(next);
    if (mapInstanceRef.current) {
      const reduced =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      mapInstanceRef.current.easeTo({
        pitch: next ? 38 : 0,
        bearing: next ? -12 : 0,
        duration: reduced ? 0 : 220,
      });
    }
  };

  const handleFitNetwork = () => {
    if (viewMode === "geo" && mapInstanceRef.current) {
      const bounds = new maplibregl.LngLatBounds();
      for (const f of facilities) {
        bounds.extend([
          f.coordinates.simulatedLng,
          f.coordinates.simulatedLat,
        ]);
      }
      mapInstanceRef.current.fitBounds(bounds, {
        padding: { top: 64, bottom: 44, left: 68, right: 120 },
        duration: 200,
        maxZoom: 12.1,
        pitch: isPerspective ? 38 : 0,
        bearing: isPerspective ? -12 : 0,
      });
    } else {
      setZoomLevel(1);
    }
  };

  // Compute SVG viewBox centered around active/selected node when zoomed in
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

  return (
    <section
      aria-label="Navi Mumbai hospital network visualization"
      className="bg-[var(--mnx-surface)] border border-[var(--mnx-border)] rounded-xl overflow-hidden flex flex-col shadow-[var(--mnx-shadow-sm)]"
    >
      {/* Toolbar */}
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

        <div className="flex flex-wrap items-center gap-2">
          {viewMode !== "list" && (
            <div
              role="group"
              aria-label="Map zoom controls"
              className="inline-flex items-center bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] rounded-md p-0.5"
            >
              <button
                type="button"
                aria-label="Zoom out"
                onClick={handleZoomOut}
                className="h-7 w-7 rounded text-[14px] font-medium text-[var(--mnx-text-primary)] hover:bg-[var(--mnx-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
              >
                −
              </button>
              <button
                type="button"
                aria-label="Zoom in"
                onClick={handleZoomIn}
                className="h-7 w-7 rounded text-[14px] font-medium text-[var(--mnx-text-primary)] hover:bg-[var(--mnx-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
              >
                +
              </button>
              <button
                type="button"
                onClick={handleFitNetwork}
                className="px-2 h-7 rounded text-[12px] font-medium text-[var(--mnx-text-secondary)] hover:text-[var(--mnx-text-primary)] hover:bg-[var(--mnx-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
              >
                Fit network
              </button>
              {viewMode === "geo" && (
                <button
                  type="button"
                  aria-pressed={isPerspective}
                  onClick={handleTogglePerspective}
                  title="Toggle subtle 38° spatial perspective view"
                  className={`px-2 h-7 rounded text-[12px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)] ${
                    isPerspective
                      ? "bg-[var(--mnx-surface)] text-[var(--mnx-accent)] border border-[var(--mnx-border)]"
                      : "text-[var(--mnx-text-secondary)] hover:text-[var(--mnx-text-primary)] hover:bg-[var(--mnx-surface)]"
                  }`}
                >
                  {isPerspective ? "3D View" : "2D View"}
                </button>
              )}
            </div>
          )}

          <div
            role="group"
            aria-label="Map display mode"
            className="inline-flex items-center bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] rounded-md p-0.5"
          >
            <button
              type="button"
              aria-pressed={viewMode === "geo"}
              onClick={() => {
                setGeoFallbackNotice(null);
                setViewMode("geo");
              }}
              className={`px-2.5 py-1 rounded text-[12px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)] ${
                viewMode === "geo"
                  ? "bg-[var(--mnx-surface)] text-[var(--mnx-text-primary)] border border-[var(--mnx-border)]"
                  : "text-[var(--mnx-text-secondary)] hover:text-[var(--mnx-text-primary)] border border-transparent"
              }`}
            >
              Map
            </button>
            <button
              type="button"
              aria-pressed={viewMode === "schematic"}
              onClick={() => setViewMode("schematic")}
              className={`px-2.5 py-1 rounded text-[12px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)] ${
                viewMode === "schematic"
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

      {geoFallbackNotice && viewMode === "schematic" && (
        <div className="px-4 py-1.5 bg-[var(--mnx-surface-secondary)] border-b border-[var(--mnx-border)] text-[12px] text-[var(--mnx-text-secondary)] flex flex-wrap items-center justify-between gap-2">
          <span>{geoFallbackNotice}</span>
          <button
            type="button"
            onClick={() => {
              setGeoFallbackNotice(null);
              setViewMode("geo");
            }}
            className="text-[12px] font-medium text-[var(--mnx-accent)] hover:underline"
          >
            Retry map tiles
          </button>
        </div>
      )}

      {viewMode === "geo" ? (
        <div
          ref={mapContainerRef}
          className={`relative w-full ${heightClass} bg-[var(--mnx-map-water)]`}
          aria-label="Interactive Navi Mumbai MapLibre map"
        />
      ) : viewMode === "schematic" ? (
        <div
          className={`relative w-full ${heightClass} bg-[var(--mnx-map-water)]`}
        >
          <svg
            viewBox={`${vbX} ${vbY} ${vbWidth} ${vbHeight}`}
            preserveAspectRatio="xMidYMid meet"
            className="w-full h-full block"
            role="img"
            aria-label={`Navi Mumbai regional hospital corridor schematic for ${activeMedicine.name}`}
          >
            <defs>
              <marker
                id="mnx-corridor-arrow"
                markerWidth="8"
                markerHeight="8"
                refX="6"
                refY="4"
                orient="auto"
              >
                <path d="M1,1 L7,4 L1,7 z" fill="var(--mnx-map-route)" />
              </marker>
            </defs>
            <rect width={BASE_W} height={BASE_H} fill="var(--mnx-map-water)" />
            <g stroke="var(--mnx-border)" strokeWidth="0.75" opacity="0.5">
              <line x1="0" y1="120" x2={BASE_W} y2="120" />
              <line x1="0" y1="240" x2={BASE_W} y2="240" />
              <line x1="0" y1="360" x2={BASE_W} y2="360" />
              <line x1="220" y1="0" x2="220" y2={BASE_H} />
              <line x1="440" y1="0" x2="440" y2={BASE_H} />
              <line x1="660" y1="0" x2="660" y2={BASE_H} />
            </g>
            <g fill="var(--mnx-text-muted)" fontSize="9.5" opacity="0.65" fontFamily="monospace">
              <text x="12" y="114">19.12°N</text>
              <text x="12" y="234">19.08°N</text>
              <text x="12" y="354">19.04°N</text>
              <text x="226" y="470">73.00°E</text>
              <text x="446" y="470">73.02°E</text>
              <text x="666" y="470">73.04°E</text>
            </g>
            <path
              d="M0,0 L160,0 L148,110 L132,195 L138,270 L110,360 L78,480 L0,480 Z"
              fill="var(--mnx-map-shore)"
              stroke="var(--mnx-map-road-edge)"
              strokeWidth="1"
            />
            <path
              d="M275,0 L880,0 L880,480 L215,480 L248,430 L300,406 L326,368 L302,324 L256,288 L244,244 L268,195 L260,130 L272,62 Z"
              fill="var(--mnx-map-land)"
              stroke="var(--mnx-map-road-edge)"
              strokeWidth="1.25"
            />
            <path
              d="M215,480 L265,436 L380,425 L485,448 L595,480 Z"
              fill="var(--mnx-map-water)"
              stroke="var(--mnx-map-road-edge)"
              strokeWidth="1"
            />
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
            </g>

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
                    markerEnd="url(#mnx-corridor-arrow)"
                  />
                  <g transform="translate(18, 18)">
                    <rect
                      x="0"
                      y="0"
                      width="254"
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
                      {`Corridor: ${
                        activeTransfer?.requestedUnits ??
                        selectedDonorCandidate.recommendedTransferUnits
                      } ${activeMedicine.unit}s · ${
                        selectedDonorCandidate.totalSimulatedArrivalMinutes ??
                        "—"
                      } min est. (demo)`}
                    </text>
                  </g>
                </g>
              )}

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
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r="13"
                    fill={fillColor}
                    stroke={strokeColor}
                    strokeWidth="2"
                  />
                  {/* Hospital building silhouette inside marker */}
                  <g
                    transform={`translate(${pt.x - 6}, ${pt.y - 6})`}
                    stroke={strokeColor}
                    strokeWidth="1.4"
                    fill="none"
                  >
                    <path d="M2 10.5V3a1 1 0 011-1h6a1 1 0 011 1v7.5" />
                    <path d="M1 10.5h10" strokeLinecap="round" />
                    <path d="M6 4v2.5M4.75 5.25h2.5" strokeLinecap="round" />
                  </g>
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
                      stroke={isSelected ? "var(--mnx-accent)" : strokeColor}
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
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13.5px]">
            <thead className="bg-[var(--mnx-surface-secondary)] text-[var(--mnx-text-secondary)] border-b border-[var(--mnx-border)]">
              <tr>
                <th className="py-2.5 px-4 font-medium">Hospital</th>
                <th className="py-2.5 px-4 font-medium">Role for {activeMedicine.name}</th>
                <th className="py-2.5 px-4 font-medium">Available Stock</th>
                <th className="py-2.5 px-4 font-medium">Available for Transfer</th>
                <th className="py-2.5 px-4 font-medium">Est. Arrival (Demo)</th>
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

      {/* Contextual Selected Hospital Detail Panel + Legend */}
      <div className="px-4 py-3 border-t border-[var(--mnx-border)] bg-[var(--mnx-surface)] space-y-2.5">
        {inspectedFacility && (
          <div className="p-3 rounded-md bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[14px] font-semibold text-[var(--mnx-text-primary)]">
                  {inspectedFacility.name}
                </span>
                <span className="font-mono text-[11.5px] px-1.5 py-0.5 rounded bg-[var(--mnx-surface)] border border-[var(--mnx-border)] text-[var(--mnx-text-secondary)]">
                  {inspectedFacility.code}
                </span>
                <span className="text-[12px] text-[var(--mnx-text-muted)]">
                  {inspectedFacility.zone}
                </span>
              </div>
              <div className="text-[12.5px] text-[var(--mnx-text-secondary)] tabular-nums">
                {inspectedIsRecipient ? (
                  <>
                    Available: <strong>{recipientAssessment.usableUnreservedUnits}</strong>{" "}
                    {activeMedicine.unit}s · Additional needed:{" "}
                    <strong>{recipientAssessment.immediateDeficitUnits}</strong> · Status:{" "}
                    <strong>
                      {recipientAssessment.immediateDeficitUnits > 0
                        ? "Urgent shortage"
                        : "Adequate"}
                    </strong>
                  </>
                ) : inspectedCandidate ? (
                  <>
                    Available: <strong>{inspectedCandidate.usableUnreservedUnits}</strong> ·
                    Protected safety stock:{" "}
                    <strong>{inspectedCandidate.safetyStockUnits}</strong> ·
                    Transferable surplus:{" "}
                    <strong>{inspectedCandidate.eligibleTransferableUnits}</strong>{" "}
                    {inspectedCandidate.totalSimulatedArrivalMinutes !== null
                      ? `· Est. arrival (demo): ${inspectedCandidate.totalSimulatedArrivalMinutes} min`
                      : ""}
                  </>
                ) : (
                  <>
                    Available stock:{" "}
                    <strong>{facilityUsableMap[inspectedFacility.id] ?? 0}</strong>{" "}
                    {activeMedicine.unit}s
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              {onViewInventory && (
                <button
                  type="button"
                  onClick={() =>
                    onViewInventory(inspectedFacility.id, activeMedicine.id)
                  }
                  className="px-2.5 py-1.5 rounded-md bg-[var(--mnx-surface)] hover:bg-[var(--mnx-surface-hover)] border border-[var(--mnx-border)] text-[12.5px] font-medium text-[var(--mnx-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
                >
                  View Inventory
                </button>
              )}
              {onViewFacility && (
                <button
                  type="button"
                  onClick={() => onViewFacility(inspectedFacility.id)}
                  className="px-2.5 py-1.5 rounded-md bg-[var(--mnx-surface)] hover:bg-[var(--mnx-surface-hover)] border border-[var(--mnx-border)] text-[12.5px] font-medium text-[var(--mnx-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
                >
                  View Facility
                </button>
              )}
              {onReviewTransfer &&
                !inspectedIsRecipient &&
                inspectedCandidate?.eligible && (
                  <button
                    type="button"
                    onClick={() => onReviewTransfer(inspectedFacility.id)}
                    className="px-2.5 py-1.5 rounded-md bg-[var(--mnx-primary)] hover:bg-[var(--mnx-primary-hover)] text-[var(--mnx-on-primary)] text-[12.5px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
                  >
                    Review Transfer
                  </button>
                )}
            </div>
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
            Demonstration hospital coordinates · Transit &amp; prep ETAs are planning estimates (not live GPS)
          </span>
        </div>
      </div>
    </section>
  );
}
