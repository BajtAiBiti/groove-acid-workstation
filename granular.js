// granular.js — Stereo Granular Cloud & Shimmer Reverb Send + Infinite Freeze
// Drop into Netlify folder and include <script src="granular.js"></script> at the bottom of index.html

(function () {
  if (window.__granularCloudLoaded) return;
  window.__granularCloudLoaded = true;

  let initialized = false;
  let audioCtx = null;
  let tapNode = null;
  let sendGain = null;
  let wetGain = null;
  let shimmerGain = null;
  let freezeActive = false;

  // Granular & Shimmer nodes
  let cloudMerger = null;
  let grainDelayL = null;
  let grainDelayR = null;
  let grainModL = null;
  let grainModR = null;
  let grainModGainL = null;
  let grainModGainR = null;
  let feedbackL = null;
  let feedbackR = null;
  let dampFilterL = null;
  let dampFilterR = null;

  // Dual-head pitch-shifter (+1 octave) for shimmer feedback loop
  let shimDelayA = null;
  let shimDelayB = null;
  let shimGainA = null;
  let shimGainB = null;
  let shimWindowTimer = null;

  // Freeze loop buffer
  let freezeBuffer = null;
  let freezeRecordNode = null;
  let freezeSource = null;
  let freezeGain = null;

  // Parameters
  const params = {
    mix: 0.0,       // 0..1 send level
    size: 0.55,     // 0..1 cloud grain size & decay
    shimmer: 0.42,  // 0..1 +1 octave pitch feedback
    tone: 4200      // lowpass damping Hz
  };

  function resolveAudioGraph() {
    const ctx = window.ctx || window.audioCtx || (window.audioEngine && window.audioEngine.ctx);
    const master =
      window.masterGain ||
      (window.audioEngine && window.audioEngine.masterGain) ||
      (window.Audio && window.Audio.masterGain);
    return { ctx, master };
  }

  function initAudio() {
    if(window.GrooveSongImport?.ownsTransport())return false;
    if (initialized) {
      if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
      return true;
    }

    const { ctx, master } = resolveAudioGraph();
    if (!ctx || !master) return false;

    audioCtx = ctx;
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }

    // Parallel send tap from masterGain -> direct to ctx.destination (never breaks core dry path)
    sendGain = audioCtx.createGain();
    sendGain.gain.value = params.mix;

    wetGain = audioCtx.createGain();
    wetGain.gain.value = 0.85;

    // Input diffuser & stereo cloud delays
    grainDelayL = audioCtx.createDelay(2.0);
    grainDelayR = audioCtx.createDelay(2.0);
    grainDelayL.delayTime.value = 0.19;
    grainDelayR.delayTime.value = 0.27;

    // Granular pitch/time scatter LFOs
    grainModL = audioCtx.createOscillator();
    grainModR = audioCtx.createOscillator();
    grainModL.type = 'sine';
    grainModR.type = 'triangle';
    grainModL.frequency.value = 5.3;
    grainModR.frequency.value = 6.7;

    grainModGainL = audioCtx.createGain();
    grainModGainR = audioCtx.createGain();
    grainModGainL.gain.value = 0.008;
    grainModGainR.gain.value = 0.009;

    grainModL.connect(grainModGainL);
    grainModR.connect(grainModGainR);
    grainModGainL.connect(grainDelayL.delayTime);
    grainModGainR.connect(grainDelayR.delayTime);
    grainModL.start();
    grainModR.start();

    // Damping filters inside feedback cloud
    dampFilterL = audioCtx.createBiquadFilter();
    dampFilterR = audioCtx.createBiquadFilter();
    dampFilterL.type = 'lowpass';
    dampFilterR.type = 'lowpass';
    dampFilterL.frequency.value = params.tone;
    dampFilterR.frequency.value = params.tone;

    // Cross-stereo feedback matrix
    feedbackL = audioCtx.createGain();
    feedbackR = audioCtx.createGain();
    feedbackL.gain.value = 0.62;
    feedbackR.gain.value = 0.62;

    // Dual-head granular octave-up (+12st) shimmer engine
    const shimInput = audioCtx.createGain();
    shimDelayA = audioCtx.createDelay(0.5);
    shimDelayB = audioCtx.createDelay(0.5);
    shimGainA = audioCtx.createGain();
    shimGainB = audioCtx.createGain();
    shimmerGain = audioCtx.createGain();
    shimmerGain.gain.value = params.shimmer * 0.55;

    shimInput.connect(shimDelayA);
    shimInput.connect(shimDelayB);
    shimDelayA.connect(shimGainA);
    shimDelayB.connect(shimGainB);
    shimGainA.connect(shimmerGain);
    shimGainB.connect(shimmerGain);

    // Sawtooth delay-time sweep at +1 octave rate (1.0s per sec -> half-speed read / double-speed upward pitch)
    const grainWinSec = 0.075;
    let phase = 0;
    const stepMs = 15;
    shimWindowTimer = setInterval(() => {
      if (!audioCtx || audioCtx.state !== 'running') return;
      const now = audioCtx.currentTime;
      phase = (phase + (stepMs / 1000) / grainWinSec) % 1;
      const phaseB = (phase + 0.5) % 1;

      // Decreasing delay time sweeps pitch UP by +1 octave
      const dA = (1 - phase) * grainWinSec + 0.005;
      const dB = (1 - phaseB) * grainWinSec + 0.005;

      // Hann-like crossfade windows to eliminate clicks
      const wA = Math.sin(phase * Math.PI);
      const wB = Math.sin(phaseB * Math.PI);

      shimDelayA.delayTime.setTargetAtTime(dA, now, 0.008);
      shimDelayB.delayTime.setTargetAtTime(dB, now, 0.008);
      shimGainA.gain.setTargetAtTime(wA, now, 0.008);
      shimGainB.gain.setTargetAtTime(wB, now, 0.008);
    }, stepMs);

    // Connect Stereo Cloud Graph
    master.connect(sendGain);

    sendGain.connect(grainDelayL);
    sendGain.connect(grainDelayR);

    grainDelayL.connect(dampFilterL);
    grainDelayR.connect(dampFilterR);

    // Cross-feed stereo cloud
    dampFilterL.connect(feedbackL);
    dampFilterR.connect(feedbackR);
    feedbackL.connect(grainDelayR);
    feedbackR.connect(grainDelayL);

    // Feed shimmer pitch loop
    dampFilterL.connect(shimInput);
    dampFilterR.connect(shimInput);
    shimmerGain.connect(grainDelayL);
    shimmerGain.connect(grainDelayR);

    // Merge stereo output
    cloudMerger = audioCtx.createChannelMerger(2);
    dampFilterL.connect(cloudMerger, 0, 0);
    dampFilterR.connect(cloudMerger, 0, 1);

    // Infinite Freeze buffer node
    freezeGain = audioCtx.createGain();
    freezeGain.gain.value = 0.0;
    freezeGain.connect(grainDelayL);
    freezeGain.connect(grainDelayR);

    // Capture circular ring buffer for instant Freeze
    const ringLen = Math.floor(audioCtx.sampleRate * 1.2);
    freezeBuffer = audioCtx.createBuffer(2, ringLen, audioCtx.sampleRate);
    let writePos = 0;

    if (audioCtx.createScriptProcessor) {
      freezeRecordNode = audioCtx.createScriptProcessor(2048, 2, 2);
      freezeRecordNode.onaudioprocess = (ev) => {
        if (freezeActive) return;
        const inL = ev.inputBuffer.getChannelData(0);
        const inR = ev.inputBuffer.numberOfChannels > 1 ? ev.inputBuffer.getChannelData(1) : inL;
        const outL = freezeBuffer.getChannelData(0);
        const outR = freezeBuffer.getChannelData(1);
        for (let i = 0; i < inL.length; i++) {
          outL[writePos] = inL[i];
          outR[writePos] = inR[i];
          writePos = (writePos + 1) % ringLen;
        }
      };
      // Tap master into ring recorder via silent sink
      const silentSink = audioCtx.createGain();
      silentSink.gain.value = 0;
      master.connect(freezeRecordNode);
      freezeRecordNode.connect(silentSink);
      silentSink.connect(audioCtx.destination);
    }

    cloudMerger.connect(wetGain);
    wetGain.connect(audioCtx.destination);

    initialized = true;
    applyParams();
    return true;
  }

  function applyParams() {
    if (!initialized || !audioCtx) return;
    const now = audioCtx.currentTime;

    if (sendGain) sendGain.gain.setTargetAtTime(params.mix, now, 0.02);

    // Size scales delay spacing, grain scatter, and feedback tail
    const baseL = 0.11 + params.size * 0.28;
    const baseR = 0.16 + params.size * 0.34;
    const fb = Math.min(0.89, 0.38 + params.size * 0.49);

    if (grainDelayL) grainDelayL.delayTime.setTargetAtTime(baseL, now, 0.04);
    if (grainDelayR) grainDelayR.delayTime.setTargetAtTime(baseR, now, 0.04);
    if (grainModGainL) grainModGainL.gain.setTargetAtTime(0.004 + params.size * 0.014, now, 0.04);
    if (grainModGainR) grainModGainR.gain.setTargetAtTime(0.005 + params.size * 0.015, now, 0.04);

    if (feedbackL) feedbackL.gain.setTargetAtTime(freezeActive ? 0.93 : fb, now, 0.04);
    if (feedbackR) feedbackR.gain.setTargetAtTime(freezeActive ? 0.93 : fb, now, 0.04);

    if (shimmerGain) {
      shimmerGain.gain.setTargetAtTime(params.shimmer * 0.58, now, 0.03);
    }
    if (dampFilterL) dampFilterL.frequency.setTargetAtTime(params.tone, now, 0.03);
    if (dampFilterR) dampFilterR.frequency.setTargetAtTime(params.tone, now, 0.03);
  }

  function toggleFreeze(btnEl) {
    if (!initAudio()) return;
    freezeActive = !freezeActive;
    const now = audioCtx.currentTime;

    if (freezeActive) {
      // Crossfade loop grain from captured buffer into the granular cloud
      if (freezeSource) {
        try { freezeSource.stop(); } catch (_) {}
      }
      freezeSource = audioCtx.createBufferSource();
      freezeSource.buffer = freezeBuffer;
      freezeSource.loop = true;
      freezeSource.loopStart = 0.05;
      freezeSource.loopEnd = Math.min(1.15, freezeBuffer.duration - 0.02);
      freezeSource.connect(freezeGain);
      freezeSource.start(0, 0.05);

      freezeGain.gain.setTargetAtTime(0.65, now, 0.08);
      if (sendGain && params.mix < 0.25) {
        // Ensure audible wash even if send was low when freeze was pressed
        wetGain.gain.setTargetAtTime(1.0, now, 0.05);
      }
    } else {
      freezeGain.gain.setTargetAtTime(0.0, now, 0.15);
      setTimeout(() => {
        if (!freezeActive && freezeSource) {
          try { freezeSource.stop(); } catch (_) {}
          freezeSource = null;
        }
      }, 450);
    }

    applyParams();
    if (btnEl) {
      btnEl.classList.toggle('is-frozen', freezeActive);
      btnEl.textContent = freezeActive ? 'FREEZE: ON' : 'FREEZE CLOUD';
    }
  }

  function injectStyles() {
    if (document.getElementById('granular-cloud-styles')) return;
    const style = document.createElement('style');
    style.id = 'granular-cloud-styles';
    style.textContent = `
      .granular-panel {
        background: linear-gradient(145deg, rgba(16, 20, 34, 0.94), rgba(10, 13, 24, 0.96));
        border: 1px solid rgba(138, 92, 246, 0.42);
        border-radius: 10px;
        padding: 12px 14px;
        margin: 10px 0;
        color: #e2e8f0;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        box-shadow: 0 6px 22px rgba(0, 0, 0, 0.35);
      }
      .granular-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 10px;
        gap: 10px;
        flex-wrap: wrap;
      }
      .granular-title {
        font-size: 12px;
        font-weight: 800;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: #c4b5fd;
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .granular-badge {
        background: rgba(139, 92, 246, 0.22);
        border: 1px solid rgba(167, 139, 250, 0.45);
        color: #ddd6fe;
        font-size: 10px;
        padding: 2px 6px;
        border-radius: 4px;
      }
      .granular-freeze-btn {
        background: rgba(56, 189, 248, 0.14);
        color: #7dd3fc;
        border: 1px solid rgba(56, 189, 248, 0.48);
        border-radius: 6px;
        padding: 5px 12px;
        font-size: 11px;
        font-weight: 800;
        letter-spacing: 0.06em;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      .granular-freeze-btn:hover {
        background: rgba(56, 189, 248, 0.28);
        color: #ffffff;
      }
      .granular-freeze-btn.is-frozen {
        background: linear-gradient(135deg, #06b6d4, #8b5cf6);
        color: #050811;
        border-color: #67e8f9;
        box-shadow: 0 0 16px rgba(56, 189, 248, 0.65);
      }
      .granular-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(135px, 1fr));
        gap: 12px;
      }
      .granular-ctrl {
        display: flex;
        flex-direction: column;
        gap: 4px;
        background: rgba(255, 255, 255, 0.03);
        padding: 8px 10px;
        border-radius: 7px;
        border: 1px solid rgba(255, 255, 255, 0.06);
      }
      .granular-ctrl-top {
        display: flex;
        justify-content: space-between;
        font-size: 11px;
        color: #94a3b8;
      }
      .granular-ctrl-val {
        color: #c4b5fd;
        font-weight: 700;
      }
      .granular-slider {
        width: 100%;
        accent-color: #a78bfa;
        cursor: pointer;
      }
    `;
    document.head.appendChild(style);
  }

  function mountUI() {
    if (document.getElementById('granular-cloud-panel')) return;

    const panel = document.createElement('div');
    panel.id = 'granular-cloud-panel';
    panel.className = 'granular-panel';
    panel.innerHTML = `
      <div class="granular-header">
        <div class="granular-title">
          <span>Granular Cloud & Shimmer</span>
          <span class="granular-badge">+1 OCTAVE WASH</span>
        </div>
        <button type="button" class="granular-freeze-btn" id="granular-freeze-btn">FREEZE CLOUD</button>
      </div>
      <div class="granular-grid">
        <div class="granular-ctrl">
          <div class="granular-ctrl-top">
            <span>Cloud Send</span>
            <span class="granular-ctrl-val" id="gran-val-mix">0%</span>
          </div>
          <input type="range" class="granular-slider" id="gran-mix" min="0" max="100" value="0">
        </div>
        <div class="granular-ctrl">
          <div class="granular-ctrl-top">
            <span>Size / Decay</span>
            <span class="granular-ctrl-val" id="gran-val-size">55%</span>
          </div>
          <input type="range" class="granular-slider" id="gran-size" min="5" max="100" value="55">
        </div>
        <div class="granular-ctrl">
          <div class="granular-ctrl-top">
            <span>Shimmer (+8va)</span>
            <span class="granular-ctrl-val" id="gran-val-shimmer">42%</span>
          </div>
          <input type="range" class="granular-slider" id="gran-shimmer" min="0" max="100" value="42">
        </div>
        <div class="granular-ctrl">
          <div class="granular-ctrl-top">
            <span>Cloud Tone</span>
            <span class="granular-ctrl-val" id="gran-val-tone">4.2 kHz</span>
          </div>
          <input type="range" class="granular-slider" id="gran-tone" min="600" max="9500" step="100" value="4200">
        </div>
      </div>
    `;

    // Place cleanly alongside existing FX / Mixer / Delay sections
    const anchor =
      document.querySelector('#fx-rack, .fx-rack, .mixer-panel, #mixer-panel, .controls-wrap, main') ||
      document.body;
    anchor.appendChild(panel);

    const freezeBtn = panel.querySelector('#granular-freeze-btn');
    freezeBtn.addEventListener('click', () => toggleFreeze(freezeBtn));

    const bindSlider = (id, valId, fmt, setter) => {
      const el = panel.querySelector(id);
      const valEl = panel.querySelector(valId);
      el.addEventListener('input', () => {
        initAudio();
        const raw = Number(el.value);
        valEl.textContent = fmt(raw);
        setter(raw);
        applyParams();
      });
    };

    bindSlider('#gran-mix', '#gran-val-mix', (v) => `${v}%`, (v) => { params.mix = v / 100; });
    bindSlider('#gran-size', '#gran-val-size', (v) => `${v}%`, (v) => { params.size = v / 100; });
    bindSlider('#gran-shimmer', '#gran-val-shimmer', (v) => `${v}%`, (v) => { params.shimmer = v / 100; });
    bindSlider('#gran-tone', '#gran-val-tone', (v) => `${(v / 1000).toFixed(1)} kHz`, (v) => { params.tone = v; });
  }

  function init() {
    injectStyles();
    mountUI();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.GranularCloud = {
    hasCaptureGraph:()=>initialized,
    initAudio,
    toggleFreeze: () => toggleFreeze(document.getElementById('granular-freeze-btn')),
    setMix: (pct) => {
      initAudio();
      params.mix = Math.max(0, Math.min(1, pct / 100));
      applyParams();
    }
  };
})();
