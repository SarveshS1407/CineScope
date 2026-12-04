import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Info,
  Landmark,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Smartphone,
} from 'lucide-react';
import { AnimatedCounter } from '../motion/CinemaMotion';
import type { Seat3D } from '../../domain/types';
import type { DistrictSeatMapResult } from '../../server/districtMcp/types';
import { fetchDistrictSeatAvailability } from '../../services/providers';
import {
  buildDistrictSeatLayout,
  type DistrictSeatNode,
} from '../../engine/districtSeatLayout';
import { computeSeatViewMetrics } from '../../engine/auditoriumGeometry';
import {
  evaluateSeatInspectionResult,
  mapSeatInspectionError,
} from '../../engine/seatInspection';
import {
  SCREEN_VISUAL_ASSETS,
  LIGHTING_PRESETS,
  type LightingPresetId,
} from '../../engine/visualVariationEngine';
import {
  AUDITORIUM_DESIGN_TEMPLATES,
  getAuditoriumDesignTemplateById,
  selectAuditoriumDesignTemplate,
  type AuditoriumDesignTemplateId,
} from '../../engine/auditoriumDesignTemplates';
import { formatINR } from '../../domain/bookingMath';
import { validateBookingForTicketPreview } from '../../utils/cinemaMotionEngine';
import { SeatMap2D } from './SeatMap2D';
import { SeatSensePanel } from './SeatSensePanel';
import {
  CinematicTicketGenerator,
  type TicketPreviewData,
} from './CinematicTicketGenerator';
import { buildSeatSenseRecommendations } from '../../engine/seatSense';
import { Auditorium3DCanvas, type CameraPreset } from '../auditorium/Auditorium3DCanvas';
import { Auditorium3DErrorBoundary } from '../auditorium/Auditorium3DErrorBoundary';
import {
  ApertureIcon,
  BrokenFilmIcon,
  CinemaSeatIcon,
  ClapperLoader,
  FilmBackArrowIcon,
  ImaxFrameIcon,
  Orbit360Icon,
  ProjectorIcon,
  ThreeDGlassesIcon,
  TicketCheckIcon,
  TicketStubIcon,
} from '../icons/CineScopeIcons';

export interface SeatBookingShowtimeContext {
  showtimeId: string;
  cinemaId: string;
  sessionId: string;
  movieId: string;
  movieTitle: string;
  moviePosterUrl?: string | null;
  cinemaName: string;
  cinemaLocality?: string | null;
  screenName: string;
  auditoriumId?: string;
  date: string;
  startTime12: string;
  startTime24: string;
  language: string;
  format: string;
  requestedSeatCount?: number;
}

interface SeatBookingPageProps {
  context: SeatBookingShowtimeContext;
  initialViewMode?: '2d' | '3d';
  initialSeatMap?: DistrictSeatMapResult | null;
  onViewModeChange?: (mode: '2d' | '3d') => void;
  onBackToShowtimes: () => void;
}

export const SeatBookingPage: React.FC<SeatBookingPageProps> = ({
  context,
  initialViewMode = '2d',
  initialSeatMap = null,
  onViewModeChange,
  onBackToShowtimes,
}) => {
  const [viewMode, setViewMode] = useState<'2d' | '3d'>(initialViewMode);
  const [step, setStep] = useState<'seats' | 'ticket_preview' | 'payment'>('seats');
  const [preferredPayMethod, setPreferredPayMethod] = useState<'upi' | 'card' | 'netbanking'>('upi');

  const initialMatchesContext = Boolean(
    initialSeatMap &&
      initialSeatMap.districtShowId === context.sessionId &&
      initialSeatMap.districtCinemaId === context.cinemaId &&
      initialSeatMap.freshness !== 'UNAVAILABLE',
  );

  const [loading, setLoading] = useState<boolean>(!initialMatchesContext);
  const [error, setError] = useState<string | null>(null);
  const [seatMap, setSeatMap] = useState<DistrictSeatMapResult | null>(
    initialMatchesContext ? initialSeatMap : null,
  );

  // Single source of truth shared between 2D Seat Map and 3D Auditorium
  const [selectedSeatIds, setSelectedSeatIds] = useState<string[]>([]);
  const [selectionNotice, setSelectionNotice] = useState<string | null>(null);

  // Requested seat quantity preserved from SeatQuantityModal (changeable in-place!)
  const [targetSeatCount, setTargetSeatCount] = useState<number | null>(() =>
    typeof context.requestedSeatCount === 'number' && context.requestedSeatCount > 0
      ? Math.max(1, Math.min(10, Math.round(context.requestedSeatCount)))
      : null,
  );

  const initialIsImax = /\bimax\b/i.test(initialSeatMap?.format || context.format || '');

  // 3D Camera & Ambience Controls State
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('overview');
  const [previewSeatId, setPreviewSeatId] = useState<string | null>(null);
  const [hoveredSeat3D, setHoveredSeat3D] = useState<Seat3D | null>(null);
  const [cameraResetNonce, setCameraResetNonce] = useState<number>(0);
  const [lightingPreset, setLightingPreset] = useState<LightingPresetId>(
    initialIsImax ? 'IMMERSIVE_PREVIEW' : 'PRE_SHOW',
  );
  const [activeVisualAssetId, setActiveVisualAssetId] = useState<string | null>(null);
  const [showAmbiencePanel, setShowAmbiencePanel] = useState<boolean>(false);
  const [designTemplateId, setDesignTemplateId] = useState<AuditoriumDesignTemplateId>(() =>
    selectAuditoriumDesignTemplate({
      cinemaName: initialSeatMap?.cinemaName || context.cinemaName,
      format: initialSeatMap?.format || context.format,
      auditoriumId: context.auditoriumId,
      screenName: initialSeatMap?.screenName || context.screenName,
    }).id,
  );

  const activeDesignTemplate = useMemo(
    () => getAuditoriumDesignTemplateById(designTemplateId),
    [designTemplateId],
  );

  const visualAssets = SCREEN_VISUAL_ASSETS;
  const activeVisualAsset = useMemo(
    () => visualAssets.find((a) => a.id === activeVisualAssetId) ?? null,
    [visualAssets, activeVisualAssetId],
  );

  const requestSeqRef = useRef(0);

  const handleSetViewMode = (mode: '2d' | '3d') => {
    setViewMode(mode);
    onViewModeChange?.(mode);
  };

  const loadSeats = async () => {
    const seq = ++requestSeqRef.current;
    setLoading(true);
    setError(null);
    setSelectedSeatIds([]);
    setSelectionNotice(null);
    setPreviewSeatId(null);
    setCameraPreset('overview');
    setStep('seats');

    try {
      const res = await fetchDistrictSeatAvailability({
        cinemaId: context.cinemaId,
        sessionId: context.sessionId,
      });
      if (seq !== requestSeqRef.current) return;

      const evaluated = evaluateSeatInspectionResult(res, {
        cinemaId: context.cinemaId,
        showtimeId: context.sessionId,
      });

      if (evaluated.status === 'error' || evaluated.status === 'unavailable') {
        setSeatMap(null);
        setError(evaluated.message);
      } else {
        setSeatMap(evaluated.seatMap);
      }
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      const mapped = mapSeatInspectionError(err);
      setSeatMap(null);
      setError(mapped.message);
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    setViewMode(initialViewMode);
    setSelectedSeatIds([]);
    setSelectionNotice(null);
    setPreviewSeatId(null);
    setCameraPreset('overview');
    setStep('seats');
    setTargetSeatCount(
      typeof context.requestedSeatCount === 'number' && context.requestedSeatCount > 0
        ? Math.max(1, Math.min(10, Math.round(context.requestedSeatCount)))
        : null,
    );
    setLightingPreset(
      /\bimax\b/i.test(initialSeatMap?.format || context.format || '')
        ? 'IMMERSIVE_PREVIEW'
        : 'PRE_SHOW',
    );
    setDesignTemplateId(
      selectAuditoriumDesignTemplate({
        cinemaName: initialSeatMap?.cinemaName || context.cinemaName,
        format: initialSeatMap?.format || context.format,
        auditoriumId: context.auditoriumId,
        screenName: initialSeatMap?.screenName || context.screenName,
      }).id,
    );

    if (
      initialSeatMap &&
      initialSeatMap.districtShowId === context.sessionId &&
      initialSeatMap.districtCinemaId === context.cinemaId &&
      initialSeatMap.freshness !== 'UNAVAILABLE'
    ) {
      setSeatMap(initialSeatMap);
      setError(null);
      setLoading(false);
    } else {
      void loadSeats();
    }
  }, [context.cinemaId, context.sessionId]);

  const layout = useMemo(
    () =>
      buildDistrictSeatLayout(seatMap, {
        cinemaName: context.cinemaName,
        screenName: context.screenName,
        format: context.format,
      }),
    [seatMap, context.cinemaName, context.screenName, context.format],
  );

  // Clamp requested seat quantity to provider limit & rendered available seats once layout loads
  const maxOrderSeats = Math.max(
    1,
    Math.min(
      layout.maxSelectableTickets,
      layout.inventory.renderedAvailableSeats > 0
        ? layout.inventory.renderedAvailableSeats
        : layout.maxSelectableTickets,
    ),
  );

  const effectiveTargetCount =
    targetSeatCount !== null ? Math.max(1, Math.min(maxOrderSeats, targetSeatCount)) : null;

  const selectionLimit = effectiveTargetCount ?? layout.maxSelectableTickets;

  const adjustTargetSeatCount = (delta: number) => {
    const base = effectiveTargetCount ?? Math.max(1, selectedSeatIds.length || 2);
    const next = Math.max(1, Math.min(maxOrderSeats, base + delta));
    setTargetSeatCount(next);
    setSelectionNotice(null);
    setSelectedSeatIds((prev) => (prev.length > next ? prev.slice(0, next) : prev));
  };

  // If screening has no 3D seats (e.g. open seating), stay cleanly on 2D view
  useEffect(() => {
    if (!loading && viewMode === '3d' && layout.seats3D.length === 0) {
      handleSetViewMode('2d');
    }
  }, [loading, viewMode, layout.seats3D.length]);

  // Toggle seat from either 2D or 3D mode (ONE shared source of truth!)
  const toggleSeatById = (seatId: string) => {
    const node = layout.seatsById[seatId];
    if (!node || node.status !== 'available') return;

    setSelectedSeatIds((prev) => {
      if (prev.includes(seatId)) {
        setSelectionNotice(null);
        return prev.filter((id) => id !== seatId);
      }
      if (prev.length >= selectionLimit) {
        setSelectionNotice(
          effectiveTargetCount !== null
            ? `You have selected ${effectiveTargetCount} of ${effectiveTargetCount} seats. Deselect a seat or tap + to change seat count.`
            : `You can select up to ${layout.maxSelectableTickets} seats per booking for this showtime.`,
        );
        return prev;
      }
      setSelectionNotice(null);
      return [...prev, seatId];
    });
  };

  const handleToggleSeat2D = (seat: DistrictSeatNode) => {
    toggleSeatById(seat.id);
    if (seat.status === 'available') {
      setPreviewSeatId(seat.id);
    }
  };

  const handleToggleSeat3D = (seat: Seat3D) => {
    toggleSeatById(seat.id);
    if (seat.status === 'AVAILABLE') {
      setPreviewSeatId(seat.id);
    }
  };

  const selectedSeatNodes = useMemo(
    () =>
      selectedSeatIds
        .map((id) => layout.seatsById[id])
        .filter((s): s is DistrictSeatNode => Boolean(s)),
    [selectedSeatIds, layout.seatsById],
  );

  const selectedCategoryGroups = useMemo(() => {
    const map = new Map<
      string,
      { areaName: string; unitPrice: number; labels: string[]; subtotal: number }
    >();
    for (const s of selectedSeatNodes) {
      const key = `${s.areaCode}::${s.areaName}::${s.price}`;
      const existing = map.get(key) ?? {
        areaName: s.areaName,
        unitPrice: s.price,
        labels: [],
        subtotal: 0,
      };
      existing.labels.push(s.label);
      existing.subtotal = Number((existing.subtotal + s.price).toFixed(2));
      map.set(key, existing);
    }
    return Array.from(map.values());
  }, [selectedSeatNodes]);

  const ticketSubtotal = useMemo(
    () => Number(selectedSeatNodes.reduce((sum, s) => sum + s.price, 0).toFixed(2)),
    [selectedSeatNodes],
  );

  const effectiveMovieTitle = seatMap?.movieTitle || context.movieTitle;
  const effectiveCinemaName = seatMap?.cinemaName || context.cinemaName;
  const effectiveScreenName = seatMap?.screenName || context.screenName;
  const effectiveLanguage = seatMap?.language || context.language;
  const effectiveFormat = seatMap?.format || context.format;
  const isImaxScreening = /\bimax\b/i.test(effectiveFormat);

  const remainingToSelect =
    effectiveTargetCount !== null
      ? Math.max(0, effectiveTargetCount - selectedSeatNodes.length)
      : 0;
  const canContinue =
    selectedSeatNodes.length > 0 &&
    (effectiveTargetCount === null || selectedSeatNodes.length === effectiveTargetCount);

  const activePreviewSeatId =
    previewSeatId && layout.seatsById[previewSeatId]
      ? previewSeatId
      : selectedSeatIds[selectedSeatIds.length - 1] ??
        layout.allSeats.find((s) => s.status === 'available')?.id ??
        layout.allSeats[0]?.id ??
        null;

  const activePreviewSeat3D = useMemo(
    () => layout.seats3D.find((s) => s.id === activePreviewSeatId) ?? null,
    [layout.seats3D, activePreviewSeatId],
  );

  const activeSeatViewMetrics = useMemo(() => {
    if (!activePreviewSeat3D) return null;
    try {
      return computeSeatViewMetrics(activePreviewSeat3D, layout.auditoriumSpec3D);
    } catch {
      return null;
    }
  }, [activePreviewSeat3D, layout.auditoriumSpec3D]);

  const isSeatedCamera = cameraPreset === 'first_person' || cameraPreset === 'immersive_360';

  const seatSenseRecommendedIds = useMemo(
    () => buildSeatSenseRecommendations(layout, 'OVERALL').slice(0, 3).map((r) => r.seatId),
    [layout],
  );

  const handlePreviewSeatFromSense = (seatId: string) => {
    setPreviewSeatId(seatId);
    setCameraPreset('first_person');
    if (layout.seats3D.length > 0) {
      handleSetViewMode('3d');
    }
  };

  const handleContinueFromSeats = () => {
    const selectedSeatsForValidation = selectedSeatIds.map((id) => {
      const node = layout.seatsById[id];
      return {
        id,
        label: node?.label ?? id,
        status: node?.status ?? 'unavailable',
      };
    });

    const validation = validateBookingForTicketPreview({
      movieTitle: effectiveMovieTitle,
      cinemaName: effectiveCinemaName,
      date: context.date,
      startTime12: context.startTime12,
      targetSeatCount: effectiveTargetCount ?? Math.max(1, selectedSeatsForValidation.length),
      selectedSeats: selectedSeatsForValidation,
    });

    if (!validation.valid) {
      setSelectionNotice(validation.reason ?? 'Please verify your selected seats.');
      return;
    }

    setSelectionNotice(null);
    setStep('ticket_preview');
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const ticketPreviewData: TicketPreviewData = useMemo(
    () => ({
      movieId: context.movieId,
      movieTitle: effectiveMovieTitle,
      moviePosterUrl: context.moviePosterUrl ?? null,
      language: effectiveLanguage,
      format: effectiveFormat,
      cinemaName: effectiveCinemaName,
      cinemaLocality: context.cinemaLocality ?? null,
      screenName: effectiveScreenName,
      date: context.date,
      startTime12: context.startTime12,
      seatLabels: selectedSeatNodes.map((s) => s.label),
      categoryGroups: selectedCategoryGroups,
      ticketSubtotal,
    }),
    [
      context.movieId,
      effectiveMovieTitle,
      context.moviePosterUrl,
      effectiveLanguage,
      effectiveFormat,
      effectiveCinemaName,
      context.cinemaLocality,
      effectiveScreenName,
      context.date,
      context.startTime12,
      selectedSeatNodes,
      selectedCategoryGroups,
      ticketSubtotal,
    ],
  );

  // ---------------------------------------------------------------------------
  // Step 2: Cinematic Ticket Generator & Booking Ticket Preview
  // ---------------------------------------------------------------------------
  if (step === 'ticket_preview') {
    return (
      <div
        className="pb-16 cinema-frame-enter"
        data-testid="seat-booking-ticket-preview-step"
        data-trail-zone="disabled"
      >
        <CinematicTicketGenerator
          data={ticketPreviewData}
          onEditSeats={() => {
            setStep('seats');
            if (typeof window !== 'undefined') {
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }
          }}
          onContinueToPayment={() => {
            setStep('payment');
            if (typeof window !== 'undefined') {
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }
          }}
        />
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Step 3: Payment & Authorisation Transition (Honest Checkout — No Fake Ref)
  // ---------------------------------------------------------------------------
  if (step === 'payment') {
    const paymentMethods = [
      {
        id: 'upi' as const,
        label: 'UPI / Instant Pay',
        subtitle: 'GPay, PhonePe, Paytm, BHIM',
        icon: Smartphone,
      },
      {
        id: 'card' as const,
        label: 'Credit / Debit Card',
        subtitle: 'Visa, Mastercard, RuPay',
        icon: CreditCard,
      },
      {
        id: 'netbanking' as const,
        label: 'Net Banking & Wallets',
        subtitle: 'All major Indian banks',
        icon: Landmark,
      },
    ];

    const previewReceiptBars = [
      2, 1, 3, 1, 2, 1, 1, 3, 2, 1, 2, 3, 1, 1, 2, 1, 3, 1, 2, 2, 1, 3, 1, 2, 1, 1, 2, 3, 1, 2,
      1, 3, 2, 1, 2, 1, 3, 1,
    ];

    return (
      <div
        className="max-w-5xl mx-auto space-y-6 pb-16 cinema-page-enter"
        data-testid="booking-summary-view"
        data-trail-zone="disabled"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setStep('ticket_preview')}
              data-testid="payment-back-ticket-btn"
              className="cinema-btn min-h-[40px] px-3.5 rounded-xl bg-white dark:bg-[#1E222B] border border-[#E2DFD7] dark:border-white/[0.1] text-xs font-semibold text-[#1A1C22] dark:text-[#F3EEE5] inline-flex items-center gap-1.5 hover:border-[#FF6B61]/60"
            >
              <FilmBackArrowIcon className="w-3.5 h-3.5" />
              Ticket Preview
            </button>
            <button
              type="button"
              onClick={() => setStep('seats')}
              data-testid="payment-edit-seats-btn"
              className="cinema-btn min-h-[40px] px-3.5 rounded-xl bg-[#F6F4EF] dark:bg-[#181B22] border border-[#E2DFD7] dark:border-white/[0.1] text-xs font-medium text-[#4D515E] dark:text-[#B1B4BC] hover:text-[#1A1C22] dark:hover:text-[#F3EEE5]"
            >
              Edit Seats
            </button>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-[#D9B779]">
            <TicketStubIcon className="w-4 h-4" />
            <span>Box-Office Checkout &amp; Billing Slip</span>
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_370px] gap-6 items-start">
          {/* LEFT COLUMN: Checkout Method Selection & Transparent Authorisation Status */}
          <div className="space-y-5">
            <section className="rounded-2xl bg-white dark:bg-[#1E222B] border border-[#E2DFD7] dark:border-white/[0.09] p-5 sm:p-6 space-y-4 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-[#E2DFD7] dark:border-white/[0.08]">
                <div className="space-y-1">
                  <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#727786] dark:text-[#8E95A5]">
                    SCREENING RESERVATION SUMMARY
                  </div>
                  <h1 className="font-display text-2xl font-bold text-[#1A1C22] dark:text-[#F3EEE5]">
                    {effectiveMovieTitle}
                  </h1>
                  <p className="text-sm font-medium text-[#4D515E] dark:text-[#B1B4BC]">
                    {effectiveCinemaName} · {effectiveScreenName}
                  </p>
                </div>
                {isImaxScreening && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#D9B779] text-[10px] font-mono font-bold text-[#15171C]">
                    <ImaxFrameIcon className="w-3.5 h-3.5" />
                    {effectiveFormat}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div className="rounded-xl p-3 bg-[#F6F4EF] dark:bg-[#151820] border border-[#E2DFD7] dark:border-white/[0.08]">
                  <div className="font-mono text-[10px] uppercase text-[#727786] dark:text-[#8E95A5]">
                    Date
                  </div>
                  <div className="font-mono font-semibold text-[#1A1C22] dark:text-[#F3EEE5] mt-0.5">
                    {context.date}
                  </div>
                </div>
                <div className="rounded-xl p-3 bg-[#F6F4EF] dark:bg-[#151820] border border-[#E2DFD7] dark:border-white/[0.08]">
                  <div className="font-mono text-[10px] uppercase text-[#727786] dark:text-[#8E95A5]">
                    Showtime
                  </div>
                  <div className="font-mono font-semibold text-[#FF6B61] dark:text-[#D9B779] mt-0.5">
                    {context.startTime12}
                  </div>
                </div>
                <div className="col-span-2 sm:col-span-1 rounded-xl p-3 bg-[#F6F4EF] dark:bg-[#151820] border border-[#E2DFD7] dark:border-white/[0.08]">
                  <div className="font-mono text-[10px] uppercase text-[#727786] dark:text-[#8E95A5]">
                    Format
                  </div>
                  <div className="font-semibold text-[#1A1C22] dark:text-[#F3EEE5] mt-0.5">
                    {effectiveLanguage} · {effectiveFormat}
                  </div>
                </div>
              </div>
            </section>

            <section
              aria-label="Preferred checkout method"
              className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-[#1E222B] border border-[#E2DFD7] dark:border-white/[0.09] space-y-3.5 shadow-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-mono uppercase tracking-[0.18em] text-[#4D515E] dark:text-[#B1B4BC] font-semibold">
                  Preferred Checkout Method
                </h2>
                <span className="text-[11px] text-[#737887] dark:text-[#8E95A5]">
                  Pre-selected for partner handoff
                </span>
              </div>
              <div
                className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
                role="radiogroup"
                aria-label="Payment method"
              >
                {paymentMethods.map((method, idx) => {
                  const Icon = method.icon;
                  const active = preferredPayMethod === method.id;
                  return (
                    <button
                      key={method.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setPreferredPayMethod(method.id)}
                      style={{ ['--stagger-delay' as string]: `${idx * 45}ms` }}
                      className={`cinema-btn cinema-stagger-item text-left p-3.5 rounded-xl border transition-all flex items-start justify-between gap-2 ${
                        active
                          ? 'bg-[#FF6B61]/10 dark:bg-[#FF6B61]/14 border-[#FF6B61] shadow-xs'
                          : 'bg-[#F6F4EF] dark:bg-[#151820] border-[#E2DFD7] dark:border-white/[0.08] hover:border-[#D9B779]/60'
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1A1C22] dark:text-[#F3EEE5]">
                          <Icon
                            className={`w-3.5 h-3.5 shrink-0 ${
                              active ? 'text-[#FF6B61]' : 'text-[#D9B779]'
                            }`}
                            aria-hidden="true"
                          />
                          <span className="truncate">{method.label}</span>
                        </div>
                        <p className="text-[10.5px] text-[#5E6272] dark:text-[#8E95A5] leading-snug">
                          {method.subtitle}
                        </p>
                      </div>
                      {active && (
                        <CheckCircle2
                          className="w-4 h-4 text-[#FF6B61] shrink-0 cinema-heart-pop"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </section>

            <section
              data-testid="booking-checkout-notice"
              className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-[#1E222B] border border-[#E5B36B]/45 space-y-4 shadow-sm"
            >
              <div className="flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 text-[#E5B36B] shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-1.5">
                  <h2 className="text-sm font-semibold text-[#1A1C22] dark:text-[#F3EEE5]">
                    Online Reservation &amp; Payment Authorisation Pending
                  </h2>
                  <p className="text-xs text-[#4D515E] dark:text-[#B1B4BC] leading-relaxed">
                    Seat availability and live ticket prices have been verified for this screening.
                    Seat holds and ticket payment require authorised commercial ticketing access —
                    no seats have been held, no payment has been charged, and no booking reference
                    has been issued.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setStep('seats')}
                  className="cinema-btn cinema-cta-sweep min-h-[42px] px-4 rounded-xl text-xs font-bold transition-all hover:brightness-95"
                  style={{
                    backgroundColor: 'var(--cs-session-accent, #FF6B61)',
                    color: 'var(--cs-session-accent-ink, #15171C)',
                  }}
                >
                  Return to Seat Map
                </button>
                <button
                  type="button"
                  onClick={onBackToShowtimes}
                  className="cinema-btn min-h-[42px] px-4 rounded-xl bg-[#F6F4EF] dark:bg-[#151820] border border-[#E2DFD7] dark:border-white/[0.1] text-xs font-semibold text-[#1A1C22] dark:text-[#F3EEE5]"
                >
                  Choose Another Showtime
                </button>
              </div>
            </section>
          </div>

          {/* RIGHT COLUMN: Realistic Physical Printed Thermal Billing Slip */}
          <aside aria-label="Printed thermal billing slip" className="flex flex-col items-center">
            {/* Compact Matte-Steel Counter Slot Cap */}
            <div className="thermal-machine-chassis relative z-20 w-full rounded-t-2xl rounded-b-xl border border-white/[0.12] px-4 pt-3 pb-3.5">
              <div className="flex items-center justify-between font-mono text-[9.5px] uppercase tracking-[0.18em] text-[#B8BECB] mb-2">
                <span>COUNTER BILLING SLIP</span>
                <span className="text-[#E5B36B]">UNPAID PREVIEW</span>
              </div>
              <div className="thermal-dispenser-mouth h-3 rounded-lg border border-white/[0.08] overflow-hidden">
                <div aria-hidden="true" className="thermal-tear-bar" />
              </div>
            </div>

            {/* Warm-Ivory Physical Receipt Stock Paper Emerging Directly From Slot */}
            <div className="relative z-10 w-[92%] -mt-1.5">
              <div className="thermal-paper-slip border-x border-[#DED6C5] font-mono text-[11px] text-[#181A20]">
                <div
                  aria-hidden="true"
                  className="h-3.5 w-full bg-gradient-to-b from-black/26 via-black/6 to-transparent"
                />
                <div className="px-5 pt-1 pb-4 space-y-3.5">
                  {/* Receipt Header */}
                  <div className="text-center pb-2.5 border-b border-dashed border-[#B7AEA0]">
                    <div className="text-xs font-extrabold tracking-[0.24em]">
                      CINESCOPE BOX OFFICE
                    </div>
                    <div className="text-[10px] font-bold uppercase text-[#303440] mt-0.5 truncate">
                      {effectiveCinemaName}
                    </div>
                    <div className="text-[9.5px] text-[#606573]">
                      {effectiveScreenName} · {context.date} · {context.startTime12}
                    </div>
                  </div>

                  {/* Movie & Seat Stamp */}
                  <div className="space-y-1.5 pb-2.5 border-b border-dashed border-[#B7AEA0]">
                    <div className="font-sans text-sm font-extrabold text-[#14161B] leading-snug">
                      {effectiveMovieTitle}
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-[#565A68]">
                      <span>{effectiveLanguage} · {effectiveFormat}</span>
                      <span className="font-bold text-[#181A20]">
                        {selectedSeatNodes.length}{' '}
                        {selectedSeatNodes.length === 1 ? 'SEAT' : 'SEATS'}
                      </span>
                    </div>
                    <div className="pt-1 flex flex-wrap gap-1">
                      {selectedSeatNodes.map((seat) => (
                        <span
                          key={seat.id}
                          className="px-2 py-0.5 rounded bg-[#181A20] text-[#FAF6EC] text-[10px] font-bold"
                        >
                          {seat.label}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Itemized Fare Rows */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[9.5px] uppercase tracking-wider text-[#6A6E7A]">
                      <span>DESCRIPTION</span>
                      <span>INR</span>
                    </div>
                    {selectedCategoryGroups.map((grp) => (
                      <div
                        key={`${grp.areaName}-${grp.unitPrice}`}
                        className="flex items-start justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-bold uppercase truncate">
                            {grp.labels.length}× {grp.areaName}
                          </div>
                          <div className="text-[9.5px] text-[#5C606D]">
                            {formatINR(grp.unitPrice)} ea · {grp.labels.join(', ')}
                          </div>
                        </div>
                        <span className="font-bold tabular-nums shrink-0">
                          {formatINR(grp.subtotal)}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Subtotal + Fees + Method */}
                  <div className="pt-2.5 border-t border-dashed border-[#B7AEA0] space-y-1 text-[10px]">
                    <div className="flex items-center justify-between text-[#525663]">
                      <span>TICKET PRICE</span>
                      <span className="font-bold text-[#181A20] tabular-nums">
                        {formatINR(ticketSubtotal)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[#6A6E7A]">
                      <span>FEES &amp; GST</span>
                      <span>AT PARTNER CHECKOUT</span>
                    </div>
                    <div className="flex items-center justify-between text-[#6A6E7A]">
                      <span>METHOD SELECTED</span>
                      <span className="font-bold uppercase text-[#181A20]">
                        {preferredPayMethod}
                      </span>
                    </div>
                  </div>

                  {/* Double-Ruled Total Due */}
                  <div className="py-2 border-y-2 border-double border-[#262932] flex items-baseline justify-between">
                    <span className="text-[11px] font-extrabold tracking-wider">
                      TICKET SUBTOTAL
                    </span>
                    <span className="text-base font-extrabold tabular-nums">
                      {formatINR(ticketSubtotal)}
                    </span>
                  </div>

                  {/* Unpaid Stamp & Decorative Preview Barcode */}
                  <div className="pt-1 flex flex-col items-center gap-2 text-center">
                    <span className="inline-block border border-[#B4463C]/80 rounded px-2.5 py-0.5 text-[9px] font-extrabold tracking-[0.16em] text-[#A83228]">
                      PENDING AUTHORISATION · NOT CHARGED
                    </span>
                    <div
                      aria-hidden="true"
                      className="flex items-stretch justify-center h-7 gap-[1.5px] opacity-75"
                    >
                      {previewReceiptBars.map((w, i) => (
                        <span key={i} className="bg-[#181A20]" style={{ width: `${w}px` }} />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
              <div aria-hidden="true" className="thermal-serrated-bottom" />
            </div>
          </aside>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Step 1: Primary Seat-Selection Experience (2D Default + 3D Auditorium Switch)
  // ---------------------------------------------------------------------------
  return (
    <div
      className="space-y-4 pb-28 lg:pb-12 cinema-frame-enter"
      data-testid="seat-booking-page"
      data-trail-zone="disabled"
      data-view-mode={viewMode}
      data-auditorium-id={layout.auditoriumId}
      data-showtime-id={context.showtimeId}
      data-requested-seats={effectiveTargetCount ?? ''}
    >
      {/* Compact Screening Header + Quantity Adjuster + 2D / 3D Switch */}
      <div className="rounded-2xl bg-white dark:bg-[#242831] border border-[#E6E3DC] dark:border-[#333946] p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 shadow-xs">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackToShowtimes}
            aria-label="Back to showtimes"
            data-testid="back-to-showtimes-btn"
            className="min-h-[38px] min-w-[38px] rounded-xl bg-[#F6F4EF] dark:bg-[#1C1F25] border border-[#E6E3DC] dark:border-[#333946] flex items-center justify-center text-[#1A1C22] dark:text-[#F3EEE5] shrink-0 hover:border-[#FF6B61]/60 transition-colors"
          >
            <FilmBackArrowIcon className="w-4 h-4" />
          </button>

          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-base sm:text-lg font-semibold text-[#1A1C22] dark:text-[#F3EEE5] truncate">
                {effectiveMovieTitle}
              </h1>
              {isImaxScreening && (
                <span
                  data-testid="imax-screening-badge"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#D9B779] text-[10px] font-mono font-bold text-[#15171C] shrink-0"
                >
                  <ImaxFrameIcon className="w-3 h-3" />
                  {effectiveFormat}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#4D515E] dark:text-[#B1B4BC]">
              <span className="truncate max-w-[240px] sm:max-w-none">{effectiveCinemaName}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono font-semibold text-[#1A1C22] dark:text-[#F3EEE5]">
                {context.date} · {context.startTime12}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {effectiveLanguage} · {effectiveFormat}
              </span>
              {effectiveScreenName && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[11px] text-[#737887] dark:text-[#858B96]">
                    {effectiveScreenName}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Inline Seat Quantity Adjuster + 2D Seat Map / 3D Auditorium Switch */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0 self-start lg:self-center">
          {/* In-Place Seat Quantity Control (never loses screening) */}
          {!loading && !error && layout.inventory.renderedAvailableSeats > 0 && (
            <div
              data-testid="seat-quantity-control"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#F6F4EF] dark:bg-[#1C1F25] border border-[#E6E3DC] dark:border-[#333946] text-xs"
            >
              <TicketStubIcon className="w-3.5 h-3.5 text-[#D9B779]" />
              <span className="text-[#4D515E] dark:text-[#B1B4BC] font-medium">Seats</span>
              <button
                type="button"
                data-testid="inline-qty-minus"
                onClick={() => adjustTargetSeatCount(-1)}
                disabled={(effectiveTargetCount ?? 2) <= 1}
                aria-label="Decrease requested seats"
                className="w-6 h-6 rounded-md bg-white dark:bg-[#2A2F38] border border-[#E6E3DC] dark:border-[#333946] flex items-center justify-center text-[#1A1C22] dark:text-[#F3EEE5] disabled:opacity-35"
              >
                <Minus className="w-3 h-3" aria-hidden="true" />
              </button>
              <span
                data-testid="inline-qty-value"
                className="min-w-[18px] text-center font-mono font-semibold text-[#1A1C22] dark:text-[#F3EEE5] tabular-nums"
              >
                {effectiveTargetCount ?? layout.maxSelectableTickets}
              </span>
              <button
                type="button"
                data-testid="inline-qty-plus"
                onClick={() => adjustTargetSeatCount(1)}
                disabled={(effectiveTargetCount ?? 0) >= maxOrderSeats}
                aria-label="Increase requested seats"
                className="w-6 h-6 rounded-md bg-white dark:bg-[#2A2F38] border border-[#E6E3DC] dark:border-[#333946] flex items-center justify-center text-[#1A1C22] dark:text-[#F3EEE5] disabled:opacity-35"
              >
                <Plus className="w-3 h-3" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* 2D Seat Map (Default) | 3D Auditorium Switch */}
          <div
            role="tablist"
            aria-label="Seat selection view mode"
            className="inline-flex items-center p-1 rounded-xl bg-[#F6F4EF] dark:bg-[#1C1F25] border border-[#E6E3DC] dark:border-[#333946]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === '2d'}
              data-testid="seat-mode-2d"
              onClick={() => handleSetViewMode('2d')}
              className={`min-h-[36px] px-3.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                viewMode === '2d'
                  ? 'shadow-xs'
                  : 'text-[#4D515E] dark:text-[#B1B4BC] hover:text-[#1A1C22] dark:hover:text-[#F3EEE5]'
              }`}
              style={
                viewMode === '2d'
                  ? {
                      backgroundColor: 'var(--cs-session-accent, #FF6B61)',
                      color: 'var(--cs-session-accent-ink, #15171C)',
                    }
                  : undefined
              }
            >
              <CinemaSeatIcon className="w-3.5 h-3.5" />
              2D Seat Map
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === '3d'}
              data-testid="seat-mode-3d"
              disabled={loading || layout.seats3D.length === 0}
              onClick={() => handleSetViewMode('3d')}
              className={`min-h-[36px] px-3.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed ${
                viewMode === '3d'
                  ? 'shadow-xs'
                  : 'text-[#4D515E] dark:text-[#B1B4BC] hover:text-[#1A1C22] dark:hover:text-[#F3EEE5]'
              }`}
              style={
                viewMode === '3d'
                  ? {
                      backgroundColor: 'var(--cs-session-accent, #FF6B61)',
                      color: 'var(--cs-session-accent-ink, #15171C)',
                    }
                  : undefined
              }
            >
              <ThreeDGlassesIcon className="w-4 h-4" />
              3D Auditorium
            </button>
          </div>
        </div>
      </div>

      {/* Loading / Error / Seat Interface */}
      {loading ? (
        <div
          data-testid="seat-map-loading"
          className="rounded-2xl bg-white dark:bg-[#242831] border border-[#E6E3DC] dark:border-[#333946] py-20 px-6 text-center"
        >
          <ClapperLoader label="Checking available seats…" />
        </div>
      ) : error ? (
        <div
          data-testid="seat-map-error"
          className="rounded-2xl bg-white dark:bg-[#242831] border border-[#E6E3DC] dark:border-[#333946] py-14 px-6 text-center space-y-4"
        >
          <BrokenFilmIcon className="w-8 h-8 text-[#E87878] mx-auto" />
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[#1A1C22] dark:text-[#F3EEE5]">{error}</p>
            <p className="text-xs text-[#4D515E] dark:text-[#B1B4BC]">
              Please retry or choose another showtime.
            </p>
          </div>
          <div className="flex items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={loadSeats}
              data-testid="seat-map-retry-btn"
              className="cinema-btn min-h-[40px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
              style={{
                backgroundColor: 'var(--cs-session-accent, #FF6B61)',
                color: 'var(--cs-session-accent-ink, #15171C)',
              }}
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              Retry
            </button>
            <button
              type="button"
              onClick={onBackToShowtimes}
              className="min-h-[40px] px-4 rounded-xl bg-[#F6F4EF] dark:bg-[#1C1F25] border border-[#E6E3DC] dark:border-[#333946] text-xs font-semibold text-[#1A1C22] dark:text-[#F3EEE5]"
            >
              Back to Showtimes
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-1 xl:grid-cols-[1fr_296px] gap-5 items-start">
          {/* Primary Seat Viewport (2D Default OR 3D Auditorium with Perspective Transition) */}
          <div key={`viewport-${viewMode}`} className="min-w-0 cinema-perspective-enter">
            {viewMode === '2d' ? (
              <SeatMap2D
                layout={layout}
                screenLabel={effectiveScreenName}
                formatLabel={effectiveFormat}
                selectedSeatIds={selectedSeatIds}
                recommendedSeatIds={seatSenseRecommendedIds}
                onToggleSeat={handleToggleSeat2D}
                selectionNotice={selectionNotice}
              />
            ) : (
              <div className="space-y-3" data-testid="seat-map-3d">
                {/* Seated Preview Seat Switcher & Optical Telemetry (Screen View / 360° View) */}
                {isSeatedCamera && activePreviewSeat3D && (
                  <div
                    data-testid="seated-view-telemetry"
                    className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#1E222B] border border-[#E2DFD7] dark:border-white/[0.1] flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#1A1C22] dark:text-[#F3EEE5]">
                      <span className="font-mono font-semibold text-[#FF6B61] dark:text-[#D9B779]">
                        Seated at {activePreviewSeat3D.id}
                      </span>
                      {activeSeatViewMetrics && (
                        <>
                          <span className="text-[#4D515E] dark:text-[#B1B4BC] tabular-nums">
                            {activeSeatViewMetrics.distanceMeters.toFixed(1)}m from screen
                          </span>
                          <span className="text-[#4D515E] dark:text-[#B1B4BC] tabular-nums">
                            {activeSeatViewMetrics.fieldOfViewCoverageDeg.toFixed(0)}° FOV
                          </span>
                          <span className="text-[#4D515E] dark:text-[#B1B4BC]">
                            {activeSeatViewMetrics.qualityLabel}
                          </span>
                        </>
                      )}
                    </div>

                    {selectedSeatNodes.length > 1 && (
                      <div className="flex items-center gap-1">
                        {selectedSeatNodes.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => setPreviewSeatId(s.id)}
                            className={`px-2 py-0.5 rounded font-mono text-[11px] border ${
                              activePreviewSeatId === s.id
                                ? 'bg-[#D9B779] border-[#D9B779] text-[#15171C] font-semibold'
                                : 'bg-[#F6F4EF] dark:bg-[#151820] border-[#E2DFD7] dark:border-white/[0.1] text-[#1A1C22] dark:text-[#F3EEE5]'
                            }`}
                          >
                            {s.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Collapsible Hall Architecture & Ambience Drawer */}
                {showAmbiencePanel && (
                  <div
                    data-testid="auditorium-ambience-panel"
                    className="p-4 rounded-2xl bg-white dark:bg-[#1E222B] border border-[#E2DFD7] dark:border-white/[0.1] space-y-4 text-xs shadow-sm"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#FF6B61] dark:text-[#D9B779] font-semibold">
                          Auditorium Architecture ({AUDITORIUM_DESIGN_TEMPLATES.length} Designs)
                        </div>
                        <span className="text-[11px] text-[#4D515E] dark:text-[#B1B4BC]">
                          {activeDesignTemplate.tagline}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {AUDITORIUM_DESIGN_TEMPLATES.map((tpl) => {
                          const active = tpl.id === activeDesignTemplate.id;
                          return (
                            <button
                              key={tpl.id}
                              type="button"
                              data-testid={`design-template-${tpl.id}`}
                              onClick={() => setDesignTemplateId(tpl.id)}
                              className={`min-h-[42px] px-3 py-2 rounded-xl border text-left transition-all flex items-center gap-2.5 ${
                                active
                                  ? 'bg-[#262B36] border-[#D9B779] text-[#F3EEE5] ring-1 ring-[#D9B779]/40'
                                  : 'bg-[#F6F4EF] dark:bg-[#151820] border-[#E2DFD7] dark:border-white/[0.08] text-[#4D515E] dark:text-[#B1B4BC] hover:border-[#D9B779]/55 hover:text-[#1A1C22] dark:hover:text-[#F3EEE5]'
                              }`}
                            >
                              <span
                                className="w-5 h-5 rounded-md shrink-0 border border-white/15"
                                style={{ background: tpl.previewSwatchCss }}
                                aria-hidden="true"
                              />
                              <span className="font-medium text-[11px] leading-tight truncate">
                                {tpl.shortName}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-1.5 pt-2 border-t border-[#E2DFD7] dark:border-white/[0.08]">
                      <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#4D515E] dark:text-[#B1B4BC]">
                        Hall Lighting
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {(Object.keys(LIGHTING_PRESETS) as LightingPresetId[]).map((presetKey) => {
                          const lp = LIGHTING_PRESETS[presetKey];
                          const active = lightingPreset === presetKey;
                          return (
                            <button
                              key={presetKey}
                              type="button"
                              onClick={() => setLightingPreset(presetKey)}
                              className={`min-h-[30px] px-2.5 rounded-lg border text-[11px] font-medium transition-colors ${
                                active
                                  ? 'bg-[#FF6B61] border-[#FF6B61] text-[#15171C] font-semibold'
                                  : 'bg-[#F6F4EF] dark:bg-[#151820] border-[#E2DFD7] dark:border-white/[0.08] text-[#4D515E] dark:text-[#B1B4BC]'
                              }`}
                            >
                              {lp.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-1.5 pt-2 border-t border-[#E2DFD7] dark:border-white/[0.08]">
                      <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#4D515E] dark:text-[#B1B4BC]">
                        Screen Display
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => setActiveVisualAssetId(null)}
                          className={`min-h-[30px] px-2.5 rounded-lg border text-[11px] font-medium transition-colors ${
                            activeVisualAssetId === null
                              ? 'bg-[#D9B779] border-[#D9B779] text-[#15171C] font-semibold'
                              : 'bg-[#F6F4EF] dark:bg-[#151820] border-[#E2DFD7] dark:border-white/[0.08] text-[#4D515E] dark:text-[#B1B4BC]'
                          }`}
                        >
                          Movie Poster &amp; Screening Info
                        </button>
                        {visualAssets.map((asset) => {
                          const active = activeVisualAssetId === asset.id;
                          return (
                            <button
                              key={asset.id}
                              type="button"
                              onClick={() => setActiveVisualAssetId(asset.id)}
                              className={`min-h-[30px] px-2.5 rounded-lg border text-[11px] font-medium transition-colors ${
                                active
                                  ? 'bg-[#D9B779] border-[#D9B779] text-[#15171C] font-semibold'
                                  : 'bg-[#F6F4EF] dark:bg-[#151820] border-[#E2DFD7] dark:border-white/[0.08] text-[#4D515E] dark:text-[#B1B4BC]'
                              }`}
                            >
                              {asset.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* 3D Canvas Synchronized with Live Seat Inventory + Integrated Bottom Control Dock */}
                <div className="relative h-[470px] sm:h-[570px] rounded-2xl overflow-hidden bg-[#0A0C12] border border-[#E2DFD7] dark:border-white/[0.1] shadow-lg">
                  <Auditorium3DErrorBoundary
                    resetKey={`${layout.auditoriumId}-${context.showtimeId}`}
                    onSwitchTo2D={() => handleSetViewMode('2d')}
                  >
                    <Auditorium3DCanvas
                      spec={layout.auditoriumSpec3D}
                      movieTitle={effectiveMovieTitle}
                      movieTagline={`${effectiveCinemaName} · ${effectiveScreenName}`}
                      moviePosterUrl={context.moviePosterUrl ?? null}
                      screeningMeta={{
                        cinemaName: effectiveCinemaName,
                        screenName: effectiveScreenName,
                        format: effectiveFormat,
                        language: context.language,
                        showtime: context.startTime12,
                        date: context.date,
                      }}
                      designTemplate={activeDesignTemplate}
                      calibrationMode={false}
                      activeVisualAsset={activeVisualAsset}
                      lightingPreset={lightingPreset}
                      isImaxPresentation={isImaxScreening}
                      seats={layout.seats3D}
                      selectedSeatIds={selectedSeatIds}
                      recommendedSeatIds={[]}
                      categorySections={layout.categorySections3D}
                      highlightedCategory={null}
                      showCategoryLabels={false}
                      cameraPreset={cameraPreset}
                      previewSeatId={activePreviewSeatId}
                      cameraResetNonce={cameraResetNonce}
                      onSeatToggle={handleToggleSeat3D}
                      onSeatHover={setHoveredSeat3D}
                      onCameraReset={() => setCameraPreset('overview')}
                      onSwitchTo2D={() => handleSetViewMode('2d')}
                    />
                  </Auditorium3DErrorBoundary>

                  {/* Top-Left Live Seat Hover Readout */}
                  {hoveredSeat3D && (
                    <div className="pointer-events-none absolute top-3 left-3 px-3 py-1.5 rounded-lg bg-[#101218]/92 border border-white/[0.14] text-xs text-[#F3EEE5] font-mono shadow-md">
                      Seat <strong className="text-[#D9B779]">{hoveredSeat3D.id}</strong> ·{' '}
                      {formatINR(hoveredSeat3D.price)} ·{' '}
                      {selectedSeatIds.includes(hoveredSeat3D.id)
                        ? 'Selected'
                        : hoveredSeat3D.status.toLowerCase()}
                    </div>
                  )}

                  {/* Top-Right Compact 3D Seat Legend (Shown in bowl overview modes; hidden during Seat POV to avoid HUD overlap) */}
                  {!isSeatedCamera && (
                    <div
                      aria-label="3D seat colour key"
                      className="pointer-events-none hidden sm:flex items-center gap-3 absolute top-3 right-3 px-3 py-1.5 rounded-lg bg-[#101218]/90 border border-white/[0.12] text-[10.5px] font-mono text-[#D5D1C8]"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-sm bg-[#228B68]" />
                        <span>Available</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-sm bg-[#286B94]" />
                        <span>Recliner</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-sm bg-[#F2BE54]" />
                        <span>Selected</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-sm bg-[#343844]" />
                        <span>Taken</span>
                      </span>
                    </div>
                  )}

                  {isSeatedCamera && (
                    <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-lg bg-[#101218]/90 border border-white/[0.12] text-[11px] text-[#C8CCD6] whitespace-nowrap">
                      {cameraPreset === 'immersive_360'
                        ? 'Drag anywhere to look 360° around the hall'
                        : 'Drag gently to glance across the screen'}
                    </div>
                  )}

                  {/* Integrated Bottom Camera & Architecture Control Dock (No backdrop-blur over WebGL) */}
                  <div className="absolute inset-x-3 bottom-3 flex justify-center pointer-events-none">
                    <div
                      role="group"
                      aria-label="3D auditorium camera modes"
                      className="pointer-events-auto max-w-full overflow-x-auto scrollbar-none flex items-center gap-1.5 px-2 py-1.5 rounded-xl bg-[#10131A]/94 border border-white/[0.14] shadow-[0_12px_28px_rgba(0,0,0,0.65)]"
                    >
                      <button
                        type="button"
                        data-testid="cam-mode-auditorium"
                        onClick={() => setCameraPreset('overview')}
                        className={`min-h-[32px] px-2.5 rounded-lg text-[11.5px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                          cameraPreset === 'overview' ||
                          cameraPreset === 'rear' ||
                          cameraPreset === 'side'
                            ? 'bg-[#FF6B61] text-[#15171C]'
                            : 'text-[#C8CCD6] hover:text-white hover:bg-white/[0.07]'
                        }`}
                      >
                        <ThreeDGlassesIcon className="w-3.5 h-3.5" />
                        <span>Auditorium</span>
                      </button>

                      {!isSeatedCamera && (
                        <>
                          <button
                            type="button"
                            onClick={() => setCameraPreset('rear')}
                            className={`min-h-[32px] px-2 rounded-lg text-[11px] font-medium whitespace-nowrap transition-colors ${
                              cameraPreset === 'rear'
                                ? 'bg-white/[0.14] text-[#D9B779]'
                                : 'text-[#9DA3B2] hover:text-white'
                            }`}
                          >
                            Rear
                          </button>
                          <button
                            type="button"
                            onClick={() => setCameraPreset('side')}
                            className={`min-h-[32px] px-2 rounded-lg text-[11px] font-medium whitespace-nowrap transition-colors ${
                              cameraPreset === 'side'
                                ? 'bg-white/[0.14] text-[#D9B779]'
                                : 'text-[#9DA3B2] hover:text-white'
                            }`}
                          >
                            Slope
                          </button>
                        </>
                      )}

                      <span className="w-px h-4 bg-white/[0.12] mx-0.5 shrink-0" aria-hidden="true" />

                      <button
                        type="button"
                        data-testid="cam-mode-screen-view"
                        disabled={!activePreviewSeatId}
                        onClick={() => setCameraPreset('first_person')}
                        className={`min-h-[32px] px-2.5 rounded-lg text-[11.5px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors disabled:opacity-35 ${
                          cameraPreset === 'first_person'
                            ? 'bg-[#FF6B61] text-[#15171C]'
                            : 'text-[#C8CCD6] hover:text-white hover:bg-white/[0.07]'
                        }`}
                      >
                        <ApertureIcon className="w-3.5 h-3.5" />
                        <span>Seat POV</span>
                      </button>

                      <button
                        type="button"
                        data-testid="cam-mode-360"
                        disabled={!activePreviewSeatId}
                        onClick={() => setCameraPreset('immersive_360')}
                        className={`min-h-[32px] px-2.5 rounded-lg text-[11.5px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors disabled:opacity-35 ${
                          cameraPreset === 'immersive_360'
                            ? 'bg-[#FF6B61] text-[#15171C]'
                            : 'text-[#C8CCD6] hover:text-white hover:bg-white/[0.07]'
                        }`}
                      >
                        <Orbit360Icon className="w-3.5 h-3.5" />
                        <span>360°</span>
                      </button>

                      <span className="w-px h-4 bg-white/[0.12] mx-0.5 shrink-0" aria-hidden="true" />

                      {isImaxScreening && (
                        <span
                          data-testid="imax-3d-presentation-pill"
                          className="hidden md:inline-flex items-center gap-1 px-2 min-h-[28px] rounded-md bg-[#D9B779]/15 border border-[#D9B779]/35 text-[10px] font-mono text-[#D9B779] whitespace-nowrap"
                        >
                          <ImaxFrameIcon className="w-3 h-3" />
                          IMAX
                        </span>
                      )}

                      <button
                        type="button"
                        data-testid="auditorium-style-toggle-btn"
                        onClick={() => setShowAmbiencePanel((v) => !v)}
                        aria-expanded={showAmbiencePanel}
                        className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                          showAmbiencePanel
                            ? 'bg-[#D9B779] text-[#15171C] font-semibold'
                            : 'text-[#C8CCD6] hover:text-white hover:bg-white/[0.07]'
                        }`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/25"
                          style={{ background: activeDesignTemplate.previewSwatchCss }}
                          aria-hidden="true"
                        />
                        <span>{activeDesignTemplate.shortName}</span>
                      </button>

                      <button
                        type="button"
                        data-testid="reset-3d-camera-btn"
                        onClick={() => {
                          if (!isSeatedCamera) {
                            setCameraPreset('overview');
                          }
                          setCameraResetNonce((n) => n + 1);
                        }}
                        aria-label={isSeatedCamera ? 'Recenter view' : 'Reset camera'}
                        className="min-h-[32px] px-2 rounded-lg text-[11px] font-medium text-[#C8CCD6] hover:text-white hover:bg-white/[0.07] inline-flex items-center gap-1 whitespace-nowrap"
                      >
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span className="hidden sm:inline">
                          {isSeatedCamera ? 'Recenter' : 'Reset'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>

                <p className="text-[11px] text-[#4D515E] dark:text-[#B1B4BC] flex items-center gap-1.5 px-1">
                  <Info className="w-3.5 h-3.5 text-[#D9B779] shrink-0" aria-hidden="true" />
                  <span>
                    {layout.auditoriumSpec3D.reconstructionSource}. Click any emerald or recliner
                    chair in 3D to select — synced live with the 2D Seat Map.
                  </span>
                </p>
              </div>
            )}
          </div>

          {/* Desktop Compact Ticket-Stub Selection Summary Panel */}
          <aside
            className="hidden lg:block sticky top-20 rounded-2xl bg-white dark:bg-[#242831] border border-[#E6E3DC] dark:border-[#333946] p-5 space-y-4 shadow-xs"
            aria-label="Selected seats summary"
            data-testid="desktop-seat-summary"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2">
                <TicketStubIcon className="w-4 h-4 text-[#FF6B61]" />
                <h2 className="text-sm font-bold text-[#1A1C22] dark:text-[#F3EEE5]">
                  Your Selection
                </h2>
              </div>
              {selectedSeatNodes.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSeatIds([]);
                    setSelectionNotice(null);
                  }}
                  className="text-xs text-[#4D515E] dark:text-[#B1B4BC] hover:text-[#1A1C22] dark:hover:text-[#F3EEE5]"
                >
                  Clear
                </button>
              )}
            </div>

            {/* Target Seat Progress Indicator with Visual Chair Slots */}
            {effectiveTargetCount !== null && (
              <div
                data-testid="seat-selection-progress"
                className="px-3 py-2.5 rounded-xl bg-[#F6F4EF] dark:bg-[#1C1F25] border border-[#E6E3DC] dark:border-[#333946] space-y-2 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[#4D515E] dark:text-[#B1B4BC] font-medium">
                    Select {effectiveTargetCount} {effectiveTargetCount === 1 ? 'seat' : 'seats'}
                  </span>
                  <span
                    className={`font-mono font-bold tabular-nums ${
                      selectedSeatNodes.length === effectiveTargetCount
                        ? 'text-[#65B995]'
                        : 'text-[#D9B779]'
                    }`}
                  >
                    {selectedSeatNodes.length} / {effectiveTargetCount}
                  </span>
                </div>
                <div className="flex items-center gap-1" aria-hidden="true">
                  {Array.from({ length: Math.min(effectiveTargetCount, 10) }).map((_, idx) => {
                    const filled = idx < selectedSeatNodes.length;
                    return (
                      <span
                        key={idx}
                        className={`h-1.5 flex-1 rounded-full transition-colors duration-200 ${
                          filled
                            ? 'bg-[#65B995]'
                            : 'bg-[#E2DFD7] dark:bg-[#333946]'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>
            )}

            {selectedSeatNodes.length === 0 ? (
              <p className="text-xs text-[#4D515E] dark:text-[#B1B4BC] leading-relaxed">
                {layout.inventory.renderedAvailableSeats === 0
                  ? 'No seats are currently available for this show.'
                  : effectiveTargetCount !== null
                    ? `Pick ${effectiveTargetCount} available ${effectiveTargetCount === 1 ? 'seat' : 'seats'} from the map to continue.`
                    : `Select up to ${layout.maxSelectableTickets} available seats from the map to continue.`}
              </p>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {selectedSeatNodes.map((seat) => (
                    <button
                      key={seat.id}
                      type="button"
                      onClick={() => toggleSeatById(seat.id)}
                      title={`Remove seat ${seat.label}`}
                      className="cinema-btn inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono font-bold border border-[#FF6B61]/35 dark:border-[#D9B779]/45 bg-[#FFF1F0] dark:bg-[#D9B779]/15 text-[#B83A32] dark:text-[#F3EEE5] hover:border-[#FF6B61] transition-colors"
                    >
                      <CinemaSeatIcon className="w-3.5 h-3.5 text-[#FF6B61] dark:text-[#D9B779] shrink-0" />
                      <span>{seat.label}</span>
                      <span className="opacity-65" aria-hidden="true">×</span>
                    </button>
                  ))}
                </div>

                <div className="space-y-1.5 pt-2.5 cinema-ticket-perforation text-xs">
                  {selectedCategoryGroups.map((grp) => (
                    <div
                      key={`${grp.areaName}-${grp.unitPrice}`}
                      className="flex items-center justify-between text-[#4D515E] dark:text-[#B1B4BC]"
                    >
                      <span>
                        {grp.areaName} × {grp.labels.length}
                      </span>
                      <span className="font-mono font-semibold text-[#1A1C22] dark:text-[#F3EEE5] tabular-nums">
                        {formatINR(grp.subtotal)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="pt-2.5 border-t border-[#E6E3DC] dark:border-[#333946] flex items-center justify-between">
                  <span className="text-xs font-medium text-[#4D515E] dark:text-[#B1B4BC]">
                    Tickets Total
                  </span>
                  <span
                    data-testid="seat-subtotal-value"
                    className="font-mono text-base font-bold text-[#1A1C22] dark:text-[#F3EEE5] tabular-nums"
                  >
                    {Number.isInteger(ticketSubtotal) ? (
                      <AnimatedCounter value={ticketSubtotal} prefix="₹" />
                    ) : (
                      formatINR(ticketSubtotal)
                    )}
                  </span>
                </div>
              </div>
            )}

            <button
              type="button"
              disabled={!canContinue}
              onClick={handleContinueFromSeats}
              data-testid="continue-booking-btn"
              className={`cinema-btn ${canContinue ? 'cinema-cta-sweep' : ''} w-full min-h-[46px] rounded-xl disabled:bg-[#E6E3DC] dark:disabled:bg-[#2A2F38] disabled:text-[#737887] dark:disabled:text-[#6E7585] text-sm font-bold transition-all hover:brightness-95 inline-flex items-center justify-center gap-2 shadow-xs`}
              style={
                canContinue
                  ? {
                      backgroundColor: 'var(--cs-session-accent, #FF6B61)',
                      color: 'var(--cs-session-accent-ink, #15171C)',
                    }
                  : undefined
              }
            >
              {canContinue && <TicketCheckIcon className="w-4 h-4" />}
              <span>
                {canContinue
                  ? `Continue · ${formatINR(ticketSubtotal)}`
                  : remainingToSelect > 0
                    ? `Select ${remainingToSelect} more ${remainingToSelect === 1 ? 'seat' : 'seats'}`
                    : 'Select Seats to Continue'}
              </span>
            </button>
          </aside>
        </div>

          {/* SeatSense & Experience Score + Crowd Intelligence + Side-by-Side Comparison */}
          <SeatSensePanel
            layout={layout}
            selectedSeatIds={selectedSeatIds}
            onSelectRecommendedSeat={(seatId) => toggleSeatById(seatId)}
            onPreviewSeatIn3D={handlePreviewSeatFromSense}
          />
        </div>
      )}

      {/* Mobile Compact Sticky Bottom Summary (solid surface, <= 15% viewport height, never uses backdrop-blur over WebGL) */}
      {!loading && !error && (
        <div
          data-testid="mobile-seat-summary"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white dark:bg-[#242831] border-t border-[#E6E3DC] dark:border-[#333946] px-4 py-3 shadow-xl"
        >
          <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
            <div className="min-w-0">
              {selectedSeatNodes.length === 0 ? (
                <div className="text-xs text-[#4D515E] dark:text-[#B1B4BC]">
                  {layout.inventory.renderedAvailableSeats === 0
                    ? 'No seats available for this show'
                    : effectiveTargetCount !== null
                      ? `Select ${effectiveTargetCount} ${effectiveTargetCount === 1 ? 'seat' : 'seats'} (0/${effectiveTargetCount})`
                      : 'Tap available seats to select'}
                </div>
              ) : (
                <>
                  <div className="text-xs font-mono font-bold text-[#FF6B61] truncate">
                    {effectiveTargetCount !== null
                      ? `${selectedSeatNodes.length}/${effectiveTargetCount}: `
                      : `${selectedSeatNodes.length} ${selectedSeatNodes.length === 1 ? 'Seat' : 'Seats'}: `}
                    {selectedSeatNodes.map((s) => s.label).join(', ')}
                  </div>
                  <div className="text-xs font-mono font-semibold text-[#1A1C22] dark:text-[#F3EEE5] tabular-nums">
                    {formatINR(ticketSubtotal)}
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              disabled={!canContinue}
              onClick={handleContinueFromSeats}
              data-testid="mobile-continue-booking-btn"
              className={`cinema-btn ${canContinue ? 'cinema-cta-sweep' : ''} min-h-[42px] px-4 rounded-xl disabled:bg-[#E6E3DC] dark:disabled:bg-[#2A2F38] disabled:text-[#737887] dark:disabled:text-[#6E7585] text-xs font-bold transition-all whitespace-nowrap shrink-0`}
              style={
                canContinue
                  ? {
                      backgroundColor: 'var(--cs-session-accent, #FF6B61)',
                      color: 'var(--cs-session-accent-ink, #15171C)',
                    }
                  : undefined
              }
            >
              {canContinue
                ? 'Continue'
                : remainingToSelect > 0
                  ? `${remainingToSelect} more`
                  : 'Select Seats'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
