import React, { useEffect, useRef, useState } from 'react';
import createGlobe from 'cobe';
import { Globe, MapPin } from 'lucide-react';
import { useLove } from '../context/LoveContext';
import { getThemeMeta, isLightTheme } from '../data/themes';
import { formatDistance, haversineKm } from '../services/location';

function hexToRgb01(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const n = parseInt(full, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function formatClock(tz?: string): string {
  const now = new Date();
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: tz || undefined,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).format(now);
  } catch {
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  }
}

export const LiveBridgeCard: React.FC = () => {
  const { lang, t, theme, user, partner, space, weather } = useLove();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [tick, setTick] = useState(0);
  const [globeFallback, setGlobeFallback] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setTick((n) => n + 1), 30000);
    return () => window.clearInterval(id);
  }, []);

  const myPres = user && space ? space.presence[user.uid] : undefined;
  const partnerPres = partner && space ? space.presence[partner.uid] : undefined;

  const myCity = myPres?.locationLabel || user?.city || space?.config.weatherLocation.city || 'Istanbul';
  const partnerCity = partnerPres?.locationLabel || partner?.city || space?.config.weatherLocation.city || 'Milan';
  const myTz = myPres?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
  const partnerTz = partnerPres?.timezone;
  const myTemp = typeof myPres?.temperatureC === 'number' ? myPres.temperatureC : weather?.temperatureC;
  const partnerTemp = partnerPres?.temperatureC;

  const myLat = typeof myPres?.lat === 'number' ? myPres.lat : space?.config.weatherLocation.lat ?? 41.0082;
  const myLng = typeof myPres?.lng === 'number' ? myPres.lng : space?.config.weatherLocation.lng ?? 28.9784;
  const pLat =
    partnerPres?.shareLocation && typeof partnerPres.lat === 'number'
      ? partnerPres.lat
      : 45.4642;
  const pLng =
    partnerPres?.shareLocation && typeof partnerPres.lng === 'number'
      ? partnerPres.lng
      : 9.19;

  const distanceText =
    typeof myPres?.lat === 'number' &&
    typeof myPres?.lng === 'number' &&
    partnerPres?.shareLocation &&
    typeof partnerPres.lat === 'number' &&
    typeof partnerPres.lng === 'number'
      ? formatDistance(
          haversineKm(
            { lat: myPres.lat, lng: myPres.lng },
            { lat: partnerPres.lat, lng: partnerPres.lng }
          ),
          lang
        )
      : null;

  useEffect(() => {
    if (globeFallback) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const tm = getThemeMeta(theme);
    const light = isLightTheme(theme);
    const markerRgb = hexToRgb01(tm.accentPrimary);
    const secRgb = hexToRgb01(tm.accentSecondary);
    const glowRgb = hexToRgb01(light ? tm.gemA : tm.accentSecondary);
    const baseRgb: [number, number, number] = light
      ? [0.94, 0.91, 0.88]
      : [0.16, 0.14, 0.24];

    // Start rotated smoothly near Europe / Middle East midpoint
    const midLng = (myLng + pLng) / 2;
    const midLat = (myLat + pLat) / 2;
    let phi = (-midLng * Math.PI) / 180 + Math.PI * 0.5;
    const theta = Math.max(0.15, Math.min(0.85, (midLat * Math.PI) / 180 * 0.65));
    let globe: ReturnType<typeof createGlobe> | null = null;
    let rafId = 0;

    // Capture original container so we can unwrap cobe v2's injected wrapper div cleanly
    const hostEl = canvas.parentElement;
    try {
      const size = 96;
      globe = createGlobe(canvas, {
        devicePixelRatio: Math.min(window.devicePixelRatio || 1, 2),
        width: size * 2,
        height: size * 2,
        phi,
        theta,
        dark: light ? 0.08 : 0.92,
        diffuse: light ? 1.55 : 1.3,
        mapSamples: 12000,
        mapBrightness: light ? 3.6 : 6.8,
        baseColor: baseRgb,
        markerColor: markerRgb,
        glowColor: glowRgb,
        opacity: light ? 0.96 : 0.98,
        markerElevation: 0.035,
        arcColor: markerRgb,
        arcWidth: 0.65,
        arcHeight: 0.28,
        markers: [
          { location: [myLat, myLng], size: 0.09, color: markerRgb },
          { location: [pLat, pLng], size: 0.09, color: secRgb }
        ],
        arcs: [
          { from: [myLat, myLng], to: [pLat, pLng], color: markerRgb }
        ]
      });

      const tickFrame = () => {
        phi += 0.0045;
        globe?.update({ phi });
        rafId = window.requestAnimationFrame(tickFrame);
      };
      rafId = window.requestAnimationFrame(tickFrame);
    } catch {
      setGlobeFallback(true);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      try {
        globe?.destroy();
      } catch {
        // ignore
      }
      // Unwrap cobe v2's injected relative div so repeated theme switches never nest wrappers
      const wrapper = canvas.parentElement;
      if (hostEl && wrapper && wrapper !== hostEl && wrapper.parentElement === hostEl) {
        hostEl.insertBefore(canvas, wrapper);
        wrapper.remove();
      }
    };
  }, [theme, myLat, myLng, pLat, pLng, globeFallback]);

  if (!user || !space) return null;
  void tick;

  return (
    <div
      data-testid="live-bridge-card"
      className="glass-panel cv-auto mb-5 grid grid-cols-3 items-center gap-2 rounded-[26px] p-3.5 sm:px-5 sm:py-4"
    >
      {/* Me */}
      <div className="min-w-0 text-start">
        <p className="truncate text-[10px] font-semibold uppercase tracking-wider text-rosefx">
          {user.displayName}
        </p>
        <p dir="ltr" className="font-display text-xl font-semibold tabular-nums text-ink sm:text-2xl">
          {formatClock(myTz)}
        </p>
        <p className="truncate text-[11px] text-muted">
          {myCity}
          {typeof myTemp === 'number' ? ` · ${myTemp}°` : ''}
        </p>
      </div>

      {/* Real 3D WebGL Earth Globe (cobe — 12k samples, live partner GPS markers) */}
      <div className="flex flex-col items-center justify-center">
        {globeFallback ? (
          <div className="flex h-[96px] w-[96px] items-center justify-center rounded-full border border-rosefx/30 bg-rosefx/10">
            <Globe className="h-9 w-9 text-rosefx" />
          </div>
        ) : (
          <div className="relative mx-auto h-[96px] w-[96px] shrink-0">
            <canvas
              ref={canvasRef}
              width={192}
              height={192}
              className="block h-[96px] w-[96px] select-none"
              aria-label="Live 3D Earth Globe"
            />
          </div>
        )}
        <span className="-mt-0.5 inline-flex items-center gap-1 rounded-full bg-rosefx/15 px-2.5 py-0.5 text-[10px] font-semibold text-rosefx">
          {distanceText ? <MapPin className="h-2.5 w-2.5" /> : <Globe className="h-2.5 w-2.5" />}
          <span>{distanceText || t.halo.bridgeLive}</span>
        </span>
      </div>

      {/* Partner */}
      <div className="min-w-0 text-end">
        <p className="truncate text-[10px] font-semibold uppercase tracking-wider text-violetfx">
          {partner?.displayName || 'Partner'}
        </p>
        <p dir="ltr" className="font-display text-xl font-semibold tabular-nums text-ink sm:text-2xl">
          {formatClock(partnerTz)}
        </p>
        <p className="truncate text-[11px] text-muted">
          {partnerCity}
          {typeof partnerTemp === 'number' ? ` · ${partnerTemp}°` : ''}
        </p>
      </div>
    </div>
  );
};
