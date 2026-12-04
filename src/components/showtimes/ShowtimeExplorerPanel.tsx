import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Filter,
  Flame,
  HelpCircle,
  LayoutGrid,
  List,
  Loader2,
  RefreshCw,
  SlidersHorizontal,
  X,
  XCircle,
} from 'lucide-react';
import {
  AVAILABILITY_SYSTEM,
  classifyTimeOfDaySlot,
  DEFAULT_SHOWTIME_FILTERS,
  format24hTo12h,
  matchesPriceRangeFilter,
  type ShowAvailabilityStatus,
  TIME_OF_DAY_META,
  type UnifiedShowtimeFilterState,
} from '../../domain/showtimeAvailability';
import { formatINR } from '../../domain/bookingMath';
import type { DataState, TimeOfDaySlot } from '../../domain/types';
import {
  CinemaClockIcon,
  CinemaScreenIcon,
  ImaxFrameIcon,
  LocationPinIcon,
  SpeakerWaveIcon,
  SubtitlesIcon,
  TheatreBuildingIcon,
} from '../icons/CineScopeIcons';
import { emitCinemaParticleBurst } from '../interaction/CinemaCursor';

export interface UnifiedShowtimeItem {
  id: string;
  cinemaId: string;
  cinemaName: string;
  cinemaLocality: string | null;
  distanceKm: number | null;
  distanceVerified: boolean;
  amenities: string[];
  /** Physical screen label (kept strictly internal for auditorium & seat-map resolution; never used as primary filter/header) */
  physicalScreenLabel: string;
  screenNumberKey: string;
  auditoriumName: string;
  projectionFormat: string;
  audioFormat: string | null;
  language: string;
  date: string;
  startTime24: string;
  startTime12?: string;
  minPrice: number | null;
  maxPrice?: number | null;
  availabilityStatus: ShowAvailabilityStatus;
  availableSeatsCount: number | null;
  availabilityNote: string;
  dataState: DataState;
  sourceLabel: string;
  retrievedAt?: string;
  discrepancyNote?: string | null;
  confidenceLabel?: string | null;
}

interface ShowtimeExplorerPanelProps {
  items: UnifiedShowtimeItem[];
  selectedShowId: string | null;
  onSelectShow: (item: UnifiedShowtimeItem) => void;
  onOpenCinema?: (cinemaId: string) => void;
  primaryActionLabel?: string;
  onConfirmSelectedShow?: (item: UnifiedShowtimeItem) => void;
  secondaryActionLabel?: string | null;
  onSecondaryAction?: (item: UnifiedShowtimeItem) => void;
  actionState?: 'idle' | 'loading' | 'success' | 'sold_out' | 'unavailable' | 'error';
  actionMessage?: string | null;
  onRetryAction?: (item: UnifiedShowtimeItem) => void;
  emptyMessage?: string;
  dataFreshnessBanner?: string | null;
}

function AvailabilityIcon({
  status,
  className = 'w-3 h-3',
}: {
  status: ShowAvailabilityStatus;
  className?: string;
}) {
  switch (status) {
    case 'AVAILABLE':
      return <CheckCircle2 className={className} aria-hidden="true" />;
    case 'LIMITED':
      return <AlertCircle className={className} aria-hidden="true" />;
    case 'FAST_FILLING':
      return <Flame className={className} aria-hidden="true" />;
    case 'SOLD_OUT':
      return <XCircle className={className} aria-hidden="true" />;
    case 'UNAVAILABLE':
    default:
      return <HelpCircle className={className} aria-hidden="true" />;
  }
}

function normalizeDisplayFormat(raw: string): string {
  const clean = raw.trim();
  if (!clean) return 'Standard Screening';
  if (/^standard$/i.test(clean)) return 'Standard Screening';
  return clean;
}

function formatPriorityRank(fmt: string): number {
  const u = fmt.toUpperCase();
  if (u.includes('IMAX 3D')) return 1;
  if (u.includes('IMAX 2D')) return 2;
  if (u.includes('IMAX')) return 3;
  if (u.includes('DOLBY CINEMA') || u.includes('4DX') || u.includes('SCREENX')) return 4;
  if (u === '3D' || u.includes('3D')) return 5;
  if (u === '2D' || u.includes('2D')) return 6;
  return 7;
}

function dayPartGridClass(activeSlotCount: number): string {
  if (activeSlotCount <= 1) return 'grid-cols-1';
  if (activeSlotCount === 2) return 'grid-cols-1 sm:grid-cols-2';
  if (activeSlotCount === 3) return 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';
  return 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4';
}

export const ShowtimeExplorerPanel: React.FC<ShowtimeExplorerPanelProps> = ({
  items,
  selectedShowId,
  onSelectShow,
  onOpenCinema,
  primaryActionLabel = 'Choose Seats',
  onConfirmSelectedShow,
  secondaryActionLabel = null,
  onSecondaryAction,
  actionState = 'idle',
  actionMessage = null,
  onRetryAction,
  emptyMessage = 'No showtimes match the active filters.',
  dataFreshnessBanner,
}) => {
  const [viewMode, setViewMode] = useState<'compact' | 'expanded'>('compact');
  const [filters, setFilters] = useState<UnifiedShowtimeFilterState>(DEFAULT_SHOWTIME_FILTERS);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [collapsedCinemaIds, setCollapsedCinemaIds] = useState<Record<string, boolean>>({});

  // Build user-facing facet options (intentionally excludes physical screen number)
  const facetOptions = useMemo(() => {
    const languages = Array.from(new Set(items.map((i) => i.language).filter(Boolean))).sort();
    const formats = Array.from(
      new Set(items.map((i) => normalizeDisplayFormat(i.projectionFormat))),
    ).sort((a, b) => formatPriorityRank(a) - formatPriorityRank(b) || a.localeCompare(b));
    const audios = Array.from(
      new Set(items.map((i) => i.audioFormat).filter((a): a is string => Boolean(a))),
    ).sort();
    const cinemasMap = new Map<string, string>();
    for (const i of items) {
      if (!cinemasMap.has(i.cinemaId)) cinemasMap.set(i.cinemaId, i.cinemaName);
    }
    return {
      languages,
      formats,
      audios,
      cinemas: Array.from(cinemasMap.entries()).map(([id, name]) => ({ id, name })),
    };
  }, [items]);

  const activeFilterChips = useMemo(() => {
    const chips: Array<{ key: keyof UnifiedShowtimeFilterState; label: string }> = [];
    if (filters.timeSlot !== 'ALL') {
      const m = TIME_OF_DAY_META.find((t) => t.slot === filters.timeSlot);
      chips.push({ key: 'timeSlot', label: m?.label ?? filters.timeSlot });
    }
    if (filters.language !== 'ALL') chips.push({ key: 'language', label: filters.language });
    if (filters.format !== 'ALL') chips.push({ key: 'format', label: filters.format });
    if (filters.audio !== 'ALL') chips.push({ key: 'audio', label: filters.audio });
    if (filters.cinemaId !== 'ALL') {
      const cName = facetOptions.cinemas.find((c) => c.id === filters.cinemaId)?.name ?? 'Cinema';
      chips.push({ key: 'cinemaId', label: cName });
    }
    if (filters.priceRange !== 'ALL') {
      const labels: Record<string, string> = {
        UNDER_200: 'Under ₹200',
        '200_400': '₹200 – ₹400',
        '400_700': '₹400 – ₹700',
        ABOVE_700: 'Above ₹700',
      };
      chips.push({ key: 'priceRange', label: labels[filters.priceRange] ?? filters.priceRange });
    }
    return chips;
  }, [filters, facetOptions.cinemas]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (filters.timeSlot !== 'ALL' && classifyTimeOfDaySlot(item.startTime24) !== filters.timeSlot) {
        return false;
      }
      if (filters.language !== 'ALL' && item.language !== filters.language) return false;
      if (
        filters.format !== 'ALL' &&
        normalizeDisplayFormat(item.projectionFormat) !== filters.format
      ) {
        return false;
      }
      if (filters.audio !== 'ALL' && item.audioFormat !== filters.audio) return false;
      if (filters.cinemaId !== 'ALL' && item.cinemaId !== filters.cinemaId) return false;
      if (!matchesPriceRangeFilter(item.minPrice, filters.priceRange)) return false;
      return true;
    });
  }, [items, filters]);

  // Group filtered items -> Cinema -> Projection Format -> Day-Part Slot (NO physical screen grouping headers!)
  const groupedCinemas = useMemo(() => {
    const cinemaMap = new Map<
      string,
      {
        cinemaId: string;
        cinemaName: string;
        cinemaLocality: string | null;
        distanceKm: number | null;
        distanceVerified: boolean;
        amenities: string[];
        languages: Set<string>;
        formats: Set<string>;
        formatGroups: Map<
          string,
          {
            formatKey: string;
            projectionFormat: string;
            audioFormats: Set<string>;
            languages: Set<string>;
            slots: Map<TimeOfDaySlot, UnifiedShowtimeItem[]>;
            totalShows: number;
          }
        >;
        totalShows: number;
      }
    >();

    for (const item of filteredItems) {
      const fmtLabel = normalizeDisplayFormat(item.projectionFormat);

      let cEntry = cinemaMap.get(item.cinemaId);
      if (!cEntry) {
        cEntry = {
          cinemaId: item.cinemaId,
          cinemaName: item.cinemaName,
          cinemaLocality: item.cinemaLocality,
          distanceKm: item.distanceKm,
          distanceVerified: item.distanceVerified,
          amenities: item.amenities,
          languages: new Set(),
          formats: new Set(),
          formatGroups: new Map(),
          totalShows: 0,
        };
        cinemaMap.set(item.cinemaId, cEntry);
      }
      if (item.language) cEntry.languages.add(item.language);
      cEntry.formats.add(fmtLabel);
      cEntry.totalShows += 1;

      const fKey = fmtLabel;
      let fEntry = cEntry.formatGroups.get(fKey);
      if (!fEntry) {
        fEntry = {
          formatKey: fKey,
          projectionFormat: fmtLabel,
          audioFormats: new Set(),
          languages: new Set(),
          slots: new Map(),
          totalShows: 0,
        };
        cEntry.formatGroups.set(fKey, fEntry);
      }
      if (item.language) fEntry.languages.add(item.language);
      if (item.audioFormat) fEntry.audioFormats.add(item.audioFormat);
      fEntry.totalShows += 1;

      const slot = classifyTimeOfDaySlot(item.startTime24);
      const list = fEntry.slots.get(slot) ?? [];
      list.push(item);
      list.sort((a, b) => a.startTime24.localeCompare(b.startTime24));
      fEntry.slots.set(slot, list);
    }

    return Array.from(cinemaMap.values()).map((c) => ({
      ...c,
      sortedFormatGroups: Array.from(c.formatGroups.values()).sort(
        (a, b) =>
          formatPriorityRank(a.projectionFormat) - formatPriorityRank(b.projectionFormat) ||
          a.projectionFormat.localeCompare(b.projectionFormat),
      ),
    }));
  }, [filteredItems]);

  const selectedItem = useMemo(
    () => items.find((i) => i.id === selectedShowId) ?? null,
    [items, selectedShowId],
  );

  const toggleCinema = (cinemaId: string) => {
    setCollapsedCinemaIds((prev) => ({ ...prev, [cinemaId]: !prev[cinemaId] }));
  };

  const resetAllFilters = () => setFilters(DEFAULT_SHOWTIME_FILTERS);

  const renderFilterControls = () => (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2 text-xs">
      <label className="space-y-1">
        <span className="text-[11px] font-medium text-zinc-500 dark:text-[#B1B4BC]">
          Time of Day
        </span>
        <select
          value={filters.timeSlot}
          onChange={(e) =>
            setFilters((f) => ({
              ...f,
              timeSlot: e.target.value as UnifiedShowtimeFilterState['timeSlot'],
            }))
          }
          className="w-full min-h-[36px] px-2.5 rounded-xl bg-zinc-50 dark:bg-[#1C1F25] border border-zinc-200 dark:border-[#333946] text-zinc-900 dark:text-[#F3EEE5] focus:outline-none focus:border-[#FF6B61]"
        >
          <option value="ALL">All Timings</option>
          {TIME_OF_DAY_META.map((t) => (
            <option key={t.slot} value={t.slot}>
              {t.label} ({t.rangeLabel})
            </option>
          ))}
        </select>
      </label>

      <label className="space-y-1">
        <span className="text-[11px] font-medium text-zinc-500 dark:text-[#B1B4BC]">Format</span>
        <select
          value={filters.format}
          onChange={(e) => setFilters((f) => ({ ...f, format: e.target.value }))}
          className="w-full min-h-[36px] px-2.5 rounded-xl bg-zinc-50 dark:bg-[#1C1F25] border border-zinc-200 dark:border-[#333946] text-zinc-900 dark:text-[#F3EEE5] focus:outline-none focus:border-[#FF6B61]"
        >
          <option value="ALL">All Formats</option>
          {facetOptions.formats.map((fmt) => (
            <option key={fmt} value={fmt}>
              {fmt}
            </option>
          ))}
        </select>
      </label>

      <label className="space-y-1">
        <span className="text-[11px] font-medium text-zinc-500 dark:text-[#B1B4BC]">Language</span>
        <select
          value={filters.language}
          onChange={(e) => setFilters((f) => ({ ...f, language: e.target.value }))}
          className="w-full min-h-[36px] px-2.5 rounded-xl bg-zinc-50 dark:bg-[#1C1F25] border border-zinc-200 dark:border-[#333946] text-zinc-900 dark:text-[#F3EEE5] focus:outline-none focus:border-[#FF6B61]"
        >
          <option value="ALL">All Languages</option>
          {facetOptions.languages.map((lang) => (
            <option key={lang} value={lang}>
              {lang}
            </option>
          ))}
        </select>
      </label>

      {facetOptions.audios.length > 0 && (
        <label className="space-y-1">
          <span className="text-[11px] font-medium text-zinc-500 dark:text-[#B1B4BC]">Audio</span>
          <select
            value={filters.audio}
            onChange={(e) => setFilters((f) => ({ ...f, audio: e.target.value }))}
            className="w-full min-h-[36px] px-2.5 rounded-xl bg-zinc-50 dark:bg-[#1C1F25] border border-zinc-200 dark:border-[#333946] text-zinc-900 dark:text-[#F3EEE5] focus:outline-none focus:border-[#FF6B61]"
          >
            <option value="ALL">All Audio</option>
            {facetOptions.audios.map((aud) => (
              <option key={aud} value={aud}>
                {aud}
              </option>
            ))}
          </select>
        </label>
      )}

      <label className="space-y-1">
        <span className="text-[11px] font-medium text-zinc-500 dark:text-[#B1B4BC]">Cinema</span>
        <select
          value={filters.cinemaId}
          onChange={(e) => setFilters((f) => ({ ...f, cinemaId: e.target.value }))}
          className="w-full min-h-[36px] px-2.5 rounded-xl bg-zinc-50 dark:bg-[#1C1F25] border border-zinc-200 dark:border-[#333946] text-zinc-900 dark:text-[#F3EEE5] focus:outline-none focus:border-[#FF6B61]"
        >
          <option value="ALL">All Cinemas</option>
          {facetOptions.cinemas.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>

      <label className="space-y-1">
        <span className="text-[11px] font-medium text-zinc-500 dark:text-[#B1B4BC]">Price</span>
        <select
          value={filters.priceRange}
          onChange={(e) =>
            setFilters((f) => ({
              ...f,
              priceRange: e.target.value as UnifiedShowtimeFilterState['priceRange'],
            }))
          }
          className="w-full min-h-[36px] px-2.5 rounded-xl bg-zinc-50 dark:bg-[#1C1F25] border border-zinc-200 dark:border-[#333946] text-zinc-900 dark:text-[#F3EEE5] focus:outline-none focus:border-[#FF6B61]"
        >
          <option value="ALL">Any Price</option>
          <option value="UNDER_200">Under ₹200</option>
          <option value="200_400">₹200 – ₹400</option>
          <option value="400_700">₹400 – ₹700</option>
          <option value="ABOVE_700">Above ₹700</option>
        </select>
      </label>
    </div>
  );

  return (
    <div className="space-y-4" data-testid="showtime-explorer-panel">
      {/* Compact Filter & Availability Legend Bar */}
      <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#242831] border border-zinc-200 dark:border-[#333946] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Accessible Availability Legend */}
          <div
            className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px]"
            aria-label="Showtime availability legend"
            data-testid="availability-legend"
          >
            {(
              ['AVAILABLE', 'LIMITED', 'FAST_FILLING', 'SOLD_OUT', 'UNAVAILABLE'] as ShowAvailabilityStatus[]
            ).map((st) => {
              const spec = AVAILABILITY_SYSTEM[st];
              return (
                <span
                  key={st}
                  className="inline-flex items-center gap-1.5 text-zinc-700 dark:text-[#B1B4BC]"
                  title={spec.description}
                >
                  <span className={`w-2 h-2 rounded-full ${spec.dotClass}`} aria-hidden="true" />
                  <span className="font-medium">{spec.shortLabel}</span>
                </span>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            {/* Compact vs Expanded Switch */}
            <div
              className="inline-flex items-center p-0.5 rounded-xl bg-zinc-100 dark:bg-[#1C1F25] border border-zinc-200 dark:border-[#333946] text-xs"
              role="group"
              aria-label="Showtime layout density"
            >
              <button
                type="button"
                onClick={() => setViewMode('compact')}
                data-testid="showtime-view-compact"
                className={`min-h-[32px] px-2.5 rounded-lg inline-flex items-center gap-1.5 font-medium transition-colors ${
                  viewMode === 'compact'
                    ? 'bg-[#FF6B61] text-white'
                    : 'text-zinc-600 dark:text-[#B1B4BC] hover:text-zinc-900 dark:hover:text-[#F3EEE5]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
                Compact
              </button>
              <button
                type="button"
                onClick={() => setViewMode('expanded')}
                data-testid="showtime-view-expanded"
                className={`min-h-[32px] px-2.5 rounded-lg inline-flex items-center gap-1.5 font-medium transition-colors ${
                  viewMode === 'expanded'
                    ? 'bg-[#FF6B61] text-white'
                    : 'text-zinc-600 dark:text-[#B1B4BC] hover:text-zinc-900 dark:hover:text-[#F3EEE5]'
                }`}
              >
                <List className="w-3.5 h-3.5" aria-hidden="true" />
                Detailed
              </button>
            </div>

            {/* Mobile Filter Sheet Trigger */}
            <button
              type="button"
              onClick={() => setMobileFilterOpen(true)}
              data-testid="mobile-showtime-filters-btn"
              className="md:hidden min-h-[36px] px-3 rounded-xl bg-zinc-100 dark:bg-[#2A2F38] border border-zinc-200 dark:border-[#3A4150] text-xs font-semibold text-zinc-800 dark:text-[#F3EEE5] inline-flex items-center gap-1.5"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#D9B779]" aria-hidden="true" />
              Filters
              {activeFilterChips.length > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-[#FF6B61] text-white text-[10px]">
                  {activeFilterChips.length}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Desktop Composable Filter Bar (NO Physical Screen Filter) */}
        <div className="hidden md:block pt-2 border-t border-zinc-200 dark:border-[#333946]">
          {renderFilterControls()}
        </div>

        {/* Active Selected-Filter Indicators */}
        {activeFilterChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[11px] text-zinc-500 dark:text-[#B1B4BC] inline-flex items-center gap-1">
              <Filter className="w-3 h-3" aria-hidden="true" />
              Active:
            </span>
            {activeFilterChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={() =>
                  setFilters((f) => ({
                    ...f,
                    [chip.key]: 'ALL',
                  }))
                }
                className="min-h-[26px] px-2.5 rounded-lg bg-[#FF6B61]/14 dark:bg-[#FF6B61]/22 border border-[#FF6B61]/40 text-zinc-900 dark:text-[#F3EEE5] text-[11px] font-medium inline-flex items-center gap-1.5"
              >
                <span>{chip.label}</span>
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            ))}
            <button
              type="button"
              onClick={resetAllFilters}
              className="text-[11px] font-medium text-[#E55A50] dark:text-[#D9B779] hover:underline"
            >
              Clear all
            </button>
          </div>
        )}

        {dataFreshnessBanner && (
          <div className="text-[11px] text-zinc-600 dark:text-[#B1B4BC] flex items-center gap-1.5 pt-1 border-t border-zinc-100 dark:border-[#333946]/70">
            <CinemaClockIcon className="w-3.5 h-3.5 text-[#D9B779] shrink-0" />
            <span>{dataFreshnessBanner}</span>
          </div>
        )}
      </div>

      {/* Mobile Bottom Sheet for Showtime Filters */}
      {mobileFilterOpen && (
        <div
          className="md:hidden fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm flex items-end"
          role="dialog"
          aria-modal="true"
          aria-label="Filter showtimes"
        >
          <div className="w-full max-h-[85vh] overflow-y-auto rounded-t-2xl bg-white dark:bg-[#242831] border-t border-zinc-200 dark:border-[#3A4150] p-5 pb-7 space-y-4 cinema-modal-enter">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-zinc-900 dark:text-[#F3EEE5]">
                Filter Showtimes
              </h3>
              <button
                type="button"
                onClick={() => setMobileFilterOpen(false)}
                className="min-h-[36px] min-w-[36px] rounded-xl bg-zinc-100 dark:bg-[#2A2F38] flex items-center justify-center text-zinc-700 dark:text-[#F3EEE5]"
                aria-label="Close filters"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderFilterControls()}
            <div className="flex items-center gap-2">
              {activeFilterChips.length > 0 && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="min-h-[42px] px-4 rounded-xl bg-zinc-100 dark:bg-[#2A2F38] text-xs font-medium text-zinc-700 dark:text-[#F3EEE5]"
                >
                  Reset
                </button>
              )}
              <button
                type="button"
                onClick={() => setMobileFilterOpen(false)}
                className="flex-1 min-h-[42px] rounded-xl bg-[#FF6B61] hover:bg-[#EC594F] text-white text-xs font-semibold cinema-cta-sweep"
              >
                Show {filteredItems.length} Showtime{filteredItems.length === 1 ? '' : 's'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cinema -> Screening Format -> Horizontal Day-Part Showtimes */}
      {groupedCinemas.length === 0 ? (
        <div className="p-8 rounded-2xl bg-white dark:bg-[#242831] border border-zinc-200 dark:border-[#333946] text-center space-y-3">
          <p className="text-sm text-zinc-700 dark:text-[#B1B4BC]">{emptyMessage}</p>
          {activeFilterChips.length > 0 && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="min-h-[40px] px-4 rounded-xl bg-[#FF6B61] hover:bg-[#EC594F] text-white text-xs font-semibold"
            >
              Reset Showtime Filters
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3.5">
          {groupedCinemas.map((cinemaGroup, groupIdx) => {
            const isCollapsed = Boolean(collapsedCinemaIds[cinemaGroup.cinemaId]);

            return (
              <section
                key={cinemaGroup.cinemaId}
                data-testid={`cinema-group-${cinemaGroup.cinemaId}`}
                style={{ ['--stagger-delay' as string]: `${Math.min(groupIdx * 45, 220)}ms` }}
                className="cinema-venue-hover cinema-stagger-item rounded-2xl bg-white dark:bg-[#242831] border border-zinc-200 dark:border-[#333946] overflow-hidden"
              >
                {/* Compact Cinema Header */}
                <div className="px-4 py-3.5 flex items-start justify-between gap-3 group">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <TheatreBuildingIcon className="w-4 h-4 text-[#D9B779] cinema-icon-react shrink-0" />
                      {onOpenCinema ? (
                        <button
                          type="button"
                          onClick={() => onOpenCinema(cinemaGroup.cinemaId)}
                          className="font-display text-base font-semibold text-zinc-900 dark:text-[#F3EEE5] hover:text-[#E55A50] dark:hover:text-[#FF6B61] transition-colors text-left truncate"
                        >
                          {cinemaGroup.cinemaName}
                        </button>
                      ) : (
                        <h3 className="font-display text-base font-semibold text-zinc-900 dark:text-[#F3EEE5] truncate">
                          {cinemaGroup.cinemaName}
                        </h3>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-zinc-600 dark:text-[#B1B4BC]">
                      {cinemaGroup.cinemaLocality && (
                        <span className="inline-flex items-center gap-1">
                          <LocationPinIcon className="w-3 h-3 text-[#D9B779] cinema-pin-bounce" />
                          <span>{cinemaGroup.cinemaLocality}</span>
                        </span>
                      )}
                      {cinemaGroup.distanceVerified && cinemaGroup.distanceKm !== null && (
                        <span className="font-mono text-zinc-700 dark:text-[#D9B779] tabular-nums">
                          · {cinemaGroup.distanceKm.toFixed(1)} km
                        </span>
                      )}
                      <span>
                        · {cinemaGroup.totalShows} show{cinemaGroup.totalShows === 1 ? '' : 's'}
                      </span>
                      {cinemaGroup.amenities.length > 0 && (
                        <span className="hidden sm:inline text-zinc-500 dark:text-[#858B96]">
                          · {cinemaGroup.amenities.slice(0, 3).join(' · ')}
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleCinema(cinemaGroup.cinemaId)}
                    aria-expanded={!isCollapsed}
                    aria-label={
                      isCollapsed
                        ? `Expand ${cinemaGroup.cinemaName}`
                        : `Collapse ${cinemaGroup.cinemaName}`
                    }
                    className="min-h-[34px] min-w-[34px] rounded-xl bg-zinc-100 dark:bg-[#2A2F38] border border-zinc-200 dark:border-[#3A4150] hover:border-[#D9B779]/55 flex items-center justify-center text-zinc-700 dark:text-[#F3EEE5] shrink-0 transition-colors"
                  >
                    {isCollapsed ? (
                      <ChevronDown className="w-4 h-4" />
                    ) : (
                      <ChevronUp className="w-4 h-4" />
                    )}
                  </button>
                </div>

                {/* Format-Grouped Showtimes with Horizontal Day-Part Columns */}
                {!isCollapsed && (
                  <div className="border-t border-zinc-200 dark:border-[#333946] divide-y divide-zinc-100 dark:divide-[#333946]/70">
                    {cinemaGroup.sortedFormatGroups.map((fmtGroup) => {
                      const isImax = /\bimax\b/i.test(fmtGroup.projectionFormat);
                      const activeSlots = TIME_OF_DAY_META.filter(
                        (tod) => (fmtGroup.slots.get(tod.slot)?.length ?? 0) > 0,
                      );

                      return (
                        <div
                          key={fmtGroup.formatKey}
                          data-testid={`format-group-${cinemaGroup.cinemaId}-${fmtGroup.projectionFormat.replace(/\s+/g, '-')}`}
                          className="p-4 space-y-3"
                        >
                          {/* Screening Format Header (Projection Format first, secondary Language & Audio) */}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md font-mono text-[11px] font-semibold tracking-wide border ${
                                  isImax
                                    ? 'bg-[#15171C] border-[#D9B779]/55 text-[#D9B779]'
                                    : 'bg-zinc-100 dark:bg-[#2A2F38] border-zinc-200 dark:border-[#3A4150] text-zinc-900 dark:text-[#F3EEE5]'
                                }`}
                              >
                                {isImax ? (
                                  <ImaxFrameIcon className="w-3.5 h-3.5" />
                                ) : (
                                  <CinemaScreenIcon className="w-3.5 h-3.5 text-[#D9B779]" />
                                )}
                                <span>{fmtGroup.projectionFormat}</span>
                              </span>

                              {fmtGroup.languages.size > 0 && (
                                <span className="inline-flex items-center gap-1 text-[11px] text-zinc-600 dark:text-[#B1B4BC]">
                                  <SubtitlesIcon className="w-3.5 h-3.5 text-[#71B8A4]" />
                                  <span>{Array.from(fmtGroup.languages).join(' / ')}</span>
                                </span>
                              )}

                              {fmtGroup.audioFormats.size > 0 && (
                                <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500 dark:text-[#B1B4BC]">
                                  <SpeakerWaveIcon className="w-3.5 h-3.5 text-[#8295D8]" />
                                  <span>{Array.from(fmtGroup.audioFormats).join(' · ')}</span>
                                </span>
                              )}
                            </div>

                            <span className="text-[11px] font-mono text-zinc-500 dark:text-[#858B96] tabular-nums">
                              {fmtGroup.totalShows} {fmtGroup.totalShows === 1 ? 'show' : 'shows'}
                            </span>
                          </div>

                          {/* Horizontal Day-Part Grid (Desktop up to 4 cols side-by-side, Tablet 2 cols, empty periods omitted) */}
                          <div
                            data-testid="day-parts-horizontal-grid"
                            className={`grid ${dayPartGridClass(activeSlots.length)} gap-3`}
                          >
                            {activeSlots.map((tod) => {
                              const slotShows = fmtGroup.slots.get(tod.slot) ?? [];

                              return (
                                <div
                                  key={tod.slot}
                                  data-testid={`day-part-${tod.slot.toLowerCase()}`}
                                  className="rounded-xl bg-zinc-50/80 dark:bg-[#1C1F25] border border-zinc-200/80 dark:border-[#333946] p-3 space-y-2.5"
                                >
                                  <div className="flex items-center justify-between gap-1.5 text-[10px] font-mono uppercase tracking-wider text-zinc-600 dark:text-[#B1B4BC] pb-1.5 border-b border-zinc-200/70 dark:border-[#333946]/70">
                                    <span className="inline-flex items-center gap-1 font-semibold text-zinc-800 dark:text-[#F3EEE5]">
                                      <CinemaClockIcon className="w-3 h-3 text-[#D9B779]" />
                                      {tod.label}
                                    </span>
                                    <span className="opacity-75 normal-case tracking-normal">
                                      {tod.rangeLabel}
                                    </span>
                                  </div>

                                  {viewMode === 'compact' ? (
                                    <div className="flex flex-wrap gap-2">
                                      {slotShows.map((show) => {
                                        const avail = AVAILABILITY_SYSTEM[show.availabilityStatus];
                                        const isSelected = selectedShowId === show.id;
                                        const isDisabled = !avail.bookable;
                                        const displayTime =
                                          show.startTime12 ?? format24hTo12h(show.startTime24);

                                        return (
                                          <button
                                            key={show.id}
                                            type="button"
                                            disabled={isDisabled}
                                            onClick={(e) => {
                                              emitCinemaParticleBurst({
                                                kind: 'ticket',
                                                color: '#FF6B61',
                                                x: e.clientX,
                                                y: e.clientY,
                                              });
                                              onSelectShow(show);
                                            }}
                                            data-testid={`showtime-btn-${show.id}`}
                                            data-availability-status={show.availabilityStatus}
                                            data-selected={isSelected ? 'true' : 'false'}
                                            aria-pressed={isSelected}
                                            className={`cinema-btn cinema-showtime-btn min-h-[50px] min-w-[108px] flex-1 sm:flex-initial px-3 py-1.5 rounded-xl border text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B61] ${
                                              isSelected
                                                ? 'bg-[#FF6B61] border-[#FF8D85] text-white ring-2 ring-[#FF6B61]/40 shadow-sm'
                                                : avail.cardClass
                                            }`}
                                          >
                                            <div className="flex items-center justify-between gap-1.5">
                                              <span
                                                className={`font-mono text-xs sm:text-[13px] font-semibold tabular-nums ${
                                                  isSelected ? 'text-white' : avail.timeTextClass
                                                }`}
                                              >
                                                {displayTime}
                                              </span>
                                              {isSelected ? (
                                                <Check
                                                  className="w-3 h-3 text-white"
                                                  aria-hidden="true"
                                                />
                                              ) : (
                                                <span
                                                  className={`cinema-avail-dot w-2 h-2 rounded-full shrink-0 ${avail.dotClass}`}
                                                  aria-hidden="true"
                                                />
                                              )}
                                            </div>
                                            <div
                                              className={`mt-0.5 flex items-center justify-between gap-1.5 text-[10px] ${
                                                isSelected
                                                  ? 'text-white/90'
                                                  : 'text-zinc-600 dark:text-[#B1B4BC]'
                                              }`}
                                            >
                                              <span className="inline-flex items-center gap-0.5 font-medium truncate">
                                                <AvailabilityIcon
                                                  status={show.availabilityStatus}
                                                  className="w-2.5 h-2.5 shrink-0"
                                                />
                                                <span className="truncate">
                                                  {show.availableSeatsCount !== null &&
                                                  show.availabilityStatus !== 'SOLD_OUT'
                                                    ? `${show.availableSeatsCount} left`
                                                    : avail.shortLabel}
                                                </span>
                                              </span>
                                              {show.minPrice !== null && (
                                                <span className="font-mono font-semibold tabular-nums shrink-0 text-zinc-900 dark:text-[#F3EEE5]">
                                                  {formatINR(show.minPrice)}
                                                </span>
                                              )}
                                            </div>
                                          </button>
                                        );
                                      })}
                                    </div>
                                  ) : (
                                    <div className="space-y-2">
                                      {slotShows.map((show) => {
                                        const avail = AVAILABILITY_SYSTEM[show.availabilityStatus];
                                        const isSelected = selectedShowId === show.id;
                                        const isDisabled = !avail.bookable;
                                        const displayTime =
                                          show.startTime12 ?? format24hTo12h(show.startTime24);

                                        return (
                                          <button
                                            key={show.id}
                                            type="button"
                                            disabled={isDisabled}
                                            onClick={(e) => {
                                              emitCinemaParticleBurst({
                                                kind: 'ticket',
                                                color: '#FF6B61',
                                                x: e.clientX,
                                                y: e.clientY,
                                              });
                                              onSelectShow(show);
                                            }}
                                            data-testid={`showtime-card-${show.id}`}
                                            data-availability-status={show.availabilityStatus}
                                            data-selected={isSelected ? 'true' : 'false'}
                                            aria-pressed={isSelected}
                                            className={`cinema-btn cinema-showtime-btn w-full p-3 rounded-xl border text-left transition-all space-y-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B61] ${
                                              isSelected
                                                ? 'bg-[#FF6B61] border-[#FF8D85] text-white ring-2 ring-[#FF6B61]/40 shadow-sm'
                                                : avail.cardClass
                                            }`}
                                          >
                                            <div className="flex items-start justify-between gap-2">
                                              <div>
                                                <div
                                                  className={`font-mono text-sm font-semibold tabular-nums leading-tight ${
                                                    isSelected
                                                      ? 'text-white'
                                                      : avail.timeTextClass
                                                  }`}
                                                >
                                                  {displayTime}
                                                </div>
                                                <div
                                                  className={`text-[10px] mt-0.5 ${
                                                    isSelected
                                                      ? 'text-white/90'
                                                      : 'text-zinc-600 dark:text-[#B1B4BC]'
                                                  }`}
                                                >
                                                  {show.projectionFormat} · {show.language}
                                                  {show.audioFormat ? ` · ${show.audioFormat}` : ''}
                                                </div>
                                              </div>

                                              <span
                                                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold inline-flex items-center gap-1 shrink-0 ${
                                                  isSelected
                                                    ? 'bg-black/25 text-white border border-white/30'
                                                    : avail.badgeClass
                                                }`}
                                              >
                                                <AvailabilityIcon
                                                  status={show.availabilityStatus}
                                                  className="w-2.5 h-2.5"
                                                />
                                                {avail.shortLabel}
                                              </span>
                                            </div>

                                            <div
                                              className={`flex items-center justify-between gap-2 text-[10px] pt-1 border-t ${
                                                isSelected
                                                  ? 'border-white/25 text-white/95'
                                                  : 'border-zinc-200/70 dark:border-[#333946] text-zinc-600 dark:text-[#B1B4BC]'
                                              }`}
                                            >
                                              <span>
                                                {show.availableSeatsCount !== null
                                                  ? `${show.availableSeatsCount} seats left`
                                                  : avail.label}
                                              </span>
                                              <span className="font-mono font-semibold tabular-nums">
                                                {show.minPrice !== null
                                                  ? show.maxPrice && show.maxPrice > show.minPrice
                                                    ? `${formatINR(show.minPrice)}–${formatINR(show.maxPrice)}`
                                                    : formatINR(show.minPrice)
                                                  : 'Price pending'}
                                              </span>
                                            </div>

                                            {show.discrepancyNote && (
                                              <div className="text-[10px] text-amber-800 dark:text-[#E5B36B] bg-amber-100/80 dark:bg-[#E5B36B]/14 border border-amber-500/35 dark:border-[#E5B36B]/35 rounded-md px-2 py-1 flex items-center gap-1">
                                                <AlertTriangle
                                                  className="w-3 h-3 shrink-0"
                                                  aria-hidden="true"
                                                />
                                                <span>{show.discrepancyNote}</span>
                                              </div>
                                            )}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Optional Legacy Footer (only shown if parent supplies onConfirmSelectedShow) */}
      {selectedItem && onConfirmSelectedShow && (
        <div
          className="sticky bottom-16 md:bottom-4 z-20 mt-4 p-4 rounded-2xl bg-[#242831] border border-[#D9B779]/45 text-[#F3EEE5] shadow-2xl space-y-3"
          data-testid="selected-showtime-bar"
          data-action-state={actionState}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <div className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#D9B779]">
                Selected Showtime
              </div>
              <div className="text-sm font-semibold text-[#F3EEE5] truncate">
                {selectedItem.startTime12 ?? format24hTo12h(selectedItem.startTime24)} ·{' '}
                {selectedItem.cinemaName}
              </div>
              <div className="text-xs text-[#B1B4BC]">
                {selectedItem.projectionFormat} · {selectedItem.language}
                {selectedItem.minPrice !== null ? ` · From ${formatINR(selectedItem.minPrice)}` : ''}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {secondaryActionLabel && onSecondaryAction && actionState !== 'loading' && (
                <button
                  type="button"
                  onClick={() => onSecondaryAction(selectedItem)}
                  data-testid="secondary-selected-showtime-btn"
                  className="cinema-btn min-h-[42px] px-4 rounded-xl bg-[#2A2F38] hover:bg-[#333946] border border-[#3A4150] text-[#F3EEE5] text-xs font-medium transition-colors whitespace-nowrap"
                >
                  {secondaryActionLabel}
                </button>
              )}

              <button
                type="button"
                disabled={actionState === 'loading'}
                onClick={() => onConfirmSelectedShow(selectedItem)}
                data-testid="confirm-selected-showtime-btn"
                aria-busy={actionState === 'loading'}
                className="cinema-btn cinema-cta-sweep min-h-[44px] px-5 rounded-xl bg-[#FF6B61] hover:bg-[#EC594F] disabled:opacity-75 disabled:cursor-wait text-white text-xs font-semibold transition-colors inline-flex items-center gap-2 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B61]"
              >
                {actionState === 'loading' && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-white" aria-hidden="true" />
                )}
                <span>
                  {actionState === 'loading' ? 'Checking available seats...' : primaryActionLabel}
                </span>
              </button>
            </div>
          </div>

          {actionMessage && actionState !== 'idle' && actionState !== 'loading' && (
            <div
              role="alert"
              data-testid="selected-showtime-status"
              className="pt-2.5 border-t border-[#333946] flex flex-wrap items-center justify-between gap-2.5 text-xs"
            >
              <span className="inline-flex items-center gap-2 text-[#F3EEE5]/90">
                <AlertCircle className="w-4 h-4 text-[#D9B779] shrink-0" aria-hidden="true" />
                <span>{actionMessage}</span>
              </span>
              {(actionState === 'error' || actionState === 'unavailable') && onRetryAction && (
                <button
                  type="button"
                  onClick={() => onRetryAction(selectedItem)}
                  data-testid="retry-seat-inspection-btn"
                  className="min-h-[34px] px-3 rounded-lg bg-[#2A2F38] hover:bg-[#333946] border border-[#3A4150] text-[#F3EEE5] text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-[#D9B779]" aria-hidden="true" />
                  Retry
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
