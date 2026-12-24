// xy-pad.js — Live Macro XY Kaoss Pad + Latch & 2-Bar Motion Recorder
// Drop into Netlify folder and include <script src="xy-pad.js"></script> at the bottom of index.html

(function () {
  if (window.__xyKaossLoaded) return;
  window.__xyKaossLoaded = true;

  // Macro routing presets mapping X (0..1) and Y (0..1) to workstation DOM controls & add-on APIs
  const MACRO_PRESETS = {
    acid_wash: {
      label: '303 Cutoff × Granular Shimmer',
      xLabel: 'X: 303 Cutoff + Cloud Send',
      yLabel: 'Y: 303 Resonance + Delay Fdbk',
      apply(nx, ny) {
        setControlValue(['#cutoff', '#bass-cutoff', '[data-param="cutoff"]', 'input[id*="cutoff" i]'], nx);
        setControlValue(['#resonance', '#reso', '#bass-reso', '[data-param="resonance"]', 'input[id*="res" i]'], ny);
        setControlValue(['#gran-mix'], Math.pow(nx, 1.35) * 0.85);
        setControlValue(['#delay-feedback', '#dub-feedback', 'input[id*="feedback" i]'], ny * 0.85);
      }
    },
    dub_space: {
      label: 'Dub Echo × Granular Cloud',
      xLabel: 'X: Delay Time + Cloud Size',
      yLabel: 'Y: Delay Send + Shimmer',
      apply(nx, ny) {
        setControlValue(['#delay-time', '#dub-time', 'input[id*="delay" i][id*="time" i]'], nx);
        setControlValue(['#gran-size'], 0.15 + nx * 0.85);
        setControlValue(['#delay-mix', '#delay-send', 'input[id*="delay" i][id*="mix" i]'], ny * 0.9);
        setControlValue(['#gran-mix'], ny * 0.85);
        setControlValue(['#gran-shimmer'], ny);
      }
    },
    filter_chaos: {
      label: 'Master Filter × LFO / Distortion',
      xLabel: 'X: Master/303 Cutoff Sweep',
      yLabel: 'Y: Drive / LFO Depth',
      apply(nx, ny) {
        setControlValue(['#cutoff', '#bass-cutoff', 'input[id*="cutoff" i]'], nx);
        setControlValue(['#drive', '#distortion', '#overdrive', 'input[id*="drive" i]', 'input[id*="dist" i]'], ny);
        setControlValue(['#lfo-depth', '#mod-depth', 'input[id*="lfo" i][id*="depth" i]'], ny);
      }
    },
    lofi_crush: {
      label: 'Tape Warble × Cloud Tone',
      xLabel: 'X: Cloud Lowpass Tone',
      yLabel: 'Y: Wow/Flutter + Cloud Wash',
      apply(nx, ny) {
        setControlValue(['#gran-tone'], 0.1 + nx * 0.9);
        setControlValue(['#lofi-wow', '#tape-wow', 'input[id*="wow" i]', 'input[id*="flutter" i]'], ny);
        setControlValue(['#gran-mix'], ny * 0.75);
      }
    }
  };

  let activePresetKey = 'acid_wash';
  let posX = 0.5;
  let posY = 0.35;
  let isPointerDown = false;
  let holdLatch = true;

  // 2-Bar Motion Recorder state
  let isRecording = false;
  let isPlayingMotion = false;
  let motionFrames = []; // Array of { tNorm, x, y }
  let motionStartTime = 0;
  let motionDurationMs = 3750; // Dynamically synced to 2 bars at current BPM
  let rafId = null;

  // Trail history for glowing Kaoss canvas
  const trail = [];
  const MAX_TRAIL = 26;

  let canvas = null;
  let ctx2d = null;

  function getCurrentBPM() {
    const bpmEl = document.querySelector('#bpm, #bpm-input, [data-param="bpm"], input[name="bpm"]');
    if (bpmEl && Number(bpmEl.value) > 20) return Number(bpmEl.value);
    if (typeof window.bpm === 'number' && window.bpm > 20) return window.bpm;
    if (window.state && typeof window.state.bpm === 'number' && window.state.bpm > 20) return window.state.bpm;
    return 128;
  }

  function updateTwoBarDuration() {
    const bpm = getCurrentBPM();
    // 2 bars in 4/4 = 8 beats
    motionDurationMs = (60 / bpm) * 8 * 1000;
  }

  // Helper: maps normalized 0..1 value onto any matching range input and dispatches 'input'
  function setControlValue(selectors, normVal) {
    const clamped = Math.max(0, Math.min(1, normVal));
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el && el.tagName === 'INPUT' && el.type === 'range') {
        const min = el.min !== '' ? Number(el.min) : 0;
        const max = el.max !== '' ? Number(el.max) : 100;
        const step = el.step && el.step !== 'any' ? Number(el.step) : 0;
        let nextVal = min + clamped * (max - min);
        if (step > 0) {
          nextVal = Math.round(nextVal / step) * step;
        }
        if (Math.abs(Number(el.value) - nextVal) > 0.0001) {
          el.value = nextVal;
          el.dispatchEvent(new Event('input', { bubbles: true }));
        }
        break;
      }
    }
  }

  function applyXY(nx, ny, recordFrame = true) {
    posX = Math.max(0, Math.min(1, nx));
    posY = Math.max(0, Math.min(1, ny));

    const preset = MACRO_PRESETS[activePresetKey];
    if (preset && typeof preset.apply === 'function') {
      preset.apply(posX, posY);
    }

    trail.push({ x: posX, y: posY, alpha: 1.0 });
    if (trail.length > MAX_TRAIL) trail.shift();

    const readEl = document.getElementById('xy-pad-coords');
    if (readEl) {
      readEl.textContent = `X:${Math.round(posX * 100)}%  Y:${Math.round(posY * 100)}%`;
    }

    if (isRecording && recordFrame) {
      updateTwoBarDuration();
      const elapsed = performance.now() - motionStartTime;
      if (elapsed >= motionDurationMs) {
        // Auto-finish 2-bar capture and enter seamless playback loop
        stopRecordingAndPlay();
      } else {
        motionFrames.push({
          tNorm: elapsed / motionDurationMs,
          x: posX,
          y: posY
        });
      }
    }
  }

  function startRecording() {
    updateTwoBarDuration();
    motionFrames = [{ tNorm: 0, x: posX, y: posY }];
    motionStartTime = performance.now();
    isRecording = true;
    isPlayingMotion = false;
    updateMotionButtons();
  }

  function stopRecordingAndPlay() {
    isRecording = false;
    if (motionFrames.length > 1) {
      isPlayingMotion = true;
      motionStartTime = performance.now();
    } else {
      isPlayingMotion = false;
    }
    updateMotionButtons();
  }

  function clearMotion() {
    isRecording = false;
    isPlayingMotion = false;
    motionFrames = [];
    updateMotionButtons();
  }

  function updateMotionButtons() {
    const recBtn = document.getElementById('xy-rec-btn');
    const playBtn = document.getElementById('xy-play-btn');
    if (recBtn) {
      recBtn.classList.toggle('is-rec', isRecording);
      recBtn.textContent = isRecording ? 'REC 2-BAR...' : 'REC MOTION';
    }
    if (playBtn) {
      playBtn.classList.toggle('is-playing', isPlayingMotion);
      playBtn.textContent = isPlayingMotion ? 'LOOP: ON' : 'LOOP: OFF';
      playBtn.disabled = motionFrames.length < 2;
    }
  }

  function renderLoop() {
    if (isPlayingMotion && !isPointerDown && motionFrames.length > 1) {
      updateTwoBarDuration();
      const elapsed = (performance.now() - motionStartTime) % motionDurationMs;
      const tNorm = elapsed / motionDurationMs;

      // Find nearest recorded frame
      let chosen = motionFrames[0];
      for (let i = 0; i < motionFrames.length; i++) {
        if (motionFrames[i].tNorm <= tNorm) chosen = motionFrames[i];
        else break;
      }
      applyXY(chosen.x, chosen.y, false);
    } else if (isRecording && !isPointerDown) {
      // Keep recording stationary hold until 2 bars complete
      applyXY(posX, posY, true);
    }

    drawPad();
    rafId = requestAnimationFrame(renderLoop);
  }

  function drawPad() {
    if (!canvas || !ctx2d) return;
    const rect = canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    if (w === 0 || h === 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    // Dark synth grid background
    ctx2d.fillStyle = '#070b14';
    ctx2d.fillRect(0, 0, w, h);

    // 4x4 subtle subdivision lines
    ctx2d.strokeStyle = 'rgba(56, 189, 248, 0.12)';
    ctx2d.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const gx = (w / 4) * i;
      const gy = (h / 4) * i;
      ctx2d.beginPath();
      ctx2d.moveTo(gx, 0);
      ctx2d.lineTo(gx, h);
      ctx2d.stroke();

      ctx2d.beginPath();
      ctx2d.moveTo(0, gy);
      ctx2d.lineTo(w, gy);
      ctx2d.stroke();
    }

    // Motion recording progress bar along top edge
    if (isRecording) {
      const pct = Math.min(1, (performance.now() - motionStartTime) / motionDurationMs);
      ctx2d.fillStyle = '#f43f5e';
      ctx2d.fillRect(0, 0, w * pct, 3);
    } else if (isPlayingMotion) {
      const pct = ((performance.now() - motionStartTime) % motionDurationMs) / motionDurationMs;
      ctx2d.fillStyle = '#00f5d4';
      ctx2d.fillRect(0, 0, w * pct, 3);
    }

    // Ribbon trail
    for (let i = 1; i < trail.length; i++) {
      const p0 = trail[i - 1];
      const p1 = trail[i];
      const ratio = i / trail.length;
      ctx2d.strokeStyle = `rgba(0, 245, 212, ${ratio * 0.55})`;
      ctx2d.lineWidth = 2 + ratio * 5;
      ctx2d.lineCap = 'round';
      ctx2d.beginPath();
      ctx2d.moveTo(p0.x * w, (1 - p0.y) * h);
      ctx2d.lineTo(p1.x * w, (1 - p1.y) * h);
      ctx2d.stroke();
    }

    // Crosshair lines at active puck
    const px = posX * w;
    const py = (1 - posY) * h;

    ctx2d.strokeStyle = 'rgba(0, 245, 212, 0.28)';
    ctx2d.lineWidth = 1;
    ctx2d.beginPath();
    ctx2d.moveTo(px, 0);
    ctx2d.lineTo(px, h);
    ctx2d.moveTo(0, py);
    ctx2d.lineTo(w, py);
    ctx2d.stroke();

    // Glowing Kaoss Puck
    const glow = ctx2d.createRadialGradient(px, py, 2, px, py, 26);
    glow.addColorStop(0, 'rgba(0, 245, 212, 0.95)');
    glow.addColorStop(0.45, 'rgba(139, 92, 246, 0.45)');
    glow.addColorStop(1, 'rgba(0, 245, 212, 0)');
    ctx2d.fillStyle = glow;
    ctx2d.beginPath();
    ctx2d.arc(px, py, 26, 0, Math.PI * 2);
    ctx2d.fill();

    ctx2d.fillStyle = '#ffffff';
    ctx2d.beginPath();
    ctx2d.arc(px, py, 5.5, 0, Math.PI * 2);
    ctx2d.fill();
  }

  function injectStyles() {
    if (document.getElementById('xy-kaoss-styles')) return;
    const style = document.createElement('style');
    style.id = 'xy-kaoss-styles';
    style.textContent = `
      .xy-panel {
        background: linear-gradient(145deg, rgba(13, 19, 33, 0.95), rgba(8, 11, 20, 0.98));
        border: 1px solid rgba(0, 245, 212, 0.38);
        border-radius: 10px;
        padding: 12px 14px;
        margin: 10px 0;
        color: #e2e8f0;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        box-shadow: 0 6px 22px rgba(0, 0, 0, 0.35);
      }
      .xy-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 8px;
        gap: 8px;
        flex-wrap: wrap;
      }
      .xy-title {
        font-size: 12px;
        font-weight: 800;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: #00f5d4;
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .xy-coords {
        font-size: 11px;
        color: #94a3b8;
        background: rgba(255, 255, 255, 0.05);
        padding: 2px 8px;
        border-radius: 4px;
      }
      .xy-toolbar {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
      }
      .xy-select {
        background: #0f172a;
        color: #e2e8f0;
        border: 1px solid rgba(0, 245, 212, 0.35);
        border-radius: 6px;
        padding: 4px 8px;
        font-size: 11px;
        font-family: inherit;
        cursor: pointer;
      }
      .xy-btn {
        background: rgba(255, 255, 255, 0.06);
        color: #cbd5e1;
        border: 1px solid rgba(255, 255, 255, 0.14);
        border-radius: 6px;
        padding: 4px 9px;
        font-size: 10px;
        font-weight: 800;
        cursor: pointer;
        transition: all 0.12s ease;
      }
      .xy-btn:hover:not(:disabled) {
        border-color: #00f5d4;
        color: #ffffff;
      }
      .xy-btn:disabled {
        opacity: 0.4;
        cursor: not-allowed;
      }
      .xy-btn.is-active {
        background: rgba(0, 245, 212, 0.2);
        color: #00f5d4;
        border-color: #00f5d4;
      }
      .xy-btn.is-rec {
        background: #f43f5e;
        color: #090a0f;
        border-color: #fda4af;
        box-shadow: 0 0 12px rgba(244, 63, 94, 0.65);
      }
      .xy-btn.is-playing {
        background: #00f5d4;
        color: #061018;
        border-color: #99f6e4;
      }
      .xy-surface-wrap {
        position: relative;
        width: 100%;
        height: 170px;
        border-radius: 8px;
        overflow: hidden;
        border: 1px solid rgba(0, 245, 212, 0.32);
        touch-action: none;
        cursor: crosshair;
      }
      #xy-kaoss-canvas {
        width: 100%;
        height: 100%;
        display: block;
      }
      .xy-axis-labels {
        display: flex;
        justify-content: space-between;
        font-size: 10px;
        color: #64748b;
        margin-top: 5px;
      }
    `;
    document.head.appendChild(style);
  }

  function mountUI() {
    if (document.getElementById('xy-kaoss-panel')) return;

    const panel = document.createElement('div');
    panel.id = 'xy-kaoss-panel';
    panel.className = 'xy-panel';

    const optionsHtml = Object.entries(MACRO_PRESETS)
      .map(([k, v]) => `<option value="${k}">${v.label}</option>`)
      .join('');

    panel.innerHTML = `
      <div class="xy-header">
        <div class="xy-title">
          <span>Macro XY Kaoss Pad</span>
          <span class="xy-coords" id="xy-pad-coords">X:50%  Y:35%</span>
        </div>
        <div class="xy-toolbar">
          <select class="xy-select" id="xy-macro-select" title="Assign X/Y Macro Targets">
            ${optionsHtml}
          </select>
          <button type="button" class="xy-btn is-active" id="xy-hold-btn" title="Hold position on release">HOLD: ON</button>
          <button type="button" class="xy-btn" id="xy-rec-btn" title="Record 2-Bar XY Motion">REC MOTION</button>
          <button type="button" class="xy-btn" id="xy-play-btn" disabled>LOOP: OFF</button>
          <button type="button" class="xy-btn" id="xy-clr-btn">CLR</button>
        </div>
      </div>
      <div class="xy-surface-wrap" id="xy-surface-wrap">
        <canvas id="xy-kaoss-canvas"></canvas>
      </div>
      <div class="xy-axis-labels">
        <span id="xy-xlabel">${MACRO_PRESETS.acid_wash.xLabel}</span>
        <span id="xy-ylabel">${MACRO_PRESETS.acid_wash.yLabel}</span>
      </div>
    `;

    const anchor =
      document.querySelector('#fx-rack, .fx-rack, .mixer-panel, #mixer-panel, .controls-wrap, main') ||
      document.body;
    anchor.appendChild(panel);

    canvas = panel.querySelector('#xy-kaoss-canvas');
    ctx2d = canvas.getContext('2d');
    const wrap = panel.querySelector('#xy-surface-wrap');

    const pointerToNorm = (e) => {
      const rect = wrap.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width;
      const ny = 1 - (e.clientY - rect.top) / rect.height;
      return { nx, ny };
    };

    wrap.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      wrap.setPointerCapture(e.pointerId);
      isPointerDown = true;
      const { nx, ny } = pointerToNorm(e);
      applyXY(nx, ny, true);
    });

    wrap.addEventListener('pointermove', (e) => {
      if (!isPointerDown) return;
      const { nx, ny } = pointerToNorm(e);
      applyXY(nx, ny, true);
    });

    const endPointer = () => {
      if (!isPointerDown) return;
      isPointerDown = false;
      if (!holdLatch && !isPlayingMotion) {
        // Spring back to neutral home position when Hold is off
        applyXY(0.5, 0.25, true);
      }
    };

    wrap.addEventListener('pointerup', endPointer);
    wrap.addEventListener('pointercancel', endPointer);

    // Preset selector
    const selectEl = panel.querySelector('#xy-macro-select');
    selectEl.addEventListener('change', () => {
      activePresetKey = selectEl.value;
      const preset = MACRO_PRESETS[activePresetKey];
      if (preset) {
        panel.querySelector('#xy-xlabel').textContent = preset.xLabel;
        panel.querySelector('#xy-ylabel').textContent = preset.yLabel;
      }
      applyXY(posX, posY, false);
    });

    // Hold / Latch toggle
    const holdBtn = panel.querySelector('#xy-hold-btn');
    holdBtn.addEventListener('click', () => {
      holdLatch = !holdLatch;
      holdBtn.classList.toggle('is-active', holdLatch);
      holdBtn.textContent = holdLatch ? 'HOLD: ON' : 'HOLD: OFF';
    });

    // Motion Recorder buttons
    panel.querySelector('#xy-rec-btn').addEventListener('click', () => {
      if (isRecording) stopRecordingAndPlay();
      else startRecording();
    });

    panel.querySelector('#xy-play-btn').addEventListener('click', () => {
      if (motionFrames.length < 2) return;
      isPlayingMotion = !isPlayingMotion;
      if (isPlayingMotion) motionStartTime = performance.now();
      updateMotionButtons();
    });

    panel.querySelector('#xy-clr-btn').addEventListener('click', clearMotion);

    if (!rafId) renderLoop();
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

  window.XYKaossPad = {
    setXY: (x, y) => applyXY(x, y, false),
    setPreset: (key) => {
      if (MACRO_PRESETS[key]) {
        activePresetKey = key;
        const sel = document.getElementById('xy-macro-select');
        if (sel) sel.value = key;
      }
    }
  };
})();
