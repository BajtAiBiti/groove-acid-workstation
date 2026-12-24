/* Drum edit controls: no playback, no pattern generation. */
(function (root) {
  'use strict';
  const names = ['Kick', 'Snare/Clap', 'Closed Hat', 'Open Hat', 'Rim/Perc'];
  const slots = () => names.map(() => Array(16).fill(null));
  let velocities = slots();
  const voice = names.map(() => ({ tune: 0, decay: 1 }));
  const valid = (i, s) => Number.isInteger(i) && i >= 0 && i < names.length && Number.isInteger(s) && s >= 0 && s < 16;
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
  function getVelocity(i, s) { return valid(i, s) ? velocities[i][s] : null; }
  function setVelocity(i, s, v) {
    if (!valid(i, s) || (v !== null && !Number.isFinite(v))) return false;
    velocities[i][s] = v === null ? null : clamp(Math.round(v * 100), 1, 100) / 100;
    return true;
  }
  function reset() { velocities = slots(); }
  function snapshot() { return velocities.map(row => row.slice()); }
  function restore(data) {
    reset();
    if (Array.isArray(data)) data.slice(0, 5).forEach((row, i) => {
      if (Array.isArray(row)) row.slice(0, 16).forEach((value, s) => setVelocity(i, s, value));
    });
  }
  function setVoice(i, tune, decay) {
    if (!valid(i, 0) || !Number.isFinite(tune) || !Number.isFinite(decay)) return false;
    voice[i] = { tune: clamp(Math.round(tune), -12, 12), decay: clamp(decay, 0.5, 2) };
    return true;
  }
  function getVoice(i) { return valid(i, 0) ? { ...voice[i] } : { tune: 0, decay: 1 }; }
  let refresh = () => {};
  function mount() {
    const tab = document.getElementById('tab-drums');
    if (!tab || document.getElementById('drumVoiceEditor')) return;
    const panel = document.createElement('fieldset');
    panel.id = 'drumVoiceEditor';
    panel.className = 'card drum-voice-editor';
    panel.innerHTML = `<legend>Drum velocity &amp; sound</legend>
      <div class="row">
        <label class="control">Instrument <select id="drumEditVoice">${names.map((n,i)=>'<option value="'+i+'">'+n+'</option>').join('')}</select></label>
        <label class="control">Step <select id="drumEditStep">${Array.from({length:16},(_,i)=>'<option value="'+i+'">'+(i+1)+'</option>').join('')}</select></label>
        <label class="control">Velocity <input id="drumEditVel" type="range" min="1" max="100" step="1" value="90"><output id="drumEditVelValue">90%</output></label>
        <button id="drumEditAuto" type="button">Use groove velocity</button>
      </div>
      <div class="row">
        <label class="control">Tune <input id="drumEditTune" type="range" min="-12" max="12" value="0" step="1"><output id="drumEditTuneValue">0 st</output></label>
        <label class="control">Decay <input id="drumEditDecay" type="range" min="50" max="200" value="100" step="5"><output id="drumEditDecayValue">100%</output></label>
        <button id="drumEditResetVoice" type="button">Reset sound</button>
      </div>
      <p class="hint" id="drumEditStatus" aria-live="polite"></p>`;
    const lanes = document.getElementById('drumLanes');
    if (lanes && lanes.parentNode) lanes.parentNode.insertBefore(panel, lanes);
    else tab.appendChild(panel);
    const el = id => document.getElementById(id);
    const i = () => Number(el('drumEditVoice').value);
    const s = () => Number(el('drumEditStep').value);
    const redraw = () => { if (typeof root.renderDrums === 'function') root.renderDrums(); refresh(); };
    refresh = () => {
      const current = getVelocity(i(),s());
      const active = typeof laneState !== 'undefined' && !!laneState[i()]?.steps[s()];
      const auto = typeof getStepVelNorm === 'function' ? getStepVelNorm(i(),s(),true) : .9;
      const p = getVoice(i());
      el('drumEditVel').value = Math.round((current ?? auto)*100);
      el('drumEditVelValue').textContent = el('drumEditVel').value + '%';
      el('drumEditTune').value = p.tune;
      el('drumEditTuneValue').textContent = p.tune + ' st';
      el('drumEditDecay').value = Math.round(p.decay*100);
      el('drumEditDecayValue').textContent = el('drumEditDecay').value + '%';
      el('drumEditStatus').textContent = (active ? 'Step is on. ' : 'Step is off; set velocity now and activate it in the grid. ') + (current === null ? 'Following groove controls.' : 'Custom step velocity.');
    };
    el('drumEditVoice').addEventListener('change', refresh);
    el('drumEditStep').addEventListener('change', refresh);
    el('drumEditVel').addEventListener('input', () => { setVelocity(i(),s(),Number(el('drumEditVel').value)/100); redraw(); });
    el('drumEditAuto').addEventListener('click', () => { setVelocity(i(),s(),null); redraw(); });
    const updateVoice = () => { setVoice(i(),Number(el('drumEditTune').value),Number(el('drumEditDecay').value)/100); refresh(); };
    el('drumEditTune').addEventListener('input', updateVoice);
    el('drumEditDecay').addEventListener('input', updateVoice);
    el('drumEditResetVoice').addEventListener('click', () => { setVoice(i(),0,1); refresh(); });
    refresh();
  }
  root.GrooveDrumControls = { getVelocity, setVelocity, reset, snapshot, restore, getVoice, setVoice, refresh: () => refresh(), mount };
  if (typeof document !== 'undefined') {
    // Load before legacy keyboard handlers; native control actions still work.
    root.addEventListener('keydown', e => {
      if (e.target?.closest?.('#drumVoiceEditor') && !['Tab','Escape'].includes(e.key)) e.stopImmediatePropagation();
    }, true);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
    else mount();
  }
})(typeof window !== 'undefined' ? window : globalThis);
