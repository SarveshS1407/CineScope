import React, { useMemo } from 'react';
import {
  ArrowLeft,
  Compass,
  Film,
  Layers,
  MapPin,
  ShieldCheck,
  Star,
  Volume2,
} from 'lucide-react';
import type { AuditoriumSpec, Cinema, Movie, Show } from '../domain/types';
import { formatINR } from '../domain/bookingMath';
import {
  calculateAspectRatio,
  calculateDiagonalMeters,
  calculateScreenAreaSqM,
  summarizeAuditoriumSeatCategories,
} from '../domain/cinemaSpecs';
import { computeAuditoriumDimensions } from '../engine/auditoriumGeometry';
import { CONFIDENCE_METADATA } from '../engine/reconstructionEngine';
import { PosterImage } from './common/CineScopeLogo';
import { ScreenSizeComparison } from './cinema/ScreenSizeComparison';

interface CinemaDetailsViewProps {
  cinema: Cinema;
  allCinemas: Cinema[];
  auditoriums: AuditoriumSpec[];
  shows: Show[];
  movies: Movie[];
  onBack: () => void;
  onSelectShow: (show: Show) => void;
}

export const CinemaDetailsView: React.FC<CinemaDetailsViewProps> = ({
  cinema,
  allCinemas,
  auditoriums,
  shows,
  movies,
  onBack,
  onSelectShow,
}) => {
  const venueAuditoriums = useMemo(
    () =>
      auditoriums
        .filter((a) => cinema.auditoriumIds.includes(a.id))
        .sort((a, b) => a.screenNumber - b.screenNumber),
    [auditoriums, cinema.auditoriumIds],
  );

  const venueShows = useMemo(
    () => shows.filter((s) => s.cinemaId === cinema.id),
    [shows, cinema.id],
  );

  return (
    <div className="space-y-8 pb-16">
      <button
        type="button"
        onClick={onBack}
        className="min-h-[42px] px-3.5 rounded-xl bg-zinc-100 dark:bg-[#14151B] border border-zinc-200 dark:border-white/10 text-sm font-medium text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-2"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        Back
      </button>

      {/* Cinema Architectural Banner */}
      <section className="relative rounded-3xl overflow-hidden bg-[#0B0A09] border border-[#826747]/40 min-h-[240px] sm:min-h-[270px] flex items-end cinema-spotlight cinema-film-grain">
        <PosterImage
          src={cinema.photo}
          alt={cinema.name}
          title={cinema.name}
          className="absolute inset-0 w-full h-full object-cover opacity-50"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B0A09] via-[#0B0A09]/72 to-transparent pointer-events-none" />
        <div className="relative z-10 p-6 sm:p-8 w-full flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-2">
            <p className="text-xs font-mono uppercase tracking-[0.18em] text-[#C6A36A]">
              {cinema.city} · {venueAuditoriums.length}{' '}
              {venueAuditoriums.length === 1 ? 'Auditorium' : 'Auditoriums'}
            </p>
            <h1 className="font-display text-2xl sm:text-4xl font-semibold text-[#F1E9DC]">
              {cinema.name}
            </h1>
            <p className="text-sm text-[#E0C99D]/85 flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-[#C6A36A] shrink-0" aria-hidden="true" />
              {cinema.address}
            </p>
          </div>
          <div className="font-mono text-sm text-[#E0C99D] tabular-nums shrink-0">
            <span className="inline-flex items-center gap-1 text-[#C6A36A]">
              <Star className="w-4 h-4 fill-current" aria-hidden="true" />
              {cinema.rating.toFixed(1)}
            </span>
          </div>
        </div>
      </section>

      {/* Facilities & Coordinates */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 p-5 rounded-2xl bg-white dark:bg-[#13141A] border border-zinc-200 dark:border-white/8 space-y-2.5">
          <h2 className="font-display text-lg font-semibold text-zinc-900 dark:text-white">
            Facilities & Projection Capabilities
          </h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
            {cinema.amenities.join(' · ')}
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Supported Formats: {cinema.formats.join(' / ')}
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-[#13141A] border border-zinc-200 dark:border-white/8 space-y-2">
          <h2 className="font-display text-lg font-semibold text-zinc-900 dark:text-white">
            Venue Details
          </h2>
          <p className="font-mono text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
            {cinema.coordinates.lat.toFixed(4)}° N, {cinema.coordinates.lng.toFixed(4)}° E
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {cinema.locality}, {cinema.city}
          </p>
          <p className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 pt-1">
            Provenance: {cinema.dataSourceLabel}
          </p>
        </div>
      </section>

      {/* Detailed Per-Auditorium Specification System (Part 4) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-xl sm:text-2xl font-semibold text-zinc-900 dark:text-white">
            Auditorium Technical Specifications
          </h2>
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            Audio format support is reported separately from verified physical speaker counts.
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {venueAuditoriums.map((audi) => {
            const conf = CONFIDENCE_METADATA[audi.reconstructionConfidence];
            const aspect = calculateAspectRatio(audi.screenWidth, audi.screenHeight);
            const diagonal = calculateDiagonalMeters(audi.screenWidth, audi.screenHeight);
            const area = calculateScreenAreaSqM(audi.screenWidth, audi.screenHeight);
            const dims = computeAuditoriumDimensions(audi);
            const categories = summarizeAuditoriumSeatCategories(audi);
            const capacity = audi.rows * audi.seatsPerRow;
            const { audioSpec } = audi;

            return (
              <article
                key={audi.id}
                className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-[#13141A] border border-zinc-200 dark:border-white/8 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-mono uppercase text-[#C82834]">
                      Screen {audi.screenNumber} · {audi.format}
                    </div>
                    <h3 className="font-display text-lg font-semibold text-zinc-900 dark:text-white mt-0.5">
                      {audi.name}
                    </h3>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-mono text-[#E8C073] shrink-0">
                    <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                    3D Ready
                  </span>
                </div>

                {/* Display & Geometry Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-zinc-50 dark:bg-[#171922] border border-zinc-200 dark:border-white/6 text-xs tabular-nums">
                  <div>
                    <div className="text-[10px] font-mono uppercase text-zinc-500 flex items-center gap-1">
                      <Film className="w-3 h-3" aria-hidden="true" /> Screen Size
                    </div>
                    <div className="font-mono font-semibold text-zinc-900 dark:text-white mt-0.5">
                      {audi.screenWidth.toFixed(1)}m × {audi.screenHeight.toFixed(1)}m
                    </div>
                    <div className="text-[11px] text-zinc-500">
                      Diag {diagonal}m · {area} m²
                    </div>
                  </div>

                  <div>
                    <div className="text-[10px] font-mono uppercase text-zinc-500">Aspect Ratio</div>
                    <div className="font-mono font-semibold text-zinc-900 dark:text-white mt-0.5">
                      {aspect.ratioLabel}
                    </div>
                    <div className="text-[11px] text-zinc-500 truncate">{aspect.standardName}</div>
                  </div>

                  <div>
                    <div className="text-[10px] font-mono uppercase text-zinc-500 flex items-center gap-1">
                      <Layers className="w-3 h-3" aria-hidden="true" /> Hall Geometry
                    </div>
                    <div className="font-mono font-semibold text-zinc-900 dark:text-white mt-0.5">
                      {dims.width.toFixed(1)}m × {dims.depth.toFixed(1)}m
                    </div>
                    <div className="text-[11px] text-zinc-500">
                      {audi.floorSlopeDeg}° rake · {audi.rows} rows ({capacity})
                    </div>
                  </div>

                  <div className="col-span-2 sm:col-span-3 pt-2 border-t border-zinc-200 dark:border-white/6 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-zinc-500">
                      Projection:{' '}
                      <strong className="text-zinc-900 dark:text-zinc-100 font-medium">
                        {audi.projectionSystem}
                      </strong>
                    </span>
                    <span className="text-zinc-500">
                      Tiers:{' '}
                      <strong className="text-zinc-900 dark:text-zinc-100 font-medium">
                        {categories.map((c) => `${c.category} (${c.rowRange})`).join(' · ')}
                      </strong>
                    </span>
                  </div>
                </div>

                {/* Audio & Verified Speaker Configuration */}
                <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-[#171922] border border-zinc-200 dark:border-white/6 text-xs space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-zinc-900 dark:text-white flex items-center gap-1.5">
                      <Volume2 className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
                      {audioSpec.audioTechnology}
                      {audioSpec.channelConfiguration ? ` · ${audioSpec.channelConfiguration}` : ''}
                    </span>
                    <span
                      data-testid={`speaker-count-${audi.id}`}
                      className={`font-mono text-[11px] font-semibold ${
                        audioSpec.speakerCountVerified && audioSpec.verifiedSpeakerCount !== null
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-300'
                      }`}
                    >
                      {audioSpec.speakerCountVerified && audioSpec.verifiedSpeakerCount !== null
                        ? `${audioSpec.verifiedSpeakerCount} Verified Speakers`
                        : 'Speaker count: Not verified'}
                    </span>
                  </div>

                  {audioSpec.speakerCountVerified ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-[11px] text-zinc-600 dark:text-zinc-300 pt-1 border-t border-zinc-200 dark:border-white/6">
                      <div>
                        <span className="text-zinc-500">Front:</span>{' '}
                        {audioSpec.frontSpeakers ?? 'Not verified'}
                      </div>
                      <div>
                        <span className="text-zinc-500">Surround:</span>{' '}
                        {audioSpec.surroundSpeakers ?? 'Not verified'}
                      </div>
                      <div>
                        <span className="text-zinc-500">Overhead:</span>{' '}
                        {audioSpec.overheadSpeakers ?? 'Not verified'}
                      </div>
                      <div>
                        <span className="text-zinc-500">Subwoofers:</span>{' '}
                        {audioSpec.subwooferConfig ?? 'Not verified'}
                      </div>
                    </div>
                  ) : (
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      {audioSpec.acousticNotes}
                    </p>
                  )}
                </div>

                {/* Reconstruction Confidence */}
                <div className="pt-2 border-t border-zinc-200 dark:border-white/8 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-1.5 font-medium text-zinc-900 dark:text-zinc-200">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#C82834]" aria-hidden="true" />
                      Geometry Confidence: {conf.label}
                    </span>
                    <span className="font-mono text-[11px] text-zinc-500">
                      Updated {audi.lastVerifiedDate}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {audi.reconstructionSource}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Proportional Screen Size Comparison (Part 5) */}
      <ScreenSizeComparison
        allAuditoriums={auditoriums}
        allCinemas={allCinemas}
        initialAuditoriumIds={venueAuditoriums.map((a) => a.id)}
        title={`Compare Screen Sizes at ${cinema.name} & Across Venues`}
      />

      {/* Available Shows at this Cinema */}
      <section className="space-y-4">
        <h2 className="font-display text-xl sm:text-2xl font-semibold text-zinc-900 dark:text-white">
          Available Showtimes ({venueShows.length})
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {venueShows.map((show) => {
            const mv = movies.find((m) => m.id === show.movieId);
            const audi = auditoriums.find((a) => a.id === show.auditoriumId);
            return (
              <button
                key={show.id}
                type="button"
                onClick={() => onSelectShow(show)}
                className="text-left p-4 rounded-2xl bg-white dark:bg-[#13141A] border border-zinc-200 dark:border-white/8 hover:border-[#C82834] transition-colors space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-base font-semibold text-zinc-900 dark:text-white tabular-nums">
                    {show.startTime}
                  </span>
                  <span className="text-xs font-mono text-[#C82834] tabular-nums">
                    from {formatINR(show.basePrice)}
                  </span>
                </div>
                <div className="font-display text-sm font-semibold text-zinc-900 dark:text-white truncate">
                  {mv?.title}
                </div>
                <div className="text-xs text-zinc-500 dark:text-zinc-400">
                  {show.date} · {show.language} · {show.format}
                </div>
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  {audi?.name} · {show.availabilityLabel}
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
