(function () {
  function initKeyMapper() {
    if (document.getElementById('tab-keymap')) return;
    const tabsBar = document.querySelector('.tabs');
    const app = document.querySelector('.app');
    if (!tabsBar || !app) return;

    // 1. Add Tab 6 Button
    const tabBtn = document.createElement('button');
    tabBtn.dataset.tab = 'keymap';
    tabBtn.textContent = '6. Key Mapper';
    tabsBar.appendChild(tabBtn);

    // 2. Create Tab 6 Panel
    const panel = document.createElement('section');
    panel.id = 'tab-keymap';
    panel.className = 'panel hidden';
    panel.innerHTML = `
      <div class="row" style="justify-content:space-between;">
        <div class="row" style="gap:8px;">
          <strong style="font-size:13px;color:#22d3ee;">Custom Keyboard Shortcut & Controller Mapper</strong>
          <label class="control" title="Override default shortcuts with your custom bindings below">
            <input id="kmEnabled" type="checkbox" checked /> Active
          </label>
        </div>
        <div class="row" style="gap:6px;">
          <button id="kmAddBtn" class="primary" style="padding:5px 10px;font-size:12px;">+ Add Key Binding</button>
          <button id="kmLoadDefaultsBtn" style="padding:5px 10px;font-size:12px;">Load Performance Preset</button>
          <button id="kmClearBtn" style="padding:5px 10px;font-size:12px;">Clear All</button>
        </div>
      </div>
      <div class="hint">Click <b>Bind Key</b> on any row and press any computer key (letters, numbers, arrows, Space, F-keys) to map it to any button, trigger, or slider jump in the workstation. Saved automatically!</div>
      <div id="kmList" style="display:flex;flex-direction:column;gap:6px;"></div>
    `;

    const insertAnchor = document.getElementById('djFxStrip') || document.getElementById('webMidiBar') || document.getElementById('patternDock');
    if (insertAnchor) {
      app.insertBefore(panel, insertAnchor);
    } else {
      app.appendChild(panel);
    }

    // Ensure tab switching covers all 6 tabs cleanly
    tabsBar.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-tab]');
      if (!btn) return;
      tabsBar.querySelectorAll('button').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      ['drums', 'acid', 'poly', 'samples', 'chords', 'keymap'].forEach(t => {
        const sec = document.getElementById('tab-' + t);
        if (sec) sec.classList.toggle('hidden', btn.dataset.tab !== t);
      });
    });

    // Complete catalog of bindable actions across all modules
    const ACTIONS = [
      { id: 'playStop', label: 'Transport: Play / Stop' },
      { id: 'tabDrums', label: 'Tab: 1. Drum Grooves' },
      { id: 'tabAcid', label: 'Tab: 2. 303 & Funk Bass' },
      { id: 'tabPoly', label: 'Tab: 3. Multi-Polymeter' },
      { id: 'tabSamples', label: 'Tab: 4. Samples & Vocals' },
      { id: 'tabChords', label: 'Tab: 5. Chord Stabs' },
      { id: 'pad0', label: 'Vocal / Sample Pad 1' },
      { id: 'pad1', label: 'Vocal / Sample Pad 2' },
      { id: 'pad2', label: 'Vocal / Sample Pad 3' },
      { id: 'pad3', label: 'Vocal / Sample Pad 4' },
      { id: 'pat0', label: 'Pattern Slot A (Queue)' },
      { id: 'pat1', label: 'Pattern Slot B (Queue)' },
      { id: 'pat2', label: 'Pattern Slot C (Queue)' },
      { id: 'pat3', label: 'Pattern Slot D (Queue)' },
      { id: 'pat4', label: 'Pattern Slot E (Queue)' },
      { id: 'pat5', label: 'Pattern Slot F (Queue)' },
      { id: 'pat6', label: 'Pattern Slot G (Queue)' },
      { id: 'pat7', label: 'Pattern Slot H (Queue)' },
      { id: 'storePat', label: 'Pattern: Store to Active Slot' },
      { id: 'mutate303', label: '303: Mutate Acid Riff' },
      { id: 'shiftLeft', label: '303: Shift Pattern Left' },
      { id: 'shiftRight', label: '303: Shift Pattern Right' },
      { id: 'octUp', label: '303: +1 Octave' },
      { id: 'octDown', label: '303: -1 Octave' },
      { id: 'cutoffUp', label: '303 Cutoff: +300 Hz' },
      { id: 'cutoffDown', label: '303 Cutoff: -300 Hz' },
      { id: 'resUp', label: '303 Resonance: +2' },
      { id: 'resDown', label: '303 Resonance: -2' },
      { id: 'toggleEcho', label: 'FX: Toggle Dub Echo' },
      { id: 'toggleLfo', label: 'FX: Toggle 303 Filter LFO' },
      { id: 'morphSceneA', label: 'Macro Morpher: Jump to Scene A (0%)' },
      { id: 'morphSceneB', label: 'Macro Morpher: Jump to Scene B (100%)' },
      { id: 'morphStepUp', label: 'Macro Morpher: +15% Toward B' },
      { id: 'morphStepDown', label: 'Macro Morpher: -15% Toward A' },
      { id: 'djFilterLp', label: 'DJ Filter: Sweep Low-Pass (-55)' },
      { id: 'djFilterHp', label: 'DJ Filter: Sweep High-Pass (+55)' },
      { id: 'djFilterCenter', label: 'DJ Filter: Reset Center (0)' },
      { id: 'muteKick', label: 'Drums: Toggle Kick Mute' },
      { id: 'muteSnare', label: 'Drums: Toggle Snare Mute' },
      { id: 'muteHat', label: 'Drums: Toggle Closed Hat Mute' },
      { id: 'muteBass', label: '303 Bass: Toggle Mute' },
      { id: 'recWav', label: 'Master: Start / Stop WAV Recording' }
    ];

    const DEFAULT_BINDINGS = [
      { code: 'Space', keyLabel: 'Space', action: 'playStop' },
      { code: 'KeyQ', keyLabel: 'Q', action: 'pad0' },
      { code: 'KeyW', keyLabel: 'W', action: 'pad1' },
      { code: 'KeyE', keyLabel: 'E', action: 'pad2' },
      { code: 'KeyR', keyLabel: 'R', action: 'pad3' },
      { code: 'KeyA', keyLabel: 'A', action: 'pat0' },
      { code: 'KeyS', keyLabel: 'S', action: 'pat1' },
      { code: 'KeyD', keyLabel: 'D', action: 'pat2' },
      { code: 'KeyF', keyLabel: 'F', action: 'pat3' },
      { code: 'KeyM', keyLabel: 'M', action: 'mutate303' },
      { code: 'ArrowUp', keyLabel: '↑', action: 'cutoffUp' },
      { code: 'ArrowDown', keyLabel: '↓', action: 'cutoffDown' },
      { code: 'ArrowLeft', keyLabel: '←', action: 'shiftLeft' },
      { code: 'ArrowRight', keyLabel: '→', action: 'shiftRight' },
      { code: 'KeyZ', keyLabel: 'Z', action: 'morphSceneA' },
      { code: 'KeyX', keyLabel: 'X', action: 'morphSceneB' }
    ];

    const STORAGE_KEY = 'groove_studio_keymap_v1';
    let bindings = [];
    let listeningIdx = -1;

    function loadBindings() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          bindings = JSON.parse(raw);
          return;
        }
      } catch (e) {}
      bindings = DEFAULT_BINDINGS.map(b => Object.assign({}, b));
    }

    function saveBindings() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(bindings));
      } catch (e) {}
    }

    function nudgeSlider(id, delta) {
      const el = document.getElementById(id);
      if (!el) return;
      const min = Number(el.min) || 0;
      const max = Number(el.max) || 100;
      const next = Math.max(min, Math.min(max, Number(el.value) + delta));
      el.value = next;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }

    function setSliderAbs(id, val) {
      const el = document.getElementById(id);
      if (!el) return;
      el.value = val;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }

    function clickById(id) {
      const el = document.getElementById(id);
      if (el) el.click();
    }

    function switchTab(tabName) {
      const btn = document.querySelector(`.tabs button[data-tab="${tabName}"]`);
      if (btn) btn.click();
    }

    function executeAction(actionId) {
      switch (actionId) {
        case 'playStop': clickById('playBtn'); break;
        case 'tabDrums': switchTab('drums'); break;
        case 'tabAcid': switchTab('acid'); break;
        case 'tabPoly': switchTab('poly'); break;
        case 'tabSamples': switchTab('samples'); break;
        case 'tabChords': switchTab('chords'); break;
        case 'pad0': if (window.fireSamplePad) window.fireSamplePad(0); break;
        case 'pad1': if (window.fireSamplePad) window.fireSamplePad(1); break;
        case 'pad2': if (window.fireSamplePad) window.fireSamplePad(2); break;
        case 'pad3': if (window.fireSamplePad) window.fireSamplePad(3); break;
        case 'pat0': if (window.queuePatternSlot) window.queuePatternSlot(0); break;
        case 'pat1': if (window.queuePatternSlot) window.queuePatternSlot(1); break;
        case 'pat2': if (window.queuePatternSlot) window.queuePatternSlot(2); break;
        case 'pat3': if (window.queuePatternSlot) window.queuePatternSlot(3); break;
        case 'pat4': if (window.queuePatternSlot) window.queuePatternSlot(4); break;
        case 'pat5': if (window.queuePatternSlot) window.queuePatternSlot(5); break;
        case 'pat6': if (window.queuePatternSlot) window.queuePatternSlot(6); break;
        case 'pat7': if (window.queuePatternSlot) window.queuePatternSlot(7); break;
        case 'storePat': clickById('storePatternBtn'); break;
        case 'mutate303': clickById('mutate303Btn'); break;
        case 'shiftLeft': clickById('shift303Left'); break;
        case 'shiftRight': clickById('shift303Right'); break;
        case 'octUp': clickById('oct303Up'); break;
        case 'octDown': clickById('oct303Down'); break;
        case 'cutoffUp': nudgeSlider('cutoff', 300); break;
        case 'cutoffDown': nudgeSlider('cutoff', -300); break;
        case 'resUp': nudgeSlider('res', 2); break;
        case 'resDown': nudgeSlider('res', -2); break;
        case 'toggleEcho': clickById('delayOn'); break;
        case 'toggleLfo': clickById('lfoOn'); break;
        case 'morphSceneA': setSliderAbs('macroCrossfader', 0); break;
        case 'morphSceneB': setSliderAbs('macroCrossfader', 100); break;
        case 'morphStepUp': nudgeSlider('macroCrossfader', 15); break;
        case 'morphStepDown': nudgeSlider('macroCrossfader', -15); break;
        case 'djFilterLp': setSliderAbs('djFilterKnob', -55); break;
        case 'djFilterHp': setSliderAbs('djFilterKnob', 55); break;
        case 'djFilterCenter': clickById('djFilterReset'); break;
        case 'muteKick': if (window.toggleMS) window.toggleMS('d', 'm', 0); break;
        case 'muteSnare': if (window.toggleMS) window.toggleMS('d', 'm', 1); break;
        case 'muteHat': if (window.toggleMS) window.toggleMS('d', 'm', 2); break;
        case 'muteBass': clickById('bassMute'); break;
        case 'recWav': clickById('recWavBtn'); break;
      }
    }

    function formatKeyLabel(e) {
      if (e.code === 'Space') return 'Space';
      if (e.key === 'ArrowUp') return '↑';
      if (e.key === 'ArrowDown') return '↓';
      if (e.key === 'ArrowLeft') return '←';
      if (e.key === 'ArrowRight') return '→';
      if (e.key && e.key.length === 1) return e.key.toUpperCase();
      return e.code || e.key;
    }

    function renderList() {
      const list = document.getElementById('kmList');
      if (!list) return;
      list.innerHTML = bindings.map((b, idx) => {
        const isListening = listeningIdx === idx;
        return `
          <div class="row" style="justify-content:space-between;background:#1f2532;border:1px solid ${isListening ? '#ff6a2b' : '#2c3446'};border-radius:8px;padding:6px 10px;">
            <div class="row" style="gap:10px;flex:1;">
              <button onclick="armKeyBind(${idx})" style="min-width:110px;font-weight:700;background:${isListening ? '#ff6a2b' : '#10141c'};color:${isListening ? '#fff' : '#22d3ee'};border-color:${isListening ? '#ff6a2b' : '#2c3446'};">
                ${isListening ? 'Press any key...' : `[ ${b.keyLabel || 'Unbound'} ]`}
              </button>
              <span style="color:#98a3b8;font-size:12px;">→</span>
              <select onchange="changeBindAction(${idx}, this.value)" style="flex:1;max-width:340px;">
                ${ACTIONS.map(a => `<option value="${a.id}" ${b.action === a.id ? 'selected' : ''}>${a.label}</option>`).join('')}
              </select>
            </div>
            <button onclick="removeKeyBind(${idx})" style="padding:4px 8px;font-size:11px;color:#fca5a5;">Remove</button>
          </div>
        `;
      }).join('');
    }

    window.armKeyBind = (idx) => {
      listeningIdx = listeningIdx === idx ? -1 : idx;
      renderList();
    };

    window.changeBindAction = (idx, actionId) => {
      if (!bindings[idx]) return;
      bindings[idx].action = actionId;
      saveBindings();
    };

    window.removeKeyBind = (idx) => {
      bindings.splice(idx, 1);
      if (listeningIdx === idx) listeningIdx = -1;
      saveBindings();
      renderList();
    };

    document.getElementById('kmAddBtn').onclick = () => {
      bindings.push({ code: '', keyLabel: 'Click to Bind', action: 'pad0' });
      listeningIdx = bindings.length - 1;
      saveBindings();
      renderList();
    };

    document.getElementById('kmLoadDefaultsBtn').onclick = () => {
      bindings = DEFAULT_BINDINGS.map(b => Object.assign({}, b));
      listeningIdx = -1;
      saveBindings();
      renderList();
    };

    document.getElementById('kmClearBtn').onclick = () => {
      bindings = [];
      listeningIdx = -1;
      saveBindings();
      renderList();
    };

    // Capture phase listener so custom bindings cleanly override default shortcuts when active
    window.addEventListener('keydown', (e) => {
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

      if (listeningIdx >= 0 && bindings[listeningIdx]) {
        e.preventDefault();
        e.stopImmediatePropagation();
        bindings[listeningIdx].code = e.code;
        bindings[listeningIdx].keyLabel = formatKeyLabel(e);
        listeningIdx = -1;
        saveBindings();
        renderList();
        return;
      }

      const enabledEl = document.getElementById('kmEnabled');
      if (!enabledEl || !enabledEl.checked) return;
      if (e.repeat && !e.code.startsWith('Arrow')) return;

      const match = bindings.find(b => b.code && b.code === e.code);
      if (match) {
        e.preventDefault();
        e.stopImmediatePropagation();
        executeAction(match.action);
      }
    }, true);

    loadBindings();
    renderList();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initKeyMapper);
  } else {
    initKeyMapper();
  }
})();
