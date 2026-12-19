import type { Lang } from '../types';

export interface ResolvedLocation {
  lat: number;
  lng: number;
  label: string;
  city: string;
}

export interface PlaceSearchResult {
  name: string;
  displayName: string;
  lat: number;
  lng: number;
}

/** Reverse-geocodes GPS coordinates via free OpenStreetMap Nominatim. */
export async function reverseGeocode(
  lat: number,
  lng: number,
  lang: Lang
): Promise<{ label: string; city: string }> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
        lat
      )}&lon=${encodeURIComponent(lng)}&accept-language=${encodeURIComponent(lang)}`
    );
    if (!res.ok) throw new Error('Reverse geocode failed');
    const data = (await res.json()) as {
      address?: {
        neighbourhood?: string;
        suburb?: string;
        city_district?: string;
        town?: string;
        city?: string;
        state?: string;
        country?: string;
      };
      name?: string;
    };
    const addr = data.address || {};
    const city = addr.city || addr.town || addr.state || addr.country || `${lat.toFixed(2)}, ${lng.toFixed(2)}`;
    const spot = addr.neighbourhood || addr.suburb || addr.city_district || data.name || '';
    const label = spot && spot !== city ? `${spot}, ${city}` : city;
    return { label, city };
  } catch {
    const fallback = `${lat.toFixed(2)}, ${lng.toFixed(2)}`;
    return { label: fallback, city: fallback };
  }
}

/** Requests the user's real browser GPS location and resolves a clean place label. */
export function requestBrowserLocation(lang: Lang): Promise<ResolvedLocation> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('GPS unavailable'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lng = Number(pos.coords.longitude.toFixed(5));
        const geo = await reverseGeocode(lat, lng, lang);
        resolve({ lat, lng, label: geo.label, city: geo.city });
      },
      (err) => {
        reject(new Error(err.message || 'Location permission denied'));
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
    );
  });
}

/** Searches places worldwide using free OpenStreetMap Nominatim. */
export async function searchPlaces(query: string, lang: Lang): Promise<PlaceSearchResult[]> {
  const clean = query.trim();
  if (clean.length < 2) return [];
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=${encodeURIComponent(
        clean
      )}&accept-language=${encodeURIComponent(lang)}`
    );
    if (!res.ok) return [];
    const list = (await res.json()) as Array<{
      name?: string;
      display_name?: string;
      lat: string;
      lon: string;
    }>;
    return list.map((item) => ({
      name: item.name || item.display_name?.split(',')[0] || clean,
      displayName: item.display_name || item.name || clean,
      lat: Number(item.lat),
      lng: Number(item.lon)
    }));
  } catch {
    return [];
  }
}

/** Haversine distance in kilometers between two coordinates. */
export function haversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function formatDistance(km: number, lang: Lang): string {
  if (km < 0.15) {
    return lang === 'fa' ? 'همین‌جا · کمتر از ۱۵۰ متر' : lang === 'it' ? 'Qui · < 150 m' : lang === 'tr' ? 'Yan yana · < 150 m' : 'Together · < 150 m';
  }
  if (km < 1) {
    const m = Math.round(km * 1000);
    return lang === 'fa' ? `${m} متر` : `${m} m`;
  }
  const formatted = km < 10 ? km.toFixed(1) : Math.round(km).toLocaleString('en-US');
  return lang === 'fa' ? `${formatted} کیلومتر` : `${formatted} km`;
}
