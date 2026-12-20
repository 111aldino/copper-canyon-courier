/* Copper Canyon Courier — the aeroplane herself, drawn with canvas paths:
   a cream-and-copper mail biplane with double wings, struts and rigging,
   a spinning prop blur, a scarfed pilot, and a lit wooden cockpit panel
   with five working instruments. */
'use strict';

const CourierBiplane = (() => {
  const { clamp } = CourierWorld;
  const CREAM = '#f6e7c8';
  const CREAM_SHADE = '#e3c491';
  const COPPER = '#c1552b';
  const COPPER_DARK = '#8f3a1c';
  const TEAL = '#1f7a8c';
  const LEATHER = '#6e4522';
  const WOOD = '#7a4a26';

  function roundedWing(ctx, x, y, halfSpan, chord, tipColour) {
    // One glossy wing panel, tip to tip, with rib stitching.
    const grad = ctx.createLinearGradient(0, y - chord / 2, 0, y + chord / 2);
    grad.addColorStop(0, '#fff6dd');
    grad.addColorStop(0.45, CREAM);
    grad.addColorStop(1, CREAM_SHADE);
    ctx.beginPath();
    ctx.moveTo(-halfSpan, y - chord * 0.18);
    ctx.quadraticCurveTo(-halfSpan - chord * 0.28, y, -halfSpan, y + chord * 0.30);
    ctx.lineTo(halfSpan, y + chord * 0.30);
    ctx.quadraticCurveTo(halfSpan + chord * 0.28, y, halfSpan, y - chord * 0.18);
    ctx.quadraticCurveTo(0, y - chord * 0.62, -halfSpan, y - chord * 0.18);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,70,34,0.55)';
    ctx.lineWidth = Math.max(1, chord * 0.035);
    ctx.stroke();
    // Copper tip bands.
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(side > 0 ? halfSpan * 0.78 : -halfSpan - chord * 0.3, y - chord * 0.7,
        halfSpan * 0.24 + chord * 0.3, chord * 1.4);
      ctx.clip();
      ctx.beginPath();
      ctx.moveTo(-halfSpan, y - chord * 0.18);
      ctx.quadraticCurveTo(-halfSpan - chord * 0.28, y, -halfSpan, y + chord * 0.30);
      ctx.lineTo(halfSpan, y + chord * 0.30);
      ctx.quadraticCurveTo(halfSpan + chord * 0.28, y, halfSpan, y - chord * 0.18);
      ctx.quadraticCurveTo(0, y - chord * 0.62, -halfSpan, y - chord * 0.18);
      ctx.closePath();
      ctx.fillStyle = tipColour;
      ctx.fill();
      ctx.restore();
    }
    // Rib tapes + aileron hinge line.
    ctx.strokeStyle = 'rgba(160,110,60,0.4)';
    ctx.lineWidth = Math.max(1, chord * 0.028);
    for (let i = -7; i <= 7; i++) {
      if (i === 0) continue;
      const rx = (i / 7.6) * halfSpan;
      ctx.beginPath();
      ctx.moveTo(rx, y - chord * 0.34);
      ctx.lineTo(rx, y + chord * 0.28);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(-halfSpan * 0.97, y + chord * 0.14);
    ctx.lineTo(halfSpan * 0.97, y + chord * 0.14);
    ctx.strokeStyle = 'rgba(120,70,34,0.5)';
    ctx.stroke();
  }

  function drawWheel(ctx, x, y, r) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = '#2b2320';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, r * 0.58, 0, Math.PI * 2);
    ctx.fillStyle = '#d9c9a3';
    ctx.fill();
    ctx.strokeStyle = '#8a6a42';
    ctx.lineWidth = Math.max(1, r * 0.1);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(x, y, r * 0.2, 0, Math.PI * 2);
    ctx.fillStyle = COPPER_DARK;
    ctx.fill();
  }

  function drawPropBlur(ctx, x, y, radius, angle, rpm) {
    ctx.save();
    ctx.translate(x, y);
    // Translucent disc with a bright rim arc.
    ctx.beginPath();
    ctx.ellipse(0, 0, radius, radius * 0.94, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(70,44,30,${0.10 + rpm * 0.10})`;
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0, 0, radius, radius * 0.94, 0, angle, angle + Math.PI * 1.25);
    ctx.strokeStyle = 'rgba(255,230,190,0.5)';
    ctx.lineWidth = Math.max(2, radius * 0.045);
    ctx.stroke();
    // Two blurred blades sweeping.
    for (const offset of [0, Math.PI]) {
      ctx.save();
      ctx.rotate(angle + offset);
      const blade = ctx.createLinearGradient(0, 0, 0, -radius);
      blade.addColorStop(0, 'rgba(90,52,28,0.9)');
      blade.addColorStop(0.8, 'rgba(140,84,40,0.55)');
      blade.addColorStop(1, 'rgba(246,231,200,0.75)');
      ctx.beginPath();
      ctx.moveTo(-radius * 0.07, 0);
      ctx.quadraticCurveTo(-radius * 0.11, -radius * 0.7, 0, -radius);
      ctx.quadraticCurveTo(radius * 0.11, -radius * 0.7, radius * 0.07, 0);
      ctx.closePath();
      ctx.fillStyle = blade;
      ctx.fill();
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.13, 0, Math.PI * 2);
    ctx.fillStyle = '#5a3a22';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-radius * 0.04, -radius * 0.04, radius * 0.05, 0, Math.PI * 2);
    ctx.fillStyle = '#e8dcc4';
    ctx.fill();
    ctx.restore();
  }

  function drawPilotAndScarf(ctx, x, y, s, plane, time) {
    // Streaming red scarf first, so the head sits on top of it.
    ctx.strokeStyle = '#c93b2e';
    ctx.lineCap = 'round';
    for (let seg = 0; seg < 5; seg++) {
      const t0 = seg / 5, t1 = (seg + 1) / 5;
      const sway0 = Math.sin(plane.scarfPhase - seg * 0.9) * 9 * s * t0;
      const sway1 = Math.sin(plane.scarfPhase - (seg + 1) * 0.9) * 9 * s * t1;
      ctx.lineWidth = (13 - seg * 1.7) * s;
      ctx.beginPath();
      ctx.moveTo(x + sway0, y + 8 * s + t0 * 74 * s);
      ctx.lineTo(x + sway1, y + 8 * s + t1 * 74 * s);
      ctx.stroke();
    }
    // Leather helmet, goggles pushed up, cheerful profile hint.
    ctx.beginPath();
    ctx.arc(x, y, 21 * s, 0, Math.PI * 2);
    ctx.fillStyle = '#8a5a30';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y + 5 * s, 16.5 * s, 0, Math.PI * 2);
    ctx.fillStyle = '#e8b48c';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y - 3 * s, 20 * s, Math.PI * 1.02, Math.PI * 1.98);
    ctx.lineTo(x + 20 * s, y - 3 * s);
    ctx.closePath();
    ctx.fillStyle = '#6e4522';
    ctx.fill();
    // Goggle strap + lenses.
    ctx.fillStyle = '#3a2a1c';
    ctx.fillRect(x - 20 * s, y - 9 * s, 40 * s, 6 * s);
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(x + side * 9.5 * s, y - 6 * s, 7.5 * s, 0, Math.PI * 2);
      ctx.fillStyle = '#bfe8ef';
      ctx.fill();
      ctx.strokeStyle = '#3a2a1c';
      ctx.lineWidth = 2.4 * s;
      ctx.stroke();
    }
    // Shoulders in a flying jacket.
    ctx.beginPath();
    ctx.ellipse(x, y + 30 * s, 30 * s, 17 * s, 0, Math.PI, 0);
    ctx.fillStyle = LEATHER;
    ctx.fill();
  }

  /* Chase view: the hero shot. (cx, cy) is the fuselage centre, s scales a
     roughly 620 px wingspan at s = 1. Roll follows the bank. */
  function drawChaseBiplane(ctx, cx, cy, s, plane, time) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(plane.bank * 0.92);
    const wobble = Math.sin(time * 7) * plane.shake * 3;
    ctx.translate(wobble, Math.cos(time * 6.3) * plane.shake * 2.4);

    // Tailplane + striped rudder (nearest the camera, drawn first).
    roundedWing(ctx, 0, 118 * s, 128 * s, 44 * s, TEAL);
    ctx.beginPath();
    ctx.moveTo(-7 * s, 128 * s);
    ctx.quadraticCurveTo(-10 * s, 58 * s, 4 * s, 40 * s);
    ctx.quadraticCurveTo(30 * s, 52 * s, 27 * s, 96 * s);
    ctx.quadraticCurveTo(25 * s, 124 * s, 12 * s, 130 * s);
    ctx.closePath();
    const rudderGrad = ctx.createLinearGradient(-10 * s, 0, 30 * s, 0);
    rudderGrad.addColorStop(0, COPPER);
    rudderGrad.addColorStop(0.55, '#e2703a');
    rudderGrad.addColorStop(1, COPPER_DARK);
    ctx.fillStyle = rudderGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(90,40,18,0.6)';
    ctx.lineWidth = 2 * s;
    ctx.stroke();
    ctx.fillStyle = '#ffe9a3';
    ctx.font = `bold ${30 * s}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('7', 11 * s, 92 * s);

    // Lower wing.
    roundedWing(ctx, 0, 44 * s, 252 * s, 62 * s, COPPER);

    // Fuselage: tapered teal body running tail (bottom) to nose (top).
    const fusGrad = ctx.createLinearGradient(-46 * s, 0, 46 * s, 0);
    fusGrad.addColorStop(0, '#14586a');
    fusGrad.addColorStop(0.38, TEAL);
    fusGrad.addColorStop(0.55, '#3aa3b8');
    fusGrad.addColorStop(1, '#124a5a');
    ctx.beginPath();
    ctx.moveTo(-15 * s, 132 * s);
    ctx.quadraticCurveTo(-44 * s, 60 * s, -42 * s, -8 * s);
    ctx.quadraticCurveTo(-40 * s, -78 * s, -24 * s, -118 * s);
    ctx.quadraticCurveTo(0, -132 * s, 24 * s, -118 * s);
    ctx.quadraticCurveTo(40 * s, -78 * s, 42 * s, -8 * s);
    ctx.quadraticCurveTo(44 * s, 60 * s, 15 * s, 132 * s);
    ctx.quadraticCurveTo(0, 140 * s, -15 * s, 132 * s);
    ctx.closePath();
    ctx.fillStyle = fusGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(10,50,60,0.65)';
    ctx.lineWidth = 2.2 * s;
    ctx.stroke();
    // Copper cheatline + mail legend along the spine.
    ctx.beginPath();
    ctx.moveTo(0, 126 * s);
    ctx.quadraticCurveTo(3 * s, 0, 0, -112 * s);
    ctx.strokeStyle = 'rgba(255,183,3,0.85)';
    ctx.lineWidth = 5 * s;
    ctx.stroke();
    ctx.save();
    ctx.translate(17 * s, 58 * s);
    ctx.rotate(Math.PI / 2);
    ctx.font = `bold ${15 * s}px Georgia, serif`;
    ctx.fillStyle = '#ffe9a3';
    ctx.fillText('U.S. MAIL', 0, 0);
    ctx.restore();
    // Rivet rows.
    ctx.fillStyle = 'rgba(255,240,210,0.5)';
    for (let i = 0; i < 9; i++) {
      const ry = -96 * s + i * 26 * s;
      const spread = (30 - Math.abs(i - 4) * 2.2) * s;
      ctx.beginPath(); ctx.arc(-spread, ry, 1.8 * s, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(spread, ry, 1.8 * s, 0, Math.PI * 2); ctx.fill();
    }

    // Mail sack lashed behind the cockpit.
    ctx.beginPath();
    ctx.ellipse(-30 * s, 66 * s, 19 * s, 24 * s, 0.25, 0, Math.PI * 2);
    ctx.fillStyle = '#c9a86a';
    ctx.fill();
    ctx.strokeStyle = '#8a6a42';
    ctx.lineWidth = 2 * s;
    ctx.stroke();
    ctx.font = `bold ${13 * s}px Georgia, serif`;
    ctx.fillStyle = '#6e4522';
    ctx.fillText('✉', -30 * s, 67 * s);

    // Pilot in the open cockpit.
    ctx.beginPath();
    ctx.ellipse(0, 26 * s, 30 * s, 22 * s, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#2e1c10';
    ctx.fill();
    ctx.strokeStyle = LEATHER;
    ctx.lineWidth = 5 * s;
    ctx.stroke();
    drawPilotAndScarf(ctx, 0, 12 * s, s, plane, time);

    // Upper wing on cabane struts, with rigging wires to the lower wing.
    ctx.strokeStyle = 'rgba(70,42,24,0.9)';
    ctx.lineWidth = 4.5 * s;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 26 * s, -34 * s);
      ctx.lineTo(side * 44 * s, -86 * s);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(side * 150 * s, 30 * s);
      ctx.lineTo(side * 168 * s, -72 * s);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(side * 150 * s, 56 * s);
      ctx.lineTo(side * 168 * s, -46 * s);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(50,34,24,0.45)';
    ctx.lineWidth = 1.3 * s;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 44 * s, -84 * s);
      ctx.lineTo(side * 168 * s, 34 * s);
      ctx.moveTo(side * 168 * s, -70 * s);
      ctx.lineTo(side * 44 * s, 38 * s);
      ctx.stroke();
    }
    roundedWing(ctx, 0, -72 * s, 292 * s, 68 * s, COPPER);
    // Roundel-style mail stars on the upper wing.
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(side * 205 * s, -72 * s, 21 * s, 0, Math.PI * 2);
      ctx.fillStyle = TEAL;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(side * 205 * s, -72 * s, 13 * s, 0, Math.PI * 2);
      ctx.fillStyle = '#f6e7c8';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(side * 205 * s, -72 * s, 6.5 * s, 0, Math.PI * 2);
      ctx.fillStyle = COPPER;
      ctx.fill();
    }

    // Engine cowling + exhaust stacks + prop.
    ctx.beginPath();
    ctx.ellipse(0, -122 * s, 30 * s, 20 * s, 0, 0, Math.PI * 2);
    const cowlGrad = ctx.createRadialGradient(-9 * s, -130 * s, 4 * s, 0, -122 * s, 34 * s);
    cowlGrad.addColorStop(0, '#e88a4e');
    cowlGrad.addColorStop(0.6, COPPER);
    cowlGrad.addColorStop(1, COPPER_DARK);
    ctx.fillStyle = cowlGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(90,40,18,0.7)';
    ctx.lineWidth = 2 * s;
    ctx.stroke();
    ctx.fillStyle = '#4a2c18';
    for (const side of [-1, 1]) {
      ctx.fillRect(side * 34 * s - 4 * s, -104 * s, 8 * s, 26 * s);
    }
    drawPropBlur(ctx, 0, -128 * s, 96 * s, plane.propAngle, plane.rpm);

    // Fixed-look landing gear (tucks away when retracted).
    if (plane.gearDown) {
      ctx.strokeStyle = '#5a3a22';
      ctx.lineWidth = 6 * s;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(side * 26 * s, 52 * s);
        ctx.lineTo(side * 74 * s, 104 * s);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(side * 26 * s, 18 * s);
        ctx.lineTo(side * 74 * s, 104 * s);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(-74 * s, 104 * s);
      ctx.lineTo(74 * s, 104 * s);
      ctx.strokeStyle = '#7a5a38';
      ctx.lineWidth = 5 * s;
      ctx.stroke();
      drawWheel(ctx, -80 * s, 112 * s, 25 * s);
      drawWheel(ctx, 80 * s, 112 * s, 25 * s);
    } else {
      ctx.fillStyle = 'rgba(246,231,200,0.85)';
      ctx.font = `bold ${13 * s}px Georgia, serif`;
      ctx.fillText('GEAR UP', 0, 96 * s);
    }
    ctx.restore();
  }

  /* Side profile for the tower camera and the menu hero. */
  function drawSideBiplane(ctx, cx, cy, s, plane, flip) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(flip ? -s : s, s);
    ctx.rotate(-plane.pitch * 0.7);
    // Far wings, dimmer.
    ctx.fillStyle = CREAM_SHADE;
    ctx.beginPath();
    ctx.ellipse(-6, -52, 118, 13, -0.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-2, 34, 102, 12, -0.04, 0, Math.PI * 2);
    ctx.fill();
    // Fuselage.
    const grad = ctx.createLinearGradient(0, -34, 0, 40);
    grad.addColorStop(0, '#3aa3b8');
    grad.addColorStop(0.5, TEAL);
    grad.addColorStop(1, '#124a5a');
    ctx.beginPath();
    ctx.moveTo(-168, -6);
    ctx.quadraticCurveTo(-90, -30, 40, -26);
    ctx.quadraticCurveTo(150, -22, 178, 2);
    ctx.quadraticCurveTo(150, 30, 30, 34);
    ctx.quadraticCurveTo(-100, 34, -168, 10);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.fillStyle = '#ffe9a3';
    ctx.font = 'bold 17px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.save();
    ctx.translate(-6, 8);
    if (flip) ctx.scale(-1, 1); // keep the lettering readable on both sides
    ctx.fillText('COPPER CANYON COURIER', 0, 0);
    ctx.restore();
    // Tail fin + tailplane.
    ctx.beginPath();
    ctx.moveTo(-168, -4);
    ctx.quadraticCurveTo(-186, -58, -150, -62);
    ctx.quadraticCurveTo(-128, -40, -130, -8);
    ctx.closePath();
    ctx.fillStyle = COPPER;
    ctx.fill();
    ctx.fillStyle = '#ffe9a3';
    ctx.font = 'bold 26px Georgia, serif';
    ctx.fillText('7', -152, -26);
    ctx.beginPath();
    ctx.ellipse(-156, 8, 44, 9, 0.1, 0, Math.PI * 2);
    ctx.fillStyle = TEAL;
    ctx.fill();
    // Near wings + struts.
    ctx.strokeStyle = 'rgba(70,42,24,0.9)';
    ctx.lineWidth = 5;
    for (const ox of [-52, 58]) {
      ctx.beginPath(); ctx.moveTo(ox, 30); ctx.lineTo(ox + 8, -48); ctx.stroke();
    }
    ctx.beginPath();
    ctx.ellipse(4, -58, 132, 15, -0.05, 0, Math.PI * 2);
    const wingGrad = ctx.createLinearGradient(0, -74, 0, -42);
    wingGrad.addColorStop(0, '#fff6dd');
    wingGrad.addColorStop(1, CREAM_SHADE);
    ctx.fillStyle = wingGrad;
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0, 40, 114, 14, -0.04, 0, Math.PI * 2);
    ctx.fillStyle = CREAM;
    ctx.fill();
    ctx.fillStyle = COPPER;
    ctx.beginPath(); ctx.ellipse(122, -63, 20, 13, -0.05, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-112, -53, 20, 13, -0.05, 0, Math.PI * 2); ctx.fill();
    // Cockpit + pilot + scarf.
    ctx.beginPath();
    ctx.ellipse(-24, -26, 30, 13, 0, Math.PI, 0);
    ctx.fillStyle = '#2e1c10';
    ctx.fill();
    drawPilotAndScarf(ctx, -24, -40, 0.82, plane, 0);
    // Cowling + prop + gear.
    ctx.beginPath();
    ctx.ellipse(168, 2, 26, 30, 0, 0, Math.PI * 2);
    ctx.fillStyle = COPPER;
    ctx.fill();
    drawPropBlur(ctx, 196, 2, 74, plane.propAngle, plane.rpm);
    if (plane.gearDown) {
      ctx.strokeStyle = '#5a3a22';
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(52, 34); ctx.lineTo(76, 82); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(104, 32); ctx.lineTo(76, 82); ctx.stroke();
      drawWheel(ctx, 78, 94, 24);
      drawWheel(ctx, -150, 30, 11);
    }
    ctx.restore();
  }

  /* ---------- cockpit: nose, prop arc, lit instrument panel ---------- */
  function gaugeFace(ctx, x, y, r, label) {
    ctx.beginPath();
    ctx.arc(x, y, r + 7, 0, Math.PI * 2);
    const rim = ctx.createRadialGradient(x - r * 0.4, y - r * 0.4, r * 0.2, x, y, r + 8);
    rim.addColorStop(0, '#a87c4a');
    rim.addColorStop(0.7, '#6e4c26');
    rim.addColorStop(1, '#3f2a14');
    ctx.fillStyle = rim;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    const face = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
    face.addColorStop(0, '#2e3440');
    face.addColorStop(1, '#14181f');
    ctx.fillStyle = face;
    ctx.fill();
    // Amber lamp glow: instruments are lit.
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,170,60,0.10)';
    ctx.fill();
    ctx.font = `bold ${Math.max(10, r * 0.24)}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd98a';
    ctx.fillText(label, x, y + r * 0.62);
  }

  function gaugeTicks(ctx, x, y, r, count, startAngle, sweep, labels) {
    ctx.strokeStyle = '#e8e2d0';
    ctx.fillStyle = '#e8e2d0';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i <= count; i++) {
      const a = startAngle + (i / count) * sweep;
      const inner = i % 2 === 0 ? r * 0.78 : r * 0.86;
      ctx.lineWidth = i % 2 === 0 ? 2.6 : 1.4;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * inner, y + Math.sin(a) * inner);
      ctx.lineTo(x + Math.cos(a) * r * 0.94, y + Math.sin(a) * r * 0.94);
      ctx.stroke();
      if (labels && labels[i] !== undefined) {
        ctx.font = `bold ${r * 0.26}px Georgia, serif`;
        ctx.fillText(labels[i], x + Math.cos(a) * r * 0.60, y + Math.sin(a) * r * 0.60);
      }
    }
  }

  function gaugeNeedle(ctx, x, y, r, angle, colour) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(-r * 0.22, 0);
    ctx.lineTo(r * 0.82, -r * 0.045);
    ctx.lineTo(r * 0.88, 0);
    ctx.lineTo(r * 0.82, r * 0.045);
    ctx.closePath();
    ctx.fillStyle = colour || '#ffb703';
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(x, y, r * 0.13, 0, Math.PI * 2);
    ctx.fillStyle = '#d9c9a3';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, r * 0.06, 0, Math.PI * 2);
    ctx.fillStyle = '#3f2a14';
    ctx.fill();
  }

  function drawArtificialHorizon(ctx, x, y, r, plane) {
    gaugeFace(ctx, x, y, r, 'HORIZON');
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r * 0.94, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(x, y);
    ctx.rotate(-plane.bank);
    const pitchShift = plane.pitch * r * 1.5;
    ctx.fillStyle = '#4a90c4';
    ctx.fillRect(-r * 1.4, -r * 1.4 + pitchShift, r * 2.8, r * 1.4);
    ctx.fillStyle = '#b5651d';
    ctx.fillRect(-r * 1.4, pitchShift, r * 2.8, r * 1.4);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-r * 1.4, pitchShift - 1.5, r * 2.8, 3);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 2;
    for (const off of [-0.45, -0.22, 0.22, 0.45]) {
      ctx.beginPath();
      ctx.moveTo(-r * 0.34, pitchShift + off * r);
      ctx.lineTo(r * 0.34, pitchShift + off * r);
      ctx.stroke();
    }
    ctx.restore();
    // Fixed aeroplane symbol.
    ctx.strokeStyle = '#ffb703';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x - r * 0.62, y);
    ctx.lineTo(x - r * 0.2, y);
    ctx.lineTo(x - r * 0.2, y + r * 0.14);
    ctx.moveTo(x + r * 0.62, y);
    ctx.lineTo(x + r * 0.2, y);
    ctx.lineTo(x + r * 0.2, y + r * 0.14);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffb703';
    ctx.fill();
  }

  function drawCockpit(ctx, plane, readouts) {
    const W = 1280, H = 720;
    // Upper wing across the top of the windscreen.
    const wingGrad = ctx.createLinearGradient(0, 0, 0, 92);
    wingGrad.addColorStop(0, '#e8d3ac');
    wingGrad.addColorStop(1, CREAM_SHADE);
    ctx.fillStyle = wingGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(W, 0);
    ctx.lineTo(W, 44);
    ctx.quadraticCurveTo(W / 2, 96, 0, 44);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = COPPER;
    ctx.fillRect(0, 0, 150, 58);
    ctx.fillRect(W - 150, 0, 150, 58);
    ctx.strokeStyle = 'rgba(120,70,34,0.5)';
    ctx.lineWidth = 2;
    for (let i = 1; i < 12; i++) {
      ctx.beginPath();
      ctx.moveTo(i * (W / 12), 0);
      ctx.lineTo(i * (W / 12), 52 - Math.abs(i - 6) * 2);
      ctx.stroke();
    }
    // Cabane struts down to the fuselage.
    ctx.strokeStyle = '#5a3a22';
    ctx.lineWidth = 13;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(W / 2 + side * 300, 58);
      ctx.lineTo(W / 2 + side * 470, 470);
      ctx.stroke();
    }
    // Engine cowling nose + prop arc in the middle distance.
    const noseGrad = ctx.createLinearGradient(W / 2 - 190, 0, W / 2 + 190, 0);
    noseGrad.addColorStop(0, '#14586a');
    noseGrad.addColorStop(0.5, '#2b8aa0');
    noseGrad.addColorStop(1, '#124a5a');
    ctx.beginPath();
    ctx.moveTo(W / 2 - 185, 520);
    ctx.quadraticCurveTo(W / 2 - 128, 402, W / 2 - 54, 382);
    ctx.quadraticCurveTo(W / 2, 368, W / 2 + 54, 382);
    ctx.quadraticCurveTo(W / 2 + 128, 402, W / 2 + 185, 520);
    ctx.closePath();
    ctx.fillStyle = noseGrad;
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(W / 2, 388, 58, 26, 0, 0, Math.PI * 2);
    ctx.fillStyle = COPPER;
    ctx.fill();
    drawPropBlur(ctx, W / 2, 384, 132, plane.propAngle, plane.rpm);
    // Exhaust stubs.
    ctx.fillStyle = '#4a2c18';
    ctx.fillRect(W / 2 - 196, 448, 26, 62);
    ctx.fillRect(W / 2 + 170, 448, 26, 62);

    // Instrument panel: varnished wood with a leather coaming.
    const panelY = 468;
    const woodGrad = ctx.createLinearGradient(0, panelY, 0, H);
    woodGrad.addColorStop(0, '#8a5a30');
    woodGrad.addColorStop(0.25, WOOD);
    woodGrad.addColorStop(1, '#4f3016');
    ctx.beginPath();
    ctx.moveTo(0, H);
    ctx.lineTo(0, panelY + 44);
    ctx.quadraticCurveTo(W / 2, panelY - 58, W, panelY + 44);
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fillStyle = woodGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,22,10,0.8)';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Wood grain.
    ctx.strokeStyle = 'rgba(60,34,14,0.35)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 7; i++) {
      ctx.beginPath();
      ctx.moveTo(0, panelY + 52 + i * 34);
      ctx.bezierCurveTo(W * 0.3, panelY + 40 + i * 34, W * 0.7, panelY + 64 + i * 34, W, panelY + 50 + i * 34);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(0, panelY + 44);
    ctx.quadraticCurveTo(W / 2, panelY - 58, W, panelY + 44);
    ctx.strokeStyle = LEATHER;
    ctx.lineWidth = 17;
    ctx.stroke();

    const gy = 592;
    const startA = Math.PI * 0.75, sweep = Math.PI * 1.5;
    // Airspeed (knots), red arc at the stall.
    gaugeFace(ctx, 168, gy, 76, 'KNOTS');
    gaugeTicks(ctx, 168, gy, 76, 8, startA, sweep, ['0', '', '40', '', '80', '', '120', '', '160']);
    ctx.beginPath();
    ctx.arc(168, gy, 76 * 0.9, startA, startA + sweep * (41 / 160));
    ctx.strokeStyle = '#e4572e';
    ctx.lineWidth = 7;
    ctx.stroke();
    gaugeNeedle(ctx, 168, gy, 76, startA + sweep * clamp(readouts.speedKnots / 160, 0, 1));

    drawArtificialHorizon(ctx, 372, gy - 6, 82, plane);

    // Altimeter (feet) with a digital window.
    gaugeFace(ctx, 576, gy, 76, 'ALT FT');
    gaugeTicks(ctx, 576, gy, 76, 10, -Math.PI / 2, Math.PI * 2,
      ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']);
    gaugeNeedle(ctx, 576, gy, 76, -Math.PI / 2 + (readouts.altitudeFeet % 1000) / 1000 * Math.PI * 2);
    ctx.fillStyle = '#0d0f13';
    ctx.fillRect(576 - 42, gy + 24, 84, 27);
    ctx.strokeStyle = '#a87c4a';
    ctx.lineWidth = 2;
    ctx.strokeRect(576 - 42, gy + 24, 84, 27);
    ctx.font = 'bold 21px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd98a';
    ctx.fillText(String(Math.round(readouts.altitudeFeet)), 576, gy + 45);

    // Compass card.
    gaugeFace(ctx, 780, gy - 6, 82, '');
    const headingRad = readouts.headingDeg * Math.PI / 180;
    ctx.save();
    ctx.translate(780, gy - 6);
    ctx.rotate(-headingRad);
    const points = ['N', '3', '6', 'E', '12', '15', 'S', '21', '24', 'W', '30', '33'];
    points.forEach((label, i) => {
      const a = -Math.PI / 2 + (i / 12) * Math.PI * 2;
      ctx.font = `bold ${label.length === 1 ? 30 : 19}px Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = label === 'N' ? '#ff8a5c' : '#e8e2d0';
      ctx.fillText(label, Math.cos(a) * 56, Math.sin(a) * 56);
      ctx.strokeStyle = '#e8e2d0';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 70, Math.sin(a) * 70);
      ctx.lineTo(Math.cos(a) * 78, Math.sin(a) * 78);
      ctx.stroke();
    });
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(780, gy - 6 - 88);
    ctx.lineTo(770, gy - 6 - 70);
    ctx.lineTo(790, gy - 6 - 70);
    ctx.closePath();
    ctx.fillStyle = '#ffb703';
    ctx.fill();
    ctx.font = 'bold 24px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd98a';
    ctx.fillText(`${String(Math.round(readouts.headingDeg)).padStart(3, '0')}°`, 780, gy + 42);

    // RPM + variometer stack on the right.
    gaugeFace(ctx, 972, gy - 34, 58, 'RPM ×100');
    gaugeTicks(ctx, 972, gy - 34, 58, 6, startA, sweep, ['0', '', '10', '', '20', '', '30']);
    gaugeNeedle(ctx, 972, gy - 34, 58, startA + sweep * clamp(plane.rpm * 0.92, 0, 1), '#e4572e');
    gaugeFace(ctx, 972, gy + 74, 44, 'CLIMB');
    gaugeTicks(ctx, 972, gy + 74, 44, 4, Math.PI, Math.PI, ['-2', '-1', '0', '+1', '+2']);
    gaugeNeedle(ctx, 972, gy + 74, 44,
      Math.PI + clamp((readouts.verticalFpm / 2000 + 1) / 2, 0, 1) * Math.PI, '#7fd4c1');

    // Throttle quadrant + gear / hull lamps.
    ctx.fillStyle = '#2e1c10';
    ctx.beginPath();
    ctx.roundRect(1086, 500, 150, 188, 14);
    ctx.fill();
    ctx.strokeStyle = '#a87c4a';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.font = 'bold 16px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd98a';
    ctx.fillText('THROTTLE', 1161, 528);
    ctx.fillStyle = '#14181f';
    ctx.fillRect(1146, 542, 30, 96);
    const leverY = 638 - plane.throttle * 92;
    ctx.fillStyle = '#ffb703';
    ctx.fillRect(1146, leverY, 30, 638 - leverY);
    ctx.beginPath();
    ctx.arc(1161, leverY, 17, 0, Math.PI * 2);
    ctx.fillStyle = '#c93b2e';
    ctx.fill();
    ctx.strokeStyle = '#7d2015';
    ctx.stroke();
    const lamp = (x, y, on, colour, label) => {
      ctx.beginPath();
      ctx.arc(x, y, 11, 0, Math.PI * 2);
      ctx.fillStyle = on ? colour : '#3a3f47';
      ctx.fill();
      if (on) {
        ctx.beginPath();
        ctx.arc(x, y, 17, 0, Math.PI * 2);
        ctx.fillStyle = colour.replace(')', ',0.25)').replace('rgb', 'rgba');
        ctx.fill();
      }
      ctx.font = 'bold 13px Georgia, serif';
      ctx.fillStyle = '#e8dcc4';
      ctx.fillText(label, x, y + 28);
    };
    lamp(1118, 664, plane.gearDown, 'rgb(90,220,130)', 'GEAR');
    lamp(1204, 664, plane.hull > 45, plane.hull > 45 ? 'rgb(90,220,130)' : 'rgb(255,90,70)', 'HULL');
    // Maker's placard.
    ctx.fillStyle = '#e8dcc4';
    ctx.beginPath();
    ctx.roundRect(24, 486, 348, 40, 8);
    ctx.fill();
    ctx.strokeStyle = '#8a6a42';
    ctx.stroke();
    ctx.font = 'bold 16px Georgia, serif';
    ctx.fillStyle = '#6e4522';
    ctx.fillText('COPPER CANYON COURIER · MAIL No. 7', 198, 512);
  }

  return { drawChaseBiplane, drawSideBiplane, drawCockpit, drawPropBlur };
})();
