import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Check, Search, X } from 'lucide-react';
import type { Cinema, CityName } from '../../domain/types';
import { CITIES } from '../../data/catalog';
import { FEATURED_CITY_LANDMARKS, getCityLandmark } from '../../data/cityLandmarks';
import { CineScopeLogo } from './CineScopeLogo';
import { CityLandmarkArtwork, CityLandmarkSvgFilters } from '../onboarding/CityLandmarkArtwork';

interface CitySelectorModalProps {
  open: boolean;
  selectedCity: CityName;
  cinemas: Cinema[];
  onSelectCity: (city: CityName) => void;
  onClose: () => void;
  allowClose?: boolean;
}

export const CitySelectorModal: React.FC<CitySelectorModalProps> = ({
  open,
  selectedCity,
  cinemas,
  onSelectCity,
  onClose,
  allowClose = true,
}) => {
  const [search, setSearch] = useState('');
  const [draftCity, setDraftCity] = useState<CityName>(selectedCity);

  useEffect(() => {
    if (open) {
      setDraftCity(selectedCity);
      setSearch('');
    }
  }, [open, selectedCity]);

  const venueCountByCity = useMemo(() => {
    const map = new Map<CityName, number>();
    for (const c of cinemas) {
      map.set(c.city, (map.get(c.city) ?? 0) + 1);
    }
    return map;
  }, [cinemas]);

  const popularSet = useMemo(
    () => new Set(FEATURED_CITY_LANDMARKS.map((p) => p.city)),
    [],
  );

  const filteredCities = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return CITIES.filter((c) => !popularSet.has(c));
    return CITIES.filter((c) => {
      const info = getCityLandmark(c);
      return (
        c.toLowerCase().includes(q) ||
        info.region.toLowerCase().includes(q) ||
        info.landmark.toLowerCase().includes(q)
      );
    });
  }, [search, popularSet]);

  if (!open) return null;

  const commitCity = (city: CityName) => {
    onSelectCity(city);
    setSearch('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0B0C10]/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Select your city"
      data-testid="city-selector-modal"
      data-trail-zone="disabled"
    >
      <CityLandmarkSvgFilters />
      <div className="w-full sm:max-w-2xl bg-white dark:bg-[#17191E] border border-[#E6E3DC] dark:border-white/12 rounded-t-3xl sm:rounded-3xl max-h-[88vh] flex flex-col overflow-hidden shadow-2xl cinema-modal-enter">
        {/* Mobile grab handle */}
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
          <div className="w-10 h-1 rounded-full bg-[#D4D6DC] dark:bg-white/20" />
        </div>

        {/* Header */}
        <div className="px-5 sm:px-7 py-5 border-b border-[#E6E3DC] dark:border-white/10 flex items-start justify-between gap-4">
          <div className="space-y-1.5">
            <CineScopeLogo size="xs" variant="horizontal" />
            <h2
              className="text-xl sm:text-2xl font-semibold text-[#1A1C22] dark:text-[#F5F1E9] tracking-[-0.02em]"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              Choose your city
            </h2>
            <p className="text-xs text-[#4D515E] dark:text-[#9DA3AD]">
              Discover movies, cinemas and showtimes around you.
            </p>
          </div>
          {allowClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close city selector"
              className="min-h-[40px] min-w-[40px] rounded-xl hover:bg-[#F6F4EF] dark:hover:bg-[#22252B] flex items-center justify-center text-[#4D515E] dark:text-[#9DA3AD] hover:text-[#1A1C22] dark:hover:text-[#F5F1E9] transition-colors shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Search Field */}
        <div className="px-5 sm:px-7 pt-4 pb-3">
          <div className="relative group">
            <Search
              className="w-4 h-4 text-[#737887] dark:text-[#9DA3AD] group-focus-within:text-[#F16B61] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none transition-colors"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Chennai, Mumbai, Bengaluru, Hyderabad, Delhi NCR…"
              autoFocus
              aria-label="Search Indian cities"
              className="w-full min-h-[44px] rounded-xl bg-[#F6F4EF] dark:bg-[#0B0C10] border border-[#E6E3DC] dark:border-white/12 pl-10 pr-9 text-sm text-[#1A1C22] dark:text-[#F5F1E9] placeholder:text-[#737887] dark:placeholder:text-[#9DA3AD] focus:outline-none focus:border-[#F16B61] focus:ring-2 focus:ring-[#F16B61]/20 transition-all"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear city search"
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#4D515E] dark:text-[#9DA3AD] hover:text-[#1A1C22] dark:hover:text-[#F5F1E9]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* City Grid */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-3 space-y-5">
          {!search.trim() && (
            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-[#4D515E] dark:text-[#9DA3AD]">
                Popular cities
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {FEATURED_CITY_LANDMARKS.map((pop) => {
                  const isSelected = pop.city === draftCity;
                  return (
                    <button
                      key={pop.city}
                      type="button"
                      data-testid={`quick-city-${pop.slug}`}
                      onClick={() => setDraftCity(pop.city)}
                      onDoubleClick={() => commitCity(pop.city)}
                      className={`group relative h-[112px] rounded-2xl border overflow-hidden text-left transition-all ${
                        isSelected
                          ? 'border-[#F16B61] ring-1 ring-[#F16B61]/55 shadow-sm'
                          : 'border-[#E6E3DC] dark:border-white/12 hover:border-[#D8B56D]/60 hover:-translate-y-0.5'
                      }`}
                    >
                      <CityLandmarkArtwork info={pop} active={isSelected} variant="card" />
                      {isSelected && (
                        <span className="absolute top-2 right-2 z-20 w-5 h-5 rounded-full bg-[#F16B61] text-[#0B0C10] flex items-center justify-center">
                          <Check className="w-3 h-3 stroke-[2.5]" />
                        </span>
                      )}
                      <div className="absolute inset-x-0 bottom-0 z-20 p-2.5">
                        <div className="text-xs font-bold text-[#F5F1E9] truncate">
                          {pop.city}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {filteredCities.length === 0 ? (
            <p className="text-sm text-[#4D515E] dark:text-[#9DA3AD] text-center py-8">
              No supported city matches “{search}”.
            </p>
          ) : (
            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-[#4D515E] dark:text-[#9DA3AD]">
                {search.trim() ? 'Matching cities' : 'More cities'}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {filteredCities.map((city) => {
                  const isSelected = city === draftCity;
                  const count = venueCountByCity.get(city) ?? 0;
                  return (
                    <button
                      key={city}
                      type="button"
                      data-testid={`city-option-${city.toLowerCase().replace(/\s+/g, '-')}`}
                      onClick={() => setDraftCity(city)}
                      onDoubleClick={() => commitCity(city)}
                      className={`min-h-[44px] px-3.5 py-2.5 rounded-xl border text-left transition-all flex items-center justify-between gap-2 ${
                        isSelected
                          ? 'bg-[#F16B61]/12 border-[#F16B61] text-[#1A1C22] dark:text-[#F5F1E9]'
                          : 'bg-[#F6F4EF] dark:bg-[#22252B]/80 border-[#E6E3DC] dark:border-white/10 text-[#1A1C22] dark:text-[#F5F1E9] hover:border-[#F16B61]/55'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{city}</div>
                        {count > 0 && (
                          <div className="text-[11px] text-[#4D515E] dark:text-[#9DA3AD] tabular-nums">
                            {count} {count === 1 ? 'cinema' : 'cinemas'}
                          </div>
                        )}
                      </div>
                      {isSelected && <Check className="w-4 h-4 text-[#F16B61] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer CTA */}
        <div className="px-5 sm:px-7 py-4 bg-[#F6F4EF] dark:bg-[#0B0C10] border-t border-[#E6E3DC] dark:border-white/10 flex items-center justify-between gap-3">
          <div className="text-xs text-[#4D515E] dark:text-[#9DA3AD] truncate">
            Selected:{' '}
            <span className="font-bold text-[#1A1C22] dark:text-[#F5F1E9]">{draftCity}</span>
          </div>
          <button
            type="button"
            data-testid="city-selector-continue-btn"
            onClick={() => commitCity(draftCity)}
            className="cinema-btn cinema-cta-sweep min-h-[44px] px-5 rounded-xl bg-[#F16B61] hover:bg-[#E05A50] text-[#0B0C10] text-xs font-bold inline-flex items-center gap-2 shrink-0 transition-colors shadow-sm"
          >
            <span>Continue to {draftCity}</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
};
