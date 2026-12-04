export interface NearbyPlaceItem {
  id: string;
  name: string;
  category: 'restaurant' | 'cafe' | 'dessert' | 'lounge';
  categoryLabel: string;
  cuisine: string | null;
  distanceMeters: number;
  walkMinutes: number;
  address: string | null;
  lat: number;
  lng: number;
  source: 'OpenStreetMap';
}

export interface NearbyPlacesResponse {
  query: string;
  city: string;
  resolvedLocationName: string | null;
  places: NearbyPlaceItem[];
  status: 'LIVE' | 'EMPTY' | 'UNAVAILABLE';
  message: string;
  retrievedAt: string;
}

const CACHE_TTL_MS = 15 * 60 * 1000;
const placesCache = new Map<string, { expiresAt: number; payload: NearbyPlacesResponse }>();

const ALLOWED_HOSTS = new Set(['nominatim.openstreetmap.org', 'overpass-api.de']);

function assertAllowedUrl(urlString: string): URL {
  const parsed = new URL(urlString);
  if (parsed.protocol !== 'https:' || !ALLOWED_HOSTS.has(parsed.hostname)) {
    throw new Error('Blocked non-allowlisted geocoding host.');
  }
  return parsed;
}

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function classifyAmenity(amenity: string): {
  category: NearbyPlaceItem['category'];
  categoryLabel: string;
} {
  if (amenity === 'cafe') return { category: 'cafe', categoryLabel: 'Café' };
  if (amenity === 'ice_cream') return { category: 'dessert', categoryLabel: 'Dessert & Treats' };
  if (amenity === 'bar' || amenity === 'pub') return { category: 'lounge', categoryLabel: 'Lounge' };
  return { category: 'restaurant', categoryLabel: 'Dining' };
}

export async function lookupNearbyPlacesForCinema(params: {
  cinemaName: string;
  locality?: string | null;
  city: string;
}): Promise<NearbyPlacesResponse> {
  const cinemaName = params.cinemaName.trim().slice(0, 100);
  const locality = (params.locality ?? '').trim().slice(0, 80);
  const city = params.city.trim().slice(0, 60);
  const query = [cinemaName, locality, city, 'India'].filter(Boolean).join(', ');
  const cacheKey = `${cinemaName.toLowerCase()}|${locality.toLowerCase()}|${city.toLowerCase()}`;

  const cached = placesCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.payload;
  }

  const baseHeaders = {
    'User-Agent': 'CineScopeApp/2.0 (cinema-night-planner)',
    Accept: 'application/json',
  };

  try {
    const searchCandidates = [
      [cinemaName, locality, city, 'India'].filter(Boolean).join(', '),
      locality ? `${locality}, ${city}, India` : `${city}, India`,
    ];

    let resolvedLat: number | null = null;
    let resolvedLng: number | null = null;
    let resolvedLocationName: string | null = null;

    for (const candidate of searchCandidates) {
      const nominatimUrl = assertAllowedUrl(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(candidate)}`,
      );
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4500);
      try {
        const geoRes = await fetch(nominatimUrl.toString(), {
          headers: baseHeaders,
          signal: controller.signal,
        });
        if (!geoRes.ok) continue;
        const geoData = (await geoRes.json()) as Array<{
          lat?: string;
          lon?: string;
          display_name?: string;
        }>;
        const first = geoData?.[0];
        if (first?.lat && first?.lon) {
          resolvedLat = Number(first.lat);
          resolvedLng = Number(first.lon);
          resolvedLocationName = first.display_name?.split(',').slice(0, 3).join(', ') ?? candidate;
          break;
        }
      } finally {
        clearTimeout(timeout);
      }
    }

    if (
      resolvedLat === null ||
      resolvedLng === null ||
      !Number.isFinite(resolvedLat) ||
      !Number.isFinite(resolvedLng)
    ) {
      const payload: NearbyPlacesResponse = {
        query,
        city,
        resolvedLocationName: null,
        places: [],
        status: 'UNAVAILABLE',
        message: 'Nearby dining recommendations could not be located for this venue right now.',
        retrievedAt: new Date().toISOString(),
      };
      placesCache.set(cacheKey, { expiresAt: Date.now() + 5 * 60 * 1000, payload });
      return payload;
    }

    const overpassQuery = `[out:json][timeout:6];(node["amenity"~"^(restaurant|cafe|ice_cream|fast_food)$"](around:1200,${resolvedLat},${resolvedLng}););out body 18;`;
    const overpassUrl = assertAllowedUrl('https://overpass-api.de/api/interpreter');
    const overpassController = new AbortController();
    const overpassTimeout = setTimeout(() => overpassController.abort(), 5000);

    let elements: Array<{
      id: number;
      lat: number;
      lon: number;
      tags?: Record<string, string>;
    }> = [];

    try {
      const overRes = await fetch(overpassUrl.toString(), {
        method: 'POST',
        headers: {
          ...baseHeaders,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: `data=${encodeURIComponent(overpassQuery)}`,
        signal: overpassController.signal,
      });
      if (overRes.ok) {
        const overJson = (await overRes.json()) as { elements?: typeof elements };
        elements = Array.isArray(overJson.elements) ? overJson.elements : [];
      }
    } finally {
      clearTimeout(overpassTimeout);
    }

    const seenNames = new Set<string>();
    const places: NearbyPlaceItem[] = [];

    for (const el of elements) {
      const name = el.tags?.name?.trim();
      if (!name || seenNames.has(name.toLowerCase())) continue;
      seenNames.add(name.toLowerCase());

      const amenity = el.tags?.amenity ?? 'restaurant';
      const { category, categoryLabel } = classifyAmenity(amenity);
      const distanceMeters = haversineMeters(resolvedLat, resolvedLng, el.lat, el.lon);
      const walkMinutes = Math.max(1, Math.round(distanceMeters / 80));
      const streetParts = [el.tags?.['addr:street'], el.tags?.['addr:suburb']].filter(Boolean);

      places.push({
        id: `osm_${el.id}`,
        name,
        category,
        categoryLabel,
        cuisine: el.tags?.cuisine ? el.tags.cuisine.replace(/;/g, ' · ') : null,
        distanceMeters,
        walkMinutes,
        address: streetParts.length > 0 ? streetParts.join(', ') : locality || null,
        lat: el.lat,
        lng: el.lon,
        source: 'OpenStreetMap',
      });
    }

    places.sort((a, b) => a.distanceMeters - b.distanceMeters);
    const trimmed = places.slice(0, 10);

    const payload: NearbyPlacesResponse = {
      query,
      city,
      resolvedLocationName,
      places: trimmed,
      status: trimmed.length > 0 ? 'LIVE' : 'EMPTY',
      message:
        trimmed.length > 0
          ? `Found ${trimmed.length} nearby spots around ${resolvedLocationName}.`
          : 'No verified nearby dining venues were returned by OpenStreetMap around this cinema.',
      retrievedAt: new Date().toISOString(),
    };

    placesCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, payload });
    return payload;
  } catch {
    return {
      query,
      city,
      resolvedLocationName: null,
      places: [],
      status: 'UNAVAILABLE',
      message: 'Nearby dining lookup is temporarily unavailable. You can still plan your evening times below.',
      retrievedAt: new Date().toISOString(),
    };
  }
}
