/* Copper Canyon Courier — game director: states, input, three cameras,
   the three-stage mail run (rings, parcel drop, judged landing), scoring,
   particles, and deterministic screenshot poses via ?shot=1..4. */
'use strict';

(() => {
  const { clamp, lerp } = CourierWorld;
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');
  const W = 1280, H = 720;
  const BASE_ELEVATION_FT = 2400; // the high desert sits well above the sea

  const CAMERAS = ['chase', 'cockpit', 'tower'];
  let mode = 'menu'; // menu | flying | paused | ended
  let cameraIndex = 0;
  let plane = CourierPhysics.createBiplaneState();
  let stage = 'rings'; // rings | drop | land | done
  let nextRingIndex = 0;
  let ringsPassed = 0;
  let score = 0;
  let combo = 1;
  let parcel = null;
  let parcelsLeft = 2;
  let dropScore = null;
  let landingReport = null;
  let result = null;
  let resultLine = '';
  let message = '';
  let messageAge = 99;
  let elapsed = 0;
  let time = 0;
  let particles = [];
  let balloonCooldown = 0;
  let grazedBalloons = new Set();
  let stallHornTimer = 0;
  let touchdownRollTimer = -1;
  let prevPlanePos = { x: plane.x, y: plane.y, z: plane.z };
  const shotMode = (() => {
    const match = /[?&]shot=([1-4])/.exec(window.location.search)
      || /#shot([1-4])/.exec(window.location.hash);
    return match ? Number(match[1]) : 0;
  })();

  /* ---------- input ---------- */
  const keys = new Set();
  let mouseSteer = { x: 0, y: 0 };
  let dragging = null;

  function announce(text) {
    message = text;
    messageAge = 0;
  }

  function resetRun() {
    CourierWorld.resetRoute();
    plane = CourierPhysics.createBiplaneState();
    prevPlanePos = { x: plane.x, y: plane.y, z: plane.z };
    stage = 'rings';
    nextRingIndex = 0;
    ringsPassed = 0;
    score = 0;
    combo = 1;
    parcel = null;
    parcelsLeft = 2;
    dropScore = null;
    landingReport = null;
    result = null;
    resultLine = '';
    elapsed = 0;
    particles = [];
    grazedBalloons = new Set();
    touchdownRollTimer = -1;
    cameraIndex = 0;
    announce('THREAD THE GOLD RINGS!');
  }

  function startRun() {
    CourierAudio.ensureContext();
    resetRun();
    mode = 'flying';
    CourierAudio.sfx.uiClick();
  }

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
      event.preventDefault();
    }
    CourierAudio.ensureContext();
    if (event.repeat) { keys.add(key); return; }
    keys.add(key);
    if (mode === 'menu' && (key === 'enter' || key === ' ')) { startRun(); return; }
    if (mode === 'ended' && (key === 'enter' || key === 'r')) { startRun(); return; }
    if (key === 'p' || key === 'escape') {
      if (mode === 'flying') { mode = 'paused'; CourierAudio.silenceEngine(); }
      else if (mode === 'paused') mode = 'flying';
      return;
    }
    if (mode === 'paused' && key === 'r') { startRun(); return; }
    if (mode !== 'flying') return;
    if (key === 'c') {
      cameraIndex = (cameraIndex + 1) % CAMERAS.length;
      CourierAudio.sfx.cameraClick();
      announce(`${CAMERAS[cameraIndex].toUpperCase()} CAMERA`);
    } else if (key === 'g') {
      plane.gearDown = !plane.gearDown;
      CourierAudio.sfx.gearClunk();
      announce(plane.gearDown ? 'GEAR DOWN' : 'GEAR UP');
    } else if (key === 'b') {
      dropParcel();
    } else if (key === 'm') {
      announce(CourierAudio.toggleMute() ? 'SOUND OFF' : 'SOUND ON');
    }
  });
  window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointerdown', (event) => {
    CourierAudio.ensureContext();
    canvas.focus();
    if (mode === 'menu') { startRun(); return; }
    if (mode === 'ended') { startRun(); return; }
    dragging = { x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!dragging || mode !== 'flying') return;
    mouseSteer.x = clamp((event.clientX - dragging.x) / 130, -1, 1);
    mouseSteer.y = clamp((dragging.y - event.clientY) / 130, -1, 1);
  });
  const endDrag = () => { dragging = null; };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('wheel', (event) => {
    if (mode !== 'flying') return;
    event.preventDefault();
    plane.throttle = clamp(plane.throttle - Math.sign(event.deltaY) * 0.07, 0, 1);
  }, { passive: false });

  function readControls() {
    const down = (...names) => names.some((n) => keys.has(n));
    return {
      // W pushes the nose down like a real stick; S pulls up. Arrows match.
      pitchInput: (down('s', 'arrowdown') ? 1 : 0) + (down('w', 'arrowup') ? -1 : 0),
      rollInput: (down('d', 'arrowright') ? 1 : 0) + (down('a', 'arrowleft') ? -1 : 0),
      boost: down('shift'),
      brake: down('control', ' '),
      throttleDelta: (down('r') ? 1 : 0) + (down('f') ? -1 : 0),
      steerX: mouseSteer.x,
      steerY: mouseSteer.y,
    };
  }

  /* ---------- missions ---------- */
  function dropParcel() {
    if (stage !== 'drop') {
      announce(stage === 'rings' ? 'FINISH THE RINGS FIRST!' : 'MAIL ALREADY DELIVERED');
      return;
    }
    if (parcel && !parcel.landed) { announce('PARCEL AWAY…'); return; }
    if (parcelsLeft <= 0) { announce('NO PARCELS LEFT!'); return; }
    parcelsLeft -= 1;
    parcel = CourierPhysics.createParcel(plane);
    CourierAudio.sfx.parcelDrop();
    announce('PARCEL AWAY!');
  }

  function scoreParcelLanding() {
    const target = CourierWorld.DROP_TARGET;
    const distance = Math.hypot(parcel.landX - target.x, parcel.landZ - target.z);
    if (distance <= target.radius) {
      dropScore = Math.round(1500 * (1 - distance / (target.radius * 1.6)));
      score += dropScore;
      stage = 'land';
      announce(distance < 26 ? `BULLSEYE DROP! +${dropScore}` : `MAIL DELIVERED! +${dropScore}`);
      CourierAudio.sfx.parcelLanded(true);
      burst(parcel.landX, parcel.y + 4, parcel.landZ, 26, 'rgba(255,183,3,ALPHA)');
    } else if (parcelsLeft > 0) {
      announce(`MISSED BY ${Math.round(distance)} m — ONE PARCEL LEFT`);
      CourierAudio.sfx.parcelLanded(false);
      parcel = null;
    } else {
      dropScore = 0;
      stage = 'land';
      announce('MAIL LOST IN THE SCRUB — LAND ANYWAY');
      CourierAudio.sfx.parcelLanded(false);
    }
  }

  function checkRingPass() {
    if (stage !== 'rings' || nextRingIndex >= CourierWorld.rings.length) return;
    const ring = CourierWorld.rings[nextRingIndex];
    const nx = Math.sin(ring.heading), nz = Math.cos(ring.heading);
    const prevDot = (prevPlanePos.x - ring.x) * nx + (prevPlanePos.z - ring.z) * nz;
    const nowDot = (plane.x - ring.x) * nx + (plane.z - ring.z) * nz;
    if (prevDot === 0 || Math.sign(prevDot) === Math.sign(nowDot)) return;
    const radial = Math.hypot(
      (plane.x - ring.x) - nx * nowDot,
      plane.y - ring.y,
      (plane.z - ring.z) - nz * nowDot,
    );
    if (radial <= ring.radius) {
      ring.passed = true;
      ringsPassed += 1;
      const gained = 500 * combo;
      score += gained;
      announce(`RING ${ring.index + 1} THREADED! +${gained}`);
      CourierAudio.sfx.ringChime(combo);
      burst(ring.x, ring.y, ring.z, 30, 'rgba(255,209,102,ALPHA)');
      combo = Math.min(8, combo + 1);
      nextRingIndex += 1;
      if (nextRingIndex >= CourierWorld.rings.length) {
        stage = 'drop';
        score += 1000;
        announce('ALL RINGS! DROP THE MAIL ON COPPER FLATS (B)');
      }
    } else if (radial <= ring.radius * 1.9) {
      ring.missedFlash = 1.2;
      combo = 1;
      announce(`MISSED RING ${ring.index + 1} — LOOP BACK!`);
      CourierAudio.sfx.ringMiss();
    }
  }

  function endRun(outcome, line) {
    result = outcome;
    resultLine = line;
    mode = 'ended';
    stage = 'done';
    CourierAudio.silenceEngine();
    if (outcome === 'win') CourierAudio.sfx.winJingle();
    else CourierAudio.sfx.loseSting();
  }

  function handleTouchdown() {
    const report = CourierPhysics.judgeLanding(plane);
    CourierAudio.sfx.touchdownThump(report.sinkRate > 3);
    burst(plane.x, plane.y - 1, plane.z, 22, 'rgba(222,178,116,ALPHA)');
    if (report.onStrip && stage === 'land') {
      landingReport = report;
      if (report.stars === 0) {
        plane.hull -= 34;
        announce('BELLY LANDING — THE MAIL IS BENT!');
        if (plane.hull <= 0) { endRun('lose', 'She slid to a stop in a cloud of dust and splinters.'); return; }
        touchdownRollTimer = 2.2;
      } else {
        const bonus = report.stars * 800;
        score += bonus;
        announce(`${'★'.repeat(report.stars)} LANDING! +${bonus}`);
        touchdownRollTimer = 2.4;
      }
    } else if (report.onStrip) {
      announce('TOUCH-AND-GO ON STRIP 36 — FINISH THE MAIL FIRST');
    } else {
      announce('ROUGH FIELD LANDING — THROTTLE UP TO FLY AGAIN');
    }
  }

  /* ---------- particles ---------- */
  function burst(x, y, z, count, colour) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = 4 + Math.random() * 13;
      particles.push({
        x, y, z,
        vx: Math.cos(a) * speed, vy: Math.random() * 9 - 1, vz: Math.sin(a) * speed,
        life: 0.9 + Math.random() * 0.7, size: 1.6 + Math.random() * 2.6, colour,
      });
    }
  }
  function stepParticles(dt) {
    for (const p of particles) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.vy -= 5.5 * dt;
      p.life -= dt * 0.75;
    }
    particles = particles.filter((p) => p.life > 0);
    // Exhaust puffs + ground dust while rolling.
    if (mode === 'flying' && Math.random() < 0.65) {
      const fwd = CourierPhysics.forwardVector(plane);
      particles.push({
        x: plane.x - fwd.x * 7, y: plane.y - 1.4, z: plane.z - fwd.z * 7,
        vx: -fwd.x * 5, vy: 1.2, vz: -fwd.z * 5,
        life: 0.55, size: 1.5, colour: 'rgba(240,230,215,ALPHA)',
      });
    }
    if (mode === 'flying' && plane.onGround && plane.speed > 8) {
      particles.push({
        x: plane.x + (Math.random() - 0.5) * 8, y: plane.y - 1.6,
        z: plane.z + (Math.random() - 0.5) * 8,
        vx: (Math.random() - 0.5) * 4, vy: 2.4, vz: (Math.random() - 0.5) * 4,
        life: 0.8, size: 2.6, colour: 'rgba(222,178,116,ALPHA)',
      });
    }
  }

  /* ---------- per-frame update ---------- */
  function update(dt) {
    time += dt;
    messageAge += dt;
    for (const ring of CourierWorld.rings) {
      ring.missedFlash = Math.max(0, ring.missedFlash - dt);
    }
    if (mode === 'menu') {
      // A lazy scenic orbit behind the title card.
      plane.propAngle += dt * 9;
      plane.scarfPhase += dt * 5;
      return;
    }
    if (mode !== 'flying') return;
    elapsed += dt;
    prevPlanePos = { x: plane.x, y: plane.y, z: plane.z };
    const controls = readControls();
    CourierPhysics.stepBiplane(plane, controls, dt, time);
    if (!dragging) {
      mouseSteer.x *= Math.max(0, 1 - dt * 2.6);
      mouseSteer.y *= Math.max(0, 1 - dt * 2.6);
    }
    checkRingPass();

    if (parcel && !parcel.landed) {
      CourierPhysics.stepParcel(parcel, dt);
      if (parcel.landed) scoreParcelLanding();
    }

    balloonCooldown = Math.max(0, balloonCooldown - dt);
    const hitBalloon = CourierPhysics.balloonCollision(plane, CourierWorld.balloons);
    if (hitBalloon && balloonCooldown === 0) {
      balloonCooldown = 2.5;
      plane.hull -= 18;
      plane.shake = 1;
      plane.damageFlash = 1;
      combo = 1;
      const away = Math.atan2(plane.x - hitBalloon.x, plane.z - hitBalloon.z);
      plane.x += Math.sin(away) * 26;
      plane.z += Math.cos(away) * 26;
      announce('BALLOON STRIKE! HULL -18');
      CourierAudio.sfx.crashCrunch();
      burst(plane.x, plane.y, plane.z, 20, 'rgba(255,140,90,ALPHA)');
      if (plane.hull <= 0) { endRun('lose', 'The envelope won. The mail is confetti now.'); return; }
    }
    CourierWorld.balloons.forEach((balloon, i) => {
      const d = Math.hypot(plane.x - balloon.x, plane.y - balloon.y, plane.z - balloon.z);
      if (d > balloon.radius + 9 && d < balloon.radius + 30 && !grazedBalloons.has(i)) {
        grazedBalloons.add(i);
        score += 150;
        announce('BALLOON GRAZE! +150');
      }
    });

    const contact = CourierPhysics.resolveGroundContact(plane);
    if (contact === 'touchdown') handleTouchdown();
    else if (contact === 'hard-impact') {
      combo = 1;
      announce(`HARD IMPACT! HULL ${Math.max(0, Math.round(plane.hull))}%`);
      CourierAudio.sfx.crashCrunch();
      burst(plane.x, plane.y, plane.z, 26, 'rgba(222,178,116,ALPHA)');
    } else if (contact === 'crashed') {
      burst(plane.x, plane.y, plane.z, 60, 'rgba(255,140,90,ALPHA)');
      endRun('lose', 'The canyon keeps another mail plane. The letters are fine, mostly.');
      return;
    }
    if (touchdownRollTimer > 0) {
      touchdownRollTimer -= dt;
      plane.throttle = Math.min(plane.throttle, 0.12);
      if (touchdownRollTimer <= 0) {
        const stars = landingReport ? landingReport.stars : 0;
        endRun(stars > 0 ? 'win' : 'lose',
          stars >= 3 ? 'A greaser! Copper Flats will talk about that landing for years.'
            : stars === 2 ? 'Mail delivered and aeroplane intact. A good day\'s work.'
              : stars === 1 ? 'Down in one piece, more or less. The mail made it.'
                : 'The mail arrived, but the aeroplane needs a new belly.');
        return;
      }
    }

    if (plane.stalled) {
      stallHornTimer -= dt;
      if (stallHornTimer <= 0) { CourierAudio.sfx.stallHorn(); stallHornTimer = 0.85; }
    }
    CourierAudio.updateEngine(plane.rpm, plane.speed, plane.stalled);
    stepParticles(dt);
  }

  /* ---------- cameras + rendering ---------- */
  function readouts() {
    const headingDeg = ((plane.heading * 180 / Math.PI) % 360 + 360) % 360;
    const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    return {
      altitudeFeet: BASE_ELEVATION_FT + plane.y * CourierPhysics.METRES_TO_FEET,
      speedKnots: plane.speed * CourierPhysics.MS_TO_KNOTS,
      headingDeg,
      compassPoint: points[Math.round(headingDeg / 45) % 8],
      verticalFpm: plane.verticalSpeed * 196.85,
    };
  }

  function missionInfo() {
    if (stage === 'rings') {
      return {
        stageLabel: `STAGE 1 OF 3 · RINGS ${ringsPassed}/7`,
        headline: `Thread gold ring ${nextRingIndex + 1} of 7`,
        detail: 'Follow the river north — centre the ring to keep the combo',
        nextRingIndex,
      };
    }
    if (stage === 'drop') {
      return {
        stageLabel: 'STAGE 2 OF 3 · PARCEL DROP',
        headline: 'Drop the mail on Copper Flats',
        detail: `Press B above the red target · ${parcelsLeft} parcel${parcelsLeft === 1 ? '' : 's'} aboard`,
        nextRingIndex,
      };
    }
    if (stage === 'land') {
      return {
        stageLabel: 'STAGE 3 OF 3 · LANDING',
        headline: 'Land on dirt strip 36',
        detail: 'Gear down (G), slow, straight, gentle sink — earn your stars',
        nextRingIndex,
      };
    }
    return { stageLabel: 'RUN COMPLETE', headline: 'Mail run finished', detail: '', nextRingIndex };
  }

  function currentTarget() {
    if (stage === 'rings' && nextRingIndex < CourierWorld.rings.length) {
      const ring = CourierWorld.rings[nextRingIndex];
      return { x: ring.x, y: ring.y, z: ring.z, label: `RING ${ring.index + 1}` };
    }
    if (stage === 'drop') {
      const t = CourierWorld.DROP_TARGET;
      return { x: t.x, y: CourierWorld.TOWN.groundY, z: t.z, label: 'DROP TARGET' };
    }
    if (stage === 'land') {
      const s = CourierWorld.STRIP;
      return { x: s.x, y: s.groundY, z: s.z - s.length / 2, label: 'STRIP 36' };
    }
    return null;
  }

  function buildCamera() {
    const cameraName = CAMERAS[cameraIndex];
    if (mode === 'menu') {
      const z = -1150 + Math.sin(time * 0.045) * 260;
      const x = CourierWorld.riverCenterX(z) - 120;
      return CourierRenderer.makeCamera(x, 168, z,
        Math.atan2(CourierWorld.riverCenterX(z + 500) - x, 500) + Math.sin(time * 0.03) * 0.08,
        -0.10, Math.sin(time * 0.05) * 0.03);
    }
    if (cameraName === 'cockpit') {
      const fwd = CourierPhysics.forwardVector(plane);
      return CourierRenderer.makeCamera(
        plane.x + fwd.x * 3, plane.y + 2.6, plane.z + fwd.z * 3,
        plane.heading, plane.pitch * 0.92, plane.bank * 0.82);
    }
    if (cameraName === 'tower') {
      const tx = CourierWorld.STRIP.x - 120;
      const tz = CourierWorld.STRIP.z - 330;
      const ty = CourierWorld.STRIP.groundY + 58;
      const dx = plane.x - tx, dy = plane.y - ty, dz = plane.z - tz;
      return CourierRenderer.makeCamera(tx, ty, tz,
        Math.atan2(dx, dz), Math.atan2(dy, Math.hypot(dx, dz)), 0);
    }
    // Chase: behind and above, banking with the aeroplane.
    const back = 36;
    const camX = plane.x - Math.sin(plane.heading) * back;
    const camZ = plane.z - Math.cos(plane.heading) * back;
    const camY = plane.y + 12.5 - plane.pitch * 9;
    return CourierRenderer.makeCamera(camX, camY, camZ,
      plane.heading, plane.pitch * 0.55 - 0.075, plane.bank * 0.52);
  }

  function draw() {
    const cam = buildCamera();
    CourierRenderer.drawWorld(ctx, {
      cam, plane, time,
      nextRingIndex: stage === 'rings' ? nextRingIndex : -1,
      dropActive: stage === 'drop',
      parcel, particles,
    });
    const cameraName = CAMERAS[cameraIndex];
    if (mode !== 'menu') {
      if (cameraName === 'cockpit') {
        CourierBiplane.drawCockpit(ctx, plane, readouts());
      } else if (cameraName === 'tower') {
        const p = CourierRenderer.project(cam, plane.x, plane.y, plane.z);
        if (p) {
          const s = clamp(150 / p.depth, 0.14, 1.15);
          const relative = Math.sin(plane.heading - cam.heading);
          CourierBiplane.drawSideBiplane(ctx, p.x, p.y, s, plane, relative < 0);
        }
      } else {
        const pitchOffset = clamp(-plane.pitch * 130, -70, 80);
        CourierBiplane.drawChaseBiplane(ctx, W / 2, 494 + pitchOffset, 0.96, plane, time);
      }
    }
    const hudState = {
      plane, readouts: readouts(), mission: missionInfo(),
      score, combo, message, messageAge, time, target: currentTarget(),
      cockpit: cameraName === 'cockpit' && mode !== 'menu',
    };
    if (mode === 'menu') {
      CourierHud.drawTitleMenu(ctx, hudState);
    } else {
      CourierHud.drawFlightHud(ctx, hudState);
      if (mode === 'paused') CourierHud.drawPauseCard(ctx);
      if (mode === 'ended') {
        CourierHud.drawEndScreen(ctx, {
          result, resultLine, score, ringsPassed, dropScore,
          landing: landingReport, elapsed,
        });
      }
    }
  }

  /* ---------- deterministic screenshot poses ---------- */
  function poseForScreenshot(shot) {
    resetRun();
    mode = 'flying';
    const rings = CourierWorld.rings;
    const placeBeforeRing = (ring, distance, heightOffset, bank) => {
      plane.x = ring.x - Math.sin(ring.heading) * distance;
      plane.z = ring.z - Math.cos(ring.heading) * distance;
      plane.y = ring.y + heightOffset;
      plane.heading = ring.heading;
      plane.bank = bank;
      plane.pitch = 0.02;
    };
    if (shot === 1) {
      // Cover: big chase biplane, giant ring ahead, canyon + river below.
      rings[0].passed = rings[1].passed = true;
      ringsPassed = 2; nextRingIndex = 2; score = 1750; combo = 3;
      placeBeforeRing(rings[2], 188, 9, -0.16);
      plane.speed = 54; plane.throttle = 0.82; plane.gearDown = true;
      plane.verticalSpeed = 1.2;
      announce('RING 2 THREADED! +1000');
      messageAge = 0.7;
    } else if (shot === 2) {
      // Cockpit: lit instruments, ring framed in the windscreen.
      rings[0].passed = rings[1].passed = rings[2].passed = true;
      ringsPassed = 3; nextRingIndex = 3; score = 3250; combo = 4;
      placeBeforeRing(rings[3], 242, 5, 0.14);
      plane.speed = 51; plane.throttle = 0.78; plane.gearDown = false;
      plane.verticalSpeed = -0.8;
      cameraIndex = 1;
      announce('');
      messageAge = 99;
    } else if (shot === 3) {
      // Banked over Copper Flats with balloons, on the parcel-drop stage.
      for (const ring of rings) ring.passed = true;
      ringsPassed = 7; nextRingIndex = 7; stage = 'drop';
      score = 6850; combo = 5;
      plane.x = CourierWorld.TOWN.x - 365;
      plane.z = CourierWorld.TOWN.z - 305;
      plane.y = CourierWorld.TOWN.groundY + 138;
      plane.heading = Math.atan2(CourierWorld.TOWN.x - plane.x, CourierWorld.TOWN.z - plane.z);
      plane.bank = 0.38; plane.pitch = -0.03;
      plane.speed = 49; plane.throttle = 0.74; plane.gearDown = false;
      plane.verticalSpeed = 0.6;
      announce('ALL RINGS! DROP THE MAIL (B)');
      messageAge = 0.9;
    } else if (shot === 4) {
      // Final approach to dirt strip 36, gear down, town behind.
      for (const ring of rings) ring.passed = true;
      ringsPassed = 7; nextRingIndex = 7; stage = 'land';
      score = 8150; combo = 1; dropScore = 1320;
      // Tower camera: touchdown roll on strip 36, windsock and town behind.
      plane.x = CourierWorld.STRIP.x + 6;
      plane.z = CourierWorld.STRIP.z - 150;
      plane.y = CourierWorld.STRIP.groundY + 2.4;
      plane.heading = 0.02; plane.bank = 0.03; plane.pitch = 0.045;
      plane.speed = 21; plane.throttle = 0.18; plane.gearDown = true;
      plane.verticalSpeed = -0.4;
      plane.onGround = true;
      cameraIndex = 2;
      announce('TOUCHDOWN ON STRIP 36!');
      messageAge = 0.8;
    }
    plane.rpm = 0.35 + plane.throttle * 0.8;
    prevPlanePos = { x: plane.x, y: plane.y, z: plane.z };
  }

  if (shotMode) {
    poseForScreenshot(shotMode);
    // Full-bleed 1280x720 frame so screenshots are the game itself.
    document.body.style.background = '#000';
    const stage = document.getElementById('stage');
    stage.style.padding = '0';
    stage.style.minHeight = '0';
    document.getElementById('fallback-note').style.display = 'none';
    canvas.style.width = '1280px';
    canvas.style.height = '720px';
    canvas.style.border = 'none';
    canvas.style.borderRadius = '0';
    canvas.style.boxShadow = 'none';
  }

  /* ---------- main loop ---------- */
  let lastTimestamp = performance.now();
  function frame(now) {
    const dt = clamp((now - lastTimestamp) / 1000, 0, 0.05);
    lastTimestamp = now;
    if (shotMode) {
      // Frozen pose, living details: prop, scarf, ring pulse, balloons.
      time += dt;
      plane.propAngle += dt * 34;
      plane.scarfPhase += dt * 8;
      messageAge += dt * 0.12;
    } else {
      update(dt);
    }
    draw();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  canvas.focus();

  // Small read-only handle for automated play-testing.
  window.__courier = {
    snapshot() {
      return {
        mode, stage, camera: CAMERAS[cameraIndex], score, combo,
        ringsPassed, nextRingIndex, parcelsLeft, dropScore,
        plane: {
          x: plane.x, y: plane.y, z: plane.z, heading: plane.heading,
          pitch: plane.pitch, bank: plane.bank, speed: plane.speed,
          hull: plane.hull, gearDown: plane.gearDown, stalled: plane.stalled,
          onGround: plane.onGround, throttle: plane.throttle,
        },
        landing: landingReport, result,
      };
    },
    start: startRun,
  };
})();
