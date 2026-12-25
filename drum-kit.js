(function () {
  'use strict';
  const baseIds=['909','808','707','606','727'],voiceNames=['Kick','Snare / clap','Closed hat','Open hat','Rim / percussion'];
  const families=[
    ['909','808','707','808','707'],['909','808','707','909','707'],['909','808','707','808','707'],['909','808','707','808','707'],['909','808','707','909','808']
  ];
  const labels=[
    ['909-style punch','808-style deep','707-style short','606-style compact','727-style low percussion'],
    ['909-style snap','808-style soft body','707-style bright','606-style dry','727-style slap'],
    ['909-style crisp','808-style metallic','707-style airy','606-style tight','727-style shaker'],
    ['909-style open','808-style long','707-style short','606-style narrow','727-style wash'],
    ['909-style crisp rim','808-style ping','707-style click','606-style dry rim','727-style percussion ping']
  ];
  const profiles=voiceNames.map((name,i)=>{
    const rows=baseIds.map((id,j)=>Object.freeze({id,label:labels[i][j],family:families[i][j],
      description:id==='606'||id==='727'?'Inspired by compact analog/percussion character; approximate existing synth family, not factory samples.':'Approximate existing synth-family timbre, not factory samples.',
      pitchScale:j===3?1.10:j===4?(i===4?1.32:1.16):1,
      timeScale:j===3?.62:j===4?.76:1,levelScale:j>=3?.88:1}));
    for(const [id,title,base,pitchScale,timeScale,levelScale] of [
      ['909-tight','Tight / short',0,1.08,.65,.90],['808-warm','Warm / extended',1,.91,1.35,.90],['707-bright','Bright / dry',2,1.20,.78,.85]
    ])rows.push(Object.freeze({id,label:name+' · '+title,family:families[i][base],description:'Alternate timbre using the existing '+baseIds[base]+'-style family.',pitchScale,timeScale,levelScale}));
    if(i===4)for(const [id,label,family,pitchScale,timeScale,levelScale] of [
      ['perc-rim-click','Short click / rim','707',1.40,.65,.82],
      ['perc-low-tom','Low tom-like','808',.27,1.75,.85],
      ['perc-shaker','Bright shaker-like','909',2.45,1.45,.75],
      ['perc-clave','Clave-inspired ping','808',1.35,.72,.82]
    ])rows.push(Object.freeze({id,label,family,description:'Approximate alternate percussion timbre using existing synth family; not a factory recording or a match to a specific song.',pitchScale,timeScale,levelScale}));
    return Object.freeze(rows);
  });
  const voiceModels=voiceNames.map(()=> '909'),samples=voiceNames.map(()=>null),pending=voiceNames.map(()=>null),active=voiceNames.map(()=>new Set());
  const sampleTokens=voiceNames.map(()=>0),sessionSnapshots=new WeakMap();let nextToken=0;
  const stopped=()=>window.GrooveImportBridge?.canLoad?.()===true&&!window.GrooveSongImport?.ownsTransport?.();
  const sampleModel='local-sample',valid=i=>Number.isInteger(i)&&i>=0&&i<voiceNames.length;
  const profileFor=(i,id)=>valid(i)?profiles[i].find(p=>p.id===id):null;
  const controlsFor=i=>window.GrooveDrumControls?.getVoice(i)||{tune:0,decay:1};
  function modelsForVoice(index){return valid(index)?Object.freeze(profiles[index].map(({id,label,family,description})=>Object.freeze({id,label,family,description}))):Object.freeze([]);}
  function getVoice(i){
    if(!valid(i))return null;const p=profileFor(i,voiceModels[i]),s=samples[i],v=controlsFor(i);
    return Object.freeze({modelId:voiceModels[i],label:p?.label||(s?'Local one-shot':'Local one-shot (not loaded)'),family:p?.family||'local',
      sampleLoaded:!!s,sampleDuration:s?s.length/s.sampleRate:null,pending:!!pending[i],tune:v.tune,decay:v.decay});
  }
  function stopSample(i){
    for(const {node,gain} of active[i]){node.onended=null;try{node.stop();}catch{}try{node.disconnect();gain.disconnect();}catch{}}
    active[i].clear();
  }
  function clearOneShot(i){if(!valid(i))return false;pending[i]?.abort();stopSample(i);samples[i]=null;sampleTokens[i]=0;syncSelectors();return true;}
  function setModel(i,id){
    if(!valid(i)||!(profileFor(i,id)||(id===sampleModel&&samples[i])))return false;
    if(id!==sampleModel){pending[i]?.abort();stopSample(i);}voiceModels[i]=id;syncSelectors();return true;
  }
  async function loadOneShot(i,file,{authorized=false}={}){
    if(!valid(i)||authorized!==true)throw Error('Confirm an owned or authorized drum one-shot.');
    if(!stopped())throw Error('Stop Studio and exit any original-song import before loading a sample.');
    if(pending[i])throw Error('Previous local one-shot decode is still settling.');
    const format=String(file?.name||'').toLowerCase().match(/\.(wav|mp3)$/)?.[1];
    if(!format||typeof file.arrayBuffer!=='function'||!Number.isInteger(file.size)||file.size<=0||file.size>2*1024*1024)throw Error('Choose a local WAV or MP3 up to 2 MiB.');
    const api=window.GrooveAcidTranscription;if(!api?.decodeImportedSource)throw Error('Local decoder unavailable.');
    clearOneShot(i);voiceModels[i]=sampleModel;const ac=new AbortController();pending[i]=ac;syncSelectors();
    try{
      const bytes=await file.arrayBuffer();if(ac.signal.aborted)return false;
      if(!(bytes instanceof ArrayBuffer)||bytes.byteLength!==file.size)throw Error('Selected file size changed.');
      const meta=format==='wav'?api.readWav(bytes):api.readMp3(bytes);
      if(meta.duration>3+(format==='mp3'?11520/meta.rate:0))throw Error('One-shot must be no more than 3 seconds.');
      const buffer=await api.decodeImportedSource(bytes,{format,authorized:true,instrumental:true,signal:ac.signal,maxDecodedBytes:2*1024*1024});
      if(ac.signal.aborted)return false;
      if(!buffer||!Number.isInteger(buffer.length)||buffer.length<1||![1,2].includes(buffer.numberOfChannels)||!Number.isFinite(buffer.sampleRate)||buffer.sampleRate<16000||buffer.sampleRate>48000||buffer.length/buffer.sampleRate>3||buffer.length*buffer.numberOfChannels*4>2*1024*1024)throw Error('Decoded one-shot exceeds 3 seconds or memory limits.');
      if(!stopped())throw Error('Transport changed during load. Sample not installed.');
      samples[i]=buffer;sampleTokens[i]=++nextToken;voiceModels[i]=sampleModel;return true;
    }catch(error){if(ac.signal.aborted)return false;throw error;}
    finally{if(pending[i]===ac)pending[i]=null;syncSelectors();}
  }
  function snapshot(){const s={models:voiceModels.slice(),voices:voiceNames.map((_,i)=>({tune:controlsFor(i).tune,decay:controlsFor(i).decay}))};sessionSnapshots.set(s,sampleTokens.slice());return s;}
  function restore(data){
    if(!data||!Array.isArray(data.models)||data.models.length!==5||!data.models.every((id,i)=>id===sampleModel||!!profileFor(i,id))||
      !Array.isArray(data.voices)||data.voices.length!==5||!data.voices.every(v=>v&&Number.isInteger(v.tune)&&v.tune>=-12&&v.tune<=12&&Number.isFinite(v.decay)&&v.decay>=.5&&v.decay<=2))return false;
    const tokens=sessionSnapshots.get(data);
    for(let i=0;i<5;i++){pending[i]?.abort();stopSample(i);if(!tokens||tokens[i]!==sampleTokens[i]||!samples[i])clearOneShot(i);voiceModels[i]=data.models[i];window.GrooveDrumControls?.setVoice(i,data.voices[i].tune,data.voices[i].decay);}
    window.GrooveDrumControls?.refresh?.();syncSelectors();return true;
  }
  function playLocal(i,t,velocity){
    // Local one-shot model remains silent on missing/revoked material; never substitute synth.
    const buffer=samples[i];if(!buffer||active[i].size>=24)return;const out=window.GrooveMixer?.input?.(mixerNames[i]);if(!out||!Number.isFinite(t)||!Number.isFinite(velocity)||velocity<=0)return;
    const node=ctx.createBufferSource(),gain=ctx.createGain(),v=controlsFor(i),ratio=Math.pow(2,v.tune/12);
    const originalDuration=buffer.length/buffer.sampleRate,used=Math.min(originalDuration,originalDuration*v.decay),end=t+used/ratio;
    node.buffer=buffer;node.playbackRate.setValueAtTime(ratio,t);
    gain.gain.setValueAtTime(Math.min(1,Math.max(0,velocity)),t);
    gain.gain.setValueAtTime(Math.min(1,Math.max(0,velocity)),Math.max(t,end-.008));gain.gain.linearRampToValueAtTime(0,end);
    node.connect(gain);gain.connect(out);const pair={node,gain};active[i].add(pair);
    node.onended=()=>{active[i].delete(pair);try{node.disconnect();gain.disconnect();}catch{}};
    try{node.start(t,0,used);node.stop(end);}catch(e){active[i].delete(pair);try{node.disconnect();gain.disconnect();}catch{}}
  }
  const mixerNames = ['kick', 'snare', 'ch', 'oh', 'perc'];
  function getOut(idx) {
    return window.GrooveMixer?.input?.(mixerNames[idx]) ||
      ((typeof masterGain !== 'undefined' && masterGain) ? masterGain : ctx.destination);
  }
  function voiceParams(idx,model={pitchScale:1,timeScale:1}) {
    const p = window.GrooveDrumControls?.getVoice(idx) || { tune: 0, decay: 1 };
    const ratio = Math.pow(2, p.tune / 12);
    return {
      pitch: f => Math.max(1, Math.min(f * ratio * model.pitchScale, ctx.sampleRate * 0.49)),
      time: d => d * p.decay * model.timeScale
    };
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
    if(voiceModels[0]===sampleModel){playLocal(0,t,vel);return;}
    const model=profileFor(0,voiceModels[0]),m=model.family;vel*=model.levelScale;
    const out = getOut(0);
    const { pitch, time } = voiceParams(0,model);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine';
    if (m === '808') {
      o.frequency.setValueAtTime(pitch(115), t);
      o.frequency.exponentialRampToValueAtTime(pitch(36), t + time(0.22));
      g.gain.setValueAtTime(1.0 * vel, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + time(0.45));
      o.connect(g); g.connect(out); o.start(t); o.stop(t + time(0.46));
    } else if (m === '707') {
      o.frequency.setValueAtTime(pitch(165), t);
      o.frequency.exponentialRampToValueAtTime(pitch(52), t + time(0.09));
      g.gain.setValueAtTime(0.9 * vel, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + time(0.18));
      o.connect(g); g.connect(out); o.start(t); o.stop(t + time(0.19));
    } else {
      o.frequency.setValueAtTime(pitch(155), t);
      o.frequency.exponentialRampToValueAtTime(pitch(44), t + time(0.13));
      g.gain.setValueAtTime(0.95 * vel, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + time(0.26));
      o.connect(g); g.connect(out); o.start(t); o.stop(t + time(0.27));
    }
  }

  function synthNoiseVoice(t, dur, hp, gainAmt, isOpenHat) {
    if (!ctx) return;
    let idx = 1;
    if (isOpenHat) idx = 3;
    else if (hp && hp >= 5000) idx = 2;
    else if (dur <= 0.08) idx = 4;

    if(voiceModels[idx]===sampleModel){playLocal(idx,t,gainAmt);return;}
    const model=profileFor(idx,voiceModels[idx]),m=model.family;gainAmt*=model.levelScale;
    const out = getOut(idx);
    const { pitch, time } = voiceParams(idx,model);

    if (idx === 1) {
      // Snare / Clap
      const s = ctx.createBufferSource(); s.buffer = makeNoiseBuf(time(m === '808' ? 0.18 : 0.14));
      const f = ctx.createBiquadFilter();
      f.type = m === '707' ? 'highpass' : 'bandpass';
      f.frequency.value = pitch(m === '808' ? 1600 : (m === '707' ? 1100 : 1300));
      f.Q.value = m === '808' ? 1.4 : 0.9;
      const g = ctx.createGain();
      g.gain.setValueAtTime(gainAmt * (m === '909' ? 1.05 : 0.95), t);
      g.gain.exponentialRampToValueAtTime(0.001, t + time(m === '808' ? 0.18 : 0.14));
      s.connect(f); f.connect(g); g.connect(out);
      s.start(t); s.stop(t + time(0.2));

      if (m !== '707') {
        const body = ctx.createOscillator(), bg = ctx.createGain();
        body.type = 'triangle';
        body.frequency.setValueAtTime(pitch(m === '808' ? 185 : 210), t);
        body.frequency.exponentialRampToValueAtTime(pitch(95), t + time(0.08));
        bg.gain.setValueAtTime(gainAmt * 0.55, t);
        bg.gain.exponentialRampToValueAtTime(0.001, t + time(0.09));
        body.connect(bg); bg.connect(out);
        body.start(t); body.stop(t + time(0.1));
      }
      return;
    }

    if (idx === 2 || idx === 3) {
      // Closed Hat (2) or Open Hat (3)
      const d = time(isOpenHat
        ? (m === '808' ? 0.32 : (m === '707' ? 0.19 : 0.24))
        : (m === '808' ? 0.035 : (m === '707' ? 0.05 : 0.045)));
      const freq = m === '808' ? 8200 : (m === '707' ? 6200 : 7200);
      const s = ctx.createBufferSource(); s.buffer = makeNoiseBuf(d);
      const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = pitch(freq);
      const g = ctx.createGain();
      g.gain.setValueAtTime(Math.max(0.001, gainAmt), t);
      g.gain.exponentialRampToValueAtTime(0.001, t + d);
      s.connect(f); f.connect(g); g.connect(out);
      s.start(t); s.stop(t + d + time(0.02));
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
      o.frequency.setValueAtTime(pitch(780), t);
      o.frequency.exponentialRampToValueAtTime(pitch(540), t + time(0.06));
      g.gain.setValueAtTime(gainAmt * 0.9, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + time(0.07));
      o.connect(g); g.connect(out); o.start(t); o.stop(t + time(0.08));
    } else if (m === '707') {
      // 707 Rimshot click
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'square';
      o.frequency.setValueAtTime(pitch(420), t);
      o.frequency.exponentialRampToValueAtTime(pitch(190), t + time(0.035));
      g.gain.setValueAtTime(gainAmt * 0.7, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + time(0.04));
      o.connect(g); g.connect(out); o.start(t); o.stop(t + time(0.05));
    } else {
      // 909 Crisp Perc
      const s = ctx.createBufferSource(); s.buffer = makeNoiseBuf(time(0.055));
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = pitch(2200); f.Q.value = 2.5;
      const g = ctx.createGain();
      g.gain.setValueAtTime(gainAmt, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + time(0.055));
      s.connect(f); f.connect(g); g.connect(out); s.start(t); s.stop(t + time(0.065));
    }
  }

  window.GrooveDrumLibrary=Object.freeze({modelsForVoice,getVoice,setModel,loadOneShot,clearOneShot,snapshot,restore,localSourceIdentity:i=>valid(i)&&samples[i]?sampleTokens[i]:null,stopAll:()=>{for(let i=0;i<5;i++)stopSample(i);},hasActive:()=>active.some(s=>s.size>0)});
  window.setDrumVoiceModel=setModel;
  window.applyDrumKit = kitName => {
    if(!baseIds.includes(kitName))return false;
    for(let i=0;i<5;i++)setModel(i,kitName);
    if(typeof renderDrums==='function')renderDrums();return true;
  };
  function syncSelectors(){
    const heads=window.document?.querySelectorAll?.('#drumLanes .lane-head')||[];
    heads.forEach((head,i)=>{
      if(!valid(i))return;const sel=head.querySelector('.drum-model-sel');if(!sel)return;
      const sampleOption=sel.querySelector?.('option[value="local-sample"]');
      if((voiceModels[i]===sampleModel||samples[i])&&!sampleOption){
        const option=document.createElement('option');option.value=sampleModel;option.textContent='Local one-shot';sel.appendChild(option);
      }else if(voiceModels[i]!==sampleModel&&!samples[i]&&sampleOption)sampleOption.remove();
      sel.value=voiceModels[i];
    });
    const kit=window.document?.getElementById?.('globalKitSel');if(kit)kit.value=baseIds.includes(voiceModels[0])&&voiceModels.every(x=>x===voiceModels[0])?voiceModels[0]:'custom';
  }

  function injectSelectors() {
    const tabDrums = document.getElementById('tab-drums');
    if (tabDrums && !document.getElementById('kitSelectBar')) {
      const topRow = tabDrums.querySelector('.row .row') || tabDrums.querySelector('.row');
      if (topRow) {
        const lbl = document.createElement('label');
        lbl.id = 'kitSelectBar';
        lbl.className = 'control';
        lbl.innerHTML = `Kit <select id="globalKitSel" onchange="applyDrumKit(this.value)">
          <option value="custom" disabled>Custom / mixed</option><option value="909">909 Techno</option>
          <option value="808">808 Electro</option>
          <option value="707">707 House</option>\n          <option value="606">606-style compact</option>\n          <option value="727">727-style percussion</option>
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
      sel.innerHTML = modelsForVoice(idx).map(m => '<option value="'+m.id+'">'+m.label+'</option>').join('');
      sel.onchange = () => {if(!window.setDrumVoiceModel(idx,sel.value))syncSelectors();};
      const msDiv = head.querySelector('.ms');
      head.insertBefore(sel, msDiv || null);
    });syncSelectors();
  }

  function init() {
    window.playKick = synthKick;
    window.playNoise = synthNoiseVoice;
    window.addEventListener('pagehide',()=>{for(let i=0;i<5;i++)clearOneShot(i);});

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
