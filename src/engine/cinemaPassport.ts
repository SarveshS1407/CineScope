import type { Booking } from '../domain/types';

export interface CinemaMilestone {
  id: string;
  title: string;
  description: string;
  achieved: boolean;
  progressText: string;
}

export interface CinemaPassportStats {
  confirmedVisits: number;
  upcomingBookings: number;
  pastVisits: number;
  uniqueMoviesCount: number;
  uniqueCinemasCount: number;
  formatsExperienced: string[];
  favouriteCinema: string | null;
  mostUsedFormat: string | null;
  favouriteMovie: string | null;
  yearlyCounts: Array<{ year: string; visits: number }>;
  milestones: CinemaMilestone[];
  currentYearRecap: {
    year: string;
    visits: number;
    cinemasExplored: number;
    formatsExperienced: string[];
    favouriteCinema: string | null;
    favouriteMovie: string | null;
    unlockedMilestones: number;
  };
}

/**
 * Computes Cinema Passport statistics strictly from verified, non-cancelled bookings.
 * Unconfirmed or cancelled bookings are never counted as theatre visits.
 */
export function computeCinemaPassport(
  bookings: Booking[],
  savedFavouriteCount: number = 0,
): CinemaPassportStats {
  const confirmed = bookings.filter(
    (b) => b.bookingStatus === 'UPCOMING' || b.bookingStatus === 'PAST',
  );
  const upcoming = confirmed.filter((b) => b.bookingStatus === 'UPCOMING');
  const past = confirmed.filter((b) => b.bookingStatus === 'PAST');

  const movieFreq = new Map<string, number>();
  const cinemaFreq = new Map<string, number>();
  const formatFreq = new Map<string, number>();
  const yearFreq = new Map<string, number>();

  for (const b of confirmed) {
    movieFreq.set(b.movieTitle, (movieFreq.get(b.movieTitle) ?? 0) + 1);
    cinemaFreq.set(b.cinemaName, (cinemaFreq.get(b.cinemaName) ?? 0) + 1);
    if (b.format) formatFreq.set(b.format, (formatFreq.get(b.format) ?? 0) + 1);
    const yr = (b.date || b.createdAt || '').slice(0, 4);
    if (/^\d{4}$/.test(yr)) {
      yearFreq.set(yr, (yearFreq.get(yr) ?? 0) + 1);
    }
  }

  const pickTop = (m: Map<string, number>): string | null => {
    let best: string | null = null;
    let max = 0;
    for (const [k, v] of m.entries()) {
      if (v > max) {
        max = v;
        best = k;
      }
    }
    return best;
  };

  const formatsExperienced = Array.from(formatFreq.keys()).sort();
  const hasImax = formatsExperienced.some((f) => /\bimax\b/i.test(f));

  const milestones: CinemaMilestone[] = [
    {
      id: 'first_ticket',
      title: 'Opening Night',
      description: 'Complete your first confirmed theatre booking on CineScope.',
      achieved: confirmed.length >= 1,
      progressText: `${Math.min(1, confirmed.length)} / 1 visit`,
    },
    {
      id: 'venue_explorer',
      title: 'Auditorium Explorer',
      description: 'Visit 3 different cinema venues.',
      achieved: cinemaFreq.size >= 3,
      progressText: `${Math.min(3, cinemaFreq.size)} / 3 venues`,
    },
    {
      id: 'imax_pioneer',
      title: 'Large-Format Pioneer',
      description: 'Experience a confirmed IMAX screening.',
      achieved: hasImax,
      progressText: hasImax ? 'Unlocked' : '0 / 1 IMAX screening',
    },
    {
      id: 'cinephile_curator',
      title: 'Personal Watchlist Curator',
      description: 'Save 3 or more films to your personal favourites.',
      achieved: savedFavouriteCount >= 3,
      progressText: `${Math.min(3, savedFavouriteCount)} / 3 saved`,
    },
    {
      id: 'regular_patron',
      title: 'Silver Screen Regular',
      description: 'Log 5 confirmed theatre bookings.',
      achieved: confirmed.length >= 5,
      progressText: `${Math.min(5, confirmed.length)} / 5 visits`,
    },
  ];

  const currentYear = String(new Date().getFullYear());
  const yearlyCounts = Array.from(yearFreq.entries())
    .map(([year, visits]) => ({ year, visits }))
    .sort((a, b) => b.year.localeCompare(a.year));

  const thisYearBookings = confirmed.filter((b) =>
    (b.date || b.createdAt || '').startsWith(currentYear),
  );
  const thisYearCinemas = new Set(thisYearBookings.map((b) => b.cinemaName));
  const thisYearFormats = Array.from(
    new Set(thisYearBookings.map((b) => b.format).filter(Boolean)),
  );

  return {
    confirmedVisits: confirmed.length,
    upcomingBookings: upcoming.length,
    pastVisits: past.length,
    uniqueMoviesCount: movieFreq.size,
    uniqueCinemasCount: cinemaFreq.size,
    formatsExperienced,
    favouriteCinema: pickTop(cinemaFreq),
    mostUsedFormat: pickTop(formatFreq),
    favouriteMovie: pickTop(movieFreq),
    yearlyCounts,
    milestones,
    currentYearRecap: {
      year: currentYear,
      visits: thisYearBookings.length,
      cinemasExplored: thisYearCinemas.size,
      formatsExperienced: thisYearFormats,
      favouriteCinema: pickTop(cinemaFreq),
      favouriteMovie: pickTop(movieFreq),
      unlockedMilestones: milestones.filter((m) => m.achieved).length,
    },
  };
}

/**
 * Generates a standard RFC 5545 .ics calendar reminder for a confirmed booking.
 */
export function buildBookingCalendarIcs(booking: Booking): string {
  const cleanDate = booking.date.replace(/-/g, '');
  const timeMatch = booking.startTime.match(/(\d{1,2}):(\d{2})/);
  const hh = timeMatch ? timeMatch[1].padStart(2, '0') : '19';
  const mm = timeMatch ? timeMatch[2].padStart(2, '0') : '00';
  const startStamp = `${cleanDate}T${hh}${mm}00`;
  const endHour = String((Number(hh) + 2) % 24).padStart(2, '0');
  const endStamp = `${cleanDate}T${endHour}${mm}00`;

  const escapeText = (s: string) => s.replace(/[\\,;]/g, '\\$&').replace(/\n/g, '\\n');

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//CineScope//Smart Ticket Wallet//EN',
    'BEGIN:VEVENT',
    `UID:${booking.id}@cinescope`,
    `DTSTART:${startStamp}`,
    `DTEND:${endStamp}`,
    `SUMMARY:${escapeText(`${booking.movieTitle} (${booking.format})`)}`,
    `LOCATION:${escapeText(`${booking.cinemaName}${booking.cinemaLocality ? `, ${booking.cinemaLocality}` : ''}`)}`,
    `DESCRIPTION:${escapeText(`Seats: ${booking.seatIds.join(', ')} | Auditorium: ${booking.auditoriumName} | Ref: ${booking.bookingReference}`)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}
