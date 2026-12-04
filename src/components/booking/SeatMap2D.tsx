import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Accessibility,
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Info,
  Maximize2,
  MoveHorizontal,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { BuiltDistrictSeatLayout, DistrictSeatNode } from '../../engine/districtSeatLayout';
import { formatINR } from '../../domain/bookingMath';
import { BrokenFilmIcon, CinemaSeatIcon, ImaxFrameIcon } from '../icons/CineScopeIcons';
import { emitCinemaParticleBurst } from '../interaction/CinemaCursor';

interface SeatMap2DProps {
  layout: BuiltDistrictSeatLayout;
  screenLabel?: string | null;
  formatLabel?: string | null;
  selectedSeatIds: string[];
  recommendedSeatIds?: string[];
  onToggleSeat: (seat: DistrictSeatNode) => void;
  selectionNotice?: string | null;
}

interface HoveredSeatTooltipState {
  seat: DistrictSeatNode;
  x: number;
  y: number;
  placeBelow: boolean;
}

/**
 * Recognisable cinema-chair silhouette SVG used behind every interactive 2D seat.
 * Keeps seat shape, accessible role, and status legible without relying on colour alone.
 */
const CinemaSeatSilhouette: React.FC<{
  state: 'available' | 'selected' | 'occupied' | 'unavailable' | 'omitted_occupied';
  isPremium: boolean;
  isRecommended?: boolean;
  isAccessible?: boolean;
  isBestSeat?: boolean;
}> = ({
  state,
  isPremium,
  isRecommended = false,
  isAccessible = false,
  isBestSeat = false,
}) => {
  const strokeColor =
    state === 'selected'
      ? '#15171C'
      : state === 'available'
        ? isAccessible
          ? '#8295D8'
          : isRecommended || isBestSeat
            ? '#D9B779'
            : '#65B995'
        : state === 'occupied'
          ? '#6E7585'
          : state === 'omitted_occupied'
            ? '#525866'
            : '#4A505E';

  const fillColor =
    state === 'selected'
      ? 'var(--cs-session-accent, #FF6B61)'
      : state === 'available'
        ? isAccessible
          ? 'rgba(130, 149, 216, 0.22)'
          : isRecommended || isBestSeat
            ? 'rgba(217, 183, 121, 0.2)'
            : 'rgba(101, 185, 149, 0.16)'
        : state === 'occupied'
          ? 'rgba(110, 117, 133, 0.26)'
          : state === 'omitted_occupied'
            ? 'rgba(82, 88, 102, 0.22)'
            : 'rgba(74, 80, 94, 0.38)';

  return (
    <svg
      viewBox="0 0 32 32"
      className="absolute inset-0 w-full h-full pointer-events-none"
      aria-hidden="true"
    >
      {/* Backrest cushion */}
      <rect
        x="4.5"
        y="3.5"
        width="23"
        height="19.5"
        rx="5.5"
        fill={fillColor}
        stroke={state === 'selected' ? 'var(--cs-session-accent, #FF6B61)' : strokeColor}
        strokeWidth={state === 'omitted_occupied' ? '1.15' : '1.5'}
        strokeDasharray={state === 'omitted_occupied' ? '2.5 2' : undefined}
      />
      {/* Premium crest highlight bar */}
      {isPremium && state === 'available' && !isAccessible && (
        <rect x="8" y="3" width="16" height="2.4" rx="1.2" fill="#D9B779" />
      )}
      {/* Left & right armrests */}
      <rect
        x="2"
        y="13"
        width="3"
        height="11"
        rx="1.4"
        fill={state === 'selected' ? 'var(--cs-session-accent, #FF6B61)' : strokeColor}
        opacity={state === 'unavailable' || state === 'omitted_occupied' ? 0.45 : 0.88}
      />
      <rect
        x="27"
        y="13"
        width="3"
        height="11"
        rx="1.4"
        fill={state === 'selected' ? 'var(--cs-session-accent, #FF6B61)' : strokeColor}
        opacity={state === 'unavailable' || state === 'omitted_occupied' ? 0.45 : 0.88}
      />
      {/* Seat base */}
      <rect
        x="5.5"
        y="23.5"
        width="21"
        height="4.5"
        rx="2"
        fill={state === 'selected' ? 'var(--cs-session-accent, #FF6B61)' : strokeColor}
        opacity={
          state === 'selected'
            ? 0.95
            : state === 'available'
              ? 0.78
              : state === 'omitted_occupied'
                ? 0.35
                : 0.52
        }
      />
      {/* Non-colour pattern for occupied seats */}
      {state === 'occupied' && (
        <path
          d="M9 8 L23 20 M23 8 L9 20"
          stroke="#858B96"
          strokeWidth="1.35"
          strokeLinecap="round"
          opacity="0.58"
        />
      )}
      {/* Non-colour dash for unavailable seats */}
      {state === 'unavailable' && (
        <line
          x1="11"
          y1="14"
          x2="21"
          y2="14"
          stroke="#6E7585"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
};

export const SeatMap2D: React.FC<SeatMap2DProps> = ({
  layout,
  screenLabel,
  formatLabel,
  selectedSeatIds,
  recommendedSeatIds = [],
  onToggleSeat,
  selectionNotice,
}) => {
  const [zoomMode, setZoomMode] = useState<'fit' | 'manual'>('fit');
  const [manualZoom, setManualZoom] = useState<number>(1);
  const [viewportWidth, setViewportWidth] = useState<number>(920);
  const [contentNaturalHeight, setContentNaturalHeight] = useState<number | null>(null);
  const [showCategories, setShowCategories] = useState<boolean>(false);
  const [hoveredTooltip, setHoveredTooltip] = useState<HoveredSeatTooltipState | null>(null);

  const seatButtonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const mapCardRef = useRef<HTMLDivElement | null>(null);
  const scrollViewportRef = useRef<HTMLDivElement | null>(null);
  const innerContentRef = useRef<HTMLDivElement | null>(null);

  const selectedSet = useMemo(() => new Set(selectedSeatIds), [selectedSeatIds]);
  const recommendedSet = useMemo(() => new Set(recommendedSeatIds), [recommendedSeatIds]);

  // Reset to fit-to-screen whenever a different screening layout loads
  useEffect(() => {
    setZoomMode('fit');
    setManualZoom(1);
    setHoveredTooltip(null);
  }, [layout.seatMapId]);

  // Observe scroll viewport width so Fit-to-View recalculates accurately on desktop, tablet, and mobile
  useEffect(() => {
    const el = scrollViewportRef.current;
    if (!el) return;
    const updateWidth = () => {
      const w = el.clientWidth;
      if (w > 0) setViewportWidth(w);
    };
    updateWidth();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateWidth);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  // Derive deterministic pixel dimensions from collapsed tracks (prevents giant canyons & clipping)
  const tracks = layout.columnTracks;
  const seatTrackCount = useMemo(
    () => tracks.filter((t) => t.type === 'seat').length,
    [tracks],
  );

  const { seatPx, gapPx, textClass } = useMemo(() => {
    if (seatTrackCount >= 26) return { seatPx: 28, gapPx: 4, textClass: 'text-[9px]' };
    if (seatTrackCount >= 20) return { seatPx: 30, gapPx: 4, textClass: 'text-[9.5px]' };
    if (seatTrackCount >= 15) return { seatPx: 32, gapPx: 5, textClass: 'text-[10px]' };
    return { seatPx: 34, gapPx: 6, textClass: 'text-[10px]' };
  }, [seatTrackCount]);

  // Exact pixel width of a single row (row labels + tracks + inter-track gaps)
  const naturalContentWidth = useMemo(() => {
    if (tracks.length === 0) return 320;
    const tracksWidth = tracks.reduce(
      (sum, tr) => sum + (tr.type === 'seat' ? seatPx : Math.round(seatPx * tr.widthFactor)),
      0,
    );
    const totalGaps = Math.max(0, tracks.length - 1) * gapPx;
    const rowLabelsAndOuterGaps = 28 * 2 + 16; // left + right row labels + gap-2
    return Math.max(300, tracksWidth + totalGaps + rowLabelsAndOuterGaps + 12);
  }, [tracks, seatPx, gapPx]);

  // Measure natural inner height so scaled wrapper allocates exact scroll height (zero clipping!)
  useEffect(() => {
    const el = innerContentRef.current;
    if (!el) return;
    const updateHeight = () => {
      const h = el.scrollHeight;
      if (h > 0) setContentNaturalHeight(h);
    };
    updateHeight();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateHeight);
      ro.observe(el);
      return () => ro.disconnect();
    }
  }, [layout.seatMapId, layout.sections.length, naturalContentWidth]);

  // Compute responsive Fit scale:
  // - On desktop/tablet (>=640px): comfortably fits wide halls down to 0.68 without shrinking seats to specks
  // - On narrow mobile (<640px): keeps seats >= ~24-26px tappable (floor 0.84) and enables smooth horizontal pan
  const fitScale = useMemo(() => {
    const usable = Math.max(280, viewportWidth - 28);
    if (naturalContentWidth <= usable) return 1;
    const minReadableScale = viewportWidth < 640 ? 0.84 : 0.68;
    const raw = usable / naturalContentWidth;
    return Number(Math.max(minReadableScale, Math.min(1, raw)).toFixed(3));
  }, [viewportWidth, naturalContentWidth]);

  const effectiveScale = zoomMode === 'fit' ? fitScale : manualZoom;
  const scaledWidth = Math.ceil(naturalContentWidth * effectiveScale);
  const scaledHeight = contentNaturalHeight
    ? Math.ceil(contentNaturalHeight * effectiveScale)
    : undefined;
  const needsHorizontalPan = scaledWidth > viewportWidth - 20;

  // Center the horizontal scroll viewport initially whenever a wide auditorium requires panning
  useEffect(() => {
    const scroller = scrollViewportRef.current;
    if (!scroller) return;
    if (scroller.scrollWidth > scroller.clientWidth) {
      scroller.scrollLeft = Math.max(
        0,
        Math.floor((scroller.scrollWidth - scroller.clientWidth) / 2),
      );
    } else {
      scroller.scrollLeft = 0;
    }
  }, [layout.seatMapId, scaledWidth, viewportWidth]);

  const showTooltipForButton = (seat: DistrictSeatNode, buttonEl: HTMLElement | null) => {
    const container = mapCardRef.current;
    if (!container || !buttonEl) {
      setHoveredTooltip({ seat, x: 160, y: 24, placeBelow: true });
      return;
    }
    const containerRect = container.getBoundingClientRect();
    const btnRect = buttonEl.getBoundingClientRect();
    const rawX = btnRect.left - containerRect.left + btnRect.width / 2;
    const clampedX = Math.max(114, Math.min(containerRect.width - 114, rawX));
    const rawTop = btnRect.top - containerRect.top;
    const placeBelow = rawTop < 72;
    const y = placeBelow ? rawTop + btnRect.height + 10 : rawTop - 10;
    setHoveredTooltip({ seat, x: clampedX, y, placeBelow });
  };

  // Flatten interactive seats into a 2D row/col coordinate table for full keyboard arrow navigation
  const { navRows, seatGridPos } = useMemo(() => {
    const rows: Array<Array<{ seat: DistrictSeatNode; colIdx: number }>> = [];
    const posMap = new Map<string, { flatRow: number; colIdx: number }>();

    layout.sections.forEach((sec) => {
      sec.rows.forEach((row) => {
        const flatRow = rows.length;
        const rowEntries: Array<{ seat: DistrictSeatNode; colIdx: number }> = [];
        row.cells.forEach((cell, colIdx) => {
          if (cell) {
            rowEntries.push({ seat: cell, colIdx });
            posMap.set(cell.id, { flatRow, colIdx });
          }
        });
        rows.push(rowEntries);
      });
    });

    return { navRows: rows, seatGridPos: posMap };
  }, [layout.sections]);

  const focusSeatById = (seatId: string) => {
    const el = seatButtonRefs.current.get(seatId);
    if (el) {
      el.focus();
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  };

  const handleSeatKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, seat: DistrictSeatNode) => {
    const pos = seatGridPos.get(seat.id);
    if (!pos) return;

    const currentRow = navRows[pos.flatRow];
    if (!currentRow) return;

    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const idx = currentRow.findIndex((item) => item.seat.id === seat.id);
      for (let i = idx + 1; i < currentRow.length; i++) {
        const candidate = currentRow[i].seat;
        if (candidate.status === 'available') {
          focusSeatById(candidate.id);
          return;
        }
      }
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const idx = currentRow.findIndex((item) => item.seat.id === seat.id);
      for (let i = idx - 1; i >= 0; i--) {
        const candidate = currentRow[i].seat;
        if (candidate.status === 'available') {
          focusSeatById(candidate.id);
          return;
        }
      }
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      for (let r = pos.flatRow + step; r >= 0 && r < navRows.length; r += step) {
        const availableInRow = navRows[r].filter((item) => item.seat.status === 'available');
        if (availableInRow.length === 0) continue;
        availableInRow.sort(
          (a, b) => Math.abs(a.colIdx - pos.colIdx) - Math.abs(b.colIdx - pos.colIdx),
        );
        focusSeatById(availableInRow[0].seat.id);
        return;
      }
    } else if (e.key === 'Home') {
      e.preventDefault();
      const first = currentRow.find((item) => item.seat.status === 'available');
      if (first) focusSeatById(first.seat.id);
    } else if (e.key === 'End') {
      e.preventDefault();
      for (let i = currentRow.length - 1; i >= 0; i--) {
        if (currentRow[i].seat.status === 'available') {
          focusSeatById(currentRow[i].seat.id);
          return;
        }
      }
    }
  };

  if (layout.mode === 'UNAVAILABLE') {
    return (
      <div
        data-testid="seat-map-unavailable"
        className="max-w-lg mx-auto my-8 p-6 rounded-2xl bg-white dark:bg-[#242831] border border-[#E6E3DC] dark:border-[#333946] text-center space-y-2.5"
      >
        <BrokenFilmIcon className="w-7 h-7 text-[#E87878] mx-auto" />
        <h2 className="text-base font-semibold text-[#1A1C22] dark:text-[#F3EEE5]">
          Seat availability is currently unavailable for this screening.
        </h2>
        <p className="text-sm text-[#4D515E] dark:text-[#B1B4BC]">{layout.orientationNote}</p>
      </div>
    );
  }

  if (layout.mode === 'FREE_SEATING') {
    return (
      <div
        data-testid="seat-map-free-seating"
        className="max-w-xl mx-auto my-8 p-6 rounded-2xl bg-white dark:bg-[#242831] border border-[#E6E3DC] dark:border-[#333946] space-y-4"
      >
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-[#1A1C22] dark:text-[#F3EEE5]">
            <CinemaSeatIcon className="w-4 h-4 text-[#FF6B61]" />
            <h2 className="text-base font-semibold">Open Seating Auditorium</h2>
          </div>
          <p className="text-sm text-[#4D515E] dark:text-[#B1B4BC]">{layout.orientationNote}</p>
        </div>
        {layout.sections.length > 0 && (
          <div className="divide-y divide-[#E6E3DC] dark:divide-[#333946]">
            {layout.sections.map((sec) => (
              <div
                key={sec.sectionKey}
                className="py-3 flex items-center justify-between text-sm"
              >
                <div>
                  <div className="font-medium text-[#1A1C22] dark:text-[#F3EEE5]">{sec.name}</div>
                  <div className="text-xs text-[#4D515E] dark:text-[#B1B4BC]">
                    {sec.providerReportedAvailableCount} of {sec.providerReportedTotalCount} open
                  </div>
                </div>
                {sec.price > 0 && (
                  <span className="font-mono font-semibold text-[#1A1C22] dark:text-[#F3EEE5] tabular-nums">
                    {formatINR(sec.price)}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  const handleZoomOut = () => {
    setZoomMode('manual');
    setManualZoom(Math.max(0.65, Number((effectiveScale - 0.14).toFixed(2))));
  };
  const handleZoomIn = () => {
    setZoomMode('manual');
    setManualZoom(Math.min(1.4, Number((effectiveScale + 0.14).toFixed(2))));
  };
  const handleZoomFit = () => {
    setZoomMode('fit');
    setManualZoom(fitScale);
  };
  const handleZoomActual = () => {
    setZoomMode('manual');
    setManualZoom(1);
  };

  const hasPremiumTier = layout.sections.some((s) => s.isPremiumTier);
  const hasWheelchairSeats = layout.validation.metrics.wheelchairSeatCount > 0;
  const hasCoupleGroups = layout.validation.metrics.coupleGroupCount > 0;
  const hasOmittedPlaceholders = layout.validation.metrics.omittedOccupiedPlaceholderCount > 0;
  const isSoldOutShow = layout.inventory.renderedAvailableSeats === 0;
  const isImaxScreen = /\bimax\b/i.test(formatLabel || '');

  const frontOmittedSections = layout.omittedSoldOutSections.filter((s) => s.position === 'front');
  const rearOmittedSections = layout.omittedSoldOutSections.filter((s) => s.position !== 'front');

  return (
    <div
      className="space-y-4"
      data-testid="seat-map-2d"
      data-verification-status={layout.validation.verificationStatus}
    >
      {/* Compact Toolbar: Real Inventory Counts + Fit / Zoom Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-0.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#4D515E] dark:text-[#B1B4BC] tabular-nums">
          <span>
            <strong className="text-[#1A1C22] dark:text-[#F3EEE5]">
              {layout.inventory.renderedAvailableSeats}
            </strong>{' '}
            available
          </span>
          <span aria-hidden="true">·</span>
          <span>{layout.inventory.renderedOccupiedSeats} occupied</span>
          {layout.inventory.renderedUnavailableSeats > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span>{layout.inventory.renderedUnavailableSeats} blocked</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span>Up to {layout.maxSelectableTickets} seats</span>
        </div>

        <div
          className="inline-flex items-center gap-0.5 p-0.5 rounded-xl bg-white dark:bg-[#242831] border border-[#E6E3DC] dark:border-[#333946]"
          role="group"
          aria-label="Seat map zoom controls"
        >
          <button
            type="button"
            onClick={handleZoomOut}
            aria-label="Zoom out seat map"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#1A1C22] dark:text-[#F3EEE5] hover:bg-[#F6F4EF] dark:hover:bg-[#2A2F38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B61]"
          >
            <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleZoomActual}
            aria-label="Set seat map zoom to 100%"
            className={`px-2 h-8 rounded-lg text-[11px] font-mono tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B61] ${
              zoomMode === 'manual' && manualZoom === 1
                ? 'bg-[#F6F4EF] dark:bg-[#2A2F38] text-[#1A1C22] dark:text-[#F3EEE5] font-semibold'
                : 'text-[#4D515E] dark:text-[#B1B4BC] hover:text-[#1A1C22] dark:hover:text-[#F3EEE5]'
            }`}
          >
            {Math.round(effectiveScale * 100)}%
          </button>
          <button
            type="button"
            onClick={handleZoomIn}
            aria-label="Zoom in seat map"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#1A1C22] dark:text-[#F3EEE5] hover:bg-[#F6F4EF] dark:hover:bg-[#2A2F38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B61]"
          >
            <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          {fitScale < 1 && (
            <button
              type="button"
              onClick={handleZoomFit}
              data-testid="seat-map-fit-btn"
              aria-label="Fit entire auditorium width to screen"
              className={`px-2 h-8 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B61] ${
                zoomMode === 'fit'
                  ? 'text-[#15171C]'
                  : 'text-[#1A1C22] dark:text-[#F3EEE5] hover:bg-[#F6F4EF] dark:hover:bg-[#2A2F38]'
              }`}
              style={
                zoomMode === 'fit'
                  ? {
                      backgroundColor: 'var(--cs-session-accent, #FF6B61)',
                      color: 'var(--cs-session-accent-ink, #15171C)',
                    }
                  : undefined
              }
            >
              <Maximize2 className="w-3 h-3" aria-hidden="true" />
              <span>Fit</span>
            </button>
          )}
        </div>
      </div>

      {/* Explicit Sold-Out Banner when provider returned 0 available seats */}
      {isSoldOutShow && (
        <div
          role="status"
          data-testid="seat-map-sold-out-banner"
          className="px-4 py-3 rounded-xl bg-white dark:bg-[#242831] border border-[#E6E3DC] dark:border-[#333946] text-xs text-[#1A1C22] dark:text-[#F3EEE5] flex items-center gap-2.5"
        >
          <AlertCircle className="w-4 h-4 text-[#E87878] shrink-0" aria-hidden="true" />
          <span>No seats are currently available for this show.</span>
        </div>
      )}

      {/* Honest Partial-Feed or Provisional Disclosure (only when applicable) */}
      {(layout.mode === 'PROVISIONAL_ROW_MAP' || layout.inventory.isPartialSeatPayload) && (
        <div
          data-testid="seat-map-honesty-notice"
          className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#242831] border border-[#E6E3DC] dark:border-[#333946] text-xs text-[#4D515E] dark:text-[#B1B4BC] flex items-start gap-2"
        >
          <Info className="w-4 h-4 text-[#8295D8] shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            {layout.mode === 'PROVISIONAL_ROW_MAP'
              ? layout.orientationNote
              : `Live feed supplied ${layout.inventory.renderedTotalSeats} of ${layout.inventory.providerTotalSeats} seats for this hall. All ${layout.inventory.renderedAvailableSeats} shown bookable seats and seating blocks are verified; dashed outlines indicate non-bookable occupied seats omitted by the feed cap.`}
          </span>
        </div>
      )}

      {/* Selection Limit / Feedback Notice */}
      {selectionNotice && (
        <div
          role="status"
          aria-live="polite"
          data-testid="seat-selection-notice"
          className="px-3.5 py-2.5 rounded-xl bg-[#E5B36B]/14 border border-[#E5B36B]/45 text-xs text-[#1A1C22] dark:text-[#F3EEE5]"
        >
          {selectionNotice}
        </div>
      )}

      {/* Main Graphical 2D Auditorium Map */}
      <div
        ref={mapCardRef}
        onMouseLeave={() => setHoveredTooltip(null)}
        className="relative rounded-2xl bg-white dark:bg-[#242831] border border-[#E6E3DC] dark:border-[#333946] overflow-hidden shadow-xs"
      >
        {/* Edge-Aware Floating Seat Tooltip (Hover & Keyboard Focus — Zero Layout Shift) */}
        {hoveredTooltip && (
          <div
            role="tooltip"
            data-testid="seat-hover-tooltip"
            style={{
              left: `${hoveredTooltip.x}px`,
              top: `${hoveredTooltip.y}px`,
              transform: hoveredTooltip.placeBelow
                ? 'translate(-50%, 0%)'
                : 'translate(-50%, -100%)',
            }}
            className="pointer-events-none absolute z-30 min-w-[208px] max-w-[254px] px-3 py-2 rounded-xl bg-[#15171C]/96 border border-[#3A4150] shadow-2xl text-[#F3EEE5] transition-[opacity,transform] duration-150"
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-mono font-semibold text-[#F3EEE5]">
                Row {hoveredTooltip.seat.rowLabel} · Seat{' '}
                {hoveredTooltip.seat.seatNumber || hoveredTooltip.seat.label}
              </span>
              {hoveredTooltip.seat.price > 0 && (
                <span className="font-mono font-semibold text-[#D9B779] tabular-nums">
                  {formatINR(hoveredTooltip.seat.price)}
                </span>
              )}
            </div>
            <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-[#B1B4BC]">
              <span className="truncate">{hoveredTooltip.seat.areaName}</span>
              <span
                className={`font-semibold shrink-0 ${
                  selectedSet.has(hoveredTooltip.seat.id)
                    ? 'text-[#FF6B61]'
                    : hoveredTooltip.seat.status === 'available'
                      ? 'text-[#65B995]'
                      : 'text-[#858B96]'
                }`}
              >
                {selectedSet.has(hoveredTooltip.seat.id)
                  ? 'Selected'
                  : hoveredTooltip.seat.status === 'available'
                    ? 'Available'
                    : hoveredTooltip.seat.status === 'occupied'
                      ? 'Occupied'
                      : 'Blocked'}
              </span>
            </div>
            {(hoveredTooltip.seat.accessibleRole ||
              hoveredTooltip.seat.coupleGroupId ||
              hoveredTooltip.seat.isBestSeat) && (
              <div className="mt-1 pt-1 border-t border-white/10 text-[10px] text-[#D9B779] flex flex-wrap gap-x-2 gap-y-0.5">
                {hoveredTooltip.seat.accessibleRole === 'wheelchair' && (
                  <span>Wheelchair accessible seat</span>
                )}
                {hoveredTooltip.seat.accessibleRole === 'wheelchair_companion' && (
                  <span>Wheelchair companion seat</span>
                )}
                {hoveredTooltip.seat.coupleGroupId && <span>Couple / sofa pair</span>}
                {hoveredTooltip.seat.isBestSeat && <span>Optimal center view</span>}
              </div>
            )}
          </div>
        )}

        {/* Horizontal Pan Hint Bar (shown only when wide auditorium exceeds viewport width) */}
        {needsHorizontalPan && (
          <div className="px-3.5 py-1.5 border-b border-[#E6E3DC] dark:border-[#333946] bg-[#F6F4EF] dark:bg-[#1C1F25] flex items-center justify-between text-[11px] text-[#4D515E] dark:text-[#B1B4BC]">
            <span className="inline-flex items-center gap-1.5">
              <MoveHorizontal className="w-3.5 h-3.5 text-[#D9B779]" aria-hidden="true" />
              <span>Scroll horizontally to inspect all seating blocks</span>
            </span>
            {zoomMode !== 'fit' && fitScale < 1 && (
              <button
                type="button"
                onClick={handleZoomFit}
                className="text-[#FF6B61] font-semibold hover:underline"
              >
                Fit width
              </button>
            )}
          </div>
        )}

        {/* Scrollable / Pannable Auditorium Viewport with Layout-Aware Scaling (Zero Clipping!) */}
        <div
          ref={scrollViewportRef}
          className="overflow-x-auto overflow-y-auto px-3 sm:px-5 pt-6 pb-8 touch-pan-x touch-pan-y"
          onScroll={() => setHoveredTooltip(null)}
          aria-label="Interactive auditorium seat map. Use arrow keys to move between seats and Enter or Space to select."
        >
          <div
            className="mx-auto relative"
            style={{
              width: `${scaledWidth}px`,
              height: scaledHeight ? `${scaledHeight}px` : undefined,
            }}
          >
            <div
              ref={innerContentRef}
              style={{
                width: `${naturalContentWidth}px`,
                transform: effectiveScale === 1 ? undefined : `scale(${effectiveScale})`,
                transformOrigin: 'top left',
              }}
            >
              {/* Curved Cinema Screen Indicator at Top Centre */}
              <div
                className="mb-7 flex flex-col items-center"
                data-testid="seat-map-screen-indicator"
              >
                <div className="w-full max-w-[460px] px-4">
                  <svg
                    viewBox="0 0 420 42"
                    className="w-full h-10 overflow-visible"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                    aria-hidden="true"
                  >
                    <defs>
                      <linearGradient
                        id="cinescopeScreenArcGlow"
                        x1="210"
                        y1="6"
                        x2="210"
                        y2="40"
                        gradientUnits="userSpaceOnUse"
                      >
                        <stop offset="0%" stopColor="#D9B779" stopOpacity="0.3" />
                        <stop offset="100%" stopColor="#D9B779" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    <path
                      d="M 16 24 Q 210 2 404 24 L 388 40 Q 210 22 32 40 Z"
                      fill="url(#cinescopeScreenArcGlow)"
                    />
                    <path
                      d="M 16 24 Q 210 2 404 24"
                      stroke="var(--cs-session-accent, #FF6B61)"
                      strokeWidth="2.75"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.28em] font-semibold text-[#1A1C22] dark:text-[#F3EEE5] -mt-1">
                  {isImaxScreen && <ImaxFrameIcon className="w-3.5 h-3.5 text-[#D9B779]" />}
                  <span>{isImaxScreen ? 'IMAX SCREEN' : 'SCREEN'}</span>
                </div>
                {(screenLabel || formatLabel) && (
                  <div className="text-[11px] text-[#4D515E] dark:text-[#B1B4BC] mt-0.5">
                    {[screenLabel, formatLabel].filter(Boolean).join(' · ')}
                  </div>
                )}
              </div>

              {/* Front Completely Sold-Out Sections Omitted by Feed Cap */}
              {frontOmittedSections.length > 0 && (
                <div className="mb-5 space-y-2">
                  {frontOmittedSections.map((sec) => (
                    <div
                      key={`omitted-front-${sec.areaCode}-${sec.areaNum}`}
                      className="px-3.5 py-2 rounded-xl bg-[#F6F4EF] dark:bg-[#1C1F25] border border-dashed border-[#D6D3CB] dark:border-[#333946] flex items-center justify-between text-xs text-[#4D515E] dark:text-[#B1B4BC]"
                    >
                      <span className="font-medium text-[#1A1C22] dark:text-[#F3EEE5]">
                        {sec.name} {sec.price > 0 ? `· ${formatINR(sec.price)}` : ''}
                      </span>
                      <span className="font-mono text-[11px]">
                        Sold out ({sec.providerTotalCount} seats)
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* Sections -> Rows -> Track-Aligned Interactive Cinema Chairs */}
              <div className="space-y-6" role="grid" aria-label="Cinema seating chart">
                {layout.sections.map((section) => (
                  <div
                    key={section.sectionKey}
                    role="rowgroup"
                    aria-label={`${section.name}${section.price > 0 ? `, ${formatINR(section.price)}` : ''}`}
                    className="space-y-2.5"
                  >
                    {/* Restrained Section Header */}
                    <div className="flex items-center justify-between gap-4 pb-1.5 border-b border-[#E6E3DC] dark:border-[#333946]">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold tracking-wide text-[#1A1C22] dark:text-[#F3EEE5]">
                          {section.name}
                        </span>
                        {section.price > 0 && (
                          <span className="font-mono text-xs font-semibold text-[#D9B779] tabular-nums">
                            {formatINR(section.price)}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-[#4D515E] dark:text-[#B1B4BC] tabular-nums">
                        {section.availableCount} available
                        {section.providerReportedTotalCount > section.totalRenderedCount
                          ? ` · ${section.providerReportedTotalCount} total`
                          : ''}
                      </span>
                    </div>

                    {/* Seating Rows */}
                    <div className="space-y-2">
                      {section.rows.map((row) => {
                        const omittedSet = new Set(row.omittedOccupiedCols);
                        return (
                          <div
                            key={row.rowKey}
                            role="row"
                            className={`flex items-center justify-center gap-2 ${
                              row.aisleBefore ? 'pt-3.5' : ''
                            }`}
                          >
                            {/* Left Row Label */}
                            <span
                              className="w-7 pr-1 py-1 text-right font-mono text-[11px] font-semibold text-zinc-500 dark:text-[#A8A8A5] select-none shrink-0"
                              aria-hidden="true"
                            >
                              {row.rowLabel}
                            </span>

                            {/* Collapsed Proportional Tracks (Preserves Real Aisles, Eliminates 100px Canyons) */}
                            <div
                              className="flex items-center"
                              style={{ gap: `${gapPx}px` }}
                            >
                              {tracks.map((track, tIdx) => {
                                if (track.type === 'aisle') {
                                  const aislePx = Math.round(seatPx * track.widthFactor);
                                  return (
                                    <span
                                      key={`${row.rowKey}-aisle-${tIdx}`}
                                      style={{ width: `${aislePx}px`, height: `${seatPx}px` }}
                                      className="inline-block shrink-0"
                                      aria-hidden="true"
                                    />
                                  );
                                }

                                const colIdx = track.colIdx;
                                const seat = row.cells[colIdx];

                                if (!seat) {
                                  if (omittedSet.has(colIdx)) {
                                    // Non-bookable visual placeholder for sold seat omitted by 300-seat MCP cap
                                    return (
                                      <span
                                        key={`${row.rowKey}-omitted-${colIdx}`}
                                        style={{ width: `${seatPx}px`, height: `${seatPx}px` }}
                                        className="relative inline-block shrink-0 opacity-65"
                                        aria-hidden="true"
                                        title="Occupied (not available for booking)"
                                      >
                                        <CinemaSeatSilhouette
                                          state="omitted_occupied"
                                          isPremium={false}
                                        />
                                      </span>
                                    );
                                  }

                                  return (
                                    <span
                                      key={`${row.rowKey}-empty-${colIdx}`}
                                      style={{ width: `${seatPx}px`, height: `${seatPx}px` }}
                                      className="inline-block shrink-0"
                                      aria-hidden="true"
                                    />
                                  );
                                }

                                const isSelected = selectedSet.has(seat.id);
                                const isAvailable = seat.status === 'available';
                                const isOccupied = seat.status === 'occupied';
                                const isRecommended = isAvailable && recommendedSet.has(seat.id);
                                const isAccessible = Boolean(seat.accessibleRole);
                                const visualState:
                                  | 'available'
                                  | 'selected'
                                  | 'occupied'
                                  | 'unavailable' = isSelected
                                  ? 'selected'
                                  : isAvailable
                                    ? 'available'
                                    : isOccupied
                                      ? 'occupied'
                                      : 'unavailable';

                                // Check if next seat track is a couple-sofa partner
                                const nextTrack = tracks[tIdx + 1];
                                const nextSeat =
                                  nextTrack && nextTrack.type === 'seat'
                                    ? row.cells[nextTrack.colIdx]
                                    : null;
                                const linkedRight = Boolean(
                                  seat.coupleGroupId &&
                                    nextSeat?.coupleGroupId === seat.coupleGroupId,
                                );

                                const displayNum = seat.seatNumber || seat.label;
                                const statusWord = isSelected
                                  ? 'Selected'
                                  : isAvailable
                                    ? 'Available'
                                    : isOccupied
                                      ? 'Occupied'
                                      : 'Blocked';
                                const ariaParts = [
                                  `Row ${seat.rowLabel}`,
                                  `Seat ${displayNum}`,
                                  statusWord,
                                ];
                                if (seat.accessibleRole === 'wheelchair') {
                                  ariaParts.push('Wheelchair accessible');
                                } else if (seat.accessibleRole === 'wheelchair_companion') {
                                  ariaParts.push('Wheelchair companion');
                                }
                                if (seat.coupleGroupId) ariaParts.push('Couple sofa seat');
                                if (seat.isPremiumTier) ariaParts.push(seat.areaName);
                                if (seat.price > 0) ariaParts.push(formatINR(seat.price));
                                const ariaLabel = ariaParts.join(', ');

                                return (
                                  <span
                                    key={seat.id}
                                    role="gridcell"
                                    className="relative shrink-0"
                                  >
                                    <button
                                      ref={(el) => {
                                        if (el) seatButtonRefs.current.set(seat.id, el);
                                        else seatButtonRefs.current.delete(seat.id);
                                      }}
                                      type="button"
                                      disabled={!isAvailable}
                                      onClick={(e) => {
                                        if (!isAvailable) return;
                                        const wasSelected = isSelected;
                                        onToggleSeat(seat);
                                        showTooltipForButton(seat, e.currentTarget);
                                        if (!wasSelected) {
                                          const rect = e.currentTarget.getBoundingClientRect();
                                          emitCinemaParticleBurst({
                                            kind: 'seat',
                                            x: rect.left + rect.width / 2,
                                            y: rect.top + rect.height / 2,
                                            color: '#FF6B61',
                                            count: 2,
                                          });
                                        }
                                      }}
                                      onMouseEnter={(e) =>
                                        showTooltipForButton(seat, e.currentTarget)
                                      }
                                      onFocus={(e) => showTooltipForButton(seat, e.currentTarget)}
                                      onBlur={() => setHoveredTooltip(null)}
                                      onKeyDown={(e) => handleSeatKeyDown(e, seat)}
                                      data-testid={`seat-btn-${seat.id}`}
                                      data-seat-status={visualState}
                                      data-seat-accessible={seat.accessibleRole ?? ''}
                                      aria-pressed={isSelected}
                                      aria-label={ariaLabel}
                                      style={{ width: `${seatPx}px`, height: `${seatPx}px` }}
                                      className={`cinema-seat-btn relative ${textClass} shrink-0 font-mono leading-none flex items-center justify-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B61] focus-visible:ring-offset-1 focus-visible:ring-offset-white dark:focus-visible:ring-offset-[#242831] ${
                                        isSelected
                                          ? 'cinema-seat-selected cinema-seat-selected-pop text-[#15171C] font-bold cursor-pointer'
                                          : isAvailable
                                            ? isAccessible
                                              ? 'cinema-seat-available text-[#394A8A] dark:text-[#B8C5EE] font-semibold hover:ring-1 hover:ring-[#8295D8] cursor-pointer'
                                              : 'cinema-seat-available text-[#166248] dark:text-[#C5EFE0] font-semibold hover:ring-1 hover:ring-[#FF6B61]/75 cursor-pointer'
                                            : 'text-[#858B96] dark:text-[#6E7585] cursor-not-allowed'
                                      }`}
                                    >
                                      <CinemaSeatSilhouette
                                        state={visualState}
                                        isPremium={seat.isPremiumTier}
                                        isRecommended={isRecommended}
                                        isAccessible={isAccessible}
                                        isBestSeat={seat.isBestSeat}
                                      />
                                      <span
                                        className="relative z-10 -mt-1 select-none flex items-center justify-center"
                                        style={
                                          isSelected
                                            ? { color: 'var(--cs-session-accent-ink, #15171C)' }
                                            : undefined
                                        }
                                      >
                                        {isOccupied ? (
                                          ''
                                        ) : isAccessible && !isSelected ? (
                                          <Accessibility
                                            className="w-3 h-3"
                                            aria-hidden="true"
                                          />
                                        ) : (
                                          displayNum
                                        )}
                                      </span>
                                      {isSelected && (
                                        <span
                                          className="absolute -top-1 -right-1 z-20 w-3.5 h-3.5 rounded-full bg-[#15171C] text-[#F3EEE5] flex items-center justify-center shadow-xs"
                                          aria-hidden="true"
                                        >
                                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                                        </span>
                                      )}
                                    </button>
                                    {/* Subtle couple-sofa horizontal link */}
                                    {linkedRight && (
                                      <span
                                        aria-hidden="true"
                                        style={{ width: `${gapPx + 2}px` }}
                                        className="pointer-events-none absolute top-1/2 -right-[5px] -translate-y-1/2 h-[2px] bg-[#D9B779]/70 rounded-full"
                                      />
                                    )}
                                  </span>
                                );
                              })}
                            </div>

                            {/* Right Row Label */}
                            <span
                              className="w-7 pl-1 text-left font-mono text-[11px] font-semibold text-zinc-500 dark:text-[#A8A8A5] select-none shrink-0"
                              aria-hidden="true"
                            >
                              {row.rowLabel}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              {/* Rear Completely Sold-Out Sections Omitted by Feed Cap */}
              {rearOmittedSections.length > 0 && (
                <div className="mt-6 space-y-2">
                  {rearOmittedSections.map((sec) => (
                    <div
                      key={`omitted-rear-${sec.areaCode}-${sec.areaNum}`}
                      className="px-3.5 py-2 rounded-xl bg-[#F6F4EF] dark:bg-[#1C1F25] border border-dashed border-[#D6D3CB] dark:border-[#333946] flex items-center justify-between text-xs text-[#4D515E] dark:text-[#B1B4BC]"
                    >
                      <span className="font-medium text-[#1A1C22] dark:text-[#F3EEE5]">
                        {sec.name} {sec.price > 0 ? `· ${formatINR(sec.price)}` : ''}
                      </span>
                      <span className="font-mono text-[11px]">
                        Sold out ({sec.providerTotalCount} seats)
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Accessible Status Legend (Colour + Shape/Symbol Indicators) */}
        <div
          className="px-4 sm:px-6 py-3.5 border-t border-[#E6E3DC] dark:border-[#333946] bg-[#F6F4EF] dark:bg-[#1C1F25] flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-[#4D515E] dark:text-[#B1B4BC]"
          aria-label="Seat status legend"
          data-testid="seat-map-legend"
        >
          <span className="inline-flex items-center gap-2">
            <span className="relative w-5 h-5 inline-block">
              <CinemaSeatSilhouette state="available" isPremium={false} />
            </span>
            <span>Available</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="relative w-5 h-5 inline-block">
              <CinemaSeatSilhouette state="selected" isPremium={false} />
              <Check
                className="w-2.5 h-2.5 text-[#15171C] stroke-[3] absolute top-1 left-1/2 -translate-x-1/2"
                aria-hidden="true"
              />
            </span>
            <span>Selected</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="relative w-5 h-5 inline-flex items-center justify-center">
              <CinemaSeatSilhouette state="occupied" isPremium={false} />
              <X className="w-2.5 h-2.5 text-[#858B96] relative z-10 -mt-0.5" aria-hidden="true" />
            </span>
            <span>Occupied</span>
          </span>
          {hasOmittedPlaceholders && (
            <span className="inline-flex items-center gap-2">
              <span className="relative w-5 h-5 inline-block opacity-75">
                <CinemaSeatSilhouette state="omitted_occupied" isPremium={false} />
              </span>
              <span>Sold (feed cap)</span>
            </span>
          )}
          <span className="inline-flex items-center gap-2">
            <span className="relative w-5 h-5 inline-block">
              <CinemaSeatSilhouette state="unavailable" isPremium={false} />
            </span>
            <span>Blocked</span>
          </span>
          {hasWheelchairSeats && (
            <span className="inline-flex items-center gap-2">
              <span className="relative w-5 h-5 inline-flex items-center justify-center">
                <CinemaSeatSilhouette state="available" isPremium={false} isAccessible={true} />
                <Accessibility className="w-2.5 h-2.5 text-[#8295D8] relative z-10 -mt-0.5" aria-hidden="true" />
              </span>
              <span>Wheelchair</span>
            </span>
          )}
          {hasPremiumTier && (
            <span className="inline-flex items-center gap-2">
              <span className="relative w-5 h-5 inline-block">
                <CinemaSeatSilhouette state="available" isPremium={true} />
              </span>
              <span>{hasCoupleGroups ? 'Premium / Couple' : 'Premium'}</span>
            </span>
          )}
        </div>
      </div>

      {/* Compact Secondary Expandable Disclosure: Pricing & Categories */}
      {layout.sections.length > 0 && (
        <div className="rounded-xl bg-white dark:bg-[#242831] border border-[#E6E3DC] dark:border-[#333946] overflow-hidden">
          <button
            type="button"
            onClick={() => setShowCategories((v) => !v)}
            aria-expanded={showCategories}
            className="w-full px-4 py-3 flex items-center justify-between text-xs font-semibold text-[#1A1C22] dark:text-[#F3EEE5] hover:bg-[#F6F4EF] dark:hover:bg-[#2A2F38] transition-colors"
          >
            <span>Seating Categories &amp; Prices ({layout.sections.length})</span>
            {showCategories ? (
              <ChevronUp className="w-4 h-4 text-[#4D515E] dark:text-[#B1B4BC]" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#4D515E] dark:text-[#B1B4BC]" aria-hidden="true" />
            )}
          </button>
          {showCategories && (
            <div className="px-4 pb-3 border-t border-[#E6E3DC] dark:border-[#333946] divide-y divide-[#ECEAE4] dark:divide-[#2A2F38]">
              {layout.sections.map((sec) => (
                <div
                  key={sec.sectionKey}
                  className="py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <span className="font-semibold text-[#1A1C22] dark:text-[#F3EEE5]">
                      {sec.name}
                    </span>
                    <span className="ml-2 text-[#4D515E] dark:text-[#B1B4BC] tabular-nums">
                      {sec.availableCount} of {sec.providerReportedTotalCount} seats available
                    </span>
                  </div>
                  {sec.price > 0 && (
                    <span className="font-mono font-semibold text-[#D9B779] tabular-nums">
                      {formatINR(sec.price)}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
