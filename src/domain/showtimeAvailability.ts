import type { AuditoriumSpec, DataState, Show, TimeOfDaySlot } from './types';

export type ShowAvailabilityStatus =
  | 'AVAILABLE'
  | 'LIMITED'
  | 'FAST_FILLING'
  | 'SOLD_OUT'
  | 'UNAVAILABLE';

export interface AvailabilityVisualSpec {
  status: ShowAvailabilityStatus;
  label: string;
  shortLabel: string;
  description: string;
  bookable: boolean;
  /** Accessible dot/accent colour in both light and dark themes */
  dotClass: string;
  /** Button/card container classes for compact & expanded showtimes (light + dark) */
  cardClass: string;
  /** Text badge styling (light + dark) */
  badgeClass: string;
  /** Primary time text colour */
  timeTextClass: string;
}

/**
 * Accessible 5-state availability colour system working cleanly in both light and dark themes.
 * Never relies exclusively on colour — always paired with explicit text labels and accessible icons.
 */
export const AVAILABILITY_SYSTEM: Record<ShowAvailabilityStatus, AvailabilityVisualSpec> = {
  AVAILABLE: {
    status: 'AVAILABLE',
    label: 'Available',
    shortLabel: 'Available',
    description: 'Verified seats currently available',
    bookable: true,
    dotClass: 'bg-emerald-600 dark:bg-[#65B995]',
    cardClass:
      'bg-emerald-50/75 dark:bg-[#1E2A27] border-emerald-600/35 dark:border-[#65B995]/38 hover:border-emerald-600 dark:hover:border-[#65B995]',
    badgeClass:
      'text-emerald-800 dark:text-[#65B995] bg-emerald-100/90 dark:bg-[#65B995]/15 border border-emerald-600/30 dark:border-[#65B995]/35',
    timeTextClass: 'text-emerald-950 dark:text-[#F3EEE5]',
  },
  LIMITED: {
    status: 'LIMITED',
    label: 'Limited Seats',
    shortLabel: 'Limited',
    description: 'Genuinely low remaining seats verified in inventory',
    bookable: true,
    dotClass: 'bg-amber-600 dark:bg-[#E5B36B]',
    cardClass:
      'bg-amber-50/80 dark:bg-[#2B261E] border-amber-600/40 dark:border-[#E5B36B]/42 hover:border-amber-600 dark:hover:border-[#E5B36B]',
    badgeClass:
      'text-amber-900 dark:text-[#E5B36B] bg-amber-100/90 dark:bg-[#E5B36B]/16 border border-amber-600/35 dark:border-[#E5B36B]/38',
    timeTextClass: 'text-amber-950 dark:text-[#F3EEE5]',
  },
  FAST_FILLING: {
    status: 'FAST_FILLING',
    label: 'Fast Filling',
    shortLabel: 'Fast Filling',
    description: 'Verified high demand / rapidly decreasing seat inventory',
    bookable: true,
    dotClass: 'bg-[#E55A50] dark:bg-[#FF6B61]',
    cardClass:
      'bg-rose-50/75 dark:bg-[#2D2123] border-[#E55A50]/40 dark:border-[#FF6B61]/42 hover:border-[#E55A50] dark:hover:border-[#FF6B61]',
    badgeClass:
      'text-[#B8433B] dark:text-[#FF8D85] bg-rose-100/90 dark:bg-[#FF6B61]/16 border border-[#E55A50]/35 dark:border-[#FF6B61]/40',
    timeTextClass: 'text-rose-950 dark:text-[#F3EEE5]',
  },
  SOLD_OUT: {
    status: 'SOLD_OUT',
    label: 'Sold Out',
    shortLabel: 'Sold Out',
    description: 'No seats remaining — booking disabled',
    bookable: false,
    dotClass: 'bg-rose-700/70 dark:bg-[#E87878]/65',
    cardClass:
      'bg-zinc-100/90 dark:bg-[#1C1E24] border-zinc-300 dark:border-[#333946] opacity-60 cursor-not-allowed',
    badgeClass:
      'text-rose-900 dark:text-[#E87878] bg-rose-100/80 dark:bg-[#E87878]/14 border border-rose-800/25 dark:border-[#E87878]/35',
    timeTextClass: 'text-zinc-500 dark:text-[#858B96] line-through',
  },
  UNAVAILABLE: {
    status: 'UNAVAILABLE',
    label: 'Unknown / Unverified',
    shortLabel: 'Unknown',
    description: 'Live inventory cannot be verified — distinct from Sold Out',
    bookable: true,
    dotClass: 'bg-zinc-500 dark:bg-[#858B96]',
    cardClass:
      'bg-zinc-50 dark:bg-[#242831] border-zinc-300 dark:border-[#333946] hover:border-zinc-500 dark:hover:border-[#8295D8]',
    badgeClass:
      'text-zinc-700 dark:text-[#B1B4BC] bg-zinc-200/75 dark:bg-[#2A2F38] border border-zinc-300 dark:border-[#3A4150]',
    timeTextClass: 'text-zinc-800 dark:text-[#F3EEE5]',
  },
};

export interface DerivedShowAvailability {
  status: ShowAvailabilityStatus;
  remainingSeats: number | null;
  totalSeats: number | null;
  sourceNote: string;
}

/**
 * Computes an honest availability state for an internal CineScope Show record.
 * CRITICAL DATA INTEGRITY RULE:
 * - Never displays green AVAILABLE simply because a showtime exists.
 * - If the show is in SAMPLE/UNAVAILABLE dataState without verified live inventory,
 *   returns UNAVAILABLE ("Unknown / Unverified") unless explicitly Sold Out or backed
 *   by actual verified live provider inventory.
 */
export function deriveShowAvailability(
  show: Show,
  auditorium?: AuditoriumSpec,
): DerivedShowAvailability {
  if (show.status === 'CANCELLED') {
    return {
      status: 'SOLD_OUT',
      remainingSeats: 0,
      totalSeats: auditorium ? auditorium.rows * auditorium.seatsPerRow : null,
      sourceNote: 'Screening cancelled',
    };
  }

  if (show.availabilityLabel === 'Sold Out') {
    return {
      status: 'SOLD_OUT',
      remainingSeats: 0,
      totalSeats: auditorium ? auditorium.rows * auditorium.seatsPerRow : null,
      sourceNote: 'Provider marked Sold Out',
    };
  }

  const dataState: DataState = show.dataState ?? 'SAMPLE';
  const isVerifiedProviderInventory = dataState === 'LIVE' || dataState === 'CACHED';

  // If inventory is NOT verified from a live/cached provider, DO NOT fake green AVAILABLE!
  if (!isVerifiedProviderInventory) {
    return {
      status: 'UNAVAILABLE',
      remainingSeats: null,
      totalSeats: auditorium ? auditorium.rows * auditorium.seatsPerRow : null,
      sourceNote: 'Test fixture — live seat inventory not connected (click to preview 3D hall)',
    };
  }

  const totalSeats = auditorium ? auditorium.rows * auditorium.seatsPerRow : null;
  const occupiedCount = show.initialOccupiedSeats?.length ?? 0;
  const remainingSeats = totalSeats !== null ? Math.max(0, totalSeats - occupiedCount) : null;

  if (remainingSeats === 0) {
    return {
      status: 'SOLD_OUT',
      remainingSeats: 0,
      totalSeats,
      sourceNote: '0 seats remaining in verified provider inventory',
    };
  }

  if (
    show.availabilityLabel === 'Almost Full' ||
    (remainingSeats !== null && totalSeats !== null && (remainingSeats <= 12 || remainingSeats / totalSeats <= 0.12))
  ) {
    return {
      status: 'LIMITED',
      remainingSeats,
      totalSeats,
      sourceNote:
        remainingSeats !== null
          ? `${remainingSeats} seats remaining (verified)`
          : 'Provider reported Limited seats',
    };
  }

  if (
    show.availabilityLabel === 'Filling Fast' ||
    (remainingSeats !== null && totalSeats !== null && (remainingSeats <= 32 || remainingSeats / totalSeats <= 0.3))
  ) {
    return {
      status: 'FAST_FILLING',
      remainingSeats,
      totalSeats,
      sourceNote:
        remainingSeats !== null
          ? `${remainingSeats} seats remaining — filling fast`
          : 'Provider reported Fast Filling',
    };
  }

  return {
    status: 'AVAILABLE',
    remainingSeats,
    totalSeats,
    sourceNote:
      remainingSeats !== null
        ? `${remainingSeats} seats available (verified)`
        : 'Verified available by provider',
  };
}

export function classifyTimeOfDaySlot(time24: string): TimeOfDaySlot {
  const hour = parseInt(time24.split(':')[0] ?? '12', 10);
  if (Number.isNaN(hour)) return 'EVENING';
  if (hour >= 5 && hour < 12) return 'MORNING';
  if (hour >= 12 && hour < 17) return 'AFTERNOON';
  if (hour >= 17 && hour < 21) return 'EVENING';
  return 'NIGHT';
}

export const TIME_OF_DAY_META: Array<{
  slot: TimeOfDaySlot;
  label: string;
  rangeLabel: string;
}> = [
  { slot: 'MORNING', label: 'Morning', rangeLabel: 'Before 12 PM' },
  { slot: 'AFTERNOON', label: 'Afternoon', rangeLabel: '12 PM – 5 PM' },
  { slot: 'EVENING', label: 'Evening', rangeLabel: '5 PM – 9 PM' },
  { slot: 'NIGHT', label: 'Night', rangeLabel: 'After 9 PM' },
];

export function format24hTo12h(time24: string): string {
  const [hStr, mStr] = time24.split(':');
  const h = parseInt(hStr ?? '0', 10);
  const m = (mStr ?? '00').padStart(2, '0');
  if (Number.isNaN(h)) return time24;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m} ${suffix}`;
}

export interface UnifiedShowtimeFilterState {
  timeSlot: 'ALL' | TimeOfDaySlot;
  language: string;
  format: string;
  audio: string;
  cinemaId: string;
  screenNumber: string;
  priceRange: 'ALL' | 'UNDER_200' | '200_400' | '400_700' | 'ABOVE_700';
}

export const DEFAULT_SHOWTIME_FILTERS: UnifiedShowtimeFilterState = {
  timeSlot: 'ALL',
  language: 'ALL',
  format: 'ALL',
  audio: 'ALL',
  cinemaId: 'ALL',
  screenNumber: 'ALL',
  priceRange: 'ALL',
};

export function matchesPriceRangeFilter(
  price: number | null | undefined,
  range: UnifiedShowtimeFilterState['priceRange'],
): boolean {
  if (range === 'ALL') return true;
  if (typeof price !== 'number' || !Number.isFinite(price)) return false;
  if (range === 'UNDER_200') return price <= 200;
  if (range === '200_400') return price > 200 && price <= 400;
  if (range === '400_700') return price > 400 && price <= 700;
  return price > 700;
}
