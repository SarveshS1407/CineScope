/**
 * Pure, deterministic interaction & motion engine for CineScope.
 * Decoupled from React/DOM so every rule is fast and directly unit-testable.
 */

export interface SessionAccentTheme {
  id: 'cinema_coral' | 'champagne_premiere' | 'teal_film' | 'midnight_blue' | 'warm_burgundy';
  name: string;
  tagline: string;
  accent: string;
  accentHover: string;
  /** Accessible deeper shade for text on light surfaces */
  accentText: string;
  /** Accessible luminous shade for text on Cinema Midnight dark surfaces */
  accentDarkText: string;
  softBg: string;
  darkSoftBg: string;
  inkOnAccent: '#FFFFFF' | '#15171C';
  secondary: string;
  tertiary: string;
  particleColors: readonly [string, string, string];
}

/**
 * Curated Cinema Midnight accent modes:
 * 1. Cinema Coral       (#FF6B61) — signature primary
 * 2. Champagne Premiere (#D9B779) — warm editorial gold
 * 3. Teal Film          (#71B8A4) — poised film-stock teal
 * 4. Midnight Blue      (#8295D8) — cool projection blue
 * No purple primary, no cyberpunk neon.
 */
export const SESSION_ACCENT_THEMES: readonly SessionAccentTheme[] = [
  {
    id: 'cinema_coral',
    name: 'Cinema Coral',
    tagline: 'Signature projector coral with champagne highlights',
    accent: '#FF6B61',
    accentHover: '#EC594F',
    accentText: '#C9382F',
    accentDarkText: '#FF867E',
    softBg: '#FFF1F0',
    darkSoftBg: 'rgba(255, 107, 97, 0.14)',
    inkOnAccent: '#FFFFFF',
    secondary: '#D9B779',
    tertiary: '#71B8A4',
    particleColors: ['#FF6B61', '#D9B779', '#71B8A4'],
  },
  {
    id: 'champagne_premiere',
    name: 'Champagne Premiere',
    tagline: 'Warm 70mm gold with soft coral accents',
    accent: '#D9B779',
    accentHover: '#C6A364',
    accentText: '#8C6726',
    accentDarkText: '#E5CA94',
    softBg: '#FBF5E8',
    darkSoftBg: 'rgba(217, 183, 121, 0.15)',
    inkOnAccent: '#15171C',
    secondary: '#FF6B61',
    tertiary: '#8295D8',
    particleColors: ['#D9B779', '#FF6B61', '#F3EEE5'],
  },
  {
    id: 'teal_film',
    name: 'Teal Film',
    tagline: 'Muted cinema teal paired with champagne light',
    accent: '#71B8A4',
    accentHover: '#5DA591',
    accentText: '#1E6E5B',
    accentDarkText: '#8BCAB8',
    softBg: '#ECF7F4',
    darkSoftBg: 'rgba(113, 184, 164, 0.15)',
    inkOnAccent: '#15171C',
    secondary: '#D9B779',
    tertiary: '#8295D8',
    particleColors: ['#71B8A4', '#D9B779', '#FF6B61'],
  },
  {
    id: 'midnight_blue',
    name: 'Midnight Blue',
    tagline: 'Late-show slate blue with warm champagne trim',
    accent: '#8295D8',
    accentHover: '#6E82C8',
    accentText: '#3E4F94',
    accentDarkText: '#A0B1EA',
    softBg: '#EFF2FB',
    darkSoftBg: 'rgba(130, 149, 216, 0.16)',
    inkOnAccent: '#15171C',
    secondary: '#D9B779',
    tertiary: '#71B8A4',
    particleColors: ['#8295D8', '#D9B779', '#71B8A4'],
  },
  {
    id: 'warm_burgundy',
    name: 'Warm Burgundy',
    tagline: 'Velvet cinema auditorium rose with champagne gold',
    accent: '#C95D6D',
    accentHover: '#B54C5C',
    accentText: '#963444',
    accentDarkText: '#E68593',
    softBg: '#FDF0F2',
    darkSoftBg: 'rgba(201, 93, 109, 0.16)',
    inkOnAccent: '#FFFFFF',
    secondary: '#D9B779',
    tertiary: '#71B8A4',
    particleColors: ['#C95D6D', '#D9B779', '#FF6B61'],
  },
] as const;

export const CINEMA_MOTION_TIMING = {
  microMs: 150,
  hoverMs: 240,
  transitionMs: 340,
  cinematicMs: 620,
  particleLifetimeRange: [550, 1350] as const,
} as const;

export function resolveSessionAccentTheme(
  storedId: string | null | undefined,
  seed = 0,
): SessionAccentTheme {
  if (storedId) {
    const found = SESSION_ACCENT_THEMES.find((t) => t.id === storedId);
    if (found) return found;
  }
  // Default calmly to Cinema Coral on seed 0; deterministic subtle selection otherwise
  const normalized = Math.abs(Math.floor(seed * 1000)) % SESSION_ACCENT_THEMES.length;
  return SESSION_ACCENT_THEMES[normalized] ?? SESSION_ACCENT_THEMES[0];
}

export function getNextSessionAccentTheme(currentId: string): SessionAccentTheme {
  const idx = SESSION_ACCENT_THEMES.findIndex((t) => t.id === currentId);
  if (idx === -1) return SESSION_ACCENT_THEMES[0];
  return SESSION_ACCENT_THEMES[(idx + 1) % SESSION_ACCENT_THEMES.length];
}

export interface DynamicAccentTimerInput {
  enabled: boolean;
  reducedMotion: boolean;
  nowMs: number;
  lastChangeMs: number;
  /** Minimum interval between gentle accent shifts (defaults to 75s) */
  intervalMs?: number;
}

/**
 * Determines whether the subtle background accent drift should advance to the next curated mode.
 * Never flashes or advances rapidly; always respects user disable toggle & reduced-motion.
 */
export function shouldAdvanceDynamicAccent(input: DynamicAccentTimerInput): boolean {
  if (!input.enabled || input.reducedMotion) return false;
  const interval = Math.max(20_000, input.intervalMs ?? 75_000);
  return input.nowMs - input.lastChangeMs >= interval;
}

/**
 * Complete 12-icon cinema particle vocabulary.
 */
export type CinemaParticleKind =
  | 'reel'
  | 'ticket'
  | 'clapper'
  | 'camera'
  | 'popcorn'
  | 'screen'
  | 'chair'
  | 'projector'
  | 'seat'
  | 'filmstrip'
  | 'star'
  | 'frame';

export const ALL_CINEMA_PARTICLE_KINDS: readonly CinemaParticleKind[] = [
  'reel',
  'ticket',
  'clapper',
  'camera',
  'popcorn',
  'screen',
  'chair',
  'projector',
  'seat',
  'filmstrip',
  'star',
  'frame',
] as const;

const DESKTOP_PARTICLE_SEQUENCE: readonly CinemaParticleKind[] = [
  'reel',
  'ticket',
  'clapper',
  'filmstrip',
  'camera',
  'star',
  'popcorn',
  'projector',
  'screen',
  'chair',
  'seat',
  'frame',
];

const TOUCH_PARTICLE_SEQUENCE: readonly CinemaParticleKind[] = [
  'ticket',
  'star',
  'reel',
  'clapper',
  'filmstrip',
  'seat',
  'popcorn',
  'frame',
];

export type TrailZone = 'active' | 'neutral' | 'disabled';

export interface ParticleSpawnCheck {
  nowMs: number;
  lastSpawnMs: number;
  dx: number;
  dy: number;
  activeCount: number;
  maxActive: number;
  zone: TrailZone;
  isTouch: boolean;
  reducedMotion: boolean;
  lowPowerMode: boolean;
}

/**
 * Throttles cursor & touch trail spawning so particles feel crisp, visible,
 * and smooth without overwhelming the screen or dropping frames.
 */
export function shouldSpawnParticle(check: ParticleSpawnCheck): boolean {
  if (check.reducedMotion || check.lowPowerMode) return false;
  if (check.zone === 'disabled') return false;
  if (check.activeCount >= check.maxActive) return false;

  const minIntervalMs = check.isTouch
    ? 260
    : check.zone === 'active'
      ? 95
      : 155;
  if (check.nowMs - check.lastSpawnMs < minIntervalMs) return false;

  const distSq = check.dx * check.dx + check.dy * check.dy;
  const minDist = check.isTouch
    ? 40
    : check.zone === 'active'
      ? 36
      : 60;
  return distSq >= minDist * minDist;
}

export interface ScrollParticleSpawnCheck {
  nowMs: number;
  lastSpawnMs: number;
  scrollDeltaPx: number;
  activeCount: number;
  maxActive: number;
  isTouch: boolean;
  reducedMotion: boolean;
  lowPowerMode: boolean;
  inDisabledView: boolean;
}

/**
 * Throttled scroll-triggered cinema icon trail decision.
 * Desktop gets clearly visible sampled icons along safe margins;
 * mobile gets lower-density, smaller scroll rewards.
 */
export function shouldSpawnScrollParticle(check: ScrollParticleSpawnCheck): boolean {
  if (check.reducedMotion || check.lowPowerMode || check.inDisabledView) return false;
  if (check.activeCount >= check.maxActive) return false;

  const minDelta = check.isTouch ? 240 : 125;
  const minCooldown = check.isTouch ? 520 : 230;
  if (Math.abs(check.scrollDeltaPx) < minDelta) return false;
  return check.nowMs - check.lastSpawnMs >= minCooldown;
}

export type ParticleOrigin = 'cursor' | 'scroll' | 'touch' | 'burst';

/**
 * Returns visibly legible cinema icon sizes in pixels:
 * - Desktop scroll: 24–34px, with occasional rare 36px showcase icon
 * - Desktop cursor: 20–30px (clearly recognizable cinema motifs)
 * - Intentional burst: 22–28px
 * - Mobile touch: 16–22px
 */
export function resolveParticleSizePx(seq: number, origin: ParticleOrigin): number {
  const n = Math.abs(seq);
  switch (origin) {
    case 'scroll': {
      // Rare 36px showcase icon every 9th scroll particle
      if (n > 0 && n % 9 === 0) return 36;
      const scrollSizes = [24, 28, 30, 26, 32, 34, 28, 30];
      return scrollSizes[n % scrollSizes.length];
    }
    case 'cursor': {
      const cursorSizes = [20, 24, 22, 26, 28, 30, 24];
      return cursorSizes[n % cursorSizes.length];
    }
    case 'burst': {
      const burstSizes = [22, 26, 24, 28];
      return burstSizes[n % burstSizes.length];
    }
    case 'touch':
    default: {
      const touchSizes = [16, 18, 20, 22];
      return touchSizes[n % touchSizes.length];
    }
  }
}

export interface PosterTiltResult {
  rotateX: number;
  rotateY: number;
  glareX: number;
  glareY: number;
}

/**
 * Pure subtle 3D perspective tilt + specular glare coordinates for movie posters.
 * Strictly clamps rotation to +/- maxDeg (default 4.5deg) so posters feel tactile, never dizzy.
 */
export function computePosterTilt(
  normX: number,
  normY: number,
  maxDeg = 4.5,
): PosterTiltResult {
  const cx = Math.max(-1, Math.min(1, Number.isFinite(normX) ? normX : 0));
  const cy = Math.max(-1, Math.min(1, Number.isFinite(normY) ? normY : 0));
  const limit = Math.max(0, Math.min(8, maxDeg));
  return {
    rotateX: Number((-cy * limit).toFixed(2)),
    rotateY: Number((cx * limit).toFixed(2)),
    glareX: Number((50 + cx * 38).toFixed(1)),
    glareY: Number((50 + cy * 38).toFixed(1)),
  };
}

export interface SpotlightCheckInput {
  finePointer: boolean;
  disabled: boolean;
  reducedMotion: boolean;
  zone: TrailZone;
}

/**
 * Cursor spotlight is active only on desktop fine pointers, outside forms/seat-maps/modals,
 * and disabled under prefers-reduced-motion.
 */
export function shouldShowCursorSpotlight(input: SpotlightCheckInput): boolean {
  if (!input.finePointer || input.disabled || input.reducedMotion) return false;
  return input.zone !== 'disabled';
}

export function pickNextParticleKind(seq: number, isTouch: boolean): CinemaParticleKind {
  const list = isTouch ? TOUCH_PARTICLE_SEQUENCE : DESKTOP_PARTICLE_SEQUENCE;
  return list[Math.abs(seq) % list.length];
}

/**
 * Returns true if the DOM element tag/role is a form input or sensitive control
 * where cursor trails must stay disabled.
 */
export function isSensitiveInteractiveElement(
  tagName: string | undefined,
  role?: string | null,
): boolean {
  const upper = (tagName ?? '').toUpperCase();
  if (
    upper === 'INPUT' ||
    upper === 'TEXTAREA' ||
    upper === 'SELECT' ||
    upper === 'OPTION' ||
    upper === 'LABEL'
  ) {
    return true;
  }
  const normalizedRole = (role ?? '').toLowerCase();
  return (
    normalizedRole === 'textbox' ||
    normalizedRole === 'combobox' ||
    normalizedRole === 'listbox' ||
    normalizedRole === 'dialog' ||
    normalizedRole === 'gridcell'
  );
}

/**
 * Constrained local accent derived from movie artwork RGB values.
 * Ensures colour stays vibrant yet tasteful and WCAG-safe against Cinema Midnight (#15171C / #242831),
 * never becoming harsh neon, near-black, or muddy grey.
 */
export interface ConstrainedArtworkAccent {
  accent: string;
  softSurface: string;
  borderGlow: string;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = Math.max(0, Math.min(255, r)) / 255;
  const gn = Math.max(0, Math.min(255, g)) / 255;
  const bn = Math.max(0, Math.min(255, b)) / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h *= 60;
  }
  return [h, s, l];
}

function hslToHex(h: number, s: number, l: number): string {
  const hn = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = l - c / 2;
  let rn = 0;
  let gn = 0;
  let bn = 0;
  if (hn < 60) [rn, gn, bn] = [c, x, 0];
  else if (hn < 120) [rn, gn, bn] = [x, c, 0];
  else if (hn < 180) [rn, gn, bn] = [0, c, x];
  else if (hn < 240) [rn, gn, bn] = [0, x, c];
  else if (hn < 300) [rn, gn, bn] = [x, 0, c];
  else [rn, gn, bn] = [c, 0, x];

  const toHex = (v: number) =>
    Math.round((v + m) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(rn)}${toHex(gn)}${toHex(bn)}`.toUpperCase();
}

export function constrainArtworkAccentColor(
  r: number,
  g: number,
  b: number,
): ConstrainedArtworkAccent {
  const [rawH, rawS, rawL] = rgbToHsl(r, g, b);
  // If image is nearly monochrome/greyscale, gently default to warm champagne gold
  const isNeutral = rawS < 0.12;
  const h = isNeutral ? 38 : rawH;
  // Constrain saturation to cinema-grade elegance (never harsh neon)
  const s = isNeutral ? 0.54 : Math.max(0.38, Math.min(0.76, rawS));
  // Constrain lightness to 58%–68% so it reads cleanly on #15171C and #242831
  const l = Math.max(0.58, Math.min(0.68, isNeutral ? 0.66 : rawL));

  const accent = hslToHex(h, s, l);
  return {
    accent,
    softSurface: `${accent}22`,
    borderGlow: `${accent}66`,
  };
}

/**
 * Interactive seat-count selector preview model.
 * Maps 1..10 seats into clean, legible cinema row formations with playful copy.
 */
export interface SeatPreviewRow {
  rowLabel: string;
  seatIndices: number[];
  paired?: boolean;
}

export interface SeatGroupPreviewLayout {
  count: number;
  title: string;
  subtitle: string;
  vibeTag: string;
  rows: SeatPreviewRow[];
}

const SEAT_GROUP_COPY: Record<number, { title: string; subtitle: string; vibeTag: string }> = {
  1: { title: 'Solo Cinephile', subtitle: 'Sweet-spot center focus', vibeTag: '1 seat · Solo' },
  2: { title: 'Classic Duo', subtitle: 'Side-by-side prime view', vibeTag: '2 seats · Pair' },
  3: { title: 'Trio Screening', subtitle: 'Three contiguous center seats', vibeTag: '3 seats · Trio' },
  4: { title: 'Cinema Quartet', subtitle: 'Balanced mid-row block', vibeTag: '4 seats · Squad' },
  5: { title: 'Five-Seat Row', subtitle: 'Contiguous row for the crew', vibeTag: '5 seats · Group' },
  6: { title: 'Six-Pack Premiere', subtitle: 'Wide center aisle formation', vibeTag: '6 seats · Crew' },
  7: { title: 'Seven-Seat Block', subtitle: 'Two-row cinema cluster', vibeTag: '7 seats · Party' },
  8: { title: 'Eight-Seat Squad', subtitle: 'Two neat rows of four', vibeTag: '8 seats · Squad' },
  9: { title: 'Nine-Seat Premiere', subtitle: 'Front & back cinema rows', vibeTag: '9 seats · Big Crew' },
  10: { title: 'Full Row Takeover', subtitle: 'Maximum 10-seat booking block', vibeTag: '10 seats · Full Crew' },
};

export function buildSeatGroupPreviewLayout(rawCount: number): SeatGroupPreviewLayout {
  const count = Math.max(1, Math.min(10, Math.round(rawCount || 1)));
  const copy = SEAT_GROUP_COPY[count] ?? SEAT_GROUP_COPY[2];

  if (count <= 6) {
    return {
      count,
      ...copy,
      rows: [
        {
          rowLabel: 'ROW G',
          seatIndices: Array.from({ length: count }, (_, i) => i + 1),
          paired: count === 2,
        },
      ],
    };
  }

  const backRowCount = Math.ceil(count / 2);
  const frontRowCount = count - backRowCount;

  return {
    count,
    ...copy,
    rows: [
      {
        rowLabel: 'ROW F',
        seatIndices: Array.from({ length: frontRowCount }, (_, i) => i + 1),
      },
      {
        rowLabel: 'ROW G',
        seatIndices: Array.from({ length: backRowCount }, (_, i) => frontRowCount + i + 1),
      },
    ],
  };
}

/**
 * Pure tap-sequence detector for the hidden 5-tap CineScope logo "Director's Cut" easter egg.
 */
export interface LogoTapState {
  timestamps: number[];
}

export function advanceLogoTapSequence(
  state: LogoTapState,
  nowMs: number,
  requiredTaps = 5,
  windowMs = 2400,
): { nextState: LogoTapState; triggered: boolean } {
  const recent = state.timestamps.filter((t) => nowMs - t <= windowMs);
  recent.push(nowMs);
  if (recent.length >= requiredTaps) {
    return { nextState: { timestamps: [] }, triggered: true };
  }
  return { nextState: { timestamps: recent }, triggered: false };
}

/**
 * Curated cinema craft trivia shown in the subtle footer film-reel easter egg.
 */
export const CINEMA_CRAFT_FACTS: readonly { tag: string; fact: string }[] = [
  {
    tag: '24 FPS',
    fact: 'Standard theatrical cinema runs at 24 frames per second — chosen in 1927 as the minimum speed for clean optical sound.',
  },
  {
    tag: '2.39:1 SCOPE',
    fact: 'Anamorphic widescreen lenses squeeze a sweeping horizon onto 35mm film and unsqueeze it across the theatre screen.',
  },
  {
    tag: 'DOLBY ATMOS',
    fact: 'Object-based cinema sound maps up to 128 individual audio elements to exact overhead and surround coordinates.',
  },
  {
    tag: 'SWEET SPOT',
    fact: 'Acoustic engineers calibrate theatre sound roughly two-thirds back from the screen along the center axis.',
  },
  {
    tag: 'IMAX 1.43',
    fact: 'Full-frame 70mm IMAX film runs horizontally, giving nearly ten times the negative area of standard 35mm stock.',
  },
  {
    tag: 'FOLEY ART',
    fact: 'Footsteps, rain, and rustling coats are often performed live to picture on custom soundstages long after filming wraps.',
  },
] as const;

export function pickCinemaCraftFact(index: number): { tag: string; fact: string } {
  return CINEMA_CRAFT_FACTS[Math.abs(index) % CINEMA_CRAFT_FACTS.length];
}

/**
 * Pure validation gate run right before triggering the Cinematic Ticket Generator.
 * Ensures seats are selected, still marked available, match requested quantity,
 * and core screening metadata is intact.
 */
export interface TicketValidationSeat {
  id: string;
  label: string;
  status: string;
}

export interface TicketValidationInput {
  movieTitle: string;
  cinemaName: string;
  date: string;
  startTime12: string;
  targetSeatCount: number;
  selectedSeats: TicketValidationSeat[];
}

export interface TicketValidationResult {
  valid: boolean;
  reason?: string;
}

export function validateBookingForTicketPreview(
  input: TicketValidationInput,
): TicketValidationResult {
  if (!input.movieTitle.trim() || !input.cinemaName.trim()) {
    return { valid: false, reason: 'Screening details are incomplete.' };
  }
  if (!input.date.trim() || !input.startTime12.trim()) {
    return { valid: false, reason: 'Showtime schedule is missing.' };
  }
  if (input.selectedSeats.length === 0) {
    return { valid: false, reason: 'Please select at least one available seat to continue.' };
  }
  if (input.selectedSeats.length !== input.targetSeatCount) {
    const remaining = input.targetSeatCount - input.selectedSeats.length;
    return {
      valid: false,
      reason:
        remaining > 0
          ? `Select ${remaining} more seat${remaining > 1 ? 's' : ''} to match your ${input.targetSeatCount}-seat selection.`
          : `Deselect ${Math.abs(remaining)} seat${Math.abs(remaining) > 1 ? 's' : ''} to match your ${input.targetSeatCount}-seat selection.`,
    };
  }

  const unavailable = input.selectedSeats.find(
    (s) => s.status !== 'available' && s.status !== 'selected',
  );
  if (unavailable) {
    return {
      valid: false,
      reason: `Seat ${unavailable.label} is no longer available. Please choose another seat.`,
    };
  }

  return { valid: true };
}

/* ============================================================================
   PHASE 1 — CENTRALIZED MOTION DESIGN SYSTEM & PURE PHYSICS ENGINE
   Single source of truth for durations, springs, intensities, particle density,
   Genie Scroll curves, Liquid Cursor morphing, magnetic momentum & 3D flythrough.
   ============================================================================ */

export type MotionDeviceTier = 'high' | 'standard' | 'low';

export type CinemaRouteContext =
  | 'home'
  | 'movie'
  | 'cinemas'
  | 'discover'
  | 'squad'
  | 'my_cinema'
  | 'booking'
  | 'other';

export const CINEMA_MOTION_CONFIG = {
  intensity: 1,
  durations: {
    instantMs: 90,
    microMs: 160,
    hoverMs: 240,
    transitionMs: 360,
    flythroughMs: 460,
    disintegrationMs: 680,
    reformationMs: 760,
  },
  springs: {
    tactile: { stiffness: 460, damping: 32, mass: 0.8 },
    magnetic: { stiffness: 280, damping: 22, mass: 0.7 },
    genie: { stiffness: 170, damping: 26, mass: 0.9 },
    flythrough: { stiffness: 240, damping: 28, mass: 0.85 },
  },
  parallax: {
    heroBackdropPx: 14,
    heroPosterPx: 18,
    sectionDepthPx: 18,
  },
  cursorLens: {
    defaultSizePx: 28,
    artworkSizePx: 92,
    interactiveSizePx: 42,
    pressedScale: 0.82,
    maxStretch: 0.34,
  },
  particleCapsByTier: {
    high: { trailMax: 12, burstMax: 34, canvasMax: 72 },
    standard: { trailMax: 9, burstMax: 24, canvasMax: 48 },
    low: { trailMax: 0, burstMax: 0, canvasMax: 0 },
  },
} as const;

export interface DeviceCapabilitySample {
  hardwareConcurrency?: number;
  deviceMemory?: number;
  saveData?: boolean;
  reducedMotion?: boolean;
}

export function resolveMotionDeviceTier(sample: DeviceCapabilitySample): MotionDeviceTier {
  if (sample.reducedMotion || sample.saveData) return 'low';
  if (
    (typeof sample.hardwareConcurrency === 'number' && sample.hardwareConcurrency <= 2) ||
    (typeof sample.deviceMemory === 'number' && sample.deviceMemory <= 2)
  ) {
    return 'low';
  }
  if (
    (typeof sample.hardwareConcurrency === 'number' && sample.hardwareConcurrency >= 8) &&
    (typeof sample.deviceMemory !== 'number' || sample.deviceMemory >= 8)
  ) {
    return 'high';
  }
  return 'standard';
}

/**
 * Pure magnetic button momentum calculation.
 * Returns bounded (x, y) translation in pixels that pulls subtly toward the pointer
 * within `radius` and returns { x: 0, y: 0 } outside radius or under reduced-motion.
 */
export interface MagneticOffset {
  x: number;
  y: number;
  active: boolean;
}

export function computeMagneticOffset(input: {
  dx: number;
  dy: number;
  radius?: number;
  maxPull?: number;
  reducedMotion?: boolean;
}): MagneticOffset {
  if (input.reducedMotion) return { x: 0, y: 0, active: false };
  const radius = Math.max(24, input.radius ?? 96);
  const maxPull = Math.max(0, Math.min(18, input.maxPull ?? 9));
  const dist = Math.hypot(input.dx, input.dy);
  if (!Number.isFinite(dist) || dist >= radius || dist === 0) {
    return { x: 0, y: 0, active: false };
  }
  // Smooth falloff curve (stronger near center, tapers smoothly to 0 at boundary)
  const falloff = Math.pow(1 - dist / radius, 1.35);
  const strength = Math.min(1, dist / (radius * 0.45)) * falloff;
  const pull = maxPull * strength;
  const nx = input.dx / dist;
  const ny = input.dy / dist;
  return {
    x: Number((nx * pull).toFixed(2)),
    y: Number((ny * pull).toFixed(2)),
    active: true,
  };
}

/**
 * Pure Liquid Cursor Lens morphing physics.
 * Translates pointer velocity + hover surface mode into organic stretch, rotation angle,
 * lens diameter, and organic blob border-radius.
 */
export type LiquidCursorMode = 'default' | 'artwork' | 'interactive' | 'label' | 'hidden';

export interface LiquidCursorState {
  scaleX: number;
  scaleY: number;
  angleDeg: number;
  diameterPx: number;
  borderRadius: string;
}

export function computeLiquidCursorState(input: {
  vx: number;
  vy: number;
  mode: LiquidCursorMode;
  pressed?: boolean;
  reducedMotion?: boolean;
}): LiquidCursorState {
  const baseDiameter =
    input.mode === 'artwork'
      ? CINEMA_MOTION_CONFIG.cursorLens.artworkSizePx
      : input.mode === 'interactive'
        ? CINEMA_MOTION_CONFIG.cursorLens.interactiveSizePx
        : CINEMA_MOTION_CONFIG.cursorLens.defaultSizePx;

  if (input.reducedMotion || input.mode === 'hidden') {
    return {
      scaleX: 1,
      scaleY: 1,
      angleDeg: 0,
      diameterPx: baseDiameter,
      borderRadius: '50%',
    };
  }

  const speed = Math.min(48, Math.hypot(input.vx, input.vy));
  const stretch = Math.min(
    CINEMA_MOTION_CONFIG.cursorLens.maxStretch,
    (speed / 44) * CINEMA_MOTION_CONFIG.cursorLens.maxStretch,
  );
  const pressFactor = input.pressed ? CINEMA_MOTION_CONFIG.cursorLens.pressedScale : 1;
  const scaleX = Number(((1 + stretch) * pressFactor).toFixed(3));
  const scaleY = Number(((1 - stretch * 0.48) * pressFactor).toFixed(3));
  const angleDeg = speed > 0.8 ? Number(((Math.atan2(input.vy, input.vx) * 180) / Math.PI).toFixed(1)) : 0;

  // Organic liquid blob radius when moving or hovering artwork
  const morph = Math.round(stretch * 24);
  const borderRadius =
    input.mode === 'artwork' || morph >= 3
      ? `${50 - morph}% ${50 + morph}% ${50 - Math.round(morph * 0.6)}% ${50 + Math.round(morph * 0.6)}% / ${50 + Math.round(morph * 0.5)}% ${50 - Math.round(morph * 0.5)}% ${50 + morph}% ${50 - morph}%`
      : '50%';

  return {
    scaleX,
    scaleY,
    angleDeg,
    diameterPx: baseDiameter,
    borderRadius,
  };
}

/**
 * Pure Genie Scroll transformation math.
 * Computes smooth, strictly clamped scroll-linked scale, vertical fold/unfold offset,
 * subtle perspective tilt, and opacity without ever causing layout jitter or clipping.
 */
export type GenieScrollVariant = 'unfold' | 'stage' | 'rail';

export interface GenieScrollTransform {
  scaleX: number;
  scaleY: number;
  translateY: number;
  rotateX: number;
  opacity: number;
}

export function computeGenieScrollTransform(input: {
  /** 0 = entering bottom of viewport, 0.5 = centered sweet spot, 1 = leaving top */
  progress: number;
  /** Optional instantaneous scroll velocity px/s */
  velocityPxPerSec?: number;
  variant?: GenieScrollVariant;
  reducedMotion?: boolean;
}): GenieScrollTransform {
  if (input.reducedMotion) {
    return { scaleX: 1, scaleY: 1, translateY: 0, rotateX: 0, opacity: 1 };
  }

  const p = Math.max(0, Math.min(1, Number.isFinite(input.progress) ? input.progress : 0.5));
  const variant = input.variant ?? 'unfold';

  // Distance from the centered plateau [0.16..0.84] where section rests completely flat and readable
  let edge = 0;
  let sign = 0;
  if (p < 0.16) {
    edge = (0.16 - p) / 0.16; // 1 at bottom entry -> 0 at settled
    sign = 1;
  } else if (p > 0.84) {
    edge = (p - 0.84) / 0.16; // 0 at settled -> 1 at top exit
    sign = -1;
  }

  // Smoothstep easing on the edge curve
  const easedEdge = edge * edge * (3 - 2 * edge);
  const velocityBoost = Math.max(
    -0.018,
    Math.min(0.018, ((input.velocityPxPerSec ?? 0) / 3600) * 0.018),
  );

  const maxTranslate = variant === 'stage' ? 18 : variant === 'rail' ? 14 : 22;
  const maxTilt = variant === 'stage' ? 3.2 : 4.2;

  const scaleX = Number((1 - easedEdge * 0.032).toFixed(4));
  const scaleY = Number(
    Math.max(0.94, Math.min(1.03, 1 - easedEdge * 0.024 + Math.abs(velocityBoost))).toFixed(4),
  );
  const translateY = Number((sign * easedEdge * maxTranslate).toFixed(2));
  const rotateX = Number((sign * easedEdge * maxTilt).toFixed(2));
  const opacity = Number(Math.max(0.76, 1 - easedEdge * 0.24).toFixed(3));

  return { scaleX, scaleY, translateY, rotateX, opacity };
}

/**
 * Pure Particle Disintegration & Reformation physics generators.
 * Deterministic (no unbounded allocations), capped by MotionDeviceTier,
 * and returns an empty array when reducedMotion is true.
 */
export type DisintegrationParticleShape = 'dot' | 'frame' | 'ticket' | 'star' | 'spark';

export interface CanvasCinemaParticle {
  id: number;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  shape: DisintegrationParticleShape;
  rotation: number;
  vr: number;
  lifeMs: number;
  delayMs: number;
  mode: 'disintegrate' | 'reform';
}

export interface RectBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

const CANVAS_SHAPES: readonly DisintegrationParticleShape[] = [
  'dot',
  'frame',
  'spark',
  'star',
  'ticket',
];

function pseudoUnit(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export function generateDisintegrationParticles(input: {
  rect: RectBounds;
  colors: readonly string[];
  tier: MotionDeviceTier;
  reducedMotion?: boolean;
  seed?: number;
  count?: number;
}): CanvasCinemaParticle[] {
  if (input.reducedMotion || input.tier === 'low') return [];
  const cap = CINEMA_MOTION_CONFIG.particleCapsByTier[input.tier].burstMax;
  const count = Math.max(0, Math.min(cap, input.count ?? cap));
  if (count === 0) return [];

  const colors = input.colors.length > 0 ? input.colors : ['#FF6B61', '#D9B779', '#71B8A4'];
  const baseSeed = input.seed ?? 1;
  const out: CanvasCinemaParticle[] = [];

  for (let i = 0; i < count; i++) {
    const r1 = pseudoUnit(baseSeed + i * 3.17);
    const r2 = pseudoUnit(baseSeed + i * 7.41 + 11);
    const r3 = pseudoUnit(baseSeed + i * 13.7 + 29);
    const x = input.rect.x + r1 * Math.max(16, input.rect.width);
    const y = input.rect.y + r2 * Math.max(16, input.rect.height);
    const angle = (r3 - 0.5) * Math.PI * 1.4 - Math.PI / 2;
    const speed = 55 + r1 * 135;

    out.push({
      id: i,
      x,
      y,
      targetX: x + Math.cos(angle) * speed,
      targetY: y + Math.sin(angle) * speed - 24,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 28,
      size: 3.5 + (i % 4) * 2.1,
      color: colors[i % colors.length],
      shape: CANVAS_SHAPES[i % CANVAS_SHAPES.length],
      rotation: (r2 - 0.5) * 60,
      vr: (r3 - 0.5) * 220,
      lifeMs: CINEMA_MOTION_CONFIG.durations.disintegrationMs + Math.round(r1 * 240),
      delayMs: Math.round(r2 * 90),
      mode: 'disintegrate',
    });
  }
  return out;
}

export function generateReformationParticles(input: {
  targetRect: RectBounds;
  colors: readonly string[];
  tier: MotionDeviceTier;
  reducedMotion?: boolean;
  seed?: number;
  count?: number;
}): CanvasCinemaParticle[] {
  if (input.reducedMotion || input.tier === 'low') return [];
  const cap = CINEMA_MOTION_CONFIG.particleCapsByTier[input.tier].burstMax;
  const count = Math.max(0, Math.min(cap, input.count ?? cap));
  if (count === 0) return [];

  const colors = input.colors.length > 0 ? input.colors : ['#D9B779', '#FF6B61', '#71B8A4'];
  const baseSeed = input.seed ?? 17;
  const cx = input.targetRect.x + input.targetRect.width * 0.5;
  const cy = input.targetRect.y + input.targetRect.height * 0.5;
  const out: CanvasCinemaParticle[] = [];

  for (let i = 0; i < count; i++) {
    const r1 = pseudoUnit(baseSeed + i * 5.23);
    const r2 = pseudoUnit(baseSeed + i * 9.67 + 5);
    const r3 = pseudoUnit(baseSeed + i * 17.3 + 19);
    const targetX = input.targetRect.x + r1 * Math.max(24, input.targetRect.width);
    const targetY = input.targetRect.y + r2 * Math.max(24, input.targetRect.height);

    // Spawn gently around the target perimeter so particles coalesce cleanly inward
    const theta = Math.atan2(targetY - cy, targetX - cx) + (r3 - 0.5) * 0.5;
    const spread = 85 + r3 * 130;
    const startX = targetX + Math.cos(theta) * spread;
    const startY = targetY + Math.sin(theta) * spread;

    out.push({
      id: i,
      x: startX,
      y: startY,
      targetX,
      targetY,
      vx: (targetX - startX) * 1.4,
      vy: (targetY - startY) * 1.4,
      size: 3.5 + (i % 4) * 2.2,
      color: colors[i % colors.length],
      shape: CANVAS_SHAPES[i % CANVAS_SHAPES.length],
      rotation: (r1 - 0.5) * 90,
      vr: (r2 - 0.5) * 180,
      lifeMs: CINEMA_MOTION_CONFIG.durations.reformationMs + Math.round(r2 * 180),
      delayMs: Math.round(r1 * 110),
      mode: 'reform',
    });
  }
  return out;
}

/**
 * Contextual cinema symbol vocabulary mapped by active application route
 * so cursor trails feel purposefully tied to what the user is exploring.
 */
export function resolveContextualTrailSymbols(
  routeContext: CinemaRouteContext,
): readonly CinemaParticleKind[] {
  switch (routeContext) {
    case 'movie':
      return ['camera', 'frame', 'clapper', 'filmstrip', 'star', 'reel'];
    case 'cinemas':
      return ['screen', 'projector', 'chair', 'seat', 'reel', 'frame'];
    case 'booking':
      return ['ticket', 'seat', 'star', 'popcorn'];
    case 'discover':
      return ['star', 'filmstrip', 'reel', 'clapper', 'camera', 'ticket'];
    case 'squad':
      return ['popcorn', 'ticket', 'seat', 'star', 'clapper'];
    case 'my_cinema':
      return ['ticket', 'star', 'reel', 'frame', 'popcorn'];
    case 'home':
    case 'other':
    default:
      return ['reel', 'ticket', 'clapper', 'filmstrip', 'star', 'camera', 'popcorn', 'projector'];
  }
}
