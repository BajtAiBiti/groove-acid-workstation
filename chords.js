(function () {
  function initChords() {
    if (document.getElementById('tab-chords')) return;
    const tabsBar = document.querySelector('.tabs');
    const app = document.querySelector('.app');
    if (!tabsBar || !app) return;

    // 1. Add Tab 5 Button
    const tabBtn = document.createElement('button');
    tabBtn.dataset.tab = 'chords';
    tabBtn.textContent = '5. Chord Stabs';
    tabsBar.appendChild(tabBtn);

    // 2. Create Tab 5 Panel
    const panel = document.createElement('section');
    panel.id = 'tab-chords';
    panel.className = 'panel hidden';
    panel.innerHTML = `
      <div class="row" style="justify-content:space-between;">
        <div class="row" style="gap:10px;">
          <label class="control">Progression
            <select id="chordProg">
              <option value="dubMinor">Basic Channel Dub (Cm9 - Fm9 - Cm9 - Gm9)</option>
              <option value="deepHouse">Classic Deep House (Cm9 - Abmaj7 - Fm9 - G7alt)</option>
              <option value="detroit">Detroit String Pad (Fm9 - Dbmaj9 - Bbm9 - Cm9)</option>
              <option value="french">French Filter Disco (Fm7 - Bb7 - Ebmaj7 - Cm7)</option>
              <option value="hypnotic">Hypnotic 1-Chord Dub (Cm9 Pedal)</option>
            </select>
          </label>
          <label class="control">Voicing
            <select id="chordVoice">
              <option value="dubStab">Dub Techno Filter Stab</option>
              <option value="junoPad">Warm Juno-106 Pad</option>
              <option value="rhodes">Deep House Electric Keys</option>
            </select>
          </label>
          <label class="control">Cutoff <input id="chordCut" type="range" min="250" max="3800" value="1250" style="width:85px;" /></label>
          <label class="control">Decay <input id="chordDec" type="range" min="0.12" max="0.85" step="0.03" value="0.34" style="width:80px;" /></label>
          <label class="control">Vol <input id="chordVol" type="range" min="0" max="130" value="75" style="width:75px;" /></label>
          <div class="ms">
            <button id="chordMute" class="mute">M</button>
            <button id="chordSolo" class="solo">S</button>
          </div>
        </div>
        <div class="row" style="gap:6px;">
          <span style="font-size:11px;color:#98a3b8;">Active Bar Chord:</span>
          <strong id="activeChordName" style="color:#a855f7;font-size:12px;min-width:56px;">Cm9</strong>
        </div>
      </div>
      <div class="hint">4-Bar Chord Progression automatically follows your ABAC bars • Click steps below to gate rhythmic stabs</div>
      <div id="chordGrid" class="steps"></div>
    `;

    const insertAnchor = document.getElementById('djFxStrip') || document.getElementById('patternDock');
    if (insertAnchor) {
      app.insertBefore(panel, insertAnchor);
    } else {
      app.appendChild(panel);
    }

    // Ensure tab switching covers all 5 tabs cleanly
    tabsBar.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-tab]');
      if (!btn) return;
      tabsBar.querySelectorAll('button').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      ['drums', 'acid', 'poly', 'samples', 'chords'].forEach(t => {
        const sec = document.getElementById('tab-' + t);
        if (sec) sec.classList.toggle('hidden', btn.dataset.tab !== t);
      });
    });

    const PROGRESSIONS = {
      dubMinor: [
        { name: 'Cm9', notes: [48, 55, 58, 62, 63] },
        { name: 'Fm9', notes: [53, 60, 63, 67, 68] },
        { name: 'Cm9', notes: [48, 55, 58, 62, 63] },
        { name: 'Gm9', notes: [55, 62, 65, 69, 70] }
      ],
      deepHouse: [
        { name: 'Cm9', notes: [48, 55, 58, 62, 63] },
        { name: 'Abmaj7', notes: [44, 51, 55, 60, 63] },
        { name: 'Fm9', notes: [53, 60, 63, 67, 68] },
        { name: 'G7#9', notes: [43, 50, 53, 59, 63] }
      ],
      detroit: [
        { name: 'Fm9', notes: [53, 60, 63, 67, 68] },
        { name: 'Dbmaj9', notes: [49, 56, 60, 63, 65] },
        { name: 'Bbm9', notes: [46, 53, 56, 60, 61] },
        { name: 'Cm9', notes: [48, 55, 58, 62, 63] }
      ],
      french: [
        { name: 'Fm7', notes: [53, 60, 63, 68] },
        { name: 'Bb7', notes: [46, 53, 56, 62] },
        { name: 'Ebmaj7', notes: [51, 58, 62, 67] },
        { name: 'Cm7', notes: [48, 55, 58, 63] }
      ],
      hypnotic: [
        { name: 'Cm9', notes: [48, 55, 58, 62, 63] },
        { name: 'Cm9', notes: [48, 55, 58, 62, 63] },
        { name: 'Cm9', notes: [48, 55, 58, 62, 63] },
        { name: 'Cm9 (Lift)', notes: [60, 63, 67, 70, 74] }
      ]
    };

    // Classic syncopated dub/house chord stab rhythm
    let chordSteps = [0,0,1,0, 0,0,0,1, 0,0,1,0, 0,0,0,0];
    let chordMute = false;
    let chordSolo = false;

    function isChordAudible() {
      if (chordSolo) return true;
      if (typeof anyTrackSolo === 'function' && anyTrackSolo()) return false;
      return !chordMute;
    }

    function playChordStab(t, chordObj) {
      if (typeof ctx === 'undefined' || !ctx || typeof masterGain === 'undefined' || !masterGain) return;
      const voicing = document.getElementById('chordVoice').value;
      const baseCut = Number(document.getElementById('chordCut').value);
      const decay = Number(document.getElementById('chordDec').value);
      const vol = (Number(document.getElementById('chordVol').value) / 100) * 0.14;

      chordObj.notes.forEach((midi, idx) => {
        const freq = 440 * Math.pow(2, (midi - 69) / 12);
        const o = ctx.createOscillator();
        const f = ctx.createBiquadFilter();
        const g = ctx.createGain();

        if (voicing === 'dubStab') {
          o.type = 'sawtooth';
          o.detune.value = (idx - 2) * 5;
          f.type = 'lowpass';
          f.frequency.setValueAtTime(Math.min(5200, baseCut * 2.1), t);
          f.frequency.exponentialRampToValueAtTime(Math.max(160, baseCut * 0.35), t + decay);
          f.Q.value = 3.8;
          g.gain.setValueAtTime(0.001, t);
          g.gain.linearRampToValueAtTime(vol, t + 0.008);
          g.gain.exponentialRampToValueAtTime(0.001, t + decay);
        } else if (voicing === 'junoPad') {
          o.type = idx % 2 === 0 ? 'sawtooth' : 'square';
          o.detune.value = (idx - 2) * 8;
          f.type = 'lowpass';
          f.frequency.setValueAtTime(baseCut * 0.85, t);
          f.frequency.exponentialRampToValueAtTime(Math.max(220, baseCut * 1.35), t + decay * 0.6);
          f.Q.value = 1.6;
          g.gain.setValueAtTime(0.001, t);
          g.gain.linearRampToValueAtTime(vol * 0.8, t + 0.045);
          g.gain.exponentialRampToValueAtTime(0.001, t + decay * 1.35);
        } else {
          // Rhodes-style electric keys
          o.type = 'triangle';
          o.detune.value = (idx - 2) * 3;
          f.type = 'lowpass';
          f.frequency.setValueAtTime(baseCut * 1.4, t);
          f.frequency.exponentialRampToValueAtTime(320, t + decay * 1.1);
          f.Q.value = 1.2;
          g.gain.setValueAtTime(0.001, t);
          g.gain.linearRampToValueAtTime(vol * 1.15, t + 0.005);
          g.gain.exponentialRampToValueAtTime(0.001, t + decay * 1.15);
        }

        o.connect(f);
        f.connect(g);
        g.connect(window.GrooveMixer?.input('poly') || masterGain);
        o.start(t);
        o.stop(t + decay * 1.4 + 0.03);
      });
    }

    function renderChordGrid() {
      const grid = document.getElementById('chordGrid');
      if (!grid) return;
      grid.innerHTML = chordSteps.map((v, s) =>
        `<button class="step purp ${v ? 'on' : ''}" data-step="${s}" onclick="toggleChordStep(${s})">${v ? '♫' : s + 1}</button>`
      ).join('');
    }

    window.toggleChordStep = (s) => {
      chordSteps[s] = chordSteps[s] ? 0 : 1;
      renderChordGrid();
    };

    document.getElementById('chordMute').onclick = () => {
      chordMute = !chordMute;
      document.getElementById('chordMute').classList.toggle('on', chordMute);
    };
    document.getElementById('chordSolo').onclick = () => {
      chordSolo = !chordSolo;
      document.getElementById('chordSolo').classList.toggle('on', chordSolo);
    };

    const origTick = window.tick;
    if (typeof origTick === 'function') {
      window.tick = function () {
        if (typeof step !== 'undefined' && typeof ctx !== 'undefined' && ctx) {
          const s16 = step % 16;
          const barIdx = Math.floor(step / 16) % 4;
          const progKey = document.getElementById('chordProg').value || 'dubMinor';
          const prog = PROGRESSIONS[progKey] || PROGRESSIONS.dubMinor;
          const currentChord = prog[barIdx];

          const nameEl = document.getElementById('activeChordName');
          if (nameEl && nameEl.textContent !== currentChord.name) {
            nameEl.textContent = currentChord.name;
          }

          if (chordSteps[s16] && isChordAudible()) {
            const swingEl = document.getElementById('swing');
            const swing = swingEl ? (Number(swingEl.value) - 50) / 50 * 0.04 : 0;
            const t = ctx.currentTime + (s16 % 2 === 1 ? swing : 0);
            playChordStab(t, currentChord);
          }
        }
        origTick();
      };
    }

    renderChordGrid();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initChords);
  } else {
    initChords();
  }
})();
