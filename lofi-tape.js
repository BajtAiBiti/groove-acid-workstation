(function () {
  let tapeNodes = null;
  let vinylSource = null;
  let vinylGain = null;
  let isHooked = false;

  function buildVinylBuffer(sampleRate) {
    const dur = 4.0;
    const len = Math.floor(sampleRate * dur);
    const buf = ctx.createBuffer(1, len, sampleRate);
    const d = buf.getChannelData(0);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      // Soft pink-ish hiss bed
      const white = Math.random() * 2 - 1;
      lp = lp * 0.92 + white * 0.08;
      let sample = lp * 0.14;

      // Occasional warm vinyl dust ticks & pops
      if (Math.random() < 0.00045) {
        sample += (Math.random() * 2 - 1) * 0.85;
      } else if (Math.random() < 0.0022) {
        sample += (Math.random() * 2 - 1) * 0.25;
      }
      d[i] = sample;
    }
    return buf;
  }

  function setupTapeEngine() {
    if (!ctx || !masterGain || isHooked) return;
    const mixer = window.GrooveMixer;
    const masterInput = mixer?.masterInput();
    if (!masterInput) return;

    // Modulated short delay line for authentic tape Wow & Flutter pitch drift
    const tapeDelay = ctx.createDelay(0.1);
    tapeDelay.delayTime.value = 0.008;

    const wowLfo = ctx.createOscillator();
    wowLfo.type = 'sine';
    wowLfo.frequency.value = 0.55; // Slow motor wow (~0.55 Hz)
    const wowDepth = ctx.createGain();
    wowDepth.gain.value = 0;
    wowLfo.connect(wowDepth);
    wowDepth.connect(tapeDelay.delayTime);

    const flutterLfo = ctx.createOscillator();
    flutterLfo.type = 'triangle';
    flutterLfo.frequency.value = 6.2; // Fast pinch-roller flutter (~6.2 Hz)
    const flutterDepth = ctx.createGain();
    flutterDepth.gain.value = 0;
    flutterLfo.connect(flutterDepth);
    flutterDepth.connect(tapeDelay.delayTime);

    // Warm analog tape head low-pass rolloff
    const tapeTone = ctx.createBiquadFilter();
    tapeTone.type = 'lowpass';
    tapeTone.frequency.value = 20000;
    tapeTone.Q.value = 0.7;

    // Gentle tape saturation curve
    const sat = ctx.createWaveShaper();
    const n = 8192;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = Math.tanh(x * 1.15) / Math.tanh(1.15);
    }
    sat.curve = curve;

    // Register the serial tape chain inside the shared master graph.
    // The disabled stage has a real bypass; no broad disconnect or second
    // output path. Do not start modulation until insertion succeeded.
    tapeDelay.connect(sat);
    sat.connect(tapeTone);
    if (!mixer.insertMasterEffect('tape', tapeDelay, tapeTone)) return;
    wowLfo.start();
    flutterLfo.start();

    // Continuous looping vinyl dust & crackle bed
    vinylSource = ctx.createBufferSource();
    vinylSource.buffer = buildVinylBuffer(ctx.sampleRate);
    vinylSource.loop = true;

    const vinylHp = ctx.createBiquadFilter();
    vinylHp.type = 'highpass';
    vinylHp.frequency.value = 450;

    vinylGain = ctx.createGain();
    vinylGain.gain.value = 0;

    vinylSource.connect(vinylHp);
    vinylHp.connect(vinylGain);
    // Vinyl is another source, not a return from the dry send. Master volume,
    // tone and compression therefore apply to it as well.
    vinylGain.connect(masterInput);
    vinylSource.start();

    tapeNodes = { wowDepth, flutterDepth, tapeTone, sat };
    isHooked = true;
    updateTapeParams();
  }

  function updateTapeParams() {
    const enabled = !!document.getElementById('tapeOn')?.checked;
    const wowPct = Number(document.getElementById('tapeWow')?.value || 25) / 100;
    const vinylPct = Number(document.getElementById('tapeVinyl')?.value || 20) / 100;

    const wowLbl = document.getElementById('tapeWowVal');
    if (wowLbl) wowLbl.textContent = Math.round(wowPct * 100) + '%';
    const vinLbl = document.getElementById('tapeVinylVal');
    if (vinLbl) vinLbl.textContent = Math.round(vinylPct * 100) + '%';

    if (!ctx) return;
    if (enabled && !isHooked) setupTapeEngine();
    if (!tapeNodes) return;
    const engaged = enabled && window.GrooveMixer?.setMasterEffectEnabled('tape', true);
    if (!enabled) window.GrooveMixer?.setMasterEffectEnabled('tape', false);
    const now = ctx.currentTime;
    if (!engaged) {
      tapeNodes.wowDepth.gain.setTargetAtTime(0, now, 0.03);
      tapeNodes.flutterDepth.gain.setTargetAtTime(0, now, 0.03);
      tapeNodes.tapeTone.frequency.setTargetAtTime(20000, now, 0.04);
      if (vinylGain) vinylGain.gain.setTargetAtTime(0, now, 0.04);
    } else {
      // Subtle pitch wobble in seconds (up to ~2.2ms wow + ~0.4ms flutter)
      tapeNodes.wowDepth.gain.setTargetAtTime(wowPct * 0.0022, now, 0.04);
      tapeNodes.flutterDepth.gain.setTargetAtTime(wowPct * 0.00045, now, 0.04);
      // Warm tape head rolloff from 15kHz down to 5.5kHz as wow/age increases
      const cutoff = 15500 - wowPct * 9500;
      tapeNodes.tapeTone.frequency.setTargetAtTime(cutoff, now, 0.04);
      if (vinylGain) vinylGain.gain.setTargetAtTime(vinylPct * 0.22, now, 0.04);
    }
  }

  function initLofiTapeUI() {
    if (document.getElementById('lofiTapeBar')) return;
    const app = document.querySelector('.app');
    if (!app) return;

    const bar = document.createElement('div');
    bar.id = 'lofiTapeBar';
    bar.style.cssText = 'background:#171b24;border:1px solid #2c3446;border-radius:12px;padding:8px 14px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;';
    bar.innerHTML = `
      <div class="row" style="gap:10px;">
        <strong style="font-size:12px;color:#f59e0b;">Analog Tape & Vinyl</strong>
        <label class="control" title="Engage warm tape saturation, motor wow/flutter & vinyl crackle">
          <input id="tapeOn" type="checkbox" /> Tape & Vinyl
        </label>
        <label class="control" title="Tape motor wow/flutter pitch drift and warm high-end rolloff">
          Wow/Age <input id="tapeWow" type="range" min="0" max="100" value="30" /><span id="tapeWowVal">30%</span>
        </label>
        <label class="control" title="Background vinyl dust hiss and crackle level">
          Vinyl Crackle <input id="tapeVinyl" type="range" min="0" max="100" value="25" /><span id="tapeVinylVal">25%</span>
        </label>
      </div>
      <span class="hint">Adds subtle pitch drift, warm tape rolloff & dust texture for Deep House & Dub Techno</span>
    `;

    const songDock = document.getElementById('songArrangerDock');
    const patternDock = document.getElementById('patternDock');
    const anchor = songDock || patternDock;
    if (anchor) {
      app.insertBefore(bar, anchor);
    } else {
      app.appendChild(bar);
    }

    ['tapeOn', 'tapeWow', 'tapeVinyl'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('input', updateTapeParams);
    });

    if (typeof window.initAudio === 'function') {
      const origInitAudio = window.initAudio;
      window.initAudio = function () {
        origInitAudio();
        updateTapeParams();
      };
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initLofiTapeUI);
  } else {
    initLofiTapeUI();
  }
})();
