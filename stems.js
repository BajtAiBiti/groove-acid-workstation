(function () {
  function encodeWav16(left, right, sampleRate) {
    const length = left.length;
    const buffer = new ArrayBuffer(44 + length * 4);
    const view = new DataView(buffer);
    const writeStr = (off, str) => {
      for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
    };

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + length * 4, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 2, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 4, true);
    view.setUint16(32, 4, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, length * 4, true);

    let offset = 44;
    for (let i = 0; i < length; i++) {
      const l = Math.max(-1, Math.min(1, left[i]));
      const r = Math.max(-1, Math.min(1, right[i]));
      view.setInt16(offset, l < 0 ? l * 0x8000 : l * 0x7FFF, true);
      view.setInt16(offset + 2, r < 0 ? r * 0x8000 : r * 0x7FFF, true);
      offset += 4;
    }
    return new Blob([buffer], { type: 'audio/wav' });
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function initStemsExporter() {
    if (document.getElementById('exportStemsBtn')) return;
    const midiBtn = document.getElementById('midiBtn');
    if (!midiBtn || !midiBtn.parentNode) return;

    const wrap = document.createElement('div');
    wrap.style.cssText = 'display:inline-flex;align-items:center;gap:4px;';
    wrap.innerHTML = `
      <select id="stemBarsSel" title="Loop length in bars for WAV stem bounce" style="padding:5px 6px;font-size:12px;">
        <option value="2">2 Bars</option>
        <option value="4" selected>4 Bars</option>
        <option value="8">8 Bars</option>
      </select>
      <button id="exportStemsBtn" style="background:#1f2532;border:1px solid #22d3ee;color:#22d3ee;font-weight:700;padding:6px 10px;font-size:12px;" title="Bounce separate bar-aligned .wav stems (Drums, 303 Bass, Polymeters, Chords) for FL Studio">
        Export Stems (.wav)
      </button>
    `;
    midiBtn.parentNode.insertBefore(wrap, midiBtn.nextSibling);

    let isBouncing = false, startingBounce = false;
    window.GrooveLegacyBounceBusy=()=>isBouncing||startingBounce;

    document.getElementById('exportStemsBtn').onclick = async () => {
      if (isBouncing || startingBounce || window.GrooveSongImport?.ownsTransport()) return;
      startingBounce=true;
      try{if (typeof initAudio === 'function') initAudio();if (!ctx) return;if (ctx.state === 'suspended') await ctx.resume();}finally{startingBounce=false;}

      const btn = document.getElementById('exportStemsBtn');
      const numBars = Number(document.getElementById('stemBarsSel').value) || 4;
      const totalSteps = numBars * 16;
      const bpm = Number(document.getElementById('bpm').value) || 122;
      const stepSec = (60 / bpm) / 4;
      const totalMs = Math.round(totalSteps * stepSec * 1000);

      // Save current mute/solo states so we can restore cleanly after bouncing
      const savedDrums = (typeof laneState !== 'undefined')
        ? laneState.map(l => ({ mute: l.mute, solo: l.solo }))
        : [];
      const savedBass = {
        mute: typeof bassMute !== 'undefined' ? bassMute : false,
        solo: typeof bassSolo !== 'undefined' ? bassSolo : false
      };
      const savedPolys = (typeof POLY_LANES !== 'undefined')
        ? POLY_LANES.map(p => ({ mute: p.mute, solo: p.solo }))
        : [];
      const chordMuteBtn = document.getElementById('chordMute');
      const savedChordMute = chordMuteBtn ? chordMuteBtn.classList.contains('on') : false;

      const wasPlaying = typeof playing !== 'undefined' ? playing : false;
      const playBtn = document.getElementById('playBtn');
      if (wasPlaying && playBtn) playBtn.click();

      const stems = [
        { name: '01-Drums', mode: 'drums' },
        { name: '02-303-Bass', mode: 'bass' },
        { name: '03-Polymeters', mode: 'poly' }
      ];
      if (chordMuteBtn) {
        stems.push({ name: '04-Chord-Stabs', mode: 'chords' });
      }

      isBouncing = true;
      btn.disabled = true;

      // Tap masterGain silently into a ScriptProcessor for exact sample capture
      const tapNode = ctx.createScriptProcessor(4096, 2, 2);
      const silentGain = ctx.createGain();
      silentGain.gain.value = 0;
      const outSource = (typeof masterGain !== 'undefined' && masterGain) ? masterGain : ctx.destination;
      outSource.connect(tapNode);
      tapNode.connect(silentGain);
      silentGain.connect(ctx.destination);

      let chunksL = [];
      let chunksR = [];
      let capturing = false;

      tapNode.onaudioprocess = (e) => {
        if (!capturing) return;
        chunksL.push(new Float32Array(e.inputBuffer.getChannelData(0)));
        chunksR.push(new Float32Array(e.inputBuffer.getChannelData(1)));
      };

      function isolateStem(mode) {
        if (typeof laneState !== 'undefined') {
          laneState.forEach((l, i) => {
            l.solo = false;
            l.mute = mode === 'drums' ? savedDrums[i].mute : true;
          });
        }
        if (typeof bassMute !== 'undefined') {
          bassSolo = false;
          bassMute = mode === 'bass' ? savedBass.mute : true;
        }
        if (typeof POLY_LANES !== 'undefined') {
          POLY_LANES.forEach((p, i) => {
            p.solo = false;
            p.mute = mode === 'poly' ? savedPolys[i].mute : true;
          });
        }
        if (chordMuteBtn) {
          const shouldMute = mode === 'chords' ? savedChordMute : true;
          if (chordMuteBtn.classList.contains('on') !== shouldMute) chordMuteBtn.click();
        }
      }

      function restoreAll() {
        if (typeof laneState !== 'undefined') {
          laneState.forEach((l, i) => {
            l.mute = savedDrums[i].mute;
            l.solo = savedDrums[i].solo;
          });
        }
        if (typeof bassMute !== 'undefined') {
          bassMute = savedBass.mute;
          bassSolo = savedBass.solo;
        }
        if (typeof POLY_LANES !== 'undefined') {
          POLY_LANES.forEach((p, i) => {
            p.mute = savedPolys[i].mute;
            p.solo = savedPolys[i].solo;
          });
        }
        if (chordMuteBtn && chordMuteBtn.classList.contains('on') !== savedChordMute) {
          chordMuteBtn.click();
        }
        if (typeof renderDrums === 'function') renderDrums();
        if (typeof renderPolyLanes === 'function') renderPolyLanes();
      }

      try {
        for (let idx = 0; idx < stems.length; idx++) {
          const st = stems[idx];
          btn.textContent = `Bouncing ${idx + 1}/${stems.length}: ${st.name}...`;
          isolateStem(st.mode);

          chunksL = [];
          chunksR = [];
          if (typeof step !== 'undefined') step = 0;
          if (typeof bar !== 'undefined') bar = 0;

          capturing = true;
          if (playBtn) playBtn.click();

          await new Promise(res => setTimeout(res, totalMs + 140));

          if (playBtn && typeof playing !== 'undefined' && playing) playBtn.click();
          capturing = false;

          const exactSamples = Math.floor(totalSteps * stepSec * ctx.sampleRate);
          const mergedL = new Float32Array(exactSamples);
          const mergedR = new Float32Array(exactSamples);
          let pos = 0;
          for (let c = 0; c < chunksL.length && pos < exactSamples; c++) {
            const len = Math.min(chunksL[c].length, exactSamples - pos);
            mergedL.set(chunksL[c].subarray(0, len), pos);
            mergedR.set(chunksR[c].subarray(0, len), pos);
            pos += len;
          }

          const wavBlob = encodeWav16(mergedL, mergedR, ctx.sampleRate);
          downloadBlob(wavBlob, `groove-studio-${bpm}bpm-${numBars}bars-${st.name}.wav`);
          await new Promise(res => setTimeout(res, 250));
        }
      } finally {
        capturing = false;
        try {
          outSource.disconnect(tapNode);
          tapNode.disconnect();
          silentGain.disconnect();
        } catch (e) {}
        restoreAll();
        isBouncing = false;
        btn.disabled = false;
        btn.textContent = 'Export Stems (.wav)';
      }
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initStemsExporter);
  } else {
    initStemsExporter();
  }
})();
