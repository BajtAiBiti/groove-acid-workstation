// setlist.js — Live Setlist Snapshot Manager with Smooth BPM Ramp Transitions
// Drop into Netlify folder and include <script src="setlist.js"></script> at the bottom of index.html

(function () {
  if (window.__setlistManagerLoaded) return;
  window.__setlistManagerLoaded = true;

  const STORAGE_KEY = 'groove_workstation_setlist_v1';
  let snapshots = [];
  let activeSnapshotId = null;
  let rampRafId = null;
  let rampSeconds = 4; // 0 = Instant, 2, 4, 8 seconds smooth BPM glide

  function loadFromStorage() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) snapshots = parsed;
      }
    } catch (_) {
      snapshots = [];
    }
  }

  function saveToStorage() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshots));
    } catch (_) {}
  }

  function getBpmInput() {
    return document.querySelector('#bpm, #bpm-input, [data-param="bpm"], input[name="bpm"]');
  }

  function getCurrentBPM() {
    const el = getBpmInput();
    if (el && Number(el.value) > 20) return Number(el.value);
    if (typeof window.bpm === 'number' && window.bpm > 20) return window.bpm;
    if (window.state && typeof window.state.bpm === 'number' && window.state.bpm > 20) return window.state.bpm;
    return 128;
  }

  function setWorkstationBPM(newBpm) {
    const rounded = Math.round(newBpm * 10) / 10;
    const el = getBpmInput();
    if (el) {
      el.value = Math.round(rounded);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
    if (typeof window.bpm === 'number') window.bpm = Math.round(rounded);
    if (window.state && typeof window.state.bpm === 'number') window.state.bpm = Math.round(rounded);
  }

  // Smoothly interpolates BPM from current tempo to target BPM over `durationSec`
  function rampBPMTo(targetBpm, durationSec, onComplete) {
    if (rampRafId) {
      cancelAnimationFrame(rampRafId);
      rampRafId = null;
    }

    const startBpm = getCurrentBPM();
    const diff = targetBpm - startBpm;

    if (durationSec <= 0 || Math.abs(diff) < 0.5) {
      setWorkstationBPM(targetBpm);
      if (onComplete) onComplete();
      return;
    }

    const startTime = performance.now();
    const durationMs = durationSec * 1000;
    const statusEl = document.getElementById('setlist-ramp-status');

    function step(now) {
      const t = Math.min(1, (now - startTime) / durationMs);
      // Smooth cosine ease-in-out curve for natural DJ tempo riding
      const eased = 0.5 - 0.5 * Math.cos(t * Math.PI);
      const current = startBpm + diff * eased;
      setWorkstationBPM(current);

      if (statusEl) {
        statusEl.textContent = `RAMPING: ${Math.round(current)} -> ${Math.round(targetBpm)} BPM`;
        statusEl.classList.add('is-ramping');
      }

      if (t < 1) {
        rampRafId = requestAnimationFrame(step);
      } else {
        rampRafId = null;
        setWorkstationBPM(targetBpm);
        if (statusEl) {
          statusEl.textContent = `LOCKED: ${Math.round(targetBpm)} BPM`;
          statusEl.classList.remove('is-ramping');
        }
        if (onComplete) onComplete();
      }
    }

    rampRafId = requestAnimationFrame(step);
  }

  // Never write mirrored controls or guess what an old position-based key
  // referred to. Stable keys follow actual instrument/lane identity.
  function snapshotControlKey(el) {
    if (el.id === 'setlist-name-input' || el.closest('#v2-command-center,#mobile-live-console,#drumVoiceEditor,#song-inspection,#ga-import-panel,#ga-match-panel,#ga-drum-blocks,#v3-tutorial-dialog,#v4-sound-library,#ga-library-panel,#ga-project-panel')) return null;
    const explicit = el.id || el.name || el.getAttribute('data-param');
    if (explicit) return /^ctrl_\d+$/.test(explicit) ? null : explicit;
    const lane = el.closest('.deuclid-row'), ctrl = el.dataset?.ctrl;
    if (lane && /^\d+$/.test(lane.dataset.laneIdx) && ['pulses','rot','fill'].includes(ctrl)) return 'euclid:' + lane.dataset.laneIdx + ':' + ctrl;
    const pitch = el.getAttribute('oninput')?.match(/updateSampleParam\(\s*(\d+)\s*,\s*['"]pitch['"]/);
    if (pitch) return 'sample:' + pitch[1] + ':pitch';
    const poly = el.getAttribute('onchange')?.match(/changePoly(Len|Sound)\((\d+)\s*,/);
    if (poly) return 'poly:' + poly[2] + ':' + poly[1];
    const head = el.matches('.drum-model-sel') && el.closest('.lane-head');
    const label = head && head.querySelector('span')?.textContent?.trim();
    if (label) return 'drum-model:' + label;
    return null;
  }
  const snapshotControls = () => Array.from(document.querySelectorAll('input[type="range"], input[type="number"], select'));

  // Captures all controls (sliders, selects, active pattern bank, URL hash if share-url.js exists)
  function captureSnapshot(customName) {
    let voiceState=null;try{voiceState=window.GrooveVoiceState?.capture()??null;}catch{alert('Cannot capture current voice state. Nothing saved.');return null;}
    const controls = Object.create(null);
    if(!voiceState)for (const el of snapshotControls()) {
      const key = snapshotControlKey(el);
      if (key) controls[key] = el.value;
    }

    // Detect active A–H pattern button if patterns.js is loaded
    let activePatternLabel = null;
    const activePatBtn = document.querySelector(
      '.pattern-btn.active, .pat-btn.active, [data-pattern].active, [data-pat].selected'
    );
    if (activePatBtn) {
      activePatternLabel =
        activePatBtn.getAttribute('data-pattern') ||
        activePatBtn.getAttribute('data-pat') ||
        activePatBtn.textContent.trim();
    }

    // Also capture deep state arrays if exposed by core modules
    let deepState = null;
    try {
      if (!voiceState && window.state && typeof window.state === 'object') {
        deepState = JSON.parse(JSON.stringify(window.state));
      }
    } catch (_) {}

    const bpm = Math.round(getCurrentBPM());
    const indexNum = snapshots.length + 1;
    const name = (customName && customName.trim()) || `Track ${String(indexNum).padStart(2, '0')}`;

    const snap = {
      id: 'snap_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      name,
      bpm,
      pattern: activePatternLabel,
      hash:voiceState?'':(window.location.hash||''),
      controlsVersion:voiceState?3:2,controls,deepState:voiceState?null:deepState,...(voiceState?{voiceState}:{})
    };

    snapshots.push(snap);
    activeSnapshotId = snap.id;
    saveToStorage();
    renderList();
    return snap;
  }

  function recallSnapshot(id) {
    const snap = snapshots.find((s) => s.id === id);
    if (!snap) return;
    if(snap.portableUnavailable){alert('Legacy setlist entry restored as metadata only. Store a new supported snapshot to recall it.');return;}
    if(Object.hasOwn(snap,'voiceState')){if(!window.GrooveVoiceState?.apply(snap.voiceState,{skipTempo:true})){alert('Cannot load snapshot. Current settings unchanged.');return;}if(snap.pattern)window.GrooveScenes?.activateLabel?.(snap.pattern);activeSnapshotId=snap.id;renderList();if(typeof snap.bpm==='number'&&snap.bpm>20)rampBPMTo(snap.bpm,rampSeconds);return;}
    activeSnapshotId = snap.id;
    renderList();

    // 1. Switch A–H pattern bank if recorded
    if (snap.pattern) {
      const patBtns = document.querySelectorAll('.pattern-btn, .pat-btn, [data-pattern], [data-pat]');
      for (const btn of patBtns) {
        const val = btn.getAttribute('data-pattern') || btn.getAttribute('data-pat') || btn.textContent.trim();
        if (val === snap.pattern) {
          btn.click();
          break;
        }
      }
    }

    // 2. Restore URL hash state if share-url.js hash was captured
    if (snap.hash && snap.hash.length > 1 && window.location.hash !== snap.hash) {
      try {
        window.location.hash = snap.hash;
        window.dispatchEvent(new HashChangeEvent('hashchange'));
      } catch (_) {}
    }

    // 3. Restore all sliders & selects (except BPM, which glides smoothly via rampBPMTo)
    const bpmEl = getBpmInput();
    const compat = document.getElementById('setlist-compat-status');
    const olderPositions = snap.controls && Object.keys(snap.controls).some(key => /^ctrl_\d+$/.test(key));
    if (compat) compat.textContent = olderPositions ? 'Older position-based controls were not reapplied; your saved data is preserved.' : '';
    if (snap.controls && typeof snap.controls === 'object') {
      // A preset/control change can rebuild DOM nodes mid-recall. Re-resolve
      // the original stable keys before writing a disconnected node.
      const keys = [...new Set(snapshotControls().map(snapshotControlKey).filter(Boolean))];
      for (const key of keys) {
        if (!Object.hasOwn(snap.controls, key)) continue;
        const el = snapshotControls().find(candidate => snapshotControlKey(candidate) === key);
        if (!el || el === bpmEl) continue;
        const nextVal = snap.controls[key];
        if (!['string','number'].includes(typeof nextVal)) continue;
        if (String(el.value) !== String(nextVal)) {
          el.value = nextVal;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          if (el.isConnected) el.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
    }

    // 4. Smoothly glide BPM to snapshot tempo
    if (typeof snap.bpm === 'number' && snap.bpm > 20) {
      rampBPMTo(snap.bpm, rampSeconds);
    }
  }

  function deleteSnapshot(id) {
    snapshots = snapshots.filter((s) => s.id !== id);
    if (activeSnapshotId === id) activeSnapshotId = null;
    saveToStorage();
    renderList();
  }

  function exportSetlistJSON() {
    const blob = new Blob([JSON.stringify(snapshots, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'workstation-setlist.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function injectStyles() {
    if (document.getElementById('setlist-manager-styles')) return;
    const style = document.createElement('style');
    style.id = 'setlist-manager-styles';
    style.textContent = `
      .setlist-panel {
        background: linear-gradient(145deg, rgba(18, 20, 30, 0.96), rgba(10, 11, 18, 0.98));
        border: 1px solid rgba(245, 158, 11, 0.42);
        border-radius: 10px;
        padding: 12px 14px;
        margin: 10px 0;
        color: #f8fafc;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        box-shadow: 0 6px 22px rgba(0, 0, 0, 0.35);
      }
      .setlist-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 10px;
        gap: 8px;
        flex-wrap: wrap;
      }
      .setlist-title {
        font-size: 12px;
        font-weight: 800;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: #fbbf24;
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .setlist-status {
        font-size: 10px;
        padding: 2px 7px;
        border-radius: 4px;
        background: rgba(245, 158, 11, 0.16);
        border: 1px solid rgba(251, 191, 36, 0.38);
        color: #fde68a;
      }
      .setlist-status.is-ramping {
        background: #f59e0b;
        color: #090a0f;
        font-weight: 900;
        box-shadow: 0 0 12px rgba(245, 158, 11, 0.65);
      }
      .setlist-controls {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
        margin-bottom: 10px;
      }
      .setlist-input {
        background: #0f172a;
        color: #f8fafc;
        border: 1px solid rgba(251, 191, 36, 0.35);
        border-radius: 6px;
        padding: 5px 9px;
        font-size: 11px;
        font-family: inherit;
        min-width: 150px;
        flex: 1;
      }
      .setlist-ramp-group {
        display: flex;
        align-items: center;
        gap: 4px;
        background: rgba(255, 255, 255, 0.04);
        padding: 3px 6px;
        border-radius: 6px;
        border: 1px solid rgba(255, 255, 255, 0.08);
        font-size: 10px;
        color: #94a3b8;
      }
      .setlist-ramp-btn {
        background: transparent;
        color: #cbd5e1;
        border: 1px solid transparent;
        border-radius: 4px;
        padding: 2px 6px;
        font-size: 10px;
        font-weight: 700;
        cursor: pointer;
      }
      .setlist-ramp-btn.is-active {
        background: rgba(251, 191, 36, 0.22);
        color: #fde047;
        border-color: #fbbf24;
      }
      .setlist-save-btn {
        background: linear-gradient(135deg, #f59e0b, #d97706);
        color: #090a0f;
        border: none;
        border-radius: 6px;
        padding: 6px 11px;
        font-size: 11px;
        font-weight: 800;
        cursor: pointer;
      }
      .setlist-save-btn:hover {
        filter: brightness(1.1);
      }
      .setlist-export-btn {
        background: rgba(255, 255, 255, 0.06);
        color: #cbd5e1;
        border: 1px solid rgba(255, 255, 255, 0.14);
        border-radius: 6px;
        padding: 5px 9px;
        font-size: 10px;
        font-weight: 700;
        cursor: pointer;
      }
      .setlist-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(175px, 1fr));
        gap: 8px;
      }
      .setlist-empty {
        font-size: 11px;
        color: #64748b;
        padding: 8px 4px;
      }
      .setlist-card {
        background: rgba(255, 255, 255, 0.035);
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 8px;
        padding: 8px 10px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        cursor: pointer;
        transition: all 0.12s ease;
      }
      .setlist-card:hover {
        border-color: rgba(251, 191, 36, 0.6);
        background: rgba(251, 191, 36, 0.08);
      }
      .setlist-card.is-current {
        border-color: #fbbf24;
        background: rgba(245, 158, 11, 0.18);
        box-shadow: 0 0 14px rgba(245, 158, 11, 0.25);
      }
      .setlist-card-info {
        overflow: hidden;
      }
      .setlist-card-name {
        font-size: 12px;
        font-weight: 800;
        color: #fef3c7;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .setlist-card-meta {
        font-size: 10px;
        color: #94a3b8;
        margin-top: 2px;
      }
      .setlist-del-btn {
        background: transparent;
        color: #94a3b8;
        border: none;
        font-size: 13px;
        font-weight: 800;
        cursor: pointer;
        padding: 2px 5px;
        border-radius: 4px;
      }
      .setlist-del-btn:hover {
        color: #f87171;
        background: rgba(248, 113, 113, 0.15);
      }
    `;
    document.head.appendChild(style);
  }

  function renderList() {
    const grid = document.getElementById('setlist-cards-grid');
    if (!grid) return;

    if (snapshots.length === 0) {
      grid.innerHTML = `<div class="setlist-empty">No setlist snapshots yet. Dial in a groove and click "+ SNAPSHOT".</div>`;
      return;
    }

    grid.innerHTML = snapshots
      .map((s, i) => {
        const isCurrent = s.id === activeSnapshotId;
        const scopeBadge=s.portableUnavailable?' • Metadata only, cannot recall':s.voiceState?' • Voice & pattern only':'';
        const patBadge = s.pattern ? ` • PAT ${s.pattern}` : '';
        return `
          <div class="setlist-card ${isCurrent ? 'is-current' : ''}" data-snap-id="${s.id}" title="Click to load & ramp BPM">
            <div class="setlist-card-info">
              <div class="setlist-card-name">${i + 1}. ${escapeHtml(s.name)}</div>
              <div class="setlist-card-meta">${s.bpm} BPM${patBadge}${scopeBadge}</div>
            </div>
            <button type="button" class="setlist-del-btn" data-del-id="${s.id}" title="Remove snapshot">×</button>
          </div>
        `;
      })
      .join('');

    grid.querySelectorAll('.setlist-card').forEach((card) => {
      card.addEventListener('click', (e) => {
        if (e.target && e.target.hasAttribute('data-del-id')) return;
        recallSnapshot(card.getAttribute('data-snap-id'));
      });
    });

    grid.querySelectorAll('[data-del-id]').forEach((delBtn) => {
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        deleteSnapshot(delBtn.getAttribute('data-del-id'));
      });
    });
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[ch]));
  }

  function mountUI() {
    if (document.getElementById('setlist-manager-panel')) return;

    const panel = document.createElement('div');
    panel.id = 'setlist-manager-panel';
    panel.className = 'setlist-panel';
    panel.innerHTML = `
      <div class="setlist-header">
        <div class="setlist-title">
          <span>Live Setlist & Snapshot Manager</span>
          <span class="setlist-status" id="setlist-ramp-status">READY</span>
        </div>
        <div class="setlist-ramp-group" title="Smooth BPM Glide Duration">
          <span>BPM RAMP:</span>
          <button type="button" class="setlist-ramp-btn" data-ramp="0">0s</button>
          <button type="button" class="setlist-ramp-btn" data-ramp="2">2s</button>
          <button type="button" class="setlist-ramp-btn is-active" data-ramp="4">4s</button>
          <button type="button" class="setlist-ramp-btn" data-ramp="8">8s</button>
        </div>
      </div>
      <div class="setlist-controls">
        <input type="text" class="setlist-input" id="setlist-name-input" placeholder="Track / Scene name (e.g. Acid Opener)...">
        <button type="button" class="setlist-save-btn" id="setlist-save-btn">+ SNAPSHOT</button>
        <button type="button" class="setlist-export-btn" id="setlist-export-btn" title="Download Setlist JSON">EXPORT</button>
      </div>
      <p class="hint" id="setlist-compat-status" role="status"></p>
      <div class="setlist-grid" id="setlist-cards-grid"></div>
    `;

    const anchor =
      document.querySelector('#fx-rack, .fx-rack, .mixer-panel, #mixer-panel, .controls-wrap, main') ||
      document.body;
    anchor.appendChild(panel);

    // Ramp duration selector
    panel.querySelectorAll('[data-ramp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        rampSeconds = Number(btn.getAttribute('data-ramp')) || 0;
        panel.querySelectorAll('[data-ramp]').forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
      });
    });

    // Save snapshot button + Enter key support
    const nameInput = panel.querySelector('#setlist-name-input');
    const saveBtn = panel.querySelector('#setlist-save-btn');
    const doSave = () => {
      captureSnapshot(nameInput.value);
      nameInput.value = '';
    };
    saveBtn.addEventListener('click', doSave);
    nameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        doSave();
      }
    });

    panel.querySelector('#setlist-export-btn').addEventListener('click', exportSetlistJSON);

    renderList();
  }

  function init() {
    loadFromStorage();
    injectStyles();
    mountUI();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }


  const projectStopped=()=>window.GrooveImportBridge?.canLoad?.()===true&&!window.GrooveSongImport?.ownsTransport?.()&&!window.GrooveOneFile?.ownsTransport?.()&&!rampRafId;
  const idValid=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(x);
  function validatePortable(p){
    if(!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).length!==3||!['entries','activeId','rampSeconds'].every(k=>Object.hasOwn(p,k))||!Array.isArray(p.entries)||p.entries.length>128||![0,2,4,8].includes(p.rampSeconds))return false;
    const seen=new Set();
    for(const e of p.entries){
      if(!e||typeof e!=='object'||Array.isArray(e)||Object.keys(e).length!==5||!['id','name','bpm','pattern','voiceState'].every(k=>Object.hasOwn(e,k))||!idValid(e.id)||seen.has(e.id)||typeof e.name!=='string'||e.name.length<1||e.name.length>120||!Number.isFinite(e.bpm)||e.bpm<20||e.bpm>300||!(e.pattern===null||typeof e.pattern==='string'&&/^[A-H]$/.test(e.pattern))||!(e.voiceState===null||e.voiceState?.global!==null&&window.GrooveVoiceState?.validatePortable?.(e.voiceState)===true))return false;
      if(e.voiceState&&Math.round(e.voiceState.global.bpm)!==Math.round(e.bpm))return false;
      seen.add(e.id);
    }
    return p.activeId===null||seen.has(p.activeId);
  }
  function portableSnapshot(){
    if(snapshots.length>128)throw Error('Setlist exceeds 128 entries; reduce it before portable export.');
    const entries=snapshots.map((s,i)=>{
      if(!idValid(s.id)||typeof s.name!=='string'||s.name.length<1||s.name.length>120||!Number.isFinite(s.bpm)||s.bpm<20||s.bpm>300)throw Error('Setlist entry '+(i+1)+' metadata is outside portable bounds.');
      if(s.voiceState&&(s.voiceState.global===null||!window.GrooveVoiceState?.validatePortable?.(s.voiceState)))throw Error('Setlist entry '+(i+1)+' has unsupported voice state.');
      return {id:s.id,name:s.name,bpm:s.bpm,pattern:typeof s.pattern==='string'&&/^[A-H]$/.test(s.pattern)?s.pattern:null,voiceState:s.voiceState?JSON.parse(JSON.stringify(s.voiceState)):null};
    });
    const result={entries,activeId:entries.some(e=>e.id===activeSnapshotId)?activeSnapshotId:null,rampSeconds};
    if(!validatePortable(result))throw Error('Setlist metadata is outside portable project bounds.');
    return result;
  }
  function replacePortable(p){
    if(!projectStopped()||!validatePortable(p))return false;
    const copy=JSON.parse(JSON.stringify(p));snapshots=copy.entries.map(e=>({id:e.id,name:e.name,bpm:e.bpm,pattern:e.pattern,hash:'',controlsVersion:3,controls:{},deepState:null,...(e.voiceState?{voiceState:e.voiceState}:{portableUnavailable:true})}));
    activeSnapshotId=copy.activeId;rampSeconds=copy.rampSeconds;
    document.querySelectorAll('.setlist-ramp-btn').forEach(b=>b.classList.toggle('is-active',Number(b.getAttribute('data-ramp'))===rampSeconds));
    saveToStorage();renderList();return true;
  }
  window.SetlistManager = {
    portableSnapshot,validatePortable,replacePortable,isRamping:()=>!!rampRafId,
    capture: captureSnapshot,
    recall: recallSnapshot,
    rampBPM: rampBPMTo,
    getSnapshots: () => snapshots.slice()
  };
})();
