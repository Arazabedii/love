import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { getThemeMeta, isLightTheme } from '../data/themes';
import type { MoodKey, SceneModelKey, ThemeMode } from '../types';

const MOOD_TINTS: Record<MoodKey, { primary: string; secondary: string }> = {
  inLove: { primary: '#e86a8d', secondary: '#8a6be8' },
  missingYou: { primary: '#5b8def', secondary: '#9b72f2' },
  cozy: { primary: '#e6a15c', secondary: '#d96f98' },
  playful: { primary: '#2cc89e', secondary: '#8a6be8' },
  hug: { primary: '#f07178', secondary: '#e6b980' },
  calm: { primary: '#6366f1', secondary: '#38bdf8' }
};

function createSoftBokehTexture(): THREE.CanvasTexture {
  const size = 96;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.24, 'rgba(255,255,255,0.82)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.22)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Lightweight procedural studio softbox environment for jewelry-grade liquid-glass reflections. */
function createStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envScene = new THREE.Scene();

  const cardGeo = new THREE.PlaneGeometry(1, 1);
  const makeCard = (
    color: string,
    intensity: number,
    pos: [number, number, number],
    scale: [number, number, number]
  ) => {
    const col = new THREE.Color(color).multiplyScalar(intensity);
    const mat = new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(cardGeo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.scale.set(scale[0], scale[1], scale[2]);
    mesh.lookAt(0, 0, 0);
    envScene.add(mesh);
    return mat;
  };

  const mats = [
    makeCard('#fffaf5', 3.4, [0, 8, 2], [14, 6, 1]),       // overhead warm key softbox
    makeCard('#ffffff', 2.6, [8, 3, 6], [6, 9, 1]),        // side crisp studio strip
    makeCard('#e2d9ff', 2.2, [-8, 1, 5], [7, 8, 1]),       // cool lavender fill card
    makeCard('#ffe8c7', 2.4, [0, -3, -8], [14, 5, 1]),     // champagne rim bounce
    makeCard('#ffd6e4', 1.5, [-5, -6, 3], [8, 5, 1])       // subtle bottom rose bounce
  ];

  const envRT = pmrem.fromScene(envScene, 0.04);
  cardGeo.dispose();
  mats.forEach((m) => m.dispose());
  pmrem.dispose();
  return envRT;
}

/** Custom cupped curved lotus petal geometry (organic 3D botanical glass curvature). */
function createCuppedPetalGeometry(length = 1.0, width = 0.42, cup = 0.16, arch = 0.24): THREE.BufferGeometry {
  const segU = 16;
  const segV = 20;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV; // 0 base -> 1 tip
    // Teardrop botanical silhouette widest around v = 0.45
    const halfW = width * Math.sin(Math.pow(v, 0.72) * Math.PI) * (0.35 + 0.65 * Math.sin(v * Math.PI * 0.85));
    const y = v * length;
    const zArch = Math.sin(v * Math.PI * 0.82) * arch - v * v * arch * 0.38;

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU; // 0 left -> 1 right
      const s = u * 2 - 1; // -1..1
      const x = s * halfW;
      // Cup smoothly inward toward the flower center at edges + slight pointed crest
      const zCup = (1 - s * s) * -cup * Math.sin(v * Math.PI);
      positions.push(x, y, zArch + zCup);
      uvs.push(u, v);
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * (segU + 1) + iu;
      const b = a + 1;
      const c = a + (segU + 1);
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

class InfinityCurve3D extends THREE.Curve<THREE.Vector3> {
  constructor() {
    super();
  }
  getPoint(t: number, target = new THREE.Vector3()) {
    const a = t * Math.PI * 2;
    return target.set(Math.sin(a) * 1.48, Math.sin(a * 2) * 0.56, Math.cos(a) * 0.44);
  }
}

interface SculptureRig {
  group: THREE.Group;
  update: (
    t: number,
    heartbeat: number,
    pulseEnergy: number,
    merged: number,
    audioLevel: number,
    growthCount: number,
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

  const makeGlassMat = (col: THREE.Color, opacity = 0.9, doubleSide = false) =>
    trackMat(
      new THREE.MeshPhysicalMaterial({
        color: col.clone(),
        metalness: 0.16,
        roughness: 0.08,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        iridescence: 0.85,
        iridescenceIOR: 1.38,
        envMapIntensity: 1.48,
        reflectivity: 1.0,
        transparent: true,
        opacity: isLight ? Math.min(0.96, opacity + 0.04) : opacity,
        side: doubleSide ? THREE.DoubleSide : THREE.FrontSide
      })
    );

  const makeMetalMat = (col: THREE.Color, opacity = 0.85) =>
    trackMat(
      new THREE.MeshPhysicalMaterial({
        color: col.clone(),
        metalness: 0.86,
        roughness: 0.18,
        clearcoat: 0.8,
        envMapIntensity: 1.6,
        transparent: opacity < 1,
        opacity
      })
    );

  const makeGemMat = (col: THREE.Color, em: THREE.Color, flat = true) =>
    trackMat(
      new THREE.MeshPhysicalMaterial({
        color: col.clone(),
        emissive: em.clone(),
        emissiveIntensity: 0.42,
        metalness: 0.25,
        roughness: 0.06,
        clearcoat: 1.0,
        iridescence: 0.9,
        envMapIntensity: 1.55,
        flatShading: flat
      })
    );

  /* -------------------- 1. HEART -------------------- */
  if (model === 'heart') {
    const shape = new THREE.Shape();
    shape.moveTo(0, -0.82);
    shape.bezierCurveTo(0.22, -0.68, 1.08, -0.1, 1.08, 0.42);
    shape.bezierCurveTo(1.08, 0.94, 0.56, 1.18, 0.22, 0.95);
    shape.bezierCurveTo(0.1, 0.87, 0.04, 0.78, 0, 0.71);
    shape.bezierCurveTo(-0.04, 0.78, -0.1, 0.87, -0.22, 0.95);
    shape.bezierCurveTo(-0.56, 1.18, -1.08, 0.94, -1.08, 0.42);
    shape.bezierCurveTo(-1.08, -0.1, -0.22, -0.68, 0, -0.82);

    const heartGeo = trackGeo(
      new THREE.ExtrudeGeometry(shape, {
        depth: 0.36,
        bevelEnabled: true,
        bevelThickness: 0.28,
        bevelSize: 0.22,
        bevelSegments: 18,
        curveSegments: 64
      })
    );
    heartGeo.center();
    const heartMat = makeGlassMat(c1, 0.88);
    const heartMesh = new THREE.Mesh(heartGeo, heartMat);
    group.add(heartMesh);

    const innerGeo = trackGeo(new THREE.OctahedronGeometry(0.32, 1));
    const innerMat = makeGemMat(gA, c1);
    const inner = new THREE.Mesh(innerGeo, innerMat);
    group.add(inner);

    const r1Geo = trackGeo(new THREE.TorusGeometry(1.76, 0.015, 18, 144));
    const r1Mat = makeMetalMat(gB, 0.78);
    const r1 = new THREE.Mesh(r1Geo, r1Mat);
    r1.rotation.set(1.22, 0.35, 0.18);
    group.add(r1);

    const r2Geo = trackGeo(new THREE.TorusGeometry(2.04, 0.01, 16, 144));
    const r2Mat = makeMetalMat(c2, 0.56);
    const r2 = new THREE.Mesh(r2Geo, r2Mat);
    r2.rotation.set(-1.1, -0.32, 0.42);
    group.add(r2);

    const pearlGeo = trackGeo(new THREE.SphereGeometry(0.11, 28, 28));
    const pearlMatA = makeGemMat(gA, c1, false);
    const pearlMatB = makeGemMat(gB, c2, false);
    const pearlA = new THREE.Mesh(pearlGeo, pearlMatA);
    const pearlB = new THREE.Mesh(pearlGeo, pearlMatB);
    group.add(pearlA, pearlB);

    return {
      group,
      update: (t, heartbeat, pulseEnergy, merged, audioLevel, _gc, nc1, nc2, ngA, ngB, light) => {
        heartMat.color.lerp(nc1, 0.12);
        heartMat.opacity = light ? 0.94 : 0.88;
        innerMat.color.lerp(ngA, 0.12);
        innerMat.emissive.lerp(nc1, 0.12);
        r1Mat.color.lerp(light ? nc1 : ngB, 0.12);
        r2Mat.color.lerp(nc2, 0.12);
        pearlMatA.color.lerp(ngA, 0.12);
        pearlMatA.emissive.lerp(nc1, 0.12);
        pearlMatB.color.lerp(ngB, 0.12);
        pearlMatB.emissive.lerp(nc2, 0.12);

        const s = 0.95 + heartbeat * 0.09 + pulseEnergy * 0.12 + merged * 0.1 + audioLevel * 0.08;
        heartMesh.scale.setScalar(s);
        heartMesh.rotation.y = Math.sin(t * 0.55) * 0.36;
        heartMesh.position.y = Math.sin(t * 1.1) * 0.07;
        inner.rotation.y = -t * 0.9;
        inner.scale.setScalar(0.86 + heartbeat * 0.32 + audioLevel * 0.25);
        r1.rotation.z = t * 0.24;
        r2.rotation.y = -t * 0.18;
        const pr = 1.65 - merged * 0.45;
        pearlA.position.set(Math.cos(t * 0.85) * pr, Math.sin(t * 1.2) * 0.38, Math.sin(t * 0.85) * pr * 0.65);
        pearlB.position.set(Math.cos(t * 0.85 + Math.PI) * pr, -Math.sin(t * 1.2) * 0.38, Math.sin(t * 0.85 + Math.PI) * pr * 0.65);
      },
      dispose: () => {
        geos.forEach((g) => g.dispose());
        mats.forEach((m) => m.dispose());
      }
    };
  }

  /* -------------------- 2. GALAXY -------------------- */
  if (model === 'galaxy') {
    const starGeo = trackGeo(new THREE.SphereGeometry(0.28, 40, 40));
    const starMatA = makeGemMat(gA, c1, false);
    const starMatB = makeGemMat(gB, c2, false);
    const starA = new THREE.Mesh(starGeo, starMatA);
    const starB = new THREE.Mesh(starGeo, starMatB);
    group.add(starA, starB);

    const bridgeGeo = trackGeo(new THREE.TorusGeometry(0.88, 0.016, 16, 128));
    const bridgeMat = makeMetalMat(gB, 0.62);
    const bridge = new THREE.Mesh(bridgeGeo, bridgeMat);
    bridge.rotation.x = Math.PI / 2.15;
    group.add(bridge);

    const haloRingGeo = trackGeo(new THREE.TorusGeometry(1.72, 0.008, 12, 128));
    const haloRingMat = makeMetalMat(c1, 0.42);
    const haloRing = new THREE.Mesh(haloRingGeo, haloRingMat);
    haloRing.rotation.set(0.55, 0.15, 0);
    group.add(haloRing);

    const count = 360;
    const pos = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const mixSeeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const arm = i % 3;
      const dist = 0.35 + Math.pow(Math.random(), 0.8) * 1.9;
      const angle = dist * 2.4 + (arm * Math.PI * 2) / 3 + (Math.random() - 0.5) * 0.42;
      pos[i * 3] = Math.cos(angle) * dist;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 0.28 * (1 - dist / 2.5);
      pos[i * 3 + 2] = Math.sin(angle) * dist;
      mixSeeds[i] = Math.random();
    }
    const gGeo = trackGeo(new THREE.BufferGeometry());
    gGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const colorAttr = new THREE.BufferAttribute(colors, 3);
    gGeo.setAttribute('color', colorAttr);

    let lastPaletteSig = '';
    const updateSpiralColors = (nc1: THREE.Color, nc2: THREE.Color, ngB: THREE.Color) => {
      const sig = `${nc1.getHexString()}_${nc2.getHexString()}_${ngB.getHexString()}`;
      if (sig === lastPaletteSig) return;
      lastPaletteSig = sig;
      const tmp = new THREE.Color();
      for (let i = 0; i < count; i++) {
        const m = mixSeeds[i];
        tmp.copy(nc1).lerp(m > 0.52 ? nc2 : ngB, m);
        colors[i * 3] = tmp.r;
        colors[i * 3 + 1] = tmp.g;
        colors[i * 3 + 2] = tmp.b;
      }
      colorAttr.needsUpdate = true;
    };
    updateSpiralColors(c1, c2, gB);

    const gMat = trackMat(
      new THREE.PointsMaterial({
        map: bokehTex,
        size: 0.14,
        vertexColors: true,
        transparent: true,
        opacity: isLight ? 0.82 : 0.94,
        depthWrite: false,
        blending: isLight ? THREE.NormalBlending : THREE.AdditiveBlending
      })
    );
    const spiral = new THREE.Points(gGeo, gMat);
    spiral.rotation.x = 0.55;
    group.add(spiral);

    return {
      group,
      update: (t, heartbeat, pulseEnergy, merged, audioLevel, _gc, nc1, nc2, ngA, ngB, light) => {
        starMatA.color.lerp(ngA, 0.12);
        starMatA.emissive.lerp(nc1, 0.12);
        starMatB.color.lerp(ngB, 0.12);
        starMatB.emissive.lerp(nc2, 0.12);
        bridgeMat.color.lerp(ngB, 0.12);
        haloRingMat.color.lerp(nc1, 0.12);
        updateSpiralColors(nc1, nc2, ngB);
        gMat.blending = light ? THREE.NormalBlending : THREE.AdditiveBlending;
        gMat.opacity = light ? 0.78 : 0.94;

        const r = (1 - merged) * 0.82;
        starA.position.set(Math.cos(t * 1.05) * r, Math.sin(t * 0.9) * 0.16, Math.sin(t * 1.05) * r);
        starB.position.set(Math.cos(t * 1.05 + Math.PI) * r, -Math.sin(t * 0.9) * 0.16, Math.sin(t * 1.05 + Math.PI) * r);
        const s = 1 + heartbeat * 0.16 + pulseEnergy * 0.22 + audioLevel * 0.16;
        starA.scale.setScalar(s);
        starB.scale.setScalar(s);
        spiral.rotation.y = t * 0.24;
        bridge.rotation.z = -t * 0.36;
        haloRing.rotation.z = t * 0.16;
      },
      dispose: () => {
        geos.forEach((g) => g.dispose());
        mats.forEach((m) => m.dispose());
      }
    };
  }

  /* -------------------- 3. PLANET (SATURN) -------------------- */
  if (model === 'planet') {
    const bodyGeo = trackGeo(new THREE.SphereGeometry(0.78, 56, 48));
    const bodyMat = makeGlassMat(c1, 0.94);
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    group.add(body);

    const ringDefs = [
      { r: 1.24, tube: 0.036, opacity: 0.82 },
      { r: 1.52, tube: 0.018, opacity: 0.64 },
      { r: 1.78, tube: 0.01, opacity: 0.44 }
    ];
    const rings = ringDefs.map((rd, idx) => {
      const geo = trackGeo(new THREE.TorusGeometry(rd.r, rd.tube, 20, 144));
      const mat = makeMetalMat(idx === 0 ? gB : idx === 1 ? c2 : gA, rd.opacity);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.set(1.18, 0.1, 0.26);
      group.add(mesh);
      return { mesh, mat };
    });

    const moonGeo = trackGeo(new THREE.SphereGeometry(0.15, 32, 32));
    const moonMatA = makeGemMat(gA, c1, false);
    const moonMatB = makeGemMat(gB, c2, false);
    const moonA = new THREE.Mesh(moonGeo, moonMatA);
    const moonB = new THREE.Mesh(moonGeo, moonMatB);
    group.add(moonA, moonB);

    return {
      group,
      update: (t, heartbeat, pulseEnergy, merged, audioLevel, _gc, nc1, nc2, ngA, ngB) => {
        bodyMat.color.lerp(nc1, 0.12);
        rings[0].mat.color.lerp(ngB, 0.12);
        rings[1].mat.color.lerp(nc2, 0.12);
        rings[2].mat.color.lerp(ngA, 0.12);
        moonMatA.color.lerp(ngA, 0.12);
        moonMatA.emissive.lerp(nc1, 0.12);
        moonMatB.color.lerp(ngB, 0.12);
        moonMatB.emissive.lerp(nc2, 0.12);

        body.rotation.y = t * 0.24;
        body.scale.setScalar(1 + heartbeat * 0.04 + pulseEnergy * 0.1 + audioLevel * 0.08);
        rings.forEach((r, i) => {
          r.mesh.rotation.z = 0.26 + t * (0.1 + i * 0.05);
        });
        const mr = 1.56 + (1 - merged) * 0.22;
        moonA.position.set(Math.cos(t * 0.88) * mr, Math.sin(t * 0.88) * 0.48, Math.sin(t * 0.88) * 0.82);
        moonB.position.set(Math.cos(t * 0.88 + Math.PI) * mr, -Math.sin(t * 0.88) * 0.48, Math.sin(t * 0.88 + Math.PI) * 0.82);
      },
      dispose: () => {
        geos.forEach((g) => g.dispose());
        mats.forEach((m) => m.dispose());
      }
    };
  }

  /* -------------------- 4. LOTUS (3-TIER CUPPED BOTANICAL GLASS) -------------------- */
  if (model === 'lotus') {
    const innerPetalGeo = trackGeo(createCuppedPetalGeometry(0.82, 0.34, 0.15, 0.18));
    const midPetalGeo = trackGeo(createCuppedPetalGeometry(1.06, 0.42, 0.18, 0.26));
    const outerPetalGeo = trackGeo(createCuppedPetalGeometry(1.26, 0.48, 0.16, 0.34));

    const innerMat = makeGlassMat(gA, 0.9, true);
    const midMat = makeGlassMat(c1, 0.84, true);
    const outerMat = makeGlassMat(c2, 0.74, true);

    const buildTier = (count: number, geo: THREE.BufferGeometry, mat: THREE.Material, offset: number, tilt: number) => {
      const pivots: THREE.Group[] = [];
      for (let i = 0; i < count; i++) {
        const pv = new THREE.Group();
        pv.rotation.y = (i * Math.PI * 2) / count + offset;
        const p = new THREE.Mesh(geo, mat);
        p.rotation.x = tilt;
        pv.add(p);
        group.add(pv);
        pivots.push(pv);
      }
      return pivots;
    };

    const innerPivots = buildTier(6, innerPetalGeo, innerMat, 0, 0.38);
    const midPivots = buildTier(8, midPetalGeo, midMat, Math.PI / 8, 0.72);
    const outerPivots = buildTier(12, outerPetalGeo, outerMat, Math.PI / 12, 1.08);

    const pearlGeo = trackGeo(new THREE.SphereGeometry(0.24, 40, 40));
    const pearlMat = makeGemMat(gB, c1, false);
    const pearl = new THREE.Mesh(pearlGeo, pearlMat);
    pearl.position.y = 0.34;
    group.add(pearl);

    const stamenRingGeo = trackGeo(new THREE.TorusGeometry(0.38, 0.014, 14, 72));
    const stamenRingMat = makeMetalMat(gB, 0.82);
    const stamenRing = new THREE.Mesh(stamenRingGeo, stamenRingMat);
    stamenRing.rotation.x = Math.PI / 2;
    stamenRing.position.y = 0.22;
    group.add(stamenRing);

    const rippleGeo = trackGeo(new THREE.TorusGeometry(1.45, 0.008, 12, 128));
    const rippleMat = makeMetalMat(c1, 0.4);
    const ripple = new THREE.Mesh(rippleGeo, rippleMat);
    ripple.rotation.x = Math.PI / 2;
    ripple.position.y = -0.14;
    group.add(ripple);

    group.position.y = -0.32;

    return {
      group,
      update: (t, heartbeat, pulseEnergy, _merged, audioLevel, _gc, nc1, nc2, ngA, ngB) => {
        innerMat.color.lerp(ngA, 0.12);
        midMat.color.lerp(nc1, 0.12);
        outerMat.color.lerp(nc2, 0.12);
        pearlMat.color.lerp(ngB, 0.12);
        pearlMat.emissive.lerp(nc1, 0.12);
        stamenRingMat.color.lerp(ngB, 0.12);
        rippleMat.color.lerp(nc1, 0.12);

        const breath = Math.sin(t * 1.15) * 0.1 + audioLevel * 0.12;
        innerPivots.forEach((pv, i) => {
          pv.rotation.y = (i * Math.PI * 2) / 6 + t * 0.12;
          pv.children[0].rotation.x = 0.36 + breath * 0.8 + heartbeat * 0.05;
        });
        midPivots.forEach((pv, i) => {
          pv.rotation.y = (i * Math.PI * 2) / 8 + Math.PI / 8 - t * 0.08;
          pv.children[0].rotation.x = 0.72 + breath * 1.05;
        });
        outerPivots.forEach((pv, i) => {
          pv.rotation.y = (i * Math.PI * 2) / 12 + Math.PI / 12 + t * 0.05;
          pv.children[0].rotation.x = 1.08 + breath * 1.25;
        });
        pearl.position.y = 0.38 + Math.sin(t * 1.55) * 0.07 + pulseEnergy * 0.14;
        pearl.scale.setScalar(1 + heartbeat * 0.14 + pulseEnergy * 0.18 + audioLevel * 0.14);
        ripple.scale.setScalar(1 + Math.sin(t * 1.1) * 0.05 + pulseEnergy * 0.14);
      },
      dispose: () => {
        geos.forEach((g) => g.dispose());
        mats.forEach((m) => m.dispose());
      }
    };
  }

  /* -------------------- 5. PRISM (INFINITY RIBBON) -------------------- */
  if (model === 'prism') {
    const curve = new InfinityCurve3D();
    const tubeGeo = trackGeo(new THREE.TubeGeometry(curve, 160, 0.11, 24, true));
    const tubeMat = makeGlassMat(c1, 0.9);
    const tube = new THREE.Mesh(tubeGeo, tubeMat);
    group.add(tube);

    const railGeo = trackGeo(new THREE.TubeGeometry(curve, 160, 0.022, 12, true));
    const railMat = makeMetalMat(gB, 0.85);
    const rail = new THREE.Mesh(railGeo, railMat);
    rail.scale.setScalar(1.06);
    group.add(rail);

    const shardGeo = trackGeo(new THREE.OctahedronGeometry(0.13, 0));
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
      update: (t, heartbeat, pulseEnergy, _merged, audioLevel, _gc, nc1, nc2, ngA, ngB) => {
        tubeMat.color.lerp(nc1, 0.12);
        railMat.color.lerp(ngB, 0.12);
        shardMatA.color.lerp(ngA, 0.12);
        shardMatA.emissive.lerp(nc1, 0.12);
        shardMatB.color.lerp(ngB, 0.12);
        shardMatB.emissive.lerp(nc2, 0.12);
        tube.rotation.y = t * 0.28;
        rail.rotation.y = t * 0.28;
        const s = 1 + heartbeat * 0.05 + pulseEnergy * 0.12 + audioLevel * 0.08;
        tube.scale.setScalar(s);
        rail.scale.setScalar(s * 1.07);
        shards.forEach((sh, i) => {
          const ang = t * 0.65 + (i * Math.PI * 2) / 6;
          sh.position.set(Math.cos(ang) * 1.56, Math.sin(ang * 1.5) * 0.68, Math.sin(ang) * 1.05);
          sh.rotation.set(t * 1.0 + i, t * 0.75, 0);
        });
      },
      dispose: () => {
        geos.forEach((g) => g.dispose());
        mats.forEach((m) => m.dispose());
      }
    };
  }

  /* -------------------- 6. SANCTUARY (LIVING 3D SHARED ISLAND) -------------------- */
  if (model === 'sanctuary') {
    const islandTopGeo = trackGeo(new THREE.CylinderGeometry(1.52, 1.32, 0.18, 64));
    const islandTopMat = makeGlassMat(c2, 0.9);
    const islandTop = new THREE.Mesh(islandTopGeo, islandTopMat);
    islandTop.position.y = -0.68;
    group.add(islandTop);

    const islandBaseGeo = trackGeo(new THREE.ConeGeometry(1.32, 0.68, 48));
    const islandBaseMat = makeMetalMat(c2, 0.66);
    const islandBase = new THREE.Mesh(islandBaseGeo, islandBaseMat);
    islandBase.rotation.x = Math.PI;
    islandBase.position.y = -1.1;
    group.add(islandBase);

    const pondGeo = trackGeo(new THREE.CircleGeometry(1.18, 64));
    const pondMat = makeGlassMat(gA, 0.72, true);
    const pond = new THREE.Mesh(pondGeo, pondMat);
    pond.rotation.x = -Math.PI / 2;
    pond.position.y = -0.57;
    group.add(pond);

    // Sculpted growing Halo tree trunk & graceful outward branches
    const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.145, 1.02, 24));
    const trunkMat = makeMetalMat(gB, 0.94);
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = -0.06;
    group.add(trunk);

    const branchGeo = trackGeo(new THREE.CylinderGeometry(0.025, 0.05, 0.62, 16));
    const branchDefs: Array<[number, number, number, number, number]> = [
      [-0.18, 0.24, 0, 0.52, 0.15],
      [0.2, 0.26, 0.04, -0.56, -0.1],
      [0.02, 0.28, -0.18, 0.1, 0.52],
      [-0.04, 0.25, 0.18, -0.12, -0.48]
    ];
    branchDefs.forEach(([bx, by, bz, rz, rx]) => {
      const br = new THREE.Mesh(branchGeo, trunkMat);
      br.position.set(bx, by, bz);
      br.rotation.set(rx, 0, rz);
      group.add(br);
    });

    const canopyGroup = new THREE.Group();
    canopyGroup.position.y = 0.54;
    const blobGeo = trackGeo(new THREE.IcosahedronGeometry(0.36, 3));
    const canopyMatA = makeGlassMat(c1, 0.88);
    const canopyMatB = makeGlassMat(gA, 0.86);
    const canopyOffsets: Array<[number, number, number, number]> = [
      [0, 0.26, 0, 1.18],
      [-0.56, 0.06, 0.16, 0.92],
      [0.58, 0.08, -0.14, 0.95],
      [0.14, -0.02, 0.48, 0.82],
      [-0.2, 0.02, -0.46, 0.8],
      [0.38, 0.36, 0.22, 0.72],
      [-0.38, 0.34, -0.22, 0.7]
    ];
    const blobs = canopyOffsets.map(([ox, oy, oz, sc], i) => {
      const m = new THREE.Mesh(blobGeo, i % 2 === 0 ? canopyMatA : canopyMatB);
      m.position.set(ox, oy, oz);
      m.scale.set(sc * 1.12, sc * 0.78, sc);
      canopyGroup.add(m);
      return m;
    });
    group.add(canopyGroup);

    // Subtle crystalline garden stones around the tree base
    const stoneGeo = trackGeo(new THREE.DodecahedronGeometry(0.11, 1));
    const stoneMat = makeGlassMat(gB, 0.84);
    [[-0.48, -0.5, 0.38], [0.56, -0.51, 0.28], [-0.26, -0.52, -0.54], [0.34, -0.5, -0.46]].forEach(([sx, sy, sz], i) => {
      const st = new THREE.Mesh(stoneGeo, stoneMat);
      st.position.set(sx, sy, sz);
      st.scale.set(1.25 - i * 0.08, 0.55, 1.0);
      group.add(st);
    });

    // Warm floating lanterns
    const lanternGeo = trackGeo(new THREE.SphereGeometry(0.075, 20, 20));
    const lanternMat = makeGemMat(gB, c1, false);
    const lanterns: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const lm = new THREE.Mesh(lanternGeo, lanternMat);
      group.add(lm);
      lanterns.push(lm);
    }

    // Sanctuary ring & fireflies
    const sanRingGeo = trackGeo(new THREE.TorusGeometry(1.68, 0.012, 14, 128));
    const sanRingMat = makeMetalMat(gB, 0.6);
    const sanRing = new THREE.Mesh(sanRingGeo, sanRingMat);
    sanRing.rotation.x = Math.PI / 2;
    sanRing.position.y = -0.62;
    group.add(sanRing);

    const ffCount = 28;
    const ffPos = new Float32Array(ffCount * 3);
    for (let i = 0; i < ffCount; i++) {
      const a = (i / ffCount) * Math.PI * 2;
      const r = 0.7 + Math.random() * 1.1;
      ffPos[i * 3] = Math.cos(a) * r;
      ffPos[i * 3 + 1] = -0.35 + Math.random() * 1.5;
      ffPos[i * 3 + 2] = Math.sin(a) * r;
    }
    const ffGeo = trackGeo(new THREE.BufferGeometry());
    ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
    const ffMat = trackMat(
      new THREE.PointsMaterial({
        map: bokehTex,
        color: gB.clone(),
        size: 0.12,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        blending: isLight ? THREE.NormalBlending : THREE.AdditiveBlending
      })
    );
    const fireflies = new THREE.Points(ffGeo, ffMat);
    group.add(fireflies);

    return {
      group,
      update: (t, heartbeat, pulseEnergy, _merged, audioLevel, growthCount, nc1, nc2, ngA, ngB, light) => {
        islandTopMat.color.lerp(nc2, 0.12);
        islandBaseMat.color.lerp(nc2, 0.12);
        pondMat.color.lerp(ngA, 0.12);
        trunkMat.color.lerp(ngB, 0.12);
        canopyMatA.color.lerp(nc1, 0.12);
        canopyMatB.color.lerp(ngA, 0.12);
        lanternMat.color.lerp(ngB, 0.12);
        lanternMat.emissive.lerp(nc1, 0.12);
        sanRingMat.color.lerp(ngB, 0.12);
        stoneMat.color.lerp(ngB, 0.12);
        ffMat.color.lerp(light ? nc1 : ngB, 0.12);
        ffMat.blending = light ? THREE.NormalBlending : THREE.AdditiveBlending;

        const growthScale = Math.min(1.18, 0.86 + Math.min(growthCount, 30) * 0.011);
        blobs.forEach((b) => {
          b.visible = true;
        });

        group.position.y = Math.sin(t * 0.9) * 0.06;
        canopyGroup.scale.setScalar(growthScale * (1 + heartbeat * 0.03 + pulseEnergy * 0.08 + audioLevel * 0.06));
        canopyGroup.rotation.y = Math.sin(t * 0.4) * 0.06;
        lanterns.forEach((lm, i) => {
          const ang = t * 0.45 + (i * Math.PI * 2) / 4;
          const r = 1.05;
          lm.position.set(Math.cos(ang) * r, 0.08 + Math.sin(t * 1.4 + i) * 0.16, Math.sin(ang) * r);
        });
        fireflies.rotation.y = t * 0.18;
      },
      dispose: () => {
        geos.forEach((g) => g.dispose());
        mats.forEach((m) => m.dispose());
      }
    };
  }

  /* -------------------- 7. CRYSTAL (DEFAULT) -------------------- */
  const knotGeo = trackGeo(new THREE.TorusKnotGeometry(0.74, 0.2, 160, 32, 2, 3));
  const knotMat = makeGlassMat(c1, 0.88);
  const knotMesh = new THREE.Mesh(knotGeo, knotMat);
  group.add(knotMesh);

  const coreGeo = trackGeo(new THREE.IcosahedronGeometry(0.35, 1));
  const coreMat = makeGemMat(new THREE.Color('#fff5f7'), c1);
  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  group.add(coreMesh);

  const gemGeo = trackGeo(new THREE.OctahedronGeometry(0.21, 0));
  const gemMatA = makeGemMat(gA, c1);
  const gemMatB = makeGemMat(gB, c2);
  const gemA = new THREE.Mesh(gemGeo, gemMatA);
  const gemB = new THREE.Mesh(gemGeo, gemMatB);
  group.add(gemA, gemB);

  const orbitGeo1 = trackGeo(new THREE.TorusGeometry(1.74, 0.012, 16, 144));
  const orbitMat1 = makeMetalMat(isLight ? c1 : gB, 0.72);
  const orbit1 = new THREE.Mesh(orbitGeo1, orbitMat1);
  orbit1.rotation.set(1.18, 0.2, 0.32);
  group.add(orbit1);

  const orbitGeo2 = trackGeo(new THREE.TorusGeometry(2.02, 0.008, 16, 144));
  const orbitMat2 = makeMetalMat(c2, 0.5);
  const orbit2 = new THREE.Mesh(orbitGeo2, orbitMat2);
  orbit2.rotation.set(-0.96, 0.48, -0.36);
  group.add(orbit2);

  return {
    group,
    update: (t, heartbeat, pulseEnergy, merged, audioLevel, _gc, nc1, nc2, ngA, ngB, light) => {
      knotMat.color.lerp(nc1, 0.12);
      knotMat.opacity = light ? 0.94 : 0.88;
      coreMat.emissive.lerp(nc1, 0.12);
      gemMatA.color.lerp(ngA, 0.12);
      gemMatA.emissive.lerp(nc1, 0.12);
      gemMatB.color.lerp(ngB, 0.12);
      gemMatB.emissive.lerp(nc2, 0.12);
      orbitMat1.color.lerp(light ? nc1 : ngB, 0.12);
      orbitMat2.color.lerp(nc2, 0.12);

      knotMesh.rotation.y = t * 0.26;
      knotMesh.rotation.x = t * 0.13;
      knotMesh.position.y = Math.sin(t * 1.1) * 0.07;
      knotMesh.scale.setScalar(1.0 + heartbeat * 0.025 + pulseEnergy * 0.1 + merged * 0.12 + audioLevel * 0.06);
      coreMesh.rotation.y = -t * 0.52;
      coreMesh.rotation.z = t * 0.32;
      coreMesh.scale.setScalar(0.92 + heartbeat * 0.2 + pulseEnergy * 0.3 + audioLevel * 0.18);
      coreMat.emissiveIntensity = 0.45 + heartbeat * 0.45 + pulseEnergy * 0.95;
      const orbitR = (1 - merged) * 1.5;
      gemA.position.set(Math.cos(t * 0.85) * orbitR, Math.sin(t * 1.1) * 0.52 * (1 - merged), Math.sin(t * 0.85) * orbitR * 0.8);
      gemA.rotation.set(t * 0.9, t * 0.7, 0);
      gemB.position.set(Math.cos(t * 0.85 + Math.PI) * orbitR, -Math.sin(t * 1.1) * 0.52 * (1 - merged), Math.sin(t * 0.85 + Math.PI) * orbitR * 0.8);
      gemB.rotation.set(-t * 0.8, t * 0.95, 0);
      orbit1.rotation.z = t * 0.16;
      orbit2.rotation.y = -t * 0.14;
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
    yaw: 0.22,
    pitch: 0.16,
    hoverX: 0,
    hoverY: 0,
    gyroX: 0,
    gyroY: 0,
    audioLevel,
    velYaw: 0.0032,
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
      stateRef.current.pulseEnergy = 0.85;
    }
  }, [mood, theme, model, merged, growthCount, audioLevel]);

  useEffect(() => {
    if (pulseTick > 0) stateRef.current.pulseEnergy = 1.0;
  }, [pulseTick]);

  useEffect(() => {
    if (fallback2D) return;
    const container = containerRef.current;
    if (!container) return;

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
    renderer.toneMappingExposure = 1.18;

    const width = container.clientWidth || 380;
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = `${height}px`;
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const envRT = createStudioEnvironment(renderer);
    scene.environment = envRT.texture;

    const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 100);
    camera.position.set(0, 0, 6.2);

    const root = new THREE.Group();
    scene.add(root);

    const startTheme = getThemeMeta(stateRef.current.theme);
    const ambient = new THREE.AmbientLight('#fffaf7', 0.65);
    const hemi = new THREE.HemisphereLight('#fffaf7', startTheme.accentSecondary, 0.85);
    const keyLight = new THREE.DirectionalLight('#ffffff', 2.2);
    keyLight.position.set(4, 6, 7);
    const fillLight = new THREE.DirectionalLight(startTheme.accentSecondary, 1.25);
    fillLight.position.set(-6, -2, 3);
    const rimLight = new THREE.DirectionalLight(startTheme.gemB, 1.65);
    rimLight.position.set(0, 5, -6);
    scene.add(ambient, hemi, keyLight, fillLight, rimLight);

    // 100% Theme-first palette with at most subtle 15% mood nudge
    const tmpColor = new THREE.Color(startTheme.accentPrimary);
    const tmpColor2 = new THREE.Color(startTheme.accentSecondary);
    const tmpGemA = new THREE.Color(startTheme.gemA);
    const tmpGemB = new THREE.Color(startTheme.gemB);
    const moodTint = new THREE.Color();

    const lightA = new THREE.PointLight(startTheme.accentPrimary, 3.8, 9);
    const lightB = new THREE.PointLight(startTheme.gemB, 3.2, 9);
    lightA.position.set(2.1, 1.4, 1.8);
    lightB.position.set(-2.1, -1.2, 1.5);
    root.add(lightA, lightB);

    const bokehTex = createSoftBokehTexture();
    const count = 64;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = 1.9 + Math.random() * 2.3;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi) * 0.68;
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const ptsGeo = new THREE.BufferGeometry();
    ptsGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const ptsMat = new THREE.PointsMaterial({
      map: bokehTex,
      color: new THREE.Color(startTheme.isLight ? startTheme.accentPrimary : startTheme.gemA),
      size: 0.11,
      transparent: true,
      opacity: startTheme.isLight ? 0.34 : 0.48,
      depthWrite: false,
      blending: startTheme.isLight ? THREE.NormalBlending : THREE.AdditiveBlending
    });
    const points = new THREE.Points(ptsGeo, ptsMat);
    root.add(points);

    // Growing memory constellation stars
    const maxStars = 48;
    const starPos = new Float32Array(maxStars * 3);
    for (let i = 0; i < maxStars; i++) {
      const ang = (i / maxStars) * Math.PI * 2 + (i % 5) * 0.18;
      const ringR = 1.78 + (i % 3) * 0.2;
      starPos[i * 3] = Math.cos(ang) * ringR;
      starPos[i * 3 + 1] = Math.sin(i * 1.7) * 0.42;
      starPos[i * 3 + 2] = Math.sin(ang) * ringR;
    }
    const growthGeo = new THREE.BufferGeometry();
    growthGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    growthGeo.setDrawRange(0, Math.min(maxStars, Math.max(6, stateRef.current.growthCount)));
    const growthMat = new THREE.PointsMaterial({
      map: bokehTex,
      color: new THREE.Color(startTheme.gemB),
      size: 0.18,
      transparent: true,
      opacity: startTheme.isLight ? 0.65 : 0.88,
      depthWrite: false,
      blending: startTheme.isLight ? THREE.NormalBlending : THREE.AdditiveBlending
    });
    const growthStars = new THREE.Points(growthGeo, growthMat);
    growthStars.rotation.x = 0.28;
    root.add(growthStars);

    // Pulse wave ring (no outer clipping shell!)
    const waveGeo = new THREE.TorusGeometry(0.95, 0.018, 16, 112);
    const waveMat = new THREE.MeshBasicMaterial({ color: tmpGemB.clone(), transparent: true, opacity: 0 });
    const waveRing = new THREE.Mesh(waveGeo, waveMat);
    root.add(waveRing);

    const onOrientation = (ev: DeviceOrientationEvent) => {
      stateRef.current.gyroX = Math.max(-0.3, Math.min(0.3, ((ev.gamma ?? 0) / 45) * 0.3));
      stateRef.current.gyroY = Math.max(-0.3, Math.min(0.3, (((ev.beta ?? 45) - 45) / 45) * 0.3));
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
      // Smooth ~45fps idle, crisp 60fps during drag/pulse
      if (!s.dragging && s.pulseEnergy < 0.05 && now - lastRender < 22) {
        raf = requestAnimationFrame(animate);
        return;
      }
      lastRender = now;
      const t = clock.getElapsedTime();
      const tm = getThemeMeta(s.theme);
      const isLight = isLightTheme(s.theme);
      const mt = MOOD_TINTS[s.mood];

      if (s.activeModel !== s.model) {
        root.remove(rig.group);
        rig.dispose();
        rig = buildSculptureRig(s.model, tmpColor, tmpColor2, tmpGemA, tmpGemB, isLight, bokehTex);
        root.add(rig.group);
        s.activeModel = s.model;
        s.swapScale = 0.72;
      }

      // 100% Theme-first color sync (max 12% subtle mood tint)
      tmpColor.set(tm.accentPrimary).lerp(moodTint.set(mt.primary), s.mood === 'inLove' ? 0 : 0.12);
      tmpColor2.set(tm.accentSecondary).lerp(moodTint.set(mt.secondary), s.mood === 'inLove' ? 0 : 0.12);
      tmpGemA.set(tm.gemA);
      tmpGemB.set(tm.gemB);

      hemi.groundColor.lerp(tmpColor2, 0.12);
      fillLight.color.lerp(tmpColor2, 0.12);
      rimLight.color.lerp(tmpGemB, 0.12);
      lightA.color.lerp(tmpColor, 0.14);
      lightB.color.lerp(tmpGemB, 0.14);

      ptsMat.color.lerp(isLight ? tmpColor : tmpGemA, 0.12);
      ptsMat.opacity = isLight ? 0.34 : 0.48;
      ptsMat.blending = isLight ? THREE.NormalBlending : THREE.AdditiveBlending;

      if (!s.dragging) {
        s.yaw += s.velYaw;
        s.velYaw += (0.003 - s.velYaw) * 0.028;
      }
      root.rotation.y += (s.yaw + s.hoverX * 0.32 + s.gyroX - root.rotation.y) * 0.08;
      root.rotation.x += (s.pitch + s.hoverY * 0.2 + s.gyroY - root.rotation.x) * 0.08;

      const lub = Math.pow(Math.max(0, Math.sin(t * 2.55)), 8);
      const dub = Math.pow(Math.max(0, Math.sin(t * 2.55 - 0.52)), 10) * 0.52;
      const heartbeat = lub + dub;

      s.mergedCurrent += (s.mergedTarget - s.mergedCurrent) * 0.06;
      s.swapScale += (1 - s.swapScale) * 0.14;
      rig.group.scale.setScalar(s.swapScale);
      rig.update(
        t,
        heartbeat,
        s.pulseEnergy,
        s.mergedCurrent,
        s.audioLevel,
        s.growthCount,
        tmpColor,
        tmpColor2,
        tmpGemA,
        tmpGemB,
        isLight
      );

      points.rotation.y = t * 0.028;
      growthGeo.setDrawRange(0, Math.min(maxStars, Math.max(6, s.growthCount)));
      growthMat.color.lerp(isLight ? tmpColor : tmpGemB, 0.12);
      growthMat.blending = isLight ? THREE.NormalBlending : THREE.AdditiveBlending;
      growthMat.opacity = isLight ? 0.65 : 0.88;
      growthStars.rotation.y = -t * 0.12;

      if (s.pulseEnergy > 0.01) {
        s.pulseEnergy *= 0.94;
        waveRing.scale.setScalar(1.0 + (1.0 - s.pulseEnergy) * 2.3);
        waveMat.color.lerp(tmpGemB, 0.16);
        waveMat.opacity = s.pulseEnergy * (isLight ? 0.58 : 0.78);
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
      ptsGeo.dispose();
      growthGeo.dispose();
      waveMat.dispose();
      ptsMat.dispose();
      growthMat.dispose();
      bokehTex.dispose();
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
      const g = ctx.createRadialGradient(cx - r * 0.25, cy - r * 0.25, 8, cx, cy, r * 1.45);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.38, tm.accentPrimary);
      g.addColorStop(0.75, tm.accentSecondary);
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
        stateRef.current.velYaw = Math.max(stateRef.current.velYaw, 0.02);
      }}
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        stateRef.current.hoverX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
        stateRef.current.hoverY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
        if (!interactive || !stateRef.current.dragging) return;
        const dx = e.clientX - stateRef.current.lastX;
        const dy = e.clientY - stateRef.current.lastY;
        stateRef.current.yaw += dx * 0.012;
        stateRef.current.pitch = Math.max(-0.65, Math.min(0.65, stateRef.current.pitch + dy * 0.009));
        stateRef.current.velYaw = dx * 0.0014;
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
