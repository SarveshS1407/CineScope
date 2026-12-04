/**
 * Cinema Chain Classification & PVR / Non-PVR Filter Engine.
 *
 * Classifies live cinema venues into honest, verifiable operator groups
 * (PVR / NON_PVR / UNKNOWN) and expandable subcategories without fabricating
 * ownership, duplicating cinemas across buckets, or conflating cinema chain
 * with screening formats (IMAX / 3D / 4DX / Dolby Atmos).
 */

export type CinemaOperatorType = 'PVR' | 'NON_PVR' | 'UNKNOWN';

export type PvrSubcategoryId =
  | 'pvr'
  | 'pvr_inox'
  | 'inox'
  | 'pvr_directors_cut'
  | 'pvr_luxe'
  | 'pvr_other_brands';

export type NonPvrSubcategoryId =
  | 'regional_chains'
  | 'other_multiplex_chains'
  | 'premium_independent'
  | 'single_screen'
  | 'independent'
  | 'other_verified';

export type CinemaVenueType =
  | 'MULTIPLEX'
  | 'PREMIUM_BOUTIQUE'
  | 'SINGLE_SCREEN'
  | 'UNKNOWN';

export type ClassificationSource =
  | 'PROVIDER_BRAND_PREFIX'
  | 'VERIFIED_CHAIN_DIRECTORY'
  | 'VENUE_METADATA_INFERENCE'
  | 'UNVERIFIED_OPERATOR';

export type ClassificationConfidence = 'HIGH' | 'MEDIUM' | 'LOW';

export interface CinemaClassificationInput {
  cinemaId: string;
  cinemaName: string;
  locality?: string | null;
  address?: string | null;
  amenities?: string[];
  formats?: string[];
  screens?: string[];
}

export interface CinemaClassification {
  operatorType: CinemaOperatorType;
  brandName: string;
  parentOperator: string | null;
  venueType: CinemaVenueType;
  pvrSubcategory: PvrSubcategoryId | null;
  nonPvrSubcategory: NonPvrSubcategoryId | null;
  /** Verified chain slug for dynamic city chain chips (e.g. "ags_cinemas", "cinepolis") */
  verifiedChainSlug: string | null;
  verifiedChainLabel: string | null;
  classificationSource: ClassificationSource;
  classificationConfidence: ClassificationConfidence;
  classificationNote: string;
}

export interface SubcategoryOption<T extends string = string> {
  id: T;
  label: string;
  count: number;
  kind: 'subcategory' | 'chain';
}

export const PVR_SUBCATEGORY_LABELS: Record<PvrSubcategoryId, string> = {
  pvr: 'PVR',
  pvr_inox: 'PVR INOX',
  inox: 'INOX',
  pvr_directors_cut: "PVR Director's Cut",
  pvr_luxe: 'PVR Luxe',
  pvr_other_brands: 'Other Verified PVR Brands',
};

export const NON_PVR_SUBCATEGORY_LABELS: Record<NonPvrSubcategoryId, string> = {
  regional_chains: 'Regional Chains',
  other_multiplex_chains: 'Other Multiplex Chains',
  premium_independent: 'Premium Independent Cinemas',
  single_screen: 'Single-Screen Theatres',
  independent: 'Independent Cinemas',
  other_verified: 'Other Verified Cinemas',
};

interface KnownChainRule {
  pattern: RegExp;
  brandName: string;
  parentOperator: string;
  slug: string;
  subcategory: 'other_multiplex_chains' | 'regional_chains';
  venueType: CinemaVenueType;
}

/**
 * Verified non-PVR national/international multiplex chains & established regional chains
 * operating in India. Only matched when the venue name explicitly identifies the brand.
 */
const VERIFIED_NON_PVR_CHAINS: KnownChainRule[] = [
  // National / International Multiplex Chains (Non-PVR)
  {
    pattern: /\bcin[eé]polis\b/i,
    brandName: 'Cinépolis',
    parentOperator: 'Cinépolis India',
    slug: 'cinepolis',
    subcategory: 'other_multiplex_chains',
    venueType: 'MULTIPLEX',
  },
  {
    pattern: /\bmiraj\s+cinemas?\b/i,
    brandName: 'Miraj Cinemas',
    parentOperator: 'Miraj Entertainment',
    slug: 'miraj_cinemas',
    subcategory: 'other_multiplex_chains',
    venueType: 'MULTIPLEX',
  },
  {
    pattern: /\bmoviemax\b/i,
    brandName: 'MovieMax',
    parentOperator: 'Kanakia Group (MovieMax)',
    slug: 'moviemax',
    subcategory: 'other_multiplex_chains',
    venueType: 'MULTIPLEX',
  },
  {
    pattern: /\bcarnival\s+cinemas?\b/i,
    brandName: 'Carnival Cinemas',
    parentOperator: 'Carnival Cinemas',
    slug: 'carnival_cinemas',
    subcategory: 'other_multiplex_chains',
    venueType: 'MULTIPLEX',
  },
  {
    pattern: /\bmukta\s*a2\b/i,
    brandName: 'Mukta A2 Cinemas',
    parentOperator: 'Mukta Arts',
    slug: 'mukta_a2',
    subcategory: 'other_multiplex_chains',
    venueType: 'MULTIPLEX',
  },
  {
    pattern: /\bny\s+cinemas?\b/i,
    brandName: 'NY Cinemas',
    parentOperator: 'NY Cinemas',
    slug: 'ny_cinemas',
    subcategory: 'other_multiplex_chains',
    venueType: 'MULTIPLEX',
  },
  {
    pattern: /\bwave\s+cinemas?\b/i,
    brandName: 'Wave Cinemas',
    parentOperator: 'Wave Group',
    slug: 'wave_cinemas',
    subcategory: 'other_multiplex_chains',
    venueType: 'MULTIPLEX',
  },
  {
    pattern: /\bconnplex\b/i,
    brandName: 'Connplex',
    parentOperator: 'Connplex Cinemas',
    slug: 'connplex',
    subcategory: 'other_multiplex_chains',
    venueType: 'PREMIUM_BOUTIQUE',
  },
  {
    pattern: /\brajhans\s+cinemas?\b/i,
    brandName: 'Rajhans Cinemas',
    parentOperator: 'Rajhans Group',
    slug: 'rajhans',
    subcategory: 'other_multiplex_chains',
    venueType: 'MULTIPLEX',
  },

  // Established Regional Cinema Chains (Non-PVR)
  {
    pattern: /\bags\s+cinemas?\b/i,
    brandName: 'AGS Cinemas',
    parentOperator: 'AGS Entertainment',
    slug: 'ags_cinemas',
    subcategory: 'regional_chains',
    venueType: 'MULTIPLEX',
  },
  {
    pattern: /\bmovietime\b/i,
    brandName: 'MovieTime Cinemas',
    parentOperator: 'MovieTime Cinemas',
    slug: 'movietime',
    subcategory: 'regional_chains',
    venueType: 'MULTIPLEX',
  },
  {
    pattern: /\bmaxus\s+cinemas?\b/i,
    brandName: 'Maxus Cinemas',
    parentOperator: 'Maxus Cinemas',
    slug: 'maxus_cinemas',
    subcategory: 'regional_chains',
    venueType: 'MULTIPLEX',
  },
  {
    pattern: /\bamb\s+cinemas?\b/i,
    brandName: 'AMB Cinemas',
    parentOperator: 'Asian Multiplexes & GMB',
    slug: 'amb_cinemas',
    subcategory: 'regional_chains',
    venueType: 'MULTIPLEX',
  },
  {
    pattern: /\basian\s+(?:cinemas?|mukta|satyam|lakshmikala|mcube|shaheen|sridevi|ganga|radhika)\b/i,
    brandName: 'Asian Cinemas',
    parentOperator: 'Asian Cinemas',
    slug: 'asian_cinemas',
    subcategory: 'regional_chains',
    venueType: 'MULTIPLEX',
  },
  {
    pattern: /\bgopalan\s+(?:cinemas?|grand|mall)\b/i,
    brandName: 'Gopalan Cinemas',
    parentOperator: 'Gopalan Enterprises',
    slug: 'gopalan_cinemas',
    subcategory: 'regional_chains',
    venueType: 'MULTIPLEX',
  },
  {
    pattern: /\bmayajaal\b/i,
    brandName: 'Mayajaal Multiplex',
    parentOperator: 'Mayajaal Entertainment',
    slug: 'mayajaal',
    subcategory: 'regional_chains',
    venueType: 'MULTIPLEX',
  },
  {
    pattern: /\brohini\s+silver\s+screens?\b/i,
    brandName: 'Rohini Silver Screens',
    parentOperator: 'Rohini Silver Screens',
    slug: 'rohini_silver_screens',
    subcategory: 'regional_chains',
    venueType: 'MULTIPLEX',
  },
  {
    pattern: /\bcity\s+pride\b/i,
    brandName: 'City Pride',
    parentOperator: 'City Pride Multiplex',
    slug: 'city_pride',
    subcategory: 'regional_chains',
    venueType: 'MULTIPLEX',
  },
  {
    pattern: /\be-?square\b/i,
    brandName: 'E-Square',
    parentOperator: 'E-Square Multiplex',
    slug: 'e_square',
    subcategory: 'regional_chains',
    venueType: 'MULTIPLEX',
  },
  {
    pattern: /\bprasads\b/i,
    brandName: 'Prasads Multiplex',
    parentOperator: 'Prasads Media',
    slug: 'prasads',
    subcategory: 'regional_chains',
    venueType: 'MULTIPLEX',
  },
];

const PREMIUM_INDEPENDENT_SIGNAL =
  /\b(4k|rgb\s*laser|laser|dolby\s*atmos|atmos|plf|couple\s*sofa|couple\s*seats?|christie\s*vive|lounge|epi?q|barco|dts:?x)\b/i;

const SINGLE_SCREEN_NAME_SIGNAL = /\b(theatre|theater|talkies|picture\s*palace|chitra\s*mandir)\b/i;
const INDEPENDENT_CINEMA_SIGNAL = /\b(cinemas?|complex|cineplex|screens?|multiplex|theatre|theater|talkies)\b/i;

/**
 * Classifies a single cinema venue strictly from verifiable provider attributes.
 * Never fabricates parent ownership or assigns unknown venues to PVR/Non-PVR guesses.
 */
export function classifyCinemaVenue(venue: CinemaClassificationInput): CinemaClassification {
  const name = (venue.cinemaName || '').trim();
  const amenitiesText = (venue.amenities ?? []).join(' ');
  const combinedSignals = `${name} ${amenitiesText}`;
  const screenCount = venue.screens?.length ?? 0;

  // -------------------------------------------------------------------------
  // 1. PVR INOX Limited Group (verified brand prefixes in provider venue name)
  // -------------------------------------------------------------------------
  const hasPvr = /\bpvr\b/i.test(name);
  const hasInox = /\binox\b/i.test(name);

  if (hasPvr || hasInox) {
    // Specific PVR sub-brands checked from most specific to general
    if (/\bdirector'?s\s*cut\b/i.test(name)) {
      return {
        operatorType: 'PVR',
        brandName: "PVR Director's Cut",
        parentOperator: 'PVR INOX Ltd.',
        venueType: 'PREMIUM_BOUTIQUE',
        pvrSubcategory: 'pvr_directors_cut',
        nonPvrSubcategory: null,
        verifiedChainSlug: 'pvr_directors_cut',
        verifiedChainLabel: "PVR Director's Cut",
        classificationSource: 'PROVIDER_BRAND_PREFIX',
        classificationConfidence: 'HIGH',
        classificationNote: "Verified PVR Director's Cut luxury venue from provider listing.",
      };
    }

    if (/\bpvr\b.*\bluxe\b|\bluxe\b.*\bpvr\b|\binox\b.*\binsignia\b/i.test(name)) {
      const isInsignia = /\binsignia\b/i.test(name);
      return {
        operatorType: 'PVR',
        brandName: isInsignia ? 'INOX Insignia' : 'PVR Luxe',
        parentOperator: 'PVR INOX Ltd.',
        venueType: 'PREMIUM_BOUTIQUE',
        pvrSubcategory: isInsignia ? 'pvr_other_brands' : 'pvr_luxe',
        nonPvrSubcategory: null,
        verifiedChainSlug: isInsignia ? 'inox_insignia' : 'pvr_luxe',
        verifiedChainLabel: isInsignia ? 'INOX Insignia' : 'PVR Luxe',
        classificationSource: 'PROVIDER_BRAND_PREFIX',
        classificationConfidence: 'HIGH',
        classificationNote: `Verified ${isInsignia ? 'INOX Insignia' : 'PVR Luxe'} venue from provider listing.`,
      };
    }

    if (/\b(escape|icon|superplex|maison|playhouse|gold\s*class|p\[xl\]|pxl|bigpix|kiddles)\b/i.test(name)) {
      let brandName = 'PVR Specialty Brand';
      if (/\bescape\b/i.test(name)) brandName = 'PVR Escape';
      else if (/\bicon\b/i.test(name)) brandName = 'PVR ICON';
      else if (/\bsuperplex\b/i.test(name)) brandName = 'PVR Superplex';
      else if (/\bmaison\b/i.test(name)) brandName = 'Maison PVR';
      else if (/\bplayhouse\b/i.test(name)) brandName = 'PVR Playhouse';
      return {
        operatorType: 'PVR',
        brandName,
        parentOperator: 'PVR INOX Ltd.',
        venueType: 'MULTIPLEX',
        pvrSubcategory: 'pvr_other_brands',
        nonPvrSubcategory: null,
        verifiedChainSlug: brandName.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
        verifiedChainLabel: brandName,
        classificationSource: 'PROVIDER_BRAND_PREFIX',
        classificationConfidence: 'HIGH',
        classificationNote: `Verified ${brandName} venue operated by PVR INOX Ltd.`,
      };
    }

    if (hasPvr && hasInox) {
      return {
        operatorType: 'PVR',
        brandName: 'PVR INOX',
        parentOperator: 'PVR INOX Ltd.',
        venueType: 'MULTIPLEX',
        pvrSubcategory: 'pvr_inox',
        nonPvrSubcategory: null,
        verifiedChainSlug: 'pvr_inox',
        verifiedChainLabel: 'PVR INOX',
        classificationSource: 'PROVIDER_BRAND_PREFIX',
        classificationConfidence: 'HIGH',
        classificationNote: 'Verified PVR INOX co-branded multiplex from provider listing.',
      };
    }

    if (hasInox) {
      return {
        operatorType: 'PVR',
        brandName: 'INOX',
        parentOperator: 'PVR INOX Ltd.',
        venueType: 'MULTIPLEX',
        pvrSubcategory: 'inox',
        nonPvrSubcategory: null,
        verifiedChainSlug: 'inox',
        verifiedChainLabel: 'INOX',
        classificationSource: 'PROVIDER_BRAND_PREFIX',
        classificationConfidence: 'HIGH',
        classificationNote: 'Verified INOX multiplex (PVR INOX Ltd.) from provider listing.',
      };
    }

    return {
      operatorType: 'PVR',
      brandName: 'PVR',
      parentOperator: 'PVR INOX Ltd.',
      venueType: 'MULTIPLEX',
      pvrSubcategory: 'pvr',
      nonPvrSubcategory: null,
      verifiedChainSlug: 'pvr',
      verifiedChainLabel: 'PVR',
      classificationSource: 'PROVIDER_BRAND_PREFIX',
      classificationConfidence: 'HIGH',
      classificationNote: 'Verified PVR multiplex (PVR INOX Ltd.) from provider listing.',
    };
  }

  // -------------------------------------------------------------------------
  // 2. Verified Non-PVR National & Regional Cinema Chains
  // -------------------------------------------------------------------------
  for (const rule of VERIFIED_NON_PVR_CHAINS) {
    if (rule.pattern.test(name)) {
      return {
        operatorType: 'NON_PVR',
        brandName: rule.brandName,
        parentOperator: rule.parentOperator,
        venueType: rule.venueType,
        pvrSubcategory: null,
        nonPvrSubcategory: rule.subcategory,
        verifiedChainSlug: rule.slug,
        verifiedChainLabel: rule.brandName,
        classificationSource: 'VERIFIED_CHAIN_DIRECTORY',
        classificationConfidence: 'HIGH',
        classificationNote: `Verified ${rule.brandName} venue (${rule.parentOperator}).`,
      };
    }
  }

  // -------------------------------------------------------------------------
  // 3. Verified Non-PVR Independent / Premium Independent / Single-Screen Venues
  //    Strictly requires verifiable cinema/theatre naming or technical metadata;
  //    never guesses ownership when venue metadata is opaque.
  // -------------------------------------------------------------------------
  const hasPremiumTech = PREMIUM_INDEPENDENT_SIGNAL.test(combinedSignals);
  const looksSingleScreenByName = SINGLE_SCREEN_NAME_SIGNAL.test(name);
  const looksCinemaVenue = INDEPENDENT_CINEMA_SIGNAL.test(name);

  if (looksCinemaVenue || hasPremiumTech) {
    // Explicit single-screen theatre (1 active screen + Theatre/Talkies naming without multi-screen count)
    if (looksSingleScreenByName && screenCount <= 1 && !/\b(complex|multiplex|screens)\b/i.test(name)) {
      return {
        operatorType: 'NON_PVR',
        brandName: hasPremiumTech ? 'Upgraded Single-Screen Theatre' : 'Single-Screen Theatre',
        parentOperator: null,
        venueType: 'SINGLE_SCREEN',
        pvrSubcategory: null,
        nonPvrSubcategory: 'single_screen',
        verifiedChainSlug: null,
        verifiedChainLabel: null,
        classificationSource: 'VENUE_METADATA_INFERENCE',
        classificationConfidence: 'MEDIUM',
        classificationNote:
          'Classified from provider venue title and single-screen auditorium metadata; independent operator ownership not published.',
      };
    }

    // Premium Independent Cinema (4K RGB Laser / Dolby Atmos / PLF / Couple Sofa / Multi-screen independent)
    if (hasPremiumTech) {
      return {
        operatorType: 'NON_PVR',
        brandName: 'Premium Independent',
        parentOperator: null,
        venueType: screenCount >= 2 ? 'MULTIPLEX' : 'PREMIUM_BOUTIQUE',
        pvrSubcategory: null,
        nonPvrSubcategory: 'premium_independent',
        verifiedChainSlug: null,
        verifiedChainLabel: null,
        classificationSource: 'VENUE_METADATA_INFERENCE',
        classificationConfidence: 'MEDIUM',
        classificationNote:
          'Classified as Non-PVR Premium Independent from published projection/audio/lounge venue metadata; corporate parent not listed.',
      };
    }

    // Standard Independent Cinema / Complex
    return {
      operatorType: 'NON_PVR',
      brandName: 'Independent Cinema',
      parentOperator: null,
      venueType: screenCount >= 2 ? 'MULTIPLEX' : screenCount === 1 ? 'SINGLE_SCREEN' : 'UNKNOWN',
      pvrSubcategory: null,
      nonPvrSubcategory: screenCount === 1 ? 'single_screen' : 'independent',
      verifiedChainSlug: null,
      verifiedChainLabel: null,
      classificationSource: 'VENUE_METADATA_INFERENCE',
      classificationConfidence: 'MEDIUM',
      classificationNote:
        'Classified as Non-PVR independent venue from provider listing; operator company not separately published.',
    };
  }

  // -------------------------------------------------------------------------
  // 4. Honest Unclassified Fallback (never falsely assigned)
  // -------------------------------------------------------------------------
  return {
    operatorType: 'UNKNOWN',
    brandName: 'Unclassified Venue',
    parentOperator: null,
    venueType: 'UNKNOWN',
    pvrSubcategory: null,
    nonPvrSubcategory: null,
    verifiedChainSlug: null,
    verifiedChainLabel: null,
    classificationSource: 'UNVERIFIED_OPERATOR',
    classificationConfidence: 'LOW',
    classificationNote: 'Operator and chain ownership could not be verified from provider metadata.',
  };
}

export interface ClassifiedCinemaItem<T extends CinemaClassificationInput = CinemaClassificationInput> {
  venue: T;
  classification: CinemaClassification;
}

export type PrimaryCinemaFilter = 'ALL' | 'PVR' | 'NON_PVR' | 'UNKNOWN';

export interface CinemaFilterCatalog<T extends CinemaClassificationInput = CinemaClassificationInput> {
  deduplicated: ClassifiedCinemaItem<T>[];
  counts: {
    all: number;
    pvr: number;
    nonPvr: number;
    unknown: number;
  };
  pvrSubcategories: SubcategoryOption<PvrSubcategoryId>[];
  nonPvrSubcategories: SubcategoryOption<NonPvrSubcategoryId>[];
  /** Verified local Non-PVR chains actually present in the currently selected city */
  localNonPvrChains: SubcategoryOption<string>[];
}

const PVR_SUBCATEGORY_ORDER: PvrSubcategoryId[] = [
  'pvr',
  'pvr_inox',
  'inox',
  'pvr_directors_cut',
  'pvr_luxe',
  'pvr_other_brands',
];

const NON_PVR_SUBCATEGORY_ORDER: NonPvrSubcategoryId[] = [
  'regional_chains',
  'other_multiplex_chains',
  'premium_independent',
  'single_screen',
  'independent',
  'other_verified',
];

/**
 * Deduplicates venues by `cinemaId`, classifies every venue deterministically,
 * and computes only the verified subcategories actually populated in this city.
 */
export function buildCinemaFilterCatalog<T extends CinemaClassificationInput>(
  venues: T[],
): CinemaFilterCatalog<T> {
  const seenIds = new Set<string>();
  const deduplicated: ClassifiedCinemaItem<T>[] = [];

  for (const venue of venues) {
    const id = String(venue.cinemaId || '').trim();
    if (!id || seenIds.has(id)) continue;
    seenIds.add(id);
    deduplicated.push({
      venue,
      classification: classifyCinemaVenue(venue),
    });
  }

  let pvr = 0;
  let nonPvr = 0;
  let unknown = 0;

  const pvrSubCounts = new Map<PvrSubcategoryId, number>();
  const nonPvrSubCounts = new Map<NonPvrSubcategoryId, number>();
  const localChainCounts = new Map<string, { label: string; count: number }>();

  for (const item of deduplicated) {
    const c = item.classification;
    if (c.operatorType === 'PVR') {
      pvr += 1;
      if (c.pvrSubcategory) {
        pvrSubCounts.set(c.pvrSubcategory, (pvrSubCounts.get(c.pvrSubcategory) ?? 0) + 1);
      }
    } else if (c.operatorType === 'NON_PVR') {
      nonPvr += 1;
      if (c.nonPvrSubcategory) {
        nonPvrSubCounts.set(c.nonPvrSubcategory, (nonPvrSubCounts.get(c.nonPvrSubcategory) ?? 0) + 1);
      }
      if (c.verifiedChainSlug && c.verifiedChainLabel) {
        const existing = localChainCounts.get(c.verifiedChainSlug) ?? {
          label: c.verifiedChainLabel,
          count: 0,
        };
        existing.count += 1;
        localChainCounts.set(c.verifiedChainSlug, existing);
      }
    } else {
      unknown += 1;
    }
  }

  const pvrSubcategories: SubcategoryOption<PvrSubcategoryId>[] = PVR_SUBCATEGORY_ORDER
    .filter((id) => (pvrSubCounts.get(id) ?? 0) > 0)
    .map((id) => ({
      id,
      label: PVR_SUBCATEGORY_LABELS[id],
      count: pvrSubCounts.get(id) ?? 0,
      kind: 'subcategory',
    }));

  const nonPvrSubcategories: SubcategoryOption<NonPvrSubcategoryId>[] = NON_PVR_SUBCATEGORY_ORDER
    .filter((id) => (nonPvrSubCounts.get(id) ?? 0) > 0)
    .map((id) => ({
      id,
      label: NON_PVR_SUBCATEGORY_LABELS[id],
      count: nonPvrSubCounts.get(id) ?? 0,
      kind: 'subcategory',
    }));

  const localNonPvrChains: SubcategoryOption<string>[] = Array.from(localChainCounts.entries())
    .sort((a, b) => b[1].count - a[1].count || a[1].label.localeCompare(b[1].label))
    .map(([slug, info]) => ({
      id: `chain:${slug}`,
      label: info.label,
      count: info.count,
      kind: 'chain',
    }));

  return {
    deduplicated,
    counts: {
      all: deduplicated.length,
      pvr,
      nonPvr,
      unknown,
    },
    pvrSubcategories,
    nonPvrSubcategories,
    localNonPvrChains,
  };
}

export interface CinemaFilterCriteria {
  primary: PrimaryCinemaFilter;
  /** Subcategory ID (e.g. 'inox', 'regional_chains') or local chain key ('chain:ags_cinemas') or 'ALL' */
  subcategory: string;
  /** Independent screening format dimension (e.g. 'ALL', 'IMAX 3D', '3D', '2D') */
  format: string;
  /** Optional free-text search over cinema name, locality, brand, or movie titles */
  search?: string;
}

/**
 * Applies primary operator filter, subcategory/chain filter, independent screening format filter,
 * and search query while guaranteeing zero duplicate cinema entries.
 */
export function filterClassifiedCinemas<
  T extends CinemaClassificationInput & { movies?: Array<{ title: string }> },
>(
  items: ClassifiedCinemaItem<T>[],
  criteria: CinemaFilterCriteria,
): ClassifiedCinemaItem<T>[] {
  const q = (criteria.search ?? '').trim().toLowerCase();
  const seen = new Set<string>();
  const out: ClassifiedCinemaItem<T>[] = [];

  for (const item of items) {
    if (seen.has(item.venue.cinemaId)) continue;
    const { venue, classification } = item;

    // 1. Primary operator classification filter
    if (criteria.primary !== 'ALL' && classification.operatorType !== criteria.primary) {
      continue;
    }

    // 2. Subcategory or local verified chain filter
    if (criteria.subcategory && criteria.subcategory !== 'ALL') {
      if (criteria.subcategory.startsWith('chain:')) {
        const slug = criteria.subcategory.slice('chain:'.length);
        if (classification.verifiedChainSlug !== slug) continue;
      } else if (criteria.primary === 'PVR') {
        if (classification.pvrSubcategory !== criteria.subcategory) continue;
      } else if (criteria.primary === 'NON_PVR') {
        if (classification.nonPvrSubcategory !== criteria.subcategory) continue;
      }
    }

    // 3. Independent screening format filter (strictly separate from operator classification)
    if (criteria.format && criteria.format !== 'ALL') {
      const formats = venue.formats ?? [];
      if (!formats.includes(criteria.format)) continue;
    }

    // 4. Search filter
    if (q) {
      const matchesName = venue.cinemaName.toLowerCase().includes(q);
      const matchesLocality = (venue.locality ?? '').toLowerCase().includes(q);
      const matchesBrand = classification.brandName.toLowerCase().includes(q);
      const matchesMovie = (venue.movies ?? []).some((m) =>
        m.title.toLowerCase().includes(q),
      );
      if (!matchesName && !matchesLocality && !matchesBrand && !matchesMovie) continue;
    }

    seen.add(venue.cinemaId);
    out.push(item);
  }

  return out;
}
