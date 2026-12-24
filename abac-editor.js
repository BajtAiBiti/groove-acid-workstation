(function () {
  function initAbacEditor() {
    if (document.getElementById('abacCustomBar')) return;
    const abacBar = document.getElementById('abacBar');
    if (!abacBar) return;

    const STORAGE_KEY = 'groove_studio_abac_seq_v1';
    const TYPES = ['A', 'B', 'C', 'D'];
    const TYPE_META = {
      A: { name: 'Base', color: '#22d3ee', desc: 'Base groove' },
      B: { name: 'Lift', color: '#a855f7', desc: '+1 Oct tail lift & open hats' },
      C: { name: 'Drop', color: '#f59e0b', desc: 'Kick drop breakdown & snare build' },
      D: { name: 'Fill', color: '#ff6a2b', desc: '16th snare/perc turnaround & 303 climb' }
    };

    const PRESETS = {
      'Classic ABAC ABAD': ['A', 'B', 'A', 'C', 'A', 'B', 'A', 'D'],
      'Club Build (AAAB AAAD)': ['A', 'A', 'A', 'B', 'A', 'A', 'A', 'D'],
      'Dub Tension (AACA AADA)': ['A', 'A', 'C', 'A', 'A', 'A', 'D', 'A'],
      'Peak Roller (ABAB ABCD)': ['A', 'B', 'A', 'B', 'A', 'B', 'C', 'D'],
      'Minimal Loop (AAAA AAAD)': ['A', 'A', 'A', 'A', 'A', 'A', 'A', 'D']
    };

    let seq = ['A', 'B', 'A', 'C', 'A', 'B', 'A', 'D'];

    function loadSeq() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length === 8) seq = parsed;
        }
      } catch (e) {}
    }

    function saveSeq() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(seq));
      } catch (e) {}
    }

    // Add quick preset selector & hint right above #abacBar
    const toolbar = document.createElement('div');
    toolbar.id = 'abacCustomBar';
    toolbar.className = 'row';
    toolbar.style.cssText = 'justify-content:space-between;background:#1f2532;border:1px solid #2c3446;border-radius:8px;padding:6px 10px;';
    toolbar.innerHTML = `
      <div class="row" style="gap:8px;">
        <strong style="font-size:12px;color:#22d3ee;">8-Bar Structure Editor</strong>
        <select id="abacPresetSel" style="padding:3px 7px;font-size:11px;">
          ${Object.keys(PRESETS).map(k => `<option value="${k}">${k}</option>`).join('')}
        </select>
      </div>
      <span class="hint">Click a block to jump • Use dropdown on any bar to switch <b>A</b> (Base) / <b>B</b> (Lift) / <b>C</b> (Drop) / <b>D</b> (Fill)</span>
    `;
    abacBar.parentNode.insertBefore(toolbar, abacBar);

    document.getElementById('abacPresetSel').onchange = (e) => {
      const p = PRESETS[e.target.value];
      if (!p) return;
      seq = [...p];
      saveSeq();
      window.renderAbac();
    };

    window.setAbacBlockType = (idx, val) => {
      seq[idx] = val;
      saveSeq();
      window.renderAbac();
    };

    window.getCustomAbacType = (barIdx) => {
      return seq[barIdx % 8] || 'A';
    };

    // Override renderAbac() so each block is interactive and reflects custom A/B/C/D choices
    window.renderAbac = function () {
      const curBar = typeof bar !== 'undefined' ? bar : 0;
      abacBar.innerHTML = seq.map((type, i) => {
        const meta = TYPE_META[type] || TYPE_META.A;
        const isNow = i === curBar;
        return `
          <div class="blk ${isNow ? 'now' : ''}" style="border-color:${isNow ? meta.color : '#2c3446'};display:flex;flex-direction:column;gap:4px;align-items:center;">
            <div onclick="if(typeof jumpToBar==='function')jumpToBar(${i});else{step=${i}*16;bar=${i};renderAbac();}" style="cursor:pointer;width:100%;" title="Click to jump to Bar ${i + 1}">
              <strong style="color:${meta.color};font-size:14px;">${type}</strong>
              <div style="font-size:10px;color:#98a3b8;">Bar ${i + 1}: ${meta.name}</div>
            </div>
            <select onchange="setAbacBlockType(${i}, this.value)" onclick="event.stopPropagation()" style="padding:1px 4px;font-size:10px;width:100%;text-align:center;">
              ${TYPES.map(t => `<option value="${t}" ${t === type ? 'selected' : ''}>${t} (${TYPE_META[t].name})</option>`).join('')}
            </select>
          </div>
        `;
      }).join('');
    };

    // Hook tick() so Auto ABAC Arrangement uses the custom sequence instead of hardcoded ABAC ABAD
    const origTick = window.tick;
    if (typeof origTick === 'function') {
      window.tick = function () {
        const abacChk = document.getElementById('autoAbac');
        if (abacChk && abacChk.checked && typeof step !== 'undefined' && typeof bar !== 'undefined') {
          const curType = seq[bar % 8] || 'A';
          // Temporarily map bar index to a canonical bar having that type so app.js applies the exact variation
          const canonicalIdx = { A: 0, B: 1, C: 3, D: 7 }[curType] ?? 0;
          const realBar = bar;
          bar = canonicalIdx;
          origTick();
          bar = Math.floor(step / 16);
          if (bar !== realBar) window.renderAbac();
          return;
        }
        origTick();
      };
    }

    loadSeq();
    window.renderAbac();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAbacEditor);
  } else {
    initAbacEditor();
  }
})();
