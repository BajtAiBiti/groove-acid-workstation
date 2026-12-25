/* Common validated snapshot of existing editable voice/pattern state; no audio starts, no file names/buffers, no generated notes, no automatic sample fallback. */
(function(root){
'use strict';
const d=root.document,el=id=>d.getElementById(id);
const FORMAT='groove-voice-state-v1',polySessionSnapshots=new WeakMap();
const keys=(o,list)=>!!o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===list.length&&list.every(k=>Object.hasOwn(o,k));
const n=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const int=(v,min,max)=>n(v,min,max)&&Number.isInteger(v),bool=v=>typeof v==='boolean';
const arr=(v,len,test)=>Array.isArray(v)&&v.length===len&&Array.from(v).every(test);
const flags=(a,len)=>arr(a,len,v=>int(v,0,1)),notes=(a,len)=>arr(a,len,v=>int(v,0,127));
const range={cutoff:[180,4200],res:[1,18],drive:[1,6],hatGhostVel:[25,85],kickAccVel:[75,100],bpm:[105,155],swing:[50,68],chordCut:[250,3800],chordDec:[.12,.85],chordVol:[0,130]};
const allowedPoly=['pluck','fm','chord','acidhigh','perc','local-sample'];
const chordProg=['dubMinor','deepHouse','detroit','french','hypnotic'],chordVoice=['dubStab','junoPad','rhodes'];
const num=id=>Number(el(id)?.value),val=id=>el(id)?.value;
const voices=()=>Array.from({length:5},(_,i)=>root.GrooveDrumControls.getVoice(i));
const CH=['kick','snare','ch','oh','perc','bass','poly1','poly2','poly3','poly'],GROUP=['drum','bass','poly'];
const mixBounds={level:[0,130],pan:[-100,100],low:[-9,9],high:[-9,9]};
const masterBounds={volume:[0,1],low:[-12,12],midHz:[250,4000],mid:[-12,12],midQ:[.5,6],high:[-12,12],ceiling:[-12,0]};
const spec303={tuneSemitones:[-12,12],fineCents:[-50,50],envMod:[0,100],decayMs:[35,650],accent:[0,100],slideMs:[10,250],gate:[25,110],attackMs:[2,20],releaseMs:[8,100]};
const within=(o,b)=>Object.entries(b).every(([k,[lo,hi]])=>n(o[k],lo,hi));
function capture({global=true}={}){
 const chord=el('chordProg')?{prog:val('chordProg'),voice:val('chordVoice'),cut:num('chordCut'),dec:num('chordDec'),vol:num('chordVol')}:null;
 const s={format:FORMAT,global:global?{bpm:num('bpm'),swing:num('swing')}:null,tone:{wave:val('waveType'),cutoff:num('cutoff'),res:num('res'),drive:num('drive'),hatGhostVel:num('hatGhostVel'),kickAccVel:num('kickAccVel'),hatChoke:!!el('hatChoke')?.checked,abac:!!el('abacArrange')?.checked},drums:laneState.map(l=>({steps:[...l.steps],mute:!!l.mute,solo:!!l.solo})),bass:{steps:[...bassSteps],acc:[...bassAcc],slide:[...bassSld],mute:!!bassMute,solo:!!bassSolo},poly:POLY_LANES.map(l=>({len:l.len,sound:l.sound,steps:[...l.steps],scale:[...l.scale],mute:!!l.mute,solo:!!l.solo})),drumEdit:root.GrooveDrumControls?{velocity:root.GrooveDrumControls.snapshot(),voices:voices()}:null,drumLibrary:root.GrooveDrumLibrary?.snapshot?.()??null,acid:root.Groove303?.getSettings?.()??null,mixer:root.GrooveMixer?.snapshot?.()??null,chord};
 if(!validate(s))throw Error('Current voice state is outside the supported snapshot schema.');if(root.GroovePolySamples?.sessionSnapshot)polySessionSnapshots.set(s,root.GroovePolySamples.sessionSnapshot());return s;
}
const validVoice=v=>keys(v,['tune','decay'])&&int(v.tune,-12,12)&&n(v.decay,.5,2);
function libraryValid(lib){if(lib===null)return true;return !!root.GrooveDrumLibrary&&keys(lib,['models','voices'])&&arr(lib.models,5,(v,i)=>typeof v==='string'&&(v==='local-sample'||root.GrooveDrumLibrary.modelsForVoice(i).some(m=>m.id===v)))&&arr(lib.voices,5,validVoice);}
function validate(s){
 if(!keys(s,['format','global','tone','drums','bass','poly','drumEdit','drumLibrary','acid','mixer','chord'])||s.format!==FORMAT)return false;
 const g=s.global,t=s.tone,b=s.bass,a=s.acid,m=s.mixer,c=s.chord,de=s.drumEdit;
 if(g!==null&&(!keys(g,['bpm','swing'])||!n(g.bpm,...range.bpm)||!n(g.swing,...range.swing)))return false;
 if(!keys(t,['wave','cutoff','res','drive','hatGhostVel','kickAccVel','hatChoke','abac'])||!['sawtooth','square'].includes(t.wave)||!['cutoff','res','drive','hatGhostVel','kickAccVel'].every(k=>n(t[k],...range[k]))||!bool(t.hatChoke)||!bool(t.abac))return false;
 if(!arr(s.drums,5,l=>keys(l,['steps','mute','solo'])&&flags(l.steps,16)&&bool(l.mute)&&bool(l.solo)))return false;
 if(!keys(b,['steps','acc','slide','mute','solo'])||!notes(b.steps,16)||!flags(b.acc,16)||!flags(b.slide,16)||!bool(b.mute)||!bool(b.solo))return false;
 if(!arr(s.poly,3,l=>keys(l,['len','sound','steps','scale','mute','solo'])&&[3,5,7,9,11,13,15].includes(l.len)&&allowedPoly.includes(l.sound)&&flags(l.steps,l.len)&&Array.isArray(l.scale)&&l.scale.length>0&&l.scale.length<=128&&l.scale.every(v=>int(v,0,127))&&bool(l.mute)&&bool(l.solo)))return false;
 if(de!==null&&(!root.GrooveDrumControls||!keys(de,['velocity','voices'])||!arr(de.velocity,5,row=>arr(row,16,v=>v===null||n(v,.01,1)))||!arr(de.voices,5,validVoice)))return false;
 if(!libraryValid(s.drumLibrary))return false;if(de&&s.drumLibrary&&de.voices.some((v,i)=>v.tune!==s.drumLibrary.voices[i].tune||v.decay!==s.drumLibrary.voices[i].decay))return false;
 if(a!==null&&(!root.Groove303||!keys(a,Object.keys(spec303))||!within(a,spec303)))return false;
 if(m!==null&&(!root.GrooveMixer||!keys(m,['channels','groups','master'])||!keys(m.channels,CH)||!CH.every(k=>keys(m.channels[k],['level','pan','low','high','mute','solo'])&&within(m.channels[k],mixBounds)&&bool(m.channels[k].mute)&&bool(m.channels[k].solo))||!keys(m.groups,GROUP)||!GROUP.every(k=>n(m.groups[k],0,130))||!keys(m.master,[...Object.keys(masterBounds),'limiterEnabled'])||!within(m.master,masterBounds)||!bool(m.master.limiterEnabled)))return false;
 if(c!==null&&(!keys(c,['prog','voice','cut','dec','vol'])||!chordProg.includes(c.prog)||!chordVoice.includes(c.voice)||!n(c.cut,...range.chordCut)||!n(c.dec,...range.chordDec)||!n(c.vol,...range.chordVol)))return false;
 return true;
}
function set(id,v){const n=el(id);if(n)n.value=String(v);}function check(id,v){const n=el(id);if(n)n.checked=v;}function text(id,v){const n=el(id);if(n)n.textContent=String(v);}function flag(id,v){el(id)?.classList.toggle('on',v);}function db(v){return (v>0?'+':'')+v.toFixed(1)+'dB';}
function write(s,{skipTempo=false}={}){
 const t=s.tone,b=s.bass,c=s.chord;
 if(s.global){if(!skipTempo){set('bpm',s.global.bpm);text('bpmVal',s.global.bpm);}set('swing',s.global.swing);text('swingVal',s.global.swing+'%');}
 set('waveType',t.wave);for(const k of ['cutoff','res','drive','hatGhostVel','kickAccVel'])set(k,t[k]);text('hatGhostVal',t.hatGhostVel+'%');text('kickAccVal',t.kickAccVel+'%');check('hatChoke',t.hatChoke);check('abacArrange',t.abac);
 s.drums.forEach((v,i)=>{laneState[i].steps=[...v.steps];laneState[i].mute=v.mute;laneState[i].solo=v.solo;});
 bassSteps=[...b.steps];bassAcc=[...b.acc];bassSld=[...b.slide];bassMute=b.mute;bassSolo=b.solo;flag('bassMute',b.mute);flag('bassSolo',b.solo);
 s.poly.forEach((v,i)=>{const l=POLY_LANES[i];Object.assign(l,{len:v.len,sound:v.sound,steps:[...v.steps],scale:[...v.scale],mute:v.mute,solo:v.solo});});
 if(s.drumEdit){root.GrooveDrumControls.restore(s.drumEdit.velocity);s.drumEdit.voices.forEach((v,i)=>{if(root.GrooveDrumControls.setVoice(i,v.tune,v.decay)===false)throw Error('Drum voice rejected');});}
 if(s.acid)root.Groove303.setSettings(s.acid);
 if(s.mixer){const m=root.GrooveMixer;for(const k of CH)if(m.setChannel(k,s.mixer.channels[k])===false)throw Error('Mixer channel rejected');for(const k of GROUP)if(m.setGroup(k,s.mixer.groups[k])===false)throw Error('Mixer group rejected');const a=s.mixer.master;if(m.configureMaster(a)===false||m.setMasterVolume(a.volume)===false)throw Error('Master rejected');set('vol',a.volume*100);check('masterLimiterOn',a.limiterEnabled);for(const [id,key,label,format] of [['eqLowGain','low','eqLowVal',db],['eqMidFreq','midHz','eqMidFreqVal',v=>v>=1000?(v/1000).toFixed(1)+'kHz':v+'Hz'],['eqMidGain','mid','eqMidGainVal',db],['eqMidQ','midQ','eqMidQVal',v=>v.toFixed(1)],['eqHighGain','high','eqHighVal',db],['limCeiling','ceiling','limCeilingVal',db]]){set(id,a[key]);text(label,format(a[key]));}}
 if(c){set('chordProg',c.prog);set('chordVoice',c.voice);set('chordCut',c.cut);set('chordDec',c.dec);set('chordVol',c.vol);}
 // The library restore is deliberately last. It restores only model/tune/decay, never private files.
 if(s.drumLibrary&&root.GrooveDrumLibrary.restore(s.drumLibrary)===false)throw Error('Drum library rejected');
 if(typeof last303Freq!=='undefined')last303Freq=null;
 if(typeof renderDrums==='function')renderDrums();if(typeof renderBass==='function')renderBass();if(typeof renderPolyLanes==='function')renderPolyLanes();if(typeof renderMeters==='function')renderMeters();root.GrooveDrumControls?.refresh?.();
 if(s.global&&!skipTempo&&typeof restartLoop==='function')restartLoop();
}
function apply(s,options={}){if(!validate(s))return false;let backup;try{backup=capture({global:s.global!==null});write(s,options);if(root.GroovePolySamples?.restoreSession)root.GroovePolySamples.restoreSession(polySessionSnapshots.get(s));else root.GroovePolySamples?.clearAll?.();return true;}catch{if(backup){try{write(backup,options);}catch{}}return false;}}
// Portable v1 is deliberately stricter than historical patch/share snapshots.
function validatePortable(s){return validate(s)&&['drumEdit','drumLibrary','acid','mixer','chord'].every(k=>s[k]!==null);}
root.GrooveVoiceState=Object.freeze({capture,validate,validatePortable,apply,format:FORMAT});
})(globalThis);
