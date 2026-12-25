(function () {
  function initMorpher() {
    if (document.getElementById('macroMorphBar')) return;
    const app = document.querySelector('.app');
    if (!app) return;

    const bar = document.createElement('div');
    bar.id = 'macroMorphBar';
    bar.style.cssText = 'background:#171b24;border:1px solid #2c3446;border-radius:12px;padding:10px 14px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;';
    bar.innerHTML = `
      <div class="row" style="gap:8px;">
        <strong style="font-size:12px;color:#ff6a2b;">Macro Morpher</strong>
        <button id="snapSceneA" style="padding:4px 9px;font-size:11px;font-weight:700;border-color:#22d3ee;color:#22d3ee;" title="Capture current knob positions as Scene A (Left)">Set Scene A</button>
      </div>
      <div class="row" style="flex:1;min-width:220px;max-width:460px;gap:8px;justify-content:center;">
        <span style="font-size:11px;font-weight:700;color:#22d3ee;">A</span>
        <input id="macroCrossfader" type="range" min="0" max="100" value="0" style="flex:1;accent-color:#ff6a2b;" title="Smoothly morphs 303 Cutoff, Resonance, Drive, Dub Echo, Sidechain, Chord Cutoff, and DJ Filter between Scene A and Scene B" />
        <span style="font-size:11px;font-weight:700;color:#a855f7;">B</span>
        <span id="macroMorphVal" style="font-size:11px;color:#98a3b8;min-width:34px;">0%</span>
      </div>
      <div class="row" style="gap:8px;">
        <button id="snapSceneB" style="padding:4px 9px;font-size:11px;font-weight:700;border-color:#a855f7;color:#a855f7;" title="Capture current knob positions as Scene B (Right)">Set Scene B</button>
        <button id="morphRavePreset" style="padding:4px 8px;font-size:11px;" title="Auto-configure Scene A = Deep/Closed and Scene B = Screaming Acid Peak">Auto Build-Up</button>
      </div>
    `;

    const patternDock = document.getElementById('patternDock');
    if (patternDock) {
      app.insertBefore(bar, patternDock);
    } else {
      app.appendChild(bar);
    }

    // Parameter IDs across core workstation + add-on modules that morph smoothly
    const MORPH_TARGETS = [
      'cutoff',
      'res',
      'drive',
      'hatGhostVel',
      'kickAccVel',
      'dubDelayMix',
      'scDepth',
      'chordCut',
      'chordDec',
      'djFilterKnob'
    ];

    function captureCurrentSnapshot() {
      const snap = {};
      MORPH_TARGETS.forEach(id => {
        const el = document.getElementById(id);
        if (el) snap[id] = Number(el.value);
      });
      return snap;
    }

    // Default Scene A (Deep / Controlled) and Scene B (Wide Open / Acid Peak)
    let sceneA = captureCurrentSnapshot();
    let sceneB = Object.assign({}, sceneA, {
      cutoff: 3400,
      res: 15,
      drive: 4.6,
      hatGhostVel: 68,
      kickAccVel: 100,
      dubDelayMix: 55,
      scDepth: 78,
      chordCut: 2900,
      chordDec: 0.62,
      djFilterKnob: 0
    });

    const fader = document.getElementById('macroCrossfader');
    const valLabel = document.getElementById('macroMorphVal');
    const btnA = document.getElementById('snapSceneA');
    const btnB = document.getElementById('snapSceneB');

    function applyMorph(pct) {
      const t = pct / 100; // 0.0 = Scene A, 1.0 = Scene B
      valLabel.textContent = Math.round(pct) + '%';

      MORPH_TARGETS.forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        const a = sceneA[id] !== undefined ? sceneA[id] : Number(el.value);
        const b = sceneB[id] !== undefined ? sceneB[id] : a;
        const raw = a + (b - a) * t;
        const stepAttr = Number(el.step) || 1;
        const rounded = Math.round(raw / stepAttr) * stepAttr;
        el.value = Number(rounded.toFixed(4));
        el.dispatchEvent(new Event('input', { bubbles: true }));
      });
    }

    fader.oninput = (e) => applyMorph(Number(e.target.value));

    btnA.onclick = () => {
      sceneA = captureCurrentSnapshot();
      fader.value = 0;
      valLabel.textContent = '0%';
      btnA.textContent = 'Scene A Saved!';
      setTimeout(() => { btnA.textContent = 'Set Scene A'; }, 1000);
    };

    btnB.onclick = () => {
      sceneB = captureCurrentSnapshot();
      fader.value = 100;
      valLabel.textContent = '100%';
      btnB.textContent = 'Scene B Saved!';
      setTimeout(() => { btnB.textContent = 'Set Scene B'; }, 1000);
    };

    document.getElementById('morphRavePreset').onclick = () => {
      sceneA = Object.assign(captureCurrentSnapshot(), {
        cutoff: 520,
        res: 6,
        drive: 1.8,
        hatGhostVel: 32,
        dubDelayMix: 15,
        scDepth: 30,
        chordCut: 680,
        chordDec: 0.22,
        djFilterKnob: 0
      });
      sceneB = Object.assign({}, sceneA, {
        cutoff: 3800,
        res: 16,
        drive: 5.0,
        hatGhostVel: 75,
        dubDelayMix: 62,
        scDepth: 85,
        chordCut: 3200,
        chordDec: 0.68,
        djFilterKnob: 0
      });
      fader.value = 0;
      applyMorph(0);
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initMorpher);
  } else {
    initMorpher();
  }
})();
