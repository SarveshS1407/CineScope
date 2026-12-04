import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Check,
  ChevronDown,
  ChevronUp,
  Film,
  Layers,
  MapPin,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  UtensilsCrossed,
} from 'lucide-react';
import type { CityName } from '../../domain/types';
import type { DistrictSeatMapResult } from '../../server/districtMcp/types';
import {
  fetchCityCinemas,
  fetchDistrictSeatAvailability,
  type CityCinemaShowSummary,
  type CityCinemaVenue,
} from '../../services/providers';
import {
  evaluateSeatInspectionResult,
  mapSeatInspectionError,
  validateScreeningSelection,
} from '../../engine/seatInspection';
import {
  buildCinemaFilterCatalog,
  filterClassifiedCinemas,
  type PrimaryCinemaFilter,
} from '../../engine/cinemaClassification';
import { formatINR } from '../../domain/bookingMath';
import type { SeatBookingShowtimeContext } from '../booking/SeatBookingPage';
import {
  SeatQuantityModal,
  type SeatQuantityShowSummary,
} from '../booking/SeatQuantityModal';
import { MovieNightPlanner } from './MovieNightPlanner';
import {
  ClapperLoader,
  ImaxFrameIcon,
  ThreeDGlassesIcon,
} from '../icons/CineScopeIcons';
import { emitCinemaParticleBurst } from '../interaction/CinemaCursor';
import { CinemaEmptyState } from '../interaction/CinemaFeedback';

interface AuditoriumExplorerViewProps {
  city: CityName;
  onOpenCityPicker: () => void;
  onOpenShowtimeSeats: (
    ctx: SeatBookingShowtimeContext,
    initialViewMode?: '2d' | '3d',
    verifiedSeatMap?: DistrictSeatMapResult | null,
  ) => void;
}

const VENUE_TYPE_LABEL: Record<string, string> = {
  MULTIPLEX: 'Multiplex',
  PREMIUM_BOUTIQUE: 'Premium Boutique',
  SINGLE_SCREEN: 'Single-Screen',
  UNKNOWN: 'Cinema Venue',
};

export const AuditoriumExplorerView: React.FC<AuditoriumExplorerViewProps> = ({
  city,
  onOpenCityPicker,
  onOpenShowtimeSeats,
}) => {
  const [cinemas, setCinemas] = useState<CityCinemaVenue[]>([]);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);

  // Two-level Cinema Chain Classification Filter (strictly separate from Screening Formats)
  const [primaryFilter, setPrimaryFilter] = useState<PrimaryCinemaFilter>('ALL');
  const [subcategoryFilter, setSubcategoryFilter] = useState<string>('ALL');
  const [subcategoriesExpanded, setSubcategoriesExpanded] = useState<boolean>(true);

  // Independent Screening Format & Search Refinement
  const [formatFilter, setFormatFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [plannerCinemaId, setPlannerCinemaId] = useState<string | null>(null);

  // Direct 3D or 2D seat inspection launch from venue card
  const [pendingShow, setPendingShow] = useState<{
    show: SeatQuantityShowSummary;
    targetView: '2d' | '3d';
  } | null>(null);
  const [modalLoading, setModalLoading] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const inFlightRef = useRef(false);

  const loadVenues = async () => {
    setLoading(true);
    setUnavailable(false);
    try {
      const res = await fetchCityCinemas(city);
      setCinemas(res.cinemas);
      if (res.freshness === 'UNAVAILABLE') setUnavailable(true);
    } catch {
      setCinemas([]);
      setUnavailable(true);
    } finally {
      setLoading(false);
    }
  };

  // Refresh live venues and reset subcategory cleanly whenever city changes
  useEffect(() => {
    setSubcategoryFilter('ALL');
    setFormatFilter('ALL');
    setPlannerCinemaId(null);
    void loadVenues();
  }, [city]);

  // Deduplicated + classified city catalog
  const catalog = useMemo(() => buildCinemaFilterCatalog(cinemas), [cinemas]);

  // Screening format options derived strictly from live screening formats in this city
  const allFormats = useMemo(() => {
    const set = new Set<string>();
    for (const item of catalog.deduplicated) {
      for (const f of item.venue.formats) set.add(f);
    }
    return ['ALL', ...Array.from(set).sort()];
  }, [catalog.deduplicated]);

  const filteredItems = useMemo(
    () =>
      filterClassifiedCinemas(catalog.deduplicated, {
        primary: primaryFilter,
        subcategory: subcategoryFilter,
        format: formatFilter,
        search,
      }),
    [catalog.deduplicated, primaryFilter, subcategoryFilter, formatFilter, search],
  );

  const handleSelectPrimary = (next: PrimaryCinemaFilter) => {
    setPrimaryFilter(next);
    setSubcategoryFilter('ALL');
    if (next === 'PVR' || next === 'NON_PVR') {
      setSubcategoriesExpanded(true);
    }
  };

  const handleClearAllFilters = () => {
    setPrimaryFilter('ALL');
    setSubcategoryFilter('ALL');
    setFormatFilter('ALL');
    setSearch('');
  };

  const hasActiveFilters =
    primaryFilter !== 'ALL' ||
    subcategoryFilter !== 'ALL' ||
    formatFilter !== 'ALL' ||
    search.trim().length > 0;

  const openShowInspection = (show: CityCinemaShowSummary, targetView: '2d' | '3d') => {
    setModalError(null);
    setModalLoading(false);
    setPendingShow({
      targetView,
      show: {
        showtimeId: show.showtimeId,
        cinemaId: show.cinemaId,
        cinemaName: show.cinemaName,
        cinemaLocality: show.cinemaLocality,
        movieId: show.movieId,
        movieTitle: show.movieTitle,
        moviePosterUrl: show.moviePosterUrl,
        date: show.date,
        startTime12: show.startTime12,
        startTime24: show.startTime24,
        language: show.language,
        format: show.format,
        screenName: show.screenName,
        minPrice: show.minPrice,
        availableSeats: show.availableSeats,
      },
    });
  };

  const handleConfirmQuantity = async (qty: number) => {
    if (!pendingShow || inFlightRef.current) return;
    const { show, targetView } = pendingShow;
    const validated = validateScreeningSelection({
      movieId: show.movieId,
      cinemaId: show.cinemaId,
      showtimeId: show.showtimeId,
      screenName: show.screenName,
    });
    if (!validated.valid) {
      setModalError(validated.message);
      return;
    }

    inFlightRef.current = true;
    setModalLoading(true);
    setModalError(null);
    try {
      const seatRes = await fetchDistrictSeatAvailability({
        cinemaId: validated.cinemaId,
        sessionId: validated.showtimeId,
      });
      const evaluated = evaluateSeatInspectionResult(seatRes, {
        cinemaId: validated.cinemaId,
        showtimeId: validated.showtimeId,
      });
      if (evaluated.status === 'success' && evaluated.seatMap) {
        setPendingShow(null);
        onOpenShowtimeSeats(
          {
            showtimeId: show.showtimeId,
            cinemaId: show.cinemaId,
            sessionId: show.showtimeId,
            movieId: show.movieId,
            movieTitle: show.movieTitle,
            moviePosterUrl: show.moviePosterUrl,
            cinemaName: show.cinemaName,
            cinemaLocality: show.cinemaLocality,
            screenName: show.screenName,
            auditoriumId: validated.auditoriumId,
            date: show.date,
            startTime12: show.startTime12,
            startTime24: show.startTime24,
            language: show.language,
            format: show.format,
            requestedSeatCount: qty,
          },
          targetView,
          evaluated.seatMap,
        );
        return;
      }
      setModalError(evaluated.message);
    } catch (err) {
      setModalError(mapSeatInspectionError(err).message);
    } finally {
      setModalLoading(false);
      inFlightRef.current = false;
    }
  };

  return (
    <div className="space-y-6 pb-14 cinema-frame-enter" data-testid="auditorium-explorer-view">
      {/* Header */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-[11px] font-mono uppercase tracking-[0.22em] text-[#E55A50] dark:text-[#D9B779] font-semibold inline-flex items-center gap-1.5">
            <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Cinemas &amp; Auditoriums · {city}</span>
          </p>
          <h1 className="font-display text-2xl sm:text-4xl font-semibold text-zinc-900 dark:text-[#F3EEE5]">
            Step Inside Before You Arrive.
          </h1>
          <p className="text-sm text-zinc-600 dark:text-[#B1B4BC] max-w-2xl">
            Browse live PVR and Non-PVR cinemas in {city}, inspect verified seating layouts in 2D
            and 3D, and plan nearby dining.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenCityPicker}
          data-testid="cinemas-switch-city-btn"
          className="cinema-btn group min-h-[38px] px-4 rounded-xl bg-white dark:bg-[#242831] border border-zinc-200 dark:border-[#333946] hover:border-[#D9B779]/65 text-xs font-medium text-zinc-800 dark:text-[#F3EEE5] inline-flex items-center gap-1.5 self-start md:self-auto"
        >
          <MapPin className="w-3.5 h-3.5 text-[#D9B779] cinema-pin-bounce" aria-hidden="true" />
          <span>Switch City ({city})</span>
        </button>
      </section>

      {/* LEVEL 1: PRIMARY CINEMA CHAIN CLASSIFICATION (ALL | PVR CINEMAS | NON-PVR CINEMAS) */}
      <section
        aria-label="Cinema operator classification"
        data-testid="cinema-primary-filter"
        className="space-y-3"
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* ALL CINEMAS */}
          <button
            type="button"
            data-testid="filter-primary-all"
            aria-pressed={primaryFilter === 'ALL'}
            onClick={() => handleSelectPrimary('ALL')}
            className={`cinema-card-hover group text-left p-4 rounded-2xl border transition-all duration-200 ${
              primaryFilter === 'ALL'
                ? 'bg-zinc-900 dark:bg-[#2A2F38] border-[#D9B779] shadow-lg shadow-black/25'
                : 'bg-white dark:bg-[#242831] border-zinc-200 dark:border-[#333946] hover:border-[#D9B779]/55'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.18em] font-semibold ${
                  primaryFilter === 'ALL'
                    ? 'text-[#D9B779]'
                    : 'text-zinc-500 dark:text-[#B1B4BC]'
                }`}
              >
                <Layers className="w-3.5 h-3.5 cinema-icon-react" aria-hidden="true" />
                <span>All Cinemas</span>
              </span>
              <span
                className={`font-mono text-xs px-2 py-0.5 rounded-md tabular-nums ${
                  primaryFilter === 'ALL'
                    ? 'bg-[#D9B779]/20 text-[#D9B779] font-semibold'
                    : 'bg-zinc-100 dark:bg-[#1C1F25] text-zinc-600 dark:text-[#B1B4BC]'
                }`}
              >
                {catalog.counts.all}
              </span>
            </div>
            <p
              className={`mt-1.5 text-xs ${
                primaryFilter === 'ALL'
                  ? 'text-zinc-200 dark:text-[#F3EEE5]'
                  : 'text-zinc-600 dark:text-[#B1B4BC]'
              }`}
            >
              Every verified venue screening live in {city}
            </p>
          </button>

          {/* PVR CINEMAS */}
          <button
            type="button"
            data-testid="filter-primary-pvr"
            aria-pressed={primaryFilter === 'PVR'}
            onClick={() => handleSelectPrimary('PVR')}
            className={`cinema-card-hover group text-left p-4 rounded-2xl border transition-all duration-200 ${
              primaryFilter === 'PVR'
                ? 'bg-[#FF6B61] border-[#FF8D85] text-white shadow-lg shadow-[#FF6B61]/25'
                : 'bg-white dark:bg-[#242831] border-zinc-200 dark:border-[#333946] hover:border-[#FF6B61]/65'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.18em] font-semibold ${
                  primaryFilter === 'PVR'
                    ? 'text-white'
                    : 'text-[#E55A50] dark:text-[#FF6B61]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 cinema-icon-react" aria-hidden="true" />
                <span>PVR Cinemas</span>
              </span>
              <span
                className={`font-mono text-xs px-2 py-0.5 rounded-md tabular-nums ${
                  primaryFilter === 'PVR'
                    ? 'bg-black/20 text-white font-semibold'
                    : 'bg-zinc-100 dark:bg-[#1C1F25] text-zinc-700 dark:text-[#D9B779]'
                }`}
              >
                {catalog.counts.pvr}
              </span>
            </div>
            <p
              className={`mt-1.5 text-xs ${
                primaryFilter === 'PVR'
                  ? 'text-white/90'
                  : 'text-zinc-600 dark:text-[#B1B4BC]'
              }`}
            >
              PVR, INOX, Escape, Luxe &amp; verified PVR brands
            </p>
          </button>

          {/* NON-PVR CINEMAS */}
          <button
            type="button"
            data-testid="filter-primary-non_pvr"
            aria-pressed={primaryFilter === 'NON_PVR'}
            onClick={() => handleSelectPrimary('NON_PVR')}
            className={`cinema-card-hover group text-left p-4 rounded-2xl border transition-all duration-200 ${
              primaryFilter === 'NON_PVR'
                ? 'bg-[#2A2F38] border-[#71B8A4] text-[#F3EEE5] shadow-lg shadow-black/25'
                : 'bg-white dark:bg-[#242831] border-zinc-200 dark:border-[#333946] hover:border-[#71B8A4]/60'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.18em] font-semibold ${
                  primaryFilter === 'NON_PVR'
                    ? 'text-[#71B8A4]'
                    : 'text-zinc-800 dark:text-[#F3EEE5]'
                }`}
              >
                <Film className="w-3.5 h-3.5 text-[#71B8A4] cinema-icon-react" aria-hidden="true" />
                <span>Non-PVR Cinemas</span>
              </span>
              <span
                className={`font-mono text-xs px-2 py-0.5 rounded-md tabular-nums ${
                  primaryFilter === 'NON_PVR'
                    ? 'bg-[#71B8A4]/20 text-[#71B8A4] font-semibold'
                    : 'bg-zinc-100 dark:bg-[#1C1F25] text-zinc-700 dark:text-[#71B8A4]'
                }`}
              >
                {catalog.counts.nonPvr}
              </span>
            </div>
            <p
              className={`mt-1.5 text-xs ${
                primaryFilter === 'NON_PVR'
                  ? 'text-[#F3EEE5]/88'
                  : 'text-zinc-600 dark:text-[#B1B4BC]'
              }`}
            >
              Regional chains, multiplexes, independent &amp; single-screens
            </p>
          </button>
        </div>

        {/* Optional Unclassified indicator button only when unverified venues actually exist */}
        {catalog.counts.unknown > 0 && (
          <div className="flex items-center justify-end">
            <button
              type="button"
              data-testid="filter-primary-unknown"
              onClick={() => handleSelectPrimary('UNKNOWN')}
              className={`text-xs px-3 py-1.5 rounded-lg border transition-colors ${
                primaryFilter === 'UNKNOWN'
                  ? 'bg-[#2A2F38] border-[#D9B779] text-[#D9B779] font-medium'
                  : 'bg-white dark:bg-[#242831] border-zinc-200 dark:border-[#333946] text-zinc-500 dark:text-[#B1B4BC] hover:text-zinc-900 dark:hover:text-[#F3EEE5]'
              }`}
            >
              Unclassified Operator ({catalog.counts.unknown})
            </button>
          </div>
        )}

        {/* LEVEL 2: EXPANDABLE VERIFIED SUBCATEGORIES (Directly beneath selected primary filter) */}
        {(primaryFilter === 'PVR' || primaryFilter === 'NON_PVR') && (
          <div
            data-testid="cinema-subcategory-panel"
            className="rounded-2xl bg-zinc-50 dark:bg-[#1C1F25] border border-zinc-200 dark:border-[#D9B779]/30 p-3.5 sm:p-4 space-y-3 transition-all"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#E55A50] dark:text-[#D9B779] font-semibold">
                  {primaryFilter === 'PVR'
                    ? `PVR Brands in ${city}`
                    : `Non-PVR Categories in ${city}`}
                </span>
                {subcategoryFilter !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => setSubcategoryFilter('ALL')}
                    className="text-[11px] text-zinc-500 dark:text-[#B1B4BC] hover:text-zinc-900 dark:hover:text-[#F3EEE5] underline"
                  >
                    Reset subcategory
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setSubcategoriesExpanded((v) => !v)}
                aria-expanded={subcategoriesExpanded}
                className="inline-flex items-center gap-1 text-[11px] text-zinc-500 dark:text-[#B1B4BC] hover:text-zinc-900 dark:hover:text-[#F3EEE5]"
              >
                <span>{subcategoriesExpanded ? 'Collapse' : 'Expand'}</span>
                {subcategoriesExpanded ? (
                  <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>
            </div>

            {subcategoriesExpanded && (
              <div className="space-y-2.5">
                {/* Primary Subcategory Chips (Horizontal scroll on mobile, wrap on desktop) */}
                <div
                  className="flex items-center gap-2 overflow-x-auto sm:flex-wrap no-scrollbar pb-0.5"
                  role="group"
                  aria-label={
                    primaryFilter === 'PVR'
                      ? 'PVR cinema subcategories'
                      : 'Non-PVR cinema subcategories'
                  }
                >
                  <button
                    type="button"
                    data-testid="filter-sub-all"
                    aria-pressed={subcategoryFilter === 'ALL'}
                    onClick={() => setSubcategoryFilter('ALL')}
                    className={`min-h-[36px] px-3.5 rounded-xl text-xs font-medium border whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors ${
                      subcategoryFilter === 'ALL'
                        ? 'bg-[#D9B779] border-[#D9B779] text-[#15171C] font-semibold'
                        : 'bg-white dark:bg-[#242831] border-zinc-200 dark:border-[#333946] text-zinc-700 dark:text-[#F3EEE5] hover:border-[#D9B779]/55'
                    }`}
                  >
                    {subcategoryFilter === 'ALL' && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                    <span>
                      {primaryFilter === 'PVR' ? 'All PVR Cinemas' : 'All Non-PVR Cinemas'}
                    </span>
                    <span className="font-mono text-[11px] opacity-75">
                      ({primaryFilter === 'PVR' ? catalog.counts.pvr : catalog.counts.nonPvr})
                    </span>
                  </button>

                  {(primaryFilter === 'PVR'
                    ? catalog.pvrSubcategories
                    : catalog.nonPvrSubcategories
                  ).map((sub) => {
                    const active = subcategoryFilter === sub.id;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        data-testid={`filter-sub-${sub.id}`}
                        aria-pressed={active}
                        onClick={() => setSubcategoryFilter(sub.id)}
                        className={`min-h-[36px] px-3.5 rounded-xl text-xs font-medium border whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors ${
                          active
                            ? 'bg-[#FF6B61] border-[#FF6B61] text-white font-semibold'
                            : 'bg-white dark:bg-[#242831] border-zinc-200 dark:border-[#333946] text-zinc-700 dark:text-[#F3EEE5] hover:border-[#D9B779]/55'
                        }`}
                      >
                        {active && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                        <span>{sub.label}</span>
                        <span className="font-mono text-[11px] opacity-75">({sub.count})</span>
                      </button>
                    );
                  })}
                </div>

                {/* Verified Local Chains in Selected City (Non-PVR only, when verified chains exist) */}
                {primaryFilter === 'NON_PVR' && catalog.localNonPvrChains.length > 0 && (
                  <div className="pt-2 border-t border-zinc-200/80 dark:border-[#333946] flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 dark:text-[#858B96] mr-1">
                      Verified Chains in {city}:
                    </span>
                    {catalog.localNonPvrChains.map((chain) => {
                      const active = subcategoryFilter === chain.id;
                      return (
                        <button
                          key={chain.id}
                          type="button"
                          data-testid={`filter-chain-${chain.id.replace('chain:', '')}`}
                          aria-pressed={active}
                          onClick={() => setSubcategoryFilter(active ? 'ALL' : chain.id)}
                          className={`min-h-[32px] px-3 rounded-lg text-xs border whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors ${
                            active
                              ? 'bg-[#D9B779] border-[#D9B779] text-[#15171C] font-semibold'
                              : 'bg-white dark:bg-[#242831] border-zinc-200 dark:border-[#333946] text-zinc-700 dark:text-[#F3EEE5] hover:border-[#D9B779]/55'
                          }`}
                        >
                          <span>{chain.label}</span>
                          <span className="font-mono text-[10px] opacity-75">({chain.count})</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* SEPARATE DIMENSION: Search & Screening Format Refinement */}
      <div className="flex flex-col gap-3">
        <div className="relative w-full group">
          <Search
            className="w-4 h-4 text-zinc-400 dark:text-[#858B96] group-focus-within:text-[#FF6B61] transition-colors absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${city} cinemas, localities, brands, or films…`}
            className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-white dark:bg-[#1C1F25] border border-zinc-200 dark:border-[#333946] text-sm text-zinc-900 dark:text-[#F3EEE5] placeholder:text-zinc-400 dark:placeholder:text-[#858B96] focus:outline-none focus:border-[#FF6B61] focus:ring-2 focus:ring-[#FF6B61]/20 transition-all"
          />
        </div>

        {allFormats.length > 2 && (
          <div
            data-testid="cinema-format-filter"
            className="flex items-center gap-1.5 overflow-x-auto sm:flex-wrap no-scrollbar pb-0.5"
            role="group"
            aria-label="Filter by screening format"
          >
            <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 dark:text-[#858B96] mr-1 shrink-0">
              Screening Format:
            </span>
            {allFormats.map((fmt) => {
              const active = fmt === formatFilter;
              return (
                <button
                  key={fmt}
                  type="button"
                  data-testid={`cinema-format-${fmt.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`}
                  onClick={() => setFormatFilter(fmt)}
                  className={`min-h-[36px] px-3 rounded-xl text-xs font-medium border whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-[#FF6B61] border-[#FF6B61] text-white font-semibold'
                      : 'bg-white dark:bg-[#242831] border-zinc-200 dark:border-[#333946] text-zinc-700 dark:text-[#B1B4BC] hover:border-[#D9B779]/55 hover:text-zinc-900 dark:hover:text-[#F3EEE5]'
                  }`}
                >
                  {fmt === 'ALL' ? 'All Formats' : fmt}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Results Count & Clear Filters Bar */}
      {!loading && !unavailable && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-600 dark:text-[#B1B4BC]">
          <span data-testid="cinema-results-count" className="tabular-nums">
            Showing <strong className="text-zinc-900 dark:text-[#F3EEE5]">{filteredItems.length}</strong>{' '}
            {filteredItems.length === 1 ? 'cinema' : 'cinemas'} in {city}
            {primaryFilter !== 'ALL' && (
              <span>
                {' '}
                ·{' '}
                {primaryFilter === 'PVR'
                  ? 'PVR Cinemas'
                  : primaryFilter === 'NON_PVR'
                    ? 'Non-PVR Cinemas'
                    : 'Unclassified'}
              </span>
            )}
            {subcategoryFilter !== 'ALL' && (
              <span>
                {' '}
                ·{' '}
                {[
                  ...catalog.pvrSubcategories,
                  ...catalog.nonPvrSubcategories,
                  ...catalog.localNonPvrChains,
                ].find((opt) => opt.id === subcategoryFilter)?.label ?? subcategoryFilter}
              </span>
            )}
            {formatFilter !== 'ALL' && <span> · {formatFilter}</span>}
          </span>
          {hasActiveFilters && (
            <button
              type="button"
              data-testid="cinema-clear-filters-btn"
              onClick={handleClearAllFilters}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#E55A50] dark:text-[#D9B779] hover:underline"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span>Clear filters</span>
            </button>
          )}
        </div>
      )}

      {/* Venue List */}
      {loading ? (
        <div className="rounded-2xl bg-white dark:bg-[#242831] border border-zinc-200 dark:border-[#333946] py-16">
          <ClapperLoader label={`Discovering live cinemas & auditoriums in ${city}…`} />
        </div>
      ) : unavailable ? (
        <CinemaEmptyState
          icon="reel"
          title={`Cinema listings for ${city} are temporarily unavailable.`}
          description="Live venue feeds could not be reached right now. Retry to refresh showtimes."
          primaryActionLabel="Retry feed"
          onPrimaryAction={() => void loadVenues()}
        />
      ) : filteredItems.length === 0 ? (
        <CinemaEmptyState
          icon="clapper"
          title={`No live cinema venues match your active filters in ${city}.`}
          description="Clear active filters to inspect every screening room and auditorium in your city."
          primaryActionLabel={hasActiveFilters ? `Show All ${catalog.counts.all} Cinemas in ${city}` : undefined}
          onPrimaryAction={hasActiveFilters ? handleClearAllFilters : undefined}
        />
      ) : (
        <div className="space-y-4" data-testid="cinema-results-list">
          {filteredItems.map(({ venue: cinema, classification }, idx) => {
            const hasImax = cinema.formats.some((f) => /\bimax\b/i.test(f));
            const matchingShows =
              formatFilter === 'ALL'
                ? cinema.shows
                : cinema.shows.filter((s) => s.format === formatFilter);
            const leadShow = matchingShows[0] ?? cinema.shows[0] ?? null;
            const plannerOpen = plannerCinemaId === cinema.cinemaId;
            return (
              <article
                key={cinema.cinemaId}
                data-testid={`cinema-venue-card-${cinema.cinemaId}`}
                data-operator-type={classification.operatorType}
                data-brand-name={classification.brandName}
                style={{ ['--stagger-delay' as string]: `${Math.min(idx * 40, 240)}ms` }}
                className="cinema-venue-card cinema-venue-hover cinema-stagger-item rounded-2xl bg-white dark:bg-[#242831] border border-zinc-200 dark:border-[#333946] p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    {/* Operator / Brand Classification Line */}
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span
                        className={`px-2 py-0.5 rounded font-mono font-semibold tracking-wide ${
                          classification.operatorType === 'PVR'
                            ? 'bg-[#FF6B61]/14 dark:bg-[#FF6B61]/22 text-[#D94F45] dark:text-[#FF8D85] border border-[#FF6B61]/38'
                            : classification.operatorType === 'NON_PVR'
                              ? 'bg-[#71B8A4]/14 text-emerald-800 dark:text-[#71B8A4] border border-[#71B8A4]/38'
                              : 'bg-zinc-100 dark:bg-[#2A2F38] text-zinc-600 dark:text-[#B1B4BC] border border-zinc-200 dark:border-[#3A4150]'
                        }`}
                      >
                        {classification.brandName}
                      </span>
                      <span className="text-zinc-500 dark:text-[#B1B4BC]">
                        {VENUE_TYPE_LABEL[classification.venueType] ?? 'Cinema Venue'}
                      </span>
                      {hasImax && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#15171C] border border-[#D9B779]/55 text-[10px] font-mono font-semibold text-[#D9B779]">
                          <ImaxFrameIcon className="w-3 h-3" /> IMAX
                        </span>
                      )}
                    </div>

                    <h2 className="font-display text-lg sm:text-xl font-semibold text-zinc-900 dark:text-[#F3EEE5]">
                      {cinema.cinemaName}
                    </h2>

                    <p className="text-xs text-zinc-500 dark:text-[#B1B4BC] inline-flex items-center gap-1.5">
                      <MapPin className="w-3 h-3 text-[#D9B779] cinema-pin-bounce shrink-0" aria-hidden="true" />
                      <span>{[cinema.locality, cinema.address].filter(Boolean).join(' · ') || city}</span>
                    </p>

                    {/* Screening Formats (separate from operator), Amenities & Auditorium Count */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {cinema.formats.map((f) => (
                        <span
                          key={f}
                          className="px-2 py-0.5 rounded bg-zinc-100 dark:bg-[#2A2F38] border border-zinc-200/60 dark:border-[#3A4150] text-[10px] font-mono text-zinc-700 dark:text-[#D9B779] transition-colors hover:border-[#D9B779]/70"
                        >
                          {f}
                        </span>
                      ))}
                      {cinema.amenities.slice(0, 3).map((am) => (
                        <span
                          key={am}
                          className="px-2 py-0.5 rounded bg-zinc-100/70 dark:bg-[#1C1F25] text-[10px] text-zinc-600 dark:text-[#B1B4BC]"
                        >
                          {am}
                        </span>
                      ))}
                      {cinema.screens.length > 0 && (
                        <span className="text-[11px] text-zinc-500 dark:text-[#858B96]">
                          · {cinema.screens.length}{' '}
                          {cinema.screens.length === 1 ? 'active auditorium' : 'active auditoriums'}
                        </span>
                      )}
                      {cinema.minPrice !== null && (
                        <span className="text-[11px] font-mono text-zinc-700 dark:text-[#F3EEE5]">
                          · From {formatINR(cinema.minPrice)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {leadShow && (
                      <button
                        type="button"
                        data-testid={`cinema-preview-3d-${cinema.cinemaId}`}
                        onClick={(e) => {
                          emitCinemaParticleBurst({
                            kind: 'ticket',
                            color: '#FF6B61',
                            x: e.clientX,
                            y: e.clientY,
                          });
                          openShowInspection(leadShow, '3d');
                        }}
                        className="cinema-btn cinema-cta-sweep group min-h-[38px] px-3.5 rounded-xl bg-[#FF6B61] hover:bg-[#EC594F] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                      >
                        <ThreeDGlassesIcon className="w-4 h-4 text-white cinema-icon-react" />
                        <span>Preview 3D Hall</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setPlannerCinemaId(plannerOpen ? null : cinema.cinemaId)}
                      data-testid={`cinema-planner-btn-${cinema.cinemaId}`}
                      className={`cinema-btn group min-h-[38px] px-3.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                        plannerOpen
                          ? 'bg-[#D9B779]/15 border-[#D9B779] text-zinc-900 dark:text-[#D9B779]'
                          : 'bg-zinc-100 dark:bg-[#2A2F38] border-zinc-200 dark:border-[#3A4150] hover:border-[#D9B779]/55 text-zinc-800 dark:text-[#F3EEE5]'
                      }`}
                    >
                      <UtensilsCrossed className="w-3.5 h-3.5 text-[#D9B779] cinema-icon-react" aria-hidden="true" />
                      <span>Plan Movie Night</span>
                    </button>
                  </div>
                </div>

                {/* Live Showtimes Strip (opens existing 2D/3D seat booking with exact cinemaId) */}
                {matchingShows.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {matchingShows.slice(0, 8).map((show) => (
                      <button
                        key={show.showtimeId}
                        type="button"
                        onClick={(e) => {
                          emitCinemaParticleBurst({
                            kind: 'ticket',
                            color: '#D9B779',
                            x: e.clientX,
                            y: e.clientY,
                          });
                          openShowInspection(show, '2d');
                        }}
                        className="cinema-btn cinema-showtime-btn px-3 py-2 rounded-xl bg-zinc-50 dark:bg-[#1C1F25] border border-zinc-200 dark:border-[#333946] hover:border-[#FF6B61]/70 text-left transition-all"
                      >
                        <div className="font-mono text-xs font-semibold text-zinc-900 dark:text-[#F3EEE5]">
                          {show.startTime12}
                        </div>
                        <div className="text-[10px] text-zinc-500 dark:text-[#B1B4BC] truncate max-w-[148px]">
                          {show.movieTitle} · {show.format}
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {plannerOpen && (
                  <div className="pt-2">
                    <MovieNightPlanner
                      cinemaName={cinema.cinemaName}
                      locality={cinema.locality}
                      city={city}
                      movieTitle={leadShow?.movieTitle}
                      showtimeLabel={leadShow?.startTime12}
                      showtime24={leadShow?.startTime24}
                    />
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <SeatQuantityModal
        open={Boolean(pendingShow)}
        show={pendingShow?.show ?? null}
        loading={modalLoading}
        errorMessage={modalError}
        onClose={() => {
          if (!modalLoading) {
            setPendingShow(null);
            setModalError(null);
          }
        }}
        onConfirmChooseSeats={(qty) => void handleConfirmQuantity(qty)}
        onRetry={(qty) => void handleConfirmQuantity(qty)}
      />
    </div>
  );
};
