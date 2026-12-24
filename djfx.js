(function () {
  function initDjFx() {
    if (document.getElementById('djFxStrip')) return;
    const app = document.querySelector('.app');
    if (!app) return;

    const strip = document.createElement('div');
    strip.id = 'djFxStrip';
    strip.style.cssText = 'background:#171b24;border:1px solid #2c3446;border-radius:12px;padding:10px 14px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;';
    strip.innerHTML = `
      <div class="row" style="gap:10px;">
        <strong style="font-size:12px;color:#22d3ee;">DJ Performance FX</strong>
        <label class="control" title="Center (0) = Bypass • Left = Low-Pass Filter • Right = High-Pass Filter">
          DJ Filter
          <input id="djFilterKnob" type="range" min="-100" max="100" value="0" style="width:120px;accent-color:#22d3ee;" />
          <span id="djFilterVal" style="min-width:52px;font-weight:600;color:#eef2f7;">BYPASS</span>
        </label>
        <button id="djFilterReset" style="padding:3px 7px;font-size:11px;">Center</button>
      </div>
      <div class="row" style="gap:6px;">
        <span style="font-size:11px;color:#98a3b8;">Beat Stutter (Hold or Click):</span>
        <button class="stutter-btn" data-div="4" style="padding:4px 9px;font-size:11px;font-weight:700;">1/4</button>
        <button class="stutter-btn" data-div="8" style="padding:4px 9px;font-size:11px;font-weight:700;">1/8</button>
        <button class="stutter-btn" data-div="16" style="padding:4px 9px;font-size:11px;font-weight:700;">1/16</button>
        <button class="stutter-btn" data-div="32" style="padding:4px 9px;font-size:11px;font-weight:700;">1/32</button>
      </div>
    `;

    const patternDock = document.getElementById('patternDock');
    if (patternDock) {
      app.insertBefore(strip, patternDock);
    } else {
      app.appendChild(strip);
    }

    let djFilterNode = null;
    let djWired = false;
    let stutterDiv = 0;
    let stutterAnchorStep = 0;

    function ensureDjFilterWired() {
      if (djWired || typeof ctx === 'undefined' || !ctx || typeof masterGain === 'undefined' || !masterGain) return;
      djFilterNode = ctx.createBiquadFilter();
      djFilterNode.type = 'allpass';
      djFilterNode.frequency.value = 1000;
      djFilterNode.Q.value = 1.0;

      // Safely insert between masterGain and ctx.destination (preserving analyser/limiter if present)
      try {
        masterGain.disconnect(ctx.destination);
      } catch (e) {}
      masterGain.connect(djFilterNode);
      djFilterNode.connect(ctx.destination);
      djWired = true;
    }

    function updateDjFilter(val) {
      ensureDjFilterWired();
      const v = Number(val);
      const label = document.getElementById('djFilterVal');
      if (v === 0) {
        if (label) label.textContent = 'BYPASS';
        if (djFilterNode && ctx) {
          djFilterNode.type = 'allpass';
          djFilterNode.Q.setTargetAtTime(0.7, ctx.currentTime, 0.02);
        }
      } else if (v < 0) {
        // Low-Pass sweep: 18000 Hz down to 140 Hz
        const norm = (100 + v) / 100; // 1.0 near 0 -> 0.0 at -100
        const freq = Math.round(140 * Math.pow(18000 / 140, norm));
        if (label) label.textContent = `LP ${freq}Hz`;
        if (djFilterNode && ctx) {
          djFilterNode.type = 'lowpass';
          djFilterNode.frequency.setTargetAtTime(freq, ctx.currentTime, 0.02);
          djFilterNode.Q.setTargetAtTime(3.2, ctx.currentTime, 0.02);
        }
      } else {
        // High-Pass sweep: 30 Hz up to 4800 Hz
        const norm = v / 100; // 0.0 near 0 -> 1.0 at +100
        const freq = Math.round(30 * Math.pow(4800 / 30, norm));
        if (label) label.textContent = `HP ${freq}Hz`;
        if (djFilterNode && ctx) {
          djFilterNode.type = 'highpass';
          djFilterNode.frequency.setTargetAtTime(freq, ctx.currentTime, 0.02);
          djFilterNode.Q.setTargetAtTime(3.2, ctx.currentTime, 0.02);
        }
      }
    }

    const knob = document.getElementById('djFilterKnob');
    knob.oninput = (e) => updateDjFilter(e.target.value);
    document.getElementById('djFilterReset').onclick = () => {
      knob.value = 0;
      updateDjFilter(0);
    };

    // Beat Repeat / Stutter engine (locks sequencer step window)
    function setStutter(div, btnEl) {
      document.querySelectorAll('.stutter-btn').forEach(b => {
        b.style.background = '#1f2532';
        b.style.color = '#eef2f7';
        b.style.borderColor = '#2c3446';
      });
      if (stutterDiv === div || div === 0) {
        stutterDiv = 0;
        return;
      }
      stutterDiv = div;
      if (typeof step !== 'undefined') {
        stutterAnchorStep = step;
      }
      if (btnEl) {
        btnEl.style.background = '#ff6a2b';
        btnEl.style.color = '#fff';
        btnEl.style.borderColor = '#ff9a6b';
      }
    }

    document.querySelectorAll('.stutter-btn').forEach(btn => {
      const div = Number(btn.dataset.div);
      btn.onclick = () => setStutter(div, btn);
    });

    // Hook into tick to enforce Beat Stutter loop window
    const origTick = window.tick;
    if (typeof origTick === 'function') {
      window.tick = function () {
        ensureDjFilterWired();
        if (stutterDiv > 0 && typeof step !== 'undefined') {
          // 16th-note step counts per division: 1/4 = 4 steps, 1/8 = 2 steps, 1/16 = 1 step, 1/32 = 1 step (double-trigger)
          const windowSteps = stutterDiv === 4 ? 4 : (stutterDiv === 8 ? 2 : 1);
          const offset = (step - stutterAnchorStep + 128) % windowSteps;
          step = (stutterAnchorStep + offset) % 128;

          if (stutterDiv === 32 && typeof ctx !== 'undefined' && ctx) {
            const bpmEl = document.getElementById('bpm');
            const bpmVal = bpmEl ? Number(bpmEl.value) : 122;
            const halfStepMs = ((60 / bpmVal) / 4) * 500;
            setTimeout(() => {
              if (stutterDiv === 32 && typeof playing !== 'undefined' && playing) {
                step = stutterAnchorStep;
                origTick();
              }
            }, halfStepMs);
          }
        }
        origTick();
      };
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initDjFx);
  } else {
    initDjFx();
  }
})();
