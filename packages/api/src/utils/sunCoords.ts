import { DEFAULT_CALENDAR_TIMEZONE } from '@gina-haya/shared';
import { resolveGardenWeatherCoords, REGION_COORDS } from '../services/weather';

/**
 * Sunrise / sunset coordinates for a garden: its own, else its region's
 * centroid, else Jerusalem — but only when the garden keeps Israel time
 * (every fallback is in Israel; elsewhere the hours would be wrong).
 */
export function gardenSunCoords(
  garden: { latitude?: number | null; longitude?: number | null; location_region?: string | null },
  timezone: string,
): { lat: number; lon: number } | null {
  const exact = resolveGardenWeatherCoords(garden);
  if (exact) return { lat: exact.lat, lon: exact.lon };
  return timezone === DEFAULT_CALENDAR_TIMEZONE ? REGION_COORDS['default'] : null;
}
