import React, { useEffect, useState } from 'react';
import type { CityName } from '../../domain/types';
import type { DistrictMovie } from '../../server/districtMcp/types';
import { discoverDistrictMovies } from '../../services/providers';
import { ExploreView } from '../ExploreView';
import { MoodMatchSection } from './MoodMatchSection';
import { MovieDnaCard } from './MovieDnaCard';
import { FormatIntelligenceSection } from './FormatIntelligenceSection';

interface DiscoverViewProps {
  initialQuery?: string;
  city: CityName;
  coords: { lat: number; lng: number } | null;
  preciseLocation: boolean;
  knownMovies: DistrictMovie[];
  onSelectMovie: (movie: DistrictMovie) => void;
  onOpenCityPicker: () => void;
  onMoviesLoaded?: (movies: DistrictMovie[]) => void;
}

export const DiscoverView: React.FC<DiscoverViewProps> = ({
  initialQuery = '',
  city,
  coords,
  preciseLocation,
  knownMovies,
  onSelectMovie,
  onOpenCityPicker,
  onMoviesLoaded,
}) => {
  const [cityMovies, setCityMovies] = useState<DistrictMovie[]>(knownMovies);
  const [selectedDnaMovieId, setSelectedDnaMovieId] = useState<string>('');

  useEffect(() => {
    if (knownMovies.length > 0) {
      setCityMovies(knownMovies);
      return;
    }
    let active = true;
    discoverDistrictMovies({
      city,
      lat: coords?.lat ?? null,
      lng: coords?.lng ?? null,
      precise: preciseLocation,
    })
      .then((res) => {
        if (!active) return;
        setCityMovies(res.movies);
        onMoviesLoaded?.(res.movies);
      })
      .catch(() => {
        // ExploreView handles direct search cleanly
      });
    return () => {
      active = false;
    };
  }, [city, coords?.lat, coords?.lng, preciseLocation, knownMovies.length]);

  const activeDnaMovie =
    cityMovies.find((m) => m.districtMovieId === selectedDnaMovieId) ?? cityMovies[0] ?? null;

  return (
    <div className="space-y-12 pb-16" data-testid="discover-view">
      {/* Live Search & Keyword Explorer */}
      <section className="space-y-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-[#FF6B61]">Discover</p>
          <h1 className="font-display text-2xl sm:text-[32px] font-bold tracking-[-0.03em] text-[#1A1C22] dark:text-[#F3EEE5]">
            Search, MoodMatch &amp; Movie DNA
          </h1>
        </div>

        <ExploreView
          initialQuery={initialQuery}
          preferredCity={city}
          coords={coords}
          preciseLocation={preciseLocation}
          onSelectMovie={onSelectMovie}
          onOpenCityPicker={onOpenCityPicker}
        />
      </section>

      {/* MoodMatch */}
      <div className="pt-8 border-t border-[#E2DFD7] dark:border-[#2A2F38]">
        <MoodMatchSection city={city} movies={cityMovies} onSelectMovie={onSelectMovie} />
      </div>

      {/* Movie DNA Comparator */}
      {activeDnaMovie && (
        <div className="pt-8 border-t border-[#E2DFD7] dark:border-[#2A2F38] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-2xl font-bold tracking-[-0.025em] text-[#1A1C22] dark:text-[#F3EEE5]">
              Compare Movie DNA
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {cityMovies.slice(0, 6).map((m) => {
                const active = m.districtMovieId === activeDnaMovie.districtMovieId;
                return (
                  <button
                    key={m.districtMovieId}
                    type="button"
                    onClick={() => setSelectedDnaMovieId(m.districtMovieId)}
                    className={`cinema-btn px-3.5 py-1.5 rounded-xl text-xs font-semibold border ${
                      active
                        ? 'bg-[#FF6B61] border-[#FF6B61] text-white shadow-xs'
                        : 'bg-white dark:bg-[#242831] border-[#E2DFD7] dark:border-[#333946] text-[#4D515E] dark:text-[#B1B4BC] hover:text-[#1A1C22] dark:hover:text-[#F3EEE5] hover:border-[#D9B779]/60'
                    }`}
                  >
                    {m.title}
                  </button>
                );
              })}
            </div>
          </div>

          <MovieDnaCard
            movie={activeDnaMovie}
            compareCandidates={cityMovies}
            onSelectSimilarMovie={onSelectMovie}
            allowComparison
          />
        </div>
      )}

      {/* Format Guide */}
      <div className="pt-8 border-t border-[#E2DFD7] dark:border-[#2A2F38]">
        <FormatIntelligenceSection />
      </div>
    </div>
  );
};
