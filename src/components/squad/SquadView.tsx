import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Film,
  Plus,
  Search,
  Sparkles,
  ThumbsUp,
  Ticket,
  Users,
} from 'lucide-react';
import type { CityName } from '../../domain/types';
import type {
  DistrictMovie,
  DistrictSeatMapResult,
  DistrictShowtimesResult,
} from '../../server/districtMcp/types';
import {
  createSquadSessionApi,
  discoverDistrictMovies,
  fetchDistrictMovieShowtimes,
  fetchDistrictSeatAvailability,
  fetchSquadSessionApi,
  joinSquadSessionApi,
  suggestSquadMovieApi,
  suggestSquadShowtimeApi,
  voteSquadMovieApi,
  voteSquadShowtimeApi,
  type ClientSquadParticipant,
  type ClientSquadSession,
  type ClientSquadShowtimeSuggestion,
} from '../../services/providers';
import { buildDistrictSeatLayout } from '../../engine/districtSeatLayout';
import {
  findAdjacentSeatsForGroup,
  type AdjacentGroupOption,
} from '../../engine/seatSense';
import { formatINR } from '../../domain/bookingMath';
import { PosterImage } from '../common/CineScopeLogo';
import type { SeatBookingShowtimeContext } from '../booking/SeatBookingPage';

interface SquadViewProps {
  city: CityName;
  defaultUserName: string;
  initialSquadCode?: string | null;
  knownMovies: DistrictMovie[];
  onOpenShowtimeSeats: (
    ctx: SeatBookingShowtimeContext,
    initialViewMode?: '2d' | '3d',
    verifiedSeatMap?: DistrictSeatMapResult | null,
  ) => void;
}

const SQUAD_MEM_KEY_PREFIX = 'cinescope_squad_member_';

export const SquadView: React.FC<SquadViewProps> = ({
  city,
  defaultUserName,
  initialSquadCode,
  knownMovies,
  onOpenShowtimeSeats,
}) => {
  const [hostName, setHostName] = useState(defaultUserName || 'Cinema Host');
  const [sessionTitle, setSessionTitle] = useState(`${city} Movie Night`);
  const [joinCodeInput, setJoinCodeInput] = useState(
    (initialSquadCode ?? '').trim().toUpperCase(),
  );
  const [joinNameInput, setJoinNameInput] = useState(defaultUserName || '');

  const [session, setSession] = useState<ClientSquadSession | null>(null);
  const [me, setMe] = useState<ClientSquadParticipant | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedLabel, setCopiedLabel] = useState<string | null>(null);

  // Live city movies & showtimes for suggestions
  const [cityMovies, setCityMovies] = useState<DistrictMovie[]>(knownMovies);
  const [selectedMovieForShowtimes, setSelectedMovieForShowtimes] = useState<string | null>(null);
  const [showtimesData, setShowtimesData] = useState<DistrictShowtimesResult | null>(null);
  const [loadingShowtimes, setLoadingShowtimes] = useState(false);

  // Adjacent Group Seat Finder state
  const [groupSize, setGroupSize] = useState<number>(3);
  const [checkingSeatsForId, setCheckingSeatsForId] = useState<string | null>(null);
  const [adjacentResult, setAdjacentResult] = useState<{
    showtime: ClientSquadShowtimeSuggestion;
    seatMap: DistrictSeatMapResult;
    options: AdjacentGroupOption[];
    maxAllowed: number;
  } | null>(null);

  useEffect(() => {
    setSessionTitle(`${city} Movie Night`);
  }, [city]);

  // Ensure live movies are available for Squad suggestions
  useEffect(() => {
    if (knownMovies.length > 0) {
      setCityMovies(knownMovies);
      return;
    }
    let active = true;
    discoverDistrictMovies({ city })
      .then((res) => {
        if (active) setCityMovies(res.movies);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [city, knownMovies.length]);

  // Auto-load Squad session if arrived via ?squad=CODE
  useEffect(() => {
    const code = (initialSquadCode ?? '').trim().toUpperCase();
    if (!code || session?.code === code) return;
    fetchSquadSessionApi(code)
      .then(({ session: loaded }) => {
        setSession(loaded);
        try {
          const saved = sessionStorage.getItem(`${SQUAD_MEM_KEY_PREFIX}${code}`);
          if (saved) {
            const parsed = JSON.parse(saved) as ClientSquadParticipant;
            if (loaded.participants.some((p) => p.id === parsed.id)) {
              setMe(parsed);
            }
          }
        } catch {
          // ignore
        }
      })
      .catch(() => {
        setError(`Squad code "${code}" was not found or has expired.`);
      });
  }, [initialSquadCode]);

  // Real-time Server-Sent Events (SSE) subscription for live Squad updates
  useEffect(() => {
    if (!session?.code) return;
    const source = new EventSource(
      `/api/squad/sessions/${encodeURIComponent(session.code)}/stream`,
    );
    const onSquadUpdate = (evt: MessageEvent) => {
      try {
        const updated = JSON.parse(evt.data) as ClientSquadSession;
        setSession(updated);
      } catch {
        // ignore malformed frames
      }
    };
    source.addEventListener('squad', onSquadUpdate);
    return () => {
      source.removeEventListener('squad', onSquadUpdate);
      source.close();
    };
  }, [session?.code]);

  const rememberMember = (code: string, participant: ClientSquadParticipant) => {
    setMe(participant);
    try {
      sessionStorage.setItem(`${SQUAD_MEM_KEY_PREFIX}${code}`, JSON.stringify(participant));
    } catch {
      // ignore
    }
  };

  const handleCreateSquad = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await createSquadSessionApi({
        hostName: hostName.trim() || 'Cinema Host',
        city,
        title: sessionTitle.trim() || `${city} Movie Night`,
      });
      setSession(res.session);
      rememberMember(res.session.code, res.participant);
      setGroupSize(Math.max(2, res.session.participants.length + 1));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create Squad.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinSquad = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = joinCodeInput.trim().toUpperCase();
    if (!code) return;
    setBusy(true);
    setError(null);
    try {
      const res = await joinSquadSessionApi(code, joinNameInput.trim() || 'Guest Friend');
      setSession(res.session);
      rememberMember(res.session.code, res.participant);
      setGroupSize(Math.max(2, res.session.participants.length));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to join Squad.');
    } finally {
      setBusy(false);
    }
  };

  const copyText = (text: string, label: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedLabel(label);
    window.setTimeout(() => setCopiedLabel(null), 2000);
  };

  const handleSuggestMovie = async (movie: DistrictMovie) => {
    if (!session || !me) return;
    setError(null);
    try {
      const res = await suggestSquadMovieApi(session.code, {
        participantId: me.id,
        movieId: movie.districtMovieId,
        title: movie.title,
        posterUrl: movie.posterUrl,
        languages: movie.languages,
        genres: movie.genres,
      });
      setSession(res.session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to suggest movie.');
    }
  };

  const handleVoteMovie = async (movieId: string) => {
    if (!session || !me) return;
    setError(null);
    try {
      const res = await voteSquadMovieApi(session.code, me.id, movieId);
      setSession(res.session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to vote.');
    }
  };

  const loadShowtimesForMovie = async (movieId: string) => {
    if (!session) return;
    setSelectedMovieForShowtimes(movieId);
    setLoadingShowtimes(true);
    try {
      const res = await fetchDistrictMovieShowtimes({ movieId, city: session.city });
      setShowtimesData(res);
    } catch {
      setShowtimesData(null);
    } finally {
      setLoadingShowtimes(false);
    }
  };

  const handleAddShowtime = async (
    movieId: string,
    movieTitle: string,
    moviePosterUrl: string | null,
    cinemaId: string,
    cinemaName: string,
    cinemaLocality: string | null,
    show: DistrictShowtimesResult['cinemas'][number]['shows'][number],
  ) => {
    if (!session || !me) return;
    setError(null);
    try {
      const res = await suggestSquadShowtimeApi(session.code, me.id, {
        showtimeId: show.districtShowId,
        cinemaId,
        cinemaName,
        cinemaLocality,
        movieId,
        movieTitle,
        moviePosterUrl,
        screenName: show.auditoriumName || show.physicalScreenNumber || 'Screen',
        date: show.date,
        startTime12: show.startTime12,
        startTime24: show.startTime24,
        language: show.language,
        format: show.format,
        minPrice: show.minPrice,
      });
      setSession(res.session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add showtime.');
    }
  };

  const handleVoteShowtime = async (showtimeId: string) => {
    if (!session || !me) return;
    setError(null);
    try {
      const res = await voteSquadShowtimeApi(session.code, me.id, showtimeId);
      setSession(res.session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to vote on showtime.');
    }
  };

  const handleFindAdjacentGroupSeats = async (st: ClientSquadShowtimeSuggestion) => {
    setCheckingSeatsForId(st.showtimeId);
    setError(null);
    try {
      const seatRes = await fetchDistrictSeatAvailability({
        cinemaId: st.cinemaId,
        sessionId: st.showtimeId,
      });
      const layout = buildDistrictSeatLayout(seatRes, {
        cinemaName: st.cinemaName,
        screenName: st.screenName,
        format: st.format,
      });
      const found = findAdjacentSeatsForGroup(layout, groupSize);
      setAdjacentResult({
        showtime: st,
        seatMap: seatRes,
        options: found.options,
        maxAllowed: found.maxAllowedByProvider,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Live seat inventory unavailable for this showtime.',
      );
    } finally {
      setCheckingSeatsForId(null);
    }
  };

  const sortedMovieSuggestions = useMemo(
    () =>
      [...(session?.movieSuggestions ?? [])].sort((a, b) => b.votes.length - a.votes.length),
    [session?.movieSuggestions],
  );

  const sortedShowtimeSuggestions = useMemo(
    () =>
      [...(session?.showtimeSuggestions ?? [])].sort((a, b) => b.votes.length - a.votes.length),
    [session?.showtimeSuggestions],
  );

  const shareUrl =
    session && typeof window !== 'undefined'
      ? `${window.location.origin}/squad?squad=${encodeURIComponent(session.code)}`
      : '';

  return (
    <div className="space-y-6 pb-14 cinema-frame-enter" data-testid="squad-view">
      {/* Header */}
      <section className="space-y-1.5">
        <p className="text-[11px] font-mono uppercase tracking-[0.22em] text-[#E55A50] dark:text-[#D9B779] font-semibold inline-flex items-center gap-1.5">
          <Users className="w-3.5 h-3.5" aria-hidden="true" />
          <span>CineScope Squad · Live Group Planning</span>
        </p>
        <h1 className="font-display text-2xl sm:text-4xl font-semibold text-zinc-900 dark:text-[#F3EEE5]">
          Movie Nights Are Better Together.
        </h1>
        <p className="text-sm text-zinc-600 dark:text-[#B1B4BC] max-w-2xl">
          Create a live Squad room, share a 6-character code, vote on films and showtimes in real
          time, and locate adjacent seats together from live auditorium inventory.
        </p>
      </section>

      {error && (
        <div
          role="alert"
          className="px-4 py-3 rounded-xl bg-[#E87878]/15 border border-[#E87878]/45 text-xs text-zinc-900 dark:text-[#F3EEE5]"
        >
          {error}
        </div>
      )}

      {/* Entry Screen: Create OR Join Squad */}
      {!session ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <form
            onSubmit={handleCreateSquad}
            data-testid="squad-create-form"
            className="cinema-card-hover rounded-2xl bg-white dark:bg-[#242831] border border-zinc-200 dark:border-[#333946] p-5 sm:p-6 space-y-4"
          >
            <div className="space-y-1">
              <h2 className="font-display text-xl font-semibold text-zinc-900 dark:text-[#F3EEE5]">
                Start a New Squad
              </h2>
              <p className="text-xs text-zinc-500 dark:text-[#B1B4BC]">
                Generates a live 24-hour room with a shareable invite link for {city}.
              </p>
            </div>

            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-zinc-700 dark:text-[#F3EEE5]/85">
                  Your Display Name
                </span>
                <input
                  type="text"
                  required
                  maxLength={40}
                  value={hostName}
                  onChange={(e) => setHostName(e.target.value)}
                  data-testid="squad-host-name-input"
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-zinc-50 dark:bg-[#1C1F25] border border-zinc-200 dark:border-[#333946] text-sm text-zinc-900 dark:text-[#F3EEE5] focus:outline-none focus:border-[#FF6B61] focus:ring-2 focus:ring-[#FF6B61]/20"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-zinc-700 dark:text-[#F3EEE5]/85">
                  Movie Night Title
                </span>
                <input
                  type="text"
                  maxLength={60}
                  value={sessionTitle}
                  onChange={(e) => setSessionTitle(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-zinc-50 dark:bg-[#1C1F25] border border-zinc-200 dark:border-[#333946] text-sm text-zinc-900 dark:text-[#F3EEE5] focus:outline-none focus:border-[#FF6B61] focus:ring-2 focus:ring-[#FF6B61]/20"
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={busy}
              data-testid="squad-create-submit"
              className="cinema-btn cinema-cta-sweep w-full min-h-[44px] rounded-xl bg-[#FF6B61] hover:bg-[#EC594F] text-white text-sm font-semibold transition-colors disabled:opacity-50"
            >
              {busy ? 'Creating Squad…' : 'Create Live Squad'}
            </button>
          </form>

          <form
            onSubmit={handleJoinSquad}
            data-testid="squad-join-form"
            className="cinema-card-hover rounded-2xl bg-white dark:bg-[#242831] border border-zinc-200 dark:border-[#333946] p-5 sm:p-6 space-y-4"
          >
            <div className="space-y-1">
              <h2 className="font-display text-xl font-semibold text-zinc-900 dark:text-[#F3EEE5]">
                Join an Existing Squad
              </h2>
              <p className="text-xs text-zinc-500 dark:text-[#B1B4BC]">
                Enter the 6-character code shared by your friend.
              </p>
            </div>

            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-zinc-700 dark:text-[#F3EEE5]/85">
                  Squad Code
                </span>
                <input
                  type="text"
                  required
                  maxLength={6}
                  placeholder="e.g. K7M9P2"
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                  data-testid="squad-join-code-input"
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-zinc-50 dark:bg-[#1C1F25] border border-zinc-200 dark:border-[#333946] font-mono uppercase tracking-[0.2em] text-sm text-zinc-900 dark:text-[#F3EEE5] focus:outline-none focus:border-[#D9B779]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-zinc-700 dark:text-[#F3EEE5]/85">
                  Your Name
                </span>
                <input
                  type="text"
                  required
                  maxLength={40}
                  value={joinNameInput}
                  onChange={(e) => setJoinNameInput(e.target.value)}
                  data-testid="squad-join-name-input"
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-zinc-50 dark:bg-[#1C1F25] border border-zinc-200 dark:border-[#333946] text-sm text-zinc-900 dark:text-[#F3EEE5] focus:outline-none focus:border-[#D9B779]"
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={busy}
              data-testid="squad-join-submit"
              className="cinema-btn w-full min-h-[44px] rounded-xl bg-zinc-900 dark:bg-[#D9B779] hover:opacity-90 text-white dark:text-[#15171C] text-sm font-semibold transition-opacity disabled:opacity-50"
            >
              Join Squad
            </button>
          </form>
        </div>
      ) : (
        /* Active Real-Time Squad Workspace */
        <div className="space-y-6" data-testid="squad-active-room">
          {/* Top Room Banner + Invite Code + Participants */}
          <section className="rounded-2xl bg-white dark:bg-[#242831] border border-[#D9B779]/40 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-[11px] font-mono text-[#65B995]">
                  <span className="w-2 h-2 rounded-full bg-[#65B995]" aria-hidden="true" />
                  <span>LIVE SYNCED ROOM · {session.city.toUpperCase()}</span>
                </div>
                <h2 className="font-display text-2xl font-semibold text-zinc-900 dark:text-[#F3EEE5]">
                  {session.title}
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div
                  data-testid="squad-room-code"
                  className="px-3.5 py-2 rounded-xl bg-[#15171C] border border-[#D9B779]/55 font-mono text-sm font-bold tracking-[0.22em] text-[#D9B779]"
                >
                  {session.code}
                </div>
                <button
                  type="button"
                  onClick={() => copyText(shareUrl, 'Link copied')}
                  className="cinema-btn min-h-[38px] px-3.5 rounded-xl bg-zinc-100 dark:bg-[#2A2F38] border border-zinc-200 dark:border-[#3A4150] text-xs font-medium text-zinc-800 dark:text-[#F3EEE5] inline-flex items-center gap-1.5 hover:border-[#D9B779]/55"
                >
                  {copiedLabel ? <Check className="w-3.5 h-3.5 text-[#65B995]" /> : <Copy className="w-3.5 h-3.5 text-[#D9B779]" />}
                  <span>{copiedLabel || 'Copy Invite Link'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSession(null);
                    setMe(null);
                    setAdjacentResult(null);
                  }}
                  className="min-h-[38px] px-3 rounded-xl text-xs text-zinc-500 dark:text-[#B1B4BC] hover:text-zinc-900 dark:hover:text-[#F3EEE5]"
                >
                  Leave Room
                </button>
              </div>
            </div>

            {/* If opened via link and not yet joined as participant, prompt quick join */}
            {!me && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await joinSquadSessionApi(
                    session.code,
                    joinNameInput.trim() || 'Guest Friend',
                  );
                  setSession(res.session);
                  rememberMember(res.session.code, res.participant);
                }}
                className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-[#D9B779]/10 border border-[#D9B779]/35"
              >
                <input
                  type="text"
                  required
                  placeholder="Enter your name to vote…"
                  value={joinNameInput}
                  onChange={(e) => setJoinNameInput(e.target.value)}
                  className="flex-1 min-w-[180px] min-h-[38px] px-3 rounded-lg bg-white dark:bg-[#1C1F25] border border-zinc-200 dark:border-[#333946] text-xs text-zinc-900 dark:text-[#F3EEE5]"
                />
                <button
                  type="submit"
                  className="cinema-btn min-h-[38px] px-4 rounded-lg bg-[#FF6B61] hover:bg-[#EC594F] text-white text-xs font-semibold"
                >
                  Join to Vote
                </button>
              </form>
            )}

            {/* Participants Roster */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-zinc-500 dark:text-[#B1B4BC]">
                Squad ({session.participants.length}):
              </span>
              {session.participants.map((p) => (
                <span
                  key={p.id}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium border ${
                    p.id === me?.id
                      ? 'bg-[#D9B779]/18 border-[#D9B779] text-zinc-900 dark:text-[#D9B779]'
                      : 'bg-zinc-100 dark:bg-[#2A2F38] border-zinc-200 dark:border-[#3A4150] text-zinc-800 dark:text-[#F3EEE5]'
                  }`}
                >
                  {p.name}
                  {p.isHost ? ' · Host' : ''}
                </span>
              ))}
            </div>
          </section>

          {/* Step 1 & 2: Movie Voting + Showtime Voting */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Movie Shortlist & Live Voting */}
            <section className="rounded-2xl bg-white dark:bg-[#242831] border border-zinc-200 dark:border-[#333946] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-lg font-semibold text-zinc-900 dark:text-[#F3EEE5] inline-flex items-center gap-2">
                  <Film className="w-4 h-4 text-[#D9B779]" aria-hidden="true" />
                  <span>1. Vote on Movies</span>
                </h3>
                <span className="text-xs font-mono text-zinc-500 dark:text-[#858B96]">
                  {sortedMovieSuggestions.length} shortlisted
                </span>
              </div>

              {sortedMovieSuggestions.length > 0 ? (
                <div className="space-y-2.5">
                  {sortedMovieSuggestions.map((m) => {
                    const voted = Boolean(me && m.votes.includes(me.id));
                    return (
                      <div
                        key={m.movieId}
                        data-testid={`squad-movie-item-${m.movieId}`}
                        className="p-3 rounded-xl bg-zinc-50 dark:bg-[#1C1F25] border border-zinc-200 dark:border-[#333946] flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-14 rounded-lg overflow-hidden bg-[#2A2F38] shrink-0">
                            <PosterImage
                              src={m.posterUrl || ''}
                              alt={m.title}
                              title={m.title}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-zinc-900 dark:text-[#F3EEE5] truncate">
                              {m.title}
                            </div>
                            <div className="text-[11px] text-zinc-500 dark:text-[#B1B4BC]">
                              Suggested by {m.suggestedBy}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={!me}
                            onClick={() => void handleVoteMovie(m.movieId)}
                            data-testid={`squad-vote-movie-${m.movieId}`}
                            className={`cinema-btn min-h-[34px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors ${
                              voted
                                ? 'bg-[#D9B779] border-[#D9B779] text-[#15171C]'
                                : 'bg-white dark:bg-[#2A2F38] border-zinc-200 dark:border-[#3A4150] text-zinc-800 dark:text-[#F3EEE5]'
                            }`}
                          >
                            <ThumbsUp className="w-3.5 h-3.5" aria-hidden="true" />
                            <span className="font-mono tabular-nums">{m.votes.length}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void loadShowtimesForMovie(m.movieId)}
                            className="cinema-btn min-h-[34px] px-2.5 rounded-lg bg-[#FF6B61] hover:bg-[#EC594F] text-white text-[11px] font-semibold"
                          >
                            Showtimes
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-zinc-500 dark:text-[#B1B4BC]">
                  Pick any live movie in {session.city} below to nominate it for your Squad.
                </p>
              )}

              {/* Quick Live Movie Nominator */}
              {cityMovies.length > 0 && me && (
                <div className="pt-2 border-t border-zinc-200 dark:border-[#333946] space-y-2">
                  <p className="text-[11px] font-mono uppercase tracking-wider text-zinc-500 dark:text-[#858B96]">
                    Add Live Film from {session.city}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {cityMovies.slice(0, 8).map((m) => (
                      <button
                        key={m.districtMovieId}
                        type="button"
                        data-testid={`squad-nominate-${m.districtMovieId}`}
                        onClick={() => void handleSuggestMovie(m)}
                        className="px-2.5 py-1.5 rounded-lg bg-zinc-100 dark:bg-[#2A2F38] hover:border-[#D9B779]/60 border border-zinc-200 dark:border-[#3A4150] text-xs text-zinc-800 dark:text-[#F3EEE5] inline-flex items-center gap-1 transition-colors"
                      >
                        <Plus className="w-3 h-3 text-[#D9B779]" aria-hidden="true" />
                        <span className="truncate max-w-[150px]">{m.title}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Showtime Voting & Adjacent Group Seat Finder */}
            <section className="rounded-2xl bg-white dark:bg-[#242831] border border-zinc-200 dark:border-[#333946] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-lg font-semibold text-zinc-900 dark:text-[#F3EEE5] inline-flex items-center gap-2">
                  <Ticket className="w-4 h-4 text-[#D9B779]" aria-hidden="true" />
                  <span>2. Showtimes &amp; Group Seats</span>
                </h3>
                <div className="inline-flex items-center gap-1.5 text-xs">
                  <span className="text-zinc-500 dark:text-[#B1B4BC]">Group size:</span>
                  <select
                    value={groupSize}
                    onChange={(e) => setGroupSize(Number(e.target.value))}
                    aria-label="Group seat count"
                    className="px-2 py-1 rounded-lg bg-zinc-100 dark:bg-[#1C1F25] border border-zinc-200 dark:border-[#333946] font-mono text-xs text-zinc-900 dark:text-[#F3EEE5]"
                  >
                    {[2, 3, 4, 5, 6].map((n) => (
                      <option key={n} value={n}>
                        {n} seats
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {loadingShowtimes && (
                <p className="text-xs text-zinc-500 dark:text-[#B1B4BC]">Loading live showtimes…</p>
              )}

              {showtimesData && selectedMovieForShowtimes && me && (
                <div className="p-3 rounded-xl bg-zinc-50 dark:bg-[#1C1F25] border border-zinc-200 dark:border-[#333946] space-y-2 max-h-48 overflow-y-auto">
                  <div className="text-[11px] font-mono text-[#D9B779]">
                    Add a showtime for {showtimesData.movieTitle}:
                  </div>
                  {showtimesData.cinemas.slice(0, 4).map((c) => (
                    <div key={c.districtCinemaId} className="space-y-1">
                      <div className="text-xs font-medium text-zinc-800 dark:text-[#F3EEE5]">
                        {c.name}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {c.shows.slice(0, 4).map((s) => {
                          const targetMovie = cityMovies.find(
                            (m) => m.districtMovieId === selectedMovieForShowtimes,
                          );
                          return (
                            <button
                              key={s.districtShowId}
                              type="button"
                              onClick={() =>
                                void handleAddShowtime(
                                  selectedMovieForShowtimes,
                                  showtimesData.movieTitle || targetMovie?.title || 'Selected Film',
                                  targetMovie?.posterUrl ?? null,
                                  c.districtCinemaId,
                                  c.name,
                                  c.locality,
                                  s,
                                )
                              }
                              className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#2A2F38] border border-zinc-200 dark:border-[#3A4150] hover:border-[#FF6B61] font-mono text-[11px] text-zinc-900 dark:text-[#F3EEE5] transition-colors"
                            >
                              + {s.startTime12} ({s.format})
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {sortedShowtimeSuggestions.length === 0 ? (
                <p className="text-xs text-zinc-500 dark:text-[#B1B4BC]">
                  Click “Showtimes” on any shortlisted movie to add times your Squad can vote on.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {sortedShowtimeSuggestions.map((st) => {
                    const voted = Boolean(me && st.votes.includes(me.id));
                    return (
                      <div
                        key={st.showtimeId}
                        className="p-3 rounded-xl bg-zinc-50 dark:bg-[#1C1F25] border border-zinc-200 dark:border-[#333946] space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-zinc-900 dark:text-[#F3EEE5] truncate">
                              {st.movieTitle} · {st.startTime12}
                            </div>
                            <div className="text-[11px] text-zinc-500 dark:text-[#B1B4BC] truncate">
                              {st.cinemaName} · {st.format} · {st.date}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={!me}
                            onClick={() => void handleVoteShowtime(st.showtimeId)}
                            className={`min-h-[30px] px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 border shrink-0 ${
                              voted
                                ? 'bg-[#D9B779] border-[#D9B779] text-[#15171C]'
                                : 'bg-white dark:bg-[#2A2F38] border-zinc-200 dark:border-[#3A4150] text-zinc-800 dark:text-[#F3EEE5]'
                            }`}
                          >
                            <ThumbsUp className="w-3 h-3" />
                            <span className="font-mono">{st.votes.length}</span>
                          </button>
                        </div>

                        <button
                          type="button"
                          disabled={checkingSeatsForId === st.showtimeId}
                          onClick={() => void handleFindAdjacentGroupSeats(st)}
                          className="cinema-btn w-full min-h-[34px] px-3 rounded-lg bg-[#FF6B61] hover:bg-[#EC594F] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                        >
                          <Search className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {checkingSeatsForId === st.showtimeId
                              ? 'Checking Live Auditorium…'
                              : `Find ${groupSize} Adjacent Seats`}
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* Adjacent Group Seat Finder Results -> Handoff to /booking/:showtimeId/seats */}
          {adjacentResult && (
            <section
              data-testid="squad-adjacent-seats-panel"
              className="rounded-2xl bg-white dark:bg-[#242831] border border-[#D9B779]/45 p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#D9B779] inline-flex items-center gap-1">
                    <Sparkles className="w-3 h-3" /> Live Adjacent Group Seats
                  </p>
                  <h3 className="font-display text-lg font-semibold text-zinc-900 dark:text-[#F3EEE5]">
                    {adjacentResult.showtime.movieTitle} at {adjacentResult.showtime.cinemaName} (
                    {adjacentResult.showtime.startTime12})
                  </h3>
                </div>
                <span className="text-xs text-zinc-500 dark:text-[#B1B4BC]">
                  Up to {adjacentResult.maxAllowed} seats per booking
                </span>
              </div>

              {adjacentResult.options.length === 0 ? (
                <p className="text-xs text-zinc-600 dark:text-[#B1B4BC]">
                  No contiguous block of {groupSize} seats is currently open on the same row for
                  this showtime. Try reducing group size or picking another showtime.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {adjacentResult.options.map((opt) => (
                    <div
                      key={`${opt.rowLabel}-${opt.seatIds.join('-')}`}
                      className="rounded-xl p-3.5 bg-zinc-50 dark:bg-[#1C1F25] border border-zinc-200 dark:border-[#333946] flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-zinc-900 dark:text-[#F3EEE5]">
                            Row {opt.rowLabel} · {opt.areaName}
                          </span>
                          <span className="font-mono text-[#D9B779] font-semibold">
                            Score {opt.avgExperienceScore}
                          </span>
                        </div>
                        <div className="font-mono text-xs text-[#65B995]">
                          Seats: {opt.labels.join(', ')}
                        </div>
                        <div className="text-xs font-mono text-zinc-600 dark:text-[#B1B4BC]">
                          Total: {formatINR(opt.totalPrice)}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          const st = adjacentResult.showtime;
                          onOpenShowtimeSeats(
                            {
                              showtimeId: st.showtimeId,
                              cinemaId: st.cinemaId,
                              sessionId: st.showtimeId,
                              movieId: st.movieId,
                              movieTitle: st.movieTitle,
                              moviePosterUrl: st.moviePosterUrl,
                              cinemaName: st.cinemaName,
                              cinemaLocality: st.cinemaLocality,
                              screenName: st.screenName,
                              date: st.date,
                              startTime12: st.startTime12,
                              startTime24: st.startTime24,
                              language: st.language,
                              format: st.format,
                              requestedSeatCount: opt.seatIds.length,
                            },
                            '2d',
                            adjacentResult.seatMap,
                          );
                        }}
                        className="cinema-btn w-full min-h-[36px] rounded-lg bg-[#D9B779] hover:bg-[#e5c57f] text-[#15171C] text-xs font-semibold transition-colors"
                      >
                        Open in Seat Map
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
};
