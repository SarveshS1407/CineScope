import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Compass,
  Crosshair,
  Eye,
  Grid,
  Heart,
  Info,
  Palette,
  RotateCcw,
  Shuffle,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Sun,
  Tag,
  X,
} from 'lucide-react';
import type {
  AuditoriumSpec,
  Cinema,
  Movie,
  Seat3D,
  SeatAdvisorPreference,
  SeatAdvisorResponse,
  SeatCategory,
  Show,
} from '../domain/types';
import { calculateBookingPrice, formatINR } from '../domain/bookingMath';
import { deriveSeatCategorySections } from '../domain/cinemaSpecs';
import { computeSeatViewMetrics } from '../engine/auditoriumGeometry';
import { CONFIDENCE_METADATA } from '../engine/reconstructionEngine';
import {
  LIGHTING_PRESETS,
  LIGHTING_PRESET_LIST,
  SCREEN_VISUAL_ASSETS,
  cycleVisualAsset,
  getCompatibleVisualAssets,
  selectContextAwareVariant,
  type LightingPresetId,
} from '../engine/visualVariationEngine';
import {
  fetchShowSeats,
  holdSeatsOnServer,
  releaseSeatsOnServer,
  requestSeatAdvisor,
} from '../services/providers';
import { Auditorium3DCanvas, type CameraPreset } from './auditorium/Auditorium3DCanvas';
import { AuditoriumInfoPanel } from './auditorium/AuditoriumInfoPanel';

const VISUAL_STORAGE_KEYS = {
  recent: 'cinescope_visual_recent_v1',
  favourites: 'cinescope_visual_favs_v1',
  lighting: 'cinescope_lighting_preset_v1',
};

interface AuditoriumExperienceViewProps {
  movie: Movie;
  cinema: Cinema;
  show: Show;
  auditorium: AuditoriumSpec;
  sessionId: string;
  onBack: () => void;
  onProceedToSummary: (selectedSeats: Seat3D[], heldUntil: number | null) => void;
}

const ADVISOR_PREFERENCES: Array<{
  id: SeatAdvisorPreference;
  label: string;
  hint: string;
}> = [
  { id: 'best_overall', label: 'Best Overall', hint: 'SMPTE sweet spot' },
  { id: 'centre', label: 'Centre Seats', hint: 'Minimal off-axis angle' },
  { id: 'farther_from_screen', label: 'Farther Back', hint: 'Relaxed rear rows' },
  { id: 'best_angle', label: 'Best Viewing Angle', hint: 'Neutral neck elevation' },
  { id: 'group_seating', label: 'Group Seating', hint: 'Contiguous without aisle' },
  { id: 'premium', label: 'Premium Recliners', hint: 'Top luxury rows' },
];

export const AuditoriumExperienceView: React.FC<AuditoriumExperienceViewProps> = ({
  movie,
  cinema,
  show,
  auditorium,
  sessionId,
  onBack,
  onProceedToSummary,
}) => {
  const [seats, setSeats] = useState<Seat3D[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [selectedSeatIds, setSelectedSeatIds] = useState<string[]>([]);
  const [heldUntil, setHeldUntil] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);

  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('overview');
  const [previewSeatId, setPreviewSeatId] = useState<string | null>(null);
  const [cameraResetNonce, setCameraResetNonce] = useState(0);
  const [calibrationMode, setCalibrationMode] = useState(false);
  const [gyroEnabled, setGyroEnabled] = useState(false);
  const [hoveredSeat, setHoveredSeat] = useState<Seat3D | null>(null);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [showCategoryLabels, setShowCategoryLabels] = useState(true);
  const [highlightedCategory, setHighlightedCategory] = useState<SeatCategory | null>(null);
  const [infoPanelOpen, setInfoPanelOpen] = useState(false);

  const compatibleVisualAssets = useMemo(
    () => getCompatibleVisualAssets(auditorium),
    [auditorium],
  );

  // Cinema Visual Variation Engine & Lighting Studio state
  const [ambienceOpen, setAmbienceOpen] = useState(false);
  const [lightingPreset, setLightingPreset] = useState<LightingPresetId>(() => {
    try {
      const saved = localStorage.getItem(VISUAL_STORAGE_KEYS.lighting) as LightingPresetId | null;
      if (saved && Object.prototype.hasOwnProperty.call(LIGHTING_PRESETS, saved)) return saved;
    } catch {
      // ignore
    }
    return 'PRE_SHOW';
  });
  const [favouriteVisualIds, setFavouriteVisualIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(VISUAL_STORAGE_KEYS.favourites);
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore
    }
    return [];
  });
  const [activeVisualId, setActiveVisualId] = useState<string>(() => {
    let lastAssetId: string | null = null;
    try {
      const raw = localStorage.getItem(VISUAL_STORAGE_KEYS.recent);
      if (raw) {
        const parsed = JSON.parse(raw) as string[];
        lastAssetId = parsed[0] ?? null;
      }
    } catch {
      // ignore
    }
    const chosen = selectContextAwareVariant({
      spec: auditorium,
      lastAssetId,
    });
    try {
      localStorage.setItem(VISUAL_STORAGE_KEYS.recent, JSON.stringify([chosen.id]));
    } catch {
      // ignore
    }
    return chosen.id;
  });

  const activeVisualAsset = useMemo(
    () =>
      compatibleVisualAssets.find((v) => v.id === activeVisualId) ??
      compatibleVisualAssets[0] ??
      SCREEN_VISUAL_ASSETS[0],
    [compatibleVisualAssets, activeVisualId],
  );

  // Seat Advisor state
  const [advisorOpen, setAdvisorOpen] = useState(false);
  const [advisorPref, setAdvisorPref] = useState<SeatAdvisorPreference>('best_overall');
  const [advisorGroupSize, setAdvisorGroupSize] = useState(2);
  const [advisorNote, setAdvisorNote] = useState('');
  const [advisorLoading, setAdvisorLoading] = useState(false);
  const [advisorError, setAdvisorError] = useState<string | null>(null);
  const [advisorResult, setAdvisorResult] = useState<SeatAdvisorResponse | null>(null);

  // Accessible quick-jump seat drawer (synced 1:1 with 3D auditorium)
  const [seatGridOpen, setSeatGridOpen] = useState(false);

  const confidenceInfo = CONFIDENCE_METADATA[auditorium.reconstructionConfidence];
  const categorySections = useMemo(
    () => deriveSeatCategorySections(seats, auditorium),
    [seats, auditorium],
  );

  const handleCategoryLabelClick = (category: SeatCategory) => {
    setHighlightedCategory((prev) => (prev === category ? null : category));
  };

  const handleSelectLightingPreset = (preset: LightingPresetId) => {
    setLightingPreset(preset);
    try {
      localStorage.setItem(VISUAL_STORAGE_KEYS.lighting, preset);
    } catch {
      // ignore
    }
  };

  const handleToggleVisualFavourite = (assetId: string) => {
    setFavouriteVisualIds((prev) => {
      const next = prev.includes(assetId)
        ? prev.filter((id) => id !== assetId)
        : [...prev, assetId];
      try {
        localStorage.setItem(VISUAL_STORAGE_KEYS.favourites, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const loadSeats = async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await fetchShowSeats(show.id, sessionId);
      setSeats(payload.seats);
      const alreadyHeldByMe = payload.seats
        .filter((s) => s.status === 'SELECTED' && s.heldBySession === sessionId)
        .map((s) => s.id);
      if (alreadyHeldByMe.length > 0) {
        setSelectedSeatIds(alreadyHeldByMe);
        const exp = payload.seats.find((s) => s.id === alreadyHeldByMe[0])?.heldUntil ?? null;
        setHeldUntil(exp);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load auditorium.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSeats();
  }, [show.id]);

  // Countdown timer for temporary seat holds
  useEffect(() => {
    if (!heldUntil || selectedSeatIds.length === 0) {
      setSecondsLeft(0);
      return;
    }
    const tick = () => {
      const remaining = Math.max(0, Math.floor((heldUntil - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (remaining === 0) {
        setSelectedSeatIds([]);
        setHeldUntil(null);
        setNotice('Temporary seat hold expired. Please select your seats again.');
        loadSeats();
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [heldUntil, selectedSeatIds.length]);

  const selectedSeats = useMemo(
    () =>
      selectedSeatIds
        .map((id) => seats.find((s) => s.id === id))
        .filter((s): s is Seat3D => Boolean(s)),
    [selectedSeatIds, seats],
  );

  const priceBreakdown = useMemo(() => calculateBookingPrice(selectedSeats), [selectedSeats]);

  const activePreviewSeat = useMemo(() => {
    if (previewSeatId) {
      return seats.find((s) => s.id === previewSeatId) ?? null;
    }
    if (selectedSeats.length > 0) {
      return selectedSeats[0];
    }
    return null;
  }, [previewSeatId, seats, selectedSeats]);

  const previewMetrics = useMemo(() => {
    if (!activePreviewSeat) return null;
    return computeSeatViewMetrics(activePreviewSeat, auditorium);
  }, [activePreviewSeat, auditorium]);

  const syncSeatSelection = async (nextIds: string[]) => {
    setNotice(null);
    if (nextIds.length === 0) {
      setSelectedSeatIds([]);
      setHeldUntil(null);
      if (cameraPreset === 'first_person' || cameraPreset === 'immersive_360') {
        setCameraPreset('overview');
        setPreviewSeatId(null);
      }
      try {
        await releaseSeatsOnServer(show.id, sessionId);
        const refreshed = await fetchShowSeats(show.id, sessionId);
        setSeats(refreshed.seats);
      } catch {
        // Ignore release network error
      }
      return;
    }

    try {
      const result = await holdSeatsOnServer(show.id, nextIds, sessionId);
      setSeats(result.seats);
      setSelectedSeatIds(nextIds);
      setHeldUntil(result.heldUntil);
      if (previewSeatId && !nextIds.includes(previewSeatId)) {
        setPreviewSeatId(nextIds[0] ?? null);
      }
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Could not hold selected seat.');
      loadSeats();
    }
  };

  const handleSeatToggle = (seat: Seat3D) => {
    if (seat.status === 'OCCUPIED') {
      setNotice(`Seat ${seat.id} is already occupied.`);
      return;
    }
    if (seat.status === 'HELD' && seat.heldBySession !== sessionId) {
      setNotice(`Seat ${seat.id} is temporarily held by another guest.`);
      return;
    }
    const alreadySelected = selectedSeatIds.includes(seat.id);
    if (alreadySelected) {
      void syncSeatSelection(selectedSeatIds.filter((id) => id !== seat.id));
      return;
    }
    if (selectedSeatIds.length >= 6) {
      setNotice('Maximum 6 seats can be selected in a single booking.');
      return;
    }
    void syncSeatSelection([...selectedSeatIds, seat.id]);
  };

  const resolvePreviewSeatId = (targetSeatId?: string): string | null => {
    if (targetSeatId) return targetSeatId;
    if (selectedSeatIds[0]) return selectedSeatIds[0];
    // For 360° Immersive inspection, allow sitting in an available central reference seat even before picking
    const midIndex = Math.floor(seats.length / 2);
    return seats[midIndex]?.id ?? seats[0]?.id ?? null;
  };

  const handleEnterFirstPerson = (targetSeatId?: string) => {
    const idToPreview = targetSeatId ?? selectedSeatIds[0];
    if (!idToPreview) {
      setNotice('Select at least one seat in the 3D auditorium to preview your screen perspective.');
      return;
    }
    setPreviewSeatId(idToPreview);
    setCameraPreset('first_person');
  };

  const handleEnterImmersive360 = (targetSeatId?: string) => {
    const idToPreview = resolvePreviewSeatId(targetSeatId);
    if (!idToPreview) return;
    setPreviewSeatId(idToPreview);
    setCameraPreset('immersive_360');
  };

  const handleRunAdvisor = async () => {
    setAdvisorLoading(true);
    setAdvisorError(null);
    try {
      const response = await requestSeatAdvisor({
        showId: show.id,
        sessionId,
        preference: advisorPref,
        groupSize: advisorGroupSize,
        customNote: advisorNote.trim() || undefined,
      });
      setAdvisorResult(response);
    } catch (err) {
      setAdvisorError(err instanceof Error ? err.message : 'Seat Advisor failed.');
    } finally {
      setAdvisorLoading(false);
    }
  };

  const handleApplyRecommendedSeats = async (seatIds: string[]) => {
    if (seatIds.length === 0) return;
    await syncSeatSelection(seatIds);
    setAdvisorOpen(false);
    setPreviewSeatId(seatIds[0]);
    setNotice(`Selected recommended seats: ${seatIds.join(', ')}. Tap "Screen View" or "360°" to inspect.`);
  };

  const rowsGrouped = useMemo(() => {
    const map = new Map<string, Seat3D[]>();
    for (const s of seats) {
      const arr = map.get(s.row) ?? [];
      arr.push(s);
      map.set(s.row, arr);
    }
    return Array.from(map.entries());
  }, [seats]);

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const isSeatedView = cameraPreset === 'first_person' || cameraPreset === 'immersive_360';

  return (
    <div className="fixed inset-0 z-50 bg-[#0B0A09] text-[#F1E9DC] flex flex-col">
      {/* Compact Top Overlay Bar (No backdrop-blur over WebGL) */}
      <header className="shrink-0 z-20 bg-[#151413] border-b border-[#826747]/35 px-4 py-2.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to showtimes"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-[#211E1A] hover:bg-[#2C2721] border border-[#826747]/35 text-[#F1E9DC] transition-colors shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-sm sm:text-base font-semibold text-[#F1E9DC] truncate">
              {movie.title}
            </h1>
            <p className="text-xs text-zinc-400 truncate">
              {cinema.name} · {auditorium.name} · {show.startTime} ({show.format})
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <span
            className="hidden lg:inline text-xs font-mono text-[#C6A36A]"
            title={confidenceInfo.disclaimer}
          >
            {confidenceInfo.label}
          </span>
          {secondsLeft > 0 && (
            <span className="inline-flex items-center gap-1.5 text-xs font-mono tabular-nums text-[#E0C99D] bg-[#211E1A] border border-[#C6A36A]/40 px-2.5 py-1.5 rounded-md">
              <Clock className="w-3.5 h-3.5 text-[#C6A36A]" aria-hidden="true" />
              Hold {formatTimer(secondsLeft)}
            </span>
          )}
          <button
            type="button"
            onClick={() => setInfoPanelOpen((prev) => !prev)}
            aria-expanded={infoPanelOpen}
            className={`min-h-[40px] px-2.5 sm:px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
              infoPanelOpen
                ? 'bg-[#641F2B] border-[#C6A36A]/65 text-[#F1E9DC]'
                : 'bg-[#211E1A] hover:bg-[#2C2721] border-[#826747]/35 text-[#F1E9DC]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#C6A36A]" aria-hidden="true" />
            <span>Specs</span>
          </button>
          <button
            type="button"
            onClick={() => setSeatGridOpen(true)}
            className="min-h-[40px] px-2.5 sm:px-3 rounded-lg bg-[#211E1A] hover:bg-[#2C2721] border border-[#826747]/35 text-xs font-medium text-[#F1E9DC] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Grid className="w-4 h-4 text-[#C6A36A]" aria-hidden="true" />
            <span className="hidden sm:inline">Seat List</span>
            <span className="sm:hidden">Seats</span>
          </button>
        </div>
      </header>

      {/* Main 100% Unobstructed 3D Auditorium Viewport */}
      <div className="relative flex-1 min-h-0 overflow-hidden bg-[#0B0A09]">
        {loading ? (
          <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-zinc-400">
            <div className="w-8 h-8 border-2 border-[#C6A36A] border-t-transparent rounded-full animate-spin" />
            <p className="text-sm">Reconstructing 3D auditorium geometry…</p>
          </div>
        ) : error ? (
          <div className="w-full h-full flex flex-col items-center justify-center gap-3 p-6 text-center">
            <p className="text-sm text-red-400">{error}</p>
            <button
              type="button"
              onClick={loadSeats}
              className="px-4 py-2 rounded-lg bg-[#922E3A] text-[#F1E9DC] text-sm font-medium"
            >
              Retry Auditorium Load
            </button>
          </div>
        ) : (
          <Auditorium3DCanvas
            spec={auditorium}
            movieTitle={movie.title}
            movieTagline={movie.tagline}
            movieBackdrop={movie.poster}
            calibrationMode={calibrationMode}
            activeVisualAsset={activeVisualAsset}
            lightingPreset={lightingPreset}
            gyroEnabled={gyroEnabled}
            seats={seats}
            selectedSeatIds={selectedSeatIds}
            recommendedSeatIds={advisorResult?.recommendedSeatIds ?? []}
            categorySections={categorySections}
            highlightedCategory={highlightedCategory}
            showCategoryLabels={showCategoryLabels}
            cameraPreset={cameraPreset}
            previewSeatId={activePreviewSeat?.id ?? null}
            cameraResetNonce={cameraResetNonce}
            onSeatToggle={handleSeatToggle}
            onSeatHover={setHoveredSeat}
            onCategoryLabelClick={handleCategoryLabelClick}
            onCameraReset={() => setCameraPreset('overview')}
          />
        )}

        {/* Top-Left Minimal Context Readout */}
        <div className="pointer-events-none absolute top-3 left-3 right-3 flex items-start justify-between gap-2 z-20">
          <div className="bg-[#151413]/94 border border-[#826747]/40 rounded-lg px-3 py-2 text-xs max-w-md">
            {isSeatedView && previewMetrics ? (
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 font-medium text-[#F1E9DC]">
                  <Eye className="w-3.5 h-3.5 text-[#C6A36A] shrink-0" aria-hidden="true" />
                  <span>
                    {cameraPreset === 'immersive_360' ? '360° Seated' : 'Screen View'} · Seat{' '}
                    {previewMetrics.seatId} · {previewMetrics.qualityLabel} ({previewMetrics.qualityScore}/100)
                  </span>
                  <span
                    className={`text-[10px] font-mono uppercase px-1.5 py-0.5 rounded border ${
                      previewMetrics.isEstimatedView
                        ? 'bg-[#211E1A] text-[#E0C99D] border-[#C6A36A]/40'
                        : 'bg-[#111E17] text-emerald-300 border-emerald-500/35'
                    }`}
                  >
                    {previewMetrics.isEstimatedView ? 'Estimated Geometry' : 'Verified Demo Geometry'}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400">
                  {cameraPreset === 'immersive_360'
                    ? `Full 360° yaw & ±78° pitch inspection from seat ${previewMetrics.seatId}. Drag anywhere to inspect screen, side walls, acoustic panels, ceiling & rear projection booth; double-tap to recenter.`
                    : `Seated eye height 1.12m at (${previewMetrics.eyePosition.x}m, ${previewMetrics.eyePosition.y}m, ${previewMetrics.eyePosition.z}m) facing screen centre. Drag to glance; double-tap to recenter.`}
                </p>
              </div>
            ) : hoveredSeat ? (
              <div className="flex flex-wrap items-center gap-2 text-[#F1E9DC] tabular-nums">
                <span className="font-mono font-semibold text-white">
                  Row {hoveredSeat.row} · Seat {hoveredSeat.number} ({hoveredSeat.id})
                </span>
                <span className="text-zinc-500">·</span>
                <span>{hoveredSeat.category}</span>
                <span className="text-zinc-500">·</span>
                <span className="font-mono text-[#E0C99D]">{formatINR(hoveredSeat.price)}</span>
                <span className="text-zinc-500">·</span>
                <span className="text-zinc-400">{hoveredSeat.status}</span>
              </div>
            ) : highlightedCategory ? (
              <div className="pointer-events-auto flex items-center gap-2 text-[#F1E9DC]">
                <Tag className="w-3.5 h-3.5 text-[#C6A36A] shrink-0" aria-hidden="true" />
                <span>
                  Highlighting <strong className="text-white">{highlightedCategory}</strong> seats
                </span>
                <button
                  type="button"
                  onClick={() => setHighlightedCategory(null)}
                  className="text-[11px] text-[#E0C99D] underline ml-1"
                >
                  Clear
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-[#F1E9DC]/90">
                <Compass className="w-3.5 h-3.5 text-[#C6A36A] shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">
                  Drag to orbit · Scroll to zoom · Visual: {activeVisualAsset.name} ({lightingPreset.replace('_', ' ')})
                </span>
                <span className="sm:hidden">
                  Drag to orbit · Tap labels or seats
                </span>
              </div>
            )}
          </div>

          {notice && (
            <div className="pointer-events-auto bg-[#261418] border border-[#C6A36A]/45 text-[#F1E9DC] rounded-lg px-3 py-2 text-xs flex items-center gap-2 max-w-sm">
              <span>{notice}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                aria-label="Dismiss notice"
                className="text-zinc-400 hover:text-white min-h-[28px] min-w-[28px] flex items-center justify-center"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Compact Ambience & Visual Variation Studio Popover (Zero Geometry Mutation) */}
        {ambienceOpen && (
          <div
            data-testid="ambience-studio-popover"
            className="absolute bottom-[168px] sm:bottom-[156px] right-3 sm:right-6 z-30 w-[min(370px,94vw)] max-h-[60vh] overflow-y-auto rounded-2xl bg-[#151413] border border-[#C6A36A]/45 p-4 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-[#C6A36A]">
                  Cinema Visual Variation Engine
                </div>
                <h3 className="font-display text-base font-semibold text-[#F1E9DC]">
                  Screen Art & Hall Lighting Studio
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAmbienceOpen(false)}
                aria-label="Close Ambience Studio"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 5 Smooth Lighting Presets */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-medium text-[#E0C99D] flex items-center gap-1.5">
                <Sun className="w-3.5 h-3.5 text-[#C6A36A]" aria-hidden="true" />
                Hall Lighting Preset
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {LIGHTING_PRESET_LIST.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`lighting-preset-${preset.id}`}
                    onClick={() => handleSelectLightingPreset(preset.id)}
                    className={`text-left px-2.5 py-2 rounded-lg border text-xs transition-colors ${
                      lightingPreset === preset.id
                        ? 'bg-[#641F2B] border-[#C6A36A] text-[#F1E9DC]'
                        : 'bg-[#211E1A] border-[#826747]/30 text-zinc-300 hover:border-[#C6A36A]/50'
                    }`}
                  >
                    <div className="font-medium leading-tight">{preset.label}</div>
                    <div className="text-[10px] text-zinc-400 line-clamp-1 mt-0.5">
                      {preset.description}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Active Screen Visual Controls */}
            <div className="space-y-2 pt-2 border-t border-[#826747]/25">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-[#E0C99D]">
                    Screen Visual ({compatibleVisualAssets.findIndex((v) => v.id === activeVisualAsset.id) + 1}/{compatibleVisualAssets.length})
                  </div>
                  <div className="text-xs font-semibold text-[#F1E9DC] truncate">
                    {activeVisualAsset.name}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    aria-label="Previous screen visual"
                    onClick={() =>
                      setActiveVisualId(
                        cycleVisualAsset(compatibleVisualAssets, activeVisualAsset.id, 'prev').id,
                      )
                    }
                    className="p-1.5 rounded-lg bg-[#211E1A] border border-[#826747]/35 text-[#F1E9DC] hover:border-[#C6A36A]"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Shuffle screen visual"
                    data-testid="visual-shuffle-btn"
                    onClick={() =>
                      setActiveVisualId(
                        cycleVisualAsset(compatibleVisualAssets, activeVisualAsset.id, 'shuffle').id,
                      )
                    }
                    className="px-2 py-1.5 rounded-lg bg-[#922E3A] hover:bg-[#A83745] text-[#F1E9DC] text-[11px] font-medium inline-flex items-center gap-1"
                  >
                    <Shuffle className="w-3 h-3" aria-hidden="true" />
                    Shuffle
                  </button>
                  <button
                    type="button"
                    aria-label="Next screen visual"
                    onClick={() =>
                      setActiveVisualId(
                        cycleVisualAsset(compatibleVisualAssets, activeVisualAsset.id, 'next').id,
                      )
                    }
                    className="p-1.5 rounded-lg bg-[#211E1A] border border-[#826747]/35 text-[#F1E9DC] hover:border-[#C6A36A]"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5 max-h-36 overflow-y-auto pr-1">
                {compatibleVisualAssets.map((asset) => {
                  const isCurrent = asset.id === activeVisualAsset.id;
                  const isFav = favouriteVisualIds.includes(asset.id);
                  return (
                    <div
                      key={asset.id}
                      className={`flex items-center justify-between gap-1 rounded-lg border px-2 py-1.5 text-[11px] transition-colors ${
                        isCurrent
                          ? 'bg-[#2B1A1E] border-[#C6A36A] text-[#F1E9DC]'
                          : 'bg-[#1B1917] border-[#826747]/25 text-zinc-300'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveVisualId(asset.id)}
                        className="text-left truncate flex-1 font-medium"
                      >
                        {asset.name}
                      </button>
                      <button
                        type="button"
                        aria-label={`Favourite ${asset.name}`}
                        onClick={() => handleToggleVisualFavourite(asset.id)}
                        className="p-0.5 text-zinc-400 hover:text-[#C6A36A]"
                      >
                        <Heart className={`w-3 h-3 ${isFav ? 'fill-[#C6A36A] text-[#C6A36A]' : ''}`} />
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-[10px] text-zinc-400">
                  Visuals never alter physical screen size or seat geometry.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setActiveVisualId(SCREEN_VISUAL_ASSETS[0].id);
                    handleSelectLightingPreset('PRE_SHOW');
                  }}
                  className="text-[11px] font-medium text-[#C6A36A] hover:underline shrink-0"
                >
                  Reset Default
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Unified Collapsible Bottom Control Dock (Zero Side-Panel Viewport Occlusion) */}
        <div className="absolute bottom-2.5 sm:bottom-3 left-1/2 -translate-x-1/2 w-[min(980px,96vw)] z-20 flex flex-col items-center">
          <div className="mb-1.5 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDockCollapsed((c) => !c)}
              aria-expanded={!dockCollapsed}
              className="min-h-[34px] px-3.5 py-1 rounded-t-lg rounded-b-md bg-[#151413] border border-[#826747]/40 text-xs font-medium text-[#E0C99D] hover:text-white inline-flex items-center gap-1.5"
            >
              {dockCollapsed ? (
                <>
                  <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                  Show Controls
                </>
              ) : (
                <>
                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                  Hide Controls
                </>
              )}
            </button>
            {dockCollapsed && selectedSeats.length > 0 && (
              <button
                type="button"
                onClick={() => onProceedToSummary(selectedSeats, heldUntil)}
                className="min-h-[34px] px-3.5 py-1 rounded-md bg-[#922E3A] hover:bg-[#A83745] text-xs font-semibold text-[#F1E9DC]"
              >
                Continue ({selectedSeats.length})
              </button>
            )}
          </div>

          {!dockCollapsed && (
            <div className="w-full bg-[#151413]/96 border border-[#826747]/40 rounded-2xl p-2.5 sm:p-4 shadow-2xl space-y-2.5 sm:space-y-3">
              {/* Row 1: 3 Viewing Modes (Auditorium / Screen View / 360° Immersive) + Sub-Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center bg-[#211E1A] p-1 rounded-lg border border-[#826747]/35">
                  <button
                    type="button"
                    onClick={() => setCameraPreset('overview')}
                    className={`min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                      !isSeatedView
                        ? 'bg-[#922E3A] text-[#F1E9DC]'
                        : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    Auditorium
                  </button>
                  <button
                    type="button"
                    onClick={() => handleEnterFirstPerson()}
                    className={`min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap inline-flex items-center gap-1.5 transition-colors ${
                      cameraPreset === 'first_person'
                        ? 'bg-[#922E3A] text-[#F1E9DC]'
                        : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                    Screen View
                  </button>
                  <button
                    type="button"
                    data-testid="immersive-360-btn"
                    onClick={() => handleEnterImmersive360()}
                    className={`min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap inline-flex items-center gap-1.5 transition-colors ${
                      cameraPreset === 'immersive_360'
                        ? 'bg-[#C6A36A] text-[#0B0A09] font-semibold'
                        : 'text-[#E0C99D] hover:text-white'
                    }`}
                  >
                    <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                    360° View
                  </button>
                </div>

                {isSeatedView ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {selectedSeats.length > 0 && (
                      <>
                        <span className="text-[11px] text-zinc-400 mr-0.5">Seat:</span>
                        {selectedSeats.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() =>
                              cameraPreset === 'immersive_360'
                                ? handleEnterImmersive360(s.id)
                                : handleEnterFirstPerson(s.id)
                            }
                            className={`min-h-[36px] px-2.5 py-1 rounded-md text-xs font-mono font-medium transition-colors ${
                              activePreviewSeat?.id === s.id
                                ? 'bg-[#C6A36A] text-[#0B0A09] font-semibold'
                                : 'bg-[#211E1A] text-zinc-300 hover:bg-[#2C2721]'
                            }`}
                          >
                            {s.id}
                          </button>
                        ))}
                      </>
                    )}
                    {cameraPreset === 'immersive_360' && (
                      <button
                        type="button"
                        aria-pressed={gyroEnabled}
                        onClick={() => setGyroEnabled((g) => !g)}
                        title="Toggle device orientation gyroscope (mobile/tablet)"
                        className={`min-h-[36px] px-2.5 rounded-md border text-xs inline-flex items-center gap-1 transition-colors ${
                          gyroEnabled
                            ? 'bg-[#641F2B] border-[#C6A36A] text-[#F1E9DC]'
                            : 'bg-[#211E1A] border-[#826747]/35 text-zinc-300'
                        }`}
                      >
                        <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Gyro</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setCameraResetNonce((n) => n + 1)}
                      aria-label="Recenter seated view"
                      title="Recenter gaze on screen centre"
                      className="min-h-[36px] min-w-[36px] px-2 rounded-md bg-[#211E1A] hover:bg-[#2C2721] text-zinc-300 inline-flex items-center justify-center gap-1 text-xs"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Recenter</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1 overflow-x-auto max-w-full">
                    {(['overview', 'rear', 'side'] as const).map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setCameraPreset(preset)}
                        className={`min-h-[38px] px-2.5 py-1.5 rounded-md text-xs font-medium capitalize whitespace-nowrap transition-colors ${
                          cameraPreset === preset
                            ? 'bg-[#2C2721] text-[#F1E9DC] border border-[#C6A36A]/45'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        {preset === 'side' ? 'Slope View' : preset}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        setCameraPreset('overview');
                        setCameraResetNonce((n) => n + 1);
                      }}
                      aria-label="Reset 3D camera"
                      title="Reset camera to overview (R)"
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-md bg-[#211E1A] hover:bg-[#2C2721] text-zinc-300 shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="ambience-studio-btn"
                    aria-expanded={ambienceOpen}
                    onClick={() => setAmbienceOpen((prev) => !prev)}
                    title="Change screen art visual variant & auditorium lighting preset"
                    className={`min-h-[38px] px-2.5 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                      ambienceOpen
                        ? 'bg-[#641F2B] border-[#C6A36A] text-[#F1E9DC]'
                        : 'bg-[#211E1A] hover:bg-[#2C2721] border-[#826747]/35 text-[#E0C99D]'
                    }`}
                  >
                    <Palette className="w-3.5 h-3.5 text-[#C6A36A]" aria-hidden="true" />
                    <span>Ambience</span>
                  </button>

                  <button
                    type="button"
                    aria-pressed={showCategoryLabels}
                    onClick={() => setShowCategoryLabels((prev) => !prev)}
                    title="Toggle floating 3D seat category labels"
                    className={`min-h-[38px] px-2.5 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                      showCategoryLabels
                        ? 'bg-[#2C2721] border-[#C6A36A]/45 text-[#F1E9DC]'
                        : 'bg-[#211E1A] hover:bg-[#2C2721] border-[#826747]/25 text-zinc-400'
                    }`}
                  >
                    <Tag className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Labels</span>
                  </button>

                  <button
                    type="button"
                    aria-pressed={calibrationMode}
                    onClick={() => setCalibrationMode((prev) => !prev)}
                    title="Toggle technical SMPTE optical calibration grid on cinema screen"
                    className={`min-h-[38px] px-2.5 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                      calibrationMode
                        ? 'bg-[#641F2B] border-[#C6A36A]/70 text-[#F1E9DC]'
                        : 'bg-[#211E1A] hover:bg-[#2C2721] border-[#826747]/25 text-zinc-300'
                    }`}
                  >
                    <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="hidden lg:inline">Calibration</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAdvisorOpen(true)}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#211E1A] hover:bg-[#2C2721] border border-[#C6A36A]/45 text-xs font-medium text-[#E0C99D] inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#C6A36A]" aria-hidden="true" />
                    <span className="hidden sm:inline">AI Seat Advisor</span>
                    <span className="sm:hidden">Advisor</span>
                  </button>
                </div>
              </div>

              {/* Seated Optical Telemetry Strip */}
              {isSeatedView && previewMetrics && (
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 pt-2 border-t border-[#826747]/25 text-xs">
                  <div>
                    <div className="text-[11px] text-zinc-400">Seat</div>
                    <div className="font-mono font-semibold text-[#F1E9DC] tabular-nums">
                      {previewMetrics.seatId} · {previewMetrics.category}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-zinc-400">Screen Distance</div>
                    <div className="font-mono font-semibold text-[#F1E9DC] tabular-nums">
                      {previewMetrics.distanceMeters.toFixed(1)} m
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-zinc-400">Horizontal</div>
                    <div className="font-mono font-semibold text-[#F1E9DC] tabular-nums">
                      {previewMetrics.horizontalAngleDeg.toFixed(1)}°
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-zinc-400">Vertical</div>
                    <div className="font-mono font-semibold text-[#F1E9DC] tabular-nums">
                      {previewMetrics.verticalAngleDeg > 0 ? '+' : ''}
                      {previewMetrics.verticalAngleDeg.toFixed(1)}°
                    </div>
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <div className="text-[11px] text-zinc-400">FOV / Quality</div>
                    <div className="font-mono font-semibold text-[#E0C99D] tabular-nums">
                      {previewMetrics.fieldOfViewCoverageDeg.toFixed(0)}° · {previewMetrics.qualityScore}/100
                    </div>
                  </div>
                </div>
              )}

              {/* Row 2: Legend + Selection Summary + Primary Proceed CTA */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 pt-2 border-t border-[#826747]/25">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-400">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#6D1B28]" /> Available
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#FF3848]" /> Selected
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#252730] border border-white/15" /> Occupied
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#C6A36A]" /> Recliner
                  </span>
                  <span className="hidden sm:inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#3F6488]" /> Accessible
                  </span>
                  <span className="hidden sm:inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#D68029]" /> Held
                  </span>
                </div>

                <div className="flex items-center gap-3 ml-auto">
                  <div className="text-right">
                    <div className="text-xs text-zinc-400">
                      {selectedSeats.length > 0
                        ? `Seats: ${selectedSeats.map((s) => s.id).join(', ')}`
                        : 'No seats selected'}
                    </div>
                    <div className="font-mono text-sm font-semibold text-[#F1E9DC] tabular-nums">
                      {selectedSeats.length > 0
                        ? `${formatINR(priceBreakdown.ticketSubtotal)} + fees`
                        : 'Tap 3D seats'}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={selectedSeats.length === 0}
                    onClick={() => onProceedToSummary(selectedSeats, heldUntil)}
                    className="min-h-[44px] px-4 sm:px-5 rounded-xl bg-[#922E3A] hover:bg-[#A83745] disabled:bg-zinc-800 disabled:text-zinc-500 border border-[#C6A36A]/40 text-[#F1E9DC] text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                  >
                    {selectedSeats.length > 0
                      ? `Continue (${selectedSeats.length})`
                      : 'Select Seats'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Reusable Compact Auditorium Information Panel (Desktop Side Drawer / Mobile Bottom Sheet) */}
        <AuditoriumInfoPanel
          auditorium={auditorium}
          cinema={cinema}
          categorySections={categorySections}
          open={infoPanelOpen}
          onClose={() => setInfoPanelOpen(false)}
          onHighlightCategory={(cat) => {
            handleCategoryLabelClick(cat);
          }}
        />
      </div>

      {/* AI Seat Advisor Modal Sheet */}
      {advisorOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="AI Seat Advisor"
        >
          <div className="w-full sm:max-w-lg bg-[#12131A] border border-white/12 rounded-t-3xl sm:rounded-2xl max-h-[88vh] overflow-y-auto p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-semibold text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#D4A24E]" aria-hidden="true" />
                  CineScope Seat Advisor
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Deterministic 3D sightline math + Gemini reasoning grounded in live inventory.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAdvisorOpen(false)}
                aria-label="Close Seat Advisor"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-white/10 text-zinc-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {ADVISOR_PREFERENCES.map((pref) => (
                <button
                  key={pref.id}
                  type="button"
                  onClick={() => setAdvisorPref(pref.id)}
                  className={`text-left p-3 rounded-xl border transition-colors ${
                    advisorPref === pref.id
                      ? 'bg-[#241418] border-[#C82834] text-white'
                      : 'bg-[#181922] border-white/8 text-zinc-300 hover:border-white/20'
                  }`}
                >
                  <div className="text-xs font-semibold">{pref.label}</div>
                  <div className="text-[11px] text-zinc-400 mt-0.5">{pref.hint}</div>
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between bg-[#181922] border border-white/8 rounded-xl px-3.5 py-2.5">
              <span className="text-xs font-medium text-zinc-300">Number of Seats</span>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setAdvisorGroupSize(n)}
                    className={`w-8 h-8 rounded-lg text-xs font-mono font-semibold transition-colors ${
                      advisorGroupSize === n
                        ? 'bg-[#C82834] text-white'
                        : 'bg-[#222430] text-zinc-300 hover:text-white'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="advisor-note" className="block text-xs text-zinc-400 mb-1.5">
                Optional seating preference note
              </label>
              <input
                id="advisor-note"
                type="text"
                value={advisorNote}
                onChange={(e) => setAdvisorNote(e.target.value)}
                placeholder="e.g., Prefer minimal neck strain and easy aisle exit"
                className="w-full rounded-xl bg-[#181922] border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#C82834]"
              />
            </div>

            <button
              type="button"
              onClick={handleRunAdvisor}
              disabled={advisorLoading}
              className="w-full min-h-[44px] rounded-xl bg-[#C82834] hover:bg-[#DC3542] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
            >
              {advisorLoading ? 'Calculating Optimal 3D Sightlines…' : 'Find Best Available Seats'}
            </button>

            {advisorError && (
              <div className="p-3 rounded-xl bg-red-950/50 border border-red-500/30 text-xs text-red-200">
                {advisorError}
              </div>
            )}

            {advisorResult && (
              <div className="space-y-3 pt-2 border-t border-white/10">
                <div className="p-3.5 rounded-xl bg-[#181A23] border border-[#D4A24E]/35 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#E8C073]">
                      Recommended: {advisorResult.recommendedSeatIds.join(', ') || 'None'}
                    </span>
                    <span className="font-mono text-[11px] text-zinc-400">
                      {advisorResult.mode === 'gemini' ? 'Gemini Grounded' : 'Demonstration Mode'}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-200 leading-relaxed">
                    {advisorResult.explanation}
                  </p>
                  <p className="text-[11px] text-zinc-500 flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    {advisorResult.groundingNote}
                  </p>
                </div>

                {advisorResult.alternateGroups.map((group, idx) => (
                  <div
                    key={group.seatIds.join('-')}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#161720] border border-white/8"
                  >
                    <div>
                      <div className="text-xs font-mono font-semibold text-white">
                        #{idx + 1} · {group.seatIds.join(', ')} · {group.category}
                      </div>
                      <div className="text-[11px] text-zinc-400 tabular-nums mt-0.5">
                        Score {group.averageScore}/100 · {group.distanceMeters}m · {group.horizontalAngleDeg}° H · {formatINR(group.totalPrice)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleApplyRecommendedSeats(group.seatIds)}
                      className="px-3 py-2 rounded-lg bg-[#C82834] hover:bg-[#DC3542] text-xs font-semibold text-white whitespace-nowrap shrink-0"
                    >
                      Select in 3D
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Accessible Quick Seat Picker Drawer (1:1 synced with 3D Auditorium) */}
      {seatGridOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Accessible Seat Selector"
        >
          <div className="w-full sm:max-w-2xl bg-[#12131A] border border-white/12 rounded-t-3xl sm:rounded-2xl max-h-[85vh] overflow-y-auto p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">
                  Accessible Seat Selector
                </h2>
                <p className="text-xs text-zinc-400">
                  Synced directly with the 3D auditorium. Select any seat to inspect its 3D view.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSeatGridOpen(false)}
                aria-label="Close seat list"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-white/10 text-zinc-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="text-center py-1.5 text-[11px] font-mono tracking-widest text-zinc-400 border-b border-white/15">
              SCREEN THIS WAY ({auditorium.screenWidth}m × {auditorium.screenHeight}m)
            </div>

            <div className="space-y-2 overflow-x-auto pb-2">
              {rowsGrouped.map(([rowLetter, rowSeats]) => (
                <div key={rowLetter} className="flex items-center gap-2 min-w-max">
                  <span className="w-6 text-xs font-mono text-zinc-400">{rowLetter}</span>
                  <div className="flex items-center gap-1.5">
                    {rowSeats.map((seat) => {
                      const isSelected = selectedSeatIds.includes(seat.id);
                      const disabled =
                        seat.status === 'OCCUPIED' ||
                        (seat.status === 'HELD' && seat.heldBySession !== sessionId);
                      const style = disabled
                        ? 'bg-[#22242C] text-zinc-600 cursor-not-allowed'
                        : isSelected
                          ? 'bg-[#C82834] text-white border-[#EF4444]'
                          : seat.category === 'RECLINER'
                            ? 'bg-[#2C2416] text-[#E8C073] border-[#D4A24E]/40 hover:bg-[#3A2F1C]'
                            : seat.status === 'RESTRICTED'
                              ? 'bg-[#1D2631] text-slate-300 border-slate-500/40'
                              : 'bg-[#1C1E26] text-zinc-200 border-white/10 hover:border-white/30';

                      return (
                        <React.Fragment key={seat.id}>
                          <button
                            type="button"
                            disabled={disabled}
                            onClick={() => handleSeatToggle(seat)}
                            aria-label={`Seat ${seat.id}, ${seat.category}, ${formatINR(seat.price)}, ${isSelected ? 'Selected' : seat.status}`}
                            className={`w-9 h-9 rounded-md border text-[11px] font-mono font-medium transition-colors ${style}`}
                          >
                            {seat.id}
                          </button>
                          {auditorium.aisleAfterColumns.includes(seat.number) && (
                            <span className="w-4 inline-block" aria-hidden="true" />
                          )}
                        </React.Fragment>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-white/10">
              <span className="text-xs text-zinc-400">
                Selected: {selectedSeatIds.join(', ') || 'None'}
              </span>
              <div className="flex items-center gap-2">
                {selectedSeatIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSeatGridOpen(false);
                      handleEnterFirstPerson(selectedSeatIds[0]);
                    }}
                    className="px-4 py-2 rounded-lg bg-[#1F222E] hover:bg-[#2B2F3F] text-xs font-semibold text-white"
                  >
                    Preview in 3D
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSeatGridOpen(false)}
                  className="px-4 py-2 rounded-lg bg-[#C82834] text-xs font-semibold text-white"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
