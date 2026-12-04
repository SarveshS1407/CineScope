import React, { useState } from 'react';
import { Check, Loader2, Sparkles, Upload, X } from 'lucide-react';
import type { CityName } from '../../domain/types';
import { CURATED_AVATAR_PRESETS } from '../../domain/authTypes';
import { useAuth } from '../../context/AuthContext';
import { validateAvatarDataUrl } from '../../utils/passwordPolicy';
import { UserAvatar } from './UserAvatar';

const CITIES: CityName[] = [
  'Chennai',
  'Mumbai',
  'Bengaluru',
  'Delhi NCR',
  'Hyderabad',
  'Pune',
  'Kolkata',
  'Kochi',
  'Ahmedabad',
  'Coimbatore',
];

const LANGUAGES = ['Tamil', 'English', 'Hindi', 'Telugu', 'Malayalam', 'Kannada'];
const GENRES = [
  'Thriller',
  'Sci-Fi',
  'Drama',
  'Action',
  'Comedy',
  'Horror',
  'Romance',
  'Animation',
  'Documentary',
];
const FORMATS = ['IMAX 2D', 'IMAX 3D', 'Dolby Atmos', '4DX', 'ScreenX', '2D Standard'];
const CHAINS = ['PVR INOX', 'AGS Cinemas', 'Sathyam / SPI', 'Cinepolis', 'IMAX', 'Independent'];

export const ProfileCompletionModal: React.FC = () => {
  const { user, profileCompletionOpen, setProfileCompletionOpen, updateAccountProfile } = useAuth();

  const [step, setStep] = useState<1 | 2>(1);
  const [username, setUsername] = useState(user?.username || '');
  const [avatarPreset, setAvatarPreset] = useState(user?.avatarPreset || 'cinema_coral');
  const [avatarDataUrl, setAvatarDataUrl] = useState<string | null>(user?.avatarDataUrl ?? null);
  const [city, setCity] = useState<CityName>(user?.preferredCity || 'Chennai');
  const [languages, setLanguages] = useState<string[]>(
    user?.preferredLanguages || ['Tamil', 'English'],
  );
  const [genres, setGenres] = useState<string[]>(user?.favouriteGenres || []);
  const [formats, setFormats] = useState<string[]>(user?.favouriteFormats || []);
  const [chains, setChains] = useState<string[]>(user?.favouriteCinemaChains || []);
  const [movieReleasesOptIn, setMovieReleasesOptIn] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!profileCompletionOpen || !user) return null;

  const toggleItem = (list: string[], value: string, setter: (next: string[]) => void) => {
    setter(list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);
  };

  const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Please upload a PNG, JPEG, or WebP image.');
      return;
    }
    if (file.size > 350 * 1024) {
      setError('Please choose an image smaller than 350 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const valid = validateAvatarDataUrl(result);
      if (!valid.valid) {
        setError(valid.error || 'Unsupported image.');
        return;
      }
      setAvatarDataUrl(valid.value);
    };
    reader.readAsDataURL(file);
  };

  const handleFinish = async () => {
    setSaving(true);
    setError(null);
    try {
      await updateAccountProfile({
        username: username.trim() || user.username,
        avatarPreset,
        avatarDataUrl,
        preferredCity: city,
        preferredLanguages: languages.length > 0 ? languages : ['Tamil', 'English'],
        favouriteGenres: genres,
        favouriteFormats: formats,
        favouriteCinemaChains: chains,
        notifications: {
          ...user.notifications,
          movieReleases: movieReleasesOptIn,
        },
        profileCompleted: true,
      });
      setProfileCompletionOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save profile preferences.');
    } finally {
      setSaving(false);
    }
  };

  const handleSkip = async () => {
    setProfileCompletionOpen(false);
    try {
      await updateAccountProfile({ profileCompleted: true });
    } catch {
      // non-blocking
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-completion-heading"
      data-testid="profile-completion-modal"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="w-full max-w-lg my-auto rounded-3xl bg-[#F6F4EF] dark:bg-[#1C1F25] border border-[#E2DFD7] dark:border-[#333946] shadow-2xl overflow-hidden">
        <div className="h-1 bg-gradient-to-r from-[#FF6B61] via-[#D9B779] to-[#71B8A4]" />

        <div className="p-6 sm:p-7 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#D9B779] inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Step {step} of 2 · Optional Setup</span>
              </p>
              <h2
                id="profile-completion-heading"
                className="font-display text-2xl font-bold text-[#1A1C22] dark:text-[#F3EEE5] mt-1"
              >
                {step === 1 ? 'Personalize your CineScope identity' : 'Tailor your cinema tastes'}
              </h2>
            </div>
            <button
              type="button"
              onClick={handleSkip}
              aria-label="Skip profile setup"
              className="w-8 h-8 rounded-xl bg-white dark:bg-[#242831] border border-[#E2DFD7] dark:border-[#333946] flex items-center justify-center text-[#6A6E7A] dark:text-[#B1B4BC]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {error && (
            <div className="rounded-xl bg-[#FF6B61]/12 border border-[#FF6B61]/40 px-3.5 py-2.5 text-xs text-[#B42D24] dark:text-[#FFA29B]">
              {error}
            </div>
          )}

          {step === 1 ? (
            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <UserAvatar
                  displayName={user.displayName}
                  avatarPreset={avatarPreset}
                  avatarDataUrl={avatarDataUrl}
                  verified={user.emailVerified}
                  size="xl"
                  showVerifiedDot
                />
                <div className="space-y-2 flex-1">
                  <p className="text-xs font-medium text-[#1A1C22] dark:text-[#F3EEE5]">
                    Choose a curated palette or upload a photo
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {CURATED_AVATAR_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setAvatarPreset(preset.id);
                          setAvatarDataUrl(null);
                        }}
                        title={preset.label}
                        className={`w-7 h-7 rounded-full border-2 transition-transform ${
                          !avatarDataUrl && avatarPreset === preset.id
                            ? 'border-white scale-110 ring-2 ring-[#FF6B61]'
                            : 'border-transparent opacity-85 hover:opacity-100'
                        }`}
                        style={{
                          background: `linear-gradient(135deg, ${preset.bgFrom}, ${preset.bgTo})`,
                        }}
                      />
                    ))}
                  </div>
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C9382F] dark:text-[#D9B779] cursor-pointer hover:underline">
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Upload PNG / JPEG / WebP (max 350 KB)</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleAvatarFileChange}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#3A3E4A] dark:text-[#D5D1C8]">
                  CineScope username
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-[#858B96]">
                    @
                  </span>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    data-testid="onboarding-username-input"
                    className="w-full min-h-[42px] pl-8 pr-3.5 rounded-xl bg-white dark:bg-[#15171C] border border-[#DDD9CE] dark:border-[#333946] text-sm text-[#1A1C22] dark:text-[#F3EEE5]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#3A3E4A] dark:text-[#D5D1C8]">
                    Home city
                  </label>
                  <select
                    value={city}
                    onChange={(e) => setCity(e.target.value as CityName)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#15171C] border border-[#DDD9CE] dark:border-[#333946] text-sm text-[#1A1C22] dark:text-[#F3EEE5]"
                  >
                    {CITIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#3A3E4A] dark:text-[#D5D1C8]">
                    Preferred languages
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {LANGUAGES.map((lang) => {
                      const active = languages.includes(lang);
                      return (
                        <button
                          key={lang}
                          type="button"
                          onClick={() => toggleItem(languages, lang, setLanguages)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                            active
                              ? 'bg-[#FF6B61]/18 border-[#FF6B61] text-[#C9382F] dark:text-[#FF867E]'
                              : 'bg-white dark:bg-[#15171C] border-[#DDD9CE] dark:border-[#333946] text-[#4D515E] dark:text-[#B1B4BC]'
                          }`}
                        >
                          {lang}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-[#3A3E4A] dark:text-[#D5D1C8]">
                  Favourite genres
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {GENRES.map((genre) => {
                    const active = genres.includes(genre);
                    return (
                      <button
                        key={genre}
                        type="button"
                        onClick={() => toggleItem(genres, genre, setGenres)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                          active
                            ? 'bg-[#D9B779]/18 border-[#D9B779] text-[#8C6420] dark:text-[#EED39C]'
                            : 'bg-white dark:bg-[#15171C] border-[#DDD9CE] dark:border-[#333946] text-[#4D515E] dark:text-[#B1B4BC]'
                        }`}
                      >
                        {genre}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-medium text-[#3A3E4A] dark:text-[#D5D1C8]">
                  Preferred auditorium formats
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {FORMATS.map((fmt) => {
                    const active = formats.includes(fmt);
                    return (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => toggleItem(formats, fmt, setFormats)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                          active
                            ? 'bg-[#71B8A4]/18 border-[#71B8A4] text-[#286B59] dark:text-[#9FD8C8]'
                            : 'bg-white dark:bg-[#15171C] border-[#DDD9CE] dark:border-[#333946] text-[#4D515E] dark:text-[#B1B4BC]'
                        }`}
                      >
                        {fmt}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-medium text-[#3A3E4A] dark:text-[#D5D1C8]">
                  Favourite cinema chains
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {CHAINS.map((chain) => {
                    const active = chains.includes(chain);
                    return (
                      <button
                        key={chain}
                        type="button"
                        onClick={() => toggleItem(chains, chain, setChains)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                          active
                            ? 'bg-[#8295D8]/18 border-[#8295D8] text-[#3F539A] dark:text-[#B8C5F2]'
                            : 'bg-white dark:bg-[#15171C] border-[#DDD9CE] dark:border-[#333946] text-[#4D515E] dark:text-[#B1B4BC]'
                        }`}
                      >
                        {chain}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-white dark:bg-[#15171C] border border-[#DDD9CE] dark:border-[#333946] text-xs text-[#4D515E] dark:text-[#B1B4BC] cursor-pointer">
                <input
                  type="checkbox"
                  checked={movieReleasesOptIn}
                  onChange={(e) => setMovieReleasesOptIn(e.target.checked)}
                  className="accent-[#FF6B61]"
                />
                <span>Opt in to major release &amp; IMAX premiere alerts (changeable anytime)</span>
              </label>
            </div>
          )}

          <div className="pt-3 border-t border-[#E2DFD7] dark:border-[#2A2F38] flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleSkip}
              data-testid="onboarding-skip-btn"
              className="text-xs font-medium text-[#6A6E7A] dark:text-[#858B96] hover:text-[#1A1C22] dark:hover:text-[#F3EEE5]"
            >
              Skip for now
            </button>

            <div className="flex items-center gap-2">
              {step === 2 && (
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="min-h-[40px] px-4 rounded-xl border border-[#DDD9CE] dark:border-[#333946] text-xs font-semibold text-[#1A1C22] dark:text-[#F3EEE5]"
                >
                  Back
                </button>
              )}
              {step === 1 ? (
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  data-testid="onboarding-next-btn"
                  className="cinema-btn min-h-[40px] px-5 rounded-xl bg-[#FF6B61] hover:bg-[#EC594F] text-white text-xs font-semibold"
                >
                  Next
                </button>
              ) : (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleFinish}
                  data-testid="onboarding-save-btn"
                  className="cinema-btn min-h-[40px] px-5 rounded-xl bg-[#71B8A4] hover:bg-[#82c5b2] text-[#15171C] text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                  <span>{saving ? 'Saving…' : 'Save Preferences'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
