(function () {
  const app = document.querySelector('.app');
  const topbar = document.querySelector('.topbar');
  if (!app || !topbar) return;

  const strip = document.createElement('div');
  strip.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;background:#171b24;border:1px solid #2c3446;border-radius:12px;padding:8px 14px;font-size:12px;';
  strip.innerHTML = `
    <div class="row" style="gap:14px;">
      <strong style="color:#eef2f7;">Bus Mixer:</strong>
      <label class="control">Drums <input id="busDrumVol" type="range" min="0" max="130" value="100" style="width:74px;" /><span id="busDrumVal">100%</span></label>
      <label class="control">303 Bass <input id="busBassVol" type="range" min="0" max="130" value="100" style="width:74px;" /><span id="busBassVal">100%</span></label>
      <label class="control">Polymeters <input id="busPolyVol" type="range" min="0" max="130" value="100" style="width:74px;" /><span id="busPolyVal">100%</span></label>
    </div>
    <label class="control" title="Soft-knee master limiter to prevent clipping when stacking drums, 303, and polymeters">
      <input id="masterLimiterOn" type="checkbox" checked /> Master Safety Limiter
    </label>
  `;
  app.insertBefore(strip, topbar.nextSibling);

  let busGain = 1.0;

  const origInit = window.initAudio;
  if (typeof origInit === 'function') {
    window.initAudio = function () {
      const wasNull = (typeof ctx === 'undefined' || !ctx);
      origInit();
      if (wasNull && ctx && masterGain) {
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -4.0;
        comp.knee.value = 6.0;
        comp.ratio.value = 12.0;
        comp.attack.value = 0.002;
        comp.release.value = 0.12;

        masterGain.disconnect();
        masterGain.connect(comp);
        comp.connect(ctx.destination);
        if (typeof analyser !== 'undefined' && analyser) {
          masterGain.connect(analyser);
        }

        document.getElementById('masterLimiterOn').onchange = (e) => {
          masterGain.disconnect();
          if (e.target.checked) {
            masterGain.connect(comp);
          } else {
            masterGain.connect(ctx.destination);
          }
          if (typeof analyser !== 'undefined' && analyser) {
            masterGain.connect(analyser);
          }
        };
      }
    };
  }

  function wrapVoice(fnName, sliderId, valId) {
    const orig = window[fnName];
    const slider = document.getElementById(sliderId);
    const label = document.getElementById(valId);
    if (!slider || typeof orig !== 'function') return;

    slider.oninput = () => {
      label.textContent = slider.value + '%';
    };

    window[fnName] = function (...args) {
      if (!masterGain || !ctx) return orig.apply(this, args);
      const scale = Number(slider.value) / 100;
      const baseVol = (Number(document.getElementById('vol').value) / 100) * scale;
      masterGain.gain.setValueAtTime(Math.max(0.0001, baseVol), args[0] || ctx.currentTime);
      return orig.apply(this, args);
    };
  }

  wrapVoice('playKick', 'busDrumVol', 'busDrumVal');
  wrapVoice('playNoise', 'busDrumVol', 'busDrumVal');
  wrapVoice('play303', 'busBassVol', 'busBassVal');
  wrapVoice('playPolyVoice', 'busPolyVol', 'busPolyVal');
})();
