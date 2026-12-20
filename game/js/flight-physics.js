/* Copper Canyon Courier — flight model for a fabric-and-spruce mail biplane.
   Lift, drag, banked turns, pitch/speed trade, stall, boost, canyon wind,
   hull damage and the judged dirt-strip landing all live here. */
'use strict';

const CourierPhysics = (() => {
  const { clamp, lerp } = CourierWorld;
  const GRAVITY = 9.81;
  const STALL_SPEED = 21;      // m/s, about 41 knots
  const CRUISE_SPEED = 52;     // m/s, about 101 knots
  const MAX_SPEED = 86;        // m/s in a boosted dive
  const METRES_TO_FEET = 3.28084;
  const MS_TO_KNOTS = 1.94384;

  function createBiplaneState() {
    const s = CourierWorld.START;
    return {
      x: s.x, y: s.y, z: s.z,
      heading: s.heading,       // radians, 0 = north (+z), clockwise from above
      pitch: 0,                  // radians, positive = nose up
      bank: 0,                   // radians, positive = right wing down
      speed: 47,                 // m/s along the flight path
      verticalSpeed: 0,          // m/s, for the variometer and landing judge
      throttle: 0.72,            // 0..1
      boostHeat: 0,              // 0..1, boost overheats if held forever
      gearDown: true,
      hull: 100,                 // percent
      rpm: 0.72,
      stalled: false,
      onGround: false,
      propAngle: 0,
      scarfPhase: 0,
      shake: 0,                  // camera shake from stall / damage
      windX: 0, windZ: 0,
      damageFlash: 0,
      lastTouchdown: null,
    };
  }

  function forwardVector(plane) {
    const cp = Math.cos(plane.pitch);
    return {
      x: Math.sin(plane.heading) * cp,
      y: Math.sin(plane.pitch),
      z: Math.cos(plane.heading) * cp,
    };
  }
  function rightVector(plane) {
    return { x: Math.cos(plane.heading), y: 0, z: -Math.sin(plane.heading) };
  }

  /* Canyon wind: a steady westerly plus thermal gusts off the sunlit walls. */
  function sampleWind(plane, timeSeconds) {
    const gust = Math.sin(timeSeconds * 0.7 + plane.z * 0.004)
      + 0.6 * Math.sin(timeSeconds * 1.9 + plane.x * 0.006);
    const nearWall = clamp(1 - Math.abs(plane.x - CourierWorld.riverCenterX(plane.z)) / 420, 0, 1);
    return {
      x: 3.2 + gust * 1.8,
      z: -1.1 + gust * 0.9,
      lift: nearWall * Math.max(0, gust) * 1.6, // ridge lift along the wall
      turbulence: nearWall * Math.abs(gust) * 0.5,
    };
  }

  /* One physics step. controls: {pitchInput, rollInput, boost, brake,
     throttleDelta, steerX, steerY} with inputs in -1..1. */
  function stepBiplane(plane, controls, dt, timeSeconds) {
    const wind = sampleWind(plane, timeSeconds);
    plane.windX = wind.x; plane.windZ = wind.z;

    // Throttle lever (R/F or mouse wheel), boost on Shift.
    plane.throttle = clamp(plane.throttle + (controls.throttleDelta || 0) * dt * 0.55, 0, 1);
    const boosting = controls.boost && plane.boostHeat < 1;
    plane.boostHeat = clamp(plane.boostHeat + (boosting ? dt * 0.16 : -dt * 0.3), 0, 1);
    const enginePower = plane.throttle * (boosting ? 1.55 : 1);

    // Bank: ailerons roll toward the input, dihedral eases back to level.
    const targetBank = clamp((controls.rollInput || 0) + (controls.steerX || 0), -1, 1) * 1.05;
    plane.bank += (targetBank - plane.bank) * Math.min(1, dt * 3.4);
    if (!controls.rollInput && !controls.steerX) {
      plane.bank += (0 - plane.bank) * Math.min(1, dt * 0.55);
    }

    // Pitch: elevator, plus the nose drops on its own in a stall.
    const pitchInput = clamp((controls.pitchInput || 0) + (controls.steerY || 0), -1, 1);
    plane.pitch += pitchInput * dt * 0.85;
    if (!pitchInput) plane.pitch += (0 - plane.pitch) * Math.min(1, dt * 0.30); // trim
    plane.stalled = plane.speed < STALL_SPEED && !plane.onGround;
    if (plane.stalled) plane.pitch -= dt * 0.75;
    plane.pitch = clamp(plane.pitch, -0.72, 0.62);

    // Banked turn: heading rate from lift tilted sideways.
    const turnRate = (GRAVITY * Math.tan(clamp(plane.bank, -1.15, 1.15)))
      / Math.max(18, plane.speed);
    plane.heading += turnRate * dt;

    // Speed: engine thrust against drag, gravity along the flight path,
    // gear and airbrake drag, stall drag.
    const dragBase = 0.0028 * plane.speed * plane.speed;
    const gearDrag = plane.gearDown ? 1.1 : 0;
    const brakeDrag = controls.brake ? 5.0 : 0;
    const stallDrag = plane.stalled ? 4.5 : 0;
    const thrust = enginePower * 13.5;
    const gravityAlongPath = -GRAVITY * Math.sin(plane.pitch);
    plane.speed += (thrust - dragBase - gearDrag - brakeDrag - stallDrag
      + gravityAlongPath) * dt * 0.62;
    plane.speed = clamp(plane.speed, 9, MAX_SPEED);

    // Move along the flight path, plus wind drift and ridge lift.
    const fwd = forwardVector(plane);
    const sinkInStall = plane.stalled ? (STALL_SPEED - plane.speed) * 0.55 : 0;
    const prevY = plane.y;
    plane.x += (fwd.x * plane.speed + wind.x) * dt;
    plane.z += (fwd.z * plane.speed + wind.z) * dt;
    plane.y += (fwd.y * plane.speed + wind.lift - sinkInStall) * dt;
    plane.verticalSpeed = lerp(plane.verticalSpeed, (plane.y - prevY) / Math.max(dt, 0.001), 0.35);

    // Soft ceiling and world edge: nudge back toward the canyon.
    if (plane.y > 620) plane.y = 620;
    const edge = 3400;
    if (Math.abs(plane.x) > edge || Math.abs(plane.z) > edge + 600) {
      const home = Math.atan2(-plane.x, -plane.z);
      let diff = home - plane.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      plane.heading += diff * dt * 0.35;
    }

    plane.rpm = lerp(plane.rpm, 0.25 + enginePower * 0.85, Math.min(1, dt * 2.5));
    plane.propAngle += dt * (14 + plane.rpm * 46);
    plane.scarfPhase += dt * (6 + plane.speed * 0.16);
    plane.shake = Math.max(0, plane.shake - dt * 2.2)
      + (plane.stalled ? dt * 1.4 : 0) + wind.turbulence * dt * 0.22;
    plane.shake = Math.min(plane.shake, 1);
    plane.damageFlash = Math.max(0, plane.damageFlash - dt * 1.6);
    return wind;
  }

  /* Judge a touchdown on the dirt strip: sink, speed, alignment, gear. */
  function judgeLanding(plane) {
    const strip = CourierWorld.STRIP;
    const alongStrip = Math.abs(plane.z - strip.z) < strip.length / 2;
    const acrossStrip = Math.abs(plane.x - strip.x) < strip.width / 2 + 6;
    let headingError = Math.abs(((plane.heading % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2));
    if (headingError > Math.PI) headingError = Math.PI * 2 - headingError;
    const sink = -plane.verticalSpeed; // positive = descending fast
    const notes = [];
    let stars = 3;
    if (!plane.gearDown) { stars = 0; notes.push('belly landing — gear was up!'); }
    if (sink > 4.6) { stars = Math.min(stars, 1); notes.push('dropped it in hard'); }
    else if (sink > 2.6) { stars = Math.min(stars, 2); notes.push('firm arrival'); }
    else notes.push('greased it on');
    if (plane.speed > 46) { stars = Math.min(stars, 1); notes.push('way too fast'); }
    else if (plane.speed > 36) { stars = Math.min(stars, 2); notes.push('a touch hot'); }
    else notes.push('perfect approach speed');
    if (headingError > 0.32) { stars = Math.min(stars, 1); notes.push('crabbed across the strip'); }
    else if (headingError > 0.16) { stars = Math.min(stars, 2); notes.push('slight drift'); }
    else notes.push('straight down the centreline');
    if (Math.abs(plane.bank) > 0.3) { stars = Math.min(stars, 1); notes.push('one wing low'); }
    return {
      onStrip: alongStrip && acrossStrip,
      stars: Math.max(0, stars),
      sinkRate: sink,
      speedKnots: plane.speed * MS_TO_KNOTS,
      headingErrorDeg: headingError * 180 / Math.PI,
      notes,
    };
  }

  /* Terrain / balloon contact. Returns an event string or null. Mutates the
     plane for bounces and crash landings; the caller scores the result. */
  function resolveGroundContact(plane) {
    const groundY = CourierWorld.terrainHeight(plane.x, plane.z);
    const gearHeight = plane.gearDown ? 2.2 : 1.1;
    if (plane.y > groundY + gearHeight) { plane.onGround = false; return null; }
    const strip = CourierWorld.STRIP;
    const nearStrip = Math.abs(plane.x - strip.x) < strip.width && Math.abs(plane.z - strip.z) < strip.length / 2 + 60;
    const gentle = -plane.verticalSpeed < 6.5 && plane.speed < 52 && Math.abs(plane.bank) < 0.55;
    plane.y = groundY + gearHeight;
    if (gentle && (nearStrip || CourierWorld.groundSlope(plane.x, plane.z) < 0.32)) {
      const wasAirborne = !plane.onGround;
      plane.onGround = true;
      plane.pitch += (0 - plane.pitch) * 0.4;
      plane.bank += (0 - plane.bank) * 0.4;
      // Rolling friction; throttle can still taxi / take off again.
      plane.speed = Math.max(0, plane.speed - (plane.throttle > 0.75 ? 1.2 : 6.5) * 0.016);
      if (plane.speed > 30 && plane.throttle > 0.8) plane.onGround = false;
      return wasAirborne ? 'touchdown' : 'rolling';
    }
    // Hard arrival: bounce, bend the airframe, maybe end the run.
    const impact = clamp((-plane.verticalSpeed - 3) * 7 + (plane.speed - 40) * 0.8, 8, 70);
    plane.hull -= impact;
    plane.shake = 1;
    plane.damageFlash = 1;
    plane.y = groundY + gearHeight + 3;
    plane.pitch = Math.max(plane.pitch, 0.12);
    plane.speed *= 0.72;
    plane.onGround = false;
    return plane.hull <= 0 ? 'crashed' : 'hard-impact';
  }

  function balloonCollision(plane, balloons) {
    for (const b of balloons) {
      const d = Math.hypot(plane.x - b.x, plane.y - b.y, plane.z - b.z);
      if (d < b.radius + 6) return b;
    }
    return null;
  }

  /* The mail parcel: simple ballistic drop with a little drag and a parachute. */
  function createParcel(plane) {
    const fwd = forwardVector(plane);
    return {
      x: plane.x, y: plane.y - 2, z: plane.z,
      vx: fwd.x * plane.speed * 0.92, vy: fwd.y * plane.speed,
      vz: fwd.z * plane.speed * 0.92,
      landed: false, landX: 0, landZ: 0, sway: 0,
    };
  }
  function stepParcel(parcel, dt) {
    if (parcel.landed) return;
    parcel.sway += dt * 2.4;
    parcel.vy -= GRAVITY * dt * (parcel.vy < -7 ? 0.25 : 1); // chute opens
    parcel.vx *= (1 - dt * 0.35);
    parcel.vz *= (1 - dt * 0.35);
    parcel.x += (parcel.vx + Math.sin(parcel.sway) * 1.6) * dt;
    parcel.y += parcel.vy * dt;
    parcel.z += parcel.vz * dt;
    const groundY = CourierWorld.terrainHeight(parcel.x, parcel.z);
    if (parcel.y <= groundY + 1) {
      parcel.y = groundY + 1;
      parcel.landed = true;
      parcel.landX = parcel.x; parcel.landZ = parcel.z;
    }
  }

  return {
    STALL_SPEED, CRUISE_SPEED, MAX_SPEED, METRES_TO_FEET, MS_TO_KNOTS,
    createBiplaneState, forwardVector, rightVector, sampleWind,
    stepBiplane, judgeLanding, resolveGroundContact,
    balloonCollision, createParcel, stepParcel,
  };
})();
