import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { getThemeMeta, isLightTheme } from '../data/themes';
import { getSculptureCloud } from '../utils/sculptureGenerators';
import type { MoodKey, SceneModelKey, ThemeMode } from '../types';

const PARTICLE_VERT = /* glsl */ `
attribute vec3 aPosTo;
attribute float aMixFrom;
attribute float aMixTo;
attribute float aSize;
attribute float aPhase;

uniform float uTime;
uniform float uMorph;
uniform float uPulse;
uniform float uAudio;
uniform float uHeartbeat;
uniform vec3 uPointer3D;
uniform float uPointerStrength;
uniform float uPixelRatio;

varying float vMix;
varying float vDepth;
varying float vSpark;

// Fast trigonometric 3D curl-like fluid turbulence (zero texture fetches, 60fps everywhere)
vec3 curlField(vec3 p, float t) {
  float a = sin(p.y * 2.1 + t * 0.9) + cos(p.z * 1.9 - t * 0.7);
  float b = sin(p.z * 2.3 + t * 0.8) + cos(p.x * 2.0 - t * 0.6);
  float c = sin(p.x * 1.8 - t * 0.75) + cos(p.y * 2.2 + t * 0.85);
  return vec3(a - c, b - a, c - b) * 0.45;
}

void main() {
  // Smooth cubic morph curve
  float m = uMorph * uMorph * (3.0 - 2.0 * uMorph);
  vec3 pos = mix(position, aPosTo, m);
  vMix = mix(aMixFrom, aMixTo, m);

  // Fluid Curl-Noise nebula burst during morph transitions
  float burst = sin(m * 3.14159265);
  vec3 swirl = curlField(pos * 1.25 + aPhase * 0.15, uTime + aPhase * 0.25);
  pos += swirl * (0.018 + burst * 0.78);

  // Gentle organic breathing + heartbeat expansion
  float breath = 1.0 + sin(uTime * 1.35 + aPhase) * 0.014 + uHeartbeat * 0.045 + uAudio * 0.055;
  pos *= breath;

  // Expanding radial heartbeat shockwave ripple
  if (uPulse > 0.02) {
    float waveR = (1.0 - uPulse) * 2.4;
    float d = length(pos);
    float ring = exp(-pow((d - waveR) * 3.6, 2.0));
    pos += normalize(pos + vec3(0.0001)) * ring * uPulse * 0.22;
  }

  // Real-time 3D pointer magnetic fluid swirl & repulsion
  if (uPointerStrength > 0.01) {
    vec3 toPt = pos - uPointer3D;
    float dist = length(toPt);
    float influence = exp(-dist * dist * 1.9) * uPointerStrength;
    pos += normalize(toPt + vec3(0.0001, 0.0, 0.0)) * influence * 0.24;
    pos.xy += vec2(-toPt.y, toPt.x) * influence * 0.12;
  }

  // Ambient twinkle & sparkle modulation
  vSpark = 0.72 + 0.28 * sin(uTime * 2.8 + aPhase * 3.1);

  vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
  vDepth = clamp((-mvPos.z - 3.6) / 4.2, 0.0, 1.0);

  float ptSize = (aSize * 2.45 + burst * 1.4 + uHeartbeat * 0.45) * uPixelRatio;
  gl_PointSize = clamp(ptSize * (4.1 / max(1.0, -mvPos.z)), 1.0, 16.0);
  gl_Position = projectionMatrix * mvPos;
}
`;

const PARTICLE_FRAG = /* glsl */ `
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform vec3 uColorC;
uniform vec3 uColorCore;
uniform float uIsLight;
uniform float uPulse;

varying float vMix;
varying float vDepth;
varying float vSpark;

void main() {
  vec2 uv = gl_PointCoord - vec2(0.5);
  float d = length(uv);
  if (d > 0.5) discard;

  // Optical Airy-disk glow: tight incandescent core + soft cinematic bloom skirt
  float core = exp(-d * d * 28.0);
  float halo = pow(max(0.0, 1.0 - d * 2.0), 2.6);

  vec3 col = vMix < 0.5
    ? mix(uColorA, uColorB, vMix * 2.0)
    : mix(uColorB, uColorC, (vMix - 0.5) * 2.0);

  // Subtle hot highlight core shift for jewelry/starlight luster
  if (uIsLight > 0.5) {
    // Rich ink-jewel contrast on light cream/alabaster themes
    vec3 jewel = mix(col * 0.72, col, halo);
    float alpha = (core * 0.92 + halo * 0.48) * vSpark * (1.0 - vDepth * 0.25);
    gl_FragColor = vec4(jewel, clamp(alpha, 0.0, 0.95));
  } else {
    vec3 luminous = mix(col, uColorCore, core * 0.72) * (1.05 + uPulse * 0.35);
    float alpha = (core * 0.95 + halo * 0.36) * vSpark * (1.0 - vDepth * 0.32);
    gl_FragColor = vec4(luminous, clamp(alpha, 0.0, 1.0));
  }
}
`;

export interface SpatialScene3DProps {
  mood?: MoodKey;
  theme?: ThemeMode;
  model?: SceneModelKey;
  merged?: number;
  pulseTick?: number;
  growthCount?: number;
  audioLevel?: number;
  height?: number;
  interactive?: boolean;
  className?: string;
}

const SpatialScene3DCanvas: React.FC<SpatialScene3DProps> = ({
  mood = 'inLove',
  theme = 'aurora',
  model = 'crystal',
  merged = 0,
  pulseTick = 0,
  growthCount = 0,
  audioLevel = 0,
  height = 290,
  interactive = true,
  className = ''
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [fallback2D, setFallback2D] = useState(false);

  const stateRef = useRef({
    mood,
    theme,
    model,
    activeModel: model,
    targetModel: model,
    morphProgress: 1,
    mergedTarget: merged,
    yaw: 0.18,
    pitch: 0.12,
    hoverX: 0,
    hoverY: 0,
    pointerStrength: 0,
    gyroX: 0,
    gyroY: 0,
    audioLevel,
    velYaw: 0.0028,
    dragging: false,
    lastX: 0,
    lastY: 0,
    pulseEnergy: 0,
    growthCount
  });

  useEffect(() => {
    stateRef.current.mood = mood;
    stateRef.current.theme = theme;
    stateRef.current.mergedTarget = merged;
    stateRef.current.growthCount = growthCount;
    stateRef.current.audioLevel = Math.max(0, Math.min(1, audioLevel));
    if (stateRef.current.model !== model) {
      stateRef.current.model = model;
      stateRef.current.pulseEnergy = Math.max(stateRef.current.pulseEnergy, 0.72);
    }
  }, [mood, theme, model, merged, growthCount, audioLevel]);

  useEffect(() => {
    if (pulseTick > 0) stateRef.current.pulseEnergy = 1.0;
  }, [pulseTick]);

  useEffect(() => {
    if (fallback2D) return;
    const container = containerRef.current;
    if (!container) return;

    const isNarrow = window.innerWidth < 640;
    const PARTICLE_COUNT = isNarrow ? 12000 : 18000;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance'
      });
    } catch {
      setFallback2D(true);
      return;
    }

    renderer.setPixelRatio(dpr);
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    const width = container.clientWidth || 380;
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = `${height}px`;
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(raf);
      raf = 0;
    };
    const onContextRestored = () => {
      resumeIfNeeded();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored, false);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 100);
    camera.position.set(0, 0, 5.85);

    const root = new THREE.Group();
    scene.add(root);

    // Build GPU Morphing Particle Cloud (18k desktop / 12k mobile)
    const initialCloud = getSculptureCloud(stateRef.current.model, PARTICLE_COUNT);
    const geo = new THREE.BufferGeometry();
    const posFrom = new Float32Array(initialCloud.positions);
    const posTo = new Float32Array(initialCloud.positions);
    const mixFrom = new Float32Array(initialCloud.colorMix);
    const mixTo = new Float32Array(initialCloud.colorMix);
    const sizes = new Float32Array(initialCloud.sizes);
    const phases = new Float32Array(initialCloud.phases);

    const posAttr = new THREE.BufferAttribute(posFrom, 3);
    const posToAttr = new THREE.BufferAttribute(posTo, 3);
    const mixFromAttr = new THREE.BufferAttribute(mixFrom, 1);
    const mixToAttr = new THREE.BufferAttribute(mixTo, 1);

    geo.setAttribute('position', posAttr);
    geo.setAttribute('aPosTo', posToAttr);
    geo.setAttribute('aMixFrom', mixFromAttr);
    geo.setAttribute('aMixTo', mixToAttr);
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    const startTm = getThemeMeta(stateRef.current.theme);
    const mat = new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERT,
      fragmentShader: PARTICLE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: startTm.isLight ? THREE.NormalBlending : THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uMorph: { value: 1 },
        uPulse: { value: 0 },
        uAudio: { value: 0 },
        uHeartbeat: { value: 0 },
        uPointer3D: { value: new THREE.Vector3() },
        uPointerStrength: { value: 0 },
        uColorA: { value: new THREE.Color(startTm.accentPrimary) },
        uColorB: { value: new THREE.Color(startTm.accentSecondary) },
        uColorC: { value: new THREE.Color(startTm.gemB) },
        uColorCore: { value: new THREE.Color('#fff9fb') },
        uIsLight: { value: startTm.isLight ? 1 : 0 },
        uPixelRatio: { value: dpr }
      }
    });

    const points = new THREE.Points(geo, mat);
    root.add(points);

    // Subtle Optical Refractive Diamond Core ONLY inside 'crystal' mode (RoomEnvironment transmission + dispersion)
    const diamondGeo = new THREE.OctahedronGeometry(0.42, 0);
    const diamondMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(startTm.gemA),
      metalness: 0.05,
      roughness: 0.04,
      transmission: 0.9,
      thickness: 1.2,
      ior: 2.35,
      dispersion: 3.6,
      envMapIntensity: 1.8,
      clearcoat: 1.0,
      transparent: true,
      opacity: stateRef.current.model === 'crystal' ? 0.85 : 0
    } as THREE.MeshPhysicalMaterialParameters);
    const diamond = new THREE.Mesh(diamondGeo, diamondMat);
    diamond.position.y = 0.02;
    root.add(diamond);

    const onOrientation = (ev: DeviceOrientationEvent) => {
      stateRef.current.gyroX = Math.max(-0.28, Math.min(0.28, ((ev.gamma ?? 0) / 45) * 0.28));
      stateRef.current.gyroY = Math.max(-0.28, Math.min(0.28, (((ev.beta ?? 45) - 45) / 45) * 0.28));
    };
    if (typeof window !== 'undefined' && 'DeviceOrientationEvent' in window) {
      window.addEventListener('deviceorientation', onOrientation, { passive: true });
    }

    const ro = new ResizeObserver(() => {
      const w = container.clientWidth || 360;
      camera.aspect = w / height;
      camera.updateProjectionMatrix();
      renderer.setSize(w, height, false);
    });
    ro.observe(container);

    const targetColorA = new THREE.Color();
    const targetColorB = new THREE.Color();
    const targetColorC = new THREE.Color();
    const targetCore = new THREE.Color();

    const clock = new THREE.Clock();
    let raf = 0;
    let lastTime = 0;
    let disposed = false;
    let inView = true;
    const shouldRun = () => !disposed && inView && !document.hidden;

    const triggerMorph = (nextModel: SceneModelKey) => {
      const s = stateRef.current;
      // Freeze current blended state into 'From'
      const curM = s.morphProgress * s.morphProgress * (3 - 2 * s.morphProgress);
      for (let i = 0; i < posFrom.length; i++) {
        posFrom[i] = posFrom[i] + (posTo[i] - posFrom[i]) * curM;
      }
      for (let i = 0; i < mixFrom.length; i++) {
        mixFrom[i] = mixFrom[i] + (mixTo[i] - mixFrom[i]) * curM;
      }
      const nextCloud = getSculptureCloud(nextModel, PARTICLE_COUNT);
      posTo.set(nextCloud.positions);
      mixTo.set(nextCloud.colorMix);
      posAttr.needsUpdate = true;
      posToAttr.needsUpdate = true;
      mixFromAttr.needsUpdate = true;
      mixToAttr.needsUpdate = true;
      s.activeModel = nextModel;
      s.targetModel = nextModel;
      s.morphProgress = 0;
    };

    const animate = (now: number) => {
      if (!shouldRun()) {
        raf = 0;
        return;
      }
      const dt = Math.min(0.05, (now - lastTime) * 0.001 || 0.016);
      lastTime = now;
      const t = clock.getElapsedTime();
      const s = stateRef.current;
      const tm = getThemeMeta(s.theme);
      const isLight = isLightTheme(s.theme);

      if (s.targetModel !== s.model) {
        triggerMorph(s.model);
      }

      if (s.morphProgress < 1) {
        s.morphProgress = Math.min(1, s.morphProgress + dt * 0.85);
      }

      // 100% Theme-first DNA colors
      targetColorA.set(tm.accentPrimary);
      targetColorB.set(tm.accentSecondary);
      targetColorC.set(tm.gemB);
      targetCore.set(isLight ? tm.accentPrimary : '#fff8fb');

      mat.uniforms.uColorA.value.lerp(targetColorA, 0.12);
      mat.uniforms.uColorB.value.lerp(targetColorB, 0.12);
      mat.uniforms.uColorC.value.lerp(targetColorC, 0.12);
      mat.uniforms.uColorCore.value.lerp(targetCore, 0.12);
      mat.uniforms.uIsLight.value = isLight ? 1 : 0;
      mat.blending = isLight ? THREE.NormalBlending : THREE.AdditiveBlending;

      // Heartbeat pulse waveform
      const lub = Math.pow(Math.max(0, Math.sin(t * 2.55)), 8);
      const dub = Math.pow(Math.max(0, Math.sin(t * 2.55 - 0.52)), 10) * 0.52;
      const heartbeat = lub + dub;

      mat.uniforms.uTime.value = t;
      mat.uniforms.uMorph.value = s.morphProgress;
      mat.uniforms.uHeartbeat.value = heartbeat;
      mat.uniforms.uAudio.value = s.audioLevel;
      mat.uniforms.uPulse.value = s.pulseEnergy;
      mat.uniforms.uPointer3D.value.set(s.hoverX * 1.9, -s.hoverY * 1.35, 0.3);
      mat.uniforms.uPointerStrength.value +=
        (s.pointerStrength - mat.uniforms.uPointerStrength.value) * 0.12;

      if (s.pulseEnergy > 0.01) s.pulseEnergy *= 0.945;
      else s.pulseEnergy = 0;

      // Smooth orbital drag inertia
      if (!s.dragging) {
        s.yaw += s.velYaw;
        s.velYaw += (0.0026 - s.velYaw) * 0.028;
      }
      root.rotation.y += (s.yaw + s.hoverX * 0.25 + s.gyroX - root.rotation.y) * 0.07;
      root.rotation.x += (s.pitch + s.hoverY * 0.16 + s.gyroY - root.rotation.x) * 0.07;

      // Subtle optical diamond core visible strictly inside 'crystal' mode
      const wantDiamond = s.targetModel === 'crystal' && s.morphProgress > 0.4 ? 0.85 : 0;
      diamondMat.opacity += (wantDiamond - diamondMat.opacity) * 0.08;
      diamond.visible = diamondMat.opacity > 0.02;
      if (diamond.visible) {
        diamondMat.color.lerp(targetColorA, 0.1);
        diamond.rotation.y = -t * 0.42;
        diamond.rotation.x = Math.sin(t * 0.35) * 0.2;
        diamond.scale.setScalar((0.75 + 0.25 * diamondMat.opacity) * (1 + heartbeat * 0.08));
      }

      renderer.render(scene, camera);
      raf = requestAnimationFrame(animate);
    };

    const resumeIfNeeded = () => {
      if (shouldRun() && !raf) {
        lastTime = performance.now();
        raf = requestAnimationFrame(animate);
      }
    };

    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              inView = entries.some((e) => e.isIntersecting);
              resumeIfNeeded();
            },
            { threshold: 0.05 }
          )
        : null;
    io?.observe(container);
    const onVisibility = () => resumeIfNeeded();
    document.addEventListener('visibilitychange', onVisibility);
    lastTime = performance.now();
    raf = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVisibility);
      if (typeof window !== 'undefined' && 'DeviceOrientationEvent' in window) {
        window.removeEventListener('deviceorientation', onOrientation);
      }
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost, false);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored, false);
      io?.disconnect();
      ro.disconnect();
      geo.dispose();
      mat.dispose();
      diamondGeo.dispose();
      diamondMat.dispose();
      envRT.dispose();
      renderer.dispose();
    };
  }, [fallback2D, height]);

  const canvas2DRef = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    if (!fallback2D) return;
    const canvas = canvas2DRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    const draw = (t: number) => {
      const w = canvas.parentElement?.clientWidth || 340;
      canvas.width = w;
      canvas.height = height;
      ctx.clearRect(0, 0, w, height);
      const tm = getThemeMeta(stateRef.current.theme);
      const cx = w / 2;
      const cy = height / 2;
      const r = Math.min(w, height) * 0.28;
      const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, r * 1.45);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.4, tm.accentPrimary);
      g.addColorStop(0.75, tm.accentSecondary);
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy + Math.sin(t * 0.0014) * 5, r * 1.45, 0, Math.PI * 2);
      ctx.fill();
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [fallback2D, height]);

  return (
    <div
      ref={containerRef}
      onPointerDown={(e) => {
        if (!interactive) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        stateRef.current.dragging = true;
        stateRef.current.lastX = e.clientX;
        stateRef.current.lastY = e.clientY;
        stateRef.current.pointerStrength = 1.0;
      }}
      onClick={() => {
        if (!interactive) return;
        stateRef.current.pulseEnergy = Math.max(stateRef.current.pulseEnergy, 0.95);
        stateRef.current.velYaw = Math.max(stateRef.current.velYaw, 0.018);
      }}
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        stateRef.current.hoverX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
        stateRef.current.hoverY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
        stateRef.current.pointerStrength = 0.75;
        if (!interactive || !stateRef.current.dragging) return;
        const dx = e.clientX - stateRef.current.lastX;
        const dy = e.clientY - stateRef.current.lastY;
        stateRef.current.yaw += dx * 0.011;
        stateRef.current.pitch = Math.max(-0.62, Math.min(0.62, stateRef.current.pitch + dy * 0.008));
        stateRef.current.velYaw = dx * 0.0014;
        stateRef.current.lastX = e.clientX;
        stateRef.current.lastY = e.clientY;
      }}
      onPointerUp={() => {
        stateRef.current.dragging = false;
      }}
      onPointerCancel={() => {
        stateRef.current.dragging = false;
        stateRef.current.pointerStrength = 0;
      }}
      onPointerLeave={() => {
        stateRef.current.hoverX = 0;
        stateRef.current.hoverY = 0;
        stateRef.current.pointerStrength = 0;
      }}
      style={{ height, touchAction: interactive ? 'none' : 'auto' }}
      className={`relative w-full select-none ${interactive ? 'cursor-grab active:cursor-grabbing' : ''} ${className}`}
    >
      {fallback2D && <canvas ref={canvas2DRef} className="block h-full w-full" />}
    </div>
  );
};

export default SpatialScene3DCanvas;
