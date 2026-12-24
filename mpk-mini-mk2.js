(function () {
  function initMpkMiniMk2() {
    if (document.getElementById('mpkPresetBtn')) return;
    const midiBar = document.getElementById('webMidiBar');
    const app = document.querySelector('.app');
    if (!midiBar || !app) return;

    // Add "MPK Mini Mk2" preset button & cheat-sheet toggle inside Web MIDI Live bar
    const controlsRow = midiBar.querySelector('.row');
    const btn = document.createElement('button');
    btn.id = 'mpkPresetBtn';
    btn.textContent = '🎹 MPK Mini Mk2 Map';
    btn.style.cssText = 'padding:4px 9px;font-size:11px;font-weight:700;border-color:#ff6a2b;color:#ff6a2b;';
    btn.title = 'Activate Akai MPK Mini Mk2 factory mapping (Knobs K1-K8, Pads Bank A/B, Joystick X/Y, 25 Keys)';
    controlsRow.appendChild(btn);

    // Collapsible visual reference card for MPK Mini Mk2 layout
    const guide = document.createElement('div');
    guide.id = 'mpkGuideCard';
    guide.className = 'hidden';
    guide.style.cssText = 'width:100%;background:#1f2532;border:1px solid #2c3446;border-radius:8px;padding:8px 10px;font-size:11px;color:#eef2f7;display:none;flex-direction:column;gap:6px;margin-top:4px;';
    guide.innerHTML = `
      <div class="row" style="justify-content:space-between;">
        <strong style="color:#ff6a2b;">Akai MPK Mini Mk2 — Factory Plug & Play Mapping (Program 1 & Program 4 Supported)</strong>
        <span style="color:#22c55e;font-weight:700;">● ACTIVE</span>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:6px;">
        <div style="background:#10141c;padding:6px 8px;border-radius:6px;border:1px solid #2c3446;">
          <div style="color:#22d3ee;font-weight:700;margin-bottom:2px;">8 Q-Link Knobs (K1–K8)</div>
          <div><b>K1</b> (CC 70 / 1): 303 Cutoff</div>
          <div><b>K2</b> (CC 71 / 2): 303 Resonance</div>
          <div><b>K3</b> (CC 72 / 3): 303 Drive</div>
          <div><b>K4</b> (CC 73 / 4): Macro Morpher (A↔B)</div>
          <div><b>K5</b> (CC 74 / 5): DJ Filter (LP↔HP)</div>
          <div><b>K6</b> (CC 75 / 6): Dub Echo Mix</div>
          <div><b>K7</b> (CC 76 / 7): Sidechain Pump</div>
          <div><b>K8</b> (CC 77 / 8): Chord Stab Cutoff</div>
        </div>
        <div style="background:#10141c;padding:6px 8px;border-radius:6px;border:1px solid #2c3446;">
          <div style="color:#a855f7;font-weight:700;margin-bottom:2px;">8 MPC Pads (Bank A & Bank B)</div>
          <div><b>Pad 1–4 (Bank A):</b> Vocal / Sample Pads [Q, W, E, R]</div>
          <div><b>Pad 5–8 (Bank A):</b> Queue Pattern Slots A, B, C, D</div>
          <div><b>Pad 1–4 (Bank B):</b> Queue Pattern Slots E, F, G, H</div>
          <div><b>Pad 5 (Bank B):</b> Mutate 303 Riff</div>
          <div><b>Pad 6 (Bank B):</b> Play / Stop Transport</div>
        </div>
        <div style="background:#10141c;padding:6px 8px;border-radius:6px;border:1px solid #2c3446;">
          <div style="color:#f59e0b;font-weight:700;margin-bottom:2px;">4-Way Joystick & 25 Mini Keys</div>
          <div><b>Joystick Up (CC 1):</b> Push Macro Morpher → Scene B</div>
          <div><b>Joystick Down (CC 2):</b> Sweep DJ Filter</div>
          <div><b>Joystick Left/Right:</b> Live 303 Pitch Bend (±2 semitones)</div>
          <div><b>25 Keys (C3–C5):</b> Live 303 Acid Lead (Hard hit = Accent)</div>
        </div>
      </div>
    `;
    midiBar.appendChild(guide);

    let mpkActive = true;
    let guideOpen = false;

    btn.onclick = () => {
      mpkActive = true;
      guideOpen = !guideOpen;
      guide.style.display = guideOpen ? 'flex' : 'none';
      btn.style.background = '#ff6a2b';
      btn.style.color = '#fff';
      const statusEl = document.getElementById('midiStatusText');
      if (statusEl) {
        statusEl.textContent = 'MPK Mini Mk2 Map Active (Knobs K1-K8 + Pads + Joystick)';
        statusEl.style.color = '#22c55e';
      }
    };

    // Factory MPK Mini Mk2 CC Map: supports BOTH Program 1 (CC 70-77) and Program 4 (CC 1-8)
    const MPK_CC_MAP = {
      70: 'cutoff',          1: 'macroCrossfader', // K1 (Prog 1) & Joystick Up / K1 (Prog 4)
      71: 'res',             2: 'res',             // K2
      72: 'drive',           3: 'drive',           // K3
      73: 'macroCrossfader', 4: 'macroCrossfader', // K4
      74: 'djFilterKnob',    5: 'djFilterKnob',    // K5
      75: 'delayMix',        6: 'delayMix',        // K6
      76: 'scDepth',         7: 'scDepth',         // K7
      77: 'chordCut',        8: 'chordCut'         // K8
    };

    // Pad Note mappings covering both MPK Mini Mk2 chromatic (36-51) and MPC Program 1 layout
    const MPK_PAD_ACTIONS = {
      // Bank A (Notes 36-43)
      36: () => window.fireSamplePad && window.fireSamplePad(0), // Pad 1 -> Sample Q
      37: () => window.fireSamplePad && window.fireSamplePad(1), // Pad 2 -> Sample W
      38: () => window.fireSamplePad && window.fireSamplePad(2), // Pad 3 -> Sample E
      39: () => window.fireSamplePad && window.fireSamplePad(3), // Pad 4 -> Sample R
      40: () => window.queuePatternSlot && window.queuePatternSlot(0), // Pad 5 -> Pattern A
      41: () => window.queuePatternSlot && window.queuePatternSlot(1), // Pad 6 -> Pattern B
      42: () => window.queuePatternSlot && window.queuePatternSlot(2), // Pad 7 -> Pattern C
      43: () => window.queuePatternSlot && window.queuePatternSlot(3), // Pad 8 -> Pattern D
      // Bank B (Notes 44-51)
      44: () => window.queuePatternSlot && window.queuePatternSlot(4), // Pad 9  -> Pattern E
      45: () => window.queuePatternSlot && window.queuePatternSlot(5), // Pad 10 -> Pattern F
      46: () => window.queuePatternSlot && window.queuePatternSlot(6), // Pad 11 -> Pattern G
      47: () => window.queuePatternSlot && window.queuePatternSlot(7), // Pad 12 -> Pattern H
      48: () => { const m = document.getElementById('mutate303Btn'); if (m) m.click(); }, // Pad 13 -> Mutate 303
      49: () => { const p = document.getElementById('playBtn'); if (p) p.click(); }        // Pad 14 -> Play/Stop
    };

    function setSliderFromCc(el, ccVal) {
      if (!el) return;
      const min = Number(el.min) || 0;
      const max = Number(el.max) || 100;
      const stepAttr = Number(el.step) || 1;
      const raw = min + (ccVal / 127) * (max - min);
      const snapped = Math.round(raw / stepAttr) * stepAttr;
      el.value = Number(snapped.toFixed(4));
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }

    // Intercept MIDI messages on connected inputs when MPK Mini Mk2 preset is active
    function attachMpkListenerToInputs(midiAccess) {
      if (!midiAccess) return;
      midiAccess.inputs.forEach((input) => {
        if (input._mpkWrapped) return;
        const prevHandler = input.onmidimessage;
        input.onmidimessage = function (msg) {
          if (mpkActive && msg && msg.data) {
            const [status, d1, d2] = msg.data;
            const cmd = status & 0xF0;

            // Knob & Joystick CC
            if (cmd === 0xB0 && MPK_CC_MAP[d1]) {
              const targetEl = document.getElementById(MPK_CC_MAP[d1]);
              if (targetEl) setSliderFromCc(targetEl, d2);
              return;
            }

            // Pad Note-On (Channel 10 / 0x99 is default for MPK Mini Mk2 Pads!)
            if (cmd === 0x90 && d2 > 0) {
              const ch = status & 0x0F;
              // Channel 10 (ch === 9) is MPK Pads, or notes 36-49 on any channel
              if ((ch === 9 || d1 < 48) && MPK_PAD_ACTIONS[d1]) {
                MPK_PAD_ACTIONS[d1]();
                return;
              }
            }
          }
          if (typeof prevHandler === 'function') prevHandler.call(this, msg);
        };
        input._mpkWrapped = true;
      });
    }

    // Auto-hook whenever Connect MIDI is clicked or port changes
    const connectBtn = document.getElementById('midiConnectBtn');
    const inSel = document.getElementById('midiInSel');
    if (connectBtn) {
      connectBtn.addEventListener('click', () => {
        setTimeout(async () => {
          if (navigator.requestMIDIAccess) {
            const access = await navigator.requestMIDIAccess({ sysex: false });
            attachMpkListenerToInputs(access);
          }
        }, 250);
      });
    }
    if (inSel) {
      inSel.addEventListener('change', async () => {
        if (navigator.requestMIDIAccess) {
          const access = await navigator.requestMIDIAccess({ sysex: false });
          attachMpkListenerToInputs(access);
        }
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initMpkMiniMk2);
  } else {
    initMpkMiniMk2();
  }
})();
