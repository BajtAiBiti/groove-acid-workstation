(function () {
  const STORAGE_KEY = 'groove_studio_user_patches_v1';
  const transport = document.querySelector('.transport');
  if (!transport) return;

  const wrap = document.createElement('div');
  wrap.style.cssText = 'display:flex;align-items:center;gap:6px;flex-wrap:wrap;';
  wrap.innerHTML = `
    <select id="userPatchSelect" title="Saved User Patches" style="max-width:150px">
      <option value="">-- User Patches --</option>
    </select>
    <button id="savePatchBtn" title="Save current drums, 303, and polymeters to browser storage">Save</button>
    <button id="delPatchBtn" title="Delete selected user patch">Del</button>
  `;
  transport.appendChild(wrap);

  const sel = document.getElementById('userPatchSelect');
  const saveBtn = document.getElementById('savePatchBtn');
  const delBtn = document.getElementById('delPatchBtn');

  function getPatches() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const data = raw === null ? {} : JSON.parse(raw);
      if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
      return Object.assign(Object.create(null), data);
    } catch {
      return null;
    }
  }

  function setPatches(obj, selectedName = '') {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(obj));
    } catch {
      alert('Patch changes could not be saved. Check browser storage.');
      return;
    }
    refreshDropdown(selectedName);
  }

  function refreshDropdown(selectedName = '') {
    const patches = getPatches();
    if (!patches) {
      sel.replaceChildren(new Option('Patch storage unavailable', ''));
      return;
    }
    const names = Object.keys(patches);
    sel.replaceChildren(new Option('-- User Patches (' + names.length + ') --', ''));
    for (const name of names) sel.add(new Option(name, name));
    sel.value = selectedName;
  }

  // The UI owns lane labels and classes. Only restore editable sequencer state.
  const laneFields = new Set(['name', 'color', 'sound', 'len', 'steps', 'mute', 'solo', 'scale']);
  function validPatch(p) {
    const sequence = (values, size, max = 127) => Array.isArray(values) && values.length === size &&
      values.every(v => Number.isInteger(v) && v >= 0 && v <= max);
    const controls = ['bpm', 'swing', 'hatGhostVel', 'kickAccVel', 'cutoff', 'res', 'drive'];
    return p && controls.every(id => {
      const input = document.getElementById(id);
      const value = p[id];
      return ['string', 'number'].includes(typeof value) &&
        Number(value) >= Number(input.min) && Number(value) <= Number(input.max);
    }) && ['square', 'sawtooth'].includes(p.waveType) &&
      Array.isArray(p.laneState) && p.laneState.length === laneState.length &&
      p.laneState.every(l => l && sequence(l.steps, 16, 1)) &&
      sequence(p.bassSteps, 16) && sequence(p.bassAcc, 16, 1) && sequence(p.bassSld, 16, 1) &&
      Array.isArray(p.polyLanes) && p.polyLanes.length === POLY_LANES.length &&
      p.polyLanes.every((l, i) => l && Object.keys(l).every(key => laneFields.has(key)) &&
        l.name === POLY_LANES[i].name && l.color === POLY_LANES[i].color &&
        typeof l.mute === 'boolean' && typeof l.solo === 'boolean' &&
        [3, 5, 7, 9, 11, 13, 15].includes(l.len) && sequence(l.steps, l.len, 1) &&
        Array.isArray(l.scale) && l.scale.length > 0 && l.scale.every(note =>
          Number.isInteger(note) && note >= 0 && note <= 127) &&
        ['pluck', 'fm', 'chord', 'acidhigh', 'perc'].includes(l.sound));
  }

  saveBtn.onclick = () => {
    const patches = getPatches();
    if (!patches) return alert('Cannot read patch storage. No changes saved.');
    const defaultName = sel.value || ('Patch ' + (Object.keys(patches).length + 1));
    const name = prompt('Enter a name for this patch:', defaultName);
    if (!name || !name.trim()) return;
    const cleanName = name.trim();
    if(window.GrooveVoiceState){try{patches[cleanName]={voiceState:window.GrooveVoiceState.capture()};setPatches(patches,cleanName);}catch{alert('Cannot capture current voice state. Nothing saved.');}return;}

    patches[cleanName] = {
      bpm: document.getElementById('bpm').value,
      swing: document.getElementById('swing').value,
      hatChoke: document.getElementById('hatChoke').checked,
      hatGhostVel: document.getElementById('hatGhostVel').value,
      kickAccVel: document.getElementById('kickAccVel').value,
      laneState: laneState.map(l => ({ mute: l.mute, solo: l.solo, steps: [...l.steps] })),
      waveType: document.getElementById('waveType').value,
      cutoff: document.getElementById('cutoff').value,
      res: document.getElementById('res').value,
      drive: document.getElementById('drive').value,
      bassMute: bassMute,
      bassSolo: bassSolo,
      bassSteps: [...bassSteps],
      bassAcc: [...bassAcc],
      bassSld: [...bassSld],
      polyLanes: POLY_LANES.map(p => ({
        name: p.name, sound: p.sound, len: p.len, steps: [...p.steps],
        mute: p.mute, solo: p.solo, color: p.color, scale: [...p.scale]
      }))
    };
    if (!validPatch(patches[cleanName])) return alert('Invalid patch settings. Nothing saved.');
    setPatches(patches, cleanName);
  };

  sel.onchange = () => {
    const name = sel.value;
    if (!name) return;
    const patches = getPatches();
    const p = patches && patches[name];
    if(p&&Object.hasOwn(p,'voiceState')){if(!window.GrooveVoiceState?.apply(p.voiceState)){sel.value='';alert('Cannot load patch. Current settings unchanged.');}return;}
    if (!validPatch(p)) {
      sel.value = '';
      return alert('Cannot load patch. Current settings unchanged.');
    }
    last303Freq = null;

    document.getElementById('bpm').value = p.bpm;
    document.getElementById('bpmVal').textContent = p.bpm;
    document.getElementById('swing').value = p.swing;
    document.getElementById('swingVal').textContent = p.swing + '%';
    document.getElementById('hatChoke').checked = !!p.hatChoke;
    document.getElementById('hatGhostVel').value = p.hatGhostVel;
    document.getElementById('hatGhostVal').textContent = p.hatGhostVel + '%';
    document.getElementById('kickAccVel').value = p.kickAccVel;
    document.getElementById('kickAccVal').textContent = p.kickAccVel + '%';

    p.laneState.forEach((ls, i) => {
      if (laneState[i]) {
        laneState[i].mute = !!ls.mute;
        laneState[i].solo = !!ls.solo;
        laneState[i].steps = [...ls.steps];
      }
    });

    document.getElementById('waveType').value = p.waveType;
    document.getElementById('cutoff').value = p.cutoff;
    document.getElementById('res').value = p.res;
    document.getElementById('drive').value = p.drive;
    bassMute = !!p.bassMute;
    bassSolo = !!p.bassSolo;
    document.getElementById('bassMute').classList.toggle('on', bassMute);
    document.getElementById('bassSolo').classList.toggle('on', bassSolo);
    bassSteps = [...p.bassSteps];
    bassAcc = [...p.bassAcc];
    bassSld = [...p.bassSld];

    p.polyLanes.forEach((pl, i) => {
      const lane = POLY_LANES[i];
      lane.sound = pl.sound;
      lane.len = pl.len;
      lane.mute = pl.mute;
      lane.solo = pl.solo;
      lane.steps = [...pl.steps];
      lane.scale = [...pl.scale];
    });

    if (typeof restartLoop === 'function') restartLoop();
    renderDrums();
    renderBass();
    renderPolyLanes();
    renderMeters();
  };

  delBtn.onclick = () => {
    const name = sel.value;
    if (!name) return;
    if (!confirm('Delete patch "' + name + '"?')) return;
    const patches = getPatches();
    if (!patches) return alert("Cannot read patch storage. Nothing deleted.");
    delete patches[name];
    setPatches(patches);
  };

  refreshDropdown();
})();
