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

function play303(t, midi, isAcc, isSlide, stepDur) {
  const freq = 440 * Math.pow(2, (midi - 69) / 12);
  const o = ctx.createOscillator();
  o.type = document.getElementById('waveType').value;

  if (isSlide && last303Freq) {
    o.frequency.setValueAtTime(last303Freq, t);
    o.frequency.exponentialRampToValueAtTime(freq, t + Math.min(0.09, stepDur * 0.65));
  } else {
    o.frequency.setValueAtTime(freq, t);
  }
  last303Freq = freq;

  const baseCut = Number(document.getElementById('cutoff').value);
  const baseRes = Number(document.getElementById('res').value);
  const driveAmt = Number(document.getElementById('drive').value);

  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  const peakCut = isAcc ? Math.min(7200, baseCut * 1.85) : baseCut;
  f.frequency.setValueAtTime(peakCut, t);
  f.frequency.exponentialRampToValueAtTime(Math.max(140, baseCut * 0.45), t + (isSlide ? stepDur * 1.15 : 0.16));
  f.Q.value = isAcc ? Math.min(22, baseRes * 1.3) : baseRes;

  const shaper = ctx.createWaveShaper();
  shaper.curve = makeDistortionCurve(driveAmt);

  const g = ctx.createGain();
  const noteDur = isSlide ? stepDur * 1.18 : 0.17;
  g.gain.setValueAtTime(isAcc ? 0.30 : 0.20, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + noteDur);

  o.connect(f); f.connect(shaper); shaper.connect(g); g.connect(masterGain);
  o.start(t); o.stop(t + noteDur + 0.02);
}

function playPolyVoice(t, sound, midi) {
  const freq = 440 * Math.pow(2, (midi - 69) / 12);
  if (sound === 'pluck') {
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(freq, t);
    f.type = 'lowpass'; f.frequency.setValueAtTime(3600, t); f.frequency.exponentialRampToValueAtTime(350, t + 0.14);
    g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    o.connect(f); f.connect(g); g.connect(masterGain); o.start(t); o.stop(t + 0.17);
  } else if (sound === 'fm') {
    const car = ctx.createOscillator(), mod = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain();
    car.type = 'sine'; car.frequency.setValueAtTime(freq, t);
    mod.type = 'sine'; mod.frequency.setValueAtTime(freq * 2.5, t);
    mg.gain.setValueAtTime(freq * 2, t); mg.gain.exponentialRampToValueAtTime(1, t + 0.12);
    g.gain.setValueAtTime(0.14, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    mod.connect(mg); mg.connect(car.frequency); car.connect(g); g.connect(masterGain);
    mod.start(t); car.start(t); mod.stop(t + 0.23); car.stop(t + 0.23);
  } else if (sound === 'chord') {
    [0, 3, 7, 10].forEach(semi => {
      const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(freq * Math.pow(2, semi / 12), t);
      f.type = 'lowpass'; f.frequency.setValueAtTime(1500, t); f.frequency.exponentialRampToValueAtTime(420, t + 0.25);
      g.gain.setValueAtTime(0.045, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      o.connect(f); f.connect(g); g.connect(masterGain); o.start(t); o.stop(t + 0.3);
    });
  } else if (sound === 'acidhigh') {
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'square'; o.frequency.setValueAtTime(freq * 2, t);
    f.type = 'bandpass'; f.frequency.setValueAtTime(1800, t); f.Q.value = 9;
    g.gain.setValueAtTime(0.13, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    o.connect(f); f.connect(g); g.connect(masterGain); o.start(t); o.stop(t + 0.16);
  } else if (sound === 'perc') {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(freq * 3, t); o.frequency.exponentialRampToValueAtTime(freq * 1.2, t + 0.06);
    g.gain.setValueAtTime(0.2, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    o.connect(g); g.connect(masterGain); o.start(t); o.stop(t + 0.09);
  }
}
