(function () {
  const app = document.querySelector('.app');
  if (!app) return;

  const dock = document.createElement('div');
  dock.id = 'patternDock';
  dock.style.cssText = 'background:#171b24;border:1px solid #2c3446;border-radius:12px;padding:12px 14px;display:flex;flex-direction:column;gap:8px;';
  dock.innerHTML = `
    <div class="row" style="justify-content:space-between;">
      <div class="row" style="gap:8px;">
        <strong style="font-size:13px;color:#eef2f7;">Live Pattern Sequencer (Scene Slots A–H)</strong>
        <label class="control" title="Automatically advance through active pattern slots every 1 or 2 bars">
          <input id="patChainOn" type="checkbox" /> Auto-Chain
        </label>
        <select id="patChainLen" style="padding:3px 6px;font-size:11px;">
          <option value="16" selected>1 Bar / Slot</option>
          <option value="32">2 Bars / Slot</option>
        </select>
      </div>
      <div class="row" style="gap:6px;">
        <button id="patStoreBtn" class="primary" style="padding:5px 10px;font-size:12px;" title="Save current Drums, 303 & Polymeters into the selected slot">Store to Active Slot</button>
        <button id="patClearBtn" style="padding:5px 9px;font-size:12px;" title="Clear active slot">Clear Slot</button>
      </div>
    </div>
    <div id="patGrid" style="display:grid;grid-template-columns:repeat(8,1fr);gap:6px;"></div>
    <div class="hint" id="patStatus">Click a slot [F1–F8] to swap patterns on the go • Queued swaps lock cleanly on the next bar downbeat</div>
  `;
  app.appendChild(dock);

  const SLOT_NAMES = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  const slots = Array.from({ length: 8 }, (_, i) => ({
    id: i,
    label: SLOT_NAMES[i],
    filled: false,
    data: null
  }));

  let activeIdx = 0;
  let queuedIdx = null, queuedByArranger = false;
  let chainStepCounter = 0, projectRestored=false;

  function captureSnapshot() {
    if(window.GrooveVoiceState)return {voiceState:window.GrooveVoiceState.capture({global:false})};
    return {
      drums: laneState.map(l => [...l.steps]),
      drumVelocity: window.GrooveDrumControls?.snapshot(),
      bassSteps: [...bassSteps],
      bassAcc: [...bassAcc],
      bassSld: [...bassSld],
      wave: document.getElementById('waveType').value,
      cutoff: document.getElementById('cutoff').value,
      res: document.getElementById('res').value,
      drive: document.getElementById('drive').value,
      polys: POLY_LANES.map(p => ({ len: p.len, sound: p.sound, steps: [...p.steps], mute: p.mute }))
    };
  }

  function applySnapshot(snap) {
    if (!snap) return false;
    if(Object.hasOwn(snap,'voiceState'))return window.GrooveVoiceState?.apply(snap.voiceState)===true;
    snap.drums.forEach((st, i) => { if (laneState[i]) laneState[i].steps = [...st]; });
    window.GrooveDrumControls?.restore(snap.drumVelocity);
    for (let i = 0; i < 16; i++) {
      bassSteps[i] = snap.bassSteps[i] || 0;
      bassAcc[i] = snap.bassAcc[i] || 0;
      bassSld[i] = snap.bassSld[i] || 0;
    }
    document.getElementById('waveType').value = snap.wave;
    document.getElementById('cutoff').value = snap.cutoff;
    document.getElementById('res').value = snap.res;
    document.getElementById('drive').value = snap.drive;

    snap.polys.forEach((pl, i) => {
      if (POLY_LANES[i]) {
        POLY_LANES[i].len = pl.len;
        POLY_LANES[i].sound = pl.sound;
        POLY_LANES[i].steps = [...pl.steps];
        POLY_LANES[i].mute = pl.mute;
      }
    });

    if (typeof renderDrums === 'function') renderDrums();
    if (typeof renderBass === 'function') renderBass();
    if (typeof renderPolyLanes === 'function') renderPolyLanes();
    if (typeof renderMeters === 'function') renderMeters();
    return true;
  }

  function renderPatternGrid() {
    const grid = document.getElementById('patGrid');
    if (!grid) return;
    grid.innerHTML = slots.map((sl, i) => {
      const isAct = i === activeIdx;
      const isQue = i === queuedIdx;
      let bg = sl.filled ? '#1f2532' : '#10141c';
      let border = '#2c3446';
      let color = sl.filled ? '#eef2f7' : '#98a3b8';
      if (isAct) { bg = '#ff6a2b'; border = '#ff9a6b'; color = '#fff'; }
      else if (isQue) { bg = '#22d3ee'; border = '#67e8f9'; color = '#091018'; }

      return `
        <button onclick="selectPatternSlot(${i})" data-pattern="${sl.label}" class="pattern-btn ${isAct?'active':''}" style="background:${bg};border:1px solid ${border};color:${color};border-radius:8px;padding:8px 4px;display:flex;flex-direction:column;align-items:center;gap:2px;font-weight:700;">
          <span style="font-size:13px;">${sl.label} <small style="font-size:10px;opacity:0.8;">[F${i + 1}]</small></span>
          <span style="font-size:10px;font-weight:500;">${isQue ? 'NEXT...' : (sl.filled ? 'READY' : 'EMPTY')}</span>
        </button>
      `;
    }).join('');
  }

  window.selectPatternSlot = (idx) => {
    if (!Number.isInteger(idx) || idx < 0 || idx >= 8) return;
    queuedByArranger=false;
    // If stopped, switch immediately; if playing, queue for next bar downbeat
    if (typeof playing !== 'undefined' && playing) {
      if (idx === activeIdx) {
        queuedIdx = null;
      } else {
        queuedIdx = idx;
      }
    } else {
      activeIdx = idx;
      queuedIdx = null;
      if (slots[idx].filled) applySnapshot(slots[idx].data);
    }
    renderPatternGrid();
  };

  // Arranger can recall existing stored slots, never an empty scene. Manual
  // slot selection remains unchanged, so users can still prepare empty slots.
  const storedSlot = idx => Number.isInteger(idx) && idx >= 0 && idx < slots.length && slots[idx].filled && !!slots[idx].data;

  const projectStopped=()=>window.GrooveImportBridge?.canLoad?.()===true&&!window.GrooveSongImport?.ownsTransport?.()&&!window.GrooveOneFile?.ownsTransport?.();
  function portableSnapshot(){
    const items=slots.map((sl,i)=>{
      if(!sl.filled)return null;
      const voice=sl.data?.voiceState;
      if(!voice||voice.global!==null||!window.GrooveVoiceState?.validatePortable?.(voice))throw Error('Scene '+SLOT_NAMES[i]+' is a legacy/unsupported snapshot. Recall and store a supported scene before portable export.');
      return JSON.parse(JSON.stringify(voice));
    });
    return {slots:items,activeIdx,chainOn:!!document.getElementById('patChainOn').checked,chainLen:Number(document.getElementById('patChainLen').value)};
  }
  function validatePortable(p){
    return !!p&&typeof p==='object'&&!Array.isArray(p)&&Object.keys(p).length===4&&['slots','activeIdx','chainOn','chainLen'].every(k=>Object.hasOwn(p,k))&&
      Array.isArray(p.slots)&&p.slots.length===8&&Array.from(p.slots).every(v=>v===null||v?.global===null&&window.GrooveVoiceState?.validatePortable?.(v)===true)&&Number.isInteger(p.activeIdx)&&p.activeIdx>=0&&p.activeIdx<8&&typeof p.chainOn==='boolean'&&[16,32].includes(p.chainLen);
  }
  function replacePortable(p){
    if(!projectStopped()||!validatePortable(p))return false;
    const copy=JSON.parse(JSON.stringify(p));
    for(let i=0;i<8;i++){slots[i].filled=copy.slots[i]!==null;slots[i].data=copy.slots[i]===null?null:{voiceState:copy.slots[i]};}
    activeIdx=copy.activeIdx;queuedIdx=null;queuedByArranger=false;chainStepCounter=0;projectRestored=true;
    document.getElementById('patChainOn').checked=copy.chainOn;document.getElementById('patChainLen').value=String(copy.chainLen);
    renderPatternGrid();document.getElementById('patStatus').textContent='Portable scene bank restored. Current settings are restored separately; no scene was triggered.';return true;
  }
  window.GrooveScenes = Object.freeze({
    portableSnapshot,validatePortable,replacePortable,
    isStored: storedSlot,
    activateLabel(label){const i=SLOT_NAMES.indexOf(label);if(i<0)return false;activeIdx=i;queuedIdx=null;queuedByArranger=false;chainStepCounter=0;renderPatternGrid();return true;},
    selectForArranger(idx) {
      if (!storedSlot(idx)) return false;
      if (typeof playing !== 'undefined' && playing) {queuedIdx = idx;queuedByArranger=true;}
      else {
        activeIdx = idx; queuedIdx = null; queuedByArranger=false; chainStepCounter = 0;
        applySnapshot(slots[idx].data);
      }
      renderPatternGrid();
      return true;
    },
    cancelArrangerQueue(){if(queuedByArranger){queuedIdx=null;queuedByArranger=false;renderPatternGrid();}}
  });

  document.getElementById('patStoreBtn').onclick = () => {
    try{const data=captureSnapshot();slots[activeIdx].data=data;slots[activeIdx].filled=true;}catch(_){document.getElementById('patStatus').textContent='Cannot capture scene; previous slot preserved.';return;}
    document.getElementById('patStatus').textContent = `Stored current groove into Slot ${slots[activeIdx].label} [F${activeIdx + 1}]`;
    renderPatternGrid();
  };

  document.getElementById('patClearBtn').onclick = () => {
    slots[activeIdx].data = null;
    slots[activeIdx].filled = false;
    renderPatternGrid();
  };

  // Seed Slot A with initial pattern once page initializes
  setTimeout(() => {
    if (!projectRestored && !slots[0].filled && typeof laneState !== 'undefined') {
      try{const data=captureSnapshot();slots[0].data=data;slots[0].filled=true;}catch(_){document.getElementById('patStatus').textContent='Initial scene not stored; store explicitly.';return;}
      renderPatternGrid();
    }
  }, 250);

  // Hook into sequencer tick for bar-quantized pattern switching & Auto-Chain
  const origTick = window.tick;
  if (typeof origTick === 'function') {
    window.tick = function () {
      const s16 = step % 16;
      if (s16 === 0) {
        if (queuedIdx !== null) {
          activeIdx = queuedIdx;
          queuedIdx = null;
          queuedByArranger = false;
          chainStepCounter = 0;
          if (slots[activeIdx].filled) applySnapshot(slots[activeIdx].data);
          renderPatternGrid();
        } else if (document.getElementById('patChainOn').checked && !document.getElementById('songModeOn')?.checked) {
          const chainLen = Number(document.getElementById('patChainLen').value) || 16;
          if (chainStepCounter > 0 && chainStepCounter % chainLen === 0) {
            const filledIndices = slots.map((s, i) => s.filled ? i : -1).filter(i => i !== -1);
            if (filledIndices.length > 1) {
              const pos = filledIndices.indexOf(activeIdx);
              const nextIdx = filledIndices[(pos + 1) % filledIndices.length];
              activeIdx = nextIdx;
              if (slots[activeIdx].filled) applySnapshot(slots[activeIdx].data);
              renderPatternGrid();
            }
          }
        }
      }
      chainStepCounter++;
      origTick();
    };
  }

  renderPatternGrid();
})();
