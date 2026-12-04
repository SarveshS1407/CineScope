import { CITIES } from '../data/catalog';
import type { CityName } from './types';

export const DEFAULT_CITY: CityName = 'Chennai';

export function isSupportedCity(value: unknown): value is CityName {
  return typeof value === 'string' && CITIES.some((city) => city === value);
}

export function resolveCity(value: unknown): CityName {
  return isSupportedCity(value) ? value : DEFAULT_CITY;
}
