import React, { useMemo, useState } from 'react';
import {
  Award,
  CalendarPlus,
  Check,
  Copy,
  EyeOff,
  Heart,
  Settings,
  Ticket,
} from 'lucide-react';
import type {
  AuditoriumSpec,
  Booking,
  Cinema,
  IngestionSnapshot,
  Movie,
  Show,
  UserProfile,
} from '../../domain/types';
import type { DistrictMovie } from '../../server/districtMcp/types';
import {
  buildBookingCalendarIcs,
  computeCinemaPassport,
} from '../../engine/cinemaPassport';
import { AnimatedCounter } from '../motion/CinemaMotion';
import { CinemaEmptyState } from '../interaction/CinemaFeedback';
import { FavouritesView } from '../FavouritesView';
import { ProfileView } from '../ProfileView';
import { formatINR } from '../../domain/bookingMath';
import { useAuth } from '../../context/AuthContext';
import { UserAvatar } from '../auth/UserAvatar';

interface MyCinemaViewProps {
  profile: UserProfile;
  bookings: Booking[];
  savedMovies: DistrictMovie[];
  auditoriums: AuditoriumSpec[];
  movies: Movie[];
  cinemas: Cinema[];
  shows: Show[];
  ingestionSnapshot: IngestionSnapshot | null;
  onUpdateProfile: (updates: Partial<UserProfile>) => void;
  onTriggerSync: () => Promise<void>;
  onLogout: () => void;
  onCancelBooking: (bookingId: string) => Promise<void>;
  onToggleFavourite: (movie: DistrictMovie) => void;
  onSelectMovie: (movie: DistrictMovie) => void;
  onBrowseHome: () => void;
  onNavigateInternalUrl?: (url: string) => void;
}

type MyCinemaSubTab = 'passport' | 'wallet' | 'favourites' | 'settings';

export const MyCinemaView: React.FC<MyCinemaViewProps> = ({
  profile,
  bookings,
  savedMovies,
  auditoriums,
  movies,
  cinemas,
  shows,
  ingestionSnapshot,
  onUpdateProfile,
  onTriggerSync,
  onLogout,
  onCancelBooking,
  onToggleFavourite,
  onSelectMovie,
  onBrowseHome,
  onNavigateInternalUrl,
}) => {
  const { user, isAuthenticated, openAuthModal } = useAuth();
  const [subTab, setSubTab] = useState<MyCinemaSubTab>('passport');
  const [hideCinemaName, setHideCinemaName] = useState(false);
  const [hideTotals, setHideTotals] = useState(false);
  const [copiedRecap, setCopiedRecap] = useState(false);

  const passport = useMemo(
    () => computeCinemaPassport(bookings, savedMovies.length),
    [bookings, savedMovies.length],
  );

  const confirmedBookings = useMemo(
    () => bookings.filter((b) => b.bookingStatus !== 'CANCELLED'),
    [bookings],
  );

  const handleDownloadIcs = (booking: Booking) => {
    const ics = buildBookingCalendarIcs(booking);
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cinescope-${booking.bookingReference.toLowerCase()}.ics`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleShareRecap = () => {
    const r = passport.currentYearRecap;
    const lines = [
      `CineScope ${r.year} Cinema Story`,
      hideTotals ? 'Cinema Visits: Private' : `Confirmed Visits: ${r.visits}`,
      `Formats: ${r.formatsExperienced.length > 0 ? r.formatsExperienced.join(', ') : 'None yet'}`,
      hideCinemaName
        ? 'Favourite Cinema: Hidden'
        : `Favourite Cinema: ${r.favouriteCinema || 'Exploring'}`,
      `Milestones Unlocked: ${r.unlockedMilestones}`,
    ];
    navigator.clipboard?.writeText(lines.join('\n')).catch(() => {});
    setCopiedRecap(true);
    window.setTimeout(() => setCopiedRecap(false), 2200);
  };

  return (
    <div className="space-y-6 pb-14 cinema-frame-enter" data-testid="my-cinema-view">
      {/* Header + Sub-Navigation Pills */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <UserAvatar
            displayName={user?.displayName || profile.name}
            avatarPreset={user?.avatarPreset || 'cinema_coral'}
            avatarDataUrl={user?.avatarDataUrl}
            verified={Boolean(user?.emailVerified)}
            size="md"
            showVerifiedDot={isAuthenticated}
          />
          <div className="space-y-0.5">
            <p className="text-[11px] font-mono uppercase tracking-[0.22em] text-[#E55A50] dark:text-[#D9B779] font-semibold">
              My Cinema · {user ? `${user.displayName} (@${user.username})` : profile.name}
            </p>
            <h1 className="font-display text-2xl sm:text-4xl font-semibold text-zinc-900 dark:text-[#F3EEE5]">
              {subTab === 'wallet'
                ? 'Your Tickets. One Place.'
                : subTab === 'favourites'
                  ? 'Saved For The Big Screen.'
                  : subTab === 'settings'
                    ? 'Account & Preferences.'
                    : 'Your Cinema Story.'}
            </h1>
          </div>
        </div>

        <div
          className="inline-flex flex-wrap gap-1.5 p-1 rounded-xl bg-zinc-100 dark:bg-[#1C1F25] border border-zinc-200 dark:border-[#333946]"
          role="tablist"
          aria-label="My Cinema sections"
        >
          {(
            [
              { id: 'passport', label: 'Passport', icon: Award },
              { id: 'wallet', label: `Ticket Wallet (${confirmedBookings.length})`, icon: Ticket },
              { id: 'favourites', label: `Saved (${savedMovies.length})`, icon: Heart },
              { id: 'settings', label: 'Profile', icon: Settings },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`my-cinema-tab-${t.id}`}
                onClick={() => setSubTab(t.id)}
                className={`relative min-h-[36px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  active
                    ? 'bg-[#FF6B61] text-white shadow-xs'
                    : 'text-zinc-600 dark:text-[#B1B4BC] hover:text-zinc-900 dark:hover:text-[#F3EEE5]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Guest Conversion Banner or Unverified Reminder */}
      {!isAuthenticated && subTab !== 'settings' && (
        <div
          data-testid="my-cinema-guest-banner"
          className="rounded-2xl bg-[#D9B779]/10 border border-[#D9B779]/35 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
        >
          <p className="text-[#4D515E] dark:text-[#EED39C]">
            You&apos;re browsing as a guest. Create a CineScope account to keep your watchlist,
            cinema passport, and preferences synced permanently.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openAuthModal({ mode: 'signup' })}
              className="min-h-[34px] px-3.5 rounded-lg bg-[#FF6B61] text-white font-semibold"
            >
              Create Account
            </button>
            <button
              type="button"
              onClick={() => openAuthModal({ mode: 'signin' })}
              className="min-h-[34px] px-3 rounded-lg bg-white dark:bg-[#242831] border border-[#DDD9CE] dark:border-[#333946] text-[#1A1C22] dark:text-[#F3EEE5] font-semibold"
            >
              Sign In
            </button>
          </div>
        </div>
      )}

      {isAuthenticated && user && !user.emailVerified && subTab !== 'settings' && (
        <div
          data-testid="my-cinema-unverified-banner"
          className="rounded-2xl bg-[#71B8A4]/12 border border-[#71B8A4]/35 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
        >
          <p className="text-[#236352] dark:text-[#9FD8C8]">
            Verify <strong>{user.email}</strong> to secure your CineScope account.
          </p>
          <button
            type="button"
            onClick={() => setSubTab('settings')}
            className="min-h-[32px] px-3 rounded-lg bg-[#71B8A4] text-[#15171C] font-semibold"
          >
            Verify in Settings
          </button>
        </div>
      )}

      {/* 1. CINEMA PASSPORT + YEARLY RECAP */}
      {subTab === 'passport' && (
        <div className="space-y-6" data-testid="cinema-passport-section">
          {/* Animated Stat Counters (Strictly Confirmed Visits Only) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            {[
              { label: 'Confirmed Visits', value: passport.confirmedVisits, color: '#FF6B61' },
              { label: 'Unique Films', value: passport.uniqueMoviesCount, color: '#D9B779' },
              { label: 'Cinemas Explored', value: passport.uniqueCinemasCount, color: '#71B8A4' },
              { label: 'Saved Watchlist', value: savedMovies.length, color: '#8295D8' },
            ].map((stat, idx) => (
              <div
                key={stat.label}
                style={{ ['--stagger-delay' as string]: `${idx * 45}ms` }}
                className="cinema-card-hover cinema-stagger-item rounded-2xl bg-white dark:bg-[#242831] border border-zinc-200 dark:border-[#333946] p-5 space-y-1"
              >
                <div
                  className="font-mono text-3xl font-bold"
                  style={{ color: stat.color }}
                >
                  <AnimatedCounter value={stat.value} />
                </div>
                <div className="text-xs text-zinc-600 dark:text-[#B1B4BC]">{stat.label}</div>
              </div>
            ))}
          </div>

          <p className="text-xs text-zinc-500 dark:text-[#858B96]">
            Cinema Passport counts only confirmed, non-cancelled bookings. Unconfirmed seat
            inspections are never counted as theatre visits.
          </p>

          {/* Milestones Grid */}
          <section className="rounded-2xl bg-white dark:bg-[#242831] border border-zinc-200 dark:border-[#333946] p-5 space-y-4">
            <h2 className="font-display text-lg font-semibold text-zinc-900 dark:text-[#F3EEE5]">
              Cinema Milestones
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {passport.milestones.map((ms, idx) => (
                <div
                  key={ms.id}
                  style={{ ['--stagger-delay' as string]: `${Math.min(idx * 40, 220)}ms` }}
                  className={`cinema-card-hover cinema-stagger-item rounded-xl p-4 border space-y-1.5 transition-colors ${
                    ms.achieved
                      ? 'bg-[#D9B779]/12 border-[#D9B779]/60'
                      : 'bg-zinc-50 dark:bg-[#1C1F25] border-zinc-200 dark:border-[#333946]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-zinc-900 dark:text-[#F3EEE5]">
                      {ms.title}
                    </span>
                    <span
                      className={`text-[10px] font-mono px-2 py-0.5 rounded ${
                        ms.achieved
                          ? 'bg-[#D9B779] text-[#15171C] font-semibold'
                          : 'bg-zinc-200 dark:bg-[#2A2F38] text-zinc-600 dark:text-[#B1B4BC]'
                      }`}
                    >
                      {ms.achieved ? 'Unlocked' : ms.progressText}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-600 dark:text-[#B1B4BC]">{ms.description}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Shareable Yearly Cinema Recap with Privacy Controls */}
          <section
            data-testid="yearly-cinema-recap"
            className="rounded-2xl bg-[#1C1F25] border border-[#D9B779]/40 p-6 text-[#F3EEE5] space-y-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-mono uppercase tracking-[0.22em] text-[#D9B779]">
                  {passport.currentYearRecap.year} Yearly Cinema Recap
                </p>
                <h2 className="font-display text-2xl font-semibold mt-1">
                  {profile.name}&apos;s Year at the Movies
                </h2>
              </div>

              <button
                type="button"
                onClick={handleShareRecap}
                className="cinema-btn min-h-[38px] px-4 rounded-xl bg-[#D9B779] hover:bg-[#e5c57f] text-[#15171C] text-xs font-semibold inline-flex items-center gap-1.5"
              >
                {copiedRecap ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedRecap ? 'Recap Copied' : 'Copy Shareable Recap'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl bg-[#242831] border border-[#333946] p-3.5">
                <div className="text-[#B1B4BC]">Confirmed Screenings</div>
                <div className="font-mono text-lg font-bold text-[#D9B779] mt-1">
                  {hideTotals ? 'Hidden' : passport.currentYearRecap.visits}
                </div>
              </div>
              <div className="rounded-xl bg-[#242831] border border-[#333946] p-3.5">
                <div className="text-[#B1B4BC]">Most Visited Venue</div>
                <div className="font-semibold text-[#F3EEE5] mt-1 truncate">
                  {hideCinemaName
                    ? 'Hidden'
                    : passport.currentYearRecap.favouriteCinema || 'No visits logged yet'}
                </div>
              </div>
              <div className="rounded-xl bg-[#242831] border border-[#333946] p-3.5">
                <div className="text-[#B1B4BC]">Formats Experienced</div>
                <div className="font-mono text-sm text-[#F3EEE5] mt-1 truncate">
                  {passport.currentYearRecap.formatsExperienced.length > 0
                    ? passport.currentYearRecap.formatsExperienced.join(' · ')
                    : 'None yet'}
                </div>
              </div>
            </div>

            {/* Privacy Toggles */}
            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-[#B1B4BC]">
              <span className="inline-flex items-center gap-1 text-[#D9B779]">
                <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                Privacy Controls:
              </span>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hideCinemaName}
                  onChange={(e) => setHideCinemaName(e.target.checked)}
                />
                <span>Hide venue name</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hideTotals}
                  onChange={(e) => setHideTotals(e.target.checked)}
                />
                <span>Hide visit count</span>
              </label>
            </div>
          </section>
        </div>
      )}

      {/* 2. SMART TICKET WALLET */}
      {subTab === 'wallet' && (
        <section className="space-y-4" data-testid="smart-ticket-wallet">
          {confirmedBookings.length === 0 ? (
            <CinemaEmptyState
              icon="ticket"
              title="No Confirmed Tickets Yet"
              description="Only genuine confirmed bookings appear in your Smart Ticket Wallet. CineScope never generates fake booking references or fabricated QR codes."
              primaryActionLabel="Explore Now Showing"
              onPrimaryAction={onBrowseHome}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {confirmedBookings.map((b) => (
                <article
                  key={b.id}
                  className="cinema-ticket-stub cinema-card-hover rounded-2xl bg-white dark:bg-[#242831] border border-zinc-200 dark:border-[#333946] p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-mono uppercase tracking-wider text-[#65B995] font-semibold">
                        {b.bookingStatus} · Ref {b.bookingReference}
                      </span>
                      <h3 className="font-display text-lg font-semibold text-zinc-900 dark:text-[#F3EEE5]">
                        {b.movieTitle}
                      </h3>
                      <p className="text-xs text-zinc-500 dark:text-[#B1B4BC]">
                        {b.cinemaName} · {b.auditoriumName}
                      </p>
                    </div>
                    <span className="font-mono text-sm font-semibold text-[#D9B779]">
                      {formatINR(b.priceBreakdown.totalAmount)}
                    </span>
                  </div>

                  <div className="text-xs font-mono text-zinc-700 dark:text-[#F3EEE5]/85 flex flex-wrap gap-x-3 gap-y-1">
                    <span>{b.date}</span>
                    <span>· {b.startTime}</span>
                    <span>· {b.format}</span>
                    <span>· Seats: {b.seatIds.join(', ')}</span>
                  </div>

                  <div className="pt-2 border-t border-zinc-200 dark:border-[#333946] flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleDownloadIcs(b)}
                      className="cinema-btn min-h-[34px] px-3 rounded-lg bg-zinc-100 dark:bg-[#2A2F38] border border-zinc-200 dark:border-[#3A4150] text-xs font-medium text-zinc-800 dark:text-[#F3EEE5] inline-flex items-center gap-1.5 hover:border-[#D9B779]/55"
                    >
                      <CalendarPlus className="w-3.5 h-3.5 text-[#D9B779]" aria-hidden="true" />
                      <span>Export Calendar (.ics)</span>
                    </button>

                    {b.bookingStatus === 'UPCOMING' && (
                      <button
                        type="button"
                        onClick={() => void onCancelBooking(b.id)}
                        className="min-h-[34px] px-3 rounded-lg text-xs text-[#E87878] hover:bg-[#E87878]/10"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 3. SAVED FAVOURITES */}
      {subTab === 'favourites' && (
        <FavouritesView
          savedMovies={savedMovies}
          onToggleFavourite={onToggleFavourite}
          onSelectMovie={onSelectMovie}
          onBrowseHome={onBrowseHome}
        />
      )}

      {/* 4. PROFILE & SETTINGS */}
      {subTab === 'settings' && (
        <ProfileView
          profile={profile}
          auditoriums={auditoriums}
          movies={movies}
          cinemas={cinemas}
          shows={shows}
          ingestionSnapshot={ingestionSnapshot}
          bookingCount={confirmedBookings.length}
          favouriteCount={savedMovies.length}
          onUpdateProfile={onUpdateProfile}
          onTriggerSync={onTriggerSync}
          onLogout={onLogout}
          onOpenBookings={() => setSubTab('wallet')}
          onOpenFavourites={() => setSubTab('favourites')}
          onNavigateInternalUrl={onNavigateInternalUrl}
        />
      )}
    </div>
  );
};
