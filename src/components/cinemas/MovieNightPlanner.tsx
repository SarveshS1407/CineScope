import React, { useEffect, useState } from 'react';
import { Clock, Coffee, MapPin, RefreshCw, UtensilsCrossed } from 'lucide-react';
import { fetchNearbyPlaces } from '../../services/providers';
import type { NearbyPlaceItem, NearbyPlacesResponse } from '../../server/nearbyPlaces';

interface MovieNightPlannerProps {
  cinemaName: string;
  locality?: string | null;
  city: string;
  movieTitle?: string;
  showtimeLabel?: string;
  showtime24?: string;
}

function shiftTime24(time24: string | undefined, offsetMinutes: number): string {
  if (!time24 || !/^\d{1,2}:\d{2}/.test(time24)) {
    return offsetMinutes < 0 ? 'Before Show' : 'After Credits';
  }
  const [hStr, mStr] = time24.split(':');
  const total = ((Number(hStr) * 60 + Number(mStr) + offsetMinutes) % 1440 + 1440) % 1440;
  const h24 = Math.floor(total / 60);
  const mins = total % 60;
  const ampm = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(mins).padStart(2, '0')} ${ampm}`;
}

export const MovieNightPlanner: React.FC<MovieNightPlannerProps> = ({
  cinemaName,
  locality,
  city,
  movieTitle,
  showtimeLabel,
  showtime24,
}) => {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<NearbyPlacesResponse | null>(null);
  const [selectedPre, setSelectedPre] = useState<NearbyPlaceItem | null>(null);
  const [selectedPost, setSelectedPost] = useState<NearbyPlaceItem | null>(null);

  const loadPlaces = async () => {
    setLoading(true);
    try {
      const res = await fetchNearbyPlaces({ cinemaName, locality, city });
      setData(res);
      const dining = res.places.find((p) => p.category === 'restaurant') ?? res.places[0] ?? null;
      const cafe =
        res.places.find((p) => p.category === 'cafe' || p.category === 'dessert') ??
        res.places[1] ??
        null;
      setSelectedPre(dining);
      setSelectedPost(cafe);
    } catch {
      setData({
        query: cinemaName,
        city,
        resolvedLocationName: null,
        places: [],
        status: 'UNAVAILABLE',
        message: 'Nearby dining lookup is temporarily unavailable.',
        retrievedAt: new Date().toISOString(),
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPlaces();
  }, [cinemaName, locality, city]);

  return (
    <section
      data-testid="movie-night-planner"
      className="rounded-2xl bg-zinc-50 dark:bg-[#18191B] border border-zinc-200 dark:border-white/10 p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-mono uppercase tracking-[0.22em] text-[#8E4A55] dark:text-[#C7A878] font-semibold">
            Movie Night Planner
          </p>
          <h3 className="font-display text-lg font-semibold text-zinc-900 dark:text-[#F3F2EE]">
            Evening Plan Around {cinemaName}
          </h3>
          <p className="text-xs text-zinc-500 dark:text-[#A8A8A5]">
            Real nearby restaurants &amp; cafés from OpenStreetMap — no fabricated venues or hours.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadPlaces()}
          className="min-h-[34px] px-3 rounded-lg bg-white dark:bg-[#222326] border border-zinc-200 dark:border-white/10 text-xs text-zinc-700 dark:text-[#A8A8A5] hover:text-zinc-900 dark:hover:text-[#F3F2EE] inline-flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </div>

      {/* Realistic 3-Step Evening Timeline */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="rounded-xl bg-white dark:bg-[#1E1E1E] border border-zinc-200 dark:border-white/8 p-3.5 space-y-1">
          <div className="flex items-center justify-between text-[11px] font-mono text-[#C7A878]">
            <span className="inline-flex items-center gap-1">
              <UtensilsCrossed className="w-3.5 h-3.5" aria-hidden="true" />
              Pre-Show Bite
            </span>
            <span>{shiftTime24(showtime24, -90)}</span>
          </div>
          <div className="text-sm font-semibold text-zinc-900 dark:text-[#F3F2EE]">
            {selectedPre ? selectedPre.name : 'Choose a nearby restaurant'}
          </div>
          <p className="text-[11px] text-zinc-500 dark:text-[#A8A8A5]">
            {selectedPre
              ? `${selectedPre.categoryLabel} · ~${selectedPre.walkMinutes} min walk (${selectedPre.distanceMeters}m)`
              : 'Select from verified nearby spots below'}
          </p>
        </div>

        <div className="rounded-xl bg-[#090909] border border-[#C7A878]/45 p-3.5 space-y-1">
          <div className="flex items-center justify-between text-[11px] font-mono text-[#C7A878]">
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              Feature Presentation
            </span>
            <span>{showtimeLabel || 'Showtime'}</span>
          </div>
          <div className="text-sm font-semibold text-[#F3F2EE]">
            {movieTitle || cinemaName}
          </div>
          <p className="text-[11px] text-[#A8A8A5]">
            {cinemaName}
            {locality ? ` · ${locality}` : ''}
          </p>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#1E1E1E] border border-zinc-200 dark:border-white/8 p-3.5 space-y-1">
          <div className="flex items-center justify-between text-[11px] font-mono text-[#C7A878]">
            <span className="inline-flex items-center gap-1">
              <Coffee className="w-3.5 h-3.5" aria-hidden="true" />
              Post-Movie Debrief
            </span>
            <span>{shiftTime24(showtime24, 165)}</span>
          </div>
          <div className="text-sm font-semibold text-zinc-900 dark:text-[#F3F2EE]">
            {selectedPost ? selectedPost.name : 'Optional café or dessert'}
          </div>
          <p className="text-[11px] text-zinc-500 dark:text-[#A8A8A5]">
            {selectedPost
              ? `${selectedPost.categoryLabel} · ~${selectedPost.walkMinutes} min walk (${selectedPost.distanceMeters}m)`
              : 'Pick a nearby café from the verified list'}
          </p>
        </div>
      </div>

      {/* Verified Nearby Places List or Honest Empty/Unavailable Disclosure */}
      {loading ? (
        <p className="text-xs text-zinc-500 dark:text-[#A8A8A5] py-3">
          Searching OpenStreetMap for dining &amp; cafés near {cinemaName}…
        </p>
      ) : !data || data.places.length === 0 ? (
        <div className="rounded-xl bg-white dark:bg-[#1E1E1E] border border-zinc-200 dark:border-white/8 p-3.5 text-xs text-zinc-600 dark:text-[#A8A8A5]">
          {data?.message ||
            'No nearby restaurants or cafés could be verified for this venue right now.'}
        </div>
      ) : (
        <div className="space-y-2">
          <p className="text-[11px] text-zinc-500 dark:text-[#A8A8A5] flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-[#C7A878]" aria-hidden="true" />
            <span>{data.message}</span>
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {data.places.slice(0, 6).map((place) => {
              const isPre = selectedPre?.id === place.id;
              const isPost = selectedPost?.id === place.id;
              return (
                <div
                  key={place.id}
                  className="rounded-xl p-3 bg-white dark:bg-[#1E1E1E] border border-zinc-200 dark:border-white/8 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-zinc-900 dark:text-[#F3F2EE] truncate">
                      {place.name}
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-[#A8A8A5] truncate">
                      {place.categoryLabel}
                      {place.cuisine ? ` · ${place.cuisine}` : ''} · {place.walkMinutes} min walk
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setSelectedPre(place)}
                      className={`px-2 py-1 rounded-md text-[10px] font-semibold border transition-colors ${
                        isPre
                          ? 'bg-[#C7A878] border-[#C7A878] text-[#090909]'
                          : 'bg-zinc-100 dark:bg-[#2A2A2A] border-transparent text-zinc-700 dark:text-[#A8A8A5]'
                      }`}
                    >
                      Pre
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedPost(place)}
                      className={`px-2 py-1 rounded-md text-[10px] font-semibold border transition-colors ${
                        isPost
                          ? 'bg-[#4F9678] border-[#4F9678] text-[#090909]'
                          : 'bg-zinc-100 dark:bg-[#2A2A2A] border-transparent text-zinc-700 dark:text-[#A8A8A5]'
                      }`}
                    >
                      Post
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};
