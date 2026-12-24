(function () {
  function initWebMidi() {
    if (document.getElementById('webMidiBar')) return;
    const app = document.querySelector('.app');
    if (!app) return;

    const bar = document.createElement('div');
    bar.id = 'webMidiBar';
    bar.style.cssText = 'background:#171b24;border:1px solid #2c3446;border-radius:12px;padding:9px 14px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;';
    bar.innerHTML = `
      <div class="row" style="gap:8px;">
        <strong style="font-size:12px;color:#22c55e;">Web MIDI Live</strong>
        <button id="midiConnectBtn" style="padding:4px 9px;font-size:11px;font-weight:700;border-color:#22c55e;color:#22c55e;">Connect MIDI</button>
        <label class="control">In
          <select id="midiInSel" style="padding:3px 6px;font-size:11px;max-width:150px;">
            <option value="">None</option>
          </select>
        </label>
        <label class="control">Out
          <select id="midiOutSel" style="padding:3px 6px;font-size:11px;max-width:150px;">
            <option value="">None</option>
          </select>
        </label>
        <label class="control" title="Send 24 PPQN MIDI Clock + Start/Stop to external synths or DAW">
          <input id="midiClockOut" type="checkbox" checked /> Clock Out
        </label>
        <label class="control" title="Send live MIDI notes (Ch 10 Drums, Ch 1 303, Ch 2-4 Poly)">
          <input id="midiNotesOut" type="checkbox" checked /> Notes Out
        </label>
      </div>
      <div class="row" style="gap:6px;">
        <button id="midiLearnBtn" style="padding:4px 9px;font-size:11px;font-weight:700;" title="Click MIDI Learn, click any slider/knob in the app, then twist a knob on your MIDI controller">MIDI Learn</button>
        <span id="midiStatusText" style="font-size:11px;color:#98a3b8;">Click Connect MIDI (Chrome/Edge)</span>
      </div>
    `;

    const patternDock = document.getElementById('patternDock');
    if (patternDock) {
      app.insertBefore(bar, patternDock);
    } else {
      app.appendChild(bar);
    }

    let midiAccess = null;
    let activeInput = null;
    let activeOutput = null;
    let learnMode = false;
    let pendingTargetEl = null;

    // Default CC map (CC number -> DOM element ID)
    const ccMap = {
      74: 'cutoff',        // Standard Filter Cutoff CC
      71: 'res',           // Standard Resonance CC
      73: 'drive',         // Drive
      1:  'macroCrossfader', // Mod Wheel -> Macro Morpher A<->B
      7:  'vol',           // Main Volume
      10: 'djFilterKnob',  // DJ Bipolar Filter
      91: 'delayMix',      // Dub Echo Mix
      93: 'scDepth'        // Sidechain Pump Depth
    };

    const statusEl = document.getElementById('midiStatusText');
    const inSel = document.getElementById('midiInSel');
    const outSel = document.getElementById('midiOutSel');
    const learnBtn = document.getElementById('midiLearnBtn');

    function setStatus(msg, color = '#98a3b8') {
      if (statusEl) {
        statusEl.textContent = msg;
        statusEl.style.color = color;
      }
    }

    // Track last clicked range slider when MIDI Learn is armed
    document.addEventListener('pointerdown', (e) => {
      if (!learnMode) return;
      const slider = e.target.closest('input[type="range"]');
      if (slider && slider.id) {
        pendingTargetEl = slider;
        setStatus(`Selected "${slider.id}" — now twist a MIDI knob...`, '#f59e0b');
      }
    }, true);

    learnBtn.onclick = () => {
      learnMode = !learnMode;
      pendingTargetEl = null;
      if (learnMode) {
        learnBtn.style.background = '#f59e0b';
        learnBtn.style.color = '#111';
        setStatus('Step 1: Click any slider in the workstation...', '#f59e0b');
      } else {
        learnBtn.style.background = '#1f2532';
        learnBtn.style.color = '#eef2f7';
        setStatus('MIDI Learn off');
      }
    };

    function applyCcToElement(el, ccVal) {
      if (!el) return;
      const min = Number(el.min) || 0;
      const max = Number(el.max) || 100;
      const stepAttr = Number(el.step) || 1;
      const norm = ccVal / 127;
      const raw = min + norm * (max - min);
      const snapped = Math.round(raw / stepAttr) * stepAttr;
      el.value = Number(snapped.toFixed(4));
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }

    function handleMidiMessage(msg) {
      const [status, data1, data2] = msg.data;
      const cmd = status & 0xF0;

      // External MIDI Start / Stop / Clock sync
      if (status === 0xFA) { // Start
        const playBtn = document.getElementById('playBtn');
        if (playBtn && typeof playing !== 'undefined' && !playing) playBtn.click();
        return;
      }
      if (status === 0xFC) { // Stop
        const playBtn = document.getElementById('playBtn');
        if (playBtn && typeof playing !== 'undefined' && playing) playBtn.click();
        return;
      }

      // Control Change (CC)
      if (cmd === 0xB0) {
        const cc = data1;
        const val = data2;
        if (learnMode && pendingTargetEl) {
          ccMap[cc] = pendingTargetEl.id;
          setStatus(`Mapped CC #${cc} -> ${pendingTargetEl.id}!`, '#22c55e');
          pendingTargetEl = null;
          learnMode = false;
          learnBtn.style.background = '#1f2532';
          learnBtn.style.color = '#eef2f7';
        }
        const targetId = ccMap[cc];
        if (targetId) {
          applyCcToElement(document.getElementById(targetId), val);
          setStatus(`CC #${cc} (${val}) -> ${targetId}`, '#22d3ee');
        }
        return;
      }

      // Note On (velocity > 0)
      if (cmd === 0x90 && data2 > 0) {
        const note = data1;
        // Notes 36-39 (C1-D#1) trigger the 4 Vocal/Sample Pads
        if (note >= 36 && note <= 39 && typeof window.fireSamplePad === 'function') {
          window.fireSamplePad(note - 36);
          setStatus(`MIDI Note ${note} -> Pad ${note - 35}`, '#22d3ee');
          return;
        }
        // Notes 40-47 trigger Pattern Slots A-H
        if (note >= 40 && note <= 47 && typeof window.queuePatternSlot === 'function') {
          window.queuePatternSlot(note - 40);
          setStatus(`MIDI Note ${note} -> Pattern ${String.fromCharCode(65 + (note - 40))}`, '#a855f7');
          return;
        }
        // Notes 48+ play the 303 synth live!
        if (note >= 48 && typeof window.play303 === 'function' && typeof ctx !== 'undefined' && ctx) {
          if (ctx.state === 'suspended') ctx.resume();
          const isAcc = data2 >= 105;
          window.play303(ctx.currentTime, note, isAcc, false, 0.18);
          setStatus(`Live 303 Note ${note} (vel ${data2})`, '#ff6a2b');
        }
      }
    }

    function refreshPorts() {
      if (!midiAccess) return;
      const prevIn = inSel.value;
      const prevOut = outSel.value;

      inSel.innerHTML = '<option value="">None</option>';
      midiAccess.inputs.forEach((input) => {
        const opt = document.createElement('option');
        opt.value = input.id;
        opt.textContent = input.name || 'MIDI In';
        inSel.appendChild(opt);
      });

      outSel.innerHTML = '<option value="">None</option>';
      midiAccess.outputs.forEach((output) => {
        const opt = document.createElement('option');
        opt.value = output.id;
        opt.textContent = output.name || 'MIDI Out';
        outSel.appendChild(opt);
      });

      if (prevIn && midiAccess.inputs.has(prevIn)) inSel.value = prevIn;
      else if (inSel.options.length > 1) inSel.selectedIndex = 1;

      if (prevOut && midiAccess.outputs.has(prevOut)) outSel.value = prevOut;
      else if (outSel.options.length > 1) outSel.selectedIndex = 1;

      bindSelectedPorts();
    }

    function bindSelectedPorts() {
      if (!midiAccess) return;
      if (activeInput) activeInput.onmidimessage = null;
      activeInput = inSel.value ? midiAccess.inputs.get(inSel.value) : null;
      if (activeInput) activeInput.onmidimessage = handleMidiMessage;

      activeOutput = outSel.value ? midiAccess.outputs.get(outSel.value) : null;
      const count = midiAccess.inputs.size + midiAccess.outputs.size;
      setStatus(count > 0 ? `Connected (${midiAccess.inputs.size} In / ${midiAccess.outputs.size} Out)` : 'No MIDI devices detected', count > 0 ? '#22c55e' : '#f59e0b');
    }

    inSel.onchange = bindSelectedPorts;
    outSel.onchange = bindSelectedPorts;

    document.getElementById('midiConnectBtn').onclick = async () => {
      if (!navigator.requestMIDIAccess) {
        setStatus('Web MIDI not supported in this browser (use Chrome/Edge)', '#ef4444');
        return;
      }
      try {
        midiAccess = await navigator.requestMIDIAccess({ sysex: false });
        midiAccess.onstatechange = refreshPorts;
        refreshPorts();
      } catch (err) {
        setStatus('MIDI permission denied', '#ef4444');
      }
    };

    // Send live MIDI Clock (6 pulses per 16th-note step = 24 PPQN) & Note Out on each tick
    const origTick = window.tick;
    if (typeof origTick === 'function') {
      window.tick = function () {
        if (activeOutput && typeof step !== 'undefined') {
          const clockEnabled = document.getElementById('midiClockOut').checked;
          const notesEnabled = document.getElementById('midiNotesOut').checked;
          const bpmEl = document.getElementById('bpm');
          const bpmVal = bpmEl ? Number(bpmEl.value) : 122;
          const stepMs = (60 / bpmVal / 4) * 1000;

          if (clockEnabled) {
            if (step === 0) activeOutput.send([0xFA]); // MIDI Start on bar 1
            for (let p = 0; p < 6; p++) {
              const delayMs = (p / 6) * stepMs;
              setTimeout(() => {
                if (activeOutput && typeof playing !== 'undefined' && playing) {
                  activeOutput.send([0xF8]); // MIDI Clock pulse
                }
              }, delayMs);
            }
          }

          if (notesEnabled) {
            const s16 = step % 16;
            const noteLenMs = stepMs * 0.75;

            // Channel 10 (0x99) GM Drums
            if (typeof laneState !== 'undefined') {
              const gmNotes = [36, 38, 42, 46, 37];
              gmNotes.forEach((n, idx) => {
                const audible = typeof isDrumAudible === 'function' ? isDrumAudible(idx) : !laneState[idx].mute;
                if (laneState[idx] && laneState[idx].steps[s16] && audible) {
                  const vel = typeof getStepVelNorm === 'function' ? Math.round(getStepVelNorm(idx, s16) * 127) : 105;
                  activeOutput.send([0x99, n, Math.max(1, Math.min(127, vel))]);
                  setTimeout(() => { if (activeOutput) activeOutput.send([0x89, n, 0]); }, noteLenMs);
                }
              });
            }

            // Channel 1 (0x90) 303 Bass
            if (typeof bassSteps !== 'undefined' && bassSteps[s16]) {
              const bAud = typeof anyTrackSolo === 'function' && anyTrackSolo() ? bassSolo : !bassMute;
              if (bAud) {
                const isAcc = typeof bassAcc !== 'undefined' && bassAcc[s16];
                const isSld = typeof bassSld !== 'undefined' && bassSld[s16];
                const n = bassSteps[s16];
                activeOutput.send([0x90, n, isAcc ? 127 : 96]);
                setTimeout(() => { if (activeOutput) activeOutput.send([0x80, n, 0]); }, isSld ? stepMs * 1.15 : noteLenMs);
              }
            }

            // Channels 2-4 (0x91-0x93) Polymeters
            if (typeof POLY_LANES !== 'undefined') {
              POLY_LANES.forEach((pl, idx) => {
                const pStep = step % pl.len;
                const pAud = typeof isPolyAudible === 'function' ? isPolyAudible(idx) : !pl.mute;
                if (pl.steps[pStep] && pAud) {
                  const n = pl.scale[pStep % pl.scale.length];
                  activeOutput.send([0x91 + idx, n, 95]);
                  setTimeout(() => { if (activeOutput) activeOutput.send([0x81 + idx, n, 0]); }, noteLenMs);
                }
              });
            }
          }
        }
        origTick();
      };
    }

    // Send MIDI Stop (0xFC) when user stops playback
    const playBtn = document.getElementById('playBtn');
    if (playBtn) {
      playBtn.addEventListener('click', () => {
        setTimeout(() => {
          if (!window.GrooveSongImport?.ownsTransport() && activeOutput && typeof playing !== 'undefined' && !playing) {
            activeOutput.send([0xFC]);
          }
        }, 10);
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initWebMidi);
  } else {
    initWebMidi();
  }
})();
