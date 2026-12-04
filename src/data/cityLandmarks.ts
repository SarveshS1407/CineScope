import type { CityName } from '../domain/types';

export type LandmarkComposition = 'spire' | 'arch' | 'facade' | 'skyline' | 'coastal';

export interface CityLandmarkInfo {
  city: CityName;
  slug: string;
  region: string;
  landmark: string;
  description: string;
  /** Locally bundled verified Wikimedia Commons architectural photograph */
  imageUrl: string;
  /** Tailored CSS object-position framing the landmark cleanly */
  objectPosition: string;
  accent: string;
  composition: LandmarkComposition;
  featured: boolean;
  attribution: {
    source: 'Wikimedia Commons';
    author: string;
    license: string;
    licenseUrl: string;
    commonsUrl: string;
  };
}

/**
 * Verified architectural landmark dataset for all 15 supported CineScope cities.
 * Every image in /public/landmarks/*.jpg was fetched directly from Wikimedia Commons
 * via the official Wikipedia & Commons MediaWiki APIs with authentic author and license metadata.
 */
export const CITY_LANDMARKS: readonly CityLandmarkInfo[] = [
  {
    city: 'Chennai',
    slug: 'chennai',
    region: 'Tamil Nadu',
    landmark: 'Kapaleeshwarar Temple',
    description: 'Coastal cinema heritage, historic single screens & IMAX',
    imageUrl: '/landmarks/chennai.jpg',
    objectPosition: '50% 48%',
    accent: '#F16B61',
    composition: 'spire',
    featured: true,
    attribution: {
      source: 'Wikimedia Commons',
      author: 'Mohan Krishnan',
      license: 'CC BY-SA 3.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0',
      commonsUrl: 'https://commons.wikimedia.org/wiki/File:Kapaleeswarar1.jpg',
    },
  },
  {
    city: 'Mumbai',
    slug: 'mumbai',
    region: 'Maharashtra',
    landmark: 'Gateway of India',
    description: 'The home of Hindi cinema, art-deco halls & sea-view premieres',
    imageUrl: '/landmarks/mumbai.jpg',
    objectPosition: '50% 28%',
    accent: '#D8B56D',
    composition: 'arch',
    featured: true,
    attribution: {
      source: 'Wikimedia Commons',
      author: 'A.Savin',
      license: 'FAL',
      licenseUrl: 'http://artlibre.org/licence/lal/en',
      commonsUrl: 'https://commons.wikimedia.org/wiki/File:Mumbai_03-2016_30_Gateway_of_India.jpg',
    },
  },
  {
    city: 'Bengaluru',
    slug: 'bengaluru',
    region: 'Karnataka',
    landmark: 'Vidhana Soudha',
    description: 'Multilingual premieres, laser projection & boutique screens',
    imageUrl: '/landmarks/bengaluru.jpg',
    objectPosition: '50% 36%',
    accent: '#71B8A4',
    composition: 'facade',
    featured: true,
    attribution: {
      source: 'Wikimedia Commons',
      author: 'Yashaswi.jayakumar',
      license: 'CC BY-SA 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
      commonsUrl: 'https://commons.wikimedia.org/wiki/File:Lighting_of_Vidhana_Soudha.jpg',
    },
  },
  {
    city: 'Hyderabad',
    slug: 'hyderabad',
    region: 'Telangana',
    landmark: 'Charminar',
    description: 'Grand cinema palaces, Dolby Atmos halls & pan-Indian blockbusters',
    imageUrl: '/landmarks/hyderabad.jpg',
    objectPosition: '50% 24%',
    accent: '#D8B56D',
    composition: 'arch',
    featured: true,
    attribution: {
      source: 'Wikimedia Commons',
      author: 'DidierTais',
      license: 'CC BY-SA 3.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0',
      commonsUrl: 'https://commons.wikimedia.org/wiki/File:Charminar_Hyderabad_1.jpg',
    },
  },
  {
    city: 'Delhi NCR',
    slug: 'delhi-ncr',
    region: 'National Capital',
    landmark: 'India Gate',
    description: 'Director cuts, luxury auditoriums & festival screenings',
    imageUrl: '/landmarks/delhi-ncr.jpg',
    objectPosition: '50% 22%',
    accent: '#F16B61',
    composition: 'arch',
    featured: true,
    attribution: {
      source: 'Wikimedia Commons',
      author: 'AKS.9955',
      license: 'CC BY-SA 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
      commonsUrl: 'https://commons.wikimedia.org/wiki/File:India_Gate_front.jpg',
    },
  },
  {
    city: 'Kolkata',
    slug: 'kolkata',
    region: 'West Bengal',
    landmark: 'Howrah Bridge',
    description: 'Storied film culture, arthouse classics & evening matinees',
    imageUrl: '/landmarks/kolkata.jpg',
    objectPosition: '50% 42%',
    accent: '#D8B56D',
    composition: 'skyline',
    featured: true,
    attribution: {
      source: 'Wikimedia Commons',
      author: 'Apoorva Karlekar',
      license: 'CC BY-SA 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
      commonsUrl: 'https://commons.wikimedia.org/wiki/File:Howrah_bridge_at_night.jpg',
    },
  },
  {
    city: 'Pune',
    slug: 'pune',
    region: 'Maharashtra',
    landmark: 'Shaniwar Wada',
    description: 'Film archive heritage, Marathi cinema & modern multiplexes',
    imageUrl: '/landmarks/pune.jpg',
    objectPosition: '50% 35%',
    accent: '#71B8A4',
    composition: 'facade',
    featured: true,
    attribution: {
      source: 'Wikimedia Commons',
      author: 'DesiBoy101',
      license: 'CC BY 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by/4.0',
      commonsUrl: 'https://commons.wikimedia.org/wiki/File:Front_view_of_Shaniwar_Wada_illuminated.jpg',
    },
  },
  {
    city: 'Kochi',
    slug: 'kochi',
    region: 'Kerala',
    landmark: 'Fort Kochi Fishing Nets',
    description: 'Malayalam new-wave cinema, waterfront screens & Atmos',
    imageUrl: '/landmarks/kochi.jpg',
    objectPosition: '50% 48%',
    accent: '#8295D8',
    composition: 'coastal',
    featured: true,
    attribution: {
      source: 'Wikimedia Commons',
      author: 'Vyacheslav Argenberg',
      license: 'CC BY 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by/4.0',
      commonsUrl: 'https://commons.wikimedia.org/wiki/File:Kochi,_Fishing_nets_at_sunset,_Kerala,_India.jpg',
    },
  },
  {
    city: 'Jaipur',
    slug: 'jaipur',
    region: 'Rajasthan',
    landmark: 'Hawa Mahal',
    description: 'Heritage auditoriums & iconic Pink City screenings',
    imageUrl: '/landmarks/jaipur.jpg',
    objectPosition: '50% 34%',
    accent: '#F16B61',
    composition: 'facade',
    featured: false,
    attribution: {
      source: 'Wikimedia Commons',
      author: 'Chainwit.',
      license: 'CC BY-SA 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
      commonsUrl:
        'https://commons.wikimedia.org/wiki/File:East_facade_Hawa_Mahal_Jaipur_from_ground_level_(July_2022)_-_img_01.jpg',
    },
  },
  {
    city: 'Ahmedabad',
    slug: 'ahmedabad',
    region: 'Gujarat',
    landmark: 'Sidi Saiyyed Mosque',
    description: 'Architectural latticework & vibrant evening showtimes',
    imageUrl: '/landmarks/ahmedabad.jpg',
    objectPosition: '50% 40%',
    accent: '#D8B56D',
    composition: 'facade',
    featured: false,
    attribution: {
      source: 'Wikimedia Commons',
      author: 'Bernard Gagnon',
      license: 'CC BY-SA 3.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0',
      commonsUrl: 'https://commons.wikimedia.org/wiki/File:Sidi_Saiyyed_Mosque,_Ahmedabad.jpg',
    },
  },
  {
    city: 'Lucknow',
    slug: 'lucknow',
    region: 'Uttar Pradesh',
    landmark: 'Rumi Darwaza',
    description: 'Awadhi grandeur & lively big-screen openings',
    imageUrl: '/landmarks/lucknow.jpg',
    objectPosition: '50% 36%',
    accent: '#D8B56D',
    composition: 'arch',
    featured: false,
    attribution: {
      source: 'Wikimedia Commons',
      author: 'Rishabhgpt',
      license: 'CC BY-SA 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
      commonsUrl: 'https://commons.wikimedia.org/wiki/File:Rumi_Darwaza_-_DSC2797-01.jpg',
    },
  },
  {
    city: 'Coimbatore',
    slug: 'coimbatore',
    region: 'Tamil Nadu',
    landmark: 'Perur Pateeswarar Temple',
    description: 'Passionate Tamil cinema crowd & crisp soundstages',
    imageUrl: '/landmarks/coimbatore.jpg',
    objectPosition: '50% 42%',
    accent: '#F16B61',
    composition: 'spire',
    featured: false,
    attribution: {
      source: 'Wikimedia Commons',
      author: 'Balajijagadesh',
      license: 'CC BY-SA 3.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0',
      commonsUrl: 'https://commons.wikimedia.org/wiki/File:PERUR_PATTEESHWARAR_TEMPLE.jpg',
    },
  },
  {
    city: 'Chandigarh',
    slug: 'chandigarh',
    region: 'Punjab & Haryana',
    landmark: 'Open Hand Monument',
    description: 'Modernist design city with curated multiplexes',
    imageUrl: '/landmarks/chandigarh.jpg',
    objectPosition: '50% 38%',
    accent: '#71B8A4',
    composition: 'skyline',
    featured: false,
    attribution: {
      source: 'Wikimedia Commons',
      author: 'Nicholas.iyadurai',
      license: 'CC BY-SA 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
      commonsUrl:
        'https://commons.wikimedia.org/wiki/File:Chandigarh_Capitol_Complex_-_Le_Corbusier_-_Open_hand_monument.jpg',
    },
  },
  {
    city: 'Indore',
    slug: 'indore',
    region: 'Madhya Pradesh',
    landmark: 'Rajwada Palace',
    description: 'Historic central square & bustling weekend cinema',
    imageUrl: '/landmarks/indore.jpg',
    objectPosition: '50% 35%',
    accent: '#D8B56D',
    composition: 'facade',
    featured: false,
    attribution: {
      source: 'Wikimedia Commons',
      author: 'DeepakNigam',
      license: 'CC BY-SA 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
      commonsUrl: 'https://commons.wikimedia.org/wiki/File:Indore_Rajwada01.jpg',
    },
  },
  {
    city: 'Visakhapatnam',
    slug: 'visakhapatnam',
    region: 'Andhra Pradesh',
    landmark: 'Kailasagiri & Bay Coast',
    description: 'East coast skyline & high-energy Telugu releases',
    imageUrl: '/landmarks/visakhapatnam.jpg',
    objectPosition: '50% 45%',
    accent: '#8295D8',
    composition: 'coastal',
    featured: false,
    attribution: {
      source: 'Wikimedia Commons',
      author: 'kmdangi',
      license: 'CC BY-SA 3.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0',
      commonsUrl: 'https://commons.wikimedia.org/wiki/File:Kailasagiri.jpg',
    },
  },
];

export const FEATURED_CITY_LANDMARKS: readonly CityLandmarkInfo[] = CITY_LANDMARKS.filter(
  (item) => item.featured,
);

export const OTHER_CITY_LANDMARKS: readonly CityLandmarkInfo[] = CITY_LANDMARKS.filter(
  (item) => !item.featured,
);

const LANDMARK_MAP = new Map<CityName, CityLandmarkInfo>(
  CITY_LANDMARKS.map((entry) => [entry.city, entry]),
);

export function getCityLandmark(city: CityName): CityLandmarkInfo {
  return LANDMARK_MAP.get(city) ?? CITY_LANDMARKS[0];
}

export function filterCityLandmarks(query: string): CityLandmarkInfo[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...CITY_LANDMARKS];
  return CITY_LANDMARKS.filter(
    (entry) =>
      entry.city.toLowerCase().includes(q) ||
      entry.region.toLowerCase().includes(q) ||
      entry.landmark.toLowerCase().includes(q),
  );
}
