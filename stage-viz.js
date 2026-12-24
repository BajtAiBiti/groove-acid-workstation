// stage-viz.js — Full-screen Beat-Reactive AV Stage Visualizer
// Drop into Netlify folder and include <script src="stage-viz.js"></script> at the bottom of index.html

(function () {
  if (window.__stageVizLoaded) return;
  window.__stageVizLoaded = true;

  const MODES = [
    { id: 'tunnel', label: '1. Acid Tunnel' },
    { id: 'radial', label: '2. Radial 303 Scope' },
    { id: 'matrix', label: '3. 16-Step Matrix' }
  ];

  let active = false;
  let modeIdx = 0;
  let rafId = null;
  let canvas = null;
  let ctx2d = null;
  let overlay = null;
  let hudEl = null;
  let modeBtns = [];
  let freqData = null;
  let timeData = null;

  // Tunnel & beat state
  let tunnelZ = 0;
  let beatPulse = 0;
  let lastEnergy = 0;
  let rotation = 0;
  const particles = Array.from({ length: 72 }, (_, i) => ({
    angle: (i / 72) * Math.PI * 2,
    dist: Math.random(),
    speed: 0.004 + Math.random() * 0.01,
    size: 1.5 + Math.random() * 2.5
  }));

  // Safe discovery of global Web Audio AnalyserNode & state from core modules
  function getAudioAnalyser() {
    if (window.analyser && typeof window.analyser.getByteFrequencyData === 'function') return window.analyser;
    if (window.audioEngine && window.audioEngine.analyser) return window.audioEngine.analyser;
    if (window.Audio && window.Audio.analyser) return window.Audio.analyser;
    return null;
  }

  function resumeAudioSafe() {
    try {
      const ac = window.ctx || window.audioCtx || (window.audioEngine && window.audioEngine.ctx);
      if (ac && ac.state === 'suspended') ac.resume();
    } catch (_) {}
  }

  function readLiveTelemetry() {
    // BPM lookup across common DOM inputs or globals
    let bpm = '--';
    const bpmEl = document.querySelector('#bpm, #bpm-input, [data-param="bpm"], input[name="bpm"]');
    if (bpmEl && bpmEl.value) bpm = Math.round(Number(bpmEl.value));
    else if (typeof window.bpm === 'number') bpm = Math.round(window.bpm);
    else if (window.state && typeof window.state.bpm === 'number') bpm = Math.round(window.state.bpm);

    // Current step & bar lookup (supports up to 128 steps / 8 bars)
    let step = 0;
    if (typeof window.currentStep === 'number') step = window.currentStep;
    else if (window.state && typeof window.state.step === 'number') step = window.state.step;
    else {
      const activeCell = document.querySelector('.step.active, .step.playing, .seq-step.current, [data-step].playing');
      if (activeCell && activeCell.dataset && activeCell.dataset.step != null) {
        step = parseInt(activeCell.dataset.step, 10) || 0;
      }
    }
    const bar = Math.floor(step / 16) + 1;
    const stepInBar = (step % 16) + 1;

    // 303 Cutoff lookup
    let cutoff = '--';
    const cutoffEl = document.querySelector('#cutoff, #bass-cutoff, [data-param="cutoff"], input[id*="cutoff" i]');
    if (cutoffEl && cutoffEl.value !== '') {
      const val = Number(cutoffEl.value);
      cutoff = val > 20 ? `${Math.round(val)} Hz` : `${Math.round(val * 100)}%`;
    } else if (window.state && typeof window.state.cutoff === 'number') {
      cutoff = `${Math.round(window.state.cutoff)} Hz`;
    }

    return { bpm, bar, stepInBar, step, cutoff };
  }

  function injectStyles() {
    if (document.getElementById('stage-viz-styles')) return;
    const style = document.createElement('style');
    style.id = 'stage-viz-styles';
    style.textContent = `
      .stage-viz-trigger {
        background: linear-gradient(135deg, #00f5d4 0%, #7b2cbf 100%);
        color: #090a0f;
        border: none;
        border-radius: 6px;
        padding: 6px 12px;
        font-weight: 800;
        font-size: 12px;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        cursor: pointer;
        box-shadow: 0 0 12px rgba(0, 245, 212, 0.35);
        transition: transform 0.12s ease, box-shadow 0.12s ease;
        margin-left: 6px;
      }
      .stage-viz-trigger:hover {
        transform: translateY(-1px);
        box-shadow: 0 0 18px rgba(0, 245, 212, 0.65);
      }
      #stage-viz-overlay {
        position: fixed;
        inset: 0;
        z-index: 99999;
        background: #05060a;
        display: none;
        flex-direction: column;
        user-select: none;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      }
      #stage-viz-overlay.is-open {
        display: flex;
      }
      #stage-viz-canvas {
        width: 100%;
        height: 100%;
        display: block;
      }
      .stage-viz-hud-top {
        position: absolute;
        top: 18px;
        left: 22px;
        right: 22px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        pointer-events: none;
        gap: 12px;
        flex-wrap: wrap;
      }
      .stage-viz-readouts {
        display: flex;
        gap: 14px;
        background: rgba(10, 12, 20, 0.72);
        border: 1px solid rgba(0, 245, 212, 0.3);
        backdrop-filter: blur(8px);
        padding: 10px 16px;
        border-radius: 10px;
        box-shadow: 0 8px 28px rgba(0, 0, 0, 0.55);
      }
      .stage-viz-stat {
        display: flex;
        flex-direction: column;
        min-width: 74px;
      }
      .stage-viz-stat-label {
        font-size: 10px;
        color: #7f8ea3;
        text-transform: uppercase;
        letter-spacing: 0.12em;
      }
      .stage-viz-stat-val {
        font-size: 18px;
        font-weight: 800;
        color: #00f5d4;
        text-shadow: 0 0 10px rgba(0, 245, 212, 0.45);
      }
      .stage-viz-controls {
        display: flex;
        align-items: center;
        gap: 8px;
        pointer-events: auto;
        background: rgba(10, 12, 20, 0.78);
        border: 1px solid rgba(255, 255, 255, 0.14);
        backdrop-filter: blur(8px);
        padding: 6px;
        border-radius: 10px;
      }
      .stage-viz-mode-btn {
        background: transparent;
        color: #b8c4d4;
        border: 1px solid transparent;
        border-radius: 7px;
        padding: 7px 12px;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      .stage-viz-mode-btn:hover {
        color: #ffffff;
        background: rgba(255, 255, 255, 0.08);
      }
      .stage-viz-mode-btn.is-active {
        background: rgba(0, 245, 212, 0.18);
        color: #00f5d4;
        border-color: rgba(0, 245, 212, 0.55);
      }
      .stage-viz-exit-btn {
        background: rgba(255, 59, 92, 0.18);
        color: #ff6b86;
        border: 1px solid rgba(255, 59, 92, 0.45);
        border-radius: 7px;
        padding: 7px 12px;
        font-size: 12px;
        font-weight: 800;
        cursor: pointer;
        margin-left: 6px;
      }
      .stage-viz-exit-btn:hover {
        background: rgba(255, 59, 92, 0.35);
        color: #ffffff;
      }
      .stage-viz-hint {
        position: absolute;
        bottom: 16px;
        right: 22px;
        font-size: 11px;
        color: rgba(184, 196, 212, 0.55);
        pointer-events: none;
        letter-spacing: 0.06em;
      }
    `;
    document.head.appendChild(style);
  }

  function buildOverlay() {
    if (overlay) return;
    overlay = document.createElement('div');
    overlay.id = 'stage-viz-overlay';

    canvas = document.createElement('canvas');
    canvas.id = 'stage-viz-canvas';
    ctx2d = canvas.getContext('2d');
    overlay.appendChild(canvas);

    const hudTop = document.createElement('div');
    hudTop.className = 'stage-viz-hud-top';

    hudEl = document.createElement('div');
    hudEl.className = 'stage-viz-readouts';
    hudEl.innerHTML = `
      <div class="stage-viz-stat">
        <span class="stage-viz-stat-label">BPM</span>
        <span class="stage-viz-stat-val" data-hud="bpm">--</span>
      </div>
      <div class="stage-viz-stat">
        <span class="stage-viz-stat-label">Bar / Step</span>
        <span class="stage-viz-stat-val" data-hud="bar">1 : 01</span>
      </div>
      <div class="stage-viz-stat">
        <span class="stage-viz-stat-label">303 Cutoff</span>
        <span class="stage-viz-stat-val" data-hud="cutoff">--</span>
      </div>
    `;
    hudTop.appendChild(hudEl);

    const controls = document.createElement('div');
    controls.className = 'stage-viz-controls';

    modeBtns = MODES.map((m, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'stage-viz-mode-btn' + (idx === modeIdx ? ' is-active' : '');
      btn.textContent = m.label;
      btn.addEventListener('click', () => setMode(idx));
      controls.appendChild(btn);
      return btn;
    });

    const exitBtn = document.createElement('button');
    exitBtn.type = 'button';
    exitBtn.className = 'stage-viz-exit-btn';
    exitBtn.textContent = 'ESC / Exit';
    exitBtn.addEventListener('click', closeStage);
    controls.appendChild(exitBtn);

    hudTop.appendChild(controls);
    overlay.appendChild(hudTop);

    const hint = document.createElement('div');
    hint.className = 'stage-viz-hint';
    hint.textContent = 'KEYS: [1-3] Switch Mode  •  [SPACE] Play/Stop  •  [ESC] Exit Stage AV';
    overlay.appendChild(hint);

    document.body.appendChild(overlay);
  }

  function setMode(idx) {
    modeIdx = (idx + MODES.length) % MODES.length;
    modeBtns.forEach((btn, i) => btn.classList.toggle('is-active', i === modeIdx));
  }

  function resizeCanvas() {
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function openStage() {
    resumeAudioSafe();
    buildOverlay();
    active = true;
    overlay.classList.add('is-open');
    resizeCanvas();
    if (!rafId) renderLoop();
  }

  function closeStage() {
    active = false;
    if (overlay) overlay.classList.remove('is-open');
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function getAudioMetrics() {
    const an = getAudioAnalyser();
    if (!an) {
      // Subtle idle fallback animation if audio graph isn't started yet
      const t = performance.now() * 0.002;
      return {
        bass: 0.18 + Math.sin(t) * 0.06,
        mid: 0.14 + Math.cos(t * 1.3) * 0.05,
        high: 0.1 + Math.sin(t * 2.1) * 0.04,
        freq: null,
        time: null
      };
    }

    const binCount = an.frequencyBinCount;
    if (!freqData || freqData.length !== binCount) {
      freqData = new Uint8Array(binCount);
      timeData = new Uint8Array(binCount);
    }
    an.getByteFrequencyData(freqData);
    an.getByteTimeDomainData(timeData);

    let bassSum = 0, midSum = 0, highSum = 0;
    const bassEnd = Math.max(1, Math.floor(binCount * 0.14));
    const midEnd = Math.max(bassEnd + 1, Math.floor(binCount * 0.5));

    for (let i = 0; i < binCount; i++) {
      const v = freqData[i] / 255;
      if (i < bassEnd) bassSum += v;
      else if (i < midEnd) midSum += v;
      else highSum += v;
    }

    const bass = bassSum / bassEnd;
    const mid = midSum / (midEnd - bassEnd);
    const high = highSum / Math.max(1, binCount - midEnd);

    return { bass, mid, high, freq: freqData, time: timeData };
  }

  function renderTunnel(w, h, audio, tele) {
    const cx = w * 0.5;
    const cy = h * 0.5;
    const maxR = Math.hypot(cx, cy);

    // Motion trail fade
    ctx2d.fillStyle = `rgba(5, 6, 12, ${0.24 - beatPulse * 0.08})`;
    ctx2d.fillRect(0, 0, w, h);

    tunnelZ = (tunnelZ + 0.012 + audio.bass * 0.045) % 1;
    rotation += 0.004 + audio.mid * 0.025;

    const rings = 18;
    const sides = 6; // Acid hexagon geometry
    const hueBase = (tele.step * 14 + performance.now() * 0.03) % 360;

    for (let r = 0; r < rings; r++) {
      const norm = ((r + tunnelZ) / rings);
      const scale = Math.pow(norm, 2.15);
      const radius = scale * maxR * (1 + beatPulse * 0.12);
      const alpha = Math.min(1, norm * 1.25) * (0.35 + audio.bass * 0.65);
      const hue = (hueBase + r * 16) % 360;

      ctx2d.save();
      ctx2d.translate(cx, cy);
      ctx2d.rotate(rotation + norm * 1.35 * (r % 2 === 0 ? 1 : -0.6));

      ctx2d.beginPath();
      for (let s = 0; s <= sides; s++) {
        const a = (s / sides) * Math.PI * 2;
        const wobble = 1 + Math.sin(a * 3 + norm * 8) * audio.mid * 0.18;
        const px = Math.cos(a) * radius * wobble;
        const py = Math.sin(a) * radius * wobble;
        if (s === 0) ctx2d.moveTo(px, py);
        else ctx2d.lineTo(px, py);
      }
      ctx2d.strokeStyle = `hsla(${hue}, 95%, 58%, ${alpha.toFixed(3)})`;
      ctx2d.lineWidth = 1.5 + norm * (3.5 + beatPulse * 5);
      ctx2d.stroke();
      ctx2d.restore();
    }

    // Center reactive acid core
    const coreR = 26 + audio.bass * 95 + beatPulse * 30;
    const grad = ctx2d.createRadialGradient(cx, cy, 4, cx, cy, coreR);
    grad.addColorStop(0, `hsla(${hueBase}, 100%, 75%, 0.9)`);
    grad.addColorStop(0.5, `hsla(${(hueBase + 60) % 360}, 95%, 50%, 0.35)`);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx2d.fillStyle = grad;
    ctx2d.beginPath();
    ctx2d.arc(cx, cy, coreR, 0, Math.PI * 2);
    ctx2d.fill();

    // High-hat / transient star particles
    particles.forEach((p) => {
      p.dist += p.speed * (1 + audio.high * 6);
      if (p.dist > 1) p.dist -= 1;
      const d = Math.pow(p.dist, 1.8) * maxR;
      const x = cx + Math.cos(p.angle + rotation * 0.5) * d;
      const y = cy + Math.sin(p.angle + rotation * 0.5) * d;
      ctx2d.fillStyle = `hsla(${(hueBase + 140) % 360}, 100%, 72%, ${p.dist * (0.4 + audio.high * 0.6)})`;
      ctx2d.beginPath();
      ctx2d.arc(x, y, p.size * (0.6 + p.dist + audio.high), 0, Math.PI * 2);
      ctx2d.fill();
    });
  }

  function renderRadialScope(w, h, audio, tele) {
    const cx = w * 0.5;
    const cy = h * 0.5;
    const baseR = Math.min(w, h) * 0.24;

    ctx2d.fillStyle = 'rgba(5, 7, 13, 0.28)';
    ctx2d.fillRect(0, 0, w, h);

    const hue = (155 + audio.mid * 160 + tele.step * 6) % 360;

    // Outer frequency halo bars
    const bars = 64;
    for (let i = 0; i < bars; i++) {
      const angle = (i / bars) * Math.PI * 2 - Math.PI / 2;
      const binVal = audio.freq ? audio.freq[i % audio.freq.length] / 255 : (0.2 + 0.15 * Math.sin(i * 0.4 + performance.now() * 0.005));
      const barLen = 14 + binVal * Math.min(w, h) * 0.24;

      const x1 = cx + Math.cos(angle) * (baseR + 10);
      const y1 = cy + Math.sin(angle) * (baseR + 10);
      const x2 = cx + Math.cos(angle) * (baseR + 10 + barLen);
      const y2 = cy + Math.sin(angle) * (baseR + 10 + barLen);

      ctx2d.strokeStyle = `hsla(${(hue + i * 2.2) % 360}, 95%, 58%, ${0.45 + binVal * 0.55})`;
      ctx2d.lineWidth = 4;
      ctx2d.lineCap = 'round';
      ctx2d.beginPath();
      ctx2d.moveTo(x1, y1);
      ctx2d.lineTo(x2, y2);
      ctx2d.stroke();
    }

    // Inner circular 303 oscilloscope waveform
    ctx2d.beginPath();
    const samples = audio.time ? audio.time.length : 128;
    for (let i = 0; i <= samples; i++) {
      const idx = i % samples;
      const angle = (i / samples) * Math.PI * 2;
      const wave = audio.time
        ? (audio.time[idx] - 128) / 128
        : Math.sin(angle * 6 + performance.now() * 0.008) * 0.15;
      const r = baseR * (0.85 + beatPulse * 0.14) + wave * (baseR * 0.48);
      const x = cx + Math.cos(angle) * r;
      const y = cy + Math.sin(angle) * r;
      if (i === 0) ctx2d.moveTo(x, y);
      else ctx2d.lineTo(x, y);
    }
    ctx2d.closePath();
    ctx2d.strokeStyle = '#00f5d4';
    ctx2d.lineWidth = 3 + beatPulse * 2.5;
    ctx2d.shadowColor = '#00f5d4';
    ctx2d.shadowBlur = 18;
    ctx2d.stroke();
    ctx2d.shadowBlur = 0;
  }

  function renderMatrix(w, h, audio, tele) {
    ctx2d.fillStyle = 'rgba(6, 8, 14, 0.35)';
    ctx2d.fillRect(0, 0, w, h);

    const cols = 16;
    const rows = 8; // 8 lanes x 16 steps = 128-step visual grid
    const padX = Math.max(28, w * 0.07);
    const padTop = 105;
    const padBottom = 56;
    const gridW = w - padX * 2;
    const gridH = h - padTop - padBottom;
    const cellW = gridW / cols;
    const cellH = gridH / rows;
    const gap = Math.min(8, cellW * 0.14);

    const activeCol = tele.step % 16;
    const activeBarRow = Math.floor((tele.step % 128) / 16);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = padX + c * cellW + gap * 0.5;
        const y = padTop + r * cellH + gap * 0.5;
        const cw = cellW - gap;
        const ch = cellH - gap;

        const binIdx = (r * cols + c) % (audio.freq ? audio.freq.length : 128);
        const energy = audio.freq
          ? audio.freq[binIdx] / 255
          : 0.15 + 0.1 * Math.sin(c * 0.5 + r + performance.now() * 0.004);

        const isPlayheadCol = c === activeCol;
        const isCurrentBar = r === activeBarRow;

        let hue = 185 + r * 18;
        let light = 16 + energy * 42;
        let alpha = 0.45 + energy * 0.55;

        if (isPlayheadCol) {
          hue = 164;
          light = 54 + beatPulse * 18;
          alpha = 0.95;
        } else if (isCurrentBar) {
          light += 8;
        }

        ctx2d.fillStyle = `hsla(${hue}, 92%, ${light}%, ${alpha})`;
        ctx2d.beginPath();
        ctx2d.roundRect(x, y, Math.max(4, cw), Math.max(4, ch), 6);
        ctx2d.fill();

        if (isPlayheadCol && isCurrentBar) {
          ctx2d.strokeStyle = '#ffffff';
          ctx2d.lineWidth = 2.5;
          ctx2d.stroke();
        }
      }
    }
  }

  function updateHud(tele) {
    if (!hudEl) return;
    const bpmNode = hudEl.querySelector('[data-hud="bpm"]');
    const barNode = hudEl.querySelector('[data-hud="bar"]');
    const cutNode = hudEl.querySelector('[data-hud="cutoff"]');
    if (bpmNode) bpmNode.textContent = tele.bpm;
    if (barNode) barNode.textContent = `${tele.bar} : ${String(tele.stepInBar).padStart(2, '0')}`;
    if (cutNode) cutNode.textContent = tele.cutoff;
  }

  function renderLoop() {
    if (!active) return;

    const w = window.innerWidth;
    const h = window.innerHeight;
    const audio = getAudioMetrics();
    const tele = readLiveTelemetry();

    // Transient kick/beat detector
    const delta = audio.bass - lastEnergy;
    if (delta > 0.075 && audio.bass > 0.35) {
      beatPulse = Math.min(1, beatPulse + delta * 3.2);
    } else {
      beatPulse *= 0.88;
    }
    lastEnergy = audio.bass;

    if (modeIdx === 0) renderTunnel(w, h, audio, tele);
    else if (modeIdx === 1) renderRadialScope(w, h, audio, tele);
    else renderMatrix(w, h, audio, tele);

    updateHud(tele);
    rafId = requestAnimationFrame(renderLoop);
  }

  function mountTriggerButton() {
    const container =
      document.querySelector('.topbar .transport') ||
      document.querySelector('.topbar') ||
      document.querySelector('header');

    if (!container || container.querySelector('.stage-viz-trigger')) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'stage-viz-trigger';
    btn.title = 'Launch Full-Screen Beat-Reactive Stage Visualizer';
    btn.textContent = 'Stage AV';
    btn.addEventListener('click', openStage);
    container.appendChild(btn);
  }

  // Keyboard bindings while Stage AV is open
  window.addEventListener('keydown', (e) => {
    if (!active) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeStage();
    } else if (e.key === '1') {
      setMode(0);
    } else if (e.key === '2') {
      setMode(1);
    } else if (e.key === '3') {
      setMode(2);
    }
  }, true);

  window.addEventListener('resize', () => {
    if (active) resizeCanvas();
  });

  function init() {
    injectStyles();
    mountTriggerButton();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  // Public hook if other modules want to toggle or switch modes
  window.StageViz = { open: openStage, close: closeStage, setMode };
})();
