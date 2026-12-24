(function () {
  const KITS = {
    '909': { kick: '909', snare: '909', ch: '909', oh: '909', perc: '909' },
    '808': { kick: '808', snare: '808', ch: '808', oh: '808', perc: '808' },
    '707': { kick: '707', snare: '707', ch: '707', oh: '707', perc: '707' }
  };

  const voiceModels = ['909', '909', '909', '909', '909'];

  function getOut() {
    return (typeof masterGain !== 'undefined' && masterGain) ? masterGain : ctx.destination;
  }

  function makeNoiseBuf(dur) {
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  function synthKick(t, vel = 0.95) {
    if (!ctx) return;
    const m = voiceModels[0];
    const out = getOut();
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine';
    if (m === '808') {
      o.frequency.setValueAtTime(115, t);
      o.frequency.exponentialRampToValueAtTime(36, t + 0.22);
      g.gain.setValueAtTime(1.0 * vel, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.46);
    } else if (m === '707') {
      o.frequency.setValueAtTime(165, t);
      o.frequency.exponentialRampToValueAtTime(52, t + 0.09);
      g.gain.setValueAtTime(0.9 * vel, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.19);
    } else {
      o.frequency.setValueAtTime(155, t);
      o.frequency.exponentialRampToValueAtTime(44, t + 0.13);
      g.gain.setValueAtTime(0.95 * vel, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.27);
    }
  }

  function synthNoiseVoice(t, dur, hp, gainAmt, isOpenHat) {
    if (!ctx) return;
    const out = getOut();
    let idx = 1;
    if (isOpenHat) idx = 3;
    else if (hp && hp >= 5000) idx = 2;
    else if (dur <= 0.08) idx = 4;

    const m = voiceModels[idx];

    if (idx === 1) {
      // Snare / Clap
      const s = ctx.createBufferSource(); s.buffer = makeNoiseBuf(m === '808' ? 0.18 : 0.14);
      const f = ctx.createBiquadFilter();
      f.type = m === '707' ? 'highpass' : 'bandpass';
      f.frequency.value = m === '808' ? 1600 : (m === '707' ? 1100 : 1300);
      f.Q.value = m === '808' ? 1.4 : 0.9;
      const g = ctx.createGain();
      g.gain.setValueAtTime(gainAmt * (m === '909' ? 1.05 : 0.95), t);
      g.gain.exponentialRampToValueAtTime(0.001, t + (m === '808' ? 0.18 : 0.14));
      s.connect(f); f.connect(g); g.connect(out);
      s.start(t); s.stop(t + 0.2);

      if (m !== '707') {
        const body = ctx.createOscillator(), bg = ctx.createGain();
        body.type = 'triangle';
        body.frequency.setValueAtTime(m === '808' ? 185 : 210, t);
        body.frequency.exponentialRampToValueAtTime(95, t + 0.08);
        bg.gain.setValueAtTime(gainAmt * 0.55, t);
        bg.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
        body.connect(bg); bg.connect(out);
        body.start(t); body.stop(t + 0.1);
      }
      return;
    }

    if (idx === 2 || idx === 3) {
      // Closed Hat (2) or Open Hat (3)
      const d = isOpenHat
        ? (m === '808' ? 0.32 : (m === '707' ? 0.19 : 0.24))
        : (m === '808' ? 0.035 : (m === '707' ? 0.05 : 0.045));
      const freq = m === '808' ? 8200 : (m === '707' ? 6200 : 7200);
      const s = ctx.createBufferSource(); s.buffer = makeNoiseBuf(d);
      const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(Math.max(0.001, gainAmt), t);
      g.gain.exponentialRampToValueAtTime(0.001, t + d);
      s.connect(f); f.connect(g); g.connect(out);
      s.start(t); s.stop(t + d + 0.02);
      if (isOpenHat && typeof activeOpenHatGain !== 'undefined') {
        activeOpenHatGain = g;
      }
      return;
    }

    // Rim / Perc (4)
    if (m === '808') {
      // 808 Cowbell / Clave ping
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(780, t);
      o.frequency.exponentialRampToValueAtTime(540, t + 0.06);
      g.gain.setValueAtTime(gainAmt * 0.9, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.08);
    } else if (m === '707') {
      // 707 Rimshot click
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'square';
      o.frequency.setValueAtTime(420, t);
      o.frequency.exponentialRampToValueAtTime(190, t + 0.035);
      g.gain.setValueAtTime(gainAmt * 0.7, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.05);
    } else {
      // 909 Crisp Perc
      const s = ctx.createBufferSource(); s.buffer = makeNoiseBuf(0.055);
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2200; f.Q.value = 2.5;
      const g = ctx.createGain();
      g.gain.setValueAtTime(gainAmt, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
      s.connect(f); f.connect(g); g.connect(out); s.start(t); s.stop(t + 0.065);
    }
  }

  window.setDrumVoiceModel = (idx, val) => {
    voiceModels[idx] = val;
  };

  window.applyDrumKit = (kitName) => {
    const k = KITS[kitName];
    if (!k) return;
    voiceModels[0] = k.kick;
    voiceModels[1] = k.snare;
    voiceModels[2] = k.ch;
    voiceModels[3] = k.oh;
    voiceModels[4] = k.perc;
    if (typeof renderDrums === 'function') renderDrums();
  };

  function injectSelectors() {
    const tabDrums = document.getElementById('tab-drums');
    if (tabDrums && !document.getElementById('kitSelectBar')) {
      const topRow = tabDrums.querySelector('.row .row') || tabDrums.querySelector('.row');
      if (topRow) {
        const lbl = document.createElement('label');
        lbl.id = 'kitSelectBar';
        lbl.className = 'control';
        lbl.innerHTML = `Kit <select id="globalKitSel" onchange="applyDrumKit(this.value)">
          <option value="909">909 Techno</option>
          <option value="808">808 Electro</option>
          <option value="707">707 House</option>
        </select>`;
        topRow.insertBefore(lbl, topRow.children[1] || null);
      }
    }

    const heads = document.querySelectorAll('#drumLanes .lane-head');
    heads.forEach((head, idx) => {
      if (head.querySelector('.drum-model-sel')) return;
      const sel = document.createElement('select');
      sel.className = 'drum-model-sel';
      sel.style.cssText = 'padding:2px 4px;font-size:10px;margin-left:auto;margin-right:4px;';
      sel.innerHTML = ['909', '808', '707']
        .map(m => `<option value="${m}" ${voiceModels[idx] === m ? 'selected' : ''}>${m}</option>`)
        .join('');
      sel.onchange = () => window.setDrumVoiceModel(idx, sel.value);
      const msDiv = head.querySelector('.ms');
      head.insertBefore(sel, msDiv || null);
    });
  }

  function init() {
    window.playKick = synthKick;
    window.playNoise = synthNoiseVoice;

    if (typeof window.renderDrums === 'function') {
      const origRenderDrums = window.renderDrums;
      window.renderDrums = function () {
        origRenderDrums();
        injectSelectors();
      };
    }
    injectSelectors();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
