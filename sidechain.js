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

    function triggerSidechainDuck(t) {
      // Dedicated ducking gains for bass and every poly lane. Never
      // reassign the shared masterGain while a voice is being scheduled.
      if (typeof ctx === 'undefined' || !ctx) return;
      const depth = Number(depthSlider.value) / 100;
      const rel = Number(document.getElementById('scRelease').value) || 0.24;
      window.GrooveMixer?.duck(t, depth, rel);
    }

    // The main scheduler calls this after its effective-step and audibility gates.
    window.GrooveSidechain = Object.freeze({trigger: triggerSidechainDuck});
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSidechain);
  } else {
    initSidechain();
  }
})();
