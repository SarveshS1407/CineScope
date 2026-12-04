import React, { useEffect, useState } from 'react';
import { ArrowRight, MapPin, Sparkles, User } from 'lucide-react';
import type { CityName } from '../../domain/types';
import type { DistrictMovie } from '../../server/districtMcp/types';
import { discoverDistrictMovies } from '../../services/providers';
import { getMovieAccentPalette } from '../../utils/moviePalette';
import { CineScopeLogo, PosterImage } from '../common/CineScopeLogo';
import { CitySelectorModal } from '../common/CitySelectorModal';
import { FloatingCinemaMotifs } from '../interaction/FloatingCinemaMotifs';

interface CinematicLandingPageProps {
  initialCity: CityName;
  onEnterWithCity: (city: CityName) => void;
  onQuickContinue?: () => void;
  onOpenSignIn?: () => void;
}

export const CinematicLandingPage: React.FC<CinematicLandingPageProps> = ({
  initialCity,
  onEnterWithCity,
  onQuickContinue,
  onOpenSignIn,
}) => {
  const [cityModalOpen, setCityModalOpen] = useState(false);
  const [liveMovies, setLiveMovies] = useState<DistrictMovie[]>([]);

  useEffect(() => {
    let active = true;
    discoverDistrictMovies({ city: initialCity })
      .then((res) => {
        if (!active || !res.movies.length) return;
        setLiveMovies(res.movies.slice(0, 6));
      })
      .catch(() => {
        // Remain clean if listings are temporarily unreachable
      });
    return () => {
      active = false;
    };
  }, [initialCity]);

  return (
    <div
      data-testid="cinematic-landing-page"
      data-trail-zone="active"
      className="relative min-h-screen overflow-hidden bg-[#F6F4EF] dark:bg-[#15171C] text-[#1A1C22] dark:text-[#F3EEE5]"
    >
      {/* Subtle Ambient Cinema Midnight Projector Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 86% 12%, rgba(255, 107, 97, 0.13) 0%, transparent 45%), radial-gradient(circle at 12% 72%, rgba(217, 183, 121, 0.11) 0%, transparent 46%)',
        }}
      />

      <FloatingCinemaMotifs variant="hero" accentColor="#FF6B61" secondaryColor="#D9B779" />

      {/* Clean Single-Row Header */}
      <header className="sticky top-0 z-30 bg-[#F6F4EF]/92 dark:bg-[#15171C]/92 backdrop-blur-md border-b border-[#E2DFD7] dark:border-[#2A2F38]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <CineScopeLogo size="md" variant="horizontal" />
          <div className="flex items-center gap-2.5">
            {onOpenSignIn && (
              <button
                type="button"
                onClick={onOpenSignIn}
                data-testid="landing-signin-btn"
                className="cinema-btn min-h-[38px] px-3.5 rounded-xl bg-white dark:bg-[#242831] hover:border-[#D9B779] border border-[#E2DFD7] dark:border-[#333946] text-xs font-semibold text-[#1A1C22] dark:text-[#F3EEE5] inline-flex items-center gap-1.5"
              >
                <User className="w-3.5 h-3.5 text-[#D9B779]" aria-hidden="true" />
                <span>Sign in</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setCityModalOpen(true)}
              data-testid="landing-header-explore"
              className="cinema-btn cinema-cta-sweep min-h-[38px] px-4 rounded-xl bg-[#FF6B61] hover:bg-[#EC594F] text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <MapPin className="w-3.5 h-3.5 text-white" aria-hidden="true" />
              <span>{initialCity}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Contemporary Film-Magazine Landing Hero */}
      <main className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-18 space-y-18">
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-6 space-y-6 max-w-xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#C9382F] dark:text-[#D9B779]">
              <Sparkles className="w-3.5 h-3.5 text-[#FF6B61]" aria-hidden="true" />
              <span>Live listings · 3D auditoriums · MoodMatch · Movie DNA</span>
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-[54px] font-bold tracking-[-0.035em] leading-[1.03] text-[#1A1C22] dark:text-[#F3EEE5]">
              Cinema discovery with{' '}
              <span className="text-[#FF6B61]">warmth</span>,{' '}
              <span className="text-[#D9B779]">clarity</span>, and your exact seat view.
            </h1>

            <p className="text-base text-[#4D515E] dark:text-[#B1B4BC] leading-relaxed">
              Browse live showtimes across your city, match films to your mood, explore interactive
              Movie DNA profiles, and inspect synchronized 2D &amp; 3D auditorium seats before booking.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setCityModalOpen(true)}
                data-testid="landing-explore-movies-btn"
                data-cursor-label="Explore"
                data-cursor-color="#FF6B61"
                className="cinema-btn cinema-cta-sweep min-h-[46px] px-6 rounded-xl bg-[#FF6B61] hover:bg-[#EC594F] text-white text-sm font-semibold inline-flex items-center gap-2 shadow-sm"
              >
                <span>Choose your city</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>

              {onQuickContinue && (
                <button
                  type="button"
                  onClick={onQuickContinue}
                  data-testid="landing-continue-city-btn"
                  data-cursor-label="Explore"
                  data-cursor-color="#D9B779"
                  className="cinema-btn min-h-[46px] px-5 rounded-xl bg-white dark:bg-[#242831] hover:border-[#D9B779] border border-[#E2DFD7] dark:border-[#333946] text-sm font-semibold text-[#1A1C22] dark:text-[#F3EEE5]"
                >
                  Continue in {initialCity}
                </button>
              )}
            </div>
          </div>

          {/* Interactive Colourful Poster Fan Showcase */}
          {liveMovies.length > 0 && (
            <div className="lg:col-span-6 grid grid-cols-3 gap-4 items-end">
              {liveMovies.slice(0, 3).map((movie, idx) => {
                const palette = getMovieAccentPalette(movie);
                return (
                  <button
                    key={movie.districtMovieId}
                    type="button"
                    onClick={() => setCityModalOpen(true)}
                    data-cursor-label="View film"
                    data-cursor-color={palette.accent}
                    style={{ '--movie-card-accent': palette.accent } as React.CSSProperties}
                    className={`cinema-card-hover group text-left space-y-2.5 focus-visible:outline-none ${
                      idx === 1 ? 'sm:-translate-y-4' : ''
                    }`}
                  >
                    <div className="relative aspect-[2/3] rounded-2xl overflow-hidden bg-white dark:bg-[#242831] border border-[#E2DFD7] dark:border-[#333946] shadow-xl">
                      <PosterImage
                        src={movie.posterUrl || ''}
                        alt={movie.title}
                        title={movie.title}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.045]"
                      />
                      <span
                        aria-hidden="true"
                        className="absolute bottom-0 left-0 right-0 h-1.5"
                        style={{ backgroundColor: palette.accent }}
                      />
                    </div>
                    <p className="text-xs font-bold text-[#1A1C22] dark:text-[#F3EEE5] truncate px-0.5">
                      {movie.title}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Three Colour-Coded Editorial Pillars */}
        <section className="pt-10 border-t border-[#E2DFD7] dark:border-[#2A2F38] grid grid-cols-1 md:grid-cols-3 gap-5">
          {[
            {
              label: '01 · Discovery',
              accent: '#FF6B61',
              title: 'MoodMatch & Movie DNA',
              desc: 'Filter live titles by how you want to feel, backed by transparent genre, synopsis, and runtime signals.',
            },
            {
              label: '02 · Perspective',
              accent: '#D9B779',
              title: 'Synchronized 2D & 3D Seats',
              desc: 'Inspect live 2D seat charts and preview the exact viewing angle inside interactive 3D auditoriums.',
            },
            {
              label: '03 · Planning',
              accent: '#71B8A4',
              title: 'Cinemas, Squad & Passport',
              desc: 'Filter PVR and independent venues cleanly, vote on showtimes with friends, and archive your ticket history.',
            },
          ].map((item) => (
            <div
              key={item.label}
              style={{ '--movie-card-accent': item.accent } as React.CSSProperties}
              className="cinema-card-hover relative overflow-hidden rounded-2xl p-6 bg-white dark:bg-[#242831] border border-[#E2DFD7] dark:border-[#333946] space-y-2.5"
            >
              <span
                aria-hidden="true"
                className="absolute top-0 left-0 right-0 h-1"
                style={{ backgroundColor: item.accent }}
              />
              <p
                className="text-xs font-mono font-bold pt-1"
                style={{ color: item.accent }}
              >
                {item.label}
              </p>
              <h2 className="font-display text-xl font-bold text-[#1A1C22] dark:text-[#F3EEE5]">
                {item.title}
              </h2>
              <p className="text-sm text-[#4D515E] dark:text-[#B1B4BC] leading-relaxed">
                {item.desc}
              </p>
            </div>
          ))}
        </section>
      </main>

      <CitySelectorModal
        open={cityModalOpen}
        selectedCity={initialCity}
        cinemas={[]}
        onSelectCity={(city) => {
          setCityModalOpen(false);
          onEnterWithCity(city);
        }}
        onClose={() => setCityModalOpen(false)}
      />
    </div>
  );
};
