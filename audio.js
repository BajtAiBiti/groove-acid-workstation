let ctx = null, masterGain = null, activeOpenHatGain = null, last303Freq = null;

function initAudio() {
  if (ctx) return;
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  masterGain = ctx.createGain();
  masterGain.gain.value = document.getElementById('vol').value / 100;
  masterGain.connect(ctx.destination);
}

function makeDistortionCurve(amount) {
  const k = (amount - 1) * 40;
  const n = 44100;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = k <= 0 ? x : ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x));
  }
  return curve;
}

function playKick(t, velNorm = 0.95) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.setValueAtTime(145, t);
  o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
  g.gain.setValueAtTime(0.95 * velNorm, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
  o.connect(g); g.connect(masterGain);
  o.start(t); o.stop(t + 0.26);
}

function playNoise(t, dur, hp, gainAmt, isOpenHat = false) {
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const s = ctx.createBufferSource(); s.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = hp ? 'highpass' : 'bandpass'; f.frequency.value = hp || 1200;
  const g = ctx.createGain();
  g.gain.setValueAtTime(Math.max(0.001, gainAmt), t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f); f.connect(g); g.connect(masterGain);
  s.start(t); s.stop(t + dur + 0.02);
  if (isOpenHat) activeOpenHatGain = g;
}

function chokeOpenHat(t) {
  if (!activeOpenHatGain || !document.getElementById('hatChoke').checked) return;
  try {
    activeOpenHatGain.gain.cancelScheduledValues(t);
    activeOpenHatGain.gain.setValueAtTime(Math.max(0.001, activeOpenHatGain.gain.value), t);
    activeOpenHatGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.015);
  } catch (e) {}
  activeOpenHatGain = null;
}

// Bounded cache avoids regenerating 44,100-point drive curves every bass note.
const bassDriveCurves = new Map();

function play303(t, midi, isAcc, isSlide, stepDur) {
  // Existing sequencer and MIDI callers retain the same five-argument interface.
  if (!ctx || !masterGain || !Number.isFinite(t) || !Number.isFinite(midi) || midi < 0 || midi > 127) return;
  const bounded = (value, min, max, fallback) => {
    const n = (value === '' || value === null || value === undefined) ? NaN : Number(value);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
  };
  const raw = typeof window.Groove303?.getSettings === 'function' ? window.Groove303.getSettings() : {};
  const setting = (key, min, max, fallback) => bounded(raw?.[key], min, max, fallback);
  const semitones = setting('tuneSemitones', -12, 12, 0) + setting('fineCents', -50, 50, 0) / 100;
  const env = setting('envMod', 0, 100, 40) / 100;
  const decay = setting('decayMs', 35, 650, 160) / 1000;
  const accent = isAcc ? setting('accent', 0, 100, 65) / 100 : 0;
  const slideSeconds = setting('slideMs', 10, 250, 90) / 1000;
  const gate = setting('gate', 25, 110, 95) / 100;
  const attack = setting('attackMs', 2, 20, 3) / 1000;
  const release = setting('releaseMs', 8, 100, 24) / 1000;
  const step = bounded(stepDur, 0.025, 2, 0.125);
  const start = Math.max(t, Number.isFinite(ctx.currentTime) ? ctx.currentTime : t);
  const sampleRate = bounded(ctx.sampleRate, 8000, 384000, 44100);
  const ceiling = Math.min(12000, sampleRate * 0.45);
  const freq = bounded(440 * Math.pow(2, (midi + semitones - 69) / 12), 1, sampleRate * 0.45, 440);
  const noteDur = Math.max(0.012, step * gate * (isSlide ? 1.10 : 1));
  const attackDur = Math.min(attack, noteDur * 0.25);
  const releaseDur = Math.min(release, noteDur * 0.45);
  const releaseAt = start + noteDur - releaseDur;

  const read = id => document.getElementById(id)?.value;
  const o = ctx.createOscillator();
  o.type = read('waveType') === 'square' ? 'square' : 'sawtooth';
  if (isSlide && Number.isFinite(last303Freq) && last303Freq > 0) {
    o.frequency.setValueAtTime(bounded(last303Freq, 1, sampleRate * 0.45, freq), start);
    o.frequency.exponentialRampToValueAtTime(freq, start + Math.min(slideSeconds, noteDur * 0.9));
  } else {
    o.frequency.setValueAtTime(freq, start);
  }
  last303Freq = freq;

  const baseCut = bounded(read('cutoff'), 180, 4200, 1100);
  const baseRes = bounded(read('res'), 1, 18, 8);
  const drive = bounded(read('drive'), 1, 6, 2.2);
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  const floor = Math.max(90, Math.min(ceiling, baseCut * (1 - 0.45 * env)));
  const peak = Math.min(ceiling, baseCut * Math.pow(2, env * 1.8 + accent * 0.95));
  // Time constant leaves slower settings audible over the entire gate instead
  // of forcing every filter envelope to its endpoint at the same note length.
  f.frequency.setValueAtTime(Math.max(floor, peak), start);
  f.frequency.setTargetAtTime(floor, start, Math.max(0.005, decay * (1 - 0.25 * accent) / 3));
  f.Q.setValueAtTime(Math.min(22, baseRes * (1 + 0.3 * accent)), start);

  const shaper = ctx.createWaveShaper();
  const curveKey = Math.round(drive * 5) / 5;
  if (!bassDriveCurves.has(curveKey)) {
    if (bassDriveCurves.size >= 16) bassDriveCurves.delete(bassDriveCurves.keys().next().value);
    bassDriveCurves.set(curveKey, makeDistortionCurve(curveKey));
  }
  shaper.curve = bassDriveCurves.get(curveKey);
  try { shaper.oversample = '2x'; } catch (e) { /* Older implementation: default oversample. */ }

  const g = ctx.createGain();
  const level = 0.19 + 0.11 * accent;
  // Short, bounded attack/release reduce abrupt gate-edge discontinuities.
  g.gain.setValueAtTime(0.0001, start);
  g.gain.linearRampToValueAtTime(level, start + attackDur);
  g.gain.exponentialRampToValueAtTime(level * 0.60, releaseAt);
  g.gain.exponentialRampToValueAtTime(0.0001, start + noteDur);

  let output = masterGain;
  try {
    const bassBus = typeof window.GrooveMixer?.input === 'function' ? window.GrooveMixer.input('bass') : null;
    if (bassBus && typeof bassBus.connect === 'function') output = bassBus;
  } catch (e) { /* Mixer absent/not initialized: retain existing master route. */ }
  o.connect(f); f.connect(shaper); shaper.connect(g); g.connect(output);
  o.onended = () => { for (const node of [o, f, shaper, g]) { try { node.disconnect(); } catch (e) {} } };
  o.start(start); o.stop(start + noteDur + 0.01);
}

function playPolyVoice(t, sound, midi, channel = 'poly') {
  if(sound==='local-sample'){window.GroovePolySamples?.playExisting(channel,t);return;} // Missing authorized one-shot is silent; never synthesize a replacement.
  const route = typeof channel === 'string' && /^poly[123]?$/.test(channel) ? channel : 'poly';
  const outlet = window.GrooveMixer?.input(route) || masterGain;
  const freq = 440 * Math.pow(2, (midi - 69) / 12);
  if (sound === 'pluck') {
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(freq, t);
    f.type = 'lowpass'; f.frequency.setValueAtTime(3600, t); f.frequency.exponentialRampToValueAtTime(350, t + 0.14);
    g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    o.connect(f); f.connect(g); g.connect(outlet); o.start(t); o.stop(t + 0.17);
  } else if (sound === 'fm') {
    const car = ctx.createOscillator(), mod = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain();
    car.type = 'sine'; car.frequency.setValueAtTime(freq, t);
    mod.type = 'sine'; mod.frequency.setValueAtTime(freq * 2.5, t);
    mg.gain.setValueAtTime(freq * 2, t); mg.gain.exponentialRampToValueAtTime(1, t + 0.12);
    g.gain.setValueAtTime(0.14, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    mod.connect(mg); mg.connect(car.frequency); car.connect(g); g.connect(outlet);
    mod.start(t); car.start(t); mod.stop(t + 0.23); car.stop(t + 0.23);
  } else if (sound === 'chord') {
    [0, 3, 7, 10].forEach(semi => {
      const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(freq * Math.pow(2, semi / 12), t);
      f.type = 'lowpass'; f.frequency.setValueAtTime(1500, t); f.frequency.exponentialRampToValueAtTime(420, t + 0.25);
      g.gain.setValueAtTime(0.045, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      o.connect(f); f.connect(g); g.connect(outlet); o.start(t); o.stop(t + 0.3);
    });
  } else if (sound === 'acidhigh') {
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'square'; o.frequency.setValueAtTime(freq * 2, t);
    f.type = 'bandpass'; f.frequency.setValueAtTime(1800, t); f.Q.value = 9;
    g.gain.setValueAtTime(0.13, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    o.connect(f); f.connect(g); g.connect(outlet); o.start(t); o.stop(t + 0.16);
  } else if (sound === 'perc') {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(freq * 3, t); o.frequency.exponentialRampToValueAtTime(freq * 1.2, t + 0.06);
    g.gain.setValueAtTime(0.2, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    o.connect(g); g.connect(outlet); o.start(t); o.stop(t + 0.09);
  }
}
