// looper.js — 1-Bar Live Performance Looper, Half-Speed (0.5x), Reverse & Tape Brake
// Drop into Netlify folder and include <script src="looper.js"></script> at the bottom of index.html

(function () {
  if (window.__liveLooperLoaded) return;
  window.__liveLooperLoaded = true;

  let initialized = false;
  let audioCtx = null;
  let masterNode = null;

  // Circular 1-bar stereo capture buffer (up to 4s for slow BPMs)
  const MAX_BUF_SEC = 4.0;
  let ringL = null;
  let ringR = null;
  let ringSize = 0;
  let writeIdx = 0;
  let recorderNode = null;

  // Wet/Dry crossfade architecture (keeps dry master untouched when idle, ducks dry during loop/mangle)
  let fxBusGain = null;
  let loopPlayerNode = null;

  // Playback state
  let activeMode = null; // null | 'loop' | 'half' | 'reverse' | 'brake'
  let loopSamples = 0;
  let playCursor = 0;
  let playRate = 1.0;
  let brakeActive = false;

  // Loop division options (in beats: 4 = 1 Bar, 2 = 1/2 Bar, 1 = 1/4 Beat)
  let loopBeats = 4;

  function resolveAudioGraph() {
    const ctx = window.ctx || window.audioCtx || (window.audioEngine && window.audioEngine.ctx);
    const master =
      window.masterGain ||
      (window.audioEngine && window.audioEngine.masterGain) ||
      (window.Audio && window.Audio.masterGain);
    return { ctx, master };
  }

  function getCurrentBPM() {
    const bpmEl = document.querySelector('#bpm, #bpm-input, [data-param="bpm"], input[name="bpm"]');
    if (bpmEl && Number(bpmEl.value) > 20) return Number(bpmEl.value);
    if (typeof window.bpm === 'number' && window.bpm > 20) return window.bpm;
    if (window.state && typeof window.state.bpm === 'number' && window.state.bpm > 20) return window.state.bpm;
    return 128;
  }

  function getOneBarSamples() {
    const bpm = getCurrentBPM();
    const secPerBeat = 60 / bpm;
    const totalSec = Math.min(MAX_BUF_SEC - 0.05, secPerBeat * loopBeats);
    return Math.max(2048, Math.floor((audioCtx ? audioCtx.sampleRate : 44100) * totalSec));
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
    masterNode = master;
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }

    ringSize = Math.floor(audioCtx.sampleRate * MAX_BUF_SEC);
    ringL = new Float32Array(ringSize);
    ringR = new Float32Array(ringSize);
    writeIdx = 0;

    // Continuous circular ring buffer recorder tapped from masterGain
    if (audioCtx.createScriptProcessor) {
      recorderNode = audioCtx.createScriptProcessor(1024, 2, 2);
      recorderNode.onaudioprocess = (ev) => {
        const inL = ev.inputBuffer.getChannelData(0);
        const inR = ev.inputBuffer.numberOfChannels > 1 ? ev.inputBuffer.getChannelData(1) : inL;

        // Freeze recording while mangling so buffer stays locked to the grabbed phrase
        if (!activeMode) {
          for (let i = 0; i < inL.length; i++) {
            ringL[writeIdx] = inL[i];
            ringR[writeIdx] = inR[i];
            writeIdx = (writeIdx + 1) % ringSize;
          }
        }
      };

      const silentSink = audioCtx.createGain();
      silentSink.gain.value = 0;
      masterNode.connect(recorderNode);
      recorderNode.connect(silentSink);
      silentSink.connect(audioCtx.destination);

      // Custom buffer playback processor for real-time variable speed, reverse, and tape brake
      loopPlayerNode = audioCtx.createScriptProcessor(1024, 0, 2);
      loopPlayerNode.onaudioprocess = (ev) => {
        const outL = ev.outputBuffer.getChannelData(0);
        const outR = ev.outputBuffer.getChannelData(1);

        if (!activeMode || loopSamples <= 0) {
          outL.fill(0);
          outR.fill(0);
          return;
        }

        // Start index of the captured phrase inside the circular ring
        const startAnchor = (writeIdx - loopSamples + ringSize) % ringSize;

        for (let i = 0; i < outL.length; i++) {
          // Tape brake exponential spin-down curve
          if (activeMode === 'brake') {
            playRate *= 0.99988;
            if (playRate < 0.004) playRate = 0;
          }

          // Linear interpolation read from captured window
          const posFloor = Math.floor(playCursor);
          const frac = playCursor - posFloor;
          const idx0 = (startAnchor + ((posFloor % loopSamples) + loopSamples) % loopSamples) % ringSize;
          const idx1 = (startAnchor + (((posFloor + 1) % loopSamples) + loopSamples) % loopSamples) % ringSize;

          // Edge de-click micro-fade (64 samples at loop boundaries)
          const normPos = ((playCursor % loopSamples) + loopSamples) % loopSamples;
          let env = 1.0;
          if (activeMode !== 'brake') {
            if (normPos < 64) env = normPos / 64;
            else if (normPos > loopSamples - 64) env = (loopSamples - normPos) / 64;
          }

          outL[i] = (ringL[idx0] + (ringL[idx1] - ringL[idx0]) * frac) * env;
          outR[i] = (ringR[idx0] + (ringR[idx1] - ringR[idx0]) * frac) * env;

          playCursor += playRate;

          if (activeMode !== 'brake') {
            if (playCursor >= loopSamples) playCursor -= loopSamples;
            else if (playCursor < 0) playCursor += loopSamples;
          } else if (playCursor >= ringSize - 2) {
            playRate = 0;
          }
        }
      };

      fxBusGain = audioCtx.createGain();
      fxBusGain.gain.value = 0.0;
      loopPlayerNode.connect(fxBusGain);
      fxBusGain.connect(audioCtx.destination);
    }

    initialized = true;
    return true;
  }

  function engageMode(mode) {
    if (!initAudio()) return;

    // Clicking the same active mode toggles it off cleanly
    if (activeMode === mode) {
      releaseMode();
      return;
    }

    const now = audioCtx.currentTime;
    loopSamples = getOneBarSamples();
    activeMode = mode;

    if (mode === 'loop') {
      playRate = 1.0;
      playCursor = 0;
    } else if (mode === 'half') {
      playRate = 0.5;
      playCursor = 0;
    } else if (mode === 'reverse') {
      playRate = -1.0;
      playCursor = loopSamples - 2;
    } else if (mode === 'brake') {
      // Grab the most recent 1-bar window and spin down from 1.0x -> 0.0x
      loopSamples = Math.floor(audioCtx.sampleRate * 3.5);
      playRate = 1.0;
      playCursor = loopSamples - Math.floor(audioCtx.sampleRate * 0.06);
    }

    // Mute live master output & bring up looper output instantly (zero-latency DJ takeover)
    masterNode.gain.cancelScheduledValues(now);
    masterNode.gain.setTargetAtTime(0.0001, now, 0.008);

    fxBusGain.gain.cancelScheduledValues(now);
    fxBusGain.gain.setTargetAtTime(1.0, now, 0.008);

    updateButtonStates();
  }

  function releaseMode() {
    if (!initialized || !activeMode) return;
    const now = audioCtx.currentTime;
    activeMode = null;

    // Snap live mix back in on beat
    fxBusGain.gain.cancelScheduledValues(now);
    fxBusGain.gain.setTargetAtTime(0.0, now, 0.01);

    masterNode.gain.cancelScheduledValues(now);
    masterNode.gain.setTargetAtTime(1.0, now, 0.01);

    updateButtonStates();
  }

  function updateButtonStates() {
    const btns = document.querySelectorAll('[data-looper-mode]');
    btns.forEach((btn) => {
      const m = btn.getAttribute('data-looper-mode');
      btn.classList.toggle('is-engaged', activeMode === m);
    });
    const statusEl = document.getElementById('looper-status-badge');
    if (statusEl) {
      statusEl.textContent = activeMode ? `ACTIVE: ${activeMode.toUpperCase()}` : 'THRU / READY';
      statusEl.classList.toggle('is-live', Boolean(activeMode));
    }
  }

  function injectStyles() {
    if (document.getElementById('live-looper-styles')) return;
    const style = document.createElement('style');
    style.id = 'live-looper-styles';
    style.textContent = `
      .looper-panel {
        background: linear-gradient(145deg, rgba(22, 16, 28, 0.95), rgba(11, 12, 20, 0.97));
        border: 1px solid rgba(244, 63, 94, 0.42);
        border-radius: 10px;
        padding: 12px 14px;
        margin: 10px 0;
        color: #f1f5f9;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        box-shadow: 0 6px 22px rgba(0, 0, 0, 0.35);
      }
      .looper-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 10px;
        gap: 8px;
        flex-wrap: wrap;
      }
      .looper-title {
        font-size: 12px;
        font-weight: 800;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: #fda4af;
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .looper-badge {
        background: rgba(244, 63, 94, 0.16);
        border: 1px solid rgba(251, 113, 133, 0.4);
        color: #fecdd3;
        font-size: 10px;
        padding: 2px 7px;
        border-radius: 4px;
      }
      .looper-badge.is-live {
        background: #f43f5e;
        color: #090a0f;
        font-weight: 900;
        box-shadow: 0 0 12px rgba(244, 63, 94, 0.7);
      }
      .looper-div-group {
        display: flex;
        gap: 4px;
      }
      .looper-div-btn {
        background: rgba(255, 255, 255, 0.05);
        color: #94a3b8;
        border: 1px solid rgba(255, 255, 255, 0.12);
        border-radius: 5px;
        padding: 3px 8px;
        font-size: 10px;
        font-weight: 700;
        cursor: pointer;
      }
      .looper-div-btn.is-selected {
        background: rgba(251, 113, 133, 0.24);
        color: #ffe4e6;
        border-color: #fb7185;
      }
      .looper-pads {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(125px, 1fr));
        gap: 8px;
      }
      .looper-pad-btn {
        background: rgba(30, 27, 46, 0.85);
        color: #e2e8f0;
        border: 1px solid rgba(255, 255, 255, 0.14);
        border-radius: 8px;
        padding: 10px 8px;
        font-size: 11px;
        font-weight: 800;
        letter-spacing: 0.04em;
        cursor: pointer;
        text-align: center;
        transition: all 0.1s ease;
        user-select: none;
      }
      .looper-pad-btn:hover {
        border-color: rgba(251, 113, 133, 0.65);
        background: rgba(48, 35, 62, 0.9);
      }
      .looper-pad-btn.is-engaged {
        background: linear-gradient(135deg, #f43f5e, #f59e0b);
        color: #090a0f;
        border-color: #fde047;
        box-shadow: 0 0 18px rgba(244, 63, 94, 0.65);
        transform: scale(0.98);
      }
      .looper-sub {
        display: block;
        font-size: 9px;
        font-weight: 600;
        opacity: 0.78;
        margin-top: 3px;
      }
    `;
    document.head.appendChild(style);
  }

  function mountUI() {
    if (document.getElementById('live-looper-panel')) return;

    const panel = document.createElement('div');
    panel.id = 'live-looper-panel';
    panel.className = 'looper-panel';
    panel.innerHTML = `
      <div class="looper-header">
        <div class="looper-title">
          <span>Live Beat Looper & Turntable</span>
          <span class="looper-badge" id="looper-status-badge">THRU / READY</span>
        </div>
        <div class="looper-div-group" title="Loop Capture Length">
          <button type="button" class="looper-div-btn is-selected" data-beats="4">1 BAR</button>
          <button type="button" class="looper-div-btn" data-beats="2">1/2 BAR</button>
          <button type="button" class="looper-div-btn" data-beats="1">1/4 BEAT</button>
        </div>
      </div>
      <div class="looper-pads">
        <button type="button" class="looper-pad-btn" data-looper-mode="loop">
          1-BAR LOOP
          <span class="looper-sub">Grab & Repeat</span>
        </button>
        <button type="button" class="looper-pad-btn" data-looper-mode="half">
          HALF-SPEED (0.5x)
          <span class="looper-sub">-1 Oct Chopped</span>
        </button>
        <button type="button" class="looper-pad-btn" data-looper-mode="reverse">
          REVERSE
          <span class="looper-sub">Backspin Buffer</span>
        </button>
        <button type="button" class="looper-pad-btn" data-looper-mode="brake">
          TAPE BRAKE
          <span class="looper-sub">Spin-Down Halt</span>
        </button>
      </div>
    `;

    const anchor =
      document.querySelector('#fx-rack, .fx-rack, .mixer-panel, #mixer-panel, .controls-wrap, main') ||
      document.body;
    anchor.appendChild(panel);

    // Division selectors
    panel.querySelectorAll('.looper-div-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        loopBeats = Number(btn.getAttribute('data-beats')) || 4;
        panel.querySelectorAll('.looper-div-btn').forEach((b) => b.classList.remove('is-selected'));
        btn.classList.add('is-selected');
        if (activeMode && activeMode !== 'brake') {
          loopSamples = getOneBarSamples();
        }
      });
    });

    // Performance pads: support both click-toggle AND momentary hold (hold > 220ms releases on pointerup)
    panel.querySelectorAll('[data-looper-mode]').forEach((btn) => {
      const mode = btn.getAttribute('data-looper-mode');
      let downTime = 0;

      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        downTime = performance.now();
        if (activeMode === mode) {
          releaseMode();
          downTime = 0;
        } else {
          engageMode(mode);
        }
      });

      const handleUp = () => {
        if (!downTime) return;
        const heldMs = performance.now() - downTime;
        downTime = 0;
        // If held like a momentary DJ pad, snap back cleanly on release
        if (heldMs > 220 && activeMode === mode) {
          releaseMode();
        }
      };

      btn.addEventListener('pointerup', handleUp);
      btn.addEventListener('pointerleave', handleUp);
    });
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

  window.LiveLooper = {
    hasCaptureGraph:()=>initialized,
    engage: engageMode,
    release: releaseMode,
    setBeats: (b) => { loopBeats = b; }
  };
})();
