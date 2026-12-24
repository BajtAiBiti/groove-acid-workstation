(function () {
  function initSpectrumAnalyzer() {
    if (document.getElementById('spectrumCanvas')) return;
    const masteringBar = document.getElementById('masteringBar');
    const app = document.querySelector('.app');
    const targetParent = masteringBar || app;
    if (!targetParent) return;

    const wrap = document.createElement('div');
    wrap.id = 'spectrumWrap';
    wrap.style.cssText = 'width:100%;display:flex;flex-direction:column;gap:4px;margin-top:4px;';
    wrap.innerHTML = `
      <div style="position:relative;width:100%;height:78px;background:#0d1017;border:1px solid #2c3446;border-radius:8px;overflow:hidden;">
        <canvas id="spectrumCanvas" style="width:100%;height:100%;display:block;"></canvas>
        <div style="position:absolute;bottom:3px;left:8px;right:8px;display:flex;justify-content:space-between;font-size:9px;color:#98a3b8;pointer-events:none;opacity:0.75;">
          <span>40Hz</span>
          <span>100Hz</span>
          <span>250Hz</span>
          <span>500Hz</span>
          <span>1kHz</span>
          <span>2.5kHz</span>
          <span>6kHz</span>
          <span>14kHz</span>
        </div>
      </div>
    `;

    if (masteringBar) {
      masteringBar.appendChild(wrap);
    } else {
      const patternDock = document.getElementById('patternDock');
      if (patternDock) app.insertBefore(wrap, patternDock);
      else app.appendChild(wrap);
    }

    const canvas = document.getElementById('spectrumCanvas');
    const c2d = canvas.getContext('2d');

    let specAnalyser = null;
    let freqData = null;
    let peakHold = [];
    let peakDecay = [];
    const NUM_BARS = 64;

    for (let i = 0; i < NUM_BARS; i++) {
      peakHold[i] = 0;
      peakDecay[i] = 0;
    }

    function ensureSpectrumNode() {
      if (specAnalyser || typeof ctx === 'undefined' || !ctx || typeof masterGain === 'undefined' || !masterGain) return;
      const source = window.GrooveMixer ? window.GrooveMixer.output() : masterGain;
      if (!source) return;
      specAnalyser = ctx.createAnalyser();
      specAnalyser.fftSize = 2048;
      specAnalyser.smoothingTimeConstant = 0.78;
      source.connect(specAnalyser);
      freqData = new Uint8Array(specAnalyser.frequencyBinCount);
    }

    function drawEqCurveOverlay(w, h) {
      const lowEl = document.getElementById('eqLowGain');
      const midFreqEl = document.getElementById('eqMidFreq');
      const midGainEl = document.getElementById('eqMidGain');
      const midQEl = document.getElementById('eqMidQ');
      const highEl = document.getElementById('eqHighGain');
      if (!lowEl || !midFreqEl || !midGainEl || !midQEl || !highEl) return;

      const lowDb = Number(lowEl.value);
      const midHz = Number(midFreqEl.value);
      const midDb = Number(midGainEl.value);
      const midQ = Number(midQEl.value);
      const highDb = Number(highEl.value);

      const minLog = Math.log10(30);
      const maxLog = Math.log10(16000);

      c2d.beginPath();
      c2d.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      c2d.lineWidth = 1.5;

      for (let x = 0; x <= w; x += 4) {
        const logF = minLog + (x / w) * (maxLog - minLog);
        const f = Math.pow(10, logF);

        // Approximate shelf + peaking bell response in dB
        const lowResp = lowDb / (1 + Math.pow(f / 85, 2));
        const highResp = highDb / (1 + Math.pow(7500 / f, 2));
        const octDist = Math.log2(f / midHz) * midQ;
        const midResp = midDb * Math.exp(-0.5 * octDist * octDist * 3.2);

        const totalDb = lowResp + midResp + highResp;
        const y = h * 0.5 - (totalDb / 14) * (h * 0.42);
        if (x === 0) c2d.moveTo(x, y);
        else c2d.lineTo(x, y);
      }
      c2d.stroke();
    }

    function renderLoop() {
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && (canvas.width !== Math.floor(rect.width) || canvas.height !== Math.floor(rect.height))) {
        canvas.width = Math.floor(rect.width);
        canvas.height = Math.floor(rect.height);
      }

      const w = canvas.width;
      const h = canvas.height;
      c2d.clearRect(0, 0, w, h);

      // Subtle horizontal grid lines (+6dB, 0dB, -6dB)
      c2d.strokeStyle = 'rgba(44, 52, 70, 0.55)';
      c2d.lineWidth = 1;
      [0.25, 0.5, 0.75].forEach(frac => {
        c2d.beginPath();
        c2d.moveTo(0, h * frac);
        c2d.lineTo(w, h * frac);
        c2d.stroke();
      });

      ensureSpectrumNode();

      if (specAnalyser && freqData && typeof ctx !== 'undefined' && ctx) {
        specAnalyser.getByteFrequencyData(freqData);
        const nyquist = ctx.sampleRate / 2;
        const minLog = Math.log10(30);
        const maxLog = Math.log10(16000);
        const barW = Math.max(2, (w / NUM_BARS) - 2);

        for (let i = 0; i < NUM_BARS; i++) {
          const f0 = Math.pow(10, minLog + (i / NUM_BARS) * (maxLog - minLog));
          const f1 = Math.pow(10, minLog + ((i + 1) / NUM_BARS) * (maxLog - minLog));
          const bin0 = Math.max(1, Math.floor((f0 / nyquist) * freqData.length));
          const bin1 = Math.max(bin0, Math.min(freqData.length - 1, Math.floor((f1 / nyquist) * freqData.length)));

          let maxVal = 0;
          for (let b = bin0; b <= bin1; b++) {
            if (freqData[b] > maxVal) maxVal = freqData[b];
          }

          const norm = maxVal / 255;
          const barH = norm * (h - 14);

          if (barH >= peakHold[i]) {
            peakHold[i] = barH;
            peakDecay[i] = 0;
          } else {
            peakDecay[i] += 0.25;
            peakHold[i] = Math.max(0, peakHold[i] - peakDecay[i]);
          }

          const x = (i / NUM_BARS) * w + 1;
          const y = (h - 12) - barH;

          // Color gradient: Sub/Bass (Green) -> Mids (Cyan) -> Highs (Purple/Orange)
          if (i < NUM_BARS * 0.28) c2d.fillStyle = 'rgba(34, 197, 94, 0.85)';
          else if (i < NUM_BARS * 0.68) c2d.fillStyle = 'rgba(34, 211, 238, 0.85)';
          else c2d.fillStyle = 'rgba(168, 85, 247, 0.85)';

          c2d.fillRect(x, y, barW, barH);

          // Peak-hold cap
          if (peakHold[i] > 2) {
            c2d.fillStyle = '#ff6a2b';
            c2d.fillRect(x, (h - 12) - peakHold[i] - 2, barW, 1.5);
          }
        }
      }

      drawEqCurveOverlay(w, h - 12);
      requestAnimationFrame(renderLoop);
    }

    requestAnimationFrame(renderLoop);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSpectrumAnalyzer);
  } else {
    initSpectrumAnalyzer();
  }
})();
