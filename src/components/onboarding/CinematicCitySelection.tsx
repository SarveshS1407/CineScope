import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Info,
  MapPin,
  Search,
  X,
} from 'lucide-react';
import type { CityName } from '../../domain/types';
import { resolveCity } from '../../domain/city';
import {
  CITY_LANDMARKS,
  FEATURED_CITY_LANDMARKS,
  OTHER_CITY_LANDMARKS,
  filterCityLandmarks,
  getCityLandmark,
} from '../../data/cityLandmarks';
import { CineScopeLogo } from '../common/CineScopeLogo';
import { CityLandmarkArtwork, CityLandmarkSvgFilters } from './CityLandmarkArtwork';

interface CinematicCitySelectionProps {
  initialCity?: CityName | null;
  onConfirmCity: (city: CityName) => void;
}

export const CinematicCitySelection: React.FC<CinematicCitySelectionProps> = ({
  initialCity = null,
  onConfirmCity,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [selectedCity, setSelectedCity] = useState<CityName>(() => resolveCity(initialCity));
  const [hoveredCity, setHoveredCity] = useState<CityName | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [creditsOpen, setCreditsOpen] = useState(false);

  const selectedInfo = useMemo(
    () => (selectedCity ? getCityLandmark(selectedCity) : null),
    [selectedCity],
  );
  const ambientInfo = useMemo(
    () => getCityLandmark(hoveredCity ?? selectedCity ?? 'Chennai'),
    [hoveredCity, selectedCity],
  );

  const trimmedQuery = searchQuery.trim();
  const searchMatches = useMemo(() => filterCityLandmarks(trimmedQuery), [trimmedQuery]);

  const handleConfirm = () => {
    if (!selectedCity) return;
    onConfirmCity(selectedCity);
  };

  return (
    <motion.section
      data-testid="cinescope-city-selection"
      aria-label="Choose your city"
      initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0 }}
      transition={{ duration: prefersReducedMotion ? 0.12 : 0.45, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-0 z-40 bg-[#0B0C10] text-[#F5F1E9] flex flex-col overflow-hidden"
    >
      <CityLandmarkSvgFilters />

      {/* Subtle ambient background whisper echoing the active city's architectural silhouette */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <AnimatePresence mode="wait">
          <motion.div
            key={`ambient-city-${ambientInfo.slug}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.16 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0.1 : 0.7 }}
            className="absolute inset-0"
          >
            <img
              src={ambientInfo.imageUrl}
              alt=""
              style={{ objectPosition: ambientInfo.objectPosition }}
              className="w-full h-full object-cover scale-105 blur-md saturate-50"
            />
          </motion.div>
        </AnimatePresence>
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 80% 55% at 50% 10%, rgba(216,181,109,0.08) 0%, rgba(11,12,16,0.92) 60%, #0B0C10 100%)',
          }}
        />
      </div>

      {/* Scrollable Main Content */}
      <div className="relative z-10 flex-1 overflow-y-auto overflow-x-clip">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-9 pb-32 sm:pb-28">
          {/* Header Row */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 sm:gap-6 mb-6 sm:mb-8">
            <div>
              <CineScopeLogo size="sm" variant="horizontal" tone="dark" />
              <h1
                className="mt-4 text-2xl sm:text-4xl font-semibold tracking-[-0.025em] text-[#F5F1E9] leading-tight"
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
              >
                Choose your city
              </h1>
              <p className="mt-1.5 text-xs sm:text-sm text-[#B5BBC6] max-w-lg">
                Find the movies, cinemas and screenings near you.
              </p>
            </div>

            {/* Real-time City Search */}
            <div className="w-full sm:w-72 md:w-80 shrink-0">
              <div className="relative group">
                <Search
                  className="w-4 h-4 text-[#8E95A3] group-focus-within:text-[#F16B61] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none transition-colors"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search city…"
                  aria-label="Search supported cities"
                  data-testid="city-selection-search"
                  className="w-full min-h-[46px] rounded-xl bg-[#141720]/90 border border-white/14 pl-10 pr-10 text-sm text-[#F5F1E9] placeholder:text-[#7E8594] focus:outline-none focus:border-[#F16B61] focus:ring-2 focus:ring-[#F16B61]/20 transition-all"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear city search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[34px] min-w-[34px] rounded-lg flex items-center justify-center text-[#9DA3AD] hover:text-[#F5F1E9] transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Search Results Mode */}
          {trimmedQuery ? (
            <div>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-[#D8B56D]">
                  Matching cities ({searchMatches.length})
                </h2>
              </div>

              {searchMatches.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-[#141720]/70 px-6 py-12 text-center">
                  <p className="text-sm text-[#D2D6DE]">
                    No supported city matches “{searchQuery}”.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="mt-3 text-xs font-semibold text-[#D8B56D] hover:text-[#F5F1E9] underline underline-offset-4"
                  >
                    Show all cities
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                  {searchMatches.map((info) => {
                    const isSelected = selectedCity === info.city;
                    const isHovered = hoveredCity === info.city;
                    return (
                      <button
                        key={info.city}
                        type="button"
                        data-testid={`city-card-${info.slug}`}
                        data-selected={isSelected ? 'true' : 'false'}
                        aria-pressed={isSelected}
                        onClick={() => setSelectedCity(info.city)}
                        onDoubleClick={() => onConfirmCity(info.city)}
                        onMouseEnter={() => setHoveredCity(info.city)}
                        onMouseLeave={() => setHoveredCity(null)}
                        className={`group relative h-[182px] sm:h-[212px] rounded-2xl overflow-hidden text-left border transition-[transform,border-color,box-shadow] duration-200 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F16B61] ${
                          isSelected
                            ? 'border-[#F16B61] ring-1 ring-[#F16B61]/55 shadow-[0_18px_44px_-16px_rgba(241,107,97,0.45)] -translate-y-0.5'
                            : 'border-white/12 hover:border-[#D8B56D]/60 hover:-translate-y-1 shadow-[0_16px_38px_-18px_rgba(0,0,0,0.85)]'
                        }`}
                      >
                        <CityLandmarkArtwork
                          info={info}
                          active={isSelected}
                          hovered={isHovered}
                          reducedMotion={Boolean(prefersReducedMotion)}
                          variant="card"
                        />
                        <div className="absolute top-3 right-3 z-20">
                          {isSelected ? (
                            <span className="w-7 h-7 rounded-full bg-[#F16B61] text-[#0B0C10] flex items-center justify-center shadow-md">
                              <Check className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
                            </span>
                          ) : (
                            <span className="w-7 h-7 rounded-full bg-[#0B0C10]/55 border border-white/18 text-[#D2D6DE] group-hover:border-[#D8B56D]/60 group-hover:text-[#D8B56D] flex items-center justify-center transition-colors">
                              <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                            </span>
                          )}
                        </div>
                        <div className="absolute inset-x-0 bottom-0 z-20 p-3.5 sm:p-4">
                          <p
                            className={`text-base sm:text-lg font-semibold tracking-[-0.015em] transition-colors ${
                              isSelected
                                ? 'text-white'
                                : 'text-[#F5F1E9] group-hover:text-white'
                            }`}
                            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                          >
                            {info.city}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-7 sm:space-y-8">
              {/* Featured Popular Cities Grid */}
              <div>
                <h2 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#D8B56D] mb-3.5">
                  Popular cities
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                  {FEATURED_CITY_LANDMARKS.map((info) => {
                    const isSelected = selectedCity === info.city;
                    const isHovered = hoveredCity === info.city;
                    return (
                      <button
                        key={info.city}
                        type="button"
                        data-testid={`city-card-${info.slug}`}
                        data-selected={isSelected ? 'true' : 'false'}
                        aria-pressed={isSelected}
                        onClick={() => setSelectedCity(info.city)}
                        onDoubleClick={() => onConfirmCity(info.city)}
                        onMouseEnter={() => setHoveredCity(info.city)}
                        onMouseLeave={() => setHoveredCity(null)}
                        className={`group relative h-[182px] sm:h-[218px] rounded-2xl overflow-hidden text-left border transition-[transform,border-color,box-shadow] duration-200 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F16B61] ${
                          isSelected
                            ? 'border-[#F16B61] ring-1 ring-[#F16B61]/60 shadow-[0_20px_48px_-16px_rgba(241,107,97,0.45)] -translate-y-0.5'
                            : 'border-white/12 hover:border-[#D8B56D]/60 hover:-translate-y-1 shadow-[0_16px_38px_-18px_rgba(0,0,0,0.85)]'
                        }`}
                      >
                        <CityLandmarkArtwork
                          info={info}
                          active={isSelected}
                          hovered={isHovered}
                          reducedMotion={Boolean(prefersReducedMotion)}
                          variant="card"
                        />

                        {/* Selection State Badge */}
                        <div className="absolute top-3 right-3 z-20">
                          {isSelected ? (
                            <motion.span
                              initial={prefersReducedMotion ? false : { scale: 0.7 }}
                              animate={{ scale: 1 }}
                              className="w-7 h-7 rounded-full bg-[#F16B61] text-[#0B0C10] flex items-center justify-center shadow-md"
                            >
                              <Check className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
                            </motion.span>
                          ) : (
                            <span className="w-7 h-7 rounded-full bg-[#0B0C10]/55 border border-white/16 text-[#D2D6DE] group-hover:border-[#D8B56D]/60 group-hover:text-[#D8B56D] flex items-center justify-center transition-colors">
                              <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                            </span>
                          )}
                        </div>

                        {/* Editorial City Label */}
                        <div className="absolute inset-x-0 bottom-0 z-20 p-3.5 sm:p-4">
                          <p
                            className={`text-base sm:text-lg font-semibold tracking-[-0.015em] transition-colors ${
                              isSelected
                                ? 'text-white'
                                : 'text-[#F5F1E9] group-hover:text-white'
                            }`}
                            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                          >
                            {info.city}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Additional Supported Cities with Verified Landmarks */}
              <div>
                <h2 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#9DA3AD] mb-3">
                  More cities
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                  {OTHER_CITY_LANDMARKS.map((info) => {
                    const isSelected = selectedCity === info.city;
                    const isHovered = hoveredCity === info.city;
                    return (
                      <button
                        key={info.city}
                        type="button"
                        data-testid={`city-card-${info.slug}`}
                        data-selected={isSelected ? 'true' : 'false'}
                        aria-pressed={isSelected}
                        onClick={() => setSelectedCity(info.city)}
                        onDoubleClick={() => onConfirmCity(info.city)}
                        onMouseEnter={() => setHoveredCity(info.city)}
                        onMouseLeave={() => setHoveredCity(null)}
                        className={`group flex items-center gap-3 min-h-[68px] p-2 pr-3.5 rounded-2xl border text-left transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F16B61] ${
                          isSelected
                            ? 'bg-[#1D1F29] border-[#F16B61] shadow-[0_10px_28px_-14px_rgba(241,107,97,0.45)]'
                            : 'bg-[#13161E]/85 border-white/10 hover:border-[#D8B56D]/55 hover:-translate-y-0.5'
                        }`}
                      >
                        <div className="w-14 h-14 rounded-xl overflow-hidden shrink-0 border border-white/10">
                          <CityLandmarkArtwork
                            info={info}
                            active={isSelected}
                            hovered={isHovered}
                            reducedMotion={Boolean(prefersReducedMotion)}
                            variant="compact"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold text-[#F5F1E9] truncate">
                            {info.city}
                          </div>
                        </div>
                        {isSelected && (
                          <span className="w-6 h-6 rounded-full bg-[#F16B61] text-[#0B0C10] flex items-center justify-center shrink-0">
                            <Check className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Subtle, Honest Wikimedia Commons Attribution Drawer */}
          <div className="mt-8 pt-4 border-t border-white/8">
            <button
              type="button"
              data-testid="landmark-credits-toggle"
              onClick={() => setCreditsOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-[11px] text-[#8E95A3] hover:text-[#D8B56D] transition-colors py-1"
            >
              <Info className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Landmark photography credits (Wikimedia Commons)</span>
              {creditsOpen ? (
                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>

            <AnimatePresence>
              {creditsOpen && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden"
                >
                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-[11px] text-[#9DA3AD] bg-[#12141B]/80 border border-white/10 rounded-2xl p-4">
                    {CITY_LANDMARKS.map((item) => (
                      <div key={item.slug} className="flex items-baseline justify-between gap-2">
                        <span className="truncate">
                          <strong className="text-[#F5F1E9] font-medium">{item.city}:</strong>{' '}
                          {item.landmark} — {item.attribution.author} ({item.attribution.license})
                        </span>
                        <a
                          href={item.attribution.commonsUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#D8B56D] hover:underline shrink-0 inline-flex items-center gap-0.5"
                          aria-label={`${item.landmark} on Wikimedia Commons`}
                        >
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Sticky Bottom Confirmation Bar — Always reachable on mobile & desktop with safe-area padding */}
      <div className="relative z-20 border-t border-white/12 bg-[#0E1016]/94 backdrop-blur-xl px-4 sm:px-6 lg:px-8 pt-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {selectedInfo ? (
              <div className="w-11 h-11 rounded-xl overflow-hidden border border-[#D8B56D]/45 shrink-0 hidden sm:block">
                <CityLandmarkArtwork
                  info={selectedInfo}
                  active
                  reducedMotion={Boolean(prefersReducedMotion)}
                  variant="compact"
                />
              </div>
            ) : (
              <div className="w-11 h-11 rounded-xl border border-white/12 bg-[#141720] shrink-0 hidden sm:flex items-center justify-center text-[#D8B56D]">
                <MapPin className="w-4 h-4" aria-hidden="true" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-[0.18em] text-[#D8B56D] font-semibold">
                {selectedInfo ? 'Selected city' : 'Choose your city'}
              </p>
              <p className="text-sm sm:text-base font-semibold text-[#F5F1E9] truncate">
                {selectedInfo ? (
                  selectedInfo.city
                ) : (
                  <span className="text-xs sm:text-sm font-normal text-[#9DA3AD]">
                    Select a city above to continue
                  </span>
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="city-selection-continue-btn"
            disabled={!selectedCity}
            aria-disabled={!selectedCity}
            onClick={handleConfirm}
            className={`cinema-btn min-h-[48px] px-5 sm:px-7 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 shrink-0 transition-all ${
              selectedCity
                ? 'cinema-cta-sweep bg-[#F16B61] hover:bg-[#E05A50] text-[#0B0C10] shadow-[0_12px_30px_-10px_rgba(241,107,97,0.55)] active:scale-[0.98]'
                : 'bg-[#232732] text-[#7E8594] border border-white/10 cursor-not-allowed'
            }`}
          >
            <span>Continue</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </motion.section>
  );
};
