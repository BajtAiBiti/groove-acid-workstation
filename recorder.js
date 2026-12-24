(function () {
  function initRecorder() {
    if (document.getElementById('recWavBtn')) return;
    const transport = document.querySelector('.transport');
    if (!transport) return;

    const btn = document.createElement('button');
    btn.id = 'recWavBtn';
    btn.textContent = '● Rec WAV';
    btn.style.cssText = 'border-color:#ef4444;color:#fca5a5;font-weight:700;min-width:96px;';
    btn.title = 'Record live stereo WAV audio from the post-master output';
    transport.appendChild(btn);

    let isRecording = false, startingRecording = false;
    window.GrooveLegacyRecorderBusy=()=>isRecording||startingRecording;
    let recNode = null;
    let recTap = null, silentGain = null;
    let leftChunks = [];
    let rightChunks = [];
    let recLength = 0;
    let recTimer = null;
    let startTimeMs = 0;

    function formatTime(sec) {
      const m = String(Math.floor(sec / 60)).padStart(2, '0');
      const s = String(Math.floor(sec % 60)).padStart(2, '0');
      return m + ':' + s;
    }

    function encodeWav(leftBuffers, rightBuffers, totalLen, sampleRate) {
      const numChannels = 2;
      const bytesPerSample = 2;
      const dataSize = totalLen * numChannels * bytesPerSample;
      const buffer = new ArrayBuffer(44 + dataSize);
      const view = new DataView(buffer);

      function writeStr(offset, str) {
        for (let i = 0; i < str.length; i++) {
          view.setUint8(offset + i, str.charCodeAt(i));
        }
      }

      writeStr(0, 'RIFF');
      view.setUint32(4, 36 + dataSize, true);
      writeStr(8, 'WAVE');
      writeStr(12, 'fmt ');
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true); // PCM
      view.setUint16(22, numChannels, true);
      view.setUint32(24, sampleRate, true);
      view.setUint32(28, sampleRate * numChannels * bytesPerSample, true);
      view.setUint16(32, numChannels * bytesPerSample, true);
      view.setUint16(34, 16, true);
      writeStr(36, 'data');
      view.setUint32(40, dataSize, true);

      let offset = 44;
      for (let b = 0; b < leftBuffers.length; b++) {
        const L = leftBuffers[b];
        const R = rightBuffers[b];
        for (let i = 0; i < L.length; i++) {
          const sL = Math.max(-1, Math.min(1, L[i]));
          const sR = Math.max(-1, Math.min(1, R[i]));
          view.setInt16(offset, sL < 0 ? sL * 0x8000 : sL * 0x7FFF, true);
          view.setInt16(offset + 2, sR < 0 ? sR * 0x8000 : sR * 0x7FFF, true);
          offset += 4;
        }
      }

      return new Blob([view], { type: 'audio/wav' });
    }

    async function startRecording() {
      if (typeof initAudio === 'function') initAudio();
      if (typeof ctx === 'undefined' || !ctx || typeof masterGain === 'undefined' || !masterGain) return;
      if (ctx.state === 'suspended') await ctx.resume();

      const source = window.GrooveMixer ? window.GrooveMixer.output() : masterGain;
      if (!source) return;
      leftChunks = [];
      rightChunks = [];
      recLength = 0;

      // Tap the stable post-master node without breaking playback
      const bufferSize = 4096;
      recNode = ctx.createScriptProcessor(bufferSize, 2, 2);
      recNode.onaudioprocess = (e) => {
        if (!isRecording) return;
        const inL = e.inputBuffer.getChannelData(0);
        const inR = e.inputBuffer.numberOfChannels > 1 ? e.inputBuffer.getChannelData(1) : inL;
        leftChunks.push(new Float32Array(inL));
        rightChunks.push(new Float32Array(inR));
        recLength += inL.length;
      };

      // Silent monitor path so ScriptProcessor stays active in all browsers without doubling volume
      silentGain = ctx.createGain();
      silentGain.gain.value = 0;

      recTap = source;
      recTap.connect(recNode);
      recNode.connect(silentGain);
      silentGain.connect(ctx.destination);

      isRecording = true;
      startTimeMs = Date.now();
      btn.style.background = '#ef4444';
      btn.style.color = '#ffffff';
      btn.textContent = '■ 00:00';

      recTimer = setInterval(() => {
        const elapsed = (Date.now() - startTimeMs) / 1000;
        btn.textContent = '■ ' + formatTime(elapsed);
      }, 250);
    }

    function stopRecording() {
      isRecording = false;
      clearInterval(recTimer);
      recTimer = null;

      if (recNode) {
        try { recTap?.disconnect(recNode); } catch (_) {}
        try { recNode.disconnect(); } catch (_) {}
        recNode.onaudioprocess = null;
        recNode = null;
      }
      if (silentGain) { try { silentGain.disconnect(); } catch (_) {} silentGain = null; }
      recTap = null;

      btn.style.background = '#1f2532';
      btn.style.color = '#fca5a5';
      btn.textContent = '● Rec WAV';

      if (recLength > 0 && typeof ctx !== 'undefined' && ctx) {
        const wavBlob = encodeWav(leftChunks, rightChunks, recLength, ctx.sampleRate);
        const url = URL.createObjectURL(wavBlob);
        const a = document.createElement('a');
        const ts = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
        a.href = url;
        a.download = `groove-studio-${ts}.wav`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
      }

      leftChunks = [];
      rightChunks = [];
      recLength = 0;
    }

    btn.onclick = () => {
      if (!isRecording) {
        if(startingRecording||window.GrooveSongImport?.ownsTransport())return;
        startingRecording=true;startRecording().finally(()=>{startingRecording=false;});
      } else {
        stopRecording();
      }
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initRecorder);
  } else {
    initRecorder();
  }
})();
