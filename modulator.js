(function () {
  function initModulator() {
    if (document.getElementById('acidModBar')) return;
    const acidTab = document.getElementById('tab-acid');
    const bassGrid = document.getElementById('bassGrid');
    if (!acidTab || !bassGrid) return;

    const bar = document.createElement('div');
    bar.id = 'acidModBar';
    bar.className = 'row';
    bar.style.cssText = 'background:#1f2532;border:1px solid #2c3446;border-radius:8px;padding:7px 10px;gap:10px;justify-content:space-between;';
    bar.innerHTML = `
      <div class="row" style="gap:10px;">
        <label class="control" style="color:#ff6a2b;font-weight:700;">
          <input id="lfo303On" type="checkbox" /> 303 Filter LFO
        </label>
        <label class="control">Shape
          <select id="lfo303Shape" style="padding:3px 6px;font-size:11px;">
            <option value="sine">Smooth Sine</option>
            <option value="rampUp">Build-Up Rise (Ramp Up)</option>
            <option value="rampDown">Acid Drop (Ramp Down)</option>
            <option value="tri">Triangle Wave</option>
            <option value="random">Sample & Hold (Random)</option>
          </select>
        </label>
        <label class="control">Cycle
          <select id="lfo303Rate" style="padding:3px 6px;font-size:11px;">
            <option value="16">1 Bar (16 steps)</option>
            <option value="32" selected>2 Bars (32 steps)</option>
            <option value="64">4 Bars (64 steps)</option>
            <option value="128">8 Bars (Full ABAC)</option>
          </select>
        </label>
        <label class="control">Depth
          <input id="lfo303Depth" type="range" min="0" max="100" value="65" style="width:85px;" />
          <span id="lfo303DepthVal">65%</span>
        </label>
      </div>
      <div class="row" style="gap:6px;font-size:11px;color:#98a3b8;">
        <span>Live Cutoff:</span>
        <strong id="lfo303Readout" style="color:#22d3ee;min-width:54px;">1100 Hz</strong>
      </div>
    `;

    acidTab.insertBefore(bar, bassGrid);

    const onChk = document.getElementById('lfo303On');
    const shapeSel = document.getElementById('lfo303Shape');
    const rateSel = document.getElementById('lfo303Rate');
    const depthSlider = document.getElementById('lfo303Depth');
    const depthVal = document.getElementById('lfo303DepthVal');
    const readout = document.getElementById('lfo303Readout');
    const cutoffSlider = document.getElementById('cutoff');

    let baseCutoff = cutoffSlider ? Number(cutoffSlider.value) : 1100;
    let lastShStep = -1;
    let shValue = 0.5;

    if (cutoffSlider) {
      cutoffSlider.addEventListener('input', () => {
        if (!onChk.checked) {
          baseCutoff = Number(cutoffSlider.value);
          readout.textContent = baseCutoff + ' Hz';
        }
      });
    }

    onChk.addEventListener('change', () => {
      if (onChk.checked && cutoffSlider) {
        baseCutoff = Number(cutoffSlider.value);
      } else if (!onChk.checked && cutoffSlider) {
        cutoffSlider.value = baseCutoff;
        readout.textContent = baseCutoff + ' Hz';
      }
    });

    depthSlider.oninput = (e) => {
      depthVal.textContent = e.target.value + '%';
    };

    function computeLfoValue(curStep, cycleSteps, shape) {
      const phase = (curStep % cycleSteps) / cycleSteps; // 0.0 -> 1.0
      if (shape === 'sine') {
        return 0.5 - 0.5 * Math.cos(phase * Math.PI * 2);
      }
      if (shape === 'rampUp') {
        return phase;
      }
      if (shape === 'rampDown') {
        return 1.0 - phase;
      }
      if (shape === 'tri') {
        return phase < 0.5 ? phase * 2 : (1.0 - phase) * 2;
      }
      if (shape === 'random') {
        if (curStep !== lastShStep) {
          lastShStep = curStep;
          shValue = Math.random();
        }
        return shValue;
      }
      return 0.5;
    }

    const origTick = window.tick;
    if (typeof origTick === 'function') {
      window.tick = function () {
        if (onChk.checked && cutoffSlider && typeof step !== 'undefined') {
          const cycleSteps = Number(rateSel.value) || 32;
          const depth = Number(depthSlider.value) / 100;
          const mod = computeLfoValue(step, cycleSteps, shapeSel.value); // 0..1

          const minCut = 180;
          const maxCut = 4200;
          const span = (maxCut - baseCutoff) * depth;
          const drop = (baseCutoff - minCut) * depth * 0.45;
          const nextCut = Math.round(Math.min(maxCut, Math.max(minCut, (baseCutoff - drop) + mod * (span + drop))));

          cutoffSlider.value = nextCut;
          readout.textContent = nextCut + ' Hz';
        }
        origTick();
      };
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initModulator);
  } else {
    initModulator();
  }
})();
