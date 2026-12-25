(function () {
  function initSamplerUI() {
    if (document.getElementById('tab-samples')) return;
    const tabsBar = document.querySelector('.tabs');
    const app = document.querySelector('.app');
    if (!tabsBar || !app) return;

    // 1. Add Tab 4 Button
    const tabBtn = document.createElement('button');
    tabBtn.dataset.tab = 'samples';
    tabBtn.textContent = '4. Samples & Vocals';
    tabsBar.appendChild(tabBtn);

    // 2. Create Tab 4 Panel
    const panel = document.createElement('section');
    panel.id = 'tab-samples';
    panel.className = 'panel hidden';
    panel.innerHTML = `
      <div class="row" style="justify-content:space-between;">
        <div class="row" style="gap:10px;">
          <strong style="font-size:13px;">Classic Vocals & Sample Pads (4 Slots)</strong>
          <label class="control">Sampler Vol <input id="samplerVol" type="range" min="0" max="130" value="95" /><span id="samplerVolVal">95%</span></label>
          <label class="control">Vocal Vibe
            <select id="vocalVibe" style="padding:3px 7px;font-size:11px;">
              <option value="house">Classic Chicago House</option>
              <option value="rave">90s Rave / Warehouse</option>
              <option value="electro">808 Electro Vocoder</option>
              <option value="dub">Dub Siren & Echo</option>
            </select>
          </label>
        </div>
        <div class="hint">Built-in classic vocal synths & speech ready • Or load your own .wav/.mp3 • Press [Q / W / E / R] to fire live</div>
      </div>
      <div id="samplerSlots" style="display:flex;flex-direction:column;gap:8px;"></div>
    `;

    const patternDock = document.getElementById('patternDock');
    if (patternDock) {
      app.insertBefore(panel, patternDock);
    } else {
      app.appendChild(panel);
    }

    // Event delegation on tabsBar so all 4 tabs switch reliably
    tabsBar.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-tab]');
      if (!btn) return;
      tabsBar.querySelectorAll('button').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      ['drums', 'acid', 'poly', 'samples'].forEach(t => {
        const sec = document.getElementById('tab-' + t);
        if (sec) sec.classList.toggle('hidden', btn.dataset.tab !== t);
      });
    });

    const PAD_KEYS = ['Q', 'W', 'E', 'R'];
    const PAD_COLORS = ['alt', 'purp', 'grn', ''];

    const CLASSIC_VOCAL_BANKS = {
      house: [
        { label: '"Jack Your Body"', phrase: 'Jack your body', f1: 730, f2: 1090, f3: 2440, baseF: 196, dur: 0.34, style: 'diva' },
        { label: '"Can You Feel It"', phrase: 'Can you feel it', f1: 530, f2: 1840, f3: 2480, baseF: 261.63, dur: 0.38, style: 'choir' },
        { label: '"Let\'s Groove!"', phrase: 'Let us groove', f1: 570, f2: 840, f3: 2410, baseF: 220, dur: 0.30, style: 'talkbox' },
        { label: '"Work It!"', phrase: 'Work it', f1: 440, f2: 1020, f3: 2240, baseF: 164.81, dur: 0.22, style: 'chant' }
      ],
      rave: [
        { label: '"Pump Up The Jam"', phrase: 'Pump up the jam', f1: 660, f2: 1720, f3: 2410, baseF: 246.94, dur: 0.36, style: 'diva' },
        { label: '"Acieed!" Scream', phrase: 'Acid!', f1: 860, f2: 2050, f3: 2850, baseF: 392.00, dur: 0.42, style: 'choir' },
        { label: '"Everybody In"', phrase: 'Everybody in the place', f1: 530, f2: 1840, f3: 2480, baseF: 293.66, dur: 0.35, style: 'chant' },
        { label: 'Rave Horn Stab', phrase: '', f1: 900, f2: 1500, f3: 2600, baseF: 220, dur: 0.32, style: 'horn' }
      ],
      electro: [
        { label: '"Planet Rock"', phrase: 'Planet rock', f1: 490, f2: 1350, f3: 2150, baseF: 130.81, dur: 0.35, style: 'vocoder' },
        { label: '"Freak-A-Zoid"', phrase: 'Freak a zoid', f1: 390, f2: 1990, f3: 2550, baseF: 146.83, dur: 0.36, style: 'vocoder' },
        { label: '"Boogie Down"', phrase: 'Boogie down', f1: 440, f2: 1020, f3: 2240, baseF: 110.00, dur: 0.32, style: 'talkbox' },
        { label: '808 Laser Vox', phrase: '', f1: 1200, f2: 2400, f3: 3200, baseF: 440, dur: 0.24, style: 'laser' }
      ],
      dub: [
        { label: '"Dub Wise!"', phrase: 'Dub wise', f1: 570, f2: 840, f3: 2410, baseF: 146.83, dur: 0.40, style: 'chant' },
        { label: '"Sound System"', phrase: 'Sound system', f1: 730, f2: 1090, f3: 2440, baseF: 174.61, dur: 0.42, style: 'vocoder' },
        { label: 'King Tubby Siren', phrase: '', f1: 800, f2: 1600, f3: 2500, baseF: 520, dur: 0.55, style: 'siren' },
        { label: 'Dub Rim Echo', phrase: '', f1: 1100, f2: 1900, f3: 2700, baseF: 330, dur: 0.18, style: 'horn' }
      ]
    };

    const slots = [
      { presetIdx: 0, customName: null, buffer: null, pitch: 1.0, reverse: false, mute: false, speechOn: true, steps: [1,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0] },
      { presetIdx: 1, customName: null, buffer: null, pitch: 1.0, reverse: false, mute: false, speechOn: true, steps: [0,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0] },
      { presetIdx: 2, customName: null, buffer: null, pitch: 1.0, reverse: false, mute: false, speechOn: false, steps: [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,1,0] },
      { presetIdx: 3, customName: null, buffer: null, pitch: 1.0, reverse: false, mute: false, speechOn: false, steps: [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0] }
    ];

    const loads=slots.map(()=>({epoch:0,playEpoch:0,starting:0,pending:false,controller:null,localMode:false,active:new Set()}));
    const MAX_PAD_VOICES=8;
    const validSlot=i=>Number.isInteger(i)&&i>=0&&i<slots.length;
    const escapeText=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    function stopOwned(i){const l=loads[i];l.playEpoch++;for(const {source,gain} of l.active){source.onended=null;try{source.stop();}catch{}try{source.disconnect();}catch{}try{gain.disconnect();}catch{}}l.active.clear();}
    function clearOwned(i){const l=loads[i];l.epoch++;l.controller?.abort();stopOwned(i);slots[i].buffer=null;slots[i].customName=null;}
    function getActiveBank() {
      const vibeEl = document.getElementById('vocalVibe');
      const vibe = (vibeEl && vibeEl.value) || 'house';
      return CLASSIC_VOCAL_BANKS[vibe] || CLASSIC_VOCAL_BANKS.house;
    }

    function triggerClassicVocalSynth(idx, t) {
      if (typeof ctx === 'undefined' || !ctx || typeof masterGain === 'undefined' || !masterGain) return;
      const bank = getActiveBank();
      const item = bank[slots[idx].presetIdx % bank.length];
      const pitch = slots[idx].pitch;
      const vol = (Number(document.getElementById('samplerVol').value) / 100) * 0.28;
      const dur = item.dur / Math.max(0.6, pitch);

      if (item.style === 'siren') {
        const o = ctx.createOscillator(), lfo = ctx.createOscillator(), lfoG = ctx.createGain(), g = ctx.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(item.baseF * pitch, t);
        o.frequency.exponentialRampToValueAtTime(item.baseF * 0.55 * pitch, t + dur);
        lfo.frequency.value = 7.5;
        lfoG.gain.value = 55;
        lfo.connect(lfoG); lfoG.connect(o.frequency);
        g.gain.setValueAtTime(vol * 0.85, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        o.connect(g); g.connect(masterGain);
        o.start(t); lfo.start(t); o.stop(t + dur + 0.02); lfo.stop(t + dur + 0.02);
        return;
      }

      if (item.style === 'horn' || item.style === 'laser') {
        const freqs = item.style === 'horn' ? [item.baseF, item.baseF * 1.25, item.baseF * 1.5] : [item.baseF * 2];
        freqs.forEach(fr => {
          const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
          o.type = item.style === 'horn' ? 'sawtooth' : 'sine';
          o.frequency.setValueAtTime(fr * pitch, t);
          if (item.style === 'laser') o.frequency.exponentialRampToValueAtTime(75, t + dur);
          f.type = 'lowpass';
          f.frequency.setValueAtTime(2400, t);
          f.frequency.exponentialRampToValueAtTime(420, t + dur);
          g.gain.setValueAtTime(vol * (item.style === 'horn' ? 0.45 : 0.9), t);
          g.gain.exponentialRampToValueAtTime(0.001, t + dur);
          o.connect(f); f.connect(g); g.connect(masterGain);
          o.start(t); o.stop(t + dur + 0.02);
        });
        return;
      }

      const carrier = ctx.createOscillator();
      carrier.type = 'sawtooth';
      const startF = item.baseF * pitch;
      carrier.frequency.setValueAtTime(item.style === 'diva' ? startF * 0.92 : startF, t);
      if (item.style === 'diva') {
        carrier.frequency.exponentialRampToValueAtTime(startF * 1.12, t + dur * 0.45);
        carrier.frequency.exponentialRampToValueAtTime(startF, t + dur);
      }

      const vib = ctx.createOscillator(), vibG = ctx.createGain();
      vib.frequency.value = 5.8;
      vibG.gain.value = item.style === 'vocoder' ? 1.5 : 6.0;
      vib.connect(vibG); vibG.connect(carrier.frequency);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(vol, t + 0.025);
      env.gain.exponentialRampToValueAtTime(0.001, t + dur);

      const formants = [
        { f: item.f1, q: item.style === 'vocoder' ? 11 : 6.5, g: 1.0 },
        { f: item.f2, q: item.style === 'vocoder' ? 13 : 8.0, g: 0.75 },
        { f: item.f3, q: 10, g: 0.45 }
      ];

      formants.forEach(fm => {
        const bp = ctx.createBiquadFilter();
        const fg = ctx.createGain();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(fm.f * Math.pow(pitch, 0.35), t);
        bp.frequency.exponentialRampToValueAtTime(fm.f * 0.82 * Math.pow(pitch, 0.35), t + dur);
        bp.Q.value = fm.q;
        fg.gain.value = fm.g;
        carrier.connect(bp);
        bp.connect(fg);
        fg.connect(env);
      });

      env.connect(masterGain);
      carrier.start(t); vib.start(t);
      carrier.stop(t + dur + 0.03); vib.stop(t + dur + 0.03);

      if (slots[idx].speechOn && item.phrase && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(item.phrase);
          utter.rate = Math.min(1.6, Math.max(0.7, 1.15 * pitch));
          utter.pitch = Math.min(1.8, Math.max(0.5, (item.style === 'diva' ? 1.35 : 0.85) * pitch));
          utter.volume = Math.min(1, Number(document.getElementById('samplerVol').value) / 100);
          window.speechSynthesis.speak(utter);
        } catch (e) {}
      }
    }

    window.fireSamplePad = async (idx, when) => {
      if(!validSlot(idx)||window.GrooveSongImport?.ownsTransport?.()||slots[idx].mute||(loads[idx].localMode&&!slots[idx].buffer))return;
      const l=loads[idx],run=l.epoch,playRun=l.playEpoch;
      if(l.active.size+l.starting>=MAX_PAD_VOICES)return;
      l.starting++;
      try {
      try{if (typeof initAudio === 'function') initAudio();
        if (typeof ctx !== 'undefined' && ctx && ctx.state === 'suspended') await ctx.resume();
      }catch(_){return;}
      if(run!==l.epoch||playRun!==l.playEpoch||typeof ctx==='undefined'||!ctx||ctx.state!=='running'||window.GrooveSongImport?.ownsTransport?.()||slots[idx].mute||(l.localMode&&!slots[idx].buffer)||l.active.size>=MAX_PAD_VOICES)return;
      const t = when || (typeof ctx !== 'undefined' && ctx ? ctx.currentTime : 0);
      const slot = slots[idx];
      if (!slot.buffer) {
        triggerClassicVocalSynth(idx, t);
        return;
      }

      let playBuf = slot.buffer;
      if (slot.reverse) {
        playBuf = ctx.createBuffer(slot.buffer.numberOfChannels, slot.buffer.length, slot.buffer.sampleRate);
        for (let ch = 0; ch < slot.buffer.numberOfChannels; ch++) {
          const src = slot.buffer.getChannelData(ch);
          const dst = playBuf.getChannelData(ch);
          for (let i = 0; i < src.length; i++) dst[i] = src[src.length - 1 - i];
        }
      }

      const srcNode = ctx.createBufferSource();
      srcNode.buffer = playBuf;
      srcNode.playbackRate.setValueAtTime(slot.pitch, t);

      const g = ctx.createGain();
      const vol = Number(document.getElementById('samplerVol').value) / 100;
      g.gain.setValueAtTime(vol, t);

      srcNode.connect(g);
      g.connect(masterGain);
      const entry={source:srcNode,gain:g};loads[idx].active.add(entry);
      srcNode.onended=()=>{loads[idx].active.delete(entry);try{srcNode.disconnect();g.disconnect();}catch{}};
      try{srcNode.start(t);}catch{loads[idx].active.delete(entry);try{srcNode.disconnect();g.disconnect();}catch{}}
      } finally { l.starting--; }
    };

    window.loadSampleFile = async (idx,input) => {
      if(!validSlot(idx))return;
      const file=input.files&&input.files[0]; if(!file)return;
      const format=String(file.name||'').toLowerCase().match(/\.(wav|mp3)$/)?.[1];
      if(!format||!Number.isInteger(file.size)||file.size<=0||file.size>2*1024*1024){alert('Choose WAV or MP3 up to 2 MiB and three seconds.');input.value='';return;}
      if(!(window.GrooveImportBridge?.canLoad?.()===true&&!window.GrooveSongImport?.ownsTransport?.())){alert('Stop Studio and exit original-song import before loading.');input.value='';return;}
      if(!window.confirm('I own this local one-shot or have permission to use it. Load into this pad?')){input.value='';return;}
      const l=loads[idx];if(l.pending){alert('Previous sample load is still settling.');return;}
      if(!window.GrooveAcidTranscription?.decodeAuthorizedOneShot){alert('Local sample decoder unavailable.');return;}
      clearOwned(idx);l.localMode=true;l.pending=true;const run=++l.epoch,controller=new AbortController();l.controller=controller;renderSampler();
      try{
        const data=await file.arrayBuffer();if(run!==l.epoch||controller.signal.aborted)return;
        if(!(data instanceof ArrayBuffer)||data.byteLength!==file.size)throw Error('File changed.');
        const audioBuf=await window.GrooveAcidTranscription.decodeAuthorizedOneShot(data,{format,authorized:true,signal:controller.signal});
        if(run!==l.epoch||controller.signal.aborted)return;
        if(!(window.GrooveImportBridge?.canLoad?.()===true&&!window.GrooveSongImport?.ownsTransport?.()))throw Error('Transport changed during load.');
        slots[idx].buffer=audioBuf;slots[idx].customName=String(file.name).replace(/\.[^/.]+$/,'').slice(0,24);
      }catch(err){if(run===l.epoch&&!controller.signal.aborted)alert(String(err?.message||'Cannot load sample.'));}
      finally{l.pending=false;l.controller=null;renderSampler();}
    };
    window.clearSampleFile = idx => {if(!validSlot(idx))return;clearOwned(idx);loads[idx].localMode=true;renderSampler();};
    window.useClassicSample = idx => {if(!validSlot(idx))return;clearOwned(idx);loads[idx].localMode=false;renderSampler();};
    window.GrooveSamplerLocal=Object.freeze({stopAll:()=>{for(let i=0;i<slots.length;i++)stopOwned(i);},hasActive:()=>loads.some(l=>l.active.size>0||l.starting>0),hasPending:()=>loads.some(l=>l.pending),clearPortableSources:()=>{for(let i=0;i<slots.length;i++){clearOwned(i);loads[i].localMode=true;}renderSampler();}});
    window.addEventListener('pagehide',()=>{for(let i=0;i<slots.length;i++)clearOwned(i);});

    window.toggleSampleStep = (idx, s) => {
      slots[idx].steps[s] = slots[idx].steps[s] ? 0 : 1;
      renderSampler();
    };

    window.updateSampleParam = (idx, key, val) => {
      if(!validSlot(idx))return;
      slots[idx][key] = val;
      if(key==='mute'&&slots[idx].mute)stopOwned(idx);
      if (key === 'mute' || key === 'speechOn') renderSampler();
    };

    window.toggleSampleMute = (idx) => {
      if(!validSlot(idx))return;
      slots[idx].mute = !slots[idx].mute;
      if(slots[idx].mute)stopOwned(idx);
      renderSampler();
    };

    function renderSampler() {
      const container = document.getElementById('samplerSlots');
      if (!container) return;
      const bank = getActiveBank();
      container.innerHTML = slots.map((sl, idx) => {
        const preset = bank[sl.presetIdx % bank.length];
        const padLabel = loads[idx].localMode?(sl.customName||(loads[idx].pending?'Loading local one-shot…':'Local one-shot empty')):preset.label;
        return `
        <div class="poly-lane">
          <div class="row" style="justify-content:space-between;">
            <div class="row" style="gap:8px;">
              <button class="primary" style="min-width:148px;" onclick="fireSamplePad(${idx})">[${PAD_KEYS[idx]}] ${escapeText(padLabel)}</button>
              <label style="background:#10141c;border:1px solid #2c3446;border-radius:6px;padding:4px 8px;font-size:11px;cursor:pointer;">
                Load WAV/MP3 <input type="file" accept=".wav,.mp3,audio/wav,audio/mpeg" style="display:none;" onchange="loadSampleFile(${idx}, this)" />
              </label>
              ${loads[idx].localMode ? `<button style="padding:4px 7px;font-size:11px;" onclick="clearSampleFile(${idx})">Clear local</button><button onclick="useClassicSample(${idx})">Use Classic</button>` : `
              <label class="control" title="Layer spoken classic phrase alongside formant synth">
                <input type="checkbox" ${sl.speechOn ? 'checked' : ''} onchange="updateSampleParam(${idx}, 'speechOn', this.checked)" /> Voice
              </label>`}
              <label class="control">Pitch
                <input type="range" min="0.5" max="2.0" step="0.05" value="${sl.pitch}" style="width:65px;"
                  oninput="updateSampleParam(${idx}, 'pitch', Number(this.value)); this.nextElementSibling.textContent = Number(this.value).toFixed(2) + 'x';" />
                <span>${sl.pitch.toFixed(2)}x</span>
              </label>
              <label class="control">
                <input type="checkbox" ${sl.reverse ? 'checked' : ''} onchange="updateSampleParam(${idx}, 'reverse', this.checked)" /> Rev
              </label>
            </div>
            <div class="ms">
              <button class="mute ${sl.mute ? 'on' : ''}" onclick="toggleSampleMute(${idx})">M</button>
            </div>
          </div>
          <div class="steps">
            ${sl.steps.map((v, s) => `<button class="step ${PAD_COLORS[idx]} ${v ? 'on' : ''}" data-step="${s}" onclick="toggleSampleStep(${idx}, ${s})">${v ? '●' : s + 1}</button>`).join('')}
          </div>
        </div>
      `;
      }).join('');
    }

    document.getElementById('samplerVol').oninput = (e) => {
      document.getElementById('samplerVolVal').textContent = e.target.value + '%';
    };
    document.getElementById('vocalVibe').onchange = renderSampler;

    const origTick = window.tick;
    if (typeof origTick === 'function') {
      window.tick = function () {
        if (typeof step !== 'undefined' && typeof ctx !== 'undefined' && ctx) {
          const s16 = step % 16;
          const swingEl = document.getElementById('swing');
          const swing = swingEl ? (Number(swingEl.value) - 50) / 50 * 0.04 : 0;
          const t = ctx.currentTime + (s16 % 2 === 1 ? swing : 0);
          slots.forEach((sl, idx) => {
            if (sl.steps[s16] && !sl.mute) {
              window.fireSamplePad(idx, t);
            }
          });
        }
        origTick();
      };
    }

    document.addEventListener('keydown', (e) => {
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      const k = e.key.toUpperCase();
      const padIdx = PAD_KEYS.indexOf(k);
      if (padIdx !== -1) {
        window.fireSamplePad(padIdx);
      }
    });

    renderSampler();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSamplerUI);
  } else {
    initSamplerUI();
  }
})();
