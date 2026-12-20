import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { getThemeMeta, isLightTheme } from '../data/themes';
import type { MoodKey, SceneModelKey, ThemeMode } from '../types';

const MOOD_PALETTES: Record<
  MoodKey,
  { primary: string; secondary: string; gemA: string; gemB: string; lightAccent: string }
> = {
  inLove: { primary: '#e86a8d', secondary: '#8a6be8', gemA: '#f4a2b8', gemB: '#e6b980', lightAccent: '#be185d' },
  missingYou: { primary: '#5b8def', secondary: '#9b72f2', gemA: '#93c5fd', gemB: '#f4a2b8', lightAccent: '#3730a3' },
  cozy: { primary: '#e6a15c', secondary: '#d96f98', gemA: '#fde68a', gemB: '#fda4af', lightAccent: '#b45309' },
  playful: { primary: '#2cc89e', secondary: '#8a6be8', gemA: '#6ee7b7', gemB: '#c4b5fd', lightAccent: '#0f766e' },
  hug: { primary: '#f07178', secondary: '#e6b980', gemA: '#fecdd3', gemB: '#fcd34d', lightAccent: '#be123c' },
  calm: { primary: '#6366f1', secondary: '#38bdf8', gemA: '#c4b5fd', gemB: '#7dd3fc', lightAccent: '#4338ca' }
};

function createSoftBokehTexture(): THREE.CanvasTexture {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.28, 'rgba(255,255,255,0.75)');
  g.addColorStop(0.6, 'rgba(255,255,255,0.18)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

class InfinityCurve3D extends THREE.Curve<THREE.Vector3> {
  constructor() {
    super();
  }
  getPoint(t: number, target = new THREE.Vector3()) {
    const a = t * Math.PI * 2;
    const x = Math.sin(a) * 1.45;
    const y = Math.sin(a * 2) * 0.56;
    const z = Math.cos(a) * 0.42;
    return target.set(x, y, z);
  }
}

interface SculptureRig {
  group: THREE.Group;
  update: (
    t: number,
    heartbeat: number,
    pulseEnergy: number,
    merged: number,
    c1: THREE.Color,
    c2: THREE.Color,
    gA: THREE.Color,
    gB: THREE.Color,
    isLight: boolean
  ) => void;
  dispose: () => void;
}

function buildSculptureRig(
  model: SceneModelKey,
  c1: THREE.Color,
  c2: THREE.Color,
  gA: THREE.Color,
  gB: THREE.Color,
  isLight: boolean,
  bokehTex: THREE.CanvasTexture
): SculptureRig {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  const makeGlassMat = (col: THREE.Color, opacity = 0.88) =>
    trackMat(
      new THREE.MeshPhysicalMaterial({
        color: col.clone(),
        metalness: 0.22,
        roughness: 0.1,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
        reflectivity: 1.0,
        transparent: true,
        opacity: isLight ? Math.min(0.95, opacity + 0.06) : opacity
      })
    );

  const makeGemMat = (col: THREE.Color, em: THREE.Color) =>
    trackMat(
      new THREE.MeshPhysicalMaterial({
        color: col.clone(),
        emissive: em.clone(),
        emissiveIntensity: 0.48,
        metalness: 0.28,
        roughness: 0.08,
        clearcoat: 1.0,
        flatShading: true
      })
    );

  if (model === 'heart') {
    const shape = new THREE.Shape();
    shape.moveTo(0, -0.82);
    shape.bezierCurveTo(0.2, -0.68, 1.05, -0.1, 1.05, 0.42);
    shape.bezierCurveTo(1.05, 0.92, 0.56, 1.16, 0.22, 0.94);
    shape.bezierCurveTo(0.1, 0.86, 0.04, 0.78, 0, 0.7);
    shape.bezierCurveTo(-0.04, 0.78, -0.1, 0.86, -0.22, 0.94);
    shape.bezierCurveTo(-0.56, 1.16, -1.05, 0.92, -1.05, 0.42);
    shape.bezierCurveTo(-1.05, -0.1, -0.2, -0.68, 0, -0.82);

    const heartGeo = trackGeo(
      new THREE.ExtrudeGeometry(shape, {
        depth: 0.42,
        bevelEnabled: true,
        bevelThickness: 0.26,
        bevelSize: 0.2,
        bevelSegments: 10,
        curveSegments: 32
      })
    );
    heartGeo.center();
    const heartMat = makeGlassMat(c1, 0.9);
    const heartMesh = new THREE.Mesh(heartGeo, heartMat);
    group.add(heartMesh);

    const innerGeo = trackGeo(new THREE.OctahedronGeometry(0.32, 1));
    const innerMat = makeGemMat(gA, c1);
    const inner = new THREE.Mesh(innerGeo, innerMat);
    group.add(inner);

    const r1Geo = trackGeo(new THREE.TorusGeometry(1.75, 0.012, 12, 100));
    const r1Mat = trackMat(new THREE.MeshBasicMaterial({ color: gB.clone(), transparent: true, opacity: 0.45 }));
    const r1 = new THREE.Mesh(r1Geo, r1Mat);
    r1.rotation.set(1.2, 0.35, 0.18);
    group.add(r1);

    const r2Geo = trackGeo(new THREE.TorusGeometry(2.05, 0.008, 12, 100));
    const r2Mat = trackMat(new THREE.MeshBasicMaterial({ color: c2.clone(), transparent: true, opacity: 0.32 }));
    const r2 = new THREE.Mesh(r2Geo, r2Mat);
    r2.rotation.set(-1.1, -0.3, 0.4);
    group.add(r2);

    return {
      group,
      update: (t, heartbeat, pulseEnergy, merged, nc1, nc2, ngA, ngB, light) => {
        heartMat.color.lerp(nc1, 0.05);
        innerMat.color.lerp(ngA, 0.05);
        innerMat.emissive.lerp(nc1, 0.05);
        r1Mat.color.lerp(light ? nc1 : ngB, 0.05);
        r2Mat.color.lerp(nc2, 0.05);
        const s = 0.96 + heartbeat * 0.11 + pulseEnergy * 0.14 + merged * 0.12;
        heartMesh.scale.setScalar(s);
        heartMesh.rotation.y = Math.sin(t * 0.55) * 0.34;
        heartMesh.position.y = Math.sin(t * 1.1) * 0.08;
        inner.rotation.y = -t * 0.9;
        inner.scale.setScalar(0.85 + heartbeat * 0.35);
        r1.rotation.z = t * 0.28;
        r2.rotation.y = -t * 0.22;
      },
      dispose: () => {
        geos.forEach((g) => g.dispose());
        mats.forEach((m) => m.dispose());
      }
    };
  }

  if (model === 'galaxy') {
    const starGeo = trackGeo(new THREE.SphereGeometry(0.28, 32, 32));
    const starMatA = makeGemMat(gA, c1);
    const starMatB = makeGemMat(gB, c2);
    const starA = new THREE.Mesh(starGeo, starMatA);
    const starB = new THREE.Mesh(starGeo, starMatB);
    group.add(starA, starB);

    const bridgeGeo = trackGeo(new THREE.TorusGeometry(0.85, 0.015, 12, 96));
    const bridgeMat = trackMat(new THREE.MeshBasicMaterial({ color: c1.clone(), transparent: true, opacity: 0.42 }));
    const bridge = new THREE.Mesh(bridgeGeo, bridgeMat);
    bridge.rotation.x = Math.PI / 2.2;
    group.add(bridge);

    const count = 200;
    const pos = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const arm = i % 3;
      const dist = 0.4 + Math.pow(Math.random(), 0.78) * 2.1;
      const angle = dist * 2.35 + (arm * Math.PI * 2) / 3 + (Math.random() - 0.5) * 0.45;
      pos[i * 3] = Math.cos(angle) * dist;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 0.35 * (1 - dist / 2.8);
      pos[i * 3 + 2] = Math.sin(angle) * dist;
      const mix = Math.random();
      const col = c1.clone().lerp(mix > 0.5 ? c2 : gB, mix);
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }
    const gGeo = trackGeo(new THREE.BufferGeometry());
    gGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    gGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const gMat = trackMat(
      new THREE.PointsMaterial({
        map: bokehTex,
        size: 0.17,
        vertexColors: true,
        transparent: true,
        opacity: isLight ? 0.72 : 0.9,
        depthWrite: false,
        blending: isLight ? THREE.NormalBlending : THREE.AdditiveBlending
      })
    );
    const spiral = new THREE.Points(gGeo, gMat);
    spiral.rotation.x = 0.55;
    group.add(spiral);

    return {
      group,
      update: (t, heartbeat, pulseEnergy, merged, nc1, nc2, ngA, ngB, light) => {
        starMatA.color.lerp(ngA, 0.05);
        starMatA.emissive.lerp(nc1, 0.05);
        starMatB.color.lerp(ngB, 0.05);
        starMatB.emissive.lerp(nc2, 0.05);
        bridgeMat.color.lerp(nc1, 0.05);
        gMat.blending = light ? THREE.NormalBlending : THREE.AdditiveBlending;
        gMat.opacity = light ? 0.65 : 0.9;
        const r = (1 - merged) * 0.85;
        starA.position.set(Math.cos(t * 1.1) * r, Math.sin(t * 0.9) * 0.18, Math.sin(t * 1.1) * r);
        starB.position.set(Math.cos(t * 1.1 + Math.PI) * r, -Math.sin(t * 0.9) * 0.18, Math.sin(t * 1.1 + Math.PI) * r);
        const s = 1 + heartbeat * 0.18 + pulseEnergy * 0.25;
        starA.scale.setScalar(s);
        starB.scale.setScalar(s);
        spiral.rotation.y = t * 0.26;
        bridge.rotation.z = -t * 0.4;
      },
      dispose: () => {
        geos.forEach((g) => g.dispose());
        mats.forEach((m) => m.dispose());
      }
    };
  }

  if (model === 'planet') {
    const bodyGeo = trackGeo(new THREE.SphereGeometry(0.86, 32, 32));
    const bodyMat = makeGlassMat(c1, 0.92);
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    group.add(body);

    const ringDefs = [
      { r: 1.32, tube: 0.045, tiltX: 1.18, tiltZ: 0.28, opacity: 0.65 },
      { r: 1.62, tube: 0.024, tiltX: 1.18, tiltZ: 0.28, opacity: 0.48 },
      { r: 1.92, tube: 0.012, tiltX: 1.18, tiltZ: 0.28, opacity: 0.34 }
    ];
    const rings = ringDefs.map((rd, idx) => {
      const geo = trackGeo(new THREE.TorusGeometry(rd.r, rd.tube, 14, 110));
      const mat = trackMat(
        new THREE.MeshBasicMaterial({
          color: (idx === 0 ? gB : idx === 1 ? c2 : gA).clone(),
          transparent: true,
          opacity: rd.opacity
        })
      );
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.set(rd.tiltX, 0.1, rd.tiltZ);
      group.add(mesh);
      return { mesh, mat };
    });

    const moonGeo = trackGeo(new THREE.SphereGeometry(0.16, 24, 24));
    const moonMatA = makeGemMat(gA, c1);
    const moonMatB = makeGemMat(gB, c2);
    const moonA = new THREE.Mesh(moonGeo, moonMatA);
    const moonB = new THREE.Mesh(moonGeo, moonMatB);
    group.add(moonA, moonB);

    return {
      group,
      update: (t, heartbeat, pulseEnergy, merged, nc1, nc2, ngA, ngB) => {
        bodyMat.color.lerp(nc1, 0.05);
        rings[0].mat.color.lerp(ngB, 0.05);
        rings[1].mat.color.lerp(nc2, 0.05);
        rings[2].mat.color.lerp(ngA, 0.05);
        moonMatA.color.lerp(ngA, 0.05);
        moonMatA.emissive.lerp(nc1, 0.05);
        moonMatB.color.lerp(ngB, 0.05);
        moonMatB.emissive.lerp(nc2, 0.05);

        body.rotation.y = t * 0.24;
        body.scale.setScalar(1 + heartbeat * 0.04 + pulseEnergy * 0.12);
        rings.forEach((r, i) => {
          r.mesh.rotation.z = 0.28 + t * (0.12 + i * 0.06);
        });
        const mr = 1.6 + (1 - merged) * 0.25;
        moonA.position.set(Math.cos(t * 0.9) * mr, Math.sin(t * 0.9) * 0.55, Math.sin(t * 0.9) * 0.85);
        moonB.position.set(Math.cos(t * 0.9 + Math.PI) * mr, -Math.sin(t * 0.9) * 0.55, Math.sin(t * 0.9 + Math.PI) * 0.85);
      },
      dispose: () => {
        geos.forEach((g) => g.dispose());
        mats.forEach((m) => m.dispose());
      }
    };
  }

  if (model === 'lotus') {
    const petalShape = new THREE.Shape();
    petalShape.moveTo(0, 0);
    petalShape.quadraticCurveTo(0.28, 0.42, 0, 0.96);
    petalShape.quadraticCurveTo(-0.28, 0.42, 0, 0);
    const petalGeo = trackGeo(
      new THREE.ExtrudeGeometry(petalShape, {
        depth: 0.05,
        bevelEnabled: true,
        bevelThickness: 0.03,
        bevelSize: 0.025,
        bevelSegments: 3
      })
    );
    const innerMat = makeGlassMat(c1, 0.82);
    const outerMat = makeGlassMat(c2, 0.72);
    const innerPivots: THREE.Group[] = [];
    const outerPivots: THREE.Group[] = [];

    for (let i = 0; i < 6; i++) {
      const pivot = new THREE.Group();
      pivot.rotation.y = (i * Math.PI * 2) / 6;
      const p = new THREE.Mesh(petalGeo, innerMat);
      p.rotation.x = 0.48;
      pivot.add(p);
      group.add(pivot);
      innerPivots.push(pivot);
    }
    for (let i = 0; i < 10; i++) {
      const pivot = new THREE.Group();
      pivot.rotation.y = (i * Math.PI * 2) / 10 + 0.31;
      const p = new THREE.Mesh(petalGeo, outerMat);
      p.scale.setScalar(1.25);
      p.rotation.x = 0.95;
      pivot.add(p);
      group.add(pivot);
      outerPivots.push(pivot);
    }
    const pearlGeo = trackGeo(new THREE.SphereGeometry(0.26, 32, 32));
    const pearlMat = makeGemMat(gB, c1);
    const pearl = new THREE.Mesh(pearlGeo, pearlMat);
    pearl.position.y = 0.32;
    group.add(pearl);
    group.position.y = -0.35;

    return {
      group,
      update: (t, heartbeat, pulseEnergy, _merged, nc1, nc2, _ngA, ngB) => {
        innerMat.color.lerp(nc1, 0.05);
        outerMat.color.lerp(nc2, 0.05);
        pearlMat.color.lerp(ngB, 0.05);
        pearlMat.emissive.lerp(nc1, 0.05);
        const breath = Math.sin(t * 1.1) * 0.14;
        innerPivots.forEach((pv, idx) => {
          pv.rotation.y = (idx * Math.PI * 2) / 6 + t * 0.14;
          pv.children[0].rotation.x = 0.42 + breath + heartbeat * 0.08;
        });
        outerPivots.forEach((pv, idx) => {
          pv.rotation.y = (idx * Math.PI * 2) / 10 + 0.31 - t * 0.09;
          pv.children[0].rotation.x = 0.98 + breath * 1.3;
        });
        pearl.position.y = 0.38 + Math.sin(t * 1.6) * 0.1 + pulseEnergy * 0.2;
        pearl.scale.setScalar(1 + heartbeat * 0.16 + pulseEnergy * 0.22);
      },
      dispose: () => {
        geos.forEach((g) => g.dispose());
        mats.forEach((m) => m.dispose());
      }
    };
  }

  if (model === 'prism') {
    const curve = new InfinityCurve3D();
    const tubeGeo = trackGeo(new THREE.TubeGeometry(curve, 84, 0.13, 14, true));
    const tubeMat = makeGlassMat(c1, 0.9);
    const tube = new THREE.Mesh(tubeGeo, tubeMat);
    group.add(tube);

    const shardGeo = trackGeo(new THREE.OctahedronGeometry(0.16, 0));
    const shardMatA = makeGemMat(gA, c1);
    const shardMatB = makeGemMat(gB, c2);
    const shards: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(shardGeo, i % 2 === 0 ? shardMatA : shardMatB);
      group.add(m);
      shards.push(m);
    }

    return {
      group,
      update: (t, heartbeat, pulseEnergy, _merged, nc1, nc2, ngA, ngB) => {
        tubeMat.color.lerp(nc1, 0.05);
        shardMatA.color.lerp(ngA, 0.05);
        shardMatA.emissive.lerp(nc1, 0.05);
        shardMatB.color.lerp(ngB, 0.05);
        shardMatB.emissive.lerp(nc2, 0.05);
        tube.rotation.y = t * 0.3;
        tube.scale.setScalar(1 + heartbeat * 0.06 + pulseEnergy * 0.14);
        shards.forEach((s, i) => {
          const ang = t * 0.7 + (i * Math.PI * 2) / 6;
          s.position.set(Math.cos(ang) * 1.55, Math.sin(ang * 1.5) * 0.75, Math.sin(ang) * 1.15);
          s.rotation.set(t * 1.1 + i, t * 0.8, 0);
        });
      },
      dispose: () => {
        geos.forEach((g) => g.dispose());
        mats.forEach((m) => m.dispose());
      }
    };
  }

  // Default: 'crystal' (TorusKnot + faceted core + twin gems + dual orbital rings)
  const knotGeo = trackGeo(new THREE.TorusKnotGeometry(0.76, 0.22, 72, 16, 2, 3));
  const knotMat = makeGlassMat(c1, 0.86);
  const knotMesh = new THREE.Mesh(knotGeo, knotMat);
  group.add(knotMesh);

  const coreGeo = trackGeo(new THREE.IcosahedronGeometry(0.36, 1));
  const coreMat = makeGemMat(new THREE.Color('#fff1f5'), c1);
  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  group.add(coreMesh);

  const gemGeo = trackGeo(new THREE.OctahedronGeometry(0.24, 0));
  const gemMatA = makeGemMat(gA, c1);
  const gemMatB = makeGemMat(gB, c2);
  const gemA = new THREE.Mesh(gemGeo, gemMatA);
  const gemB = new THREE.Mesh(gemGeo, gemMatB);
  group.add(gemA, gemB);

  const orbitGeo1 = trackGeo(new THREE.TorusGeometry(1.78, 0.008, 10, 112));
  const orbitMat1 = trackMat(new THREE.MeshBasicMaterial({ color: (isLight ? c1 : gB).clone(), transparent: true, opacity: isLight ? 0.34 : 0.42 }));
  const orbit1 = new THREE.Mesh(orbitGeo1, orbitMat1);
  orbit1.rotation.set(1.18, 0.2, 0.32);
  group.add(orbit1);

  const orbitGeo2 = trackGeo(new THREE.TorusGeometry(2.08, 0.006, 10, 112));
  const orbitMat2 = trackMat(new THREE.MeshBasicMaterial({ color: c2.clone(), transparent: true, opacity: isLight ? 0.25 : 0.32 }));
  const orbit2 = new THREE.Mesh(orbitGeo2, orbitMat2);
  orbit2.rotation.set(-0.96, 0.48, -0.36);
  group.add(orbit2);

  return {
    group,
    update: (t, heartbeat, pulseEnergy, merged, nc1, nc2, ngA, ngB, light) => {
      knotMat.color.lerp(nc1, 0.045);
      knotMat.opacity = light ? 0.92 : 0.86;
      coreMat.emissive.lerp(nc1, 0.05);
      gemMatA.color.lerp(ngA, 0.05);
      gemMatA.emissive.lerp(nc1, 0.05);
      gemMatB.color.lerp(ngB, 0.05);
      gemMatB.emissive.lerp(nc2, 0.05);
      orbitMat1.color.lerp(light ? nc1 : ngB, 0.05);
      orbitMat2.color.lerp(nc2, 0.05);
      knotMesh.rotation.y = t * 0.28;
      knotMesh.rotation.x = t * 0.14;
      knotMesh.position.y = Math.sin(t * 1.1) * 0.08;
      knotMesh.scale.setScalar(1.0 + heartbeat * 0.028 + pulseEnergy * 0.12 + merged * 0.14);
      coreMesh.rotation.y = -t * 0.55;
      coreMesh.rotation.z = t * 0.35;
      coreMesh.scale.setScalar(0.92 + heartbeat * 0.22 + pulseEnergy * 0.35);
      coreMat.emissiveIntensity = 0.55 + heartbeat * 0.55 + pulseEnergy * 1.1;
      const orbitR = (1 - merged) * 1.52;
      gemA.position.set(Math.cos(t * 0.85) * orbitR, Math.sin(t * 1.1) * 0.55 * (1 - merged), Math.sin(t * 0.85) * orbitR * 0.82);
      gemA.rotation.set(t * 0.9, t * 0.7, 0);
      gemB.position.set(Math.cos(t * 0.85 + Math.PI) * orbitR, -Math.sin(t * 1.1) * 0.55 * (1 - merged), Math.sin(t * 0.85 + Math.PI) * orbitR * 0.82);
      gemB.rotation.set(-t * 0.8, t * 0.95, 0);
      orbit1.rotation.z = t * 0.18;
      orbit2.rotation.y = -t * 0.15;
    },
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    }
  };
}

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
    swapScale: 1,
    mergedTarget: merged,
    mergedCurrent: merged,
    yaw: 0.2,
    pitch: 0.14,
    hoverX: 0,
    hoverY: 0,
    gyroX: 0,
    gyroY: 0,
    audioLevel: audioLevel,
    velYaw: 0.0035,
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
      stateRef.current.pulseEnergy = 0.9;
    }
  }, [mood, theme, model, merged, growthCount, audioLevel]);

  useEffect(() => {
    if (pulseTick > 0) stateRef.current.pulseEnergy = 1.0;
  }, [pulseTick]);

  useEffect(() => {
    if (fallback2D) return;
    const container = containerRef.current;
    if (!container) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: dpr <= 1.15,
        powerPreference: 'high-performance'
      });
    } catch {
      setFallback2D(true);
      return;
    }

    renderer.setPixelRatio(dpr);
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;

    const width = container.clientWidth || 380;
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = `${height}px`;
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    camera.position.set(0, 0, 5.15);

    const root = new THREE.Group();
    scene.add(root);

    const ambient = new THREE.AmbientLight('#fff5f7', 0.85);
    const hemi = new THREE.HemisphereLight('#fff5f7', '#4c1d95', 0.9);
    const keyLight = new THREE.DirectionalLight('#ffffff', 2.4);
    keyLight.position.set(4, 5, 6);
    const fillLight = new THREE.DirectionalLight('#c4b5fd', 1.3);
    fillLight.position.set(-5, -2, 3);
    const rimLight = new THREE.DirectionalLight('#fde68a', 1.5);
    rimLight.position.set(0, 4, -5);
    scene.add(ambient, hemi, keyLight, fillLight, rimLight);

    const startTheme = getThemeMeta(stateRef.current.theme);
    const tmpColor = new THREE.Color(startTheme.accentPrimary);
    const tmpColor2 = new THREE.Color(startTheme.accentSecondary);
    const tmpGemA = new THREE.Color(startTheme.gemA);
    const tmpGemB = new THREE.Color(startTheme.gemB);

    const lightA = new THREE.PointLight(startTheme.accentPrimary, 4.2, 8);
    const lightB = new THREE.PointLight(startTheme.gemB, 3.8, 8);
    lightA.position.set(1.8, 1.2, 1.5);
    lightB.position.set(-1.8, -1.0, 1.2);
    root.add(lightA, lightB);

    const bokehTex = createSoftBokehTexture();
    const count = 80;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = 1.9 + Math.random() * 2.7;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi) * 0.72;
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const ptsGeo = new THREE.BufferGeometry();
    ptsGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const ptsMat = new THREE.PointsMaterial({
      map: bokehTex,
      color: new THREE.Color(startTheme.isLight ? startTheme.accentPrimary : '#fde8f0'),
      size: 0.14,
      transparent: true,
      opacity: startTheme.isLight ? 0.36 : 0.56,
      depthWrite: false,
      blending: startTheme.isLight ? THREE.NormalBlending : THREE.AdditiveBlending
    });
    const points = new THREE.Points(ptsGeo, ptsMat);
    root.add(points);

    // Growing Halo memory stars (visibly expands as the couple adds memories, letters & answers)
    const maxStars = 48;
    const starPos = new Float32Array(maxStars * 3);
    for (let i = 0; i < maxStars; i++) {
      const ang = (i / maxStars) * Math.PI * 2 + (i % 5) * 0.19;
      const ringR = 1.65 + (i % 3) * 0.24;
      starPos[i * 3] = Math.cos(ang) * ringR;
      starPos[i * 3 + 1] = Math.sin(i * 1.7) * 0.48;
      starPos[i * 3 + 2] = Math.sin(ang) * ringR;
    }
    const growthGeo = new THREE.BufferGeometry();
    growthGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    growthGeo.setDrawRange(0, Math.min(maxStars, Math.max(6, stateRef.current.growthCount)));
    const growthMat = new THREE.PointsMaterial({
      map: bokehTex,
      color: new THREE.Color(startTheme.gemB),
      size: 0.22,
      transparent: true,
      opacity: startTheme.isLight ? 0.7 : 0.92,
      depthWrite: false,
      blending: startTheme.isLight ? THREE.NormalBlending : THREE.AdditiveBlending
    });
    const growthStars = new THREE.Points(growthGeo, growthMat);
    growthStars.rotation.x = 0.28;
    root.add(growthStars);

    const waveGeo = new THREE.TorusGeometry(1.0, 0.025, 12, 72);
    const waveMat = new THREE.MeshBasicMaterial({ color: tmpGemB.clone(), transparent: true, opacity: 0 });
    const waveRing = new THREE.Mesh(waveGeo, waveMat);
    root.add(waveRing);

    // Custom GLSL Iridescent Fresnel Liquid-Glass Halo Aura reacting to pulse & audio
    const fresnelGeo = new THREE.SphereGeometry(1.58, 48, 36);
    const fresnelMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: startTheme.isLight ? THREE.NormalBlending : THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPulse: { value: 0 },
        uAudio: { value: 0 },
        uColorA: { value: tmpColor.clone() },
        uColorB: { value: tmpColor2.clone() },
        uColorC: { value: tmpGemB.clone() },
        uAlpha: { value: startTheme.isLight ? 0.16 : 0.24 }
      },
      vertexShader: `
        uniform float uTime;
        uniform float uPulse;
        uniform float uAudio;
        varying vec3 vNormal;
        varying vec3 vViewPos;
        void main() {
          float ripple = sin(position.x * 3.0 + uTime * 1.2) * cos(position.y * 3.0 - uTime * 1.0) * (0.018 + uPulse * 0.055 + uAudio * 0.07);
          vec3 displaced = position + normal * ripple;
          vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vViewPos = -mvPos.xyz;
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform vec3 uColorC;
        uniform float uTime;
        uniform float uPulse;
        uniform float uAudio;
        uniform float uAlpha;
        varying vec3 vNormal;
        varying vec3 vViewPos;
        void main() {
          vec3 viewDir = normalize(vViewPos);
          float fresnel = pow(1.0 - max(0.0, abs(dot(viewDir, vNormal))), 3.35);
          float shift = 0.5 + 0.5 * sin(uTime * 0.65 + vNormal.x * 2.2 + vNormal.y * 1.8);
          vec3 col = mix(uColorA, uColorB, shift);
          col = mix(col, uColorC, fresnel * 0.45);
          float intensity = fresnel * (uAlpha + uPulse * 0.22 + uAudio * 0.28);
          gl_FragColor = vec4(col, clamp(intensity, 0.0, 0.58));
        }
      `
    });
    const fresnelShell = new THREE.Mesh(fresnelGeo, fresnelMat);
    root.add(fresnelShell);

    const onOrientation = (ev: DeviceOrientationEvent) => {
      const gx = Math.max(-0.35, Math.min(0.35, ((ev.gamma ?? 0) / 45) * 0.35));
      const gy = Math.max(-0.35, Math.min(0.35, (((ev.beta ?? 45) - 45) / 45) * 0.35));
      stateRef.current.gyroX = gx;
      stateRef.current.gyroY = gy;
    };
    if (typeof window !== 'undefined' && 'DeviceOrientationEvent' in window) {
      window.addEventListener('deviceorientation', onOrientation, { passive: true });
    }

    let rig = buildSculptureRig(
      stateRef.current.model,
      tmpColor,
      tmpColor2,
      tmpGemA,
      tmpGemB,
      startTheme.isLight,
      bokehTex
    );
    stateRef.current.activeModel = stateRef.current.model;
    root.add(rig.group);

    const ro = new ResizeObserver(() => {
      const w = container.clientWidth || 360;
      camera.aspect = w / height;
      camera.updateProjectionMatrix();
      renderer.setSize(w, height, false);
    });
    ro.observe(container);

    const clock = new THREE.Clock();
    let raf = 0;
    let lastRender = 0;
    let disposed = false;
    let inView = true;
    const shouldRun = () => !disposed && inView && !document.hidden;

    const animate = (now: number) => {
      if (!shouldRun()) {
        raf = 0;
        return;
      }
      const s = stateRef.current;
      // Throttle idle loop to ~36fps while keeping instant 60fps during drag/pulse
      if (!s.dragging && s.pulseEnergy < 0.05 && now - lastRender < 27) {
        raf = requestAnimationFrame(animate);
        return;
      }
      lastRender = now;
      const t = clock.getElapsedTime();
      const p = MOOD_PALETTES[s.mood];
      const tm = getThemeMeta(s.theme);
      const isLight = isLightTheme(s.theme);

      // Hot-swap sculpture model cleanly without recreating WebGL context
      if (s.activeModel !== s.model) {
        root.remove(rig.group);
        rig.dispose();
        rig = buildSculptureRig(s.model, tmpColor, tmpColor2, tmpGemA, tmpGemB, isLight, bokehTex);
        root.add(rig.group);
        s.activeModel = s.model;
        s.swapScale = 0.65;
      }

      tmpColor.set(s.mood === 'inLove' ? tm.accentPrimary : isLight ? p.lightAccent : p.primary);
      tmpColor2.set(s.mood === 'inLove' ? tm.accentSecondary : p.secondary);
      tmpGemA.set(s.mood === 'inLove' ? tm.gemA : p.gemA);
      tmpGemB.set(s.mood === 'inLove' ? tm.gemB : p.gemB);

      lightA.color.lerp(tmpColor, 0.05);
      lightB.color.lerp(tmpGemB, 0.05);
      ptsMat.color.lerp(isLight ? tmpColor : tmpGemA, 0.05);
      ptsMat.opacity = isLight ? 0.36 : 0.56;
      ptsMat.blending = isLight ? THREE.NormalBlending : THREE.AdditiveBlending;

      if (!s.dragging) {
        s.yaw += s.velYaw;
        s.velYaw += (0.0034 - s.velYaw) * 0.025;
      }
      root.rotation.y += (s.yaw + s.hoverX * 0.35 + s.gyroX - root.rotation.y) * 0.08;
      root.rotation.x += (s.pitch + s.hoverY * 0.22 + s.gyroY - root.rotation.x) * 0.08;

      const lub = Math.pow(Math.max(0, Math.sin(t * 2.6)), 8);
      const dub = Math.pow(Math.max(0, Math.sin(t * 2.6 - 0.52)), 10) * 0.55;
      const heartbeat = lub + dub;

      fresnelMat.uniforms.uTime.value = t;
      fresnelMat.uniforms.uPulse.value = s.pulseEnergy + heartbeat * 0.25;
      fresnelMat.uniforms.uAudio.value = s.audioLevel;
      fresnelMat.uniforms.uColorA.value.lerp(tmpColor, 0.05);
      fresnelMat.uniforms.uColorB.value.lerp(tmpColor2, 0.05);
      fresnelMat.uniforms.uColorC.value.lerp(tmpGemB, 0.05);
      fresnelMat.uniforms.uAlpha.value = isLight ? 0.16 : 0.24;
      fresnelMat.blending = isLight ? THREE.NormalBlending : THREE.AdditiveBlending;
      fresnelShell.scale.setScalar(1 + heartbeat * 0.03 + s.pulseEnergy * 0.08 + s.audioLevel * 0.14);

      s.mergedCurrent += (s.mergedTarget - s.mergedCurrent) * 0.06;
      s.swapScale += (1 - s.swapScale) * 0.14;
      rig.group.scale.setScalar(s.swapScale);
      rig.update(t, heartbeat, s.pulseEnergy, s.mergedCurrent, tmpColor, tmpColor2, tmpGemA, tmpGemB, isLight);

      points.rotation.y = t * 0.032;
      growthGeo.setDrawRange(0, Math.min(maxStars, Math.max(6, s.growthCount)));
      growthMat.color.lerp(tmpGemB, 0.05);
      growthMat.blending = isLight ? THREE.NormalBlending : THREE.AdditiveBlending;
      growthMat.opacity = isLight ? 0.7 : 0.92;
      growthStars.rotation.y = -t * 0.14;

      if (s.pulseEnergy > 0.01) {
        s.pulseEnergy *= 0.942;
        waveRing.scale.setScalar(1.0 + (1.0 - s.pulseEnergy) * 2.7);
        waveMat.color.lerp(tmpGemB, 0.12);
        waveMat.opacity = s.pulseEnergy * (isLight ? 0.65 : 0.82);
        waveRing.lookAt(camera.position);
      } else {
        waveMat.opacity = 0;
      }

      renderer.render(scene, camera);
      raf = requestAnimationFrame(animate);
    };

    const resumeIfNeeded = () => {
      if (shouldRun() && !raf) raf = requestAnimationFrame(animate);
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
    raf = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVisibility);
      if (typeof window !== 'undefined' && 'DeviceOrientationEvent' in window) {
        window.removeEventListener('deviceorientation', onOrientation);
      }
      io?.disconnect();
      ro.disconnect();
      rig.dispose();
      waveGeo.dispose();
      fresnelGeo.dispose();
      ptsGeo.dispose();
      growthGeo.dispose();
      waveMat.dispose();
      fresnelMat.dispose();
      ptsMat.dispose();
      growthMat.dispose();
      bokehTex.dispose();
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
      const pal = MOOD_PALETTES[stateRef.current.mood];
      const cx = w / 2;
      const cy = height / 2;
      const r = Math.min(w, height) * 0.28;
      const g = ctx.createRadialGradient(cx - r * 0.25, cy - r * 0.25, 8, cx, cy, r * 1.45);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.38, pal.primary);
      g.addColorStop(0.75, pal.secondary);
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy + Math.sin(t * 0.0014) * 6, r * 1.45, 0, Math.PI * 2);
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
      }}
      onClick={() => {
        if (!interactive) return;
        stateRef.current.pulseEnergy = Math.max(stateRef.current.pulseEnergy, 0.85);
        stateRef.current.velYaw = Math.max(stateRef.current.velYaw, 0.022);
      }}
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        stateRef.current.hoverX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
        stateRef.current.hoverY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
        if (!interactive || !stateRef.current.dragging) return;
        const dx = e.clientX - stateRef.current.lastX;
        const dy = e.clientY - stateRef.current.lastY;
        stateRef.current.yaw += dx * 0.012;
        stateRef.current.pitch = Math.max(-0.7, Math.min(0.7, stateRef.current.pitch + dy * 0.009));
        stateRef.current.velYaw = dx * 0.0015;
        stateRef.current.lastX = e.clientX;
        stateRef.current.lastY = e.clientY;
      }}
      onPointerUp={() => {
        stateRef.current.dragging = false;
      }}
      onPointerCancel={() => {
        stateRef.current.dragging = false;
      }}
      onPointerLeave={() => {
        stateRef.current.hoverX = 0;
        stateRef.current.hoverY = 0;
      }}
      style={{ height, touchAction: interactive ? 'none' : 'auto' }}
      className={`relative w-full select-none ${interactive ? 'cursor-grab active:cursor-grabbing' : ''} ${className}`}
    >
      {fallback2D && <canvas ref={canvas2DRef} className="block h-full w-full" />}
    </div>
  );
};

export default SpatialScene3DCanvas;
