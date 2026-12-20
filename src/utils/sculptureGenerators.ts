import type { SceneModelKey } from '../types';

export interface SculptureCloud {
  positions: Float32Array;
  colorMix: Float32Array; // 0 = colorA, 0.5 = colorB, 1.0 = colorC/gold
  sizes: Float32Array;
  phases: Float32Array;
}

/** Deterministic PRNG (Mulberry32) so every sculpture is mathematically crisp & reproducible. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pushPt(
  cloud: SculptureCloud,
  idx: number,
  x: number,
  y: number,
  z: number,
  mix: number,
  size: number,
  phase: number
): number {
  const i3 = idx * 3;
  cloud.positions[i3] = x;
  cloud.positions[i3 + 1] = y;
  cloud.positions[i3 + 2] = z;
  cloud.colorMix[idx] = Math.max(0, Math.min(1, mix));
  cloud.sizes[idx] = size;
  cloud.phases[idx] = phase;
  return idx + 1;
}

function addSegment(
  cloud: SculptureCloud,
  idx: number,
  maxCount: number,
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number,
  steps: number,
  mixA: number,
  mixB: number,
  size: number,
  rng: () => number,
  jitter = 0.008
): number {
  for (let s = 0; s < steps && idx < maxCount; s++) {
    const t = steps <= 1 ? 0 : s / (steps - 1);
    const jx = (rng() - 0.5) * jitter;
    const jy = (rng() - 0.5) * jitter;
    const jz = (rng() - 0.5) * jitter;
    idx = pushPt(
      cloud,
      idx,
      x1 + (x2 - x1) * t + jx,
      y1 + (y2 - y1) * t + jy,
      z1 + (z2 - z1) * t + jz,
      mixA + (mixB - mixA) * t,
      size * (0.85 + rng() * 0.35),
      rng() * Math.PI * 2
    );
  }
  return idx;
}

/* -------------------- 1. CRYSTAL (Brilliant-Cut Diamond + Celestial Astrolabe) -------------------- */
function buildCrystal(count: number): SculptureCloud {
  const rng = mulberry32(104729);
  const cloud: SculptureCloud = {
    positions: new Float32Array(count * 3),
    colorMix: new Float32Array(count),
    sizes: new Float32Array(count),
    phases: new Float32Array(count)
  };
  let i = 0;

  const facets = 16;
  const rTable = 0.42;
  const yTable = 0.58;
  const rStar = 0.62;
  const yStar = 0.36;
  const rGirdle = 0.86;
  const yGirdle = 0.08;
  const yCulet = -0.92;

  const ringPt = (r: number, y: number, a: number): [number, number, number] => [
    Math.cos(a) * r,
    y,
    Math.sin(a) * r
  ];

  // Crisp facet ridge lines (table -> star -> girdle -> culet)
  const edgePts = Math.floor(count * 0.32);
  const perFacet = Math.max(8, Math.floor(edgePts / (facets * 5)));
  for (let f = 0; f < facets; f++) {
    const a0 = (f / facets) * Math.PI * 2;
    const aMid = ((f + 0.5) / facets) * Math.PI * 2;
    const a1 = ((f + 1) / facets) * Math.PI * 2;

    const t0 = ringPt(rTable, yTable, a0);
    const t1 = ringPt(rTable, yTable, a1);
    const s0 = ringPt(rStar, yStar, aMid);
    const g0 = ringPt(rGirdle, yGirdle, a0);
    const g1 = ringPt(rGirdle, yGirdle, a1);
    const gm = ringPt(rGirdle, yGirdle, aMid);

    i = addSegment(cloud, i, count, t0[0], t0[1], t0[2], t1[0], t1[1], t1[2], perFacet, 0.9, 1.0, 1.15, rng, 0.005);
    i = addSegment(cloud, i, count, t0[0], t0[1], t0[2], s0[0], s0[1], s0[2], perFacet, 0.95, 0.45, 1.05, rng, 0.005);
    i = addSegment(cloud, i, count, s0[0], s0[1], s0[2], g0[0], g0[1], g0[2], perFacet, 0.45, 0.1, 1.0, rng, 0.005);
    i = addSegment(cloud, i, count, g0[0], g0[1], g0[2], g1[0], g1[1], g1[2], perFacet, 0.15, 0.85, 1.15, rng, 0.005);
    i = addSegment(cloud, i, count, g0[0], g0[1], g0[2], 0, yCulet, 0, Math.floor(perFacet * 1.4), 0.1, 0.92, 1.0, rng, 0.005);
    i = addSegment(cloud, i, count, gm[0], gm[1], gm[2], 0, yCulet * 0.99, 0, perFacet, 0.35, 0.95, 0.85, rng, 0.008);
  }

  // Facet surface shimmer cloud (crown + pavilion faces)
  const faceEnd = Math.floor(count * 0.56);
  while (i < faceEnd) {
    const f = Math.floor(rng() * facets);
    const a = (f + rng()) * ((Math.PI * 2) / facets);
    const part = rng();
    if (part < 0.2) {
      // Table cap
      const r = Math.sqrt(rng()) * rTable;
      i = pushPt(cloud, i, Math.cos(a) * r, yTable + (rng() - 0.5) * 0.012, Math.sin(a) * r, 0.85 + rng() * 0.15, 0.72 + rng() * 0.65, rng() * Math.PI * 2);
    } else if (part < 0.5) {
      // Crown slope
      const t = rng();
      const r = rTable + (rGirdle - rTable) * t;
      const y = yTable + (yGirdle - yTable) * t;
      i = pushPt(cloud, i, Math.cos(a) * r, y, Math.sin(a) * r, 0.15 + t * 0.55, 0.65 + rng() * 0.7, rng() * Math.PI * 2);
    } else {
      // Pavilion cone
      const t = rng();
      const r = rGirdle * (1 - t);
      const y = yGirdle + (yCulet - yGirdle) * t;
      i = pushPt(cloud, i, Math.cos(a) * r, y, Math.sin(a) * r, rng() * 0.7, 0.6 + rng() * 0.75, rng() * Math.PI * 2);
    }
  }

  // Dual inclined precision Celestial Astrolabe rings with 72 degree ticks
  const ringConfigs = [
    { r: 1.44, tiltX: 1.08, tiltZ: 0.34, mix: 0.92, countShare: 0.17 },
    { r: 1.66, tiltX: -0.92, tiltZ: -0.42, mix: 0.52, countShare: 0.14 }
  ];
  for (const rc of ringConfigs) {
    const segs = Math.floor(count * rc.countShare);
    const cosX = Math.cos(rc.tiltX), sinX = Math.sin(rc.tiltX);
    const cosZ = Math.cos(rc.tiltZ), sinZ = Math.sin(rc.tiltZ);
    for (let k = 0; k < segs && i < count; k++) {
      const a = (k / segs) * Math.PI * 2;
      const isTick = k % Math.floor(segs / 72) === 0;
      const rad = rc.r + (isTick ? (rng() - 0.5) * 0.08 : (rng() - 0.5) * 0.018);
      let x = Math.cos(a) * rad;
      let y = (rng() - 0.5) * 0.015;
      let z = Math.sin(a) * rad;
      // Rotate X then Z
      const y1 = y * cosX - z * sinX;
      const z1 = y * sinX + z * cosX;
      const x2 = x * cosZ - y1 * sinZ;
      const y2 = x * sinZ + y1 * cosZ;
      i = pushPt(cloud, i, x2, y2, z1, isTick ? 1.0 : rc.mix + (rng() - 0.5) * 0.15, isTick ? 1.55 : 0.78 + rng() * 0.4, rng() * Math.PI * 2);
    }
  }

  // Remaining ambient inner caustic sparkle + orbiting diamond dust
  while (i < count) {
    if (rng() < 0.45) {
      const r = Math.pow(rng(), 0.65) * 0.36;
      const th = rng() * Math.PI * 2;
      const ph = Math.acos(2 * rng() - 1);
      i = pushPt(
        cloud,
        i,
        r * Math.sin(ph) * Math.cos(th),
        r * Math.cos(ph) + 0.05,
        r * Math.sin(ph) * Math.sin(th),
        0.95,
        0.9 + rng() * 1.1,
        rng() * Math.PI * 2
      );
    } else {
      const r = 1.15 + rng() * 0.62;
      const th = rng() * Math.PI * 2;
      const ph = Math.acos(2 * rng() - 1);
      i = pushPt(
        cloud,
        i,
        r * Math.sin(ph) * Math.cos(th),
        r * Math.cos(ph) * 0.78,
        r * Math.sin(ph) * Math.sin(th),
        rng(),
        0.55 + rng() * 0.7,
        rng() * Math.PI * 2
      );
    }
  }

  return cloud;
}

/* -------------------- 2. HEART (Volumetric Silk-Lace Sculpted Heart) -------------------- */
function buildHeart(count: number): SculptureCloud {
  const rng = mulberry32(202611);
  const cloud: SculptureCloud = {
    positions: new Float32Array(count * 3),
    colorMix: new Float32Array(count),
    sizes: new Float32Array(count),
    phases: new Float32Array(count)
  };
  let i = 0;

  const heartOutline = (u: number): [number, number] => {
    const x = 16 * Math.pow(Math.sin(u), 3);
    const y = 13 * Math.cos(u) - 5 * Math.cos(2 * u) - 2 * Math.cos(3 * u) - Math.cos(4 * u);
    return [x * 0.088, (y + 1.8) * 0.088];
  };

  // Sculpted 3D silk surface shell (layered contour ribs + pillowed thickness)
  const shellEnd = Math.floor(count * 0.68);
  while (i < shellEnd) {
    const u = rng() * Math.PI * 2;
    const v = Math.acos(2 * rng() - 1); // polar thickness parameter
    const scaleXY = Math.sin(v);
    const [hx, hy] = heartOutline(u);
    const depthProfile = 0.56 * (0.45 + 0.55 * Math.pow(scaleXY, 0.7));
    const z = Math.cos(v) * depthProfile * (1 - Math.abs(Math.cos(u * 0.5)) * 0.16);
    const x = hx * (0.28 + 0.72 * scaleXY);
    const y = hy * (0.28 + 0.72 * scaleXY);
    // Subtle silk-lace density highlight along outer rim
    const mix = 0.12 + 0.55 * (1 - scaleXY) + 0.25 * (0.5 + 0.5 * Math.sin(u * 6 + v * 3));
    i = pushPt(cloud, i, x, y, z, mix, 0.72 + rng() * 0.62, rng() * Math.PI * 2);
  }

  // Crisp glowing outer filigree silk-lace ribbons
  const ribbons = 12;
  const ribbonEnd = Math.floor(count * 0.85);
  const perRib = Math.floor((ribbonEnd - i) / ribbons);
  for (let r = 0; r < ribbons; r++) {
    const zSign = r % 2 === 0 ? 1 : -1;
    const f = 0.55 + (r / ribbons) * 0.48;
    for (let k = 0; k < perRib && i < ribbonEnd; k++) {
      const u = (k / perRib) * Math.PI * 2;
      const [hx, hy] = heartOutline(u);
      const z = zSign * Math.sqrt(Math.max(0.01, 1 - f * f)) * 0.52;
      i = pushPt(cloud, i, hx * f, hy * f, z, 0.72 + (r % 3) * 0.12, 0.95 + rng() * 0.45, u);
    }
  }

  // Twin delicate tilted orbital halo ribbons wrapping around the heart
  while (i < count) {
    const band = rng() < 0.5 ? 0 : 1;
    const a = rng() * Math.PI * 2;
    const rad = (band === 0 ? 1.56 : 1.72) + (rng() - 0.5) * 0.05;
    const tilt = band === 0 ? 0.52 : -0.62;
    const x = Math.cos(a) * rad;
    const y0 = Math.sin(a * 2) * 0.1 + (rng() - 0.5) * 0.025;
    const z0 = Math.sin(a) * rad;
    const y = y0 * Math.cos(tilt) - z0 * Math.sin(tilt);
    const z = y0 * Math.sin(tilt) + z0 * Math.cos(tilt);
    i = pushPt(cloud, i, x, y, z, band === 0 ? 0.92 : 0.48, 0.7 + rng() * 0.95, rng() * Math.PI * 2);
  }

  return cloud;
}

/* -------------------- 3. GALAXY (Astrophysical 4-Arm Logarithmic Spiral) -------------------- */
function buildGalaxy(count: number): SculptureCloud {
  const rng = mulberry32(314159);
  const cloud: SculptureCloud = {
    positions: new Float32Array(count * 3),
    colorMix: new Float32Array(count),
    sizes: new Float32Array(count),
    phases: new Float32Array(count)
  };
  let i = 0;

  const arms = 4;
  const maxR = 1.82;
  const tiltX = 0.58;
  const tiltZ = -0.22;
  const cx = Math.cos(tiltX), sx = Math.sin(tiltX);
  const cz = Math.cos(tiltZ), sz = Math.sin(tiltZ);

  const rotateTilt = (x: number, y: number, z: number): [number, number, number] => {
    const y1 = y * cx - z * sx;
    const z1 = y * sx + z * cx;
    return [x * cz - y1 * sz, x * sz + y1 * cz, z1];
  };

  // Dense luminous galactic core bulge (22%)
  const coreEnd = Math.floor(count * 0.22);
  while (i < coreEnd) {
    const r = Math.pow(rng(), 2.2) * 0.46;
    const th = rng() * Math.PI * 2;
    const ph = Math.acos(2 * rng() - 1);
    const [x, y, z] = rotateTilt(r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph) * 0.42, r * Math.sin(ph) * Math.sin(th));
    i = pushPt(cloud, i, x, y, z, 0.82 + (1 - r / 0.46) * 0.18, 1.0 + rng() * 1.15, rng() * Math.PI * 2);
  }

  // 4 logarithmic spiral arms with star-forming clusters (66%)
  const armEnd = Math.floor(count * 0.88);
  while (i < armEnd) {
    const arm = Math.floor(rng() * arms);
    const t = Math.pow(rng(), 0.78);
    const r = 0.14 + t * (maxR - 0.14);
    const twist = r * 2.85;
    const baseAngle = (arm * Math.PI * 2) / arms + twist;
    // Gaussian-like spread wider near rim
    const spread = ((rng() + rng() + rng()) / 3 - 0.5) * (0.38 + t * 0.82);
    const angle = baseAngle + spread;
    const thickness = ((rng() + rng()) * 0.5 - 0.5) * (0.28 * (1 - t * 0.78));
    const [x, y, z] = rotateTilt(Math.cos(angle) * r, thickness, Math.sin(angle) * r);
    const hotCluster = rng() > 0.92;
    const mix = hotCluster ? 0.98 : Math.max(0, Math.min(0.92, t * 0.75 + Math.abs(spread) * 0.4));
    i = pushPt(cloud, i, x, y, z, mix, hotCluster ? 1.7 + rng() * 0.7 : 0.58 + rng() * 0.75, rng() * Math.PI * 2);
  }

  // Outer globular halo stars (12%)
  while (i < count) {
    const r = 0.8 + rng() * 1.02;
    const th = rng() * Math.PI * 2;
    const ph = Math.acos(2 * rng() - 1);
    i = pushPt(cloud, i, r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph) * 0.58, r * Math.sin(ph) * Math.sin(th), rng(), 0.45 + rng() * 0.8, rng() * Math.PI * 2);
  }

  return cloud;
}

/* -------------------- 4. PLANET (Banded Saturn + 8k Cassini Ring System) -------------------- */
function buildPlanet(count: number): SculptureCloud {
  const rng = mulberry32(424242);
  const cloud: SculptureCloud = {
    positions: new Float32Array(count * 3),
    colorMix: new Float32Array(count),
    sizes: new Float32Array(count),
    phases: new Float32Array(count)
  };
  let i = 0;

  const tiltX = 0.44;
  const tiltZ = -0.24;
  const cx = Math.cos(tiltX), sx = Math.sin(tiltX);
  const cz = Math.cos(tiltZ), sz = Math.sin(tiltZ);
  const rot = (x: number, y: number, z: number): [number, number, number] => {
    const y1 = y * cx - z * sx;
    const z1 = y * sx + z * cx;
    return [x * cz - y1 * sz, x * sz + y1 * cz, z1];
  };

  // Banded oblate atmospheric sphere (45%)
  const sphereEnd = Math.floor(count * 0.45);
  const radius = 0.72;
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let k = 0; k < sphereEnd && i < sphereEnd; k++) {
    const yNorm = 1 - (k / Math.max(1, sphereEnd - 1)) * 2;
    const rSlice = Math.sqrt(Math.max(0, 1 - yNorm * yNorm));
    const theta = goldenAngle * k;
    const swirl = Math.sin(yNorm * 14.0 + Math.cos(theta * 2) * 0.5) * 0.5 + 0.5;
    const px = Math.cos(theta) * rSlice * radius;
    const py = yNorm * radius * 0.91; // authentic Saturn oblateness
    const pz = Math.sin(theta) * rSlice * radius;
    const [x, y, z] = rot(px, py, pz);
    i = pushPt(cloud, i, x, y, z, 0.1 + swirl * 0.65, 0.68 + rng() * 0.48, theta);
  }

  // Crisp multi-band crystalline Ring System with distinct Cassini Division gap (50%)
  const ringEnd = Math.floor(count * 0.95);
  while (i < ringEnd) {
    const band = rng();
    let r = 1.02;
    let mix = 0.85;
    if (band < 0.14) {
      // C Ring (inner faint crepe ring)
      r = 0.94 + rng() * 0.14;
      mix = 0.3;
    } else if (band < 0.62) {
      // B Ring (brightest, densest main ring)
      r = 1.09 + rng() * 0.36;
      mix = 0.72 + Math.sin(r * 42) * 0.16;
    } else if (band < 0.96) {
      // Skip Cassini Division [1.45 .. 1.54]!
      r = 1.54 + rng() * 0.28;
      // Thin Encke gap near 1.75
      if (r > 1.74 && r < 1.77) r += 0.04;
      mix = 0.52 + Math.cos(r * 35) * 0.22;
    } else {
      // Outer F shepherd ring
      r = 1.86 + (rng() - 0.5) * 0.02;
      mix = 0.98;
    }
    const a = rng() * Math.PI * 2;
    const yOff = (rng() - 0.5) * 0.022;
    const [x, y, z] = rot(Math.cos(a) * r, yOff, Math.sin(a) * r);
    i = pushPt(cloud, i, x, y, z, mix, 0.55 + rng() * 0.68, a);
  }

  // 2 Shepherd Moons (Titan & Enceladus)
  const moons: Array<[number, number, number, number, number]> = [
    [1.62, 0.22, 0.68, 0.1, 0.95],
    [-1.42, -0.18, -0.82, 0.075, 0.55]
  ];
  while (i < count) {
    const m = moons[rng() < 0.6 ? 0 : 1];
    const r = Math.pow(rng(), 0.45) * m[3];
    const th = rng() * Math.PI * 2;
    const ph = Math.acos(2 * rng() - 1);
    const [x, y, z] = rot(m[0] + r * Math.sin(ph) * Math.cos(th), m[1] + r * Math.cos(ph), m[2] + r * Math.sin(ph) * Math.sin(th));
    i = pushPt(cloud, i, x, y, z, m[4], 0.8 + rng() * 0.6, rng() * Math.PI * 2);
  }

  return cloud;
}

/* -------------------- 5. LOTUS (Sacred 4-Tier 36-Petal Botanical Blossom) -------------------- */
function buildLotus(count: number): SculptureCloud {
  const rng = mulberry32(551122);
  const cloud: SculptureCloud = {
    positions: new Float32Array(count * 3),
    colorMix: new Float32Array(count),
    sizes: new Float32Array(count),
    phases: new Float32Array(count)
  };
  let i = 0;

  const tiers = [
    { petals: 6, len: 0.72, width: 0.28, tilt: 0.36, offset: 0, mixBase: 0.65, share: 0.14 },
    { petals: 8, len: 0.95, width: 0.34, tilt: 0.68, offset: Math.PI / 8, mixBase: 0.35, share: 0.2 },
    { petals: 10, len: 1.18, width: 0.39, tilt: 0.98, offset: Math.PI / 10, mixBase: 0.18, share: 0.24 },
    { petals: 12, len: 1.38, width: 0.43, tilt: 1.24, offset: Math.PI / 12, mixBase: 0.06, share: 0.24 }
  ];

  for (const tier of tiers) {
    const budget = Math.floor(count * tier.share);
    const perPetal = Math.max(18, Math.floor(budget / tier.petals));
    const cosT = Math.cos(tier.tilt);
    const sinT = Math.sin(tier.tilt);

    for (let p = 0; p < tier.petals; p++) {
      const ang = (p / tier.petals) * Math.PI * 2 + tier.offset;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);

      for (let k = 0; k < perPetal && i < count; k++) {
        // Bias extra density along petal outline & central vein for hyper-sharp botanical definition
        const edgeBias = rng();
        const v = Math.pow(rng(), 0.88);
        const s = edgeBias < 0.38 ? (rng() < 0.5 ? -1 : 1) * (0.9 + rng() * 0.1) : edgeBias < 0.5 ? (rng() - 0.5) * 0.08 : rng() * 2 - 1;
        const halfW = tier.width * Math.sin(Math.pow(v, 0.72) * Math.PI) * (0.38 + 0.62 * Math.sin(v * Math.PI * 0.88));
        const px = s * halfW;
        const py = v * tier.len;
        // Organic cupping + upturned pointed tip
        const arch = Math.sin(v * Math.PI * 0.82) * 0.22 - Math.pow(v, 2.2) * 0.14;
        const cup = (1 - s * s) * -0.15 * Math.sin(v * Math.PI);
        const pz = arch + cup;

        // Tilt outward from center
        const ty = py * cosT - pz * sinT - 0.28;
        const tz = py * sinT + pz * cosT;
        const x = px * cosA - tz * sinA;
        const z = px * sinA + tz * cosA;
        const isEdge = Math.abs(s) > 0.88;
        const mix = isEdge ? Math.min(1, tier.mixBase + 0.58) : tier.mixBase + v * 0.28;
        i = pushPt(cloud, i, x, ty, z, mix, isEdge ? 1.05 + rng() * 0.35 : 0.62 + rng() * 0.5, ang + v);
      }
    }
  }

  // Luminous golden stamen crown (8%)
  const stamenEnd = Math.floor(count * 0.9);
  while (i < stamenEnd) {
    const a = rng() * Math.PI * 2;
    const h = rng();
    const r = 0.14 + Math.pow(h, 0.8) * 0.18;
    const y = -0.18 + h * 0.38;
    i = pushPt(cloud, i, Math.cos(a) * r, y, Math.sin(a) * r, 0.92 + rng() * 0.08, 0.95 + rng() * 0.85, a);
  }

  // Concentric shimmering water ripples beneath the lotus (10%)
  while (i < count) {
    const ring = 1 + Math.floor(rng() * 4);
    const r = 0.72 + ring * 0.28 + (rng() - 0.5) * 0.035;
    const a = rng() * Math.PI * 2;
    i = pushPt(cloud, i, Math.cos(a) * r, -0.44 + (rng() - 0.5) * 0.015, Math.sin(a) * r, 0.45 + (ring % 2) * 0.35, 0.6 + rng() * 0.55, a);
  }

  return cloud;
}

/* -------------------- 6. PRISM (Twisted Möbius Infinity Filament Ribbon) -------------------- */
function buildPrism(count: number): SculptureCloud {
  const rng = mulberry32(667788);
  const cloud: SculptureCloud = {
    positions: new Float32Array(count * 3),
    colorMix: new Float32Array(count),
    sizes: new Float32Array(count),
    phases: new Float32Array(count)
  };
  let i = 0;

  const strands = 24;
  const ribbonEnd = Math.floor(count * 0.88);
  const perStrand = Math.floor(ribbonEnd / strands);

  for (let s = 0; s < strands; s++) {
    const offsetV = (s / (strands - 1)) * 2 - 1; // -1..1 across ribbon width
    const isBorder = s === 0 || s === strands - 1 || s === Math.floor(strands / 2);
    for (let k = 0; k < perStrand && i < ribbonEnd; k++) {
      const t = (k / perStrand) * Math.PI * 2;
      const denom = 1 + Math.sin(t) * Math.sin(t) * 0.42;
      const cx = (1.42 * Math.cos(t)) / denom;
      const cy = (0.76 * Math.sin(t) * Math.cos(t)) / denom;
      const cz = 0.48 * Math.sin(t);

      // Twist angle along ribbon (Möbius half-twist * 3)
      const twist = t * 1.5;
      const w = 0.25 * offsetV;
      const nx = Math.cos(twist) * w * 0.55;
      const ny = Math.sin(twist) * w;
      const nz = Math.cos(twist) * w * 0.85;

      const mix = isBorder ? 0.96 : 0.1 + 0.78 * (0.5 + 0.5 * Math.sin(t * 2 + offsetV * 1.6));
      i = pushPt(cloud, i, cx + nx, cy + ny, cz + nz, mix, isBorder ? 1.18 + rng() * 0.35 : 0.65 + rng() * 0.5, t);
    }
  }

  // Orbiting prismatic dust trail
  while (i < count) {
    const a = rng() * Math.PI * 2;
    const r = 1.2 + rng() * 0.62;
    const y = (rng() - 0.5) * 0.95;
    i = pushPt(cloud, i, Math.cos(a) * r, y, Math.sin(a) * r * 0.85, rng(), 0.55 + rng() * 0.9, a);
  }

  return cloud;
}

/* -------------------- 7. SANCTUARY (Recursive 3D Fractal Bonsai Sakura Island) -------------------- */
function buildSanctuary(count: number): SculptureCloud {
  const rng = mulberry32(998877);
  const cloud: SculptureCloud = {
    positions: new Float32Array(count * 3),
    colorMix: new Float32Array(count),
    sizes: new Float32Array(count),
    phases: new Float32Array(count)
  };
  let i = 0;

  // Recursive organic bonsai limb tips for dense cherry-blossom canopy clusters
  const tips: Array<[number, number, number]> = [];
  const treeEnd = Math.floor(count * 0.28);

  const growBranch = (
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    dz: number,
    len: number,
    depth: number,
    thickness: number
  ) => {
    const segs = Math.max(10, Math.floor((treeEnd / 42) * (len / 0.55)));
    let px = x, py = y, pz = z;
    const curveX = (rng() - 0.5) * 0.14;
    const curveZ = (rng() - 0.5) * 0.14;

    for (let s = 0; s < segs && i < treeEnd; s++) {
      const t = s / segs;
      const nx = x + (dx * len + curveX * t) * t;
      const ny = y + dy * len * t + Math.sin(t * Math.PI) * 0.04;
      const nz = z + (dz * len + curveZ * t) * t;
      const r = thickness * (1 - t * 0.45);
      const a = rng() * Math.PI * 2;
      i = pushPt(cloud, i, nx + Math.cos(a) * r, ny, nz + Math.sin(a) * r, 0.85 + rng() * 0.15, 0.88 + rng() * 0.4, a);
      px = nx; py = ny; pz = nz;
    }

    if (depth <= 0) {
      tips.push([px, py, pz]);
      return;
    }

    const children = depth === 3 ? 3 : 2;
    for (let c = 0; c < children; c++) {
      const spreadA = (c / children) * Math.PI * 2 + rng() * 1.1;
      const ndx = dx * 0.52 + Math.cos(spreadA) * 0.68;
      const ndy = Math.max(0.28, dy * 0.62 + (rng() - 0.25) * 0.25);
      const ndz = dz * 0.52 + Math.sin(spreadA) * 0.68;
      const norm = Math.hypot(ndx, ndy, ndz) || 1;
      growBranch(px, py, pz, ndx / norm, ndy / norm, ndz / norm, len * (0.68 + rng() * 0.14), depth - 1, thickness * 0.58);
    }
  };

  // Start gnarled bonsai trunk slightly offset for sculptural composition
  growBranch(-0.1, -0.52, 0.04, 0.18, 0.96, -0.08, 0.68, 3, 0.11);

  // Lush Sakura Blossom Cloud around every branch tip (46% of total particles!)
  const canopyEnd = Math.floor(count * 0.74);
  while (i < canopyEnd) {
    const tip = tips[Math.floor(rng() * Math.max(1, tips.length))] || [0, 0.5, 0];
    const r = Math.pow(rng(), 0.55) * (0.24 + rng() * 0.14);
    const th = rng() * Math.PI * 2;
    const ph = Math.acos(2 * rng() - 1);
    const x = tip[0] + r * Math.sin(ph) * Math.cos(th) * 1.25;
    const y = tip[1] + r * Math.cos(ph) * 0.78 + 0.06;
    const z = tip[2] + r * Math.sin(ph) * Math.sin(th) * 1.18;
    const mix = 0.05 + rng() * 0.62;
    i = pushPt(cloud, i, x, y, z, mix, 0.75 + rng() * 0.92, rng() * Math.PI * 2);
  }

  // Terraced Floating Crystal Island & Mirror Pond (20%)
  const islandEnd = Math.floor(count * 0.94);
  while (i < islandEnd) {
    const part = rng();
    if (part < 0.45) {
      // Glowing water pond / upper terrace disc
      const r = Math.sqrt(rng()) * 1.38;
      const a = rng() * Math.PI * 2;
      const ripple = Math.sin(r * 16) * 0.012;
      const mix = r > 1.24 ? 0.92 : 0.48 + (r / 1.38) * 0.3;
      i = pushPt(cloud, i, Math.cos(a) * r, -0.54 + ripple, Math.sin(a) * r, mix, r > 1.24 ? 1.05 : 0.6 + rng() * 0.45, a);
    } else {
      // Sculpted tapering rocky under-island crystal hull
      const t = Math.pow(rng(), 0.7);
      const a = rng() * Math.PI * 2;
      const crag = 0.86 + 0.14 * Math.sin(a * 7 + t * 8) * Math.cos(a * 4);
      const r = (1 - t) * 1.36 * crag;
      const y = -0.54 - t * 0.68;
      i = pushPt(cloud, i, Math.cos(a) * r, y, Math.sin(a) * r, 0.32 + t * 0.55, 0.62 + rng() * 0.48, a);
    }
  }

  // Falling drifting Sakura petals & warm floating lantern fireflies (6%)
  while (i < count) {
    const a = rng() * Math.PI * 2;
    const r = 0.35 + rng() * 1.32;
    const y = -0.45 + rng() * 1.45;
    i = pushPt(cloud, i, Math.cos(a) * r, y, Math.sin(a) * r, rng() < 0.45 ? 0.98 : rng() * 0.45, 1.05 + rng() * 1.25, rng() * Math.PI * 2);
  }

  return cloud;
}

const CACHE = new Map<string, SculptureCloud>();

export function getSculptureCloud(model: SceneModelKey, count: number): SculptureCloud {
  const key = `${model}_${count}`;
  const cached = CACHE.get(key);
  if (cached) return cached;

  let built: SculptureCloud;
  switch (model) {
    case 'heart':
      built = buildHeart(count);
      break;
    case 'galaxy':
      built = buildGalaxy(count);
      break;
    case 'planet':
      built = buildPlanet(count);
      break;
    case 'lotus':
      built = buildLotus(count);
      break;
    case 'prism':
      built = buildPrism(count);
      break;
    case 'sanctuary':
      built = buildSanctuary(count);
      break;
    case 'crystal':
    default:
      built = buildCrystal(count);
      break;
  }

  CACHE.set(key, built);
  return built;
}
