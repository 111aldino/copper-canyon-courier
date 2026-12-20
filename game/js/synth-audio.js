/* Copper Canyon Courier — all sound is synthesised live with WebAudio:
   a puttering rotary engine, wind rush, ring chimes, the parcel drop,
   landing thumps and a little honky-tonk win jingle. No audio files. */
'use strict';

const CourierAudio = (() => {
  let ctx = null;
  let master = null;
  let engineOsc = null, engineGain = null, engineFilter = null;
  let windSource = null, windGain = null, windFilter = null;
  let muted = false;
  let started = false;

  function ensureContext() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.85;
    master.connect(ctx.destination);
    startEngineLoop();
    startWindLoop();
    started = true;
    return true;
  }

  function noiseBuffer(seconds) {
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04; // brownish rumble
      data[i] = last * 3.2;
    }
    return buffer;
  }

  function startEngineLoop() {
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 62;
    const sub = ctx.createOscillator();
    sub.type = 'square';
    sub.frequency.value = 31;
    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineFilter.Q.value = 2.2;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.55;
    engineOsc.connect(engineFilter);
    sub.connect(subGain); subGain.connect(engineFilter);
    engineFilter.connect(engineGain); engineGain.connect(master);
    engineOsc.start(); sub.start();
    engineOsc._sub = sub;
  }

  function startWindLoop() {
    windSource = ctx.createBufferSource();
    windSource.buffer = noiseBuffer(2.5);
    windSource.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 700;
    windFilter.Q.value = 0.55;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSource.connect(windFilter); windFilter.connect(windGain); windGain.connect(master);
    windSource.start();
  }

  /* Called every frame while flying: engine note follows RPM, wind follows speed. */
  function updateEngine(rpm, speedMs, stalled) {
    if (!ctx || !started) return;
    const t = ctx.currentTime;
    const sputter = stalled ? (Math.sin(t * 31) > 0.2 ? 1 : 0.35) : 1;
    engineOsc.frequency.setTargetAtTime(46 + rpm * 74, t, 0.06);
    engineOsc._sub.frequency.setTargetAtTime(23 + rpm * 37, t, 0.06);
    engineFilter.frequency.setTargetAtTime(320 + rpm * 780, t, 0.08);
    engineGain.gain.setTargetAtTime(0.11 * sputter * (0.35 + rpm * 0.75), t, 0.09);
    windFilter.frequency.setTargetAtTime(420 + speedMs * 17, t, 0.12);
    windGain.gain.setTargetAtTime(Math.min(0.16, speedMs * 0.0019), t, 0.15);
  }

  function silenceEngine() {
    if (!ctx) return;
    const t = ctx.currentTime;
    engineGain.gain.setTargetAtTime(0, t, 0.12);
    windGain.gain.setTargetAtTime(0, t, 0.12);
  }

  function tone(freq, startIn, duration, type, volume, glideTo) {
    if (!ctx) return;
    const t0 = ctx.currentTime + startIn;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, t0 + duration);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(volume || 0.16, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain); gain.connect(master);
    osc.start(t0); osc.stop(t0 + duration + 0.05);
  }

  function noiseBurst(duration, volume, filterFreq, type) {
    if (!ctx) return;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(Math.max(0.3, duration));
    const filter = ctx.createBiquadFilter();
    filter.type = type || 'lowpass';
    filter.frequency.value = filterFreq || 500;
    const gain = ctx.createGain();
    const t = ctx.currentTime;
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(filter); filter.connect(gain); gain.connect(master);
    src.start(); src.stop(t + duration + 0.05);
  }

  const sfx = {
    ringChime(combo) {
      const base = 784 * Math.pow(1.059, Math.min(combo || 0, 7));
      tone(base, 0, 0.5, 'sine', 0.2);
      tone(base * 1.5, 0.07, 0.55, 'sine', 0.16);
      tone(base * 2, 0.14, 0.6, 'triangle', 0.1);
    },
    ringMiss() { tone(233, 0, 0.4, 'triangle', 0.14, 174); },
    parcelDrop() { tone(880, 0, 0.7, 'sine', 0.1, 392); },
    parcelLanded(good) {
      noiseBurst(0.18, 0.12, 700);
      if (good) { tone(659, 0.05, 0.35, 'triangle', 0.16); tone(988, 0.16, 0.45, 'triangle', 0.16); }
    },
    gearClunk() { noiseBurst(0.14, 0.2, 320); tone(98, 0, 0.22, 'sine', 0.18, 65); },
    touchdownThump(firm) {
      noiseBurst(0.3, firm ? 0.34 : 0.18, 260);
      tone(73, 0, 0.35, 'sine', 0.22, 49);
    },
    crashCrunch() {
      noiseBurst(0.9, 0.42, 900, 'bandpass');
      tone(160, 0, 0.8, 'sawtooth', 0.12, 40);
    },
    stallHorn() { tone(466, 0, 0.28, 'square', 0.045); },
    cameraClick() { noiseBurst(0.05, 0.1, 2400, 'highpass'); },
    uiClick() { tone(1175, 0, 0.09, 'triangle', 0.1); },
    winJingle() {
      // A jaunty little saloon-piano figure in C major.
      const notes = [523, 659, 784, 1047, 784, 1047, 1319];
      notes.forEach((f, i) => {
        tone(f, i * 0.14, 0.42, 'triangle', 0.18);
        tone(f / 2, i * 0.14, 0.3, 'sine', 0.08);
      });
    },
    loseSting() {
      [392, 370, 349, 311].forEach((f, i) => tone(f, i * 0.22, 0.5, 'triangle', 0.15));
    },
  };

  function toggleMute() {
    muted = !muted;
    if (master) master.gain.value = muted ? 0 : 0.85;
    return muted;
  }

  return {
    ensureContext, updateEngine, silenceEngine, sfx, toggleMute,
    get muted() { return muted; },
    get started() { return started; },
  };
})();
