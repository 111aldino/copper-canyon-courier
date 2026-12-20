/* Copper Canyon Courier — software-3D renderer on a 2D canvas.
   Manual perspective projection, painter-sorted terrain mesh with strata
   colours, golden-hour sky, and every landmark drawn as projected geometry:
   mail rings, balloons, Copper Flats, water tower, dirt strip, windsock. */
'use strict';

const CourierRenderer = (() => {
  const { clamp, lerp } = CourierWorld;
  const W = 1280, H = 720;
  const FOCAL = 615;
  const HORIZON_FOG = [247, 178, 103];
  const SUN_DIR = (() => {
    const v = { x: -0.62, y: 0.30, z: 0.55 }; // low in the west-northwest
    const m = Math.hypot(v.x, v.y, v.z);
    return { x: v.x / m, y: v.y / m, z: v.z / m };
  })();

  /* ---------- camera basis + projection ---------- */
  function makeCamera(x, y, z, heading, pitch, roll) {
    const cp = Math.cos(pitch);
    const fwd = { x: Math.sin(heading) * cp, y: Math.sin(pitch), z: Math.cos(heading) * cp };
    const right0 = { x: Math.cos(heading), y: 0, z: -Math.sin(heading) };
    const up0 = {
      x: fwd.y * right0.z - fwd.z * right0.y,
      y: fwd.z * right0.x - fwd.x * right0.z,
      z: fwd.x * right0.y - fwd.y * right0.x,
    };
    const cr = Math.cos(roll), sr = Math.sin(roll);
    const right = {
      x: right0.x * cr + up0.x * sr,
      y: right0.y * cr + up0.y * sr,
      z: right0.z * cr + up0.z * sr,
    };
    const up = {
      x: up0.x * cr - right0.x * sr,
      y: up0.y * cr - right0.y * sr,
      z: up0.z * cr - right0.z * sr,
    };
    return { x, y, z, heading, pitch, roll, fwd, right, up };
  }

  function project(cam, x, y, z) {
    const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
    const cz = dx * cam.fwd.x + dy * cam.fwd.y + dz * cam.fwd.z;
    if (cz < 2.5) return null;
    const cx = dx * cam.right.x + dy * cam.right.y + dz * cam.right.z;
    const cy = dx * cam.up.x + dy * cam.up.y + dz * cam.up.z;
    return {
      x: W / 2 + (cx / cz) * FOCAL,
      y: H / 2 - (cy / cz) * FOCAL,
      depth: cz,
      scale: FOCAL / cz,
    };
  }

  function fogMix(rgb, depth) {
    const t = clamp((depth - 700) / 3000, 0, 0.88);
    return `rgb(${Math.round(lerp(rgb[0], HORIZON_FOG[0], t))},`
      + `${Math.round(lerp(rgb[1], HORIZON_FOG[1], t))},`
      + `${Math.round(lerp(rgb[2], HORIZON_FOG[2], t))})`;
  }
  function shadeHex(hex, factor, depth) {
    const n = parseInt(hex.slice(1), 16);
    const rgb = [((n >> 16) & 255) * factor, ((n >> 8) & 255) * factor, (n & 255) * factor];
    return fogMix(rgb, depth || 0);
  }

  function poly(ctx, points, fill) {
    if (points.length < 3) return;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }

  /* ---------- sky, sun, clouds ---------- */
  function drawSky(ctx, cam, time) {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#2e4a7a');
    grad.addColorStop(0.34, '#7d6a9e');
    grad.addColorStop(0.55, '#e2703a');
    grad.addColorStop(0.72, '#f7b267');
    grad.addColorStop(1, '#f9d976');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // The big low sun, with a warm halo.
    const sunPoint = project(cam,
      cam.x + SUN_DIR.x * 6000, cam.y + SUN_DIR.y * 6000, cam.z + SUN_DIR.z * 6000);
    if (sunPoint && sunPoint.x > -400 && sunPoint.x < W + 400) {
      const halo = ctx.createRadialGradient(sunPoint.x, sunPoint.y, 10, sunPoint.x, sunPoint.y, 420);
      halo.addColorStop(0, 'rgba(255,236,170,0.95)');
      halo.addColorStop(0.25, 'rgba(255,183,92,0.55)');
      halo.addColorStop(1, 'rgba(255,140,66,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(sunPoint.x - 430, sunPoint.y - 430, 860, 860);
      ctx.beginPath();
      ctx.arc(sunPoint.x, sunPoint.y, 62, 0, Math.PI * 2);
      ctx.fillStyle = '#fff3c4';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(sunPoint.x, sunPoint.y, 52, 0, Math.PI * 2);
      ctx.fillStyle = '#ffe9a3';
      ctx.fill();
    }

    // Golden-hour cloud puffs, lit pink underneath.
    for (const cloud of CourierWorld.clouds) {
      const p = project(cam, cloud.x, cloud.y, cloud.z);
      if (!p || p.x < -500 || p.x > W + 500 || p.y < -200 || p.y > H) continue;
      const w = cloud.w * p.scale * 0.55;
      if (w < 14) continue;
      const drift = Math.sin(time * 0.02 + cloud.x) * 4;
      for (let i = 0; i < 5; i++) {
        const ox = (i - 2) * w * 0.32 + drift;
        const oy = Math.sin(i * 2.1 + cloud.tone * 6) * w * 0.05;
        const r = w * (0.30 - Math.abs(i - 2) * 0.045);
        ctx.beginPath();
        ctx.ellipse(p.x + ox, p.y + oy, r, r * 0.34, 0, 0, Math.PI * 2);
        ctx.fillStyle = i % 2 ? 'rgba(255,205,170,0.75)' : 'rgba(255,226,196,0.85)';
        ctx.fill();
      }
      ctx.beginPath();
      ctx.ellipse(p.x + drift, p.y + w * 0.055, w * 0.62, w * 0.075, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(214,110,92,0.45)';
      ctx.fill();
    }
  }

  /* ---------- terrain mesh (two detail rings, painter sorted) ---------- */
  function collectTerrain(ctx, cam, items, cell, range, fogBoost) {
    const cx = Math.round(cam.x / cell) * cell;
    const cz = Math.round(cam.z / cell) * cell;
    const half = Math.floor(range / cell);
    const verts = [];
    for (let iz = -half; iz <= half; iz++) {
      const row = [];
      for (let ix = -half; ix <= half; ix++) {
        const wx = cx + ix * cell, wz = cz + iz * cell;
        const wy = CourierWorld.terrainHeight(wx, wz);
        row.push({ wx, wy, wz, p: project(cam, wx, wy, wz) });
      }
      verts.push(row);
    }
    for (let iz = 0; iz < verts.length - 1; iz++) {
      for (let ix = 0; ix < verts[iz].length - 1; ix++) {
        const a = verts[iz][ix], b = verts[iz][ix + 1];
        const c = verts[iz + 1][ix + 1], d = verts[iz + 1][ix];
        if (!a.p || !b.p || !c.p || !d.p) continue;
        const depth = (a.p.depth + c.p.depth) / 2;
        if (depth > range * 1.45) continue;
        const midX = (a.wx + c.wx) / 2, midZ = (a.wz + c.wz) / 2;
        const midY = (a.wy + b.wy + c.wy + d.wy) / 4;
        // Cheap sun shading: west-facing slopes catch the light.
        const eastRise = (b.wy + c.wy - a.wy - d.wy) / (2 * cell);
        const northRise = (d.wy + c.wy - a.wy - b.wy) / (2 * cell);
        const slope = Math.hypot(eastRise, northRise);
        const light = clamp(0.92 - eastRise * 0.55 + northRise * 0.18, 0.55, 1.22);
        const rgb = CourierWorld.terrainColor(midX, midZ, midY, slope);
        const fill = fogMix([rgb[0] * light, rgb[1] * light, rgb[2] * light], depth + fogBoost);
        const pts = [a.p, b.p, c.p, d.p];
        items.push({ depth, draw: () => poly(ctx, pts, fill) });
      }
    }
  }

  /* ---------- landmarks ---------- */
  function drawMailRing(ctx, cam, ring, isNext, time) {
    const right = { x: Math.cos(ring.heading), z: -Math.sin(ring.heading) };
    const points = [];
    const SEGMENTS = 36;
    for (let i = 0; i <= SEGMENTS; i++) {
      const a = (i / SEGMENTS) * Math.PI * 2;
      const px = ring.x + right.x * Math.cos(a) * ring.radius;
      const pz = ring.z + right.z * Math.cos(a) * ring.radius;
      const py = ring.y + Math.sin(a) * ring.radius;
      const p = project(cam, px, py, pz);
      if (!p) return;
      points.push(p);
    }
    const centre = project(cam, ring.x, ring.y, ring.z);
    if (!centre) return;
    const pulse = 1 + Math.sin(time * 3.2) * 0.06;
    const lineWidth = clamp(ring.radius * centre.scale * 0.16 * pulse, 2, 30);
    ctx.lineJoin = 'round';
    const trace = () => {
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for (const p of points) ctx.lineTo(p.x, p.y);
      ctx.closePath();
    };
    if (ring.passed) {
      trace();
      ctx.strokeStyle = 'rgba(64,200,180,0.55)';
      ctx.lineWidth = lineWidth * 0.7;
      ctx.stroke();
      // A tick of approval in the middle.
      const s = ring.radius * centre.scale * 0.4;
      ctx.beginPath();
      ctx.moveTo(centre.x - s * 0.6, centre.y);
      ctx.lineTo(centre.x - s * 0.15, centre.y + s * 0.5);
      ctx.lineTo(centre.x + s * 0.65, centre.y - s * 0.55);
      ctx.strokeStyle = 'rgba(120,255,220,0.9)';
      ctx.lineWidth = Math.max(2, lineWidth * 0.45);
      ctx.stroke();
      return;
    }
    // Beacon column of light for the active ring.
    if (isNext) {
      const top = project(cam, ring.x, ring.y + 260, ring.z);
      const bottom = project(cam, ring.x, CourierWorld.terrainHeight(ring.x, ring.z), ring.z);
      if (top && bottom) {
        const beam = ctx.createLinearGradient(0, top.y, 0, bottom.y);
        beam.addColorStop(0, 'rgba(255,209,102,0)');
        beam.addColorStop(0.5, 'rgba(255,209,102,0.10)');
        beam.addColorStop(1, 'rgba(255,209,102,0.05)');
        ctx.fillStyle = beam;
        const bw = Math.max(5, ring.radius * centre.scale * 0.30);
        ctx.fillRect(centre.x - bw / 2, top.y, bw, bottom.y - top.y);
      }
    }
    trace();
    ctx.strokeStyle = ring.missedFlash > 0 ? 'rgba(255,80,60,0.95)'
      : isNext ? 'rgba(255,160,40,0.55)' : 'rgba(255,190,80,0.35)';
    ctx.lineWidth = lineWidth * 2.1;
    ctx.stroke();
    trace();
    const gold = ctx.createLinearGradient(centre.x, centre.y - ring.radius * centre.scale,
      centre.x, centre.y + ring.radius * centre.scale);
    gold.addColorStop(0, isNext ? '#ffe89a' : '#f7cf7a');
    gold.addColorStop(0.5, isNext ? '#ffb703' : '#e0a83e');
    gold.addColorStop(1, '#c77414');
    ctx.strokeStyle = ring.missedFlash > 0 ? '#ff5040' : gold;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
    // Number pennant + distance label.
    const topPoint = points[9];
    const label = `${ring.index + 1}`;
    const fontSize = clamp(ring.radius * centre.scale * 0.42, 11, 44);
    ctx.font = `bold ${fontSize}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(90,40,10,0.85)';
    ctx.beginPath();
    ctx.arc(topPoint.x, topPoint.y, fontSize * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe9a3';
    ctx.fillText(label, topPoint.x, topPoint.y + 1);
    if (isNext && centre.depth > 60) {
      const dist = Math.round(centre.depth);
      ctx.font = `bold ${clamp(fontSize * 0.8, 12, 30)}px Georgia, serif`;
      ctx.fillStyle = 'rgba(60,26,8,0.75)';
      const text = `${dist} m`;
      const tw = ctx.measureText(text).width;
      ctx.fillRect(centre.x - tw / 2 - 8, centre.y + ring.radius * centre.scale + 6, tw + 16, fontSize);
      ctx.fillStyle = '#ffe9a3';
      ctx.fillText(text, centre.x, centre.y + ring.radius * centre.scale + 6 + fontSize / 2);
    }
  }

  function drawBalloon(ctx, cam, balloon, time) {
    const bobY = balloon.y + Math.sin(time * 0.35 + balloon.phase) * 7;
    const driftX = balloon.baseX + Math.sin(time * 0.05 + balloon.phase) * 60;
    balloon.x = driftX; balloon.y = bobY;
    const p = project(cam, driftX, bobY, balloon.z);
    if (!p) return;
    const r = balloon.radius * p.scale;
    if (r < 3) return;
    // Envelope with vertical gores.
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r, r * 1.12, 0, 0, Math.PI * 2);
    ctx.clip();
    const gores = 9;
    for (let i = 0; i < gores; i++) {
      ctx.fillStyle = balloon.colors[i % 2];
      const gx = p.x - r + (i / gores) * r * 2;
      ctx.fillRect(gx, p.y - r * 1.15, (r * 2) / gores + 1, r * 2.3);
    }
    const shade = ctx.createLinearGradient(p.x - r, 0, p.x + r, 0);
    shade.addColorStop(0, 'rgba(255,220,170,0.35)');
    shade.addColorStop(0.55, 'rgba(0,0,0,0)');
    shade.addColorStop(1, 'rgba(60,20,40,0.42)');
    ctx.fillStyle = shade;
    ctx.fillRect(p.x - r, p.y - r * 1.15, r * 2, r * 2.3);
    ctx.restore();
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r, r * 1.12, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(70,30,20,0.55)';
    ctx.lineWidth = Math.max(1, r * 0.03);
    ctx.stroke();
    // Ropes and wicker basket.
    const basketY = p.y + r * 1.62;
    ctx.strokeStyle = 'rgba(60,36,22,0.85)';
    ctx.lineWidth = Math.max(1, r * 0.035);
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(p.x + side * r * 0.62, p.y + r * 0.92);
      ctx.lineTo(p.x + side * r * 0.30, basketY);
      ctx.stroke();
    }
    ctx.fillStyle = '#8a5a30';
    ctx.fillRect(p.x - r * 0.34, basketY, r * 0.68, r * 0.46);
    ctx.fillStyle = '#6e4522';
    ctx.fillRect(p.x - r * 0.34, basketY, r * 0.68, r * 0.12);
    if (r > 26) { // tiny burner flame + passenger silhouette
      ctx.fillStyle = '#ffb703';
      ctx.beginPath();
      ctx.ellipse(p.x, basketY - r * 0.14, r * 0.09, r * 0.17, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3a2418';
      ctx.beginPath();
      ctx.arc(p.x + r * 0.12, basketY - r * 0.05, r * 0.13, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function boxCorners(b, groundY) {
    const cos = Math.cos(b.yaw), sin = Math.sin(b.yaw);
    const local = [
      [-b.w / 2, -b.d / 2], [b.w / 2, -b.d / 2], [b.w / 2, b.d / 2], [-b.w / 2, b.d / 2],
    ];
    return local.map(([lx, lz]) => ({
      x: b.x + lx * cos - lz * sin,
      z: b.z + lx * sin + lz * cos,
      groundY,
    }));
  }

  function drawBuilding(ctx, cam, b) {
    const groundY = CourierWorld.terrainHeight(b.x, b.z);
    const corners = boxCorners(b, groundY);
    const base = corners.map(c => project(cam, c.x, groundY, c.z));
    const top = corners.map(c => project(cam, c.x, groundY + b.h, c.z));
    if (base.some(p => !p) || top.some(p => !p)) return;
    const depth = base[0].depth;
    // Walls, darkest on the east side away from the sun.
    const wallFactors = [0.86, 0.62, 0.95, 1.08];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      poly(ctx, [base[i], base[j], top[j], top[i]], shadeHex(b.wall, wallFactors[i], depth));
    }
    // Roof slab with a little overhang, plus the false-front parapet.
    const roofTop = corners.map(c => {
      const dx = c.x - b.x, dz = c.z - b.z;
      return project(cam, b.x + dx * 1.12, groundY + b.h + 2.2, b.z + dz * 1.12);
    });
    if (roofTop.every(p => p)) poly(ctx, roofTop, shadeHex(b.roof, 1.05, depth));
    if (b.falseFront) {
      const front = [top[3], top[2],
        project(cam, corners[2].x, groundY + b.h + b.h * 0.42, corners[2].z),
        project(cam, corners[3].x, groundY + b.h + b.h * 0.42, corners[3].z)];
      if (front.every(p => p)) poly(ctx, front, shadeHex(b.wall, 1.14, depth));
    }
    // Lit windows when close enough to read.
    if (depth < 850) {
      ctx.fillStyle = 'rgba(255,196,86,0.92)';
      const s = clamp(900 / depth, 1.6, 7);
      for (let wy = 0; wy < 2; wy++) {
        for (let wx = 0; wx < 3; wx++) {
          const t = 0.22 + wx * 0.28;
          const px = lerp(base[3].x, base[2].x, t);
          const py = lerp(base[3].y, base[2].y, t) - (0.35 + wy * 0.34) * (base[3].y - top[3].y);
          ctx.fillRect(px - s / 2, py - s / 2, s, s * 1.4);
        }
      }
    }
  }

  function drawWaterTower(ctx, cam) {
    const tx = CourierWorld.TOWN.x + 250, tz = CourierWorld.TOWN.z - 190;
    const gy = CourierWorld.terrainHeight(tx, tz);
    const tankBase = gy + 52, tankTop = gy + 78;
    const centre = project(cam, tx, tankTop, tz);
    if (!centre) return;
    ctx.strokeStyle = 'rgba(74,44,28,0.95)';
    ctx.lineWidth = Math.max(1.5, 260 / centre.depth);
    for (const [ox, oz] of [[-11, -11], [11, -11], [11, 11], [-11, 11]]) {
      const foot = project(cam, tx + ox, gy, tz + oz);
      const hip = project(cam, tx + ox * 0.55, tankBase, tz + oz * 0.55);
      if (foot && hip) {
        ctx.beginPath(); ctx.moveTo(foot.x, foot.y); ctx.lineTo(hip.x, hip.y); ctx.stroke();
      }
    }
    const left = project(cam, tx - 17, tankBase, tz);
    const right = project(cam, tx + 17, tankBase, tz);
    const leftTop = project(cam, tx - 17, tankTop, tz);
    const rightTop = project(cam, tx + 17, tankTop, tz);
    if (left && right && leftTop && rightTop) {
      const tankGrad = ctx.createLinearGradient(left.x, 0, right.x, 0);
      tankGrad.addColorStop(0, '#c8b490');
      tankGrad.addColorStop(0.5, '#e9dcc0');
      tankGrad.addColorStop(1, '#9a7c58');
      poly(ctx, [left, right, rightTop, leftTop], tankGrad);
      ctx.beginPath();
      ctx.ellipse(centre.x, leftTop.y, Math.abs(rightTop.x - leftTop.x) / 2,
        Math.abs(rightTop.x - leftTop.x) * 0.16, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#a85a30';
      ctx.fill();
      const apex = project(cam, tx, tankTop + 11, tz);
      if (apex) poly(ctx, [leftTop, rightTop, apex], '#8a4426');
      if (centre.depth < 1600) {
        ctx.font = `bold ${clamp(1500 / centre.depth, 9, 30)}px Georgia, serif`;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#7d3b26';
        ctx.fillText('COPPER FLATS', centre.x, (left.y + leftTop.y) / 2);
      }
    }
  }

  function drawMineHeadframe(ctx, cam) {
    const hx = CourierWorld.TOWN.x - 330, hz = CourierWorld.TOWN.z + 330;
    const gy = CourierWorld.terrainHeight(hx, hz);
    const apex = project(cam, hx, gy + 58, hz);
    if (!apex) return;
    ctx.strokeStyle = 'rgba(64,38,24,0.95)';
    ctx.lineWidth = Math.max(1.5, 300 / apex.depth);
    for (const [ox, oz] of [[-16, -10], [16, -10], [16, 10], [-16, 10]]) {
      const foot = project(cam, hx + ox, gy, hz + oz);
      if (foot) { ctx.beginPath(); ctx.moveTo(foot.x, foot.y); ctx.lineTo(apex.x, apex.y); ctx.stroke(); }
    }
    const wheelR = clamp(2600 / apex.depth, 2, 26);
    ctx.beginPath();
    ctx.arc(apex.x, apex.y, wheelR, 0, Math.PI * 2);
    ctx.strokeStyle = '#4a2c18';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(apex.x - wheelR, apex.y); ctx.lineTo(apex.x + wheelR, apex.y);
    ctx.moveTo(apex.x, apex.y - wheelR); ctx.lineTo(apex.x, apex.y + wheelR);
    ctx.stroke();
  }

  function drawSaguaro(ctx, cam, cactus) {
    const p = project(cam, cactus.x, cactus.y, cactus.z);
    if (!p || p.depth > 1100) return;
    const h = cactus.size * p.scale;
    if (h < 4) return;
    const wdt = Math.max(2, h * 0.16);
    ctx.fillStyle = '#2e6f4e';
    ctx.strokeStyle = '#2e6f4e';
    ctx.lineCap = 'round';
    ctx.lineWidth = wdt;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x, p.y - h);
    ctx.stroke();
    if (cactus.arms) {
      ctx.lineWidth = wdt * 0.72;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - h * 0.55);
      ctx.lineTo(p.x - h * 0.24, p.y - h * 0.55);
      ctx.lineTo(p.x - h * 0.24, p.y - h * 0.82);
      ctx.moveTo(p.x, p.y - h * 0.42);
      ctx.lineTo(p.x + h * 0.22, p.y - h * 0.42);
      ctx.lineTo(p.x + h * 0.22, p.y - h * 0.68);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,150,170,0.9)';
    ctx.beginPath();
    ctx.arc(p.x, p.y - h - wdt * 0.3, Math.max(1.2, wdt * 0.32), 0, Math.PI * 2);
    ctx.fill();
  }

  function drawDirtStrip(ctx, cam, time, zFrom, zTo) {
    const s = CourierWorld.STRIP;
    const hw = s.width / 2, hl = s.length / 2;
    const segFrom = zFrom === undefined ? -hl : zFrom;
    const segTo = zTo === undefined ? hl : zTo;
    const corners = [
      project(cam, s.x - hw, s.groundY + 0.4, s.z + segFrom),
      project(cam, s.x + hw, s.groundY + 0.4, s.z + segFrom),
      project(cam, s.x + hw, s.groundY + 0.4, s.z + segTo),
      project(cam, s.x - hw, s.groundY + 0.4, s.z + segTo),
    ];
    if (corners.some(p => !p)) return;
    poly(ctx, corners, fogMix([240, 216, 172], corners[0].depth));
    // Graded centre band + tyre tracks.
    const band = [
      project(cam, s.x - hw * 0.55, s.groundY + 0.55, s.z + segFrom),
      project(cam, s.x + hw * 0.55, s.groundY + 0.55, s.z + segFrom),
      project(cam, s.x + hw * 0.55, s.groundY + 0.55, s.z + segTo),
      project(cam, s.x - hw * 0.55, s.groundY + 0.55, s.z + segTo),
    ];
    if (band.every(p => p)) poly(ctx, band, fogMix([218, 186, 136], corners[0].depth));
    // Bright painted edge lines so the strip reads from the air.
    ctx.strokeStyle = 'rgba(252,246,230,0.95)';
    ctx.lineWidth = Math.max(1.6, 900 / corners[0].depth);
    for (const side of [-1, 1]) {
      const edgeA = project(cam, s.x + side * hw, s.groundY + 0.8, s.z + segFrom);
      const edgeB = project(cam, s.x + side * hw, s.groundY + 0.8, s.z + segTo);
      if (edgeA && edgeB) {
        ctx.beginPath(); ctx.moveTo(edgeA.x, edgeA.y); ctx.lineTo(edgeB.x, edgeB.y); ctx.stroke();
      }
    }
    // Threshold stripes, centreline dashes, edge barrels.
    ctx.fillStyle = 'rgba(250,240,220,0.92)';
    for (let i = -2; segFrom <= -hl + 1 && i <= 2; i++) {
      const a = project(cam, s.x + i * 9 - 2.4, s.groundY + 0.7, s.z - hl + 6);
      const b = project(cam, s.x + i * 9 + 2.4, s.groundY + 0.7, s.z - hl + 6);
      const c = project(cam, s.x + i * 9 + 2.4, s.groundY + 0.7, s.z - hl + 34);
      const d = project(cam, s.x + i * 9 - 2.4, s.groundY + 0.7, s.z - hl + 34);
      if (a && b && c && d) poly(ctx, [a, b, c, d], 'rgba(250,240,220,0.92)');
    }
    for (let zOff = -hl + 70; zOff < hl - 40; zOff += 64) {
      if (zOff < segFrom || zOff >= segTo) continue;
      const a = project(cam, s.x - 1.6, s.groundY + 0.7, s.z + zOff);
      const b = project(cam, s.x + 1.6, s.groundY + 0.7, s.z + zOff);
      const c = project(cam, s.x + 1.6, s.groundY + 0.7, s.z + zOff + 30);
      const d = project(cam, s.x - 1.6, s.groundY + 0.7, s.z + zOff + 30);
      if (a && b && c && d) poly(ctx, [a, b, c, d], 'rgba(250,240,220,0.85)');
    }
    for (let zOff = -hl; zOff <= hl; zOff += 70) {
      if (zOff < segFrom || zOff > segTo) continue;
      for (const side of [-1, 1]) {
        const p = project(cam, s.x + side * (hw + 5), s.groundY, s.z + zOff);
        if (!p) continue;
        const bh = clamp(7 * p.scale, 1.5, 26);
        ctx.fillStyle = (Math.round(zOff / 70) % 2 === 0) ? '#c93b2e' : '#f4e3c1';
        ctx.fillRect(p.x - bh * 0.32, p.y - bh, bh * 0.64, bh);
      }
    }
    // Runway number + windsock.
    const numPoint = segFrom <= -hl + 1 ? project(cam, s.x, s.groundY + 1, s.z - hl + 58) : null;
    if (numPoint && numPoint.depth < 1500) {
      ctx.font = `bold ${clamp(9000 / numPoint.depth, 10, 64)}px Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(250,240,220,0.9)';
      ctx.fillText('36', numPoint.x, numPoint.y);
    }
    if (segFrom <= -hl + 1) drawWindsock(ctx, cam, s.x - hw - 26, s.z - hl + 90, time);
  }

  function drawWindsock(ctx, cam, x, z, time) {
    const gy = CourierWorld.terrainHeight(x, z);
    const base = project(cam, x, gy, z);
    const top = project(cam, x, gy + 17, z);
    if (!base || !top) return;
    ctx.strokeStyle = '#e8dcc4';
    ctx.lineWidth = Math.max(1.5, 200 / base.depth);
    ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();
    const flutter = Math.sin(time * 6) * 0.16;
    const sockLen = clamp(15 * top.scale, 6, 90);
    const droop = 0.34 + Math.sin(time * 2.3) * 0.07;
    for (let i = 0; i < 4; i++) {
      const t0 = i / 4, t1 = (i + 1) / 4;
      const w0 = sockLen * 0.16 * (1 - t0 * 0.55);
      const w1 = sockLen * 0.16 * (1 - t1 * 0.55);
      const x0 = top.x + sockLen * t0, y0 = top.y + sockLen * droop * t0 * t0 + flutter * sockLen * t0;
      const x1 = top.x + sockLen * t1, y1 = top.y + sockLen * droop * t1 * t1 + flutter * sockLen * t1;
      poly(ctx, [
        { x: x0, y: y0 - w0 }, { x: x1, y: y1 - w1 },
        { x: x1, y: y1 + w1 }, { x: x0, y: y0 + w0 },
      ], i % 2 ? '#f4e3c1' : '#e4572e');
    }
  }

  function drawDropTarget(ctx, cam, active, time) {
    const t = CourierWorld.DROP_TARGET;
    const gy = CourierWorld.terrainHeight(t.x, t.z) + 0.6;
    const centre = project(cam, t.x, gy, t.z);
    if (!centre) return;
    for (const [radius, colour] of [
      [t.radius, 'rgba(201,59,46,0.75)'],
      [t.radius * 0.66, 'rgba(244,227,193,0.8)'],
      [t.radius * 0.36, 'rgba(201,59,46,0.85)'],
      [t.radius * 0.14, 'rgba(255,183,3,0.95)'],
    ]) {
      const pts = [];
      for (let i = 0; i <= 28; i++) {
        const a = (i / 28) * Math.PI * 2;
        const p = project(cam, t.x + Math.cos(a) * radius, gy, t.z + Math.sin(a) * radius);
        if (!p) break;
        pts.push(p);
      }
      if (pts.length > 20) poly(ctx, pts, colour);
    }
    // Flag pole + mail crates at the bullseye.
    const poleTop = project(cam, t.x, gy + 22, t.z);
    if (poleTop) {
      ctx.strokeStyle = '#5a3a22';
      ctx.lineWidth = Math.max(1.5, 220 / centre.depth);
      ctx.beginPath(); ctx.moveTo(centre.x, centre.y); ctx.lineTo(poleTop.x, poleTop.y); ctx.stroke();
      const wave = Math.sin(time * 5) * 3;
      const fw = clamp(13 * centre.scale, 8, 70);
      poly(ctx, [
        { x: poleTop.x, y: poleTop.y },
        { x: poleTop.x + fw, y: poleTop.y + fw * 0.22 + wave },
        { x: poleTop.x, y: poleTop.y + fw * 0.5 },
      ], active ? '#ffb703' : '#c9b18c');
    }
    if (active) {
      const beamTop = project(cam, t.x, gy + 300, t.z);
      if (beamTop) {
        ctx.fillStyle = 'rgba(255,183,3,0.07)';
        const bw = Math.max(6, t.radius * centre.scale * 0.45);
        ctx.fillRect(centre.x - bw / 2, beamTop.y, bw, centre.y - beamTop.y);
      }
    }
  }

  function drawParcel(ctx, cam, parcel) {
    const p = project(cam, parcel.x, parcel.y, parcel.z);
    if (!p) return;
    const s = clamp(3.2 * p.scale, 3, 60);
    if (!parcel.landed) {
      ctx.beginPath();
      ctx.arc(p.x, p.y - s * 1.15, s * 1.5, Math.PI, 0);
      ctx.fillStyle = '#c93b2e';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(p.x, p.y - s * 1.15, s * 0.9, Math.PI, 0);
      ctx.fillStyle = '#f4e3c1';
      ctx.fill();
      ctx.strokeStyle = 'rgba(70,40,24,0.8)';
      ctx.lineWidth = Math.max(1, s * 0.06);
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(p.x + side * s * 1.45, p.y - s * 1.15);
        ctx.lineTo(p.x + side * s * 0.4, p.y - s * 0.3);
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#a9743c';
    ctx.fillRect(p.x - s * 0.55, p.y - s * 0.45, s * 1.1, s * 0.9);
    ctx.strokeStyle = '#6e4522';
    ctx.lineWidth = Math.max(1, s * 0.08);
    ctx.strokeRect(p.x - s * 0.55, p.y - s * 0.45, s * 1.1, s * 0.9);
    ctx.beginPath();
    ctx.moveTo(p.x - s * 0.55, p.y);
    ctx.lineTo(p.x + s * 0.55, p.y);
    ctx.stroke();
  }

  function drawPlaneShadow(ctx, cam, plane) {
    const gy = CourierWorld.terrainHeight(plane.x, plane.z);
    const heightAbove = plane.y - gy;
    if (heightAbove > 340) return;
    const p = project(cam, plane.x + heightAbove * 0.35, gy + 0.8, plane.z - heightAbove * 0.18);
    if (!p) return;
    const rx = clamp(13 * p.scale, 2, 190);
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, rx, rx * 0.30, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(60,24,16,${clamp(0.42 - heightAbove * 0.0011, 0.06, 0.42)})`;
    ctx.fill();
    // Wing cross inside the blob so it reads as an aeroplane.
    ctx.fillStyle = `rgba(60,24,16,${clamp(0.30 - heightAbove * 0.0008, 0.04, 0.30)})`;
    ctx.fillRect(p.x - rx * 1.15, p.y - rx * 0.09, rx * 2.3, rx * 0.18);
    ctx.fillRect(p.x - rx * 0.11, p.y - rx * 0.42, rx * 0.22, rx * 0.84);
  }

  function drawDustParticles(ctx, cam, particles) {
    for (const particle of particles) {
      const p = project(cam, particle.x, particle.y, particle.z);
      if (!p) continue;
      const r = clamp(particle.size * p.scale, 1, 42);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = particle.colour.replace('ALPHA', String(clamp(particle.life, 0, 1) * 0.5));
      ctx.fill();
    }
  }

  /* ---------- whole scene ---------- */
  function drawWorld(ctx, view) {
    const { cam, plane, time, nextRingIndex, dropActive, parcel, particles } = view;
    drawSky(ctx, cam, time);
    const items = [];
    collectTerrain(ctx, cam, items, 300, 4200, 900);   // far mesas + haze
    collectTerrain(ctx, cam, items, 46, 1550, 0);      // near canyon detail

    const addItem = (x, y, z, draw) => {
      const p = project(cam, x, y, z);
      if (p && p.x > -700 && p.x < W + 700 && p.y > -500 && p.y < H + 500) {
        items.push({ depth: p.depth, draw });
      }
    };

    // The strip is drawn in segments so painter sorting interleaves it
    // correctly with the terrain cells around it.
    for (let seg = 0; seg < 8; seg++) {
      const segFrom = -CourierWorld.STRIP.length / 2 + (seg * CourierWorld.STRIP.length) / 8;
      const segTo = segFrom + CourierWorld.STRIP.length / 8;
      addItem(CourierWorld.STRIP.x, CourierWorld.STRIP.groundY,
        CourierWorld.STRIP.z + (segFrom + segTo) / 2,
        () => drawDirtStrip(ctx, cam, time, segFrom, segTo));
    }
    addItem(CourierWorld.DROP_TARGET.x, CourierWorld.TOWN.groundY, CourierWorld.DROP_TARGET.z,
      () => drawDropTarget(ctx, cam, dropActive, time));
    addItem(CourierWorld.TOWN.x + 250, CourierWorld.TOWN.groundY + 60, CourierWorld.TOWN.z - 190,
      () => drawWaterTower(ctx, cam));
    addItem(CourierWorld.TOWN.x - 330, CourierWorld.TOWN.groundY + 40, CourierWorld.TOWN.z + 330,
      () => drawMineHeadframe(ctx, cam));
    for (const building of CourierWorld.buildings) {
      addItem(building.x, CourierWorld.TOWN.groundY + building.h / 2, building.z,
        () => drawBuilding(ctx, cam, building));
    }
    for (const cactus of CourierWorld.cacti) {
      addItem(cactus.x, cactus.y + 6, cactus.z, () => drawSaguaro(ctx, cam, cactus));
    }
    CourierWorld.rings.forEach((ring, i) => {
      addItem(ring.x, ring.y, ring.z, () => drawMailRing(ctx, cam, ring, i === nextRingIndex, time));
    });
    for (const balloon of CourierWorld.balloons) {
      addItem(balloon.x, balloon.y, balloon.z, () => drawBalloon(ctx, cam, balloon, time));
    }
    if (parcel) addItem(parcel.x, parcel.y, parcel.z, () => drawParcel(ctx, cam, parcel));
    addItem(plane.x, CourierWorld.terrainHeight(plane.x, plane.z), plane.z,
      () => drawPlaneShadow(ctx, cam, plane));

    items.sort((a, b) => b.depth - a.depth);
    for (const item of items) item.draw();
    if (particles && particles.length) drawDustParticles(ctx, cam, particles);
  }

  return { W, H, FOCAL, makeCamera, project, drawWorld, shadeHex, fogMix };
})();
