import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Film,
  Image as ImageIcon,
  MessageSquare,
  Play,
  RefreshCw,
  Send,
  Sparkles,
  Star,
  Trash2,
  Users,
  UtensilsCrossed,
  Video,
  X,
} from 'lucide-react';
import type { CityName } from '../domain/types';
import type {
  DistrictMovie,
  DistrictSeatMapResult,
  DistrictShowtimesResult,
} from '../server/districtMcp/types';
import type { TmdbEnrichmentResult, TmdbPromoVideoItem } from '../server/tmdbEnrichment';
import {
  fetchDistrictMovieDetails,
  fetchDistrictMovieShowtimes,
  fetchDistrictSeatAvailability,
  fetchTmdbEnrichment,
} from '../services/providers';
import {
  evaluateSeatInspectionResult,
  mapSeatInspectionError,
  validateScreeningSelection,
} from '../engine/seatInspection';
import { getMovieAccentPalette } from '../utils/moviePalette';
import { PosterImage } from './common/CineScopeLogo';
import { FloatingCinemaMotifs } from './interaction/FloatingCinemaMotifs';
import { emitParticleDisintegration } from './interaction/CinemaDisintegrationCanvas';
import { ScrollProgressBar, useSubtleParallax } from './interaction/ScrollReveal';
import { useMovieArtworkAccent } from '../utils/artworkAccentExtractor';
import {
  ShowtimeExplorerPanel,
  type UnifiedShowtimeItem,
} from './showtimes/ShowtimeExplorerPanel';
import {
  SeatQuantityModal,
  type SeatQuantityShowSummary,
} from './booking/SeatQuantityModal';
import type { SeatBookingShowtimeContext } from './booking/SeatBookingPage';
import { getTopMoodsForMovie } from '../engine/movieIntelligence';
import { MovieDnaCard } from './discovery/MovieDnaCard';
import { MovieNightPlanner } from './cinemas/MovieNightPlanner';
import {
  BrokenFilmIcon,
  CinemaClockIcon,
  ClapperLoader,
  FilmBackArrowIcon,
  LocationPinIcon,
  ThreeDGlassesIcon,
  TicketHeartIcon,
  TicketStubIcon,
} from './icons/CineScopeIcons';

interface DistrictMovieViewProps {
  movieId: string;
  initialMovie?: DistrictMovie | null;
  city: CityName;
  locality?: string | null;
  lat?: number | null;
  lng?: number | null;
  precise?: boolean;
  isFavourite: boolean;
  onToggleFavourite: (movie: DistrictMovie) => void;
  onBack: () => void;
  onSelectShowtime: (
    ctx: SeatBookingShowtimeContext,
    initialViewMode?: '2d' | '3d',
    verifiedSeatMap?: DistrictSeatMapResult | null,
  ) => void;
  knownMovies?: DistrictMovie[];
  onSelectMovie?: (movie: DistrictMovie) => void;
}

type DetailTab = 'showtimes' | 'media' | 'cast' | 'dna' | 'reviews';

interface UserMovieReview {
  id: string;
  author: string;
  rating: number;
  comment: string;
  createdAt: string;
}

const REVIEWS_STORAGE_PREFIX = 'cinescope_movie_reviews_v1_';

function loadUserReviews(movieId: string): UserMovieReview[] {
  try {
    const raw = localStorage.getItem(`${REVIEWS_STORAGE_PREFIX}${movieId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveUserReviews(movieId: string, reviews: UserMovieReview[]): void {
  try {
    localStorage.setItem(`${REVIEWS_STORAGE_PREFIX}${movieId}`, JSON.stringify(reviews));
  } catch {
    // ignore storage quota errors
  }
}

function formatCurrencyCompact(amount: number | null | undefined): string | null {
  if (typeof amount !== 'number' || amount <= 0) return null;
  if (amount >= 1_000_000_000) return `$${(amount / 1_000_000_000).toFixed(2)}B`;
  if (amount >= 1_000_000) return `$${(amount / 1_000_000).toFixed(1)}M`;
  return `$${amount.toLocaleString('en-US')}`;
}

function formatDateChip(isoDate: string): { top: string; num: string; month: string } {
  const parsed = new Date(`${isoDate}T12:00:00+05:30`);
  if (Number.isNaN(parsed.getTime())) {
    return { top: '', num: isoDate, month: '' };
  }
  const todayIso = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  const top =
    isoDate === todayIso
      ? 'Today'
      : new Intl.DateTimeFormat('en-US', {
          timeZone: 'Asia/Kolkata',
          weekday: 'short',
        }).format(parsed);
  const num = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
  }).format(parsed);
  const month = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    month: 'short',
  }).format(parsed);
  return { top, num, month };
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const DistrictMovieView: React.FC<DistrictMovieViewProps> = ({
  movieId,
  initialMovie,
  city,
  locality,
  lat,
  lng,
  precise,
  isFavourite,
  onToggleFavourite,
  onBack,
  onSelectShowtime,
  knownMovies = [],
  onSelectMovie,
}) => {
  const showtimesSectionRef = useRef<HTMLElement | null>(null);
  const inFlightInspectionRef = useRef<boolean>(false);

  const [movie, setMovie] = useState<DistrictMovie | null>(
    initialMovie && initialMovie.districtMovieId === movieId ? initialMovie : null,
  );
  const [loadingMovie, setLoadingMovie] = useState<boolean>(
    !(initialMovie && initialMovie.districtMovieId === movieId),
  );
  const [tmdbEnrichment, setTmdbEnrichment] = useState<TmdbEnrichmentResult | null>(null);
  const [showtimes, setShowtimes] = useState<DistrictShowtimesResult | null>(null);
  const [loadingShowtimes, setLoadingShowtimes] = useState<boolean>(true);
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [selectedLanguageId, setSelectedLanguageId] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Organized horizontal section navigation
  const [activeTab, setActiveTab] = useState<DetailTab>('showtimes');

  // Inline interactive video & image lightbox modals
  const [activeVideo, setActiveVideo] = useState<TmdbPromoVideoItem | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  // Real localStorage CineScope user reviews
  const [userReviews, setUserReviews] = useState<UserMovieReview[]>(() =>
    loadUserReviews(movieId),
  );
  const [reviewAuthor, setReviewAuthor] = useState<string>('');
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [reviewComment, setReviewComment] = useState<string>('');

  // Streamlined Showtime -> Seat Quantity Modal -> Seat Map state
  const [selectedShowItem, setSelectedShowItem] = useState<UnifiedShowtimeItem | null>(null);
  const [preview3DIntent, setPreview3DIntent] = useState<boolean>(false);
  const [modalLoading, setModalLoading] = useState<boolean>(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [showNightPlanner, setShowNightPlanner] = useState<boolean>(false);

  // Immediately clear any stale data from a previously viewed movie
  useEffect(() => {
    setMovie(initialMovie && initialMovie.districtMovieId === movieId ? initialMovie : null);
    setLoadingMovie(!(initialMovie && initialMovie.districtMovieId === movieId));
    setTmdbEnrichment(null);
    setShowtimes(null);
    setSelectedDate('');
    setSelectedLanguageId('');
    setSelectedShowItem(null);
    setPreview3DIntent(false);
    setModalLoading(false);
    setModalError(null);
    setErrorMessage(null);
    setActiveTab('showtimes');
    setActiveVideo(null);
    setLightboxIndex(null);
    setUserReviews(loadUserReviews(movieId));
    inFlightInspectionRef.current = false;
  }, [movieId]);

  // Escape key closes video or image lightbox cleanly
  useEffect(() => {
    if (!activeVideo && lightboxIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveVideo(null);
        setLightboxIndex(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeVideo, lightboxIndex]);

  const loadMovieAndShowtimes = async (opts?: { date?: string; languageId?: string }) => {
    setLoadingShowtimes(true);
    setErrorMessage(null);
    setSelectedShowItem(null);
    setModalError(null);
    try {
      const [detailsRes, showtimesRes] = await Promise.all([
        fetchDistrictMovieDetails({ movieId, city, lat, lng }).catch(() => null),
        fetchDistrictMovieShowtimes({
          movieId,
          city,
          locality,
          lat,
          lng,
          precise,
          date: opts?.date,
          languageId: opts?.languageId,
        }),
      ]);

      if (detailsRes?.movie) {
        setMovie(detailsRes.movie);
      } else if (showtimesRes.movieTitle) {
        setMovie((prev) =>
          prev ?? {
            districtMovieId: movieId,
            title: showtimesRes.movieTitle || 'Untitled Film',
            description: '',
            posterUrl: null,
            listingUrl: null,
            genres: [],
            languages: showtimesRes.availableLanguages.map((l) => l.name),
            certification: showtimesRes.movieCertification,
            durationText: showtimesRes.movieDuration,
            releaseDate: null,
            status: 'NOW_SHOWING',
            bookableCinemasCount: showtimesRes.totalCinemas,
            cast: [],
            sourceProvider: 'district_mcp',
            retrievedAt: showtimesRes.retrievedAt,
            freshness: showtimesRes.freshness,
            tmdbCrossReferenceKey: '',
          },
        );
      }

      setShowtimes(showtimesRes);
      if (!opts?.date && showtimesRes.dateServed) {
        setSelectedDate(showtimesRes.dateServed);
      }
      if (!opts?.languageId) {
        const activeLang = showtimesRes.availableLanguages.find((l) => l.selected);
        if (activeLang) setSelectedLanguageId(activeLang.id);
      }
      if (showtimesRes.freshness === 'UNAVAILABLE' && showtimesRes.cinemas.length === 0) {
        setErrorMessage('Showtimes are temporarily unavailable.');
      }
    } catch {
      setErrorMessage('Showtimes are temporarily unavailable.');
    } finally {
      setLoadingMovie(false);
      setLoadingShowtimes(false);
    }
  };

  useEffect(() => {
    void loadMovieAndShowtimes();
  }, [movieId, city, locality, lat, lng, precise]);

  // Supplementary verified TMDB enrichment (strictly bound to canonical movieId + year + languages)
  useEffect(() => {
    const title = movie?.title?.trim();
    const currentMovieId = movie?.districtMovieId || movieId;
    if (!title || title === 'Untitled Film') return;
    let active = true;
    const releaseYear = movie?.releaseDate?.match(/\b(19|20)\d{2}\b/)?.[0] ?? null;

    fetchTmdbEnrichment({
      movieId: currentMovieId,
      title,
      year: releaseYear,
      languages: movie?.languages,
    })
      .then((res) => {
        if (!active) return;
        const verified =
          res.matched && (!res.movieId || res.movieId === currentMovieId) ? res : null;
        setTmdbEnrichment(verified);
      })
      .catch(() => {
        if (active) setTmdbEnrichment(null);
      });

    return () => {
      active = false;
    };
  }, [movie?.districtMovieId, movie?.title, movie?.releaseDate, movieId]);

  const handleDateChange = (dateIso: string) => {
    setSelectedDate(dateIso);
    void loadMovieAndShowtimes({ date: dateIso, languageId: selectedLanguageId || undefined });
  };

  const handleLanguageChange = (languageId: string) => {
    setSelectedLanguageId(languageId);
    void loadMovieAndShowtimes({ date: selectedDate || undefined, languageId });
  };

  const unifiedShowtimes = useMemo<UnifiedShowtimeItem[]>(() => {
    if (!showtimes) return [];
    const items: UnifiedShowtimeItem[] = [];
    for (const cinema of showtimes.cinemas) {
      for (const s of cinema.shows) {
        items.push({
          id: s.districtShowId,
          cinemaId: cinema.districtCinemaId,
          cinemaName: cinema.name,
          cinemaLocality: cinema.locality,
          distanceKm: cinema.distanceKm,
          distanceVerified: cinema.distanceVerified,
          amenities: cinema.amenities,
          physicalScreenLabel: s.physicalScreenNumber || s.auditoriumName,
          screenNumberKey: s.physicalScreenNumber || s.auditoriumName,
          auditoriumName: s.auditoriumName,
          projectionFormat: s.format,
          audioFormat: s.audioFormat,
          language: s.language,
          date: s.date,
          startTime24: s.startTime24,
          startTime12: s.startTime12,
          minPrice: s.minPrice,
          maxPrice: s.maxPrice,
          availabilityStatus: s.availabilityState,
          availableSeatsCount: s.availableSeats,
          availabilityNote: s.availabilityReason,
          dataState:
            s.freshness === 'LIVE'
              ? 'LIVE'
              : s.freshness === 'CACHED'
                ? 'CACHED'
                : 'UNAVAILABLE',
          sourceLabel: '',
          retrievedAt: s.retrievedAt,
        });
      }
    }
    return items;
  }, [showtimes]);

  // Verified promotional videos (TMDB YouTube trailers, teasers, featurettes, clips)
  const verifiedVideos = useMemo<TmdbPromoVideoItem[]>(() => {
    return tmdbEnrichment?.videos ?? [];
  }, [tmdbEnrichment]);

  const leadTrailerVideo = useMemo<TmdbPromoVideoItem | null>(() => {
    if (verifiedVideos.length === 0) return null;
    return verifiedVideos.find((v) => v.type === 'Trailer') ?? verifiedVideos[0];
  }, [verifiedVideos]);

  // Verified promotional gallery images (real TMDB backdrops/posters + real District poster)
  const promotionalMedia = useMemo(() => {
    const out: Array<{ url: string; kind: 'backdrop' | 'poster'; label: string }> = [];
    const seen = new Set<string>();
    const pushUnique = (
      url: string | null | undefined,
      kind: 'backdrop' | 'poster',
      label: string,
    ) => {
      if (!url || seen.has(url)) return;
      seen.add(url);
      out.push({ url, kind, label });
    };

    if (tmdbEnrichment?.gallery) {
      for (const item of tmdbEnrichment.gallery) {
        pushUnique(
          item.url,
          item.kind,
          item.kind === 'backdrop' ? 'Official Still' : 'Official Poster',
        );
      }
    }
    pushUnique(movie?.posterUrl, 'poster', 'Theatrical Poster');
    return out;
  }, [tmdbEnrichment, movie?.posterUrl]);

  // Combined verified cast list (prefer rich TMDB cast with photos & roles, merged with District cast)
  const castProfiles = useMemo(() => {
    const out: Array<{ name: string; role: string | null; profileUrl: string | null }> = [];
    const seen = new Set<string>();
    for (const c of tmdbEnrichment?.cast ?? []) {
      const key = c.name.trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push({
        name: c.name,
        role: c.role ?? null,
        profileUrl: c.profileUrl ?? null,
      });
    }
    for (const c of movie?.cast ?? []) {
      const key = c.name.trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push({
        name: c.name,
        role: c.role ?? null,
        profileUrl: null,
      });
    }
    return out.slice(0, 12);
  }, [tmdbEnrichment, movie]);

  const scrollToShowtimes = (want3D: boolean) => {
    setPreview3DIntent(want3D);
    setActiveTab('showtimes');
    window.setTimeout(() => {
      showtimesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  // Step 1: Clicking a showtime immediately opens the Seat Quantity Modal
  const handleSelectShowtimeTile = (item: UnifiedShowtimeItem) => {
    setSelectedShowItem(item);
    setModalError(null);
    setModalLoading(false);
  };

  const buildBookingContext = (
    item: UnifiedShowtimeItem,
    auditoriumId: string,
    requestedSeatCount: number,
  ): SeatBookingShowtimeContext => ({
    showtimeId: item.id,
    cinemaId: item.cinemaId,
    sessionId: item.id,
    movieId,
    movieTitle: movie?.title || showtimes?.movieTitle || 'Selected Film',
    moviePosterUrl: movie?.posterUrl ?? null,
    cinemaName: item.cinemaName,
    cinemaLocality: item.cinemaLocality,
    screenName: item.auditoriumName || item.physicalScreenLabel,
    auditoriumId,
    date: item.date,
    startTime12: item.startTime12 || item.startTime24,
    startTime24: item.startTime24,
    language: item.language,
    format: item.projectionFormat,
    requestedSeatCount,
  });

  // Step 2: Confirm seat quantity ("Choose Seats") -> fetch live seat availability & navigate directly
  const handleConfirmChooseSeats = async (quantity: number) => {
    if (!selectedShowItem || inFlightInspectionRef.current) return;
    const item = selectedShowItem;
    const targetView: '2d' | '3d' = preview3DIntent ? '3d' : '2d';

    const validated = validateScreeningSelection({
      movieId,
      cinemaId: item.cinemaId,
      showtimeId: item.id,
      screenName: item.auditoriumName || item.physicalScreenLabel,
    });

    if (!validated.valid) {
      setModalError(validated.message);
      return;
    }

    inFlightInspectionRef.current = true;
    setModalLoading(true);
    setModalError(null);

    try {
      const seatRes = await fetchDistrictSeatAvailability({
        cinemaId: validated.cinemaId,
        sessionId: validated.showtimeId,
      });

      const evaluated = evaluateSeatInspectionResult(seatRes, {
        cinemaId: validated.cinemaId,
        showtimeId: validated.showtimeId,
      });

      if (evaluated.status === 'success' && evaluated.seatMap) {
        emitParticleDisintegration({
          colors: ['#FF6B61', '#D9B779', '#71B8A4'],
          count: 24,
        });
        setSelectedShowItem(null);
        onSelectShowtime(
          buildBookingContext(item, validated.auditoriumId, quantity),
          targetView,
          evaluated.seatMap,
        );
        return;
      }

      setModalError(evaluated.message);
    } catch (err) {
      const mapped = mapSeatInspectionError(err);
      setModalError(mapped.message);
    } finally {
      setModalLoading(false);
      inFlightInspectionRef.current = false;
    }
  };

  const handleSubmitReview = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = reviewComment.trim();
    if (!trimmed) return;
    const next: UserMovieReview = {
      id: `rev_${Date.now().toString(36)}`,
      author: reviewAuthor.trim() || 'CineScope Viewer',
      rating: reviewRating,
      comment: trimmed,
      createdAt: new Date().toISOString(),
    };
    const updated = [next, ...userReviews];
    setUserReviews(updated);
    saveUserReviews(movieId, updated);
    setReviewComment('');
  };

  const handleDeleteReview = (id: string) => {
    const updated = userReviews.filter((r) => r.id !== id);
    setUserReviews(updated);
    saveUserReviews(movieId, updated);
  };

  const modalShowSummary = useMemo<SeatQuantityShowSummary | null>(() => {
    if (!selectedShowItem) return null;
    return {
      showtimeId: selectedShowItem.id,
      cinemaId: selectedShowItem.cinemaId,
      cinemaName: selectedShowItem.cinemaName,
      cinemaLocality: selectedShowItem.cinemaLocality,
      movieId,
      movieTitle: movie?.title || showtimes?.movieTitle || 'Selected Film',
      moviePosterUrl: movie?.posterUrl ?? null,
      date: selectedShowItem.date,
      startTime12: selectedShowItem.startTime12 || selectedShowItem.startTime24,
      startTime24: selectedShowItem.startTime24,
      language: selectedShowItem.language,
      format: selectedShowItem.projectionFormat,
      screenName: selectedShowItem.auditoriumName || selectedShowItem.physicalScreenLabel,
      minPrice: selectedShowItem.minPrice,
      availableSeats: selectedShowItem.availableSeatsCount,
    };
  }, [selectedShowItem, movieId, movie, showtimes]);

  const effectiveSynopsis = movie?.description || tmdbEnrichment?.overview || '';
  const topMoods = useMemo(
    () => (movie ? getTopMoodsForMovie(movie, tmdbEnrichment) : []),
    [movie, tmdbEnrichment],
  );

  const verifiedScreeningFormats = useMemo(() => {
    const set = new Set<string>();
    for (const st of unifiedShowtimes) {
      if (st.projectionFormat) set.add(st.projectionFormat);
    }
    return Array.from(set);
  }, [unifiedShowtimes]);

  const leadCinemaForPlanner = unifiedShowtimes[0] ?? null;
  const palette = movie
    ? getMovieAccentPalette(movie)
    : getMovieAccentPalette({ districtMovieId: movieId, title: 'Film', genres: [] });
  const localArtAccent = useMovieArtworkAccent(
    movie?.posterUrl || tmdbEnrichment?.backdropUrl,
    palette.accent,
  );
  const backdropParallaxRef = useSubtleParallax(12);

  const mediaCount = verifiedVideos.length + promotionalMedia.length;
  const tmdbReviews = tmdbEnrichment?.reviews ?? [];
  const totalReviewsCount = userReviews.length + tmdbReviews.length;

  if (loadingMovie && !movie) {
    return (
      <div className="space-y-6 pb-16" data-testid="movie-details-loading">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[38px] px-3.5 rounded-xl bg-white dark:bg-[#181C28] border border-[#E8E8E5] dark:border-[#2B3144] text-xs font-semibold text-[#17181C] dark:text-[#F6F7FA] inline-flex items-center gap-1.5"
        >
          <FilmBackArrowIcon className="w-3.5 h-3.5" />
          Back to Movies
        </button>
        <div className="rounded-[26px] bg-white dark:bg-[#181C28] border border-[#E8E8E5] dark:border-[#2B3144] p-6 flex flex-col sm:flex-row gap-6 animate-pulse">
          <div className="w-36 sm:w-44 aspect-[2/3] rounded-2xl bg-[#ECECE7] dark:bg-[#212636] shrink-0" />
          <div className="flex-1 space-y-3 py-2">
            <div className="h-7 w-56 rounded bg-[#ECECE7] dark:bg-[#212636]" />
            <div className="h-4 w-40 rounded bg-[#ECECE7] dark:bg-[#212636]" />
            <div className="h-16 w-full rounded bg-[#ECECE7] dark:bg-[#212636]" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-20" data-testid="movie-details-view">
      {/* Hairline scroll progress bar for long movie detail pages */}
      <ScrollProgressBar accentColor={localArtAccent.accent} secondaryColor="#D9B779" />

      {/* Back & Save Bar */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="group cinema-btn min-h-[40px] px-4 rounded-xl bg-white dark:bg-[#242831] border border-[#E2DFD7] dark:border-[#333946] text-xs font-semibold text-[#1A1C22] dark:text-[#F3EEE5] inline-flex items-center gap-1.5 hover:border-[#D9B779]/65"
        >
          <FilmBackArrowIcon className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5" />
          Back to Movies
        </button>

        {movie && (
          <button
            type="button"
            onClick={() => onToggleFavourite(movie)}
            aria-label={
              isFavourite
                ? `Remove ${movie.title} from favourites`
                : `Save ${movie.title} to favourites`
            }
            className={`group cinema-btn min-h-[40px] px-4 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 ${
              isFavourite
                ? 'bg-[#FF6B61]/15 border-[#FF6B61] text-[#C9382F] dark:text-[#FF867E]'
                : 'bg-white dark:bg-[#242831] border-[#E2DFD7] dark:border-[#333946] text-[#4D515E] dark:text-[#B1B4BC] hover:border-[#FF6B61]/60'
            }`}
          >
            <TicketHeartIcon
              className={`w-3.5 h-3.5 cinema-icon-react ${isFavourite ? 'text-[#FF6B61]' : ''}`}
              filled={isFavourite}
            />
            <span>{isFavourite ? 'In Watchlist' : 'Watchlist'}</span>
          </button>
        )}
      </div>

      {/* Movie-Artwork-Accented Cinema Midnight Hero */}
      {movie && (
        <section
          className="relative rounded-[28px] overflow-hidden bg-white dark:bg-[#242831] border border-[#E2DFD7] dark:border-[#333946] shadow-[0_22px_54px_-28px_rgba(0,0,0,0.65)]"
          style={{
            boxShadow: `0 22px 54px -34px ${localArtAccent.borderGlow}`,
          }}
        >
          {/* Movie-Specific Local Accent Rail */}
          <div
            aria-hidden="true"
            className="h-1.5 w-full"
            style={{
              background: `linear-gradient(90deg, ${localArtAccent.accent} 0%, #D9B779 55%, ${palette.secondary} 100%)`,
            }}
          />

          <FloatingCinemaMotifs
            variant="detail"
            accentColor={localArtAccent.accent}
            secondaryColor="#D9B779"
          />

          {/* Expansive Backdrop Banner with Subtle Parallax (strictly bound to active movie) */}
          {tmdbEnrichment?.matched && tmdbEnrichment.backdropUrl && (
            <div className="relative h-52 sm:h-68 w-full overflow-hidden bg-[#15171C]">
              <div ref={backdropParallaxRef} className="w-full h-full will-change-transform">
                <img
                  key={`detail-backdrop-${movie.districtMovieId}-${tmdbEnrichment.backdropUrl}`}
                  src={tmdbEnrichment.backdropUrl}
                  alt={`${movie.title} backdrop`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-center opacity-88"
                />
              </div>
              <div className="absolute inset-0 bg-gradient-to-t from-white dark:from-[#242831] via-[#15171C]/35 to-transparent" />
            </div>
          )}

          <div
            className={`relative z-10 p-5 sm:p-8 flex flex-col sm:flex-row gap-6 ${
              tmdbEnrichment?.backdropUrl ? '-mt-24 sm:-mt-28' : ''
            }`}
          >
            <div
              className="group w-32 sm:w-44 aspect-[2/3] rounded-2xl overflow-hidden shrink-0 bg-[#15171C] shadow-2xl border-2 border-white dark:border-[#242831] transition-transform duration-300 hover:-translate-y-1"
              style={{
                boxShadow: `0 20px 38px -18px ${localArtAccent.borderGlow}`,
              }}
            >
              <PosterImage
                src={movie.posterUrl || ''}
                alt={movie.title}
                title={movie.title}
                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
              />
            </div>

            <div className="flex-1 min-w-0 space-y-4 sm:pt-8">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                  <span
                    className="inline-flex items-center gap-1.5"
                    style={{ color: palette.accentText }}
                  >
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: localArtAccent.accent }}
                      aria-hidden="true"
                    />
                    <span className="dark:text-[#F3EEE5]">Now Showing in {city}</span>
                  </span>
                  {Boolean(tmdbEnrichment?.imaxClassification) && (
                    <span className="px-2 py-0.5 rounded-md bg-[#D9B779] text-[#15171C] font-mono text-[10px] font-bold">
                      IMAX
                    </span>
                  )}
                  {tmdbEnrichment?.rating !== null && tmdbEnrichment?.rating !== undefined && (
                    <span
                      data-testid="tmdb-verified-rating"
                      className="cinema-stagger-item inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-[#D9B779]/18 border border-[#D9B779]/35 text-[#8C6726] dark:text-[#D9B779] font-mono text-[11px] font-bold tabular-nums"
                    >
                      <Star className="w-3 h-3 fill-current" aria-hidden="true" />
                      <span>{tmdbEnrichment.rating.toFixed(1)} / 10</span>
                    </span>
                  )}
                </div>

                <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#1A1C22] dark:text-[#F3EEE5] tracking-[-0.03em] leading-[1.06]">
                  {movie.title}
                </h1>

                {tmdbEnrichment?.tagline && (
                  <p
                    className="text-sm italic font-medium"
                    style={{ color: palette.accentText }}
                  >
                    <span className="dark:text-[#D9B779]">“{tmdbEnrichment.tagline}”</span>
                  </p>
                )}

                {/* Clean Unboxed Metadata Line */}
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-[#4D515E] dark:text-[#B1B4BC]">
                  {(movie.certification || showtimes?.movieCertification) && (
                    <span className="font-mono font-bold text-[#1A1C22] dark:text-[#F3EEE5]">
                      {movie.certification || showtimes?.movieCertification}
                    </span>
                  )}
                  {(movie.durationText || showtimes?.movieDuration) && (
                    <span className="inline-flex items-center gap-1">
                      <span>·</span>
                      <CinemaClockIcon className="w-3.5 h-3.5 text-[#D9B779]" />
                      {movie.durationText || showtimes?.movieDuration}
                    </span>
                  )}
                  {movie.releaseDate && <span>· {movie.releaseDate}</span>}
                  {movie.genres.length > 0 && <span>· {movie.genres.join(', ')}</span>}
                  {movie.languages.length > 0 && <span>· {movie.languages.join(', ')}</span>}
                </div>
              </div>

              {effectiveSynopsis && (
                <p className="text-sm text-[#4D515E] dark:text-[#B1B4BC] leading-relaxed max-w-3xl">
                  {effectiveSynopsis}
                </p>
              )}

              {/* Subtle Mood & Format Summary Line */}
              {(topMoods.length > 0 || verifiedScreeningFormats.length > 0) && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                  {topMoods.length > 0 && (
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#1E6E5B] dark:text-[#71B8A4]">
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{topMoods.map((m) => m.mood.label).join(' · ')}</span>
                    </span>
                  )}
                  {verifiedScreeningFormats.length > 0 && (
                    <span className="font-mono text-[11px] text-[#727786] dark:text-[#858B96]">
                      Formats:{' '}
                      <strong className="text-[#1A1C22] dark:text-[#F3EEE5]">
                        {verifiedScreeningFormats.join(' · ')}
                      </strong>
                    </span>
                  )}
                </div>
              )}

              {/* Primary CTAs */}
              <div className="pt-1 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => scrollToShowtimes(false)}
                  data-testid="movie-view-showtimes-btn"
                  data-cursor-label="Book"
                  data-cursor-color="#FF6B61"
                  className="cinema-btn cinema-cta-sweep min-h-[44px] px-5 rounded-xl bg-[#FF6B61] hover:bg-[#EC594F] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 shadow-sm"
                >
                  <TicketStubIcon className="w-4 h-4" />
                  <span>Book Showtimes</span>
                </button>

                <button
                  type="button"
                  onClick={() => scrollToShowtimes(true)}
                  data-testid="movie-preview-3d-btn"
                  data-cursor-label="Explore"
                  data-cursor-color="#71B8A4"
                  className={`group cinema-btn min-h-[44px] px-4 rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center gap-2 ${
                    preview3DIntent
                      ? 'bg-[#71B8A4] border-[#71B8A4] text-[#15171C]'
                      : 'bg-[#F6F4EF] dark:bg-[#2A2F38] border-[#E2DFD7] dark:border-[#3A4150] text-[#1A1C22] dark:text-[#F3EEE5] hover:border-[#71B8A4]'
                  }`}
                >
                  <ThreeDGlassesIcon
                    className={`w-4 h-4 cinema-icon-react ${preview3DIntent ? 'text-[#15171C]' : 'text-[#71B8A4]'}`}
                  />
                  <span>Explore 3D Auditorium</span>
                </button>

                {leadTrailerVideo ? (
                  <button
                    type="button"
                    onClick={() => setActiveVideo(leadTrailerVideo)}
                    data-testid="movie-official-trailer-link"
                    data-cursor-label="Watch trailer"
                    data-cursor-color="#D9B779"
                    className="group cinema-btn cinema-cta-sweep min-h-[44px] px-4 rounded-xl bg-[#1A1C22] dark:bg-[#1C1F25] border border-[#D9B779]/45 text-[#F3EEE5] text-xs sm:text-sm font-semibold inline-flex items-center gap-2 hover:border-[#D9B779]"
                  >
                    <Play className="w-3.5 h-3.5 fill-current text-[#D9B779] cinema-icon-react" aria-hidden="true" />
                    <span>Watch {leadTrailerVideo.type}</span>
                  </button>
                ) : tmdbEnrichment?.trailerUrl ? (
                  <a
                    href={tmdbEnrichment.trailerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="movie-official-trailer-link"
                    className="group cinema-btn cinema-cta-sweep min-h-[44px] px-4 rounded-xl bg-[#1A1C22] dark:bg-[#1C1F25] border border-[#D9B779]/45 text-[#F3EEE5] text-xs sm:text-sm font-semibold inline-flex items-center gap-2 hover:border-[#D9B779]"
                  >
                    <Play className="w-3.5 h-3.5 fill-current text-[#D9B779] cinema-icon-react" aria-hidden="true" />
                    <span>{tmdbEnrichment.trailerName || 'Official Trailer'}</span>
                    <ExternalLink className="w-3.5 h-3.5 opacity-75" aria-hidden="true" />
                  </a>
                ) : null}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Clean Horizontal Editorial Section Tabs */}
      <nav
        aria-label="Movie sections"
        data-testid="movie-detail-tabs"
        className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 border-b border-[#E2DFD7] dark:border-[#2A2F38]"
      >
        {(
          [
            {
              id: 'showtimes' as const,
              label: 'Showtimes',
              badge: unifiedShowtimes.length > 0 ? String(unifiedShowtimes.length) : null,
              accent: '#FF6B61',
              icon: Calendar,
            },
            {
              id: 'media' as const,
              label: 'Videos & Stills',
              badge: mediaCount > 0 ? String(mediaCount) : null,
              accent: '#D9B779',
              icon: Video,
            },
            {
              id: 'cast' as const,
              label: 'Cast & Production',
              badge: castProfiles.length > 0 ? String(castProfiles.length) : null,
              accent: '#8295D8',
              icon: Users,
            },
            {
              id: 'dna' as const,
              label: 'Movie DNA & Mood',
              badge: null,
              accent: '#71B8A4',
              icon: Sparkles,
            },
            {
              id: 'reviews' as const,
              label: 'Reviews',
              badge: totalReviewsCount > 0 ? String(totalReviewsCount) : null,
              accent: '#65B995',
              icon: MessageSquare,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              data-testid={`movie-tab-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`group relative min-h-[42px] px-4 rounded-t-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'text-[#1A1C22] dark:text-[#F3EEE5] bg-white dark:bg-[#242831]'
                  : 'text-[#4D515E] dark:text-[#B1B4BC] hover:text-[#1A1C22] dark:hover:text-[#F3EEE5]'
              }`}
            >
              <Icon
                className="w-3.5 h-3.5 cinema-icon-react"
                style={active ? { color: tab.accent } : undefined}
                aria-hidden="true"
              />
              <span>{tab.label}</span>
              {tab.badge && (
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-md bg-[#F6F4EF] dark:bg-[#1C1F25] text-[#4D515E] dark:text-[#B1B4BC] tabular-nums">
                  {tab.badge}
                </span>
              )}
              {active && (
                <span
                  aria-hidden="true"
                  className="cinema-nav-indicator absolute left-2 right-2 bottom-0 h-[2.5px] rounded-full"
                  style={{ backgroundColor: tab.accent }}
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* TAB 1: Showtimes & Overview */}
      {activeTab === 'showtimes' && (
        <div className="space-y-6">
          {/* Quick Promotional Video Strip preview if available */}
          {verifiedVideos.length > 0 && (
            <div className="rounded-2xl bg-white dark:bg-[#242831] border border-[#E6E3DC] dark:border-[#333946] p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[#1A1C22] dark:text-[#F3EEE5]">
                  <Play className="w-3.5 h-3.5 text-[#FF6B61] fill-current" aria-hidden="true" />
                  <span>Official Trailers &amp; Videos</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('media')}
                  className="text-xs font-semibold text-[#FF6B61] hover:underline"
                >
                  View all media ({mediaCount})
                </button>
              </div>
              <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                {verifiedVideos.slice(0, 4).map((vid) => (
                  <button
                    key={vid.key}
                    type="button"
                    onClick={() => setActiveVideo(vid)}
                    data-cursor-label="Watch trailer"
                    data-cursor-color="#FF6B61"
                    className="group relative w-56 sm:w-64 shrink-0 rounded-xl overflow-hidden bg-[#15171C] border border-[#E6E3DC] dark:border-[#333946] text-left cinema-card-hover"
                  >
                    <div className="relative aspect-video overflow-hidden">
                      <img
                        src={vid.thumbnailUrl}
                        alt={vid.name}
                        loading="lazy"
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.05]"
                      />
                      <div className="absolute inset-0 bg-[#15171C]/35 group-hover:bg-[#15171C]/20 transition-colors flex items-center justify-center">
                        <span className="w-10 h-10 rounded-full bg-[#FF6B61] text-[#15171C] flex items-center justify-center shadow-lg transition-transform group-hover:scale-110">
                          <Play className="w-4 h-4 fill-current ml-0.5" aria-hidden="true" />
                        </span>
                      </div>
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-[#15171C]/85 text-[10px] font-semibold text-[#F3EEE5]">
                        {vid.type}
                      </span>
                    </div>
                    <div className="p-2.5 bg-white dark:bg-[#1C1F25]">
                      <p className="text-xs font-semibold text-[#1A1C22] dark:text-[#F3EEE5] line-clamp-1">
                        {vid.name}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Optional Movie Night Planner Toggle */}
          {leadCinemaForPlanner && (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => setShowNightPlanner((v) => !v)}
                data-testid="movie-toggle-night-planner"
                className="min-h-[40px] px-4 rounded-xl bg-white dark:bg-[#242831] border border-[#E6E3DC] dark:border-[#333946] hover:border-[#D9B779] text-xs font-semibold text-[#1A1C22] dark:text-[#F3EEE5] inline-flex items-center gap-2 transition-colors"
              >
                <UtensilsCrossed className="w-3.5 h-3.5 text-[#D9B779]" aria-hidden="true" />
                <span>
                  {showNightPlanner
                    ? 'Hide Movie Night Planner'
                    : `Plan Dinner & Coffee Near ${leadCinemaForPlanner.cinemaName}`}
                </span>
              </button>

              {showNightPlanner && (
                <MovieNightPlanner
                  cinemaName={leadCinemaForPlanner.cinemaName}
                  locality={leadCinemaForPlanner.cinemaLocality}
                  city={city}
                  movieTitle={movie?.title}
                  showtimeLabel={leadCinemaForPlanner.startTime12}
                  showtime24={leadCinemaForPlanner.startTime24}
                />
              )}
            </div>
          )}

          {/* Showtimes Section */}
          <section ref={showtimesSectionRef} className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <h2 className="font-display text-2xl font-bold text-[#1A1C22] dark:text-[#F3EEE5]">
                  Showtimes in {locality ? `${locality}, ${city}` : city}
                </h2>
                <p className="text-xs text-[#4D515E] dark:text-[#B1B4BC] flex items-center gap-1.5">
                  <LocationPinIcon className="w-3.5 h-3.5 text-[#FF6B61]" />
                  <span>
                    {preview3DIntent
                      ? 'Select a showtime to pick your seats and open that auditorium in 3D'
                      : 'Select a showtime to choose how many seats you need'}
                  </span>
                </p>
              </div>

              {showtimes && showtimes.availableLanguages.length > 1 && (
                <div
                  className="flex flex-wrap items-center gap-1.5"
                  role="group"
                  aria-label="Showtime language"
                >
                  {showtimes.availableLanguages.map((lang) => {
                    const active =
                      (selectedLanguageId ||
                        showtimes.availableLanguages.find((l) => l.selected)?.id) === lang.id;
                    return (
                      <button
                        key={lang.id}
                        type="button"
                        onClick={() => handleLanguageChange(lang.id)}
                        className={`min-h-[36px] px-3.5 rounded-xl text-xs font-semibold border transition-colors ${
                          active
                            ? 'bg-[#FF6B61] border-[#FF6B61] text-[#15171C]'
                            : 'bg-white dark:bg-[#242831] border-[#E6E3DC] dark:border-[#333946] text-[#4D515E] dark:text-[#B1B4BC] hover:text-[#1A1C22] dark:hover:text-[#F3EEE5]'
                        }`}
                      >
                        {lang.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {preview3DIntent && (
              <div
                data-testid="preview-3d-guide-banner"
                className="px-4 py-3 rounded-2xl bg-[#8295D8]/12 border border-[#8295D8]/40 text-xs text-[#1A1C22] dark:text-[#F3EEE5] flex flex-wrap items-center justify-between gap-2"
              >
                <span className="inline-flex items-center gap-2">
                  <ThreeDGlassesIcon className="w-4 h-4 text-[#8295D8] shrink-0" />
                  <span>
                    <strong>3D Auditorium Preview Mode:</strong> Pick any showtime below to open
                    that exact screening directly in 3D.
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setPreview3DIntent(false)}
                  className="text-[11px] font-semibold underline text-[#8295D8]"
                >
                  Default to 2D
                </button>
              </div>
            )}

            {/* Date Strip */}
            {showtimes && showtimes.availableDates.length > 0 && (
              <div
                className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
                role="tablist"
                aria-label="Showtime dates"
              >
                {showtimes.availableDates.map((d) => {
                  const info = formatDateChip(d);
                  const active = (selectedDate || showtimes.dateServed) === d;
                  return (
                    <button
                      key={d}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => handleDateChange(d)}
                      className={`min-w-[68px] px-3 py-2 rounded-2xl border text-center transition-all shrink-0 ${
                        active
                          ? 'border-transparent shadow-sm'
                          : 'bg-white dark:bg-[#242831] border-[#E6E3DC] dark:border-[#333946] text-[#3A3E4B] dark:text-[#B1B4BC] hover:border-[#FF6B61]/55'
                      }`}
                      style={
                        active
                          ? {
                              backgroundColor: palette.accent,
                              color: palette.inkOnAccent,
                            }
                          : undefined
                      }
                    >
                      <div className="text-[10px] uppercase tracking-wider font-semibold opacity-80">
                        {info.top}
                      </div>
                      <div className="font-mono text-sm font-bold tabular-nums">{info.num}</div>
                      <div className="text-[10px] opacity-80">{info.month}</div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Loading / Error / Showtimes List */}
            {loadingShowtimes ? (
              <div
                data-testid="showtimes-loading"
                className="rounded-2xl bg-white dark:bg-[#242831] border border-[#E6E3DC] dark:border-[#333946] py-14 text-center"
              >
                <ClapperLoader label="Loading live showtimes…" />
              </div>
            ) : errorMessage ? (
              <div className="rounded-2xl bg-white dark:bg-[#242831] border border-[#E6E3DC] dark:border-[#333946] py-12 px-6 text-center space-y-3">
                <BrokenFilmIcon className="w-7 h-7 text-[#E87878] mx-auto" />
                <p className="text-sm font-semibold text-[#1A1C22] dark:text-[#F3EEE5]">
                  {errorMessage}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    loadMovieAndShowtimes({
                      date: selectedDate || undefined,
                      languageId: selectedLanguageId || undefined,
                    })
                  }
                  className="cinema-btn min-h-[40px] px-4 rounded-xl bg-[#FF6B61] hover:bg-[#EC594F] text-[#15171C] text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  Retry
                </button>
              </div>
            ) : unifiedShowtimes.length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-[#242831] border border-[#E6E3DC] dark:border-[#333946] py-12 px-6 text-center space-y-2">
                <Calendar className="w-6 h-6 text-[#858B96] mx-auto" aria-hidden="true" />
                <p className="text-sm font-semibold text-[#1A1C22] dark:text-[#F3EEE5]">
                  No showtimes available for this date in {city}.
                </p>
                <p className="text-xs text-[#4D515E] dark:text-[#B1B4BC]">
                  Try selecting another date or language above.
                </p>
              </div>
            ) : (
              <ShowtimeExplorerPanel
                items={unifiedShowtimes}
                selectedShowId={selectedShowItem?.id ?? null}
                onSelectShow={handleSelectShowtimeTile}
                emptyMessage="No showtimes match the active filters."
              />
            )}
          </section>
        </div>
      )}

      {/* TAB 2: Videos & Stills Gallery */}
      {activeTab === 'media' && (
        <section data-testid="movie-media-tab" className="space-y-8">
          {/* Verified YouTube Trailers, Teasers, Featurettes, Behind the Scenes */}
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="space-y-0.5">
                <h2 className="font-display text-xl font-bold text-[#17181C] dark:text-[#F6F7FA]">
                  Trailers, Teasers &amp; Featurettes
                </h2>
                <p className="text-xs text-[#5E6272] dark:text-[#A3A8BA]">
                  Official promotional videos sourced from verified film metadata.
                </p>
              </div>
            </div>

            {verifiedVideos.length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-[#181C28] border border-[#E8E8E5] dark:border-[#2B3144] p-6 text-center space-y-1.5">
                <Video className="w-6 h-6 text-[#8A90A6] mx-auto" aria-hidden="true" />
                <p className="text-sm font-semibold text-[#17181C] dark:text-[#F6F7FA]">
                  No verified trailers or clips listed yet
                </p>
                <p className="text-xs text-[#5E6272] dark:text-[#A3A8BA]">
                  CineScope only displays official verified promotional videos when available.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {verifiedVideos.map((vid) => (
                  <button
                    key={vid.key}
                    type="button"
                    onClick={() => setActiveVideo(vid)}
                    data-cursor-label="Watch trailer"
                    data-cursor-color="#FF655B"
                    className="cinema-poster-card group rounded-2xl overflow-hidden bg-white dark:bg-[#181C28] border border-[#E8E8E5] dark:border-[#2B3144] text-left shadow-xs"
                  >
                    <div className="relative aspect-video bg-[#17181C] overflow-hidden">
                      <img
                        src={vid.thumbnailUrl}
                        alt={vid.name}
                        loading="lazy"
                        className="w-full h-full object-cover transition-transform duration-400 group-hover:scale-[1.05]"
                      />
                      <div className="absolute inset-0 bg-[#11131B]/35 group-hover:bg-[#11131B]/15 transition-colors flex items-center justify-center">
                        <span className="w-12 h-12 rounded-full bg-[#FF655B] text-white flex items-center justify-center shadow-lg transition-transform group-hover:scale-110">
                          <Play className="w-5 h-5 fill-current ml-0.5" aria-hidden="true" />
                        </span>
                      </div>
                      <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-lg bg-[#11131B]/82 text-[11px] font-semibold text-white">
                        {vid.type}
                      </span>
                    </div>
                    <div className="p-3.5 space-y-1">
                      <p className="text-sm font-semibold text-[#17181C] dark:text-[#F6F7FA] line-clamp-1">
                        {vid.name}
                      </p>
                      <p className="text-[11px] text-[#5E6272] dark:text-[#A3A8BA]">
                        {vid.official ? 'Official YouTube release' : 'YouTube clip'}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Stills & Posters Gallery */}
          <div className="space-y-4">
            <div className="space-y-0.5">
              <h2 className="font-display text-xl font-bold text-[#17181C] dark:text-[#F6F7FA]">
                Official Stills &amp; Posters
              </h2>
              <p className="text-xs text-[#5E6272] dark:text-[#A3A8BA]">
                Click any frame to open the full-resolution gallery lightbox.
              </p>
            </div>

            {promotionalMedia.length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-[#181C28] border border-[#E8E8E5] dark:border-[#2B3144] p-6 text-center space-y-1.5">
                <ImageIcon className="w-6 h-6 text-[#8A90A6] mx-auto" aria-hidden="true" />
                <p className="text-sm font-semibold text-[#17181C] dark:text-[#F6F7FA]">
                  No additional stills available yet
                </p>
              </div>
            ) : (
              <div
                data-testid="movie-promotional-gallery"
                className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5"
              >
                {promotionalMedia.map((media, idx) => (
                  <button
                    key={media.url}
                    type="button"
                    onClick={() => setLightboxIndex(idx)}
                    data-cursor-label="Explore"
                    data-cursor-color={palette.accent}
                    className={`cinema-poster-card group relative rounded-2xl overflow-hidden bg-[#17181C] border border-[#E8E8E5] dark:border-[#2B3144] ${
                      media.kind === 'backdrop' ? 'col-span-2 aspect-video' : 'aspect-[2/3]'
                    }`}
                  >
                    <img
                      src={media.url}
                      alt={`${movie?.title || 'Film'} — ${media.label}`}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-400 group-hover:scale-[1.04]"
                    />
                    <span className="absolute bottom-2.5 left-2.5 px-2.5 py-0.5 rounded-lg bg-[#11131B]/75 backdrop-blur-sm text-[10px] font-semibold text-white">
                      {media.label}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* TAB 3: Cast, Crew & Production */}
      {activeTab === 'cast' && (
        <section data-testid="movie-cast-tab" className="space-y-8">
          {/* Cast Grid */}
          <div className="space-y-4">
            <h2 className="font-display text-xl font-bold text-[#17181C] dark:text-[#F6F7FA]">
              Featured Cast
            </h2>
            {castProfiles.length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-[#181C28] border border-[#E8E8E5] dark:border-[#2B3144] p-6 text-sm text-[#5E6272] dark:text-[#A3A8BA]">
                Cast credits are not listed for this release yet.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                {castProfiles.map((person) => (
                  <div
                    key={person.name}
                    className="rounded-2xl overflow-hidden bg-white dark:bg-[#181C28] border border-[#E8E8E5] dark:border-[#2B3144] flex flex-col"
                  >
                    <div className="aspect-[3/4] bg-[#F7F6F2] dark:bg-[#212636] overflow-hidden flex items-center justify-center">
                      {person.profileUrl ? (
                        <img
                          src={person.profileUrl}
                          alt={person.name}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span
                          className="w-12 h-12 rounded-full flex items-center justify-center font-display text-sm font-bold"
                          style={{
                            backgroundColor: palette.softBg,
                            color: palette.accentText,
                          }}
                        >
                          {getInitials(person.name)}
                        </span>
                      )}
                    </div>
                    <div className="p-3 space-y-0.5">
                      <p className="text-xs font-bold text-[#17181C] dark:text-[#F6F7FA] line-clamp-1">
                        {person.name}
                      </p>
                      {person.role && (
                        <p className="text-[11px] text-[#5E6272] dark:text-[#A3A8BA] line-clamp-1">
                          {person.role}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Key Crew + Production Details */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {(tmdbEnrichment?.crew?.length || tmdbEnrichment?.director) ? (
              <div className="rounded-2xl bg-white dark:bg-[#181C28] border border-[#E8E8E5] dark:border-[#2B3144] p-5 space-y-3">
                <h3 className="font-display text-lg font-bold text-[#17181C] dark:text-[#F6F7FA]">
                  Key Crew
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(tmdbEnrichment.crew && tmdbEnrichment.crew.length > 0
                    ? tmdbEnrichment.crew
                    : tmdbEnrichment.director
                      ? [{ name: tmdbEnrichment.director, job: 'Director', department: 'Directing' }]
                      : []
                  ).map((member, idx) => (
                    <div
                      key={`${member.name}-${member.job}-${idx}`}
                      className="p-3 rounded-xl bg-[#F7F6F2] dark:bg-[#212636]"
                    >
                      <p className="text-[11px] font-semibold text-[#526BFF] dark:text-[#7B90FF]">
                        {member.job}
                      </p>
                      <p className="text-sm font-semibold text-[#17181C] dark:text-[#F6F7FA]">
                        {member.name}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="rounded-2xl bg-white dark:bg-[#181C28] border border-[#E8E8E5] dark:border-[#2B3144] p-5 space-y-3">
              <h3 className="font-display text-lg font-bold text-[#17181C] dark:text-[#F6F7FA]">
                Production &amp; Release Facts
              </h3>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {tmdbEnrichment?.originalTitle && tmdbEnrichment.originalTitle !== movie?.title && (
                  <div className="p-3 rounded-xl bg-[#F7F6F2] dark:bg-[#212636]">
                    <dt className="text-[#5E6272] dark:text-[#A3A8BA]">Original Title</dt>
                    <dd className="font-semibold text-[#17181C] dark:text-[#F6F7FA] mt-0.5">
                      {tmdbEnrichment.originalTitle}
                    </dd>
                  </div>
                )}
                {tmdbEnrichment?.releaseStatus && (
                  <div className="p-3 rounded-xl bg-[#F7F6F2] dark:bg-[#212636]">
                    <dt className="text-[#5E6272] dark:text-[#A3A8BA]">Status</dt>
                    <dd className="font-semibold text-[#17181C] dark:text-[#F6F7FA] mt-0.5">
                      {tmdbEnrichment.releaseStatus}
                    </dd>
                  </div>
                )}
                {tmdbEnrichment?.productionCompanies && tmdbEnrichment.productionCompanies.length > 0 && (
                  <div className="p-3 rounded-xl bg-[#F7F6F2] dark:bg-[#212636] sm:col-span-2">
                    <dt className="text-[#5E6272] dark:text-[#A3A8BA]">Production Studios</dt>
                    <dd className="font-semibold text-[#17181C] dark:text-[#F6F7FA] mt-0.5">
                      {tmdbEnrichment.productionCompanies.join(', ')}
                    </dd>
                  </div>
                )}
                {tmdbEnrichment?.spokenLanguages && tmdbEnrichment.spokenLanguages.length > 0 && (
                  <div className="p-3 rounded-xl bg-[#F7F6F2] dark:bg-[#212636]">
                    <dt className="text-[#5E6272] dark:text-[#A3A8BA]">Spoken Languages</dt>
                    <dd className="font-semibold text-[#17181C] dark:text-[#F6F7FA] mt-0.5">
                      {tmdbEnrichment.spokenLanguages.join(', ')}
                    </dd>
                  </div>
                )}
                {tmdbEnrichment?.productionCountries && tmdbEnrichment.productionCountries.length > 0 && (
                  <div className="p-3 rounded-xl bg-[#F7F6F2] dark:bg-[#212636]">
                    <dt className="text-[#5E6272] dark:text-[#A3A8BA]">Countries</dt>
                    <dd className="font-semibold text-[#17181C] dark:text-[#F6F7FA] mt-0.5">
                      {tmdbEnrichment.productionCountries.join(', ')}
                    </dd>
                  </div>
                )}
                {formatCurrencyCompact(tmdbEnrichment?.budget) && (
                  <div className="p-3 rounded-xl bg-[#F7F6F2] dark:bg-[#212636]">
                    <dt className="text-[#5E6272] dark:text-[#A3A8BA]">Reported Budget</dt>
                    <dd className="font-mono font-semibold text-[#17181C] dark:text-[#F6F7FA] mt-0.5">
                      {formatCurrencyCompact(tmdbEnrichment?.budget)}
                    </dd>
                  </div>
                )}
                {formatCurrencyCompact(tmdbEnrichment?.revenue) && (
                  <div className="p-3 rounded-xl bg-[#F7F6F2] dark:bg-[#212636]">
                    <dt className="text-[#5E6272] dark:text-[#A3A8BA]">Reported Box Office</dt>
                    <dd className="font-mono font-semibold text-[#17181C] dark:text-[#F6F7FA] mt-0.5">
                      {formatCurrencyCompact(tmdbEnrichment?.revenue)}
                    </dd>
                  </div>
                )}
                {!tmdbEnrichment?.productionCompanies?.length &&
                  !tmdbEnrichment?.releaseStatus && (
                    <div className="sm:col-span-2 p-3 rounded-xl bg-[#F7F6F2] dark:bg-[#212636] text-[#5E6272] dark:text-[#A3A8BA]">
                      Additional studio metadata is not listed for this release yet.
                    </div>
                  )}
              </dl>

              {tmdbEnrichment?.keywords && tmdbEnrichment.keywords.length > 0 && (
                <div className="pt-2 space-y-1.5">
                  <p className="text-[11px] font-semibold text-[#5E6272] dark:text-[#A3A8BA]">
                    Themes &amp; Keywords
                  </p>
                  <p className="text-xs text-[#434756] dark:text-[#C5CADB] leading-relaxed">
                    {tmdbEnrichment.keywords.join(' · ')}
                  </p>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* TAB 4: Movie DNA & MoodMatch */}
      {activeTab === 'dna' && movie && (
        <section data-testid="movie-dna-tab" className="space-y-6">
          <MovieDnaCard
            movie={movie}
            tmdb={tmdbEnrichment}
            compareCandidates={knownMovies}
            onSelectSimilarMovie={onSelectMovie}
            allowComparison={knownMovies.length > 1}
          />
        </section>
      )}

      {/* TAB 5: Audience & Community Reviews */}
      {activeTab === 'reviews' && (
        <section data-testid="movie-reviews-tab" className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Submit Your Own Review */}
          <form
            onSubmit={handleSubmitReview}
            className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#242831] border border-[#E6E3DC] dark:border-[#333946] p-5 space-y-4 self-start"
          >
            <div className="space-y-1">
              <h2 className="font-display text-lg font-bold text-[#1A1C22] dark:text-[#F3EEE5]">
                Share your take
              </h2>
              <p className="text-xs text-[#4D515E] dark:text-[#B1B4BC]">
                Saved locally to your CineScope film journal.
              </p>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-[#1A1C22] dark:text-[#F3EEE5]">
                Your Rating
              </span>
              <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Star rating">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setReviewRating(star)}
                    aria-label={`${star} out of 5 stars`}
                    className="p-1.5 rounded-lg hover:bg-[#F6F4EF] dark:hover:bg-[#1C1F25] transition-colors"
                  >
                    <Star
                      className={`w-5 h-5 ${
                        star <= reviewRating
                          ? 'fill-[#D9B779] text-[#D9B779]'
                          : 'text-[#D4D6DC] dark:text-[#3A4150]'
                      }`}
                    />
                  </button>
                ))}
                <span className="ml-1 font-mono text-xs font-bold text-[#1A1C22] dark:text-[#F3EEE5]">
                  {reviewRating}/5
                </span>
              </div>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#1A1C22] dark:text-[#F3EEE5]">
                Name (optional)
              </span>
              <input
                type="text"
                value={reviewAuthor}
                onChange={(e) => setReviewAuthor(e.target.value)}
                placeholder="Your name"
                className="w-full min-h-[40px] px-3.5 rounded-xl bg-[#F6F4EF] dark:bg-[#1C1F25] border border-[#E6E3DC] dark:border-[#333946] text-sm text-[#1A1C22] dark:text-[#F3EEE5] focus:outline-none focus:border-[#FF6B61]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#1A1C22] dark:text-[#F3EEE5]">
                Your Review
              </span>
              <textarea
                rows={4}
                required
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder={`What stood out about ${movie?.title || 'this film'}?`}
                className="w-full p-3.5 rounded-xl bg-[#F6F4EF] dark:bg-[#1C1F25] border border-[#E6E3DC] dark:border-[#333946] text-sm text-[#1A1C22] dark:text-[#F3EEE5] focus:outline-none focus:border-[#FF6B61]"
              />
            </label>

            <button
              type="submit"
              data-testid="submit-movie-review-btn"
              className="cinema-btn cinema-cta-sweep w-full min-h-[42px] px-4 rounded-xl bg-[#FF6B61] hover:bg-[#EC594F] text-[#15171C] text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Post Review</span>
            </button>
          </form>

          {/* Reviews Feed (User Reviews + Verified TMDB Reviews — zero fake pre-seeded reviews) */}
          <div className="lg:col-span-7 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#1A1C22] dark:text-[#F3EEE5]">
              Audience Perspectives ({totalReviewsCount})
            </h2>

            {totalReviewsCount === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-[#242831] border border-[#E6E3DC] dark:border-[#333946] p-8 text-center space-y-2">
                <Film className="w-6 h-6 text-[#D9B779] mx-auto" aria-hidden="true" />
                <p className="text-sm font-semibold text-[#1A1C22] dark:text-[#F3EEE5]">
                  No reviews yet for {movie?.title}
                </p>
                <p className="text-xs text-[#4D515E] dark:text-[#B1B4BC]">
                  Be the first to add your thoughts on the left — CineScope never displays fabricated reviews.
                </p>
              </div>
            ) : (
              <div className="space-y-3.5">
                {userReviews.map((rev) => (
                  <article
                    key={rev.id}
                    data-testid={`user-review-${rev.id}`}
                    className="rounded-2xl bg-white dark:bg-[#242831] border border-[#E6E3DC] dark:border-[#333946] p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-[#1A1C22] dark:text-[#F3EEE5]">
                          {rev.author}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-[#D9B779]/18 text-[#945B13] dark:text-[#D9B779] font-mono text-[11px] font-bold">
                          ★ {rev.rating}/5
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteReview(rev.id)}
                        aria-label="Delete your review"
                        className="p-1.5 rounded-lg text-[#4D515E] dark:text-[#B1B4BC] hover:text-[#E87878] transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-sm text-[#3A3E4B] dark:text-[#D5D1C8] leading-relaxed">
                      {rev.comment}
                    </p>
                  </article>
                ))}

                {tmdbReviews.map((rev) => (
                  <article
                    key={rev.id}
                    className="rounded-2xl bg-white dark:bg-[#242831] border border-[#E6E3DC] dark:border-[#333946] p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-[#1A1C22] dark:text-[#F3EEE5]">
                          {rev.author}
                        </span>
                        <span className="text-[11px] font-medium text-[#71B8A4]">
                          TMDB Review
                        </span>
                      </div>
                      {typeof rev.rating === 'number' && (
                        <span className="font-mono text-xs font-bold text-[#D9B779]">
                          ★ {rev.rating}/10
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-[#3A3E4B] dark:text-[#D5D1C8] leading-relaxed">
                      {rev.content}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Inline YouTube Video Player Modal */}
      {activeVideo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeVideo.name}
          data-testid="movie-video-modal"
          className="fixed inset-0 z-50 bg-[#11131B]/82 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setActiveVideo(null)}
        >
          <div
            className="w-full max-w-4xl rounded-3xl overflow-hidden bg-[#11131B] border border-white/15 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 flex items-center justify-between gap-3 border-b border-white/10">
              <div className="min-w-0">
                <span className="text-[11px] font-semibold text-[#FF655B]">
                  {activeVideo.type}
                </span>
                <h3 className="text-sm font-bold text-white truncate">{activeVideo.name}</h3>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={activeVideo.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium text-white inline-flex items-center gap-1.5"
                >
                  <span>YouTube</span>
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
                <button
                  type="button"
                  onClick={() => setActiveVideo(null)}
                  aria-label="Close video player"
                  className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="aspect-video w-full bg-black">
              <iframe
                src={`${activeVideo.embedUrl}?autoplay=1&rel=0`}
                title={activeVideo.name}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="w-full h-full border-0"
              />
            </div>
          </div>
        </div>
      )}

      {/* Full-Resolution Stills & Posters Lightbox Modal */}
      {lightboxIndex !== null && promotionalMedia[lightboxIndex] && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Image gallery lightbox"
          data-testid="movie-image-lightbox"
          className="fixed inset-0 z-50 bg-[#11131B]/88 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setLightboxIndex(null)}
        >
          <div
            className="relative max-w-5xl w-full flex flex-col items-center gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-full flex items-center justify-between text-white text-xs px-1">
              <span className="font-semibold">
                {promotionalMedia[lightboxIndex].label} ({lightboxIndex + 1} /{' '}
                {promotionalMedia.length})
              </span>
              <button
                type="button"
                onClick={() => setLightboxIndex(null)}
                aria-label="Close image preview"
                className="w-9 h-9 rounded-xl bg-white/12 hover:bg-white/20 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative flex items-center justify-center w-full">
              {promotionalMedia.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIndex(
                      (lightboxIndex - 1 + promotionalMedia.length) % promotionalMedia.length,
                    )
                  }
                  aria-label="Previous image"
                  className="absolute left-2 z-10 w-10 h-10 rounded-full bg-[#11131B]/75 text-white hover:bg-[#526BFF] flex items-center justify-center transition-colors"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              )}

              <img
                src={promotionalMedia[lightboxIndex].url}
                alt={`${movie?.title || 'Film'} — ${promotionalMedia[lightboxIndex].label}`}
                referrerPolicy="no-referrer"
                className="max-h-[78vh] w-auto max-w-full rounded-2xl shadow-2xl object-contain"
              />

              {promotionalMedia.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIndex((lightboxIndex + 1) % promotionalMedia.length)
                  }
                  aria-label="Next image"
                  className="absolute right-2 z-10 w-10 h-10 rounded-full bg-[#11131B]/75 text-white hover:bg-[#526BFF] flex items-center justify-center transition-colors"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Streamlined Seat Quantity Modal */}
      <SeatQuantityModal
        open={Boolean(modalShowSummary)}
        show={modalShowSummary}
        loading={modalLoading}
        errorMessage={modalError}
        onClose={() => {
          if (!modalLoading) {
            setSelectedShowItem(null);
            setModalError(null);
          }
        }}
        onConfirmChooseSeats={(qty) => void handleConfirmChooseSeats(qty)}
        onRetry={(qty) => void handleConfirmChooseSeats(qty)}
      />
    </div>
  );
};
