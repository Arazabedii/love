import React, { useEffect, useRef, useState } from 'react';
import { getThemeMeta, isLightTheme } from '../data/themes';
import type { ThemeMode } from '../types';

function hexToRgb01(hex: string): [number, number, number] {
  const c = hex.replace('#', '');
  const full = c.length === 3 ? c.split('').map((x) => x + x).join('') : c;
  const n = parseInt(full, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export interface DualSkyBackdropProps {
  theme: ThemeMode;
  myTimezone?: string;
  partnerTimezone?: string;
  myRainy?: boolean;
  partnerRainy?: boolean;
}

function getHourInTimezone(tz?: string, fallbackOffsetHours = 0): number {
  const now = new Date();
  if (tz) {
    try {
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: tz,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      }).formatToParts(now);
      const h = Number(parts.find((p) => p.type === 'hour')?.value ?? '12');
      const m = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
      if (Number.isFinite(h) && Number.isFinite(m)) return (h % 24) + m / 60;
    } catch {
      // fall through
    }
  }
  return (now.getHours() + now.getMinutes() / 60 + fallbackOffsetHours + 24) % 24;
}

const VERT_SRC = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FRAG_SRC = `
precision mediump float;
varying vec2 vUv;
uniform float uTime;
uniform float uMyHour;
uniform float uPartnerHour;
uniform float uMyRain;
uniform float uPartnerRain;
uniform float uLight;
uniform vec3 uThemeA;
uniform vec3 uThemeB;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = p * 2.05 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

vec3 skyPalette(float hour, float y, float lightMode) {
  // Smooth blend between night, dawn, day, and dusk atmospheres
  float t = hour / 24.0;
  float dusk = exp(-pow((hour - 18.5) / 2.6, 2.0));
  float dawn = exp(-pow((hour - 6.5) / 2.4, 2.0));
  float day = clamp(sin((t - 0.25) * 6.28318) * 1.15, 0.0, 1.0);

  vec3 nightTop = vec3(0.03, 0.04, 0.09);
  vec3 nightBot = vec3(0.11, 0.07, 0.20);
  vec3 dayTop = lightMode > 0.5 ? vec3(0.84, 0.90, 0.98) : vec3(0.09, 0.14, 0.28);
  vec3 dayBot = lightMode > 0.5 ? vec3(0.98, 0.93, 0.90) : vec3(0.18, 0.15, 0.29);
  vec3 warmGlow = lightMode > 0.5 ? vec3(0.98, 0.78, 0.72) : vec3(0.58, 0.22, 0.36);

  vec3 top = mix(nightTop, dayTop, day);
  vec3 bot = mix(nightBot, dayBot, day);
  bot = mix(bot, warmGlow, clamp(dawn * 0.72 + dusk * 0.85, 0.0, 0.88));
  if (lightMode > 0.5) {
    top = mix(vec3(0.93, 0.91, 0.96), top, 0.7);
    bot = mix(vec3(0.98, 0.92, 0.89), bot, 0.75);
  }
  return mix(bot, top, smoothstep(0.0, 1.0, y));
}

float rainStreaks(vec2 uv, float t) {
  vec2 st = uv * vec2(52.0, 9.0);
  st.x += st.y * 0.25;
  vec2 id = floor(st);
  vec2 f = fract(st);
  float n = hash(id);
  float y = fract(f.y + t * (1.1 + n * 0.7) + n);
  float line = smoothstep(0.022, 0.0, abs(f.x - 0.5)) * smoothstep(0.42, 0.0, y) * smoothstep(0.0, 0.06, y);
  return line * step(0.74, n);
}

void main() {
  float blend = smoothstep(0.10, 0.90, vUv.x + sin(vUv.y * 3.0 + uTime * 0.16) * 0.05);
  vec3 leftSky = skyPalette(uMyHour, vUv.y, uLight);
  vec3 rightSky = skyPalette(uPartnerHour, vUv.y, uLight);
  vec3 col = mix(leftSky, rightSky, blend);

  // Liquid Silk FBM Aurora Ribbons synced directly to active theme DNA
  vec2 silkUv = vUv * vec2(2.6, 2.2);
  float q = fbm(silkUv + vec2(uTime * 0.045, -uTime * 0.028));
  float r = fbm(silkUv + q * 1.4 + vec2(-uTime * 0.032, uTime * 0.04));
  float silk = smoothstep(0.32, 0.85, r);
  vec3 silkCol = mix(uThemeA, uThemeB, clamp(q * 1.25, 0.0, 1.0));
  col = mix(col, silkCol, silk * (uLight > 0.5 ? 0.32 : 0.42));

  // Delicate circular twinkling stars (never blocky grid squares)
  float leftNight = 1.0 - clamp(sin(((uMyHour / 24.0) - 0.25) * 6.28318) * 1.6, 0.0, 1.0);
  float rightNight = 1.0 - clamp(sin(((uPartnerHour / 24.0) - 0.25) * 6.28318) * 1.6, 0.0, 1.0);
  float nightAmt = mix(leftNight, rightNight, blend) * (1.0 - uLight);
  if (nightAmt > 0.12) {
    vec2 starUv = vUv * vec2(36.0, 20.0);
    vec2 starId = floor(starUv);
    vec2 starF = fract(starUv) - 0.5;
    float s = hash(starId);
    if (s > 0.90) {
      vec2 jitter = vec2(hash(starId + 3.1) - 0.5, hash(starId + 7.4) - 0.5) * 0.55;
      float d = length(starF - jitter);
      float dotGlow = smoothstep(0.11, 0.0, d);
      float twinkle = 0.45 + 0.55 * sin(uTime * (1.2 + s * 2.2) + s * 60.0);
      col += vec3(0.98, 0.93, 1.0) * dotGlow * twinkle * nightAmt * 0.55;
    }
  }

  // Ultra-subtle atmospheric rain shimmer per partner sky
  float rainAmt = mix(uMyRain, uPartnerRain, blend);
  if (rainAmt > 0.1) {
    col += vec3(0.78, 0.87, 1.0) * rainStreaks(vUv, uTime) * rainAmt * (uLight > 0.5 ? 0.10 : 0.15);
  }

  float alpha = uLight > 0.5 ? 0.42 : 0.58;
  gl_FragColor = vec4(col, alpha);
}
`;

export const DualSkyBackdrop: React.FC<DualSkyBackdropProps> = ({
  theme,
  myTimezone,
  partnerTimezone,
  myRainy = false,
  partnerRainy = false
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [fallback, setFallback] = useState(false);
  const stateRef = useRef({ theme, myTimezone, partnerTimezone, myRainy, partnerRainy });

  useEffect(() => {
    stateRef.current = { theme, myTimezone, partnerTimezone, myRainy, partnerRainy };
  }, [theme, myTimezone, partnerTimezone, myRainy, partnerRainy]);

  useEffect(() => {
    if (fallback) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false });
    if (!gl) {
      setFallback(true);
      return;
    }

    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };

    const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) {
      setFallback(true);
      return;
    }
    const prog = gl.createProgram();
    if (!prog) {
      setFallback(true);
      return;
    }
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      setFallback(true);
      return;
    }
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const uTime = gl.getUniformLocation(prog, 'uTime');
    const uMyHour = gl.getUniformLocation(prog, 'uMyHour');
    const uPartnerHour = gl.getUniformLocation(prog, 'uPartnerHour');
    const uMyRain = gl.getUniformLocation(prog, 'uMyRain');
    const uPartnerRain = gl.getUniformLocation(prog, 'uPartnerRain');
    const uLight = gl.getUniformLocation(prog, 'uLight');
    const uThemeA = gl.getUniformLocation(prog, 'uThemeA');
    const uThemeB = gl.getUniformLocation(prog, 'uThemeB');

    const resize = () => {
      // Balance silky circular stars with fast GPU fill-rate on mobile & desktop
      const scale = Math.min(window.devicePixelRatio || 1, window.innerWidth < 768 ? 0.85 : 1.0);
      canvas.width = Math.max(360, Math.floor(window.innerWidth * scale));
      canvas.height = Math.max(240, Math.floor(window.innerHeight * scale));
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    resize();
    window.addEventListener('resize', resize, { passive: true });

    let raf = 0;
    let last = 0;
    const start = performance.now();
    let disposed = false;

    const frame = (now: number) => {
      if (disposed || document.hidden) {
        raf = 0;
        return;
      }
      if (now - last < 50) {
        raf = requestAnimationFrame(frame);
        return;
      }
      last = now;
      const s = stateRef.current;
      gl.uniform1f(uTime, (now - start) * 0.001);
      gl.uniform1f(uMyHour, getHourInTimezone(s.myTimezone, 0));
      gl.uniform1f(uPartnerHour, getHourInTimezone(s.partnerTimezone, 2));
      gl.uniform1f(uMyRain, s.myRainy ? 1 : 0);
      gl.uniform1f(uPartnerRain, s.partnerRainy ? 1 : 0);
      gl.uniform1f(uLight, isLightTheme(s.theme) ? 1 : 0);
      const tm = getThemeMeta(s.theme);
      const cA = hexToRgb01(tm.accentPrimary);
      const cB = hexToRgb01(tm.accentSecondary);
      gl.uniform3f(uThemeA, cA[0], cA[1], cA[2]);
      gl.uniform3f(uThemeB, cB[0], cB[1], cB[2]);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      raf = requestAnimationFrame(frame);
    };

    const onVis = () => {
      if (!document.hidden && !raf && !disposed) raf = requestAnimationFrame(frame);
    };
    const onContextLost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(raf);
      raf = 0;
    };
    const onContextRestored = () => {
      if (!raf && !disposed) raf = requestAnimationFrame(frame);
    };
    canvas.addEventListener('webglcontextlost', onContextLost, false);
    canvas.addEventListener('webglcontextrestored', onContextRestored, false);
    document.addEventListener('visibilitychange', onVis);
    raf = requestAnimationFrame(frame);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      canvas.removeEventListener('webglcontextlost', onContextLost, false);
      canvas.removeEventListener('webglcontextrestored', onContextRestored, false);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVis);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, [fallback]);

  if (fallback) {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 opacity-35"
        style={{
          background:
            'linear-gradient(120deg, rgb(var(--c-rose) / 0.16), rgb(var(--c-violet) / 0.14), rgb(var(--c-peach) / 0.12))'
        }}
      />
    );
  }

  return (
    <canvas
      ref={canvasRef}
      data-testid="dual-sky-canvas"
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  );
};

export default DualSkyBackdrop;
