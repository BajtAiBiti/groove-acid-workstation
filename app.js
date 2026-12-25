const $ = (id) => document.getElementById(id);
const NOTE_NAMES = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const PITCH_CYCLE = [36, 39, 41, 43, 46, 48, 51, 53, 55, 60];

function midiToName(m) {
  if (!m) return '·';
  return NOTE_NAMES[m % 12] + (Math.floor(m / 12) - 1);
}

let timer = null, step = 0, bar = 0, playing = false;
const laneState = VOICES.map(() => ({ mute: false, solo: false, steps: Array(16).fill(0) }));

let bassSteps = [...BASS_PRESETS['Phuture - Acid Tracks'].notes];
let bassAcc = [...BASS_PRESETS['Phuture - Acid Tracks'].acc];
let bassSld = [...BASS_PRESETS['Phuture - Acid Tracks'].sld];
let bassMute = false, bassSolo = false;

const POLY_LANES = [
  { name: 'Poly 1', sound: 'pluck', len: 5, steps: [1,0,1,0,0], mute: false, solo: false, color: 'alt', scale: [60,63,65,67,70,72,75,77,79,82,84,79,77,75,72] },
  { name: 'Poly 2', sound: 'fm', len: 7, steps: [1,0,0,1,0,1,0], mute: false, solo: false, color: 'purp', scale: [72,75,77,79,82,84,79,77,75,72,70,67,65,63,60] },
  { name: 'Poly 3', sound: 'chord', len: 11, steps: [1,0,0,0,1,0,0,1,0,0,0], mute: true, solo: false, color: 'grn', scale: [48,51,55,58,60,63,67,70,63,60,55,51,48,55,58] }
];

const ABAC_LABELS = ['A','B','A','C','A','B','A','D'];
const ABAC_NOTES = ['Base','Lift','Base','Drop','Base','Lift','Base','Fill'];

function getAbacSection(barIdx) {
  const custom = window.getCustomAbacType?.(barIdx);
  return ['A','B','C','D'].includes(custom) ? custom : ABAC_LABELS[barIdx % 8];
}

function isAbacEnabled() {
  const el = $('abacArrange');
  return el ? el.checked : false;
}

function getEffectiveDrumStep(voiceIdx, s16, section) {
  let hit = laneState[voiceIdx].steps[s16];
  if (!isAbacEnabled()) return hit;
  if (section === 'C') {
    if (voiceIdx === 0) return 0; // Kick drop breakdown
    if (voiceIdx === 1 && s16 >= 12) return (s16 % 2 === 0) ? 1 : 0; // Snare build
  } else if (section === 'D') {
    if (voiceIdx === 0 && s16 >= 12) return 0; // Kick drop before turnaround
    if (voiceIdx === 1 && s16 >= 12) return 1; // 16th snare fill
    if (voiceIdx === 4 && s16 >= 12) return 1; // Rim/Perc fill
  } else if (section === 'B') {
    if (voiceIdx === 3 && (s16 === 6 || s16 === 14)) return 1; // Extra open hat lift
  }
  return hit;
}

function getEffectiveBassNote(s16, section) {
  const note = bassSteps[s16];
  if (!note) return 0;
  if (!isAbacEnabled()) return note;
  if (section === 'B' && (s16 === 6 || s16 === 7 || s16 === 14 || s16 === 15)) {
    return Math.min(72, note + 12); // Octave lift on off-beat tail
  }
  if (section === 'D' && s16 >= 12) {
    return Math.min(72, note + (s16 === 15 ? 12 : 7)); // Turnaround fifth/octave climb
  }
  return note;
}

function getStepVelNorm(voiceIdx, s16, activeHit) {
  if (!activeHit) return 0;
  const custom = window.GrooveDrumControls?.getVelocity(voiceIdx, s16);
  if (custom != null) return custom;
  if (voiceIdx === 0) {
    const acc = Number($('kickAccVel').value) / 100;
    return s16 % 4 === 0 ? acc : Math.max(0.68, acc * 0.82);
  }
  if (voiceIdx === 2) {
    const ghost = Number($('hatGhostVel').value) / 100;
    return s16 % 2 === 1 ? ghost : 0.88;
  }
  return 0.9;
}

function anyTrackSolo() {
  return laneState.some(l => l.solo) || bassSolo || POLY_LANES.some(p => p.solo);
}

function isDrumAudible(i) {
  return anyTrackSolo() ? laneState[i].solo : !laneState[i].mute;
}

function isPolyAudible(idx) {
  return anyTrackSolo() ? POLY_LANES[idx].solo : !POLY_LANES[idx].mute;
}

function tick() {
  const s16 = step % 16;
  const curBar = Math.floor(step / 16);
  const section = getAbacSection(curBar);
  const stepDur = 60 / Number($('bpm').value) / 4;
  const swing = (Number($('swing').value) - 50) / 50 * 0.04;
  const t = ctx.currentTime + (s16 % 2 === 1 ? swing : 0);

  const d0 = getEffectiveDrumStep(0, s16, section);
  const d1 = getEffectiveDrumStep(1, s16, section);
  const d2 = getEffectiveDrumStep(2, s16, section);
  const d3 = getEffectiveDrumStep(3, s16, section);
  const d4 = getEffectiveDrumStep(4, s16, section);

  if (d0 && isDrumAudible(0)) {
    const velocity = getStepVelNorm(0, s16, d0);
    const voice = window.GrooveDrumLibrary?.getVoice(0);
    // Duck only for the effective scheduled kick, not the unmodified ABAC lane.
    if (velocity > 0 && (window.GrooveMixer?.isChannelAudible('kick') ?? true) &&
        (voice?.modelId !== 'local-sample' || voice.sampleLoaded)) {
      window.GrooveSidechain?.trigger(t);
    }
    playKick(t, velocity);
  }
  if (d1 && isDrumAudible(1)) playNoise(t, 0.13, false, (section === 'D' && s16 >= 12 ? 0.42 : 0.35) * getStepVelNorm(1, s16, d1) / 0.9);
  if (d2 && isDrumAudible(2)) {
    chokeOpenHat(t);
    playNoise(t, 0.045, 7000, 0.2 * getStepVelNorm(2, s16, d2), false);
  }
  if (d3 && isDrumAudible(3)) playNoise(t, 0.22, 6500, 0.19 * getStepVelNorm(3, s16, d3) / 0.9, true);
  if (d4 && isDrumAudible(4)) playNoise(t, 0.06, false, 0.22 * getStepVelNorm(4, s16, d4) / 0.9);

  const bassNote = getEffectiveBassNote(s16, section);
  if (bassNote && (anyTrackSolo() ? bassSolo : !bassMute)) {
    const forceAcc = isAbacEnabled() && ((section === 'B' && (s16 === 7 || s16 === 15)) || (section === 'D' && s16 >= 12));
    play303(t, bassNote, !!(bassAcc[s16] || forceAcc), !!bassSld[s16], stepDur);
  } else {
    last303Freq = null;
  }

  const pIdxs = [];
  POLY_LANES.forEach((pl, idx) => {
    const pStep = step % pl.len;
    pIdxs.push(pStep);
    if (pl.steps[pStep] && isPolyAudible(idx)) {
      let pNote = pl.scale[pStep % pl.scale.length];
      if (isAbacEnabled() && section === 'B') pNote = Math.min(96, pNote + 12);
      playPolyVoice(t, pl.sound, pNote, 'poly'+(idx+1));
    }
  });

  renderPlayhead(s16, pIdxs);
  bar = curBar;
  renderAbac();
  step = (step + 1) % 128;
}

function renderPlayhead(s16, pIdxs) {
  document.querySelectorAll('.step.playhead').forEach(el => el.classList.remove('playhead'));
  document.querySelectorAll(`[data-step="${s16}"]`).forEach(el => el.classList.add('playhead'));
  pIdxs.forEach((pStep, idx) => {
    const grid = $('polyGrid-' + idx);
    if (grid && grid.children[pStep]) grid.children[pStep].classList.add('playhead');
  });
}

function loadDrumPreset(name) {
  const p = DRUM_PRESETS[name];
  if (!p) return;
  $('bpm').value = p.bpm; $('bpmVal').textContent = p.bpm;
  $('swing').value = p.swing; $('swingVal').textContent = p.swing + '%';
  VOICES.forEach((_, i) => laneState[i].steps = [...p.lanes[i]]);
  window.GrooveDrumControls?.reset();
  $('drumRecs').innerHTML = 'Next: ' + p.next.map(n => `<span class="chip" onclick="selectDrum('${n}')">${n}</span>`).join('');
  renderDrums();
  renderMeters();
}
window.selectDrum = (n) => { $('drumPreset').value = n; loadDrumPreset(n); };

function loadBassPreset(name) {
  const p = BASS_PRESETS[name];
  if (!p) return;
  bassSteps = [...p.notes];
  bassAcc = [...p.acc];
  bassSld = [...p.sld];
  $('waveType').value = p.wave;
  renderBass();
  renderMeters();
}

function loadPolyPreset(name) {
  const arr = POLY_PRESETS[name];
  if (!arr) return;
  arr.forEach((cfg, idx) => {
    POLY_LANES[idx].len = cfg.len;
    POLY_LANES[idx].sound = cfg.sound;
    POLY_LANES[idx].steps = [...cfg.steps];
    POLY_LANES[idx].mute = cfg.mute;
    POLY_LANES[idx].solo = false;
  });
  renderPolyLanes();
  renderMeters();
}

function renderDrums() {
  $('drumLanes').innerHTML = VOICES.map((name, i) => `
    <div class="lane">
      <div class="lane-head">
        <span>${name}</span>
        <div class="ms">
          <button class="mute ${laneState[i].mute ? 'on' : ''}" onclick="toggleMS('d','m',${i})">M</button>
          <button class="solo ${laneState[i].solo ? 'on' : ''}" onclick="toggleMS('d','s',${i})">S</button>
        </div>
      </div>
      <div class="steps">
        ${laneState[i].steps.map((v, s) => {
          const velPct = v ? Math.round(getStepVelNorm(i, s, v) * 100) : 0;
          return `<button class="step ${v ? 'on' : ''}" data-step="${s}" onclick="toggleDrumStep(${i},${s})"><span class="vel" style="height:${velPct}%"></span></button>`;
        }).join('')}
      </div>
    </div>
  `).join('');
  window.GrooveDrumControls?.refresh();
}
window.toggleDrumStep = (i, s) => { laneState[i].steps[s] = laneState[i].steps[s] ? 0 : 1; renderDrums(); renderMeters(); };
window.toggleMS = (kind, mode, i) => {
  if (kind === 'd') {
    if (mode === 'm') laneState[i].mute = !laneState[i].mute;
    else laneState[i].solo = !laneState[i].solo;
    renderDrums();
  } else if (kind === 'p') {
    if (mode === 'm') POLY_LANES[i].mute = !POLY_LANES[i].mute;
    else POLY_LANES[i].solo = !POLY_LANES[i].solo;
    renderPolyLanes();
  }
  renderMeters();
};

function renderBass() {
  $('bassGrid').innerHTML = bassSteps.map((n, s) => `
    <div class="bass-col">
      <button class="step alt ${n ? 'on' : ''}" data-step="${s}" onclick="handleBassClick(event, ${s})" oncontextmenu="cycleBassPitch(event, ${s})">${midiToName(n)}</button>
      <div class="bass-flags">
        <button class="flag-btn acc ${bassAcc[s] && n ? 'on' : ''}" onclick="toggleBassFlag('acc', ${s})" title="Toggle Accent">A</button>
        <button class="flag-btn sld ${bassSld[s] && n ? 'on' : ''}" onclick="toggleBassFlag('sld', ${s})" title="Toggle Slide">S</button>
      </div>
    </div>
  `).join('');
}
window.toggleBassFlag = (type, s) => {
  if (!bassSteps[s]) return;
  if (type === 'acc') bassAcc[s] = bassAcc[s] ? 0 : 1;
  else bassSld[s] = bassSld[s] ? 0 : 1;
  renderBass();
};
window.handleBassClick = (e, s) => {
  if (e.shiftKey) { cycleBassPitch(e, s); return; }
  bassSteps[s] = bassSteps[s] ? 0 : 36;
  renderBass(); renderMeters();
};
window.cycleBassPitch = (e, s) => {
  e.preventDefault();
  if (!bassSteps[s]) { bassSteps[s] = 36; }
  else {
    const idx = PITCH_CYCLE.indexOf(bassSteps[s]);
    bassSteps[s] = PITCH_CYCLE[(idx + 1) % PITCH_CYCLE.length];
  }
  renderBass(); renderMeters();
};

function renderPolyLanes() {
  $('polyLanes').innerHTML = POLY_LANES.map((pl, idx) => `
    <div class="poly-lane">
      <div class="row" style="justify-content:space-between">
        <div class="row">
          <strong style="font-size:13px">${pl.name}</strong>
          <label class="control">Steps
            <select title="Shortening trims tail steps; extending adds disabled steps." onchange="changePolyLen(${idx}, this.value)">
              ${[3,5,7,9,11,13,15].map(n => `<option value="${n}" ${pl.len === n ? 'selected' : ''}>${n}</option>`).join('')}
            </select>
          </label>
          <label class="control">Synth Voice
            <select onchange="changePolySound(${idx}, this.value)">
              <option value="pluck" ${pl.sound === 'pluck' ? 'selected' : ''}>SH-101 Pluck</option>
              <option value="fm" ${pl.sound === 'fm' ? 'selected' : ''}>FM Metallic Bell</option>
              <option value="chord" ${pl.sound === 'chord' ? 'selected' : ''}>Juno Minor-9th Stab</option>
              <option value="acidhigh" ${pl.sound === 'acidhigh' ? 'selected' : ''}>High 303 Squelch</option>
              <option value="perc" ${pl.sound === 'perc' ? 'selected' : ''}>808 Wood/Rim</option>
              <option value="local-sample" ${pl.sound === 'local-sample' ? 'selected' : ''}>Owned local one-shot</option>
            </select>
          </label>
        </div>
        <div class="ms">
          <button class="mute ${pl.mute ? 'on' : ''}" onclick="toggleMS('p','m',${idx})">M</button>
          <button class="solo ${pl.solo ? 'on' : ''}" onclick="toggleMS('p','s',${idx})">S</button>
        </div>
      </div>
      <div id="polyGrid-${idx}" class="steps" style="grid-template-columns: repeat(${pl.len}, 1fr)">
        ${pl.steps.map((v, s) => `<button class="step ${pl.color} ${v ? 'on' : ''}" onclick="togglePolyStep(${idx},${s})">${v ? midiToName(pl.scale[s % pl.scale.length]) : s + 1}</button>`).join('')}
      </div>
    </div>
  `).join('');
}

window.changePolyLen = (idx, val) => {
  const newLen = Number(val);
  if(!Number.isInteger(idx)||idx<0||idx>=POLY_LANES.length||![3,5,7,9,11,13,15].includes(newLen))return false;
  const pl = POLY_LANES[idx];
  if(pl.len===newLen)return true;
  const nextSteps = Array(newLen).fill(0);
  for (let i = 0; i < Math.min(pl.steps.length, newLen); i++) nextSteps[i] = pl.steps[i];
  pl.len = newLen;
  pl.steps = nextSteps;
  renderPolyLanes();
  renderMeters();
  return true;
};
window.changePolySound = (idx, val) => { if(!Number.isInteger(idx)||idx<0||idx>=POLY_LANES.length||!['pluck','fm','chord','acidhigh','perc','local-sample'].includes(val))return false; POLY_LANES[idx].sound = val; renderPolyLanes(); return true; };
window.togglePolyStep = (idx, s) => { POLY_LANES[idx].steps[s] = POLY_LANES[idx].steps[s] ? 0 : 1; renderPolyLanes(); renderMeters(); };

window.jumpToBar = (barIdx) => {
  bar = barIdx;
  step = barIdx * 16;
  renderAbac();
};

function renderAbac() {
  $('abacBar').innerHTML = ABAC_LABELS.map((l, i) =>
    `<div class="blk ${i === bar ? 'now' : ''}" onclick="jumpToBar(${i})" title="Click to jump to Bar ${i + 1} (${l}: ${ABAC_NOTES[i]})"><strong>${l}</strong><div>${ABAC_NOTES[i]}</div></div>`
  ).join('');
}

window.applyFix = (fix) => {
  if (fix === 'mutePoly3') { POLY_LANES[2].mute = true; renderPolyLanes(); }
  if (fix === 'soloPoly1') { POLY_LANES.forEach((p, i) => { p.solo = i === 0; p.mute = false; }); renderPolyLanes(); }
  if (fix === 'dropGhost') { $('hatGhostVel').value = 32; $('hatGhostVal').textContent = '32%'; renderDrums(); }
  if (fix === 'boostSwing') { $('swing').value = 59; $('swingVal').textContent = '59%'; }
  renderMeters();
};

function renderMeters() {
  const activeDrums = laneState.filter((_, i) => isDrumAudible(i)).length;
  const activePolys = POLY_LANES.filter((_, i) => isPolyAudible(i));
  const offHits = laneState.reduce((acc, l, i) => isDrumAudible(i) ? acc + l.steps.filter((v, s) => v && s % 2 === 1).length : acc, 0);
  const totalDrumHits = laneState.reduce((acc, l, i) => isDrumAudible(i) ? acc + l.steps.filter(Boolean).length : acc, 0);
  const polyHits = activePolys.reduce((acc, p) => acc + p.steps.filter(Boolean).length, 0);

  const funk = Math.min(100, Math.round((offHits * 3) + (activePolys.length * 12) + (Number($('swing').value) - 50) * 1.8));
  const clutter = Math.min(100, Math.round((totalDrumHits * 0.9) + (activeDrums * 6) + (activePolys.length * 16) + (polyHits * 1.5)));
  $('funkVal').textContent = funk + '%'; $('funkFill').style.width = funk + '%';
  $('clutterVal').textContent = clutter + '%'; $('clutterFill').style.width = clutter + '%';
  $('clutterFill').style.background = clutter > 55 ? 'var(--danger)' : (clutter > 40 ? 'var(--warn)' : 'var(--ok)');

  let status = 'Sweet Spot', color = 'var(--ok)', fixes = [];
  if (clutter > 55) {
    status = 'Overcrowded'; color = 'var(--danger)';
    fixes = [`<span class="chip" onclick="applyFix('mutePoly3')">Mute Poly 3</span>`, `<span class="chip" onclick="applyFix('soloPoly1')">Solo Poly 1</span>`, `<span class="chip" onclick="applyFix('dropGhost')">Drop Ghost Vel</span>`];
  } else if (clutter > 42) {
    status = 'Busy Edge'; color = 'var(--warn)';
    fixes = [`<span class="chip" onclick="applyFix('mutePoly3')">Mute Poly 3</span>`, `<span class="chip" onclick="applyFix('dropGhost')">Drop Ghost Vel</span>`];
  } else if (funk < 55) {
    status = 'Clean but Straight'; color = 'var(--accent-2)';
    fixes = [`<span class="chip" onclick="applyFix('boostSwing')">Boost Swing</span>`];
  }
  $('clutterAdvisor').innerHTML = `
    <div><span class="badge" style="background:${color};color:#091018">${status}</span> <span class="hint">Rule of Four: 1 straight anchor + 2–3 syncopated elements</span></div>
    <div class="chips">${fixes.length ? 'Quick Fix: ' + fixes.join('') : 'Groove pocket locked in.'}</div>
  `;
}

function restartLoop() {
  clearInterval(timer);
  if (!playing) return;
  const ms = (60 / Number($('bpm').value) / 4) * 1000;
  timer = setInterval(tick, ms);
}

let startingPlayback = false;
// Import mode owns the main transport without mutating the existing sequencer project.
window.GrooveImportBridge={
  canLoad:()=>!playing&&!startingPlayback&&!window.GrooveLegacyBounceBusy?.()&&!window.GrooveLegacyRecorderBusy?.()&&!window.LiveLooper?.hasCaptureGraph?.()&&!window.GranularCloud?.hasCaptureGraph?.()&&!window.GrooveDrumLibrary?.hasActive?.()&&!window.GroovePolySamples?.hasActive?.()&&!window.GrooveSamplerLocal?.hasActive?.(),
  resetProjectPosition:()=>{
    if(!window.GrooveImportBridge.canLoad()||window.GrooveSongImport?.ownsTransport?.()||window.GrooveOneFile?.ownsTransport?.())return false;
    step=0;bar=0;last303Freq=null;
    document.querySelectorAll('.step.playhead').forEach(el=>el.classList.remove('playhead'));
    renderAbac();return true;
  },
  context:()=>{initAudio();return ctx;},
  route:key=>key==='drums'?window.GrooveMixer?.groupInput('drum'):key==='bass'?window.GrooveMixer?.input('bass'):key==='harmony'?window.GrooveMixer?.input('poly'):window.GrooveMixer?.masterInput(),
  setPlaying:value=>{
    $('playBtn').textContent=value?'Stop':'Play';
    $('playBtn').dataset.playing=String(value);
    $('playBtn').setAttribute('aria-label',value?'Stop imported recording':'Start transport');
  }
};
$('playBtn').onclick = async event => {
  if(window.GrooveSongImport?.ownsTransport()){await window.GrooveSongImport.transport(event);return;}

  if (startingPlayback) return;
  if (playing) {
    playing = false;
    window.GroovePolySamples?.stopAll();window.GrooveDrumLibrary?.stopAll?.();window.GrooveSamplerLocal?.stopAll?.();
    step = bar = 0;
    last303Freq = null;
    restartLoop();
    $('playBtn').textContent = 'Play';
    $('playBtn').dataset.playing = 'false';
    $('playBtn').setAttribute('aria-label','Start transport');
    renderAbac();
    return;
  }

  startingPlayback = true;
  try {
    initAudio();
    if (ctx.state !== 'running') await ctx.resume();
    if (ctx.state !== 'running') throw new Error('Audio unavailable');
  } catch {
    alert('Audio could not start. Check browser audio access and try again.');
    return;
  } finally {
    startingPlayback = false;
  }
  playing = true;
  $('playBtn').textContent = 'Stop';
  $('playBtn').dataset.playing = 'true';
  $('playBtn').setAttribute('aria-label','Stop transport');
  restartLoop();
};
$('bpm').oninput = () => { $('bpmVal').textContent = $('bpm').value; restartLoop(); };
$('swing').oninput = () => { $('swingVal').textContent = $('swing').value + '%'; renderMeters(); };
$('vol').oninput = () => { if (window.GrooveMixer) window.GrooveMixer.setMasterVolume(Number($('vol').value) / 100); else if (masterGain) masterGain.gain.value = $('vol').value / 100; };
$('hatGhostVel').oninput = () => { $('hatGhostVal').textContent = $('hatGhostVel').value + '%'; renderDrums(); };
$('kickAccVel').oninput = () => { $('kickAccVal').textContent = $('kickAccVel').value + '%'; renderDrums(); };

document.querySelectorAll('.tabs button').forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll('.tabs button').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    ['drums','acid','poly'].forEach(t => $('tab-' + t).classList.toggle('hidden', btn.dataset.tab !== t));
  };
});

$('bassMute').onclick = () => { bassMute = !bassMute; $('bassMute').classList.toggle('on', bassMute); renderMeters(); };
$('bassSolo').onclick = () => { bassSolo = !bassSolo; $('bassSolo').classList.toggle('on', bassSolo); renderMeters(); };

$('drumPreset').innerHTML = Object.keys(DRUM_PRESETS).map(k => `<option>${k}</option>`).join('');
$('drumPreset').onchange = () => loadDrumPreset($('drumPreset').value);
$('bassPreset').innerHTML = Object.keys(BASS_PRESETS).map(k => `<option>${k}</option>`).join('');
$('bassPreset').onchange = () => loadBassPreset($('bassPreset').value);
$('polyPreset').innerHTML = Object.keys(POLY_PRESETS).map(k => `<option>${k}</option>`).join('');
$('polyPreset').onchange = () => loadPolyPreset($('polyPreset').value);

$('midiBtn').onclick = () => {
  if(window.GrooveSongImport?.ownsTransport())return;
  const events = [];
  const drumNotes = [36, 38, 42, 46, 37];
  const totalSteps = isAbacEnabled() ? 128 : 64;
  for (let s = 0; s < totalSteps; s++) {
    const tickPos = s * 120;
    const s16 = s % 16;
    const section = getAbacSection(Math.floor(s / 16));
    drumNotes.forEach((dn, idx) => {
      const hit = getEffectiveDrumStep(idx, s16, section);
      if (hit && isDrumAudible(idx)) {
        const velMidi = Math.max(1, Math.min(127, Math.round(getStepVelNorm(idx, s16, hit) * 127)));
        events.push([tickPos, 0x99, dn, velMidi], [tickPos + 60, 0x89, dn, 0]);
      }
    });
    const bNote = getEffectiveBassNote(s16, section);
    if (bNote && (anyTrackSolo() ? bassSolo : !bassMute)) {
      const forceAcc = isAbacEnabled() && ((section === 'B' && (s16 === 7 || s16 === 15)) || (section === 'D' && s16 >= 12));
      const bVel = (bassAcc[s16] || forceAcc) ? 127 : 92;
      const bLen = bassSld[s16] ? 140 : 90;
      events.push([tickPos, 0x90, bNote, bVel], [tickPos + bLen, 0x80, bNote, 0]);
    }
    POLY_LANES.forEach((pl, idx) => {
      const pStep = s % pl.len;
      if (pl.steps[pStep] && isPolyAudible(idx)) {
        let note = pl.scale[pStep % pl.scale.length];
        if (isAbacEnabled() && section === 'B') note = Math.min(96, note + 12);
        events.push([tickPos, 0x91 + idx, note, 95], [tickPos + 90, 0x81 + idx, note, 0]);
      }
    });
  }
  events.sort((a, b) => a[0] - b[0]);
  const track = [];
  let last = 0;
  for (const [pos, st, note, vel] of events) {
    let dt = Math.max(0, pos - last);
    const vlq = [];
    vlq.push(dt & 0x7F);
    while ((dt >>= 7) > 0) vlq.unshift((dt & 0x7F) | 0x80);
    track.push(...vlq, st, note, vel);
    last = pos;
  }
  track.push(0, 0xFF, 0x2F, 0x00);
  const len = track.length;
  const bytes = [
    0x4D,0x54,0x68,0x64,0,0,0,6,0,1,0,1,1,0xE0,
    0x4D,0x54,0x72,0x6B, (len>>24)&255,(len>>16)&255,(len>>8)&255,len&255, ...track
  ];
  const blob = new Blob([new Uint8Array(bytes)], { type: 'audio/midi' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = isAbacEnabled() ? 'groove-studio-v7-abac-8bar.mid' : 'groove-studio-v7.mid';
  a.click();
};

loadDrumPreset('70s Disco 4/4');
loadBassPreset('Phuture - Acid Tracks');
renderPolyLanes();
renderAbac();
renderMeters();
