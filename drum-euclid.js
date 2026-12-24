// drum-euclid.js — Per-Lane Euclidean Rhythm & Fill Density Generator for Tab 1 (Drum Grooves)
// Drop into Netlify folder and include <script src="drum-euclid.js"></script> at the bottom of index.html

(function () {
  if (window.__drumEuclidLoaded) return;
  window.__drumEuclidLoaded = true;

  // Classic Bjorklund Euclidean rhythm algorithm: distributes `pulses` evenly across `steps`
  function generateEuclidean(steps, pulses, rotation = 0) {
    steps = Math.max(1, Math.min(128, Math.floor(steps)));
    pulses = Math.max(0, Math.min(steps, Math.floor(pulses)));
    if (pulses === 0) return new Array(steps).fill(0);
    if (pulses === steps) return new Array(steps).fill(1);

    let pattern = [];
    let counts = [];
    let remainders = [];
    let divisor = steps - pulses;
    remainders.push(pulses);
    let level = 0;

    while (true) {
      counts.push(Math.floor(divisor / remainders[level]));
      remainders.push(divisor % remainders[level]);
      divisor = remainders[level];
      level += 1;
      if (remainders[level] <= 1) break;
    }
    counts.push(divisor);

    function build(lvl) {
      if (lvl === -1) {
        pattern.push(0);
      } else if (lvl === -2) {
        pattern.push(1);
      } else {
        for (let i = 0; i < counts[lvl]; i++) build(lvl - 1);
        if (remainders[lvl] !== 0) build(lvl - 2);
      }
    }

    build(level);
    // Rotate so first hit lands on step 0, then apply user offset
    const firstOne = pattern.indexOf(1);
    if (firstOne > 0) {
      pattern = pattern.slice(firstOne).concat(pattern.slice(0, firstOne));
    }
    const rot = ((rotation % steps) + steps) % steps;
    if (rot > 0) {
      pattern = pattern.slice(steps - rot).concat(pattern.slice(0, steps - rot));
    }
    return pattern;
  }

  // Genre syncopation presets (pulses, rotation, fillDensity %)
  const GROOVE_PRESETS = {
    afrobeat: {
      label: 'Afrobeat 3-2',
      lanes: {
        kick: { pulses: 4, rot: 0, fill: 10 },
        snare: { pulses: 3, rot: 2, fill: 15 },
        ch: { pulses: 11, rot: 1, fill: 25 },
        oh: { pulses: 3, rot: 2, fill: 10 },
        perc: { pulses: 7, rot: 3, fill: 30 }
      }
    },
    ukg: {
      label: 'UK Garage 2-Step',
      lanes: {
        kick: { pulses: 3, rot: 0, fill: 15 },
        snare: { pulses: 2, rot: 4, fill: 20 },
        ch: { pulses: 10, rot: 2, fill: 30 },
        oh: { pulses: 4, rot: 2, fill: 15 },
        perc: { pulses: 5, rot: 3, fill: 35 }
      }
    },
    idm: {
      label: 'IDM Glitch Polyrhythm',
      lanes: {
        kick: { pulses: 5, rot: 1, fill: 35 },
        snare: { pulses: 4, rot: 3, fill: 40 },
        ch: { pulses: 13, rot: 2, fill: 55 },
        oh: { pulses: 5, rot: 5, fill: 30 },
        perc: { pulses: 9, rot: 4, fill: 50 }
      }
    },
    dubtechno: {
      label: 'Dub Techno Shuffle',
      lanes: {
        kick: { pulses: 4, rot: 0, fill: 5 },
        snare: { pulses: 2, rot: 4, fill: 10 },
        ch: { pulses: 12, rot: 1, fill: 20 },
        oh: { pulses: 4, rot: 2, fill: 10 },
        perc: { pulses: 5, rot: 6, fill: 25 }
      }
    }
  };

  // Discover drum lane DOM rows or global pattern arrays safely
  function discoverDrumLanes() {
    const lanes = [];

    // Strategy 1: Look for DOM rows inside Tab 1 / Drum Grid
    const tab1 =
      document.querySelector('#tab-1, #tab-drums, [data-tab="drums"], [data-tab="1"], .drum-section, #drum-grid') ||
      document;

    const rowCandidates = tab1.querySelectorAll(
      '.drum-row, .seq-row, .track-row, [data-lane], [data-instrument], [data-track]'
    );

    rowCandidates.forEach((row, idx) => {
      const steps = row.querySelectorAll('.step, .seq-step, [data-step], button.cell, td.step');
      if (steps.length >= 8) {
        const labelEl = row.querySelector('.lane-name, .track-name, .row-label, label, span, strong');
        const rawName =
          row.getAttribute('data-lane') ||
          row.getAttribute('data-instrument') ||
          (labelEl ? labelEl.textContent.trim() : `Lane ${idx + 1}`);
        lanes.push({
          index: idx,
          name: rawName.slice(0, 14) || `Lane ${idx + 1}`,
          rowEl: row,
          stepEls: Array.from(steps)
        });
      }
    });

    if (lanes.length > 0) return lanes;

    // Strategy 2: Fallback to standard 6-lane drum workstation layout if DOM uses custom canvas/data structure
    const defaultNames = ['Kick', 'Snare / Clap', 'Closed Hat', 'Open Hat', 'Rim / Perc', 'Tom / FX'];
    return defaultNames.map((name, index) => ({
      index,
      name,
      rowEl: null,
      stepEls: []
    }));
  }

  function classifyLaneKey(name, index) {
    const n = name.toLowerCase();
    if (n.includes('kick') || n.includes('bd') || index === 0) return 'kick';
    if (n.includes('snare') || n.includes('sd') || n.includes('clap') || index === 1) return 'snare';
    if (n.includes('closed') || n.includes('ch') || n.includes('hat') || index === 2) return 'ch';
    if (n.includes('open') || n.includes('oh') || index === 3) return 'oh';
    return 'perc';
  }

  // Write generated binary pattern into workstation state & DOM
  function applyPatternToLane(lane, pulses, rotation, fillDensityPct) {
    const totalSteps = lane.stepEls.length > 0 ? lane.stepEls.length : getSequencerLength();
    const basePattern = generateEuclidean(totalSteps, pulses, rotation);

    // Apply Fill Density: probabilistically adds off-beat ghost hits and end-of-bar fills
    const finalPattern = basePattern.map((bit, stepIdx) => {
      if (bit === 1) return 1;
      if (fillDensityPct <= 0) return 0;

      const isEndOfBar = (stepIdx % 16) >= 12;
      const prob = (fillDensityPct / 100) * (isEndOfBar ? 0.55 : 0.22);
      return Math.random() < prob ? 1 : 0;
    });

    // 1. Update global state arrays if exposed by app.js / drums.js
    const stateArrays = [
      window.drumPattern,
      window.drumGrid,
      window.state && window.state.drums,
      window.patterns && window.patterns[window.currentPattern || 0] && window.patterns[window.currentPattern || 0].drums
    ].filter(Boolean);

    stateArrays.forEach((arr) => {
      if (Array.isArray(arr) && Array.isArray(arr[lane.index])) {
        for (let i = 0; i < arr[lane.index].length; i++) {
          arr[lane.index][i] = finalPattern[i % finalPattern.length];
        }
      }
    });

    // 2. Sync DOM step cells cleanly
    if (lane.stepEls.length > 0) {
      lane.stepEls.forEach((el, idx) => {
        const wantOn = finalPattern[idx % finalPattern.length] === 1;
        const isOn =
          el.classList.contains('active') ||
          el.classList.contains('on') ||
          el.classList.contains('selected') ||
          el.getAttribute('aria-pressed') === 'true' ||
          (el.dataset && (el.dataset.active === '1' || el.dataset.on === 'true'));

        if (wantOn !== isOn) {
          el.click();
        }
      });
    }

    // Trigger global UI refresh hook if available
    if (typeof window.renderDrums === 'function') window.renderDrums();
    else if (typeof window.updateGrid === 'function') window.updateGrid();

    return finalPattern;
  }

  function getSequencerLength() {
    if (typeof window.numSteps === 'number') return window.numSteps;
    if (window.state && typeof window.state.steps === 'number') return window.state.steps;
    return 16;
  }

  function injectStyles() {
    if (document.getElementById('drum-euclid-styles')) return;
    const style = document.createElement('style');
    style.id = 'drum-euclid-styles';
    style.textContent = `
      .deuclid-panel {
        background: linear-gradient(145deg, rgba(14, 24, 22, 0.95), rgba(9, 14, 18, 0.97));
        border: 1px solid rgba(16, 185, 129, 0.42);
        border-radius: 10px;
        padding: 12px 14px;
        margin: 10px 0;
        color: #ecfdf5;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        box-shadow: 0 6px 22px rgba(0, 0, 0, 0.35);
      }
      .deuclid-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 10px;
        gap: 8px;
        flex-wrap: wrap;
      }
      .deuclid-title {
        font-size: 12px;
        font-weight: 800;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: #6ee7b7;
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .deuclid-presets {
        display: flex;
        gap: 5px;
        flex-wrap: wrap;
      }
      .deuclid-preset-btn {
        background: rgba(16, 185, 129, 0.14);
        color: #a7f3d0;
        border: 1px solid rgba(52, 211, 153, 0.38);
        border-radius: 6px;
        padding: 4px 9px;
        font-size: 10px;
        font-weight: 700;
        cursor: pointer;
        transition: all 0.12s ease;
      }
      .deuclid-preset-btn:hover {
        background: rgba(16, 185, 129, 0.3);
        color: #ffffff;
      }
      .deuclid-rows {
        display: flex;
        flex-direction: column;
        gap: 7px;
      }
      .deuclid-row {
        display: grid;
        grid-template-columns: 110px 1fr 1fr 1fr auto;
        align-items: center;
        gap: 10px;
        background: rgba(255, 255, 255, 0.03);
        border: 1px solid rgba(255, 255, 255, 0.06);
        padding: 6px 10px;
        border-radius: 7px;
      }
      @media (max-width: 720px) {
        .deuclid-row {
          grid-template-columns: 1fr 1fr;
        }
      }
      .deuclid-lane-name {
        font-size: 11px;
        font-weight: 800;
        color: #d1fae5;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .deuclid-param {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .deuclid-param-top {
        display: flex;
        justify-content: space-between;
        font-size: 10px;
        color: #94a3b8;
      }
      .deuclid-param-val {
        color: #34d399;
        font-weight: 700;
      }
      .deuclid-slider {
        width: 100%;
        accent-color: #10b981;
        cursor: pointer;
      }
      .deuclid-gen-btn {
        background: linear-gradient(135deg, #10b981, #059669);
        color: #04130e;
        border: none;
        border-radius: 6px;
        padding: 6px 11px;
        font-size: 11px;
        font-weight: 800;
        cursor: pointer;
        white-space: nowrap;
      }
      .deuclid-gen-btn:hover {
        filter: brightness(1.12);
      }
    `;
    document.head.appendChild(style);
  }

  function mountUI() {
    if (document.getElementById('drum-euclid-panel')) return;

    const lanes = discoverDrumLanes();
    const panel = document.createElement('div');
    panel.id = 'drum-euclid-panel';
    panel.className = 'deuclid-panel';

    const presetButtonsHtml = Object.entries(GROOVE_PRESETS)
      .map(([key, p]) => `<button type="button" class="deuclid-preset-btn" data-groove="${key}">${p.label}</button>`)
      .join('');

    const rowsHtml = lanes
      .map((lane) => {
        const key = classifyLaneKey(lane.name, lane.index);
        const defPulses = key === 'kick' ? 4 : key === 'snare' ? 2 : key === 'ch' ? 9 : key === 'oh' ? 3 : 5;
        const defRot = key === 'snare' ? 4 : key === 'oh' ? 2 : 0;
        const defFill = key === 'ch' || key === 'perc' ? 20 : 0;

        return `
          <div class="deuclid-row" data-lane-idx="${lane.index}">
            <div class="deuclid-lane-name" title="${lane.name}">${lane.name}</div>
            <div class="deuclid-param">
              <div class="deuclid-param-top">
                <span>Pulses</span>
                <span class="deuclid-param-val" data-val="pulses">${defPulses}</span>
              </div>
              <input type="range" class="deuclid-slider" data-ctrl="pulses" min="0" max="16" value="${defPulses}">
            </div>
            <div class="deuclid-param">
              <div class="deuclid-param-top">
                <span>Rotate</span>
                <span class="deuclid-param-val" data-val="rot">${defRot}</span>
              </div>
              <input type="range" class="deuclid-slider" data-ctrl="rot" min="0" max="15" value="${defRot}">
            </div>
            <div class="deuclid-param">
              <div class="deuclid-param-top">
                <span>Fill Density</span>
                <span class="deuclid-param-val" data-val="fill">${defFill}%</span>
              </div>
              <input type="range" class="deuclid-slider" data-ctrl="fill" min="0" max="100" value="${defFill}">
            </div>
            <button type="button" class="deuclid-gen-btn" data-action="apply-lane">Euclid</button>
          </div>
        `;
      })
      .join('');

    panel.innerHTML = `
      <div class="deuclid-header">
        <div class="deuclid-title">
          <span>Euclidean Drum & Fill Generator</span>
        </div>
        <div class="deuclid-presets">
          ${presetButtonsHtml}
          <button type="button" class="deuclid-preset-btn" data-action="apply-all" style="border-color:#34d399;color:#ecfdf5;">Apply All Lanes</button>
        </div>
      </div>
      <div class="deuclid-rows">
        ${rowsHtml}
      </div>
    `;

    // Mount directly inside Tab 1 (Drum Grooves) if present, otherwise fallback to main container
    const tab1Container =
      document.querySelector('#tab-1, #tab-drums, [data-tab-content="1"], [data-tab="drums"], .drum-panel, #drum-section') ||
      document.querySelector('main, .container, body');
    tab1Container.appendChild(panel);

    // Wire per-lane sliders & instant live updates
    panel.querySelectorAll('.deuclid-row').forEach((rowEl) => {
      const laneIdx = Number(rowEl.getAttribute('data-lane-idx'));
      const lane = lanes[laneIdx];

      const getValues = () => ({
        pulses: Number(rowEl.querySelector('[data-ctrl="pulses"]').value),
        rot: Number(rowEl.querySelector('[data-ctrl="rot"]').value),
        fill: Number(rowEl.querySelector('[data-ctrl="fill"]').value)
      });

      const syncLabels = () => {
        const v = getValues();
        rowEl.querySelector('[data-val="pulses"]').textContent = v.pulses;
        rowEl.querySelector('[data-val="rot"]').textContent = v.rot;
        rowEl.querySelector('[data-val="fill"]').textContent = `${v.fill}%`;
      };

      rowEl.querySelectorAll('.deuclid-slider').forEach((slider) => {
        slider.addEventListener('input', () => {
          syncLabels();
          const v = getValues();
          applyPatternToLane(lane, v.pulses, v.rot, v.fill);
        });
      });

      rowEl.querySelector('[data-action="apply-lane"]').addEventListener('click', () => {
        const v = getValues();
        applyPatternToLane(lane, v.pulses, v.rot, v.fill);
      });
    });

    // Wire genre syncopation preset buttons
    panel.querySelectorAll('[data-groove]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = GROOVE_PRESETS[btn.getAttribute('data-groove')];
        if (!preset) return;

        panel.querySelectorAll('.deuclid-row').forEach((rowEl) => {
          const laneIdx = Number(rowEl.getAttribute('data-lane-idx'));
          const lane = lanes[laneIdx];
          const key = classifyLaneKey(lane.name, lane.index);
          const cfg = preset.lanes[key] || preset.lanes.perc;

          rowEl.querySelector('[data-ctrl="pulses"]').value = cfg.pulses;
          rowEl.querySelector('[data-ctrl="rot"]').value = cfg.rot;
          rowEl.querySelector('[data-ctrl="fill"]').value = cfg.fill;

          rowEl.querySelector('[data-val="pulses"]').textContent = cfg.pulses;
          rowEl.querySelector('[data-val="rot"]').textContent = cfg.rot;
          rowEl.querySelector('[data-val="fill"]').textContent = `${cfg.fill}%`;

          applyPatternToLane(lane, cfg.pulses, cfg.rot, cfg.fill);
        });
      });
    });

    // Apply All Lanes button (re-rolls random fills across all lanes)
    panel.querySelector('[data-action="apply-all"]').addEventListener('click', () => {
      panel.querySelectorAll('.deuclid-row').forEach((rowEl) => {
        const laneIdx = Number(rowEl.getAttribute('data-lane-idx'));
        const lane = lanes[laneIdx];
        const pulses = Number(rowEl.querySelector('[data-ctrl="pulses"]').value);
        const rot = Number(rowEl.querySelector('[data-ctrl="rot"]').value);
        const fill = Number(rowEl.querySelector('[data-ctrl="fill"]').value);
        applyPatternToLane(lane, pulses, rot, fill);
      });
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

  window.DrumEuclid = {
    generateEuclidean,
    applyPreset: (key) => {
      const btn = document.querySelector(`[data-groove="${key}"]`);
      if (btn) btn.click();
    }
  };
})();
