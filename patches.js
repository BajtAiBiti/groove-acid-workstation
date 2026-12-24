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
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    } catch (e) {
      return {};
    }
  }

  function setPatches(obj) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(obj));
  }

  function refreshDropdown(selectedName = '') {
    const patches = getPatches();
    const names = Object.keys(patches);
    sel.innerHTML = '<option value="">-- User Patches (' + names.length + ') --</option>' +
      names.map(n => `<option value="${n.replace(/"/g, '&quot;')}" ${n === selectedName ? 'selected' : ''}>${n}</option>`).join('');
  }

  saveBtn.onclick = () => {
    const defaultName = sel.value || ('Patch ' + (Object.keys(getPatches()).length + 1));
    const name = prompt('Enter a name for this patch:', defaultName);
    if (!name || !name.trim()) return;
    const cleanName = name.trim();

    const patches = getPatches();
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
    setPatches(patches);
    refreshDropdown(cleanName);
  };

  sel.onchange = () => {
    const name = sel.value;
    if (!name) return;
    const p = getPatches()[name];
    if (!p) return;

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
      if (POLY_LANES[i]) Object.assign(POLY_LANES[i], pl, { steps: [...pl.steps], scale: [...pl.scale] });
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
    delete patches[name];
    setPatches(patches);
    refreshDropdown();
  };

  refreshDropdown();
})();
