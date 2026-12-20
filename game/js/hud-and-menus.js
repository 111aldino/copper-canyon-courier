/* Copper Canyon Courier — HUD and screens: giant ALT / SPD / HDG readouts,
   mission banner, score and hull, minimap, target arrow, the title menu,
   pause card and the end-of-run report with landing stars. */
'use strict';

const CourierHud = (() => {
  const { clamp, lerp } = CourierWorld;
  const W = 1280, H = 720;
  const INK = '#fff3d6';
  const AMBER = '#ffb703';
  const PANEL = 'rgba(38,20,12,0.86)';
  const PANEL_EDGE = 'rgba(255,183,3,0.55)';

  function panel(ctx, x, y, w, h, radius) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius || 14);
    ctx.fillStyle = PANEL;
    ctx.fill();
    ctx.strokeStyle = PANEL_EDGE;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function bigReadout(ctx, x, y, label, value, unit) {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = 'bold 17px Georgia, serif';
    ctx.fillStyle = AMBER;
    ctx.fillText(label, x, y);
    ctx.font = 'bold 52px Georgia, serif';
    ctx.fillStyle = INK;
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 3;
    ctx.fillText(value, x + 64, y + 4);
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    const valueWidth = ctx.measureText(value).width;
    ctx.font = 'bold 20px Georgia, serif';
    ctx.fillStyle = 'rgba(255,243,214,0.8)';
    ctx.fillText(unit, x + 72 + valueWidth, y + 4);
  }

  function barMeter(ctx, x, y, w, label, fraction, colour) {
    ctx.font = 'bold 14px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,243,214,0.85)';
    ctx.fillText(label, x, y + 4);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath();
    ctx.roundRect(x + 74, y - 9, w, 15, 7);
    ctx.fill();
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.roundRect(x + 74, y - 9, Math.max(0, w * clamp(fraction, 0, 1)), 15, 7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,243,214,0.35)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(x + 74, y - 9, w, 15, 7);
    ctx.stroke();
  }

  /* The always-on flight HUD. state carries readouts + mission + score. */
  function drawFlightHud(ctx, state) {
    const { plane, readouts, mission, score, combo, message, messageAge, time } = state;
    // Giant instruments, top-left.
    panel(ctx, 18, 16, 356, 196, 16);
    bigReadout(ctx, 38, 74, 'ALT', String(Math.round(readouts.altitudeFeet)), 'ft');
    bigReadout(ctx, 38, 136, 'SPD', String(Math.round(readouts.speedKnots)), 'kt');
    bigReadout(ctx, 38, 198, 'HDG',
      `${String(Math.round(readouts.headingDeg) % 360).padStart(3, '0')}°`,
      readouts.compassPoint);
    // Vertical speed chip.
    const vsi = Math.round(readouts.verticalFpm / 50) * 50;
    ctx.font = 'bold 17px Georgia, serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = vsi >= 0 ? '#8fe3b0' : '#ffb59a';
    ctx.fillText(`${vsi >= 0 ? '▲' : '▼'} ${Math.abs(vsi)} fpm`, 356, 74);

    // Mission banner, top-centre.
    panel(ctx, 404, 16, 472, 92, 16);
    ctx.textAlign = 'center';
    ctx.font = 'bold 16px Georgia, serif';
    ctx.fillStyle = AMBER;
    ctx.fillText(`✉  MAIL RUN · ${mission.stageLabel}`, W / 2, 44);
    ctx.font = 'bold 25px Georgia, serif';
    ctx.fillStyle = INK;
    ctx.fillText(mission.headline, W / 2, 76);
    ctx.font = '17px Georgia, serif';
    ctx.fillStyle = 'rgba(255,243,214,0.85)';
    ctx.fillText(mission.detail, W / 2, 100);

    // Score, combo, hull, throttle, boost — top-right.
    panel(ctx, 906, 16, 356, 196, 16);
    ctx.textAlign = 'left';
    ctx.font = 'bold 16px Georgia, serif';
    ctx.fillStyle = AMBER;
    ctx.fillText('SCORE', 928, 46);
    ctx.font = 'bold 44px Georgia, serif';
    ctx.fillStyle = INK;
    ctx.fillText(score.toLocaleString('en-US'), 928, 90);
    if (combo > 1) {
      const pulse = 1 + Math.sin(time * 6) * 0.07;
      ctx.save();
      ctx.translate(1188, 66);
      ctx.scale(pulse, pulse);
      ctx.font = 'bold 27px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd166';
      ctx.fillText(`×${combo}`, 0, 0);
      ctx.font = 'bold 13px Georgia, serif';
      ctx.fillText('COMBO', 0, 20);
      ctx.restore();
    }
    barMeter(ctx, 928, 122, 196, 'HULL', plane.hull / 100,
      plane.hull > 50 ? '#5adc82' : plane.hull > 25 ? '#ffb703' : '#ff5a46');
    barMeter(ctx, 928, 152, 196, 'THR', plane.throttle, '#7fd4c1');
    barMeter(ctx, 928, 182, 196, 'BOOST', 1 - plane.boostHeat,
      plane.boostHeat > 0.85 ? '#ff5a46' : '#ffb703');
    ctx.font = 'bold 15px Georgia, serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = plane.gearDown ? '#8fe3b0' : '#ffb59a';
    ctx.fillText(plane.gearDown ? 'GEAR ▼ DOWN' : 'GEAR ▲ UP', 1242, 204);

    // Stall warning + damage vignette.
    if (plane.stalled && Math.sin(time * 9) > -0.25) {
      ctx.font = 'bold 40px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ff5a46';
      ctx.shadowColor = 'rgba(0,0,0,0.7)';
      ctx.shadowBlur = 8;
      ctx.fillText('⚠ STALL — NOSE DOWN ⚠', W / 2, 168);
      ctx.shadowBlur = 0;
    }
    if (plane.damageFlash > 0) {
      const vignette = ctx.createRadialGradient(W / 2, H / 2, H * 0.32, W / 2, H / 2, H * 0.78);
      vignette.addColorStop(0, 'rgba(200,30,20,0)');
      vignette.addColorStop(1, `rgba(200,30,20,${plane.damageFlash * 0.5})`);
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, W, H);
    }
    // Centre toast message (ring passed, parcel away, ...).
    if (message && messageAge < 2.6) {
      const alpha = clamp(1 - Math.max(0, messageAge - 1.9) / 0.7, 0, 1);
      const rise = Math.min(1, messageAge * 3) * 10;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = 'bold 38px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffe9a3';
      ctx.shadowColor = 'rgba(60,26,8,0.85)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 3;
      ctx.fillText(message, W / 2, 238 - rise);
      ctx.restore();
    }
    // Controls reminder, bottom-left, small.
    ctx.font = '15px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,243,214,0.75)';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 4;
    ctx.fillText('W/S pitch · A/D bank · Shift boost · C camera · G gear · B drop · P pause', 22, H - 18);
    ctx.shadowBlur = 0;

    if (!state.cockpit) drawMinimap(ctx, state);
    if (state.target && !state.plane.onGround) drawTargetArrow(ctx, state);
  }

  /* Parchment minimap: river, town, strip, rings, the aeroplane. */
  function drawMinimap(ctx, state) {
    const mapX = W - 216, mapY = H - 256, mapW = 198, mapH = 232;
    panel(ctx, mapX - 8, mapY - 30, mapW + 16, mapH + 40, 14);
    ctx.font = 'bold 14px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = AMBER;
    ctx.fillText('COPPER CANYON', mapX + mapW / 2, mapY - 10);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(mapX, mapY, mapW, mapH, 9);
    ctx.clip();
    ctx.fillStyle = '#e8cf9f';
    ctx.fillRect(mapX, mapY, mapW, mapH);
    const toMap = (x, z) => ({
      x: mapX + ((x + 1700) / 3400) * mapW,
      y: mapY + mapH - ((z + 2600) / 6200) * mapH,
    });
    // Canyon walls shading either side of the river.
    ctx.strokeStyle = 'rgba(168,84,44,0.5)';
    ctx.lineWidth = 17;
    ctx.beginPath();
    for (let z = -2600; z <= 3600; z += 140) {
      const p = toMap(CourierWorld.riverCenterX(z), z);
      if (z === -2600) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    ctx.strokeStyle = '#26b2b2';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    for (let z = -2600; z <= 3600; z += 140) {
      const p = toMap(CourierWorld.riverCenterX(z), z);
      if (z === -2600) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    // Town + strip.
    const town = toMap(CourierWorld.TOWN.x, CourierWorld.TOWN.z);
    ctx.fillStyle = '#8a5a30';
    for (let i = 0; i < 9; i++) {
      ctx.fillRect(town.x - 13 + (i % 3) * 10, town.y - 9 + Math.floor(i / 3) * 9, 7, 6);
    }
    ctx.font = 'bold 10px Georgia, serif';
    ctx.fillStyle = '#6e4522';
    ctx.fillText('COPPER FLATS', town.x, town.y + 24);
    const stripTop = toMap(CourierWorld.STRIP.x, CourierWorld.STRIP.z + CourierWorld.STRIP.length / 2);
    const stripBottom = toMap(CourierWorld.STRIP.x, CourierWorld.STRIP.z - CourierWorld.STRIP.length / 2);
    ctx.strokeStyle = '#5a3a22';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(stripBottom.x, stripBottom.y);
    ctx.lineTo(stripTop.x, stripTop.y);
    ctx.stroke();
    // Drop target + rings.
    const drop = toMap(CourierWorld.DROP_TARGET.x, CourierWorld.DROP_TARGET.z);
    ctx.beginPath();
    ctx.arc(drop.x, drop.y, 7, 0, Math.PI * 2);
    ctx.strokeStyle = '#c93b2e';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    CourierWorld.rings.forEach((ring, i) => {
      const p = toMap(ring.x, ring.z);
      ctx.beginPath();
      ctx.arc(p.x, p.y, i === state.mission.nextRingIndex ? 7 : 5, 0, Math.PI * 2);
      ctx.fillStyle = ring.passed ? '#2ea88c' : i === state.mission.nextRingIndex ? '#ffb703' : '#c9a86a';
      ctx.fill();
      ctx.strokeStyle = '#6e4522';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    });
    // Balloons as tiny dots.
    ctx.fillStyle = '#7b3f98';
    for (const balloon of CourierWorld.balloons) {
      const p = toMap(balloon.x, balloon.z);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // The aeroplane arrow.
    const planePoint = toMap(state.plane.x, state.plane.z);
    ctx.save();
    ctx.translate(planePoint.x, planePoint.y);
    ctx.rotate(state.plane.heading);
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(7, 8);
    ctx.lineTo(0, 4);
    ctx.lineTo(-7, 8);
    ctx.closePath();
    ctx.fillStyle = '#c93b2e';
    ctx.fill();
    ctx.strokeStyle = '#fff3d6';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
    ctx.restore();
    ctx.font = 'bold 13px Georgia, serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = AMBER;
    ctx.fillText('N ▲', mapX + mapW, mapY + 16);
  }

  /* Edge arrow pointing at the current objective when it is off-centre. */
  function drawTargetArrow(ctx, state) {
    const { plane, target, time } = state;
    const dx = target.x - plane.x, dz = target.z - plane.z;
    const distance = Math.hypot(dx, dz);
    const bearing = Math.atan2(dx, dz);
    let relative = bearing - plane.heading;
    while (relative > Math.PI) relative -= Math.PI * 2;
    while (relative < -Math.PI) relative += Math.PI * 2;
    if (Math.abs(relative) < 0.14 && distance < 900) return; // already lined up
    const cx = W / 2 + Math.sin(relative) * 330;
    const cy = 300 - Math.cos(relative) * 118 + Math.sin(time * 3) * 4;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(relative);
    ctx.beginPath();
    ctx.moveTo(0, -26);
    ctx.lineTo(17, 14);
    ctx.lineTo(0, 5);
    ctx.lineTo(-17, 14);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,183,3,0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(90,40,10,0.9)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.restore();
    ctx.font = 'bold 19px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = INK;
    ctx.shadowColor = 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = 5;
    ctx.fillText(`${target.label} · ${distance >= 1000
      ? `${(distance / 1000).toFixed(1)} km` : `${Math.round(distance)} m`}`, cx, cy + 44);
    ctx.shadowBlur = 0;
  }

  /* ---------- title menu ---------- */
  const CONTROL_ROWS = [
    ['W / S or ↑ ↓', 'pitch nose down / up'],
    ['A / D or ← →', 'bank left / right (turns you)'],
    ['Mouse drag', 'steer by dragging, wheel = throttle'],
    ['Shift / Ctrl', 'boost / airbrake'],
    ['R / F', 'throttle up / down'],
    ['C', 'camera: chase · cockpit · tower'],
    ['G', 'landing gear up / down'],
    ['B', 'drop the mail parcel'],
    ['P · M', 'pause · mute'],
  ];

  function drawTitleMenu(ctx, state) {
    // Warm dusk wash so the canyon still shows behind the card.
    const wash = ctx.createLinearGradient(0, 0, 0, H);
    wash.addColorStop(0, 'rgba(46,20,40,0.42)');
    wash.addColorStop(0.6, 'rgba(80,32,18,0.30)');
    wash.addColorStop(1, 'rgba(40,16,10,0.55)');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, W, H);

    ctx.textAlign = 'center';
    ctx.font = 'bold 21px Georgia, serif';
    ctx.fillStyle = '#ffd98a';
    ctx.shadowColor = 'rgba(0,0,0,0.7)';
    ctx.shadowBlur = 8;
    ctx.fillText('✉  THE GOLDEN-HOUR MAIL RUN  ✉', W / 2, 74);
    ctx.font = 'bold 92px Georgia, serif';
    ctx.fillStyle = '#fff3d6';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 5;
    ctx.fillText('COPPER CANYON', W / 2, 158);
    ctx.font = 'bold 92px Georgia, serif';
    ctx.fillStyle = AMBER;
    ctx.fillText('COURIER', W / 2, 244);
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.font = 'italic 23px Georgia, serif';
    ctx.fillStyle = 'rgba(255,243,214,0.95)';
    ctx.fillText('Thread seven gold rings down the canyon, drop the mail on Copper Flats,', W / 2, 288);
    ctx.fillText('then grease the landing on the dirt strip before the light goes.', W / 2, 318);

    // Controls card, left; mission card, right.
    panel(ctx, 86, 352, 520, 292, 18);
    ctx.textAlign = 'left';
    ctx.font = 'bold 21px Georgia, serif';
    ctx.fillStyle = AMBER;
    ctx.fillText('CONTROLS', 116, 390);
    ctx.font = '18px Georgia, serif';
    CONTROL_ROWS.forEach(([key, what], i) => {
      const y = 422 + i * 25;
      ctx.fillStyle = '#ffd98a';
      ctx.font = 'bold 17px Georgia, serif';
      ctx.fillText(key, 116, y);
      ctx.fillStyle = 'rgba(255,243,214,0.92)';
      ctx.font = '17px Georgia, serif';
      ctx.fillText(what, 292, y);
    });

    panel(ctx, 674, 352, 520, 292, 18);
    ctx.font = 'bold 21px Georgia, serif';
    ctx.fillStyle = AMBER;
    ctx.fillText('THE RUN', 704, 390);
    const missions = [
      ['1 · RINGS', 'Fly through all 7 gold rings over the river.'],
      ['2 · DROP', 'Press B above the red target in Copper Flats.'],
      ['3 · LAND', 'Gear down, slow and straight onto strip 36.'],
    ];
    missions.forEach(([title, text], i) => {
      const y = 428 + i * 62;
      ctx.font = 'bold 20px Georgia, serif';
      ctx.fillStyle = '#ffd98a';
      ctx.fillText(title, 704, y);
      ctx.font = '17px Georgia, serif';
      ctx.fillStyle = 'rgba(255,243,214,0.92)';
      ctx.fillText(text, 704, y + 26);
    });
    ctx.font = 'italic 16px Georgia, serif';
    ctx.fillStyle = 'rgba(255,243,214,0.75)';
    ctx.fillText('Mind the balloons, the canyon walls and the stall.', 704, 622);

    // Start button (the game also listens for Enter / click anywhere).
    const pulse = 1 + Math.sin(state.time * 3.4) * 0.025;
    ctx.save();
    ctx.translate(W / 2, 678);
    ctx.scale(pulse, pulse);
    ctx.beginPath();
    ctx.roundRect(-218, -27, 436, 54, 27);
    const buttonGrad = ctx.createLinearGradient(0, -27, 0, 27);
    buttonGrad.addColorStop(0, '#ffb703');
    buttonGrad.addColorStop(1, '#e2703a');
    ctx.fillStyle = buttonGrad;
    ctx.fill();
    ctx.strokeStyle = '#7d3b26';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.font = 'bold 26px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#4a2410';
    ctx.fillText('▶  START THE MAIL RUN  (Enter)', 0, 9);
    ctx.restore();
  }

  function drawPauseCard(ctx) {
    ctx.fillStyle = 'rgba(30,14,10,0.55)';
    ctx.fillRect(0, 0, W, H);
    panel(ctx, W / 2 - 260, H / 2 - 150, 520, 300, 20);
    ctx.textAlign = 'center';
    ctx.font = 'bold 52px Georgia, serif';
    ctx.fillStyle = INK;
    ctx.fillText('PAUSED', W / 2, H / 2 - 62);
    ctx.font = '21px Georgia, serif';
    ctx.fillStyle = 'rgba(255,243,214,0.92)';
    ctx.fillText('The mail waits for no one — except now.', W / 2, H / 2 - 18);
    ctx.font = 'bold 22px Georgia, serif';
    ctx.fillStyle = AMBER;
    ctx.fillText('P resume · R restart run · C camera', W / 2, H / 2 + 42);
    ctx.font = '18px Georgia, serif';
    ctx.fillStyle = 'rgba(255,243,214,0.8)';
    ctx.fillText('W/S pitch · A/D bank · Shift boost · B drop · G gear', W / 2, H / 2 + 84);
  }

  function drawStars(ctx, cx, cy, earned, size) {
    for (let i = 0; i < 3; i++) {
      const x = cx + (i - 1) * size * 2.5;
      ctx.save();
      ctx.translate(x, cy);
      ctx.beginPath();
      for (let p = 0; p < 10; p++) {
        const r = p % 2 === 0 ? size : size * 0.45;
        const a = -Math.PI / 2 + (p / 10) * Math.PI * 2;
        if (p === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fillStyle = i < earned ? '#ffb703' : 'rgba(255,243,214,0.18)';
      ctx.fill();
      ctx.strokeStyle = i < earned ? '#c77414' : 'rgba(255,243,214,0.4)';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.restore();
    }
  }

  /* End-of-run report: win, crash, or a landing that ended the run. */
  function drawEndScreen(ctx, state) {
    const { result, score, ringsPassed, dropScore, landing, elapsed } = state;
    ctx.fillStyle = 'rgba(30,14,10,0.52)';
    ctx.fillRect(0, 0, W, H);
    panel(ctx, W / 2 - 360, 92, 720, 536, 22);
    ctx.textAlign = 'center';
    const won = result === 'win';
    ctx.font = 'bold 58px Georgia, serif';
    ctx.fillStyle = won ? '#ffd166' : '#ff8a70';
    ctx.fillText(won ? '✉ MAIL DELIVERED!' : 'RUN OVER', W / 2, 172);
    ctx.font = 'italic 22px Georgia, serif';
    ctx.fillStyle = 'rgba(255,243,214,0.92)';
    ctx.fillText(state.resultLine, W / 2, 212);
    if (landing) drawStars(ctx, W / 2, 276, landing.stars, 34);
    const rows = [
      ['Gold rings threaded', `${ringsPassed} / 7`],
      ['Parcel drop', dropScore === null ? 'never dropped' : `${dropScore} pts`],
      ['Landing', landing ? `${landing.stars}★ · ${landing.notes.join(', ')}` : '—'],
      ['Flight time', `${Math.floor(elapsed / 60)}:${String(Math.floor(elapsed % 60)).padStart(2, '0')}`],
    ];
    ctx.font = '21px Georgia, serif';
    rows.forEach(([label, value], i) => {
      const y = 348 + i * 44;
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(255,243,214,0.8)';
      ctx.fillText(label, W / 2 - 310, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = INK;
      ctx.font = 'bold 21px Georgia, serif';
      ctx.fillText(value, W / 2 + 310, y);
      ctx.font = '21px Georgia, serif';
    });
    ctx.textAlign = 'center';
    ctx.font = 'bold 20px Georgia, serif';
    ctx.fillStyle = AMBER;
    ctx.fillText('FINAL SCORE', W / 2, 540);
    ctx.font = 'bold 56px Georgia, serif';
    ctx.fillStyle = INK;
    ctx.fillText(score.toLocaleString('en-US'), W / 2, 592);
    ctx.font = 'bold 22px Georgia, serif';
    ctx.fillStyle = '#ffd98a';
    ctx.fillText('Press R or Enter to fly the run again', W / 2, 640);
  }

  return { drawFlightHud, drawTitleMenu, drawPauseCard, drawEndScreen, panel, bigReadout };
})();
