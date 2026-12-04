import type {
  AudioTechnology,
  AuditoriumSpec,
  Cinema,
  CityName,
  Movie,
  ScreenFormat,
  Show,
} from '../domain/types';

export const CITIES: CityName[] = [
  'Chennai',
  'Bengaluru',
  'Hyderabad',
  'Mumbai',
  'Delhi NCR',
  'Pune',
  'Kolkata',
  'Kochi',
  'Ahmedabad',
  'Coimbatore',
  'Jaipur',
  'Lucknow',
  'Chandigarh',
  'Indore',
  'Visakhapatnam',
];

export const LANGUAGES = [
  'All',
  'Tamil',
  'English',
  'Hindi',
  'Telugu',
  'Malayalam',
  'Kannada',
  'Marathi',
  'Bengali',
];

export const SCREEN_FORMATS: ScreenFormat[] = [
  'IMAX 2D',
  'IMAX 3D',
  'Dolby Atmos',
  'Dolby Cinema',
  '4DX',
  'ScreenX',
  '3D',
  '2D Standard',
];

export const AUDIO_TECHNOLOGIES: AudioTechnology[] = [
  'Dolby Atmos',
  'IMAX 12-Channel',
  'Dolby Digital 7.1',
  'DTS:X',
  'Dolby 5.1',
];

export const GENRES = [
  'All',
  'Action',
  'Drama',
  'Thriller',
  'Comedy',
  'Sci-Fi',
  'Romance',
  'Horror',
];

export const ASSETS = {
  heroAuditorium: '/src/assets/images/hero_cinema_auditorium_1795246227011.jpg',
};

export interface ShowDateOption {
  iso: string;
  dayShort: string;
  dateNum: string;
  monthShort: string;
}

function buildUpcomingDates(days = 7): ShowDateOption[] {
  const out: ShowDateOption[] = [];
  const base = new Date();
  for (let i = 0; i < days; i++) {
    const d = new Date(base.getTime() + i * 24 * 60 * 60 * 1000);
    const iso = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d);
    const dayShort =
      i === 0
        ? 'Today'
        : i === 1
          ? 'Tomorrow'
          : new Intl.DateTimeFormat('en-US', {
              timeZone: 'Asia/Kolkata',
              weekday: 'short',
            }).format(d);
    const dateNum = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
    }).format(d);
    const monthShort = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kolkata',
      month: 'short',
    }).format(d);
    out.push({ iso, dayShort, dateNum, monthShort });
  }
  return out;
}

export const SHOW_DATES: ShowDateOption[] = buildUpcomingDates(7);

/**
 * CineScope NEVER ships fabricated movies, cinemas, auditoriums, or showtimes.
 * All theatrical listings originate exclusively from live District MCP responses.
 */
export const MOVIES: Movie[] = [];
export const CINEMAS: Cinema[] = [];
export const AUDITORIUM_SPECS: AuditoriumSpec[] = [];
export const SHOWS: Show[] = [];
