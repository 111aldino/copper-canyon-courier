/* Copper Canyon Courier — the world: a copper-red canyon, a turquoise river,
   the mining town of Copper Flats, its dirt strip, mail rings and balloons.
   Everything is deterministic: the same canyon on every flight, no assets. */
'use strict';

const CourierWorld = (() => {
  const TAU = Math.PI * 2;

  /* ---------- deterministic value noise ---------- */
  function hash2(ix, iz) {
    let h = (ix * 374761393 + iz * 668265263) | 0;
    h = (h ^ (h >> 13)) | 0;
    h = Math.imul(h, 1274126177);
    return ((h ^ (h >> 16)) >>> 0) / 4294967295;
  }
  function smoothNoise(x, z, cell) {
    const gx = x / cell, gz = z / cell;
    const ix = Math.floor(gx), iz = Math.floor(gz);
    const fx = gx - ix, fz = gz - iz;
    const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
    const a = hash2(ix, iz), b = hash2(ix + 1, iz);
    const c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
    return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
  }
  const clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = (a, b, v) => {
    const t = clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };

  /* ---------- geography ---------- */
  // The river snakes north; the canyon is carved around it.
  function riverCenterX(z) {
    return 270 * Math.sin(z * 0.00105) + 130 * Math.sin(z * 0.00037 + 1.7);
  }

  const TOWN = { x: 640, z: 1650, radius: 430, groundY: 116, name: 'Copper Flats' };
  const STRIP = {
    x: 980, z: 2450, groundY: 116, length: 560, width: 84,
    heading: 0, // runs due north, threshold at the south end
    name: 'Copper Flats dirt strip',
  };
  const DROP_TARGET = { x: TOWN.x - 40, z: TOWN.z + 30, radius: 95 };

  // Flat-topped buttes standing off the canyon rim.
  const BUTTES = [
    { x: -1250, z: -900, r: 520, h: 150 }, { x: 1350, z: -500, r: 620, h: 185 },
    { x: -1500, z: 700, r: 700, h: 205 }, { x: 1600, z: 1050, r: 560, h: 160 },
    { x: -1100, z: 2300, r: 640, h: 190 }, { x: 2150, z: 3450, r: 760, h: 215 },
    { x: -1750, z: -2300, r: 800, h: 225 }, { x: 1500, z: -2100, r: 680, h: 195 },
    { x: 300, z: 3900, r: 900, h: 240 }, { x: -500, z: -3900, r: 950, h: 250 },
  ];

  function terrainHeight(x, z) {
    const riverX = riverCenterX(z);
    const distRiver = Math.abs(x - riverX);
    // High desert plateau with rolling relief.
    let h = 128
      + (smoothNoise(x, z, 900) - 0.5) * 56
      + (smoothNoise(x + 4000, z - 2500, 340) - 0.5) * 30
      + (smoothNoise(x - 900, z + 7000, 130) - 0.5) * 10;
    // Buttes: steep sides, flat tops.
    for (const b of BUTTES) {
      const d = Math.hypot(x - b.x, z - b.z);
      if (d < b.r * 1.35) {
        const t = smoothstep(b.r * 1.18, b.r * 0.72, d);
        h = Math.max(h, lerp(h, 128 + b.h, t));
      }
    }
    // Carve the canyon: a wide U with terraced strata benches.
    const carve = Math.exp(-Math.pow(distRiver / 330, 2));
    const floor = 2 + (smoothNoise(x, z, 260) - 0.5) * 7;
    let canyon = lerp(h, floor, Math.pow(carve, 0.82));
    if (carve > 0.03 && carve < 0.97) {
      const bench = 17; // strata bench height in metres
      const terraced = Math.floor(canyon / bench) * bench + bench * 0.5;
      canyon = lerp(canyon, terraced, 0.38 * Math.sin(carve * Math.PI));
    }
    h = canyon;
    // Copper Flats and its strip sit on a graded bench above the rim.
    const distTown = Math.hypot(x - TOWN.x, z - TOWN.z);
    h = lerp(TOWN.groundY, h, smoothstep(TOWN.radius * 0.72, TOWN.radius * 1.25, distTown));
    const stripDX = Math.abs(x - STRIP.x), stripDZ = Math.abs(z - STRIP.z);
    const stripBlend = smoothstep(STRIP.width * 4.4, STRIP.width * 0.9, stripDX)
      * smoothstep(STRIP.length * 0.78, STRIP.length * 0.52, stripDZ);
    h = lerp(h, STRIP.groundY, stripBlend);
    return h;
  }

  function groundSlope(x, z) {
    const e = 14;
    const dx = terrainHeight(x + e, z) - terrainHeight(x - e, z);
    const dz = terrainHeight(x, z + e) - terrainHeight(x, z - e);
    return Math.hypot(dx, dz) / (2 * e);
  }

  /* ---------- terrain colour: strata bands, scrub, river ---------- */
  const STRATA = [
    [196, 96, 52], [168, 66, 38], [214, 128, 70], [146, 52, 32],
    [226, 156, 92], [178, 84, 46], [204, 112, 62], [158, 60, 36],
  ];
  function terrainColor(x, z, h, slope) {
    const distRiver = Math.abs(x - riverCenterX(z));
    // Turquoise river ribbon on the canyon floor.
    if (h < 14 && distRiver < 40) {
      const sparkle = hash2(Math.floor(x / 26), Math.floor(z / 26));
      return sparkle > 0.82 ? [122, 222, 206] : [34, 158, 166];
    }
    if (h < 16 && distRiver < 74) return [222, 178, 116]; // pale sand bar
    const band = Math.abs(Math.floor(h / 17)) % STRATA.length;
    let [r, g, b] = STRATA[band];
    if (h > 118 && slope < 0.24) { // plateau desert with scrub speckle
      const scrub = smoothNoise(x + 777, z - 333, 90);
      r = 198; g = 122; b = 66;
      if (scrub > 0.62) { r = 150; g = 108; b = 58; }
      if (scrub > 0.78) { r = 112; g = 116; b = 62; }
    }
    if (slope > 0.85) { r *= 0.82; g *= 0.78; b *= 0.8; } // shadowed cliff faces
    const grain = 0.94 + hash2(Math.floor(x / 55), Math.floor(z / 55)) * 0.12;
    return [Math.min(255, r * grain), Math.min(255, g * grain), Math.min(255, b * grain)];
  }

  /* ---------- the mail route: seven gold rings down the canyon ---------- */
  function buildMailRings() {
    const ringSpecs = [
      { z: -1500, y: 92, r: 46 }, { z: -1050, y: 74, r: 44 },
      { z: -620, y: 96, r: 42 }, { z: -180, y: 66, r: 40 },
      { z: 260, y: 88, r: 40 }, { z: 700, y: 70, r: 38 },
      { z: 1120, y: 98, r: 44 },
    ];
    return ringSpecs.map((s, i) => {
      const x = riverCenterX(s.z);
      const aheadX = riverCenterX(s.z + 120);
      return {
        index: i, x, y: s.y, z: s.z, radius: s.r,
        heading: Math.atan2(aheadX - x, 120), // face along the river's bend
        passed: false, missedFlash: 0,
      };
    });
  }

  /* ---------- town buildings, water tower, mine headframe ---------- */
  function buildTownBuildings() {
    const buildings = [];
    const palette = [
      ['#e8d3ac', '#9c4a2a'], ['#dfc39a', '#7d3b26'], ['#f0e0bc', '#a85a30'],
      ['#d9b98c', '#8a4426'], ['#e6cfae', '#6e4630'], ['#efd9ae', '#b0522c'],
    ];
    let seed = 12345;
    const rand = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    // Two streets of false-front mining buildings.
    for (let street = 0; street < 2; street++) {
      for (let i = 0; i < 9; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const along = -260 + Math.floor(i / 2) * 118 + rand() * 26;
        const bx = TOWN.x + street * 190 - 95 + side * (64 + rand() * 20);
        const bz = TOWN.z + along;
        const [wall, roof] = palette[Math.floor(rand() * palette.length)];
        buildings.push({
          x: bx, z: bz, w: 34 + rand() * 22, d: 30 + rand() * 20,
          h: 17 + rand() * 20, wall, roof, yaw: (rand() - 0.5) * 0.14,
          falseFront: rand() > 0.35,
        });
      }
    }
    // A few houses scattered on the bench.
    for (let i = 0; i < 14; i++) {
      const a = rand() * TAU, rr = 250 + rand() * 190;
      const [wall, roof] = palette[Math.floor(rand() * palette.length)];
      buildings.push({
        x: TOWN.x + Math.cos(a) * rr, z: TOWN.z + Math.sin(a) * rr,
        w: 24 + rand() * 16, d: 22 + rand() * 14, h: 13 + rand() * 9,
        wall, roof, yaw: rand() * TAU, falseFront: false,
      });
    }
    return buildings;
  }

  /* ---------- saguaro cacti + scrub rocks (deterministic scatter) ---------- */
  function buildCacti() {
    const cacti = [];
    for (let i = 0; i < 900; i++) {
      const x = (hash2(i, 41) - 0.5) * 5200;
      const z = (hash2(i, 97) - 0.5) * 6800;
      const h = terrainHeight(x, z);
      const distRiver = Math.abs(x - riverCenterX(z));
      if (h < 40 || h > 240 || distRiver < 210) continue;
      if (Math.hypot(x - TOWN.x, z - TOWN.z) < 330) continue;
      if (Math.abs(x - STRIP.x) < 130 && Math.abs(z - STRIP.z) < 420) continue;
      cacti.push({ x, z, y: h, size: 7 + hash2(i, 7) * 7, arms: hash2(i, 13) > 0.3 });
      if (cacti.length >= 260) break;
    }
    return cacti;
  }

  /* ---------- hot-air balloons drifting over the canyon ---------- */
  function buildBalloons() {
    const schemes = [
      ['#c93b2e', '#f4e3c1'], ['#1f7a8c', '#f7c948'], ['#7b3f98', '#f4e3c1'],
      ['#d97b29', '#8c2f1b'], ['#2e6f4e', '#f7e8b0'],
    ];
    const spots = [
      { x: -420, y: 240, z: -700 }, { x: 520, y: 275, z: 150 },
      { x: -560, y: 260, z: 950 }, { x: 1420, y: 330, z: 2050 },
      { x: 500, y: 292, z: 2280 },
    ];
    return spots.map((s, i) => ({
      ...s, baseX: s.x, baseY: s.y, phase: i * 1.7,
      colors: schemes[i % schemes.length], radius: 26,
    }));
  }

  /* ---------- clouds: flat golden-hour puffs ---------- */
  function buildClouds() {
    const clouds = [];
    for (let i = 0; i < 42; i++) {
      clouds.push({
        x: (hash2(i, 201) - 0.5) * 7000,
        y: 430 + hash2(i, 202) * 260,
        z: (hash2(i, 203) - 0.5) * 7600,
        w: 260 + hash2(i, 204) * 420,
        tone: hash2(i, 205),
      });
    }
    return clouds;
  }

  const START = (() => {
    const z = -1980;
    return { x: riverCenterX(z), y: 118, z, heading: Math.atan2(riverCenterX(z + 200) - riverCenterX(z), 200) };
  })();

  return {
    TAU, clamp, lerp, smoothstep, hash2, smoothNoise,
    riverCenterX, terrainHeight, groundSlope, terrainColor,
    TOWN, STRIP, DROP_TARGET, BUTTES, START,
    rings: buildMailRings(),
    buildings: buildTownBuildings(),
    cacti: buildCacti(),
    balloons: buildBalloons(),
    clouds: buildClouds(),
    resetRoute() {
      for (const ring of this.rings) { ring.passed = false; ring.missedFlash = 0; }
    },
  };
})();
