import React, { useMemo, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import type {
  AuditoriumSpec,
  Cinema,
  CityName,
  Movie,
  Show,
} from '../domain/types';
import { SHOW_DATES } from '../data/catalog';
import { CONFIDENCE_METADATA } from '../engine/reconstructionEngine';
import { deriveShowAvailability } from '../domain/showtimeAvailability';
import {
  ShowtimeExplorerPanel,
  type UnifiedShowtimeItem,
} from './showtimes/ShowtimeExplorerPanel';

interface ShowtimeSelectionViewProps {
  movie: Movie;
  selectedCity: CityName;
  cinemas: Cinema[];
  auditoriums: AuditoriumSpec[];
  shows: Show[];
  onBack: () => void;
  onSelectShow: (show: Show) => void;
  onOpenCinema: (cinemaId: string) => void;
}

export const ShowtimeSelectionView: React.FC<ShowtimeSelectionViewProps> = ({
  movie,
  selectedCity,
  cinemas,
  auditoriums,
  shows,
  onBack,
  onSelectShow,
  onOpenCinema,
}) => {
  const activeMovieShows = useMemo(
    () => shows.filter((s) => s.movieId === movie.id && s.status !== 'CANCELLED'),
    [shows, movie.id],
  );

  const cityCinemaIds = useMemo(
    () => new Set(cinemas.filter((c) => c.city === selectedCity).map((c) => c.id)),
    [cinemas, selectedCity],
  );

  const hasShowsInSelectedCity = useMemo(
    () => activeMovieShows.some((s) => cityCinemaIds.has(s.cinemaId)),
    [activeMovieShows, cityCinemaIds],
  );

  const [scopeToCity, setScopeToCity] = useState<boolean>(hasShowsInSelectedCity);
  const [selectedDate, setSelectedDate] = useState<string>(SHOW_DATES[0].iso);
  const [selectedShowId, setSelectedShowId] = useState<string | null>(null);

  const scopedMovieShows = useMemo(() => {
    const base = scopeToCity
      ? activeMovieShows.filter((s) => cityCinemaIds.has(s.cinemaId))
      : activeMovieShows;
    return base.filter((s) => s.date === selectedDate);
  }, [activeMovieShows, scopeToCity, cityCinemaIds, selectedDate]);

  const unifiedItems: UnifiedShowtimeItem[] = useMemo(() => {
    return scopedMovieShows
      .map((show): UnifiedShowtimeItem | null => {
        const cinema = cinemas.find((c) => c.id === show.cinemaId);
        if (!cinema) return null;
        const audi = auditoriums.find((a) => a.id === show.auditoriumId);
        const derived = deriveShowAvailability(show, audi);
        const confLabel = audi
          ? CONFIDENCE_METADATA[audi.reconstructionConfidence].label
          : '3D Ready';
        const dataState = show.dataState ?? 'SAMPLE';

        return {
          id: show.id,
          cinemaId: cinema.id,
          cinemaName: cinema.name,
          cinemaLocality: `${cinema.locality}, ${cinema.city}`,
          distanceKm: dataState === 'LIVE' ? cinema.distanceKm : null,
          distanceVerified: dataState === 'LIVE',
          amenities: cinema.amenities,
          physicalScreenLabel: audi ? `Screen ${audi.screenNumber}` : 'Auditorium',
          screenNumberKey: audi ? `Screen ${audi.screenNumber}` : 'Auditorium',
          auditoriumName: audi ? audi.name : 'Auditorium',
          projectionFormat: show.format,
          audioFormat: audi?.audioSpec.audioTechnology ?? null,
          language: show.language,
          date: show.date,
          startTime24: show.startTime,
          minPrice: show.basePrice,
          availabilityStatus: derived.status,
          availableSeatsCount: derived.remainingSeats,
          availabilityNote: derived.sourceNote,
          dataState,
          sourceLabel: dataState === 'LIVE' ? 'Verified Screening' : '3D Auditorium Preview',
          retrievedAt: show.retrievedAt,
          discrepancyNote: show.discrepancies?.[0]?.note ?? null,
          confidenceLabel: confLabel,
        };
      })
      .filter((x): x is UnifiedShowtimeItem => Boolean(x));
  }, [scopedMovieShows, cinemas, auditoriums]);

  const handleConfirmShow = (item: UnifiedShowtimeItem) => {
    const show = activeMovieShows.find((s) => s.id === item.id);
    if (show) onSelectShow(show);
  };

  return (
    <div className="space-y-6 pb-16">
      {/* Header & City Scope Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3 cinema-frame-enter">
        <div className="flex items-center gap-3.5">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to movie details"
            className="cinema-btn min-h-[42px] min-w-[42px] rounded-xl bg-white dark:bg-[#151413] border border-zinc-200 dark:border-[#826747]/35 flex items-center justify-center text-zinc-800 dark:text-[#F1E9DC]"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="text-[10px] font-mono uppercase tracking-[0.22em] text-[#9C7A42] dark:text-[#C6A36A]">
              YOUR EVENING, YOUR SCREEN · {movie.title.toUpperCase()}
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-zinc-900 dark:text-[#F1E9DC]">
              Choose Your Moment.
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Pick a show in {scopeToCity ? selectedCity : 'all cities'}, compare physical screens and formats, then step inside in 3D.
            </p>
          </div>
        </div>

        <div className="inline-flex items-center p-1 rounded-xl bg-zinc-100 dark:bg-[#151413] border border-zinc-200 dark:border-[#826747]/30 text-xs">
          <button
            type="button"
            onClick={() => setScopeToCity(true)}
            className={`cinema-btn min-h-[34px] px-3 rounded-lg font-medium ${
              scopeToCity
                ? 'bg-[#922E3A] text-[#F1E9DC]'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            {selectedCity} Only
          </button>
          <button
            type="button"
            onClick={() => setScopeToCity(false)}
            className={`cinema-btn min-h-[34px] px-3 rounded-lg font-medium ${
              !scopeToCity
                ? 'bg-[#922E3A] text-[#F1E9DC]'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            All Cities
          </button>
        </div>
      </div>

      {/* Horizontal Date Scroller */}
      <div
        className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1"
        role="tablist"
        aria-label="Show dates"
      >
        {SHOW_DATES.map((d) => {
          const active = d.iso === selectedDate;
          return (
            <button
              key={d.iso}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setSelectedDate(d.iso);
                setSelectedShowId(null);
              }}
              className={`cinema-btn min-w-[96px] py-2.5 px-4 rounded-xl border text-center shrink-0 ${
                active
                  ? 'bg-[#922E3A] border-[#C6A36A]/60 text-[#F1E9DC]'
                  : 'bg-white dark:bg-[#151413] border-zinc-200 dark:border-[#826747]/30 text-zinc-700 dark:text-zinc-300 hover:border-[#C6A36A]'
              }`}
            >
              <div className="text-[11px] font-medium opacity-85">{d.dayShort}</div>
              <div className="text-sm font-mono font-semibold mt-0.5 tabular-nums">{d.dateNum}</div>
            </button>
          );
        })}
      </div>

      {/* Redesigned Showtime Explorer */}
      <ShowtimeExplorerPanel
        items={unifiedItems}
        selectedShowId={selectedShowId}
        onSelectShow={(item) => setSelectedShowId(item.id)}
        onOpenCinema={onOpenCinema}
        primaryActionLabel="Open 3D Auditorium & Select Seats"
        onConfirmSelectedShow={handleConfirmShow}
        emptyMessage={`No active showtimes scheduled on ${selectedDate}${scopeToCity ? ` in ${selectedCity}` : ''} for the active filters.`}
        dataFreshnessBanner="Compare cinemas, physical screens, projection formats, and audio systems before exploring your exact seat perspective in 3D."
      />
    </div>
  );
};
