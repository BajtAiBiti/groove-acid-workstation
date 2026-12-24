(function () {
  function initMastering() {
    if (document.getElementById('masteringBar')) return;
    const app = document.querySelector('.app');
    if (!app) return;

    const bar = document.createElement('div');
    bar.id = 'masteringBar';
    bar.style.cssText = 'background:#171b24;border:1px solid #2c3446;border-radius:12px;padding:10px 14px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;';
    bar.innerHTML = `
      <div class="row" style="gap:10px;flex-wrap:wrap;">
        <strong style="font-size:12px;color:#22c55e;">Master EQ & Limiter</strong>
        <label class="control" title="Sub & Kick punch shelf (85 Hz)">
          Low (85Hz)
          <input id="eqLowGain" type="range" min="-12" max="12" step="0.5" value="1.5" style="width:76px;accent-color:#22c55e;" />
          <span id="eqLowVal" style="min-width:36px;">+1.5dB</span>
        </label>
        <label class="control" title="Parametric Mid Bell (250 Hz - 4 kHz)">
          Mid Freq
          <input id="eqMidFreq" type="range" min="250" max="4000" step="10" value="1100" style="width:76px;accent-color:#22d3ee;" />
          <span id="eqMidFreqVal" style="min-width:44px;">1.1kHz</span>
        </label>
        <label class="control" title="Parametric Mid Boost / Scoop">
          Mid Gain
          <input id="eqMidGain" type="range" min="-12" max="12" step="0.5" value="0" style="width:72px;accent-color:#22d3ee;" />
          <span id="eqMidGainVal" style="min-width:34px;">0.0dB</span>
        </label>
        <label class="control" title="Parametric Mid Q Bandwidth (0.5 Wide -> 6.0 Surgical)">
          Q
          <input id="eqMidQ" type="range" min="0.5" max="6.0" step="0.1" value="1.4" style="width:58px;accent-color:#22d3ee;" />
          <span id="eqMidQVal" style="min-width:24px;">1.4</span>
        </label>
        <label class="control" title="Hi-Hat & Air Sparkle shelf (7.5 kHz)">
          High (7.5k)
          <input id="eqHighGain" type="range" min="-12" max="12" step="0.5" value="1.0" style="width:76px;accent-color:#a855f7;" />
          <span id="eqHighVal" style="min-width:36px;">+1.0dB</span>
        </label>
        <button id="eqResetBtn" style="padding:3px 7px;font-size:11px;">Flat EQ</button>
      </div>
      <div class="row" style="gap:8px;">
        <label class="control" title="Brickwall Master Limiter Ceiling">
          Ceiling
          <input id="limCeiling" type="range" min="-12" max="0" step="0.5" value="-1.0" style="width:72px;accent-color:#ef4444;" />
          <span id="limCeilingVal" style="min-width:38px;">-1.0dB</span>
        </label>
        <div style="display:flex;align-items:center;gap:4px;font-size:11px;color:#98a3b8;" title="Real-time Limiter Gain Reduction">
          <span>GR:</span>
          <div style="width:54px;height:8px;background:#0d1017;border:1px solid #2c3446;border-radius:999px;overflow:hidden;">
            <div id="limGrFill" style="height:100%;width:0%;background:#ef4444;transition:width 0.06s;"></div>
          </div>
          <span id="limGrText" style="min-width:32px;color:#fca5a5;">0dB</span>
        </div>
      </div>
    `;

    const patternDock = document.getElementById('patternDock');
    if (patternDock) {
      app.insertBefore(bar, patternDock);
    } else {
      app.appendChild(bar);
    }

    let lowShelf = null;
    let midPeak = null;
    let highShelf = null;
    let brickLimiter = null;
    let wired = false;

    function fmtDb(v) {
      const n = Number(v);
      return (n > 0 ? '+' : '') + n.toFixed(1) + 'dB';
    }

    function fmtFreq(hz) {
      const n = Number(hz);
      return n >= 1000 ? (n / 1000).toFixed(1) + 'kHz' : n + 'Hz';
    }

    function ensureMasteringChain() {
      if (wired || typeof ctx === 'undefined' || !ctx || typeof masterGain === 'undefined' || !masterGain) return;

      lowShelf = ctx.createBiquadFilter();
      lowShelf.type = 'lowshelf';
      lowShelf.frequency.value = 85;
      lowShelf.gain.value = Number(document.getElementById('eqLowGain').value);

      midPeak = ctx.createBiquadFilter();
      midPeak.type = 'peaking';
      midPeak.frequency.value = Number(document.getElementById('eqMidFreq').value);
      midPeak.gain.value = Number(document.getElementById('eqMidGain').value);
      midPeak.Q.value = Number(document.getElementById('eqMidQ').value);

      highShelf = ctx.createBiquadFilter();
      highShelf.type = 'highshelf';
      highShelf.frequency.value = 7500;
      highShelf.gain.value = Number(document.getElementById('eqHighGain').value);

      brickLimiter = ctx.createDynamicsCompressor();
      brickLimiter.threshold.value = Number(document.getElementById('limCeiling').value);
      brickLimiter.knee.value = 0;       // Hard brickwall knee
      brickLimiter.ratio.value = 20;     // Brickwall 20:1 limiting
      brickLimiter.attack.value = 0.002; // 2ms fast transient catch
      brickLimiter.release.value = 0.09; // 90ms clean recovery

      // Safely insert EQ -> Brickwall Limiter before ctx.destination without breaking analyser or recorder taps
      try {
        masterGain.disconnect(ctx.destination);
      } catch (e) {}

      masterGain.connect(lowShelf);
      lowShelf.connect(midPeak);
      midPeak.connect(highShelf);
      highShelf.connect(brickLimiter);
      brickLimiter.connect(ctx.destination);

      wired = true;
      startGrMeter();
    }

    function startGrMeter() {
      const grFill = document.getElementById('limGrFill');
      const grText = document.getElementById('limGrText');
      function updateGr() {
        if (brickLimiter && grFill && grText) {
          const red = Math.abs(Math.min(0, brickLimiter.reduction || 0));
          const pct = Math.min(100, (red / 12) * 100);
          grFill.style.width = pct + '%';
          grText.textContent = '-' + red.toFixed(1) + 'dB';
        }
        requestAnimationFrame(updateGr);
      }
      requestAnimationFrame(updateGr);
    }

    // Hook into tick and playBtn so mastering chain engages automatically on first audio start
    const origTick = window.tick;
    if (typeof origTick === 'function') {
      window.tick = function () {
        ensureMasteringChain();
        origTick();
      };
    }
    const playBtn = document.getElementById('playBtn');
    if (playBtn) {
      playBtn.addEventListener('click', () => setTimeout(ensureMasteringChain, 15));
    }

    // Bind live UI controls
    document.getElementById('eqLowGain').oninput = (e) => {
      ensureMasteringChain();
      document.getElementById('eqLowVal').textContent = fmtDb(e.target.value);
      if (lowShelf && ctx) lowShelf.gain.setTargetAtTime(Number(e.target.value), ctx.currentTime, 0.02);
    };
    document.getElementById('eqMidFreq').oninput = (e) => {
      ensureMasteringChain();
      document.getElementById('eqMidFreqVal').textContent = fmtFreq(e.target.value);
      if (midPeak && ctx) midPeak.frequency.setTargetAtTime(Number(e.target.value), ctx.currentTime, 0.02);
    };
    document.getElementById('eqMidGain').oninput = (e) => {
      ensureMasteringChain();
      document.getElementById('eqMidGainVal').textContent = fmtDb(e.target.value);
      if (midPeak && ctx) midPeak.gain.setTargetAtTime(Number(e.target.value), ctx.currentTime, 0.02);
    };
    document.getElementById('eqMidQ').oninput = (e) => {
      ensureMasteringChain();
      document.getElementById('eqMidQVal').textContent = Number(e.target.value).toFixed(1);
      if (midPeak && ctx) midPeak.Q.setTargetAtTime(Number(e.target.value), ctx.currentTime, 0.02);
    };
    document.getElementById('eqHighGain').oninput = (e) => {
      ensureMasteringChain();
      document.getElementById('eqHighVal').textContent = fmtDb(e.target.value);
      if (highShelf && ctx) highShelf.gain.setTargetAtTime(Number(e.target.value), ctx.currentTime, 0.02);
    };
    document.getElementById('limCeiling').oninput = (e) => {
      ensureMasteringChain();
      document.getElementById('limCeilingVal').textContent = fmtDb(e.target.value);
      if (brickLimiter && ctx) brickLimiter.threshold.setTargetAtTime(Number(e.target.value), ctx.currentTime, 0.02);
    };

    document.getElementById('eqResetBtn').onclick = () => {
      const resets = [
        ['eqLowGain', 0, 'eqLowVal', '0.0dB'],
        ['eqMidFreq', 1100, 'eqMidFreqVal', '1.1kHz'],
        ['eqMidGain', 0, 'eqMidGainVal', '0.0dB'],
        ['eqMidQ', 1.4, 'eqMidQVal', '1.4'],
        ['eqHighGain', 0, 'eqHighVal', '0.0dB']
      ];
      resets.forEach(([id, val, lblId, txt]) => {
        const el = document.getElementById(id);
        const lbl = document.getElementById(lblId);
        if (el) { el.value = val; el.dispatchEvent(new Event('input')); }
        if (lbl) lbl.textContent = txt;
      });
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initMastering);
  } else {
    initMastering();
  }
})();
