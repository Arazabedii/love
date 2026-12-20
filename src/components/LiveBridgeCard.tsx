import React, { useEffect, useRef, useState } from 'react';
import { Globe, MapPin } from 'lucide-react';
import { useLove } from '../context/LoveContext';
import { isLightTheme } from '../data/themes';
import { formatDistance, haversineKm } from '../services/location';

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
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 92;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let raf = 0;
    let last = 0;
    let disposed = false;
    let inView = true;

    const draw = (now: number) => {
      if (disposed || !inView || document.hidden) {
        raf = 0;
        return;
      }
      if (now - last < 45) {
        raf = requestAnimationFrame(draw);
        return;
      }
      last = now;
      const tSec = now * 0.001;
      const light = isLightTheme(theme);

      ctx.clearRect(0, 0, size, size);
      const cx = size / 2;
      const cy = size / 2;
      const r = 34;

      // Ambient glow
      const bg = ctx.createRadialGradient(cx, cy, 4, cx, cy, r + 10);
      bg.addColorStop(0, light ? 'rgba(217,72,115,0.14)' : 'rgba(232,106,141,0.22)');
      bg.addColorStop(1, 'transparent');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 10, 0, Math.PI * 2);
      ctx.fill();

      // Wireframe sphere
      ctx.strokeStyle = light ? 'rgba(20,21,34,0.22)' : 'rgba(255,240,234,0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      // Rotating meridians
      for (let i = 0; i < 3; i++) {
        const ang = (tSec * 0.28 + (i * Math.PI) / 3) % Math.PI;
        const rx = Math.abs(Math.cos(ang)) * r;
        ctx.beginPath();
        ctx.ellipse(cx, cy, Math.max(2, rx), r, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Equator + latitude
      ctx.beginPath();
      ctx.ellipse(cx, cy, r, r * 0.34, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Pulsing geodesic bridge arc between the two city pins
      const p1 = { x: cx - 18, y: cy - 10 };
      const p2 = { x: cx + 19, y: cy - 4 };
      const cpx = cx;
      const cpy = cy - 34;
      ctx.strokeStyle = light ? '#d94873' : '#f4a2b8';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.quadraticCurveTo(cpx, cpy, p2.x, p2.y);
      ctx.stroke();

      // Traveling star dot along arc
      const u = (tSec * 0.48) % 1;
      const inv = 1 - u;
      const sx = inv * inv * p1.x + 2 * inv * u * cpx + u * u * p2.x;
      const sy = inv * inv * p1.y + 2 * inv * u * cpy + u * u * p2.y;
      ctx.fillStyle = light ? '#7451d8' : '#fde68a';
      ctx.beginPath();
      ctx.arc(sx, sy, 2.7, 0, Math.PI * 2);
      ctx.fill();

      // City pins
      [p1, p2].forEach((p, idx) => {
        ctx.fillStyle = idx === 0 ? '#e86a8d' : '#8a6be8';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2);
        ctx.fill();
      });

      raf = requestAnimationFrame(draw);
    };

    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver((entries) => {
            inView = entries.some((e) => e.isIntersecting);
            if (inView && !raf && !disposed) raf = requestAnimationFrame(draw);
          })
        : null;
    io?.observe(canvas);
    const onVis = () => {
      if (!document.hidden && !raf && !disposed) raf = requestAnimationFrame(draw);
    };
    document.addEventListener('visibilitychange', onVis);
    raf = requestAnimationFrame(draw);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      io?.disconnect();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [theme]);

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

      {/* Mini 3D Wireframe Globe Bridge */}
      <div className="flex flex-col items-center justify-center">
        <canvas ref={canvasRef} className="h-[92px] w-[92px]" aria-hidden="true" />
        <span className="-mt-1 inline-flex items-center gap-1 rounded-full bg-rosefx/15 px-2 py-0.5 text-[10px] font-semibold text-rosefx">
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
