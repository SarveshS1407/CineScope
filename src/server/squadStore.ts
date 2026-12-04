import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SQUAD_STORE_PATH = path.resolve(__dirname, '../../.cinescope-squads.json');

const SQUAD_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_PARTICIPANTS = 20;
const MAX_SUGGESTIONS = 12;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export interface SquadParticipant {
  id: string;
  name: string;
  isHost: boolean;
  joinedAt: string;
}

export interface SquadMovieSuggestion {
  movieId: string;
  title: string;
  posterUrl: string | null;
  languages: string[];
  genres: string[];
  suggestedBy: string;
  votes: string[]; // participant IDs
}

export interface SquadShowtimeSuggestion {
  showtimeId: string;
  cinemaId: string;
  cinemaName: string;
  cinemaLocality: string | null;
  movieId: string;
  movieTitle: string;
  moviePosterUrl: string | null;
  screenName: string;
  date: string;
  startTime12: string;
  startTime24: string;
  language: string;
  format: string;
  minPrice: number | null;
  suggestedBy: string;
  votes: string[]; // participant IDs
}

export interface SquadSession {
  code: string;
  title: string;
  city: string;
  createdAt: string;
  expiresAt: string;
  hostParticipantId: string;
  participants: SquadParticipant[];
  movieSuggestions: SquadMovieSuggestion[];
  showtimeSuggestions: SquadShowtimeSuggestion[];
  selectedShowtimeId: string | null;
  activityLog: Array<{ id: string; text: string; at: string }>;
}

type SquadListener = (session: SquadSession) => void;

const sessions = new Map<string, SquadSession>();
const listenersByCode = new Map<string, Set<SquadListener>>();

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

function generateSquadCode(): string {
  for (let attempt = 0; attempt < 25; attempt++) {
    const bytes = crypto.randomBytes(6);
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
    }
    if (!sessions.has(code)) return code;
  }
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

export function isValidSquadCode(code: string): boolean {
  return /^[A-Z0-9]{6}$/.test(code);
}

function purgeExpired(): void {
  const now = Date.now();
  let changed = false;
  for (const [code, session] of sessions.entries()) {
    if (new Date(session.expiresAt).getTime() <= now) {
      sessions.delete(code);
      changed = true;
    }
  }
  if (changed) persistSquads();
}

function loadSquads(): void {
  try {
    if (!fs.existsSync(SQUAD_STORE_PATH)) return;
    const raw = fs.readFileSync(SQUAD_STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const now = Date.now();
      for (const item of parsed) {
        if (
          item &&
          typeof item.code === 'string' &&
          isValidSquadCode(item.code) &&
          new Date(item.expiresAt).getTime() > now
        ) {
          sessions.set(item.code, item as SquadSession);
        }
      }
    }
  } catch {
    // ignore corrupt local state
  }
}

function persistSquads(): void {
  try {
    fs.writeFileSync(
      SQUAD_STORE_PATH,
      JSON.stringify(Array.from(sessions.values()), null, 2),
      'utf-8',
    );
  } catch {
    // ignore write failures in restricted environments
  }
}

function notifyListeners(session: SquadSession): void {
  const subs = listenersByCode.get(session.code);
  if (!subs || subs.size === 0) return;
  for (const listener of subs) {
    try {
      listener(session);
    } catch {
      // ignore closed listener
    }
  }
}

function pushActivity(session: SquadSession, text: string): void {
  session.activityLog.unshift({
    id: generateId('act'),
    text,
    at: new Date().toISOString(),
  });
  if (session.activityLog.length > 25) {
    session.activityLog.length = 25;
  }
}

loadSquads();

export function subscribeToSquad(code: string, listener: SquadListener): () => void {
  const cleanCode = code.trim().toUpperCase();
  let set = listenersByCode.get(cleanCode);
  if (!set) {
    set = new Set();
    listenersByCode.set(cleanCode, set);
  }
  set.add(listener);
  return () => {
    set?.delete(listener);
    if (set && set.size === 0) {
      listenersByCode.delete(cleanCode);
    }
  };
}

export function getSquadSession(code: string): SquadSession | null {
  purgeExpired();
  const cleanCode = code.trim().toUpperCase();
  if (!isValidSquadCode(cleanCode)) return null;
  return sessions.get(cleanCode) ?? null;
}

export function createSquadSession(input: {
  hostName: string;
  city: string;
  title?: string;
}): { session: SquadSession; participant: SquadParticipant } {
  purgeExpired();
  const hostName = sanitizeText(input.hostName, 40) || 'Cinema Host';
  const city = sanitizeText(input.city, 40) || 'Chennai';
  const title = sanitizeText(input.title, 60) || `${city} Movie Night`;
  const code = generateSquadCode();
  const now = Date.now();
  const host: SquadParticipant = {
    id: generateId('mem'),
    name: hostName,
    isHost: true,
    joinedAt: new Date(now).toISOString(),
  };

  const session: SquadSession = {
    code,
    title,
    city,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + SQUAD_TTL_MS).toISOString(),
    hostParticipantId: host.id,
    participants: [host],
    movieSuggestions: [],
    showtimeSuggestions: [],
    selectedShowtimeId: null,
    activityLog: [
      {
        id: generateId('act'),
        text: `${host.name} started a CineScope Squad for ${city}.`,
        at: new Date(now).toISOString(),
      },
    ],
  };

  sessions.set(code, session);
  persistSquads();
  return { session, participant: host };
}

export function joinSquadSession(input: {
  code: string;
  participantName: string;
}): { session: SquadSession; participant: SquadParticipant } | { error: string; status: number } {
  const session = getSquadSession(input.code);
  if (!session) {
    return { error: 'Squad session not found or expired.', status: 404 };
  }
  if (session.participants.length >= MAX_PARTICIPANTS) {
    return { error: `This Squad has reached the maximum of ${MAX_PARTICIPANTS} members.`, status: 409 };
  }
  const cleanName = sanitizeText(input.participantName, 40);
  if (!cleanName) {
    return { error: 'Please enter a display name to join this Squad.', status: 400 };
  }

  const participant: SquadParticipant = {
    id: generateId('mem'),
    name: cleanName,
    isHost: false,
    joinedAt: new Date().toISOString(),
  };
  session.participants.push(participant);
  pushActivity(session, `${participant.name} joined the Squad.`);
  persistSquads();
  notifyListeners(session);
  return { session, participant };
}

export function suggestMovieToSquad(input: {
  code: string;
  participantId: string;
  movieId: string;
  title: string;
  posterUrl?: string | null;
  languages?: string[];
  genres?: string[];
}): { session: SquadSession } | { error: string; status: number } {
  const session = getSquadSession(input.code);
  if (!session) return { error: 'Squad session not found or expired.', status: 404 };
  const member = session.participants.find((p) => p.id === input.participantId);
  if (!member) return { error: 'Join the Squad before suggesting movies.', status: 403 };

  const movieId = sanitizeText(input.movieId, 80);
  const title = sanitizeText(input.title, 120);
  if (!movieId || !title) {
    return { error: 'Valid movie details are required.', status: 400 };
  }

  const existing = session.movieSuggestions.find((m) => m.movieId === movieId);
  if (existing) {
    if (!existing.votes.includes(member.id)) {
      existing.votes.push(member.id);
      pushActivity(session, `${member.name} upvoted "${existing.title}".`);
      persistSquads();
      notifyListeners(session);
    }
    return { session };
  }

  if (session.movieSuggestions.length >= MAX_SUGGESTIONS) {
    return { error: `Up to ${MAX_SUGGESTIONS} movies can be shortlisted per Squad.`, status: 409 };
  }

  session.movieSuggestions.push({
    movieId,
    title,
    posterUrl: typeof input.posterUrl === 'string' ? input.posterUrl.slice(0, 500) : null,
    languages: Array.isArray(input.languages)
      ? input.languages.map((l) => sanitizeText(l, 24)).filter(Boolean).slice(0, 4)
      : [],
    genres: Array.isArray(input.genres)
      ? input.genres.map((g) => sanitizeText(g, 24)).filter(Boolean).slice(0, 4)
      : [],
    suggestedBy: member.name,
    votes: [member.id],
  });
  pushActivity(session, `${member.name} suggested "${title}".`);
  persistSquads();
  notifyListeners(session);
  return { session };
}

export function toggleMovieVoteInSquad(input: {
  code: string;
  participantId: string;
  movieId: string;
}): { session: SquadSession } | { error: string; status: number } {
  const session = getSquadSession(input.code);
  if (!session) return { error: 'Squad session not found or expired.', status: 404 };
  const member = session.participants.find((p) => p.id === input.participantId);
  if (!member) return { error: 'Join the Squad before voting.', status: 403 };

  const movie = session.movieSuggestions.find((m) => m.movieId === input.movieId);
  if (!movie) return { error: 'Movie suggestion not found in this Squad.', status: 404 };

  const idx = movie.votes.indexOf(member.id);
  if (idx >= 0) {
    movie.votes.splice(idx, 1);
  } else {
    movie.votes.push(member.id);
    pushActivity(session, `${member.name} voted for "${movie.title}".`);
  }
  persistSquads();
  notifyListeners(session);
  return { session };
}

export function suggestShowtimeToSquad(input: {
  code: string;
  participantId: string;
  showtime: Omit<SquadShowtimeSuggestion, 'suggestedBy' | 'votes'>;
}): { session: SquadSession } | { error: string; status: number } {
  const session = getSquadSession(input.code);
  if (!session) return { error: 'Squad session not found or expired.', status: 404 };
  const member = session.participants.find((p) => p.id === input.participantId);
  if (!member) return { error: 'Join the Squad before adding showtimes.', status: 403 };

  const s = input.showtime;
  const showtimeId = sanitizeText(s?.showtimeId, 80);
  const cinemaId = sanitizeText(s?.cinemaId, 80);
  const cinemaName = sanitizeText(s?.cinemaName, 120);
  const movieId = sanitizeText(s?.movieId, 80);
  const movieTitle = sanitizeText(s?.movieTitle, 120);
  if (!showtimeId || !cinemaId || !cinemaName || !movieId || !movieTitle) {
    return { error: 'Complete showtime details are required.', status: 400 };
  }

  const existing = session.showtimeSuggestions.find((item) => item.showtimeId === showtimeId);
  if (existing) {
    if (!existing.votes.includes(member.id)) {
      existing.votes.push(member.id);
      pushActivity(session, `${member.name} voted for ${existing.startTime12} at ${existing.cinemaName}.`);
      persistSquads();
      notifyListeners(session);
    }
    return { session };
  }

  if (session.showtimeSuggestions.length >= MAX_SUGGESTIONS) {
    return { error: `Up to ${MAX_SUGGESTIONS} showtimes can be shortlisted per Squad.`, status: 409 };
  }

  session.showtimeSuggestions.push({
    showtimeId,
    cinemaId,
    cinemaName,
    cinemaLocality: sanitizeText(s.cinemaLocality, 80) || null,
    movieId,
    movieTitle,
    moviePosterUrl: typeof s.moviePosterUrl === 'string' ? s.moviePosterUrl.slice(0, 500) : null,
    screenName: sanitizeText(s.screenName, 60) || 'Screen',
    date: sanitizeText(s.date, 20),
    startTime12: sanitizeText(s.startTime12, 20),
    startTime24: sanitizeText(s.startTime24, 20),
    language: sanitizeText(s.language, 30),
    format: sanitizeText(s.format, 30),
    minPrice: typeof s.minPrice === 'number' && Number.isFinite(s.minPrice) ? s.minPrice : null,
    suggestedBy: member.name,
    votes: [member.id],
  });
  pushActivity(session, `${member.name} added ${s.startTime12} at ${cinemaName}.`);
  persistSquads();
  notifyListeners(session);
  return { session };
}

export function toggleShowtimeVoteInSquad(input: {
  code: string;
  participantId: string;
  showtimeId: string;
}): { session: SquadSession } | { error: string; status: number } {
  const session = getSquadSession(input.code);
  if (!session) return { error: 'Squad session not found or expired.', status: 404 };
  const member = session.participants.find((p) => p.id === input.participantId);
  if (!member) return { error: 'Join the Squad before voting.', status: 403 };

  const target = session.showtimeSuggestions.find((st) => st.showtimeId === input.showtimeId);
  if (!target) return { error: 'Showtime option not found in this Squad.', status: 404 };

  const idx = target.votes.indexOf(member.id);
  if (idx >= 0) {
    target.votes.splice(idx, 1);
  } else {
    target.votes.push(member.id);
    pushActivity(session, `${member.name} voted for ${target.startTime12} at ${target.cinemaName}.`);
  }
  persistSquads();
  notifyListeners(session);
  return { session };
}
