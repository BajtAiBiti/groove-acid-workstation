(function () {
  function initJamPads() {
    if (document.getElementById('tab-jampads')) return;
    const tabsBar = document.querySelector('.tabs');
    const app = document.querySelector('.app');
    if (!tabsBar || !app) return;

    // 1. Add Tab 7 Button
    const tabBtn = document.createElement('button');
    tabBtn.dataset.tab = 'jampads';
    tabBtn.textContent = '7. Jam Pads';
    tabsBar.appendChild(tabBtn);

    // 2. Create Tab 7 Panel
    const panel = document.createElement('section');
    panel.id = 'tab-jampads';
    panel.className = 'panel hidden';
    panel.innerHTML = `
      <div class="row" style="justify-content:space-between;">
        <div class="row" style="gap:8px;">
          <strong style="font-size:13px;color:#ff6a2b;">Live Jam Pad Grid (4×4 Performance Matrix)</strong>
          <span style="font-size:11px;color:#98a3b8;">Click or tap pads live • Hold momentary FX pads for instant build-ups & drops</span>
        </div>
        <div class="row" style="gap:6px;">
          <button id="jpEditModeBtn" style="padding:4px 10px;font-size:11px;font-weight:700;">Customize Pads</button>
          <button id="jpResetBtn" style="padding:4px 9px;font-size:11px;">Reset Grid</button>
        </div>
      </div>
      <div id="jpGrid" style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;"></div>
    `;

    const insertAnchor = document.getElementById('djFxStrip') || document.getElementById('webMidiBar') || document.getElementById('patternDock');
    if (insertAnchor) {
      app.insertBefore(panel, insertAnchor);
    } else {
      app.appendChild(panel);
    }

    // Ensure tab switching covers all 7 tabs cleanly
    tabsBar.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-tab]');
      if (!btn) return;
      tabsBar.querySelectorAll('button').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      ['drums', 'acid', 'poly', 'samples', 'chords', 'keymap', 'jampads'].forEach(t => {
        const sec = document.getElementById('tab-' + t);
        if (sec) sec.classList.toggle('hidden', btn.dataset.tab !== t);
      });
    });

    const PAD_CATALOG = [
      { id: 'pad0', label: 'VOX PAD 1 [Q]', sub: 'Sample / Vocal 1', color: '#ff6a2b', mode: 'trigger' },
      { id: 'pad1', label: 'VOX PAD 2 [W]', sub: 'Sample / Vocal 2', color: '#ff6a2b', mode: 'trigger' },
      { id: 'pad2', label: 'VOX PAD 3 [E]', sub: 'Sample / Vocal 3', color: '#ff6a2b', mode: 'trigger' },
      { id: 'pad3', label: 'VOX PAD 4 [R]', sub: 'Sample / Vocal 4', color: '#ff6a2b', mode: 'trigger' },

      { id: 'holdLp', label: 'HOLD: LP WASH', sub: 'Momentary Low-Pass', color: '#22d3ee', mode: 'hold' },
      { id: 'holdHp', label: 'HOLD: HP RISER', sub: 'Momentary High-Pass', color: '#22d3ee', mode: 'hold' },
      { id: 'holdAcid', label: 'HOLD: ACID SCREAM', sub: 'Max Cutoff + Res', color: '#f59e0b', mode: 'hold' },
      { id: 'holdDub', label: 'HOLD: DUB THROW', sub: 'Momentary Echo Surge', color: '#a855f7', mode: 'hold' },

      { id: 'dropKick', label: 'DROP / MUTE KICK', sub: 'Breakdown Toggle', color: '#ef4444', mode: 'trigger' },
      { id: 'muteHat', label: 'MUTE CLOSED HAT', sub: 'Strip Groove', color: '#ef4444', mode: 'trigger' },
      { id: 'muteBass', label: 'MUTE 303 BASS', sub: 'Drums & Chords Only', color: '#ef4444', mode: 'trigger' },
      { id: 'mutate303', label: 'MUTATE 303 RIFF', sub: 'New Acid Variation', color: '#f59e0b', mode: 'trigger' },

      { id: 'pat0', label: 'SCENE A (BASE)', sub: 'Queue Pattern A', color: '#22c55e', mode: 'trigger' },
      { id: 'pat1', label: 'SCENE B (LIFT)', sub: 'Queue Pattern B', color: '#22c55e', mode: 'trigger' },
      { id: 'pat2', label: 'SCENE C (BREAK)', sub: 'Queue Pattern C', color: '#22c55e', mode: 'trigger' },
      { id: 'pat3', label: 'SCENE D (PEAK)', sub: 'Queue Pattern D', color: '#22c55e', mode: 'trigger' },

      { id: 'morphA', label: 'MORPH → SCENE A', sub: 'Crossfader 0%', color: '#22d3ee', mode: 'trigger' },
      { id: 'morphB', label: 'MORPH → SCENE B', sub: 'Crossfader 100%', color: '#a855f7', mode: 'trigger' },
      { id: 'shiftRight', label: '303 SHIFT →', sub: 'Rotate Riff +1', color: '#f59e0b', mode: 'trigger' },
      { id: 'octUp', label: '303 +1 OCTAVE', sub: 'Pitch Lift', color: '#f59e0b', mode: 'trigger' }
    ];

    const DEFAULT_GRID = [
      'pad0', 'pad1', 'pad2', 'pad3',
      'holdLp', 'holdHp', 'holdAcid', 'holdDub',
      'dropKick', 'muteHat', 'muteBass', 'mutate303',
      'pat0', 'pat1', 'pat2', 'pat3'
    ];

    const STORAGE_KEY = 'groove_studio_jampads_v1';
    let gridSlots = [];
    let editMode = false;
    let savedHoldState = {};

    function loadGrid() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length === 16) {
            gridSlots = parsed;
            return;
          }
        }
      } catch (e) {}
      gridSlots = [...DEFAULT_GRID];
    }

    function saveGrid() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(gridSlots));
      } catch (e) {}
    }

    function setSlider(id, val) {
      const el = document.getElementById(id);
      if (!el) return;
      el.value = val;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }

    function getSlider(id) {
      const el = document.getElementById(id);
      return el ? Number(el.value) : null;
    }

    function pressPad(actionId, padEl) {
      if (padEl) {
        padEl.style.transform = 'scale(0.96)';
        padEl.style.filter = 'brightness(1.35)';
      }

      switch (actionId) {
        case 'pad0': if (window.fireSamplePad) window.fireSamplePad(0); break;
        case 'pad1': if (window.fireSamplePad) window.fireSamplePad(1); break;
        case 'pad2': if (window.fireSamplePad) window.fireSamplePad(2); break;
        case 'pad3': if (window.fireSamplePad) window.fireSamplePad(3); break;
        case 'pat0': if (window.queuePatternSlot) window.queuePatternSlot(0); break;
        case 'pat1': if (window.queuePatternSlot) window.queuePatternSlot(1); break;
        case 'pat2': if (window.queuePatternSlot) window.queuePatternSlot(2); break;
        case 'pat3': if (window.queuePatternSlot) window.queuePatternSlot(3); break;
        case 'dropKick': if (window.toggleMS) window.toggleMS('d', 'm', 0); break;
        case 'muteHat': if (window.toggleMS) window.toggleMS('d', 'm', 2); break;
        case 'muteBass': { const b = document.getElementById('bassMute'); if (b) b.click(); break; }
        case 'mutate303': { const m = document.getElementById('mutate303Btn'); if (m) m.click(); break; }
        case 'morphA': setSlider('macroCrossfader', 0); break;
        case 'morphB': setSlider('macroCrossfader', 100); break;
        case 'shiftRight': { const s = document.getElementById('shift303Right'); if (s) s.click(); break; }
        case 'octUp': { const o = document.getElementById('oct303Up'); if (o) o.click(); break; }

        // Momentary Hold FX
        case 'holdLp':
          savedHoldState.dj = getSlider('djFilterKnob');
          setSlider('djFilterKnob', -65);
          break;
        case 'holdHp':
          savedHoldState.dj = getSlider('djFilterKnob');
          setSlider('djFilterKnob', 65);
          break;
        case 'holdAcid':
          savedHoldState.cut = getSlider('cutoff');
          savedHoldState.res = getSlider('res');
          setSlider('cutoff', 3900);
          setSlider('res', 16);
          break;
        case 'holdDub':
          savedHoldState.mix = getSlider('delayMix');
          const dOn = document.getElementById('delayOn');
          if (dOn && !dOn.checked) {
            savedHoldState.wasOff = true;
            dOn.click();
          }
          setSlider('delayMix', 78);
          break;
      }
    }

    function releasePad(actionId, padEl) {
      if (padEl) {
        padEl.style.transform = '';
        padEl.style.filter = '';
      }

      if (actionId === 'holdLp' || actionId === 'holdHp') {
        setSlider('djFilterKnob', savedHoldState.dj !== null && savedHoldState.dj !== undefined ? savedHoldState.dj : 0);
      } else if (actionId === 'holdAcid') {
        if (savedHoldState.cut !== null && savedHoldState.cut !== undefined) setSlider('cutoff', savedHoldState.cut);
        if (savedHoldState.res !== null && savedHoldState.res !== undefined) setSlider('res', savedHoldState.res);
      } else if (actionId === 'holdDub') {
        if (savedHoldState.mix !== null && savedHoldState.mix !== undefined) setSlider('delayMix', savedHoldState.mix);
        if (savedHoldState.wasOff) {
          const dOn = document.getElementById('delayOn');
          if (dOn && dOn.checked) dOn.click();
          savedHoldState.wasOff = false;
        }
      }
    }

    function renderGrid() {
      const grid = document.getElementById('jpGrid');
      if (!grid) return;

      grid.innerHTML = gridSlots.map((actId, idx) => {
        const meta = PAD_CATALOG.find(p => p.id === actId) || PAD_CATALOG[0];
        if (editMode) {
          return `
            <div style="background:#1f2532;border:1px solid ${meta.color};border-radius:10px;padding:10px;display:flex;flex-direction:column;gap:6px;">
              <span style="font-size:10px;color:#98a3b8;">Pad ${idx + 1}</span>
              <select onchange="changeJamPad(${idx}, this.value)" style="width:100%;font-size:11px;padding:4px;">
                ${PAD_CATALOG.map(opt => `<option value="${opt.id}" ${opt.id === actId ? 'selected' : ''}>${opt.label}</option>`).join('')}
              </select>
            </div>
          `;
        }
        return `
          <button class="jam-pad-btn" data-idx="${idx}" data-act="${meta.id}"
            style="height:68px;border-radius:10px;border:1px solid ${meta.color};background:linear-gradient(180deg, #1f2532 0%, #121620 100%);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:6px;transition:transform 0.06s, filter 0.06s;user-select:none;">
            <span style="font-size:12px;font-weight:800;color:${meta.color};letter-spacing:0.3px;">${meta.label}</span>
            <span style="font-size:10px;color:#98a3b8;">${meta.sub}</span>
          </button>
        `;
      }).join('');

      if (!editMode) {
        grid.querySelectorAll('.jam-pad-btn').forEach(btn => {
          const actId = btn.dataset.act;
          btn.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            btn.setPointerCapture(e.pointerId);
            pressPad(actId, btn);
          });
          btn.addEventListener('pointerup', () => releasePad(actId, btn));
          btn.addEventListener('pointercancel', () => releasePad(actId, btn));
        });
      }
    }

    window.changeJamPad = (idx, actId) => {
      gridSlots[idx] = actId;
      saveGrid();
    };

    const editBtn = document.getElementById('jpEditModeBtn');
    editBtn.onclick = () => {
      editMode = !editMode;
      editBtn.textContent = editMode ? 'Done Editing' : 'Customize Pads';
      editBtn.style.background = editMode ? '#22c55e' : '#1f2532';
      editBtn.style.color = editMode ? '#091018' : '#eef2f7';
      renderGrid();
    };

    document.getElementById('jpResetBtn').onclick = () => {
      gridSlots = [...DEFAULT_GRID];
      saveGrid();
      renderGrid();
    };

    loadGrid();
    renderGrid();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initJamPads);
  } else {
    initJamPads();
  }
})();
