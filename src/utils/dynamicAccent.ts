export interface SessionAccentTheme {
  id: string;
  name: string;
  accent: string;
  accentHover: string;
  accentText: string;
  inkOnAccent: '#FFFFFF' | '#17181C';
  softBg: string;
  darkSoftBg: string;
  secondary: string;
  particleColors: readonly [string, string, string];
}

/**
 * Restrained 8-theme accent collection for CineScope.
 * Purple/violet is strictly one occasional option, never the dominant default.
 */
export const SESSION_ACCENT_THEMES: readonly SessionAccentTheme[] = [
  {
    id: 'electric',
    name: 'Electric Blue',
    accent: '#526BFF',
    accentHover: '#3F57E8',
    accentText: '#3248CC',
    inkOnAccent: '#FFFFFF',
    softBg: '#EFF2FF',
    darkSoftBg: 'rgba(82, 107, 255, 0.16)',
    secondary: '#42C7B7',
    particleColors: ['#526BFF', '#42C7B7', '#FF9A3D'],
  },
  {
    id: 'coral',
    name: 'Coral Premiere',
    accent: '#FF655B',
    accentHover: '#E55248',
    accentText: '#C9382F',
    inkOnAccent: '#FFFFFF',
    softBg: '#FFF1F0',
    darkSoftBg: 'rgba(255, 101, 91, 0.16)',
    secondary: '#FF9A3D',
    particleColors: ['#FF655B', '#FF9A3D', '#526BFF'],
  },
  {
    id: 'teal',
    name: 'Cinema Teal',
    accent: '#158C7E',
    accentHover: '#117468',
    accentText: '#126B61',
    inkOnAccent: '#FFFFFF',
    softBg: '#ECFAF8',
    darkSoftBg: 'rgba(66, 199, 183, 0.16)',
    secondary: '#526BFF',
    particleColors: ['#42C7B7', '#158C7E', '#FF9A3D'],
  },
  {
    id: 'orange',
    name: 'Matinee Orange',
    accent: '#F07C24',
    accentHover: '#D96A15',
    accentText: '#B0530D',
    inkOnAccent: '#FFFFFF',
    softBg: '#FFF5EB',
    darkSoftBg: 'rgba(255, 154, 61, 0.16)',
    secondary: '#FF655B',
    particleColors: ['#FF9A3D', '#FF655B', '#42C7B7'],
  },
  {
    id: 'rose',
    name: 'Rose Spotlight',
    accent: '#E0528B',
    accentHover: '#C93F77',
    accentText: '#AD2B66',
    inkOnAccent: '#FFFFFF',
    softBg: '#FDF1F6',
    darkSoftBg: 'rgba(240, 123, 172, 0.16)',
    secondary: '#FF9A3D',
    particleColors: ['#F07BAC', '#FF655B', '#526BFF'],
  },
  {
    id: 'amber',
    name: 'Amber Reel',
    accent: '#D98218',
    accentHover: '#BD6F10',
    accentText: '#9A5808',
    inkOnAccent: '#FFFFFF',
    softBg: '#FEF7EC',
    darkSoftBg: 'rgba(217, 130, 24, 0.16)',
    secondary: '#42C7B7',
    particleColors: ['#FF9A3D', '#B9E85A', '#526BFF'],
  },
  {
    id: 'lime',
    name: 'Studio Lime',
    accent: '#78A817',
    accentHover: '#638C10',
    accentText: '#496E0B',
    inkOnAccent: '#FFFFFF',
    softBg: '#F5FCE8',
    darkSoftBg: 'rgba(185, 232, 90, 0.16)',
    secondary: '#42C7B7',
    particleColors: ['#B9E85A', '#42C7B7', '#FF9A3D'],
  },
  {
    id: 'violet',
    name: 'Soft Violet',
    accent: '#8761F5',
    accentHover: '#714CE0',
    accentText: '#5F3DC4',
    inkOnAccent: '#FFFFFF',
    softBg: '#F4F0FF',
    darkSoftBg: 'rgba(135, 97, 245, 0.16)',
    secondary: '#42C7B7',
    particleColors: ['#8761F5', '#42C7B7', '#F07BAC'],
  },
] as const;

const SESSION_ACCENT_STORAGE_KEY = 'cinescope_session_accent_v1';

/** Non-violet starting themes so initial sessions feel bright and varied without defaulting to purple. */
const INITIAL_START_THEMES = SESSION_ACCENT_THEMES.filter((t) => t.id !== 'violet');

export function resolveSessionAccentTheme(seedIndex?: number): SessionAccentTheme {
  if (typeof seedIndex === 'number' && Number.isFinite(seedIndex)) {
    const idx = Math.abs(Math.floor(seedIndex)) % INITIAL_START_THEMES.length;
    return INITIAL_START_THEMES[idx];
  }

  if (typeof window !== 'undefined') {
    try {
      const savedId = window.sessionStorage.getItem(SESSION_ACCENT_STORAGE_KEY);
      if (savedId) {
        const found = SESSION_ACCENT_THEMES.find((t) => t.id === savedId);
        if (found) return found;
      }
      // Pick a fresh non-purple theme for this browser session and keep it stable
      const dayHourSeed =
        new Date().getDate() * 3 + new Date().getHours() + Math.floor(Math.random() * 7);
      const chosen = INITIAL_START_THEMES[dayHourSeed % INITIAL_START_THEMES.length];
      window.sessionStorage.setItem(SESSION_ACCENT_STORAGE_KEY, chosen.id);
      return chosen;
    } catch {
      // fallback if sessionStorage is restricted
    }
  }

  return SESSION_ACCENT_THEMES[0];
}

export function getNextCalmAccentTheme(currentId: string): SessionAccentTheme {
  const idx = SESSION_ACCENT_THEMES.findIndex((t) => t.id === currentId);
  const nextIdx = idx >= 0 ? (idx + 1) % SESSION_ACCENT_THEMES.length : 0;
  return SESSION_ACCENT_THEMES[nextIdx];
}

export function applySessionAccentToDocument(theme: SessionAccentTheme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.setProperty('--cs-session-accent', theme.accent);
  root.style.setProperty('--cs-session-accent-hover', theme.accentHover);
  root.style.setProperty('--cs-session-accent-text', theme.accentText);
  root.style.setProperty('--cs-session-accent-ink', theme.inkOnAccent);
  root.style.setProperty('--cs-session-accent-soft', theme.softBg);
  root.style.setProperty('--cs-session-accent-dark-soft', theme.darkSoftBg);
  root.style.setProperty('--cs-session-secondary', theme.secondary);
  root.dataset.accentTheme = theme.id;
}

export interface SeatGroupPreviewRow {
  rowIndex: number;
  seatIndices: number[];
}

export interface SeatGroupPreviewSpec {
  count: number;
  label: string;
  arrangement: 'solo' | 'pair' | 'trio' | 'row' | 'cluster';
  hasCoupleBridge: boolean;
  rows: SeatGroupPreviewRow[];
}

/**
 * Pure seat-group arrangement builder for the interactive Seat Quantity Modal.
 * Keeps seat previews compact, predictable, and visually aligned with the exact count.
 */
export function buildSeatGroupPreview(rawCount: number): SeatGroupPreviewSpec {
  const count = Math.max(1, Math.min(10, Math.round(Number.isFinite(rawCount) ? rawCount : 1)));

  if (count === 1) {
    return {
      count,
      label: 'Solo cinema seat',
      arrangement: 'solo',
      hasCoupleBridge: false,
      rows: [{ rowIndex: 0, seatIndices: [1] }],
    };
  }

  if (count === 2) {
    return {
      count,
      label: 'Pair · Side by side',
      arrangement: 'pair',
      hasCoupleBridge: true,
      rows: [{ rowIndex: 0, seatIndices: [1, 2] }],
    };
  }

  if (count === 3) {
    return {
      count,
      label: 'Trio · Together in one row',
      arrangement: 'trio',
      hasCoupleBridge: false,
      rows: [{ rowIndex: 0, seatIndices: [1, 2, 3] }],
    };
  }

  if (count <= 6) {
    const seatIndices = Array.from({ length: count }, (_, i) => i + 1);
    return {
      count,
      label: count === 4 ? 'Group of 4 · Center row' : `Group of ${count} · Wide row`,
      arrangement: 'row',
      hasCoupleBridge: false,
      rows: [{ rowIndex: 0, seatIndices }],
    };
  }

  // 7–10 seats: balanced 2-row cinema cluster (max 5 per row)
  const topCount = Math.ceil(count / 2);
  const topRow = Array.from({ length: topCount }, (_, i) => i + 1);
  const bottomRow = Array.from({ length: count - topCount }, (_, i) => topCount + i + 1);

  return {
    count,
    label: `Cinema group of ${count} · Two rows`,
    arrangement: 'cluster',
    hasCoupleBridge: false,
    rows: [
      { rowIndex: 0, seatIndices: topRow },
      { rowIndex: 1, seatIndices: bottomRow },
    ],
  };
}
