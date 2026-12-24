(function () {
  function initSidechain() {
    if (document.getElementById('sidechainCtrl')) return;
    const djStrip = document.getElementById('djFxStrip');
    const targetParent = djStrip || document.querySelector('.topbar');
    if (!targetParent) return;

    const wrap = document.createElement('div');
    wrap.id = 'sidechainCtrl';
    wrap.className = 'row';
    wrap.style.cssText = 'gap:8px;align-items:center;';
    wrap.innerHTML = `
      <label class="control" title="Ducks 303 bass, polymeters, and synths on every kick hit for classic French House / Techno pump">
        <span style="color:#a855f7;font-weight:700;">Sidechain Pump</span>
        <input id="scDepth" type="range" min="0" max="100" value="45" style="width:90px;accent-color:#a855f7;" />
        <span id="scDepthVal" style="min-width:34px;">45%</span>
      </label>
      <label class="control" title="How fast the volume recovers after each kick">
        Release
        <select id="scRelease" style="padding:3px 6px;font-size:11px;">
          <option value="0.14">Tight (140ms)</option>
          <option value="0.24" selected>French House (240ms)</option>
          <option value="0.38">Deep Dub (380ms)</option>
        </select>
      </label>
    `;

    targetParent.appendChild(wrap);

    const depthSlider = document.getElementById('scDepth');
    const depthVal = document.getElementById('scDepthVal');
    depthSlider.oninput = (e) => {
      depthVal.textContent = e.target.value + '%';
    };

    let scGain = null;
    let scWired = false;

    function ensureSidechainBus() {
      if (scWired || typeof ctx === 'undefined' || !ctx || typeof masterGain === 'undefined' || !masterGain) return;
      scGain = ctx.createGain();
      scGain.gain.value = 1.0;

      // Wrap play303 and playPolyVoice so they route through scGain while Kick stays full punch
      if (typeof window.play303 === 'function') {
        const orig303 = window.play303;
        window.play303 = function (t, midi, isAcc, isSlide, stepDur) {
          const savedMaster = masterGain;
          masterGain = scGain;
          try {
            orig303(t, midi, isAcc, isSlide, stepDur);
          } finally {
            masterGain = savedMaster;
          }
        };
      }

      if (typeof window.playPolyVoice === 'function') {
        const origPoly = window.playPolyVoice;
        window.playPolyVoice = function (t, sound, midi) {
          const savedMaster = masterGain;
          masterGain = scGain;
          try {
            origPoly(t, sound, midi);
          } finally {
            masterGain = savedMaster;
          }
        };
      }

      scGain.connect(masterGain);
      scWired = true;
    }

    function triggerSidechainDuck(t) {
      ensureSidechainBus();
      if (!scGain || !ctx) return;
      const depth = Number(depthSlider.value) / 100;
      if (depth <= 0.01) {
        scGain.gain.setValueAtTime(1.0, t);
        return;
      }
      const rel = Number(document.getElementById('scRelease').value) || 0.24;
      const floor = Math.max(0.06, 1.0 - depth * 0.88);
      scGain.gain.cancelScheduledValues(t);
      scGain.gain.setValueAtTime(1.0, t);
      scGain.gain.linearRampToValueAtTime(floor, t + 0.008);
      scGain.gain.exponentialRampToValueAtTime(1.0, t + rel);
    }

    // Trigger duck whenever Kick (lane 0) fires on the active step
    const origTick = window.tick;
    if (typeof origTick === 'function') {
      window.tick = function () {
        ensureSidechainBus();
        if (typeof step !== 'undefined' && typeof laneState !== 'undefined' && typeof ctx !== 'undefined' && ctx) {
          const s16 = step % 16;
          const kickAudible = typeof isDrumAudible === 'function' ? isDrumAudible(0) : !laneState[0].mute;
          if (laneState[0] && laneState[0].steps[s16] && kickAudible) {
            const swingEl = document.getElementById('swing');
            const swing = swingEl ? (Number(swingEl.value) - 50) / 50 * 0.04 : 0;
            const t = ctx.currentTime + (s16 % 2 === 1 ? swing : 0);
            triggerSidechainDuck(t);
          }
        }
        origTick();
      };
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSidechain);
  } else {
    initSidechain();
  }
})();
