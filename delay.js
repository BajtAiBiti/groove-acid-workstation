(function () {
  const transport = document.querySelector('.transport');
  if (!transport) return;

  const box = document.createElement('div');
  box.style.cssText = 'display:flex;align-items:center;gap:6px;background:#1f2532;border:1px solid #2c3446;border-radius:8px;padding:4px 8px;';
  box.innerHTML = `
    <label class="control" title="Tempo-synced Dub Echo">
      <input id="dubDelayOn" type="checkbox" /> Dub Echo
    </label>
    <select id="dubDelayDiv" title="Delay Subdivision" style="padding:3px 6px;font-size:11px;">
      <option value="0.75" selected>3/16 Dot</option>
      <option value="0.5">1/8 Note</option>
      <option value="1.0">1/4 Note</option>
    </select>
    <label class="control" title="Echo Mix & Feedback">
      Mix <input id="dubDelayMix" type="range" min="0" max="75" value="32" style="width:64px;" />
    </label>
  `;
  transport.appendChild(box);

  let delayNode = null, feedbackNode = null, filterNode = null, wetGain = null, wired = false;

  function setupDelay() {
    if (wired || typeof ctx === 'undefined' || !ctx || typeof masterGain === 'undefined' || !masterGain) return;
    // Lazily creates the central graph after the base context exists, even
    // when this earlier init wrapper runs before mixer.js's outer wrapper.
    const send = window.GrooveMixer?.masterInput();
    const returnBus = window.GrooveMixer?.effectsReturn();
    if (!send || !returnBus) return;

    delayNode = ctx.createDelay(2.0);
    feedbackNode = ctx.createGain();
    filterNode = ctx.createBiquadFilter();
    wetGain = ctx.createGain();

    filterNode.type = 'bandpass';
    filterNode.frequency.value = 1150;
    filterNode.Q.value = 1.4;

    feedbackNode.gain.value = 0.44;
    wetGain.gain.value = 0;

    send.connect(delayNode);
    delayNode.connect(filterNode);
    filterNode.connect(feedbackNode);
    feedbackNode.connect(delayNode);
    filterNode.connect(wetGain);
    wetGain.connect(returnBus);
    wired = true;

    updateDelayParams();
  }

  function updateDelayParams() {
    if (!wired) return;
    const bpm = Number(document.getElementById('bpm').value) || 122;
    const div = Number(document.getElementById('dubDelayDiv').value) || 0.75;
    const quarterSec = 60 / bpm;
    delayNode.delayTime.setTargetAtTime(Math.min(1.8, quarterSec * div), ctx.currentTime, 0.02);

    const on = document.getElementById('dubDelayOn').checked;
    const mix = Number(document.getElementById('dubDelayMix').value) / 100;
    wetGain.gain.setTargetAtTime(on ? mix : 0, ctx.currentTime, 0.02);
    feedbackNode.gain.setTargetAtTime(on ? Math.min(0.68, 0.28 + mix * 0.5) : 0, ctx.currentTime, 0.02);
  }

  document.getElementById('dubDelayOn').addEventListener('change', () => {
    setupDelay();
    updateDelayParams();
  });
  document.getElementById('dubDelayDiv').addEventListener('change', () => {
    setupDelay();
    updateDelayParams();
  });
  document.getElementById('dubDelayMix').addEventListener('input', () => {
    setupDelay();
    updateDelayParams();
  });
  document.getElementById('bpm').addEventListener('input', updateDelayParams);

  const origInit = window.initAudio;
  if (typeof origInit === 'function') {
    window.initAudio = function () {
      origInit();
      setupDelay();
    };
  }
})();
